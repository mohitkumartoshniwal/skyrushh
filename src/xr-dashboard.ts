import { UIKit, type UIKitMLAsset } from "@iwsdk/core";
import type { Sound } from "./audio";
import type { Ride } from "./ride";
import { rides, type RideId } from "./routes";

export class XRDashboard {
  private displayKey = "";

  constructor(
    private readonly panel: UIKitMLAsset,
    private readonly ride: Ride,
    private readonly sound: Sound,
  ) {}

  bind(
    action: (key: string) => void,
    isReady: () => boolean,
    cleanup: (() => void)[],
  ) {
    for (const id of [
      "primary",
      "secondary",
      "leave",
      "comfort",
      "sound",
      "mix",
      "music",
      "effects",
      "ambience",
      "test-sound",
    ]) {
      const control = this.panel.requireElementById(id);
      control.name = id;
      const click = () => {
        if (this.panel.visible) action(this.panelAction(id, isReady()));
      };
      control.addEventListener("click", click);
      cleanup.push(() => control.removeEventListener("click", click));
    }
  }

  invalidate() {
    this.displayKey = "";
  }

  private panelAction(id: string, ready: boolean) {
    const ride = this.ride;
    if (id === "leave") return ride.phase === "lobby" ? "end" : "exit";
    if (id === "sound") return "mute";
    if (id === "secondary")
      return ride.phase === "lobby"
        ? "canyon"
        : ride.phase === "complete"
          ? "other"
          : "speed";
    if (id !== "primary") return id;
    if (ride.phase === "lobby") return "alpine";
    if (ride.phase === "error") return "retry";
    if (ride.phase === "boarding") return ready ? "start" : "ready";
    if (ride.phase === "countdown") return "cancel";
    if (ride.phase === "complete") return "replay";
    return ride.paused ? "resume" : "pause";
  }

  refresh(id: RideId, ready: boolean, mix: boolean) {
    const ride = this.ride,
      settings = this.sound.settings,
      panel = this.panel;
    const key =
      ride.phase +
      "-" +
      ride.eta +
      "-" +
      Math.ceil(ride.countdown) +
      "-" +
      Math.floor(ride.fraction * 100) +
      "-" +
      ride.speedMultiplier +
      (mix ? this.sound.status : "");
    if (key === this.displayKey) return;
    this.displayKey = key;
    const lobby = ride.phase === "lobby",
      done = ride.phase === "complete",
      needsReadiness = ride.phase === "boarding" && !ready;
    const label = (id: string, text: string) =>
      panel.requireElementById<UIKit.Text>(id).setProperties({ text });
    const toggle = (id: string, show: boolean) =>
      panel
        .requireElementById(id)
        .setProperties({ display: show ? "flex" : "none" });
    label(
      "title",
      lobby
        ? "SkyRushh"
        : done
          ? "Ride complete"
          : ride.phase === "loading"
            ? "Preparing track..."
            : ride.phase === "error"
              ? "Loading failed"
              : ride.paused
                ? "Paused"
                : ride.phase === "countdown"
                  ? "Starting in " + Math.ceil(ride.countdown)
                  : rides[id].name,
    );
    label(
      "detail",
      lobby
        ? "Alpine: gentle, 90 sec     Canyon: moderate, 120 sec"
        : ride.phase === "loading"
          ? "Building " + rides[id].name + " on this device."
          : ride.phase === "error"
            ? "Try preparing the ride again."
            : needsReadiness
              ? "Use a stable chair without wheels. Clear your surroundings."
              : ride.phase === "boarding"
                ? "Track ready. About " + ride.eta + " sec."
                : done
                  ? "Back at the station."
                  : Math.floor(ride.fraction * 100) +
                    "%   /   " +
                    ride.eta +
                    " sec left",
    );
    label(
      "warning",
      needsReadiness
        ? "Consider a Stationary boundary. Stop if dizzy or nauseated."
        : "Pinch or squeeze the controller grip to pause.",
    );
    toggle("warning", ride.phase === "boarding");
    label(
      "a",
      lobby
        ? "Alpine Escape"
        : needsReadiness
          ? "I'm ready"
          : ride.phase === "boarding"
            ? "Start Ride"
            : ride.phase === "error"
              ? "Retry"
              : done
                ? "Ride Again"
                : ride.phase === "countdown"
                  ? "Cancel"
                  : ride.paused
                    ? "Resume"
                    : "Pause",
    );
    // The spatial UI's bundled font atlas has x but no multiplication sign.
    label(
      "b",
      lobby
        ? "Canyon Rush"
        : done
          ? "Other Ride"
          : `Speed: ${ride.speedMultiplier}x`,
    );
    label("c", lobby ? "Exit VR" : "Lobby");
    toggle("primary", ride.phase !== "loading");
    toggle("secondary", lobby || done || ride.canChangeSpeed);
    label("d", settings.mute ? "Unmute" : "Mute");
    label("e", settings.comfort ? "Vignette: on" : "Vignette: off");
    toggle("extras", !ride.moving);
    toggle("volumes", mix && !ride.moving);
    toggle("sound-test", mix && !ride.moving);
    label("audio-status", this.sound.status);
    label("g", "Music " + settings.music);
    label("h", "Effects " + settings.effects);
    label("i", "Ambience " + settings.ambience);
  }
}
