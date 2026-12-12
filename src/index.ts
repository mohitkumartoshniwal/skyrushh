import { AudioSystem, World } from "@iwsdk/core";
import project from "virtual:iwsdk-project";
import { availableAudioContext } from "./audio";
import { el } from "./browser";
import { offerInstallation } from "./install";
import { checkIdle, keepOfflineCopy, startOffline } from "./offline";
import { ParkSystem } from "./park-system";
import "./style.css";

const pwaEnabled = import.meta.env.MODE === "production";
let activeWorld: World | undefined;
function isIdle() {
  return (
    !el("app").hidden &&
    !activeWorld?.renderer.xr.isPresenting &&
    !activeWorld?.sessionRequestPending &&
    el("hud").hidden &&
    !el<HTMLDialogElement>("settings").open
  );
}
if (pwaEnabled) {
  startOffline(isIdle);
  offerInstallation(el<HTMLButtonElement>("install-app"));
  el("settings").addEventListener("close", checkIdle);
}

async function prepareLobbyArtwork() {
  // Hidden lobby text does not trigger a font download by itself.
  const fonts = [
    '400 72px "Racing Sans One"',
    '700 32px "Barlow Condensed"',
    "600 17px Barlow",
    "700 17px Barlow",
  ];
  const backdrop = new Image();
  backdrop.src = import.meta.env.BASE_URL + "skyrushh-sky.svg";
  const posters = document.querySelectorAll<HTMLImageElement>("#rides img");
  const artwork = Promise.allSettled([
    ...fonts.map((font) => document.fonts.load(font)),
    ...Array.from(posters, (poster) => poster.decode()),
    backdrop.decode(),
  ]);
  // The lobby can still be used with fallback fonts or missing artwork.
  let timer: number | undefined;
  await Promise.race([
    artwork,
    new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, 2500);
    }),
  ]);
  window.clearTimeout(timer);
}

async function start() {
  const probe = document.createElement("canvas").getContext("webgl2");
  if (!probe) throw Error("WebGL 2 unavailable");
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  const initializeAudio = AudioSystem.prototype.init;
  // IWSDK 1.2 constructs a Three.js listener even when the scene has no
  // AudioSource. Skip that unused initialization on a silent browser.
  if (!availableAudioContext()) AudioSystem.prototype.init = () => {};
  try {
    const world = await World.create(
      el<HTMLDivElement>("scene-container"),
      project,
    );
    world.registerSystem(ParkSystem);
    activeWorld = world;
  } finally {
    AudioSystem.prototype.init = initializeAudio;
  }
  await prepareLobbyArtwork();
  el("app").hidden = false;
  el("startup").hidden = true;
  if (pwaEnabled)
    keepOfflineCopy(isIdle, (message) => {
      const status = el("offline-status");
      status.textContent = message;
      status.hidden = false;
    });
}
start().catch((error) => {
  console.error(error);
  el("startup-status").textContent =
    error instanceof Error && error.message === "WebGL 2 unavailable"
      ? "SkyRushh needs WebGL 2. Check graphics settings or try another browser."
      : "SkyRushh couldn’t start. Please try again.";
  el("startup-progress").hidden = true;
  el("startup-retry").hidden = false;
});
