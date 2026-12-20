# SkyRushh

SkyRushh is a first-person roller coaster park for desktop browsers, phones and Meta Quest. **Both rides are playable offline after the first download**, and you can **install SkyRushh as a Progressive Web App (PWA)** on supported browsers.

![The SkyRushh lobby with ride cards for Alpine Escape and Canyon Rush](docs/media/skyrushh-lobby.jpg)

| Ride | Approximate lap | Experience |
| --- | --- | --- |
| **Alpine Escape** | 90 seconds | A gentler route through a mountain valley, past a lake and into a tunnel |
| **Canyon Rush** | 120 seconds | A moderate route with a deeper drop, rock arches and desert mesas |

## Install and play offline

Open SkyRushh online once and leave the lobby open until you see **Offline copy ready**. You can then play both rides offline in the same browser or from the installed app.

To install, select **Install SkyRushh** when it appears or use your browser’s install option when available.

## Play

| Device | Controls |
| --- | --- |
| Desktop | Pick a ride, select **Start Ride**, then drag to look. Use **Face forward** to reset. |
| Phone or tablet | Tap to board and start. Drag to look around. |
| Quest | Choose **Enter VR**, aim and click with a controller or pinch with a hand ray. Confirm seated readiness, then start. Grip opens the pause controls. With hands, look to the side and pinch to pause. |

You board a stationary car. The default ride speed is **1.25×**. You can select **0.65×**, **1×**, **1.25×**, or **1.5×** before starting or while paused. During the ride, desktop and mobile show a slim progress bar and a Pause button. In VR, squeeze the controller grip or look to the side and pinch to bring up the pause dashboard.

You can return to the lobby and adjust the comfort vignette and audio mix while paused. If you hear no audio, open Settings and choose **Test Sound**. In VR, open **Audio mix** first. Use a stable chair with no wheels and a clear area for immersive play. Stop if you feel dizzy or nauseated.

## Run locally

Use [Node.js 24](https://nodejs.org/) and a browser with WebGL 2.

```bash
npm ci
npm run dev:runtime
```

Open [https://localhost:8093](https://localhost:8093). Your browser may ask you to trust the local development certificate.

To try PWA installation and offline play locally, build the production app and open its preview at [https://localhost:4173](https://localhost:4173).

```bash
npm run build
npm run preview
```

For immersive play on a separate device, open SkyRushh over HTTPS with a certificate that device trusts.

## How it fits together

```mermaid
flowchart LR
    Desktop[Desktop mouse] --> Browser[Browser lobby and HUD]
    Phone[Phone touch] --> Browser
    Quest[Quest controllers and hands] --> XR[Immersive dashboard]
    Browser --> Ride[Shared ride simulation]
    XR --> Ride
    Ride --> Scene[Procedural Three.js park]
    Ride --> Audio[Synthesized Web Audio]
    Release[Static Vite release] --> Browser
    Release --> Offline[Service worker and offline cache]
```

See [Architecture](docs/ARCHITECTURE.md) for the source map and offline design, or [Testing](docs/VERIFICATION.md) for local and CI checks.

## License

SkyRushh source is available under the [MIT License](LICENSE). See the [asset inventory](THIRD_PARTY_ASSETS.md) and [third-party licenses](LICENSES/) for the terms covering artwork, fonts and bundled dependencies. The production build includes third-party notices.
