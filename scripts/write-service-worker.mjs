/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

// scripts/write-service-worker.mjs: run after the build, once every output file is in dist/.
//   node scripts/write-service-worker.mjs dist scripts/sw.js.template
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

// The worker has its own update lifecycle. Maps, authoring guidance and crawler files
// are excluded if the generator is used with an external build directory.
const LEFT_OUT = [
  /^sw\.js$/,
  /\.map$/,
  /^(robots\.txt|sitemap\.xml|llms\.txt|og-image\.png)$/,
  /(^|\/)AGENTS\.md$/,
];
function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

export function writeServiceWorker(dist, template) {
  const files = {};
  const paths = [...walk(dist)]
    .map((full) => relative(dist, full).split(sep).join("/"))
    .sort();
  for (const path of paths) {
    if (LEFT_OUT.some((rule) => rule.test(path))) continue;
    const hash = createHash("sha256")
      .update(readFileSync(join(dist, path)))
      .digest("hex");
    files[path] = hash;
  }
  // The release is named by its contents, so an unchanged build writes a byte-identical sw.js.
  const source = readFileSync(template, "utf8");
  const release = createHash("sha256")
    .update(JSON.stringify(files))
    .update(source)
    .digest("hex")
    .slice(0, 16);
  const worker = source
    .replace("'__RELEASE__'", () => JSON.stringify(release))
    .replace("__FILES__", () => JSON.stringify(files, null, 2));
  writeFileSync(join(dist, "sw.js"), worker);
  return { release, files };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { release, files } = writeServiceWorker(
    process.argv[2] ?? "dist",
    process.argv[3] ?? "scripts/sw.js.template",
  );
  console.log(`sw.js: release ${release}, ${Object.keys(files).length} files`);
}
