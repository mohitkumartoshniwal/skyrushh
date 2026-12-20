import { rides, type RideId } from "./routes";
import type { Ride } from "./ride";
import type { Sound } from "./audio";

const paths = {
  mute: "M11 4 5 9H2v6h3l6 5ZM16 9l6 6m0-6-6 6",
  sound: "M11 4 5 9H2v6h3l6 5ZM15 8a5 5 0 0 1 0 8M18 5a9 9 0 0 1 0 14",
  settings:
    "M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  time: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  vr: "M5 5h14q3 0 3 4v7q0 3-4 3h-2l-4-4-4 4H5q-3 0-3-3V9q0-4 3-4ZM7 11h1m8 0h1",
  start: "M6 4v16l13-8Z",
  pause: "M8 5v14M16 5v14",
};
export const icon = (id: keyof typeof paths) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  paths[id] +
  '"/></svg>';
export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export function browser(
  ride: Ride,
  sound: Sound,
  dispatch: (action: string) => void,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
) {
  const s = sound.settings,
    dialog = el<HTMLDialogElement>("settings");
  const look = {
    yaw: 0,
    pitch: 0,
    reset() {
      this.yaw = this.pitch = 0;
    },
  };
  let prev = "",
    displayedSpeed = ride.speedMultiplier;
  for (const id of ["alpine", "canyon"] as RideId[]) {
    const r = rides[id];
    const button = document.createElement("button");
    button.className = "ticket " + id;
    button.innerHTML =
      '<img alt="" src="./posters/skyrushh-' +
      id +
      '.webp"><span class="info"><span><strong>' +
      r.name +
      '</strong><span class="meta"><span class="stat">' +
      icon("time") +
      (r.seconds === 90 ? "1 min 30 sec" : "2 min") +
      '</span><span class="level"><svg aria-hidden="true" viewBox="0 0 24 24" style="stroke-width:4"><path d="M4 19v-4M12 19V9M20 19V4" opacity=".22"/><path d="M4 19v-4' +
      (id === "canyon" ? "M12 19V9" : "") +
      '"/></svg>' +
      r.intensity +
      '</span></span></span><span class="arrow">' +
      icon("arrow") +
      "</span></span>";
    button.onclick = () => dispatch(id);
    el("rides").append(button);
  }
  el("options").innerHTML = icon("settings");
  el("mute").onclick = () => dispatch("mute");
  el("test-sound").onclick = () => dispatch("test-sound");
  el("vr").innerHTML = icon("vr") + " Enter VR";
  el("vr").onclick = () => dispatch("vr");
  const volumeKeys = ["music", "effects", "ambience"] as const;
  const volumeControls = volumeKeys.map((key) => {
    const label = document.createElement("label");
    label.innerHTML =
      key[0].toUpperCase() +
      key.slice(1) +
      "<output>" +
      s[key] +
      '%</output><input type="range" min="0" max="100" value="' +
      s[key] +
      '">';
    const input = label.querySelector("input")!;
    const output = label.querySelector("output")!;
    input.oninput = () => {
      s[key] = input.valueAsNumber;
      output.value = input.value + "%";
      sound.save();
    };
    el("sliders").append(label);
    return { key, input, output };
  });
  el("options").onclick = () => {
    if (ride.moving) dispatch("pause");
    for (const { key, input, output } of volumeControls) {
      input.valueAsNumber = s[key];
      output.value = s[key] + "%";
    }
    dialog.showModal();
  };
  el<HTMLInputElement>("comfort").onchange = () => dispatch("comfort");
  let pointer = -1,
    x = 0,
    y = 0;
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!ride.route || pointer !== -1) return;
      pointer = e.pointerId;
      canvas.setPointerCapture(pointer);
      x = e.clientX;
      y = e.clientY;
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== pointer) return;
      look.yaw -= (e.clientX - x) * 0.005;
      look.pitch = Math.max(
        -1.18,
        Math.min(1.18, look.pitch - (e.clientY - y) * 0.005),
      );
      x = e.clientX;
      y = e.clientY;
    },
    { signal },
  );
  canvas.addEventListener(
    "lostpointercapture",
    () => {
      pointer = -1;
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (dialog.open || e.repeat || !ride.route) return;
      if (
        e.code === "Space" &&
        !(
          e.target instanceof HTMLButtonElement ||
          e.target instanceof HTMLInputElement
        )
      ) {
        e.preventDefault();
        dispatch(ride.paused ? "resume" : "pause");
      }
      if (e.key === "Escape") dispatch("exit");
    },
    { signal },
  );
  function refresh() {
    const phase = ride.phase,
      lobby = phase === "lobby",
      id = ride.route?.id;
    el("lobby").hidden = !lobby;
    el("hud").hidden = lobby;
    el("hud").classList.toggle("is-moving", ride.moving);
    el("ride-options").hidden = ride.moving;
    el("mute").innerHTML = icon(s.mute ? "mute" : "sound");
    el("mute").ariaLabel = s.mute ? "Unmute" : "Mute";
    el("mute").setAttribute("aria-pressed", String(s.mute));
    el<HTMLInputElement>("comfort").checked = s.comfort;
    el("stats").hidden = !id;
    if (id) el("name").textContent = rides[id].name;
    if (phase === prev && displayedSpeed === ride.speedMultiplier) return;
    prev = phase;
    displayedSpeed = ride.speedMultiplier;
    const msg = el("message"),
      buttons = el("controls");
    msg.classList.toggle(
      "center",
      ride.paused || phase === "countdown" || phase === "complete",
    );
    msg.innerHTML = "";
    buttons.replaceChildren();
    const action = (key: string, label: string, main = false) => {
      const btn = document.createElement("button");
      btn.className = "pill" + (main ? " main" : "");
      btn.innerHTML = label;
      btn.onclick = () => dispatch(key);
      buttons.append(btn);
    };
    if (lobby) return;
    if (phase === "loading") msg.textContent = "Preparing the track…";
    if (phase === "error") {
      msg.textContent = "Could not load this ride.";
      action("retry", "Retry", true);
    }
    if (phase === "boarding") {
      msg.textContent = matchMedia("(pointer:coarse)").matches
        ? "Swipe to look around. Try landscape for a wider view."
        : "Drag to look around. Press Space to pause.";
      action("start", icon("start") + " Start Ride", true);
    }
    if (phase === "countdown") action("cancel", "Cancel", true);
    if (ride.moving) {
      action("pause", icon("pause") + " Pause");
      return;
    }
    if (ride.paused) {
      msg.innerHTML =
        "<b>" +
        (phase === "interrupted" ? "Ride interrupted" : "Paused") +
        "</b>Resume when you’re ready.";
      action("resume", icon("start") + " Resume", true);
    }
    if (phase === "complete") {
      msg.innerHTML = "<b>Ride complete</b>Welcome back to the station.";
      action("replay", "Ride Again", true);
      action("other", "Other Ride");
    } else if (ride.canChangeSpeed) {
      action("speed", `Speed: ${ride.speedMultiplier}×`);
      action("forward", "Face forward");
    }
    action(
      "exit",
      phase === "boarding" ? "Back" : phase === "complete" ? "Lobby" : "Exit",
    );
  }
  let last = -1;
  function tick() {
    if (ride.phase !== prev) refresh();
    if (dialog.open) {
      const audioStatus = el("audio-status");
      if (audioStatus.textContent !== sound.status)
        audioStatus.textContent = sound.status;
    }
    el("shade").classList.toggle("active", s.comfort && ride.moving);
    if (!ride.route) return;
    if (ride.phase === "countdown") {
      const value = String(Math.ceil(ride.countdown));
      if (el("message").textContent !== value)
        el("message").innerHTML = "<b>" + value + "</b>";
    }
    const eta = ride.eta;
    if (eta !== last) {
      el("timer").textContent =
        Math.floor(eta / 60) +
        ":" +
        String(eta % 60).padStart(2, "0") +
        " left";
      last = eta;
    }
    el<HTMLProgressElement>("hud-progress").value = ride.fraction;
  }
  return { look, refresh, tick };
}
