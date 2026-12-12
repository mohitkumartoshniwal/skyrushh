# SkyRushh assets and attribution

This inventory covers shipped artwork, fonts, procedural assets and runtime libraries. The production build emits `THIRD_PARTY_NOTICES.txt` for code present in the Vite bundle.

| Files | Origin and rights | Use |
| --- | --- | --- |
| `public/posters/skyrushh-alpine.webp`, `public/posters/skyrushh-canyon.webp` | Generated for this project with OpenAI image generation. No CC0 claim. | Resized to 1152 px wide and encoded as WebP. Menu illustration only. |
| `public/skyrushh-sky.svg`, `src/park.ts`, `src/audio.ts` | Original SkyRushh code, MIT | Lobby backdrop, runtime geometry, two original stereo arrangements, stereo wind and rumble, lift effects and distance-panned bird and canyon calls. |
| `public/icons/*.png` | Original SkyRushh coaster artwork, MIT | Launcher icons, favicon and Apple touch icon rasterized by `scripts/generate-pwa-assets.mjs`. |
| Latin Barlow 600/700 and Barlow Condensed 700 | [Barlow Project Authors](https://github.com/jpt/barlow), SIL OFL 1.1. See [Barlow](LICENSES/barlow.txt) and [Barlow Condensed](LICENSES/barlow-condensed.txt). | Unmodified WOFF and WOFF2 from Fontsource, bundled by Vite. |
| Latin Racing Sans One 400 | [Pablo Impallari and Rodrigo Fuenzalida](https://fonts.google.com/specimen/Racing+Sans+One), SIL OFL 1.1. See [notice](LICENSES/racing-sans-one.txt). | Unmodified Fontsource WOFF and WOFF2 wordmark. |
| Scaffold, immersive UI and input rays | [Meta IWSDK](https://github.com/meta/immersive-web-sdk), [MIT notice](LICENSES/iwsdk.txt). Other packages retain their respective licenses. | Adapted project configuration and starter structure. Runtime dependencies are pinned in the npm lockfile. |
| Three.js runtime and UIKit packages | [Three.js and Super Three](LICENSES/super-three.txt), [UIKit](LICENSES/uikit.txt), [UIKit Horizon](LICENSES/uikit-horizon.txt) and [UIKit Lucide](LICENSES/uikit-lucide.txt). | Package notices shipped with the static build. |
| UIKitML renderer | [UIKitML](https://github.com/drawcall-ai/uikitml), [MIT notice](LICENSES/uikitml.txt). | IWSDK uses UIKitML to load the spatial dashboard. npm metadata for `@drawcall/uikitml@0.1.8` declares MIT. The package tarball omits the notice, so the build includes the upstream notice. |
| Yoga Layout | [Yoga 3.2.1](https://github.com/facebook/yoga/tree/v3.2.1), [MIT notice](LICENSES/yoga-layout.txt). | UIKit uses Yoga for layout. The npm archive omits the notice, so the build includes the notice from the tagged source. |
| Inter used by the UIKit dashboard | [The Inter Project Authors](https://github.com/rsms/inter), [SIL OFL 1.1 notice](LICENSES/inter.txt). | Glyph atlas provided by the UIKit dependency. |
| Controller profile mappings bundled by IWSDK | [WebXR Input Profiles 1.0.20](https://www.npmjs.com/package/@webxr-input-profiles/assets/v/1.0.20), [MIT notice](LICENSES/webxr-input-profiles.txt). | Maps supported controllers to their input actions. |
| `docs/media/skyrushh-lobby.jpg` | Playwright screenshot of SkyRushh with the same artwork and fonts as the lobby. | GitHub README illustration. |

Ride scenery, carriage and score use original procedural assets. The app serves fonts and lobby artwork from its own origin.
