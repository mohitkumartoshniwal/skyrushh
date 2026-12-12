# SkyRushh contributor guidance

This root file is the canonical agent guide for the repository. Apply it throughout the project. The IWSDK starter can generate local helpers and nested guidance. Keep that generated material out of Git and out of the deployment.

## Start here

- Read [README.md](README.md) for setup, controls and offline play.
- Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing startup, ride state, XR input, rendering or offline behavior.
- Read [docs/VERIFICATION.md](docs/VERIFICATION.md) for test coverage and [docs/DEVICE-CHECKS.md](docs/DEVICE-CHECKS.md) before checking physical devices.
- Use Node 24 and npm. Install with `npm ci` and keep `package-lock.json` in sync with `package.json`.

## Implementation

- Keep the ride clock, phases and comfort limits in `src/ride.ts` and `src/routes.ts`. The browser HUD and spatial dashboard read the same ride state.
- `iwsdk.config.json` configures the IWSDK world. The scene JSON places authored objects, `src/assets.ts` declares runtime resources, and `public/ui/dashboard.uikitml` defines the spatial dashboard. Keep IDs aligned with `src/xr-dashboard.ts`.
- Build procedural track and scenery on demand. Keep loading distinct from ride progress, and allow navigation or interruption while preparing a ride. XR rendering can suspend the page animation frame loop.
- Keep audio unlock inside a user gesture. Keep playback opt-in and preserve the ability to play silently.
- Keep browser and XR movement explicit after boarding, interruption and replay. Preserve independent head movement and the comfort controls.
- The production build produces a versioned service worker. Preserve the previous complete cache while a new version downloads and wait for the lobby before applying an update.
- Add any distributable asset to the build allowlist and update [THIRD_PARTY_ASSETS.md](THIRD_PARTY_ASSETS.md) with its origin and license. XR interactions use IWSDK's aiming rays and hover feedback. Check both hands and controllers when updating the SDK.

## Before handing off

- Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Run the Playwright browser and PWA checks for changes to runtime behavior or deployment.
- For XR changes, run the relevant emulator check and state what still needs physical verification.
- Keep reports, private briefs, machine-local URLs, credentials, certificates and tool settings out of Git and `dist/`. Communicate deployment or publication separately from local validation.
