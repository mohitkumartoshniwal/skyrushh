# SkyRushh architecture

SkyRushh is a static Vite application. HTML, styling and WebGL 2 provide the desktop and mobile experience. IWSDK supplies the Three.js world, immersive WebXR lifecycle and XR input. Both interfaces drive the same ride simulation. The game has no API, accounts or analytics integration.

## Source map

| Area | Files | Responsibility |
| --- | --- | --- |
| Startup | [`index.html`](../index.html), [`index.ts`](../src/index.ts) | Show loading or retry, initialize the world, prepare lobby fonts and art, then offer offline installation. |
| World | [`park-system.ts`](../src/park-system.ts), [`iwsdk.config.json`](../iwsdk.config.json), [`main.iwsdk.scene.json`](../public/scenes/main.iwsdk.scene.json) | Manage sessions, actions, rider and camera transforms, visibility interruptions and scene cleanup. |
| Interfaces | [`browser.ts`](../src/browser.ts), [`xr-dashboard.ts`](../src/xr-dashboard.ts), [`dashboard.uikitml`](../public/ui/dashboard.uikitml) | Render ride status and map browser or XR input to shared actions. |
| Simulation | [`ride.ts`](../src/ride.ts), [`routes.ts`](../src/routes.ts) | Define ride state, track geometry sampling, speed, braking, pose and ETA. |
| Rendering | [`park.ts`](../src/park.ts), [`track-mesh.ts`](../src/track-mesh.ts), [`terrain.ts`](../src/terrain.ts), [`scenery-batch.ts`](../src/scenery-batch.ts) | Construct scenery, continuous rails, track supports and the carriage with reusable geometry. |
| Sound | [`audio.ts`](../src/audio.ts) | Synthesize ride audio and store audio and comfort preferences. |
| Offline | [`offline.ts`](../src/offline.ts), [`install.ts`](../src/install.ts), [`sw.js.template`](../scripts/sw.js.template) | Install the PWA, save verified releases and coordinate when a waiting worker can activate. |

## Startup and boarding

```mermaid
sequenceDiagram
    participant Rider
    participant Shell as Startup page
    participant World as IWSDK world
    participant Park as Ride system
    Rider->>Shell: Open SkyRushh
    Shell->>World: Verify WebGL 2 and initialize
    Shell->>Shell: Prepare fonts and lobby artwork
    Shell-->>Rider: Show browser lobby or retry
    opt Immersive session
        Rider->>World: Enter VR
        World-->>Rider: Attach dashboard to the XR lobby
    end
    Rider->>Park: Select a ride
    Park-->>Rider: Show track preparation
    Park->>Park: Yield with a timer, then build geometry locally
    Park-->>Rider: Board the stationary car
    Rider->>Park: Confirm readiness in VR and start
    Park-->>Rider: Countdown, movement and progress
```

The startup shell stays visible during initialization so the lobby never flashes with unfinished styles or raw headings. Once the lobby is usable, the service worker begins saving files in the background. Ride selection yields before constructing the scene, giving the interface time to show the preparation state. A window animation frame can be suspended while XR owns the frame loop, so the deferred construction uses a timer. The ride generates geometry from the code already loaded.

```mermaid
stateDiagram-v2
    [*] --> Lobby
    Lobby --> Loading: Choose a ride
    Loading --> Boarding: Track ready
    Loading --> Error: Build failed
    Error --> Loading: Retry
    Boarding --> Countdown: Start
    Countdown --> Boarding: Cancel or interrupt
    Countdown --> Riding: Countdown ends
    Riding --> Braking: Approach station
    Riding --> Paused: Pause or interrupt
    Braking --> Paused: Pause or interrupt
    Paused --> Riding: Resume
    Braking --> Complete: Stop at station
    Complete --> Boarding: Replay
    Complete --> Loading: Switch ride
    Boarding --> Lobby: Exit
    Paused --> Lobby: Exit
    Complete --> Lobby: Exit
```

The ride reads the same route frames used to place the rails. Browser dragging adds a look offset. In XR, IWSDK supplies headset orientation and the app moves the rider origin with the car. The dashboard highlights the target of the aiming ray and accepts trigger presses or pinches. A controller grip or a look-away pinch opens pause controls. Session or page interruptions pause movement and require the rider to resume. SkyRushh unlocks Web Audio from a user action and stores audio and comfort preferences in `localStorage`.

The browser HUD collapses to a progress bar and a Pause button while the car is moving. The spatial dashboard is hidden during movement and reappears when paused. The pinch shortcut checks headset direction relative to the car, so it works while the dashboard is hidden.

The ride defaults to 1.25×. Before departure or while paused, riders can cycle through 0.65×, 1×, 1.25×, and 1.5×. The route computes target speeds and remaining-time estimates for all four settings. Faster sections stay within the same cornering and station-braking limits, with gradual changes in speed.

## Offline and release updates

```mermaid
sequenceDiagram
    participant Page as SkyRushh page
    participant Host as Static HTTPS origin
    participant Worker as Service worker
    participant Cache as Cache Storage
    Page->>Host: Load app shell and runtime assets
    Page->>Worker: Register after the lobby opens
    Worker->>Host: Request missing or changed files
    Worker->>Cache: Store responses after checking their hashes
    Worker-->>Page: Complete release available offline
    opt Subsequent release
        Worker->>Cache: Reuse matching files from the previous release
        Worker->>Host: Download changed files with bounded concurrency
        Worker-->>Page: Wait during play or while other tabs are open
        Page->>Worker: Activate from a single idle lobby or next visit
        Worker->>Cache: Serve the new release and retire old copies
    end
```

Cache Storage holds URL-addressed assets so the service worker can respond to normal browser fetches with the exact stored response. The browser HTTP cache can still save network transfers during installation. The game has no records that require IndexedDB. Storage quota and retention are controlled by the browser, so offline availability is confirmed by the app. Clearing site data also clears saved settings and the offline release.

## Build output

The release includes JavaScript, styles, fonts, two WebP posters, a lobby backdrop, scene and dashboard files, PWA icons and notices. The park, rails and audio are generated on the device. The [asset inventory](../THIRD_PARTY_ASSETS.md) records provenance and license terms.

```mermaid
flowchart LR
    Source[Source and locked dependencies] --> Icons[Generate PWA icons]
    Icons --> Build[Bundle app with Vite]
    Assets[Allowlisted public files] --> Build
    Build --> Notices[Add license notices]
    Notices --> Worker[Hash files and write service worker]
    Worker --> Dist[Static dist directory]
    Dist --> CI[Playwright browser and PWA checks]
    Dist --> Host[Static HTTPS hosting]
```

The build copies only known runtime assets from `public/` and emits notices for bundled packages. Local briefs, screenshots from test runs and SDK authoring files stay in the workspace. The deployment revalidates the shell, manifest and service worker and lets browsers cache content-hashed Vite assets for a year.
