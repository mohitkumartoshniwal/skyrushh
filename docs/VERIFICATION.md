# Testing SkyRushh

From the project directory with Node 24 and `npm ci` completed, run:

```bash
npm run lint
npm run typecheck
npm test
npm audit --audit-level=high
npm run build
npx playwright install chromium
npm run test:browser
npm run test:browser -- --startup --boarding --denied-xr
npm run test:pwa
```

| Check | Coverage |
| --- | --- |
| `npm test` | Lap timing and speed changes, route frames and banking, rail continuity and gauge, station clearance and settings recovery. |
| `npm run test:browser` | Production Chromium with desktop and touch viewports. Both rides, countdown, drag, pause and resume, audio settings and exit. Detects browser errors, failed assets and unexpected external requests. |
| `npm run test:browser -- --startup --boarding --denied-xr` | Delayed and failed startup, boarding when page animation frames stop, user-gesture audio and browser play after denied XR entry. |
| `npm run test:pwa` | Chromium installability, manifest and icons, offline reload with both posters and rides, and update deferral during a ride or with another tab open. |
| `npm run test:review` | Separate test build for deterministic ride landmarks, render statistics, completion, and resource cleanup. The production build excludes the review controls. |
| `npm run test:browser -- --full-lap` | Complete two production laps in real time. |
| `npm run test:browser -- --webkit` | Optional WebKit check after `npx playwright install webkit`. Tests the touch layout and tap interaction as well as desktop. |

The [CI workflow](../.github/workflows/ci.yml) runs the static checks and Chromium production suites on Ubuntu. The Playwright scripts start their own loopback servers from the production build. Set `SKYRUSH_EVIDENCE` to direct screenshots away from the default ignored `evidence/` directory.

## Immersive verification

Install Playwright Chromium, start the managed IWSDK runtime in one terminal, and run an emulator check in another.

```bash
npx iwsdk dev up --ai-mode agent --foreground
npm run test:xr -- --boarding
npm run test:xr -- --settings
npm run test:xr -- --hands
```

The emulator exercises the dashboard, controller and hand rays, headset pose, sound controls and session transitions. Close it with `npm run dev:down` when finished. Validate physical headset comfort, frame timing, real input, audio output and PWA installation with the [device checklist](DEVICE-CHECKS.md).

## Profiling notes

Use `npm run test:review` for reproducible browser measurements. Record render calls, submitted triangles, viewport and browser settings. Use a physical Quest for headset frame timing and heat measurements.
