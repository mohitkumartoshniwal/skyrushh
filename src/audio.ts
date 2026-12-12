import type { Ride } from "./ride";

export function availableAudioContext() {
  const legacy = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  return window.AudioContext ?? legacy.webkitAudioContext;
}
export const defaults = {
  music: 30,
  effects: 60,
  ambience: 40,
  mute: false,
  comfort: true,
};
export function readSettings() {
  const values = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem("skyrush") || "{}");
    for (const k of ["music", "effects", "ambience"] as const)
      if (Number.isFinite(saved[k]))
        values[k] = Math.max(0, Math.min(100, saved[k]));
    for (const k of ["mute", "comfort"] as const)
      if (typeof saved[k] === "boolean") values[k] = saved[k];
  } catch {}
  return values;
}
export class Sound {
  settings = readSettings();
  private ctx?: AudioContext;
  private wind!: GainNode;
  private rumble!: GainNode;
  private music!: GainNode;
  private cue!: GainNode;
  private habitat!: GainNode;
  private habitatPan?: StereoPannerNode;
  private filter!: BiquadFilterNode;
  private low!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private windSource?: AudioBufferSourceNode;
  private noiseSources = new Set<AudioBufferSourceNode>();
  private voices = new Set<OscillatorNode>();
  private lastPhase?: Ride["phase"];
  private nextCall = 0;
  private lastMix = -Infinity;
  private beat = 0;
  private next = 0;
  private clank = 0;
  private pendingCue?: { amplitude: number; until: number };

  get status() {
    if (!availableAudioContext()) return "Audio unavailable";
    if (this.settings.mute) return "Audio muted";
    return this.ctx?.state === "running"
      ? "Audio ready"
      : "Tap Test Sound to enable audio";
  }
  save() {
    try {
      localStorage.setItem("skyrush", JSON.stringify(this.settings));
    } catch {}
  }
  unlock() {
    let candidate: AudioContext | undefined;
    try {
      if (!this.ctx) {
        const Audio = availableAudioContext();
        if (!Audio) return;
        const c = new Audio();
        candidate = c;
        this.noise = c.createBuffer(2, 2 * c.sampleRate, c.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
          const data = this.noise.getChannelData(channel);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        const limiter = c.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.ratio.value = 8;
        limiter.connect(c.destination);
        const gain = () => {
          const g = c.createGain();
          g.gain.value = 0;
          g.connect(limiter);
          return g;
        };
        this.wind = gain();
        this.rumble = gain();
        this.music = gain();
        this.cue = gain();
        this.cue.gain.value = 1;
        this.habitat = gain();
        this.habitatPan = c.createStereoPanner?.();
        this.habitatPan?.connect(this.habitat);
        this.filter = c.createBiquadFilter();
        this.filter.frequency.value = 550;
        this.filter.connect(this.wind);
        this.low = c.createBiquadFilter();
        this.low.frequency.value = 85;
        this.low.connect(this.rumble);
        this.ctx = c;
      }
      // Some browsers interrupt a running context during an immersive session
      // transition. Retrying from a later user gesture restores the audio.
      if (this.ctx.state !== "running" && this.ctx.state !== "closed")
        void this.ctx
          .resume()
          .then(() => this.playPendingCue())
          .catch(() => {});
    } catch {
      if (candidate && !this.ctx) void candidate.close().catch(() => {});
    }
  }
  preview(test = false) {
    if (this.settings.mute) return;
    const amplitude = test ? 0.15 : this.settings.effects * 0.0014;
    if (amplitude === 0) return;
    this.pendingCue = { amplitude, until: performance.now() + 1500 };
    this.unlock();
    this.playPendingCue();
  }

  private playPendingCue() {
    if (this.ctx?.state !== "running" || !this.pendingCue) return;
    const { amplitude, until } = this.pendingCue;
    this.pendingCue = undefined;
    if (!this.settings.mute && performance.now() <= until)
      this.tone(523.25, 0.24, this.cue, amplitude, 0, 659.25);
  }
  private tone(
    freq: number,
    duration: number,
    out: AudioNode,
    amp: number,
    pan = 0,
    endFrequency = freq,
  ) {
    const c = this.ctx!,
      o = c.createOscillator(),
      g = c.createGain(),
      now = c.currentTime;
    o.type = "triangle";
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(
      endFrequency,
      now + duration * 0.65,
    );
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(
      amp,
      now + Math.min(0.04, duration * 0.2),
    );
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    const stereo = c.createStereoPanner?.();
    o.connect(g);
    if (stereo) {
      stereo.pan.value = pan;
      g.connect(stereo).connect(out);
    } else {
      g.connect(out);
    }
    this.voices.add(o);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
      stereo?.disconnect();
      this.voices.delete(o);
    };
    o.start();
    o.stop(now + duration);
  }
  get activeSources() {
    return this.voices.size + this.noiseSources.size;
  }
  update(ride: Ride, habitatPan = 0, habitatLevel = 0) {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime,
      s = this.settings,
      active = ride.moving && !s.mute && c.state === "running";
    const phaseChanged = this.lastPhase !== ride.phase;
    this.lastPhase = ride.phase;
    if (
      phaseChanged &&
      (ride.phase === "loading" ||
        ride.phase === "boarding" ||
        ride.phase === "lobby")
    ) {
      this.beat = this.next = this.clank = this.nextCall = 0;
      for (const voice of this.voices) voice.stop(t + 0.12);
    }
    if (active && !this.windSource) {
      const source = c.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      source.connect(this.filter);
      source.connect(this.low);
      this.noiseSources.add(source);
      source.onended = () => {
        source.disconnect();
        this.noiseSources.delete(source);
      };
      source.start();
      this.windSource = source;
    } else if (!active && this.windSource) {
      this.windSource.stop(t + 0.34);
      this.windSource = undefined;
    }
    const speed = active ? ride.speed / 14 : 0;
    if (phaseChanged || t - this.lastMix >= 0.04) {
      this.lastMix = t;
      this.wind.gain.setTargetAtTime(speed * s.ambience * 0.004, t, 0.1);
      this.filter.frequency.setTargetAtTime(340 + speed * 1250, t, 0.2);
      this.rumble.gain.setTargetAtTime(speed * s.effects * 0.008, t, 0.08);
      this.music.gain.setTargetAtTime(active ? s.music * 0.006 : 0, t, 0.12);
      this.habitat.gain.setTargetAtTime(
        active ? habitatLevel * s.ambience * 0.009 : 0,
        t,
        0.17,
      );
      this.habitatPan?.pan.setTargetAtTime(habitatPan, t, 0.18);
    }
    if (!active) return;
    const alpine = ride.route?.id === "alpine";
    if (t >= this.next) {
      const score = alpine
        ? [0, 7, 12, 16, 14, 7, 9, 4, 5, 12, 16, 19, 16, 12, 7, 4]
        : [0, 3, 7, 10, 12, 7, 10, 5, -2, 5, 8, 12, 15, 10, 7, 3];
      const root = alpine ? 261.63 : 220;
      const progression = alpine ? [0, -3, -5, -7] : [0, -5, -2, -7];
      const chord = progression[Math.floor(this.beat / 8) % progression.length];
      this.tone(
        root * 2 ** ((score[this.beat % 16] + chord) / 12),
        1.45,
        this.music,
        0.21,
        this.beat % 2 === 0 ? -0.21 : 0.21,
      );
      if (this.beat % 4 === 0)
        this.tone(root * 0.5 * 2 ** (chord / 12), 2.4, this.music, 0.19, -0.17);
      this.beat++;
      this.next = t + (alpine ? 0.42 : 0.33);
    }
    if (habitatLevel > 0.15 && t >= this.nextCall) {
      const high = alpine ? 1610 : 510;
      this.tone(
        high,
        alpine ? 0.15 : 0.24,
        this.habitatPan ?? this.habitat,
        0.09,
        0,
        high * (alpine ? 1.4 : 0.84),
      );
      this.nextCall = t + (alpine ? 3.7 : 6.1);
    }
    if (ride.fraction < 0.21 && ride.distance > this.clank) {
      this.tone(133, 0.09, this.rumble, 0.24);
      this.clank = ride.distance + 1.6;
    }
  }
  dispose() {
    this.windSource = undefined;
    this.noiseSources.clear();
    this.voices.clear();
    void this.ctx?.close();
  }
}
