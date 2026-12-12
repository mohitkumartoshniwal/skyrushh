/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { iwsdkDev } from "@iwsdk/vite-plugin-dev";
import { defineConfig } from "vite";
import {
  bundleNotices,
  collectWorkerPackages,
} from "./scripts/bundle-notices.mjs";
import { publishPublicAssets } from "./scripts/public-assets.mjs";

const workerPackages = new Set<string>();

export default defineConfig({
  plugins: [iwsdkDev(), publishPublicAssets(), bundleNotices(workerPackages)],
  worker: { plugins: () => [collectWorkerPackages(workerPackages)] },
  server: {
    host: "0.0.0.0",
    port: Number(process.env.SKYRUSH_DEV_PORT ?? 8093),
    open: false,
    watch: { ignored: ["**/.tmp/**", "**/evidence/**"] },
  },
  build: {
    outDir: "dist",
    copyPublicDir: false,
    sourcemap: false,
    target: "esnext",
    rollupOptions: { input: "./index.html" },
  },
  esbuild: { target: "esnext" },
  // @drawcall/uikitml otherwise pulls a second three/@pmndrs/uikit graph
  // (its own three vs the app's super-three alias). Duplicate Component classes break
  // instanceof checks → "Only pmndrs/uikit components can be added as children".
  resolve: {
    dedupe: [
      "three",
      "@pmndrs/uikit",
      "@pmndrs/uikit-horizon",
      "@pmndrs/uikit-lucide",
    ],
  },
  optimizeDeps: {
    exclude: ["@babylonjs/havok"],
    include: [
      "three",
      "@pmndrs/uikit",
      "@pmndrs/uikit-horizon",
      "@pmndrs/uikit-lucide",
      "@drawcall/uikitml",
    ],
    esbuildOptions: { target: "esnext" },
  },
  publicDir: "public",
  base: "./",
});
