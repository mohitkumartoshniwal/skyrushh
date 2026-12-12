import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// These npm archives omit a notice. Keep the upstream text with the release.
const upstreamNotices = {
  "@drawcall/uikitml@0.1.8": "LICENSES/uikitml.txt",
  "yoga-layout@3.2.1": "LICENSES/yoga-layout.txt",
};

function bundledPackageRoots(bundle) {
  const roots = new Set();
  const dependencyDirectory = "/node_modules/";
  for (const chunk of Object.values(bundle)) {
    if (chunk.type !== "chunk") continue;
    for (const [id, info] of Object.entries(chunk.modules)) {
      if (info.renderedLength === 0) continue;
      const start = id.lastIndexOf(dependencyDirectory);
      if (start < 0 || id.startsWith("\0")) continue;
      const packageStart = start + dependencyDirectory.length;
      const name = id.slice(packageStart).match(/^(?:@[^/]+\/)?[^/]+/)?.[0];
      if (name) roots.add(id.slice(0, packageStart + name.length));
    }
  }
  return roots;
}

export function collectWorkerPackages(workerPackages) {
  return {
    name: "skyrushh-worker-packages",
    generateBundle(_output, bundle) {
      for (const root of bundledPackageRoots(bundle)) workerPackages.add(root);
    },
  };
}

export function bundleNotices(workerPackages) {
  return {
    name: "skyrushh-bundle-notices",
    apply: "build",
    generateBundle(_output, bundle) {
      const notices = new Map();
      const missing = [];
      const packages = new Set([
        ...bundledPackageRoots(bundle),
        ...workerPackages,
      ]);
      for (const root of packages) {
        const pkg = JSON.parse(
          readFileSync(join(root, "package.json"), "utf8"),
        );
        const id = `${pkg.name}@${pkg.version}`;
        const bundled = readdirSync(root, { withFileTypes: true })
          .filter(
            (file) =>
              file.isFile() &&
              /^(license|licence|copying|notice)(\.|$)/i.test(file.name),
          )
          .map((file) => join(root, file.name))
          .sort();
        const upstream = upstreamNotices[id];
        if (upstream) bundled.push(upstream);
        if (bundled.length === 0) {
          missing.push(id);
          continue;
        }
        const text = bundled
          .map((file) => readFileSync(file, "utf8").trim())
          .join("\n\n");
        notices.set(
          id,
          `${id} (${pkg.license ?? (upstream ? "MIT" : "see notice")})\n\n${text}`,
        );
      }
      if (missing.length) {
        this.error(`Missing distribution notices for ${missing.join(", ")}`);
      }
      this.emitFile({
        type: "asset",
        fileName: "THIRD_PARTY_NOTICES.txt",
        source:
          [...notices.keys()]
            .sort()
            .map((id) => notices.get(id))
            .join("\n\n" + "-".repeat(72) + "\n\n") + "\n",
      });
    },
  };
}
