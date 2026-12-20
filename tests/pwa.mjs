import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";
import { preview } from "vite";
import { writeServiceWorker } from "../scripts/write-service-worker.mjs";

await mkdir(".tmp", { recursive: true });
const work = await realpath(".tmp");
const release = await mkdtemp(join(work, "pwa-check-"));
let server;
let browser;
try {
  await cp("dist", release, { recursive: true });
  server = await preview({
    configFile: false,
    build: { outDir: release },
    preview: { host: "127.0.0.1", port: 43188 },
  });
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch({
    args: ["--enable-unsafe-swiftshader"],
    ...(existsSync(chromium.executablePath()) ? {} : { channel: "msedge" }),
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  const ready = () =>
    page.waitForFunction(
      () => navigator.serviceWorker.controller?.state === "activated",
    );
  const board = async (id) => {
    await page.locator("." + id).click();
    await page.getByRole("button", { name: "Start Ride" }).waitFor();
  };
  await page.goto(url);
  await ready();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByText("Offline copy ready.", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Close settings", exact: true })
    .click();
  const manifestUrl = new URL(
    await page.locator('link[rel="manifest"]').getAttribute("href"),
    url,
  );
  const manifest = await (await context.request.get(manifestUrl.href)).json();
  assert.equal(manifest.name, "SkyRushh");
  assert.equal(manifest.short_name, "SkyRushh");
  assert.equal(manifest.display, "standalone");
  assert.equal(new URL(manifest.start_url, manifestUrl).href, url);
  assert.equal(new URL(manifest.scope, manifestUrl).href, url);
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const icon of manifest.icons) {
    const response = await context.request.get(
      new URL(icon.src, manifestUrl).href,
    );
    assert.ok(response.ok());
    const { width, height, hasAlpha } = await sharp(
      await response.body(),
    ).metadata();
    assert.equal(`${width}x${height}`, icon.sizes);
    assert.equal(hasAlpha, false);
  }
  const cdp = await context.newCDPSession(page);
  assert.deepEqual(
    (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors,
    [],
  );
  await cdp.detach();
  console.log(
    "PASS Chromium installability, manifest scope, and icon dimensions",
  );

  await context.setOffline(true);
  await page.goto(url + "?offline=1");
  await ready();
  await page.getByRole("heading", { name: "SkyRushh", exact: true }).waitFor();
  await page.waitForFunction(() => {
    const posters = [...document.querySelectorAll("#rides img")];
    return (
      posters.length === 2 && posters.every((poster) => poster.naturalWidth > 0)
    );
  });
  for (const id of ["alpine", "canyon"]) {
    await board(id);
    await page.getByRole("button", { name: "Start Ride" }).click();
    await page.getByRole("button", { name: "Pause", exact: true }).waitFor();
    await page.waitForFunction(
      () => document.querySelector("#hud-progress").value > 0,
    );
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Exit", exact: true }).click();
  }
  await context.setOffline(false);
  console.log("PASS offline reload, both posters load, and both rides move");

  const second = await context.newPage();
  await second.goto(url);
  await second.locator(".alpine").waitFor();
  await board("alpine");
  await page.getByRole("button", { name: "Start Ride" }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).waitFor();
  const html = join(release, "index.html");
  await writeFile(
    html,
    (await readFile(html, "utf8")).replace(
      "<head>",
      '<head><meta name="pwa-release-test" content="updated">',
    ),
  );
  writeServiceWorker(release, "scripts/sw.js.template");
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
  });
  const hasUpdate = async () =>
    Boolean((await navigator.serviceWorker.getRegistration())?.waiting);
  await page.waitForFunction(hasUpdate);
  assert.equal(await page.locator('meta[name="pwa-release-test"]').count(), 0);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Resume", exact: true }).waitFor();
  await page.getByRole("button", { name: "Exit", exact: true }).click();
  assert.ok(await page.evaluate(hasUpdate));
  assert.equal(
    await second.locator('meta[name="pwa-release-test"]').count(),
    0,
  );
  await second.close();
  await board("canyon");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page
    .locator('meta[name="pwa-release-test"]')
    .waitFor({ state: "attached" });
  await context.setOffline(true);
  await page.reload();
  await page
    .locator('meta[name="pwa-release-test"]')
    .waitFor({ state: "attached" });
  assert.equal(
    await page.evaluate(
      async () =>
        (await caches.keys()).filter((k) => k.startsWith("skyrush-release-"))
          .length,
    ),
    1,
  );
  console.log(
    "PASS update waits during a ride and with another tab open, then replaces the cached release",
  );
} finally {
  await browser?.close();
  await server?.close();
  // Delete only this run's generated fixture under the resolved temporary folder.
  const path = await realpath(release);
  if (dirname(path) === work) await rm(path, { recursive: true });
}
