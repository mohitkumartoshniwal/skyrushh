import { copyFile, mkdir, realpath } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

// `public/` is also an IWSDK authoring directory. Publish only runtime assets.
export const publicAssets = [
  "manifest.webmanifest",
  "skyrushh-sky.svg",
  "scenes/main.iwsdk.scene.json",
  "ui/dashboard.uikitml",
  "posters/skyrushh-alpine.webp",
  "posters/skyrushh-canyon.webp",
  "icons/skyrushh-apple-touch-icon.png",
  "icons/skyrushh-favicon-32.png",
  "icons/skyrushh-icon-192.png",
  "icons/skyrushh-icon-512.png",
  "icons/skyrushh-icon-maskable-512.png",
];

export function publishPublicAssets() {
  return {
    name: "skyrushh-public-assets",
    apply: "build",
    async writeBundle(output) {
      const publicRoot = await realpath("public");
      const outputRoot = resolve(output.dir);
      await Promise.all(
        publicAssets.map(async (file) => {
          const source = join(publicRoot, file);
          if ((await realpath(source)) !== source) {
            throw new Error(
              `Public asset must be a regular project file: ${file}`,
            );
          }
          const target = join(outputRoot, file);
          await mkdir(dirname(target), { recursive: true });
          await copyFile(source, target);
        }),
      );
    },
  };
}
