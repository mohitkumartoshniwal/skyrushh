import { mkdir, copyFile } from "node:fs/promises";

const assetNotices = [
  "barlow-condensed",
  "barlow",
  "inter",
  "iwsdk",
  "racing-sans-one",
  "super-three",
  "uikit-horizon",
  "uikit-lucide",
  "uikit",
  "uikitml",
  "webxr-input-profiles",
  "yoga-layout",
];

await mkdir("dist/LICENSES", { recursive: true });
for (const file of [
  "LICENSE",
  "THIRD_PARTY_ASSETS.md",
  ...assetNotices.map((name) => `LICENSES/${name}.txt`),
]) {
  await copyFile(file, `dist/${file}`);
}
