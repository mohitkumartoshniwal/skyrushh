import { chromium, webkit } from "playwright";
import { preview } from "vite";
import { existsSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { join } from "node:path";

const review = process.argv.includes("--review");
const fullLap = process.argv.includes("--full-lap");
const checkDenial = process.argv.includes("--denied-xr");
const checkStartup = process.argv.includes("--startup");
const checkBoarding = process.argv.includes("--boarding");
const evidence = process.env.SKYRUSH_EVIDENCE || "evidence";
const engine = process.argv.includes("--webkit") ? webkit : chromium;
const server = await preview({
  configFile: false,
  build: { outDir: review ? ".tmp/review" : "dist" },
  preview: { host: "127.0.0.1", port: 43187 },
});
const base = server.resolvedUrls.local[0];
const issues = [];
mkdirSync(evidence, { recursive: true });
let browser;
try {
  browser = await engine.launch(
    engine === chromium
      ? {
          args: ["--enable-unsafe-swiftshader"],
          ...(existsSync(engine.executablePath()) ? {} : { channel: "msedge" }),
        }
      : {},
  );
  const viewports =
    checkDenial || checkStartup || checkBoarding
      ? []
      : fullLap
        ? [false]
        : [false, true];
  for (const mobile of viewports) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1366, height: 810 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    page.setDefaultTimeout(45000);
    page.on("pageerror", (e) => {
      console.log("page error", e.message);
      issues.push(e.message);
    });
    page.on("console", (e) => {
      if (e.type() === "error") {
        console.log("console error", e.text().slice(0, 180));
        issues.push(e.text().slice(0, 160));
      }
    });
    page.on("response", (r) => {
      if (r.status() >= 400) issues.push(r.url());
    });
    page.on("request", (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(base))
        issues.push("External request " + r.url());
    });
    const shot = async (name) => {
      await page.waitForTimeout(300);
      await page.screenshot({
        path: join(
          evidence,
          (engine === webkit ? "webkit-" : "") +
            (mobile ? "mobile-" : "") +
            name +
            ".jpg",
        ),
        quality: 88,
      });
    };
    const click = async (label) => {
      const button = page.getByRole("button", { name: label, exact: true });
      await (mobile ? button.tap() : button.click());
    };
    const choose = async (id) => {
      const b = page.locator("." + id);
      await (mobile ? b.tap() : b.click());
      await page.getByText("Start Ride").waitFor();
    };
    await page.goto(base);
    await page.locator(".ticket").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.locator("#vr").isHidden());
    assert.equal(await page.evaluate(() => !!window.parkTest), review);
    await shot("lobby");
    await click("Settings");
    await page.locator("input[type=range]").first().press("Home");
    await click("Close settings");
    await page.reload();
    await page.locator(".ticket").first().waitFor();
    assert.equal(
      await page.locator("input[type=range]").first().inputValue(),
      "0",
    );
    await click("Settings");
    await page.locator("input[type=range]").first().press("End");
    await click("Close settings");
    if (!fullLap) {
      await page.evaluate(() => {
        document.querySelector(".alpine").click();
        document.querySelector("#controls button:last-child").click();
      });
      await page.waitForTimeout(500);
      assert.ok(await page.locator(".ticket.alpine").isVisible());
      assert.ok(await page.locator("#hud").isHidden());
    }
    for (const id of ["alpine", "canyon"]) {
      await choose(id);
      assert.ok(
        await page.getByRole("button", { name: "Speed: 2×" }).isVisible(),
      );
      if (fullLap) {
        const start = performance.now();
        await click("Start Ride");
        await page.getByText("Ride Again").waitFor({ timeout: 240000 });
        assert.equal(
          await page.locator("#hud-progress").evaluate((el) => el.value),
          1,
        );
        console.log(
          "Complete production lap",
          id,
          ((performance.now() - start) / 1000).toFixed(1),
          "seconds including countdown",
        );
        await click("Lobby");
        continue;
      }
      await shot(id + "-station");
      await click("Start Ride");
      await click("Cancel");
      await page.getByText("Start Ride").waitFor();
      if (mobile) {
        const canvas = page.locator("canvas").first();
        const client =
          engine === chromium ? await page.context().newCDPSession(page) : null;
        if (client) {
          for (const [type, x, y] of [
            ["touchStart", 140, 310],
            ["touchMove", 236, 407],
            ["touchEnd", 0, 0],
          ])
            await client.send("Input.dispatchTouchEvent", {
              type,
              touchPoints: x ? [{ x, y }] : [],
            });
          await client.detach();
        } else await canvas.tap();
        await page.setViewportSize({ width: 844, height: 390 });
        await shot(id + "-landscape");
      } else {
        await page.mouse.move(400, 400);
        await page.mouse.down();
        await page.mouse.move(525, 471, { steps: 4 });
        await page.mouse.up();
      }
      if (review)
        assert.ok(
          await page.evaluate(() => Math.abs(window.parkTest.look.yaw) > 0.1),
        );
      await click("Face forward");
      await click("Start Ride");
      await page.getByText("Pause", { exact: true }).waitFor();
      const assertRideHud = async () => {
        assert.ok(await page.locator("#name").isHidden());
        assert.ok(await page.locator("#timer").isHidden());
        assert.equal(await page.locator("#controls button").count(), 1);
        const progress = await page.locator("#hud-progress").boundingBox();
        assert.ok(progress && progress.height <= 4);
      };
      await assertRideHud();
      if (mobile) {
        await page.setViewportSize({ width: 390, height: 844 });
        await assertRideHud();
        await page.setViewportSize({ width: 844, height: 390 });
      }
      await page.waitForTimeout(900);
      if (review) {
        assert.ok(await page.evaluate(() => window.parkTest.ride.distance > 0));
        await page.waitForFunction(
          () => window.parkTest.sound.activeSources > 0,
        );
        const crest = await page.evaluate(() => {
          const { route } = window.parkTest.ride;
          let highest = 0;
          for (let i = 1; i < route.points.length; i++) {
            if (route.points[i].y > route.points[highest].y) highest = i;
          }
          return highest / route.steps;
        });
        const samples = [
          ["peak", crest],
          ["look-down", crest],
          ["descent", 0.32],
          ["turn", 0.45],
          ["gate", id === "alpine" ? 0.544 : 0.625],
        ];
        if (!mobile)
          for (const [name, fraction] of samples) {
            await page.evaluate(
              ({ name, fraction }) => {
                const { ride, look } = window.parkTest;
                look.pitch = name === "look-down" ? -0.36 : 0;
                look.yaw = name === "look-down" ? -0.27 : 0;
                ride.distance = ride.route.length * fraction;
                ride.speed = 0;
              },
              { name, fraction },
            );
            await shot(id + "-" + name);
            if (name === "peak")
              console.log(
                id,
                "mono",
                await page.evaluate(async () => {
                  const { render, memory } =
                    window.parkTest.world.renderer.info;
                  const start = performance.now();
                  for (let i = 0; i < 15; i++)
                    await new Promise(requestAnimationFrame);
                  return {
                    calls: render.calls,
                    triangles: render.triangles,
                    geometries: memory.geometries,
                    msPerFrame: (performance.now() - start) / 15,
                  };
                }),
              );
          }
      }
      await click("Pause");
      await shot(id + "-paused");
      await click("Speed: 2×");
      assert.ok(
        await page.getByRole("button", { name: "Speed: 0.65×" }).isVisible(),
      );
      await click("Resume");
      await page.getByText("Pause", { exact: true }).waitFor();
      await assertRideHud();
      await click("Pause");
      await click("Speed: 0.65×");
      await click("Speed: 1×");
      await click("Speed: 1.25×");
      await click("Speed: 1.5×");
      assert.ok(
        await page.getByRole("button", { name: "Speed: 2×" }).isVisible(),
      );
      await click("Resume");
      if (review) {
        await page.evaluate(() => {
          Object.defineProperty(document, "hidden", {
            value: true,
            configurable: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
          delete document.hidden;
          document.dispatchEvent(new Event("visibilitychange"));
        });
        await page.getByText("Ride interrupted").waitFor();
        await click("Resume");
      }
      if (!mobile) {
        await page.mouse.click(260, 310);
        await page.keyboard.press("Space");
        await page.getByText("Resume", { exact: true }).waitFor();
        await click("Resume");
      }
      if (review) {
        await page.evaluate(() => {
          const r = window.parkTest.ride;
          r.distance = r.route.length - 0.12;
          r.speed = 0.5;
        });
        await page.getByText("Ride Again").waitFor();
        await shot(id + "-complete");
        await click("Ride Again");
        await page.getByText("Start Ride").waitFor();
        await click("Start Ride");
        await page.getByText("Pause", { exact: true }).waitFor();
        await page.evaluate(() => {
          const r = window.parkTest.ride;
          r.distance = r.route.length - 0.12;
          r.speed = 0.5;
        });
        await page.getByText("Other Ride").waitFor();
        await click("Other Ride");
        await page.getByText("Start Ride").waitFor();
        assert.equal(
          await page.locator("#name").textContent(),
          id === "alpine" ? "Canyon Rush" : "Alpine Escape",
        );
        await click("Back");
        await page.waitForFunction(
          () => window.parkTest.sound.activeSources === 0,
        );
      } else {
        await click("Pause");
        await click("Exit");
      }
      if (mobile) await page.setViewportSize({ width: 390, height: 844 });
      console.log("PASS", mobile ? "touch" : "desktop", id);
    }
    if (review && !mobile) {
      const counts = [];
      for (let i = 0; i < 4; i++) {
        await choose(i % 2 ? "alpine" : "canyon");
        await click("Back");
        await page.evaluate(() => new Promise(requestAnimationFrame));
        counts.push(
          await page.evaluate(
            () => window.parkTest.world.renderer.info.memory.geometries,
          ),
        );
        await page.waitForFunction(
          () => window.parkTest.sound.activeSources === 0,
        );
      }
      console.log("geometries after exit", counts);
      assert.ok(counts.at(-1) <= counts[0] + 1);
    }
    await page.close();
  }
  const fallback = await browser.newPage();
  await fallback.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await fallback.goto(base);
  await fallback.getByText(/needs WebGL 2/).waitFor({ timeout: 8000 });
  assert.ok(await fallback.getByRole("button", { name: "Retry" }).isVisible());
  assert.ok(await fallback.locator("#lobby").isHidden());
  await fallback.close();
  if (checkBoarding) {
    for (const mobile of [false, true]) {
      const page = await browser.newPage({
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1280, height: 720 },
        hasTouch: mobile,
        serviceWorkers: "block",
      });
      await page.addInitScript(() => {
        const start = OscillatorNode.prototype.start;
        window.playedOscillators = 0;
        OscillatorNode.prototype.start = function (...args) {
          window.playedOscillators++;
          return start.apply(this, args);
        };
      });
      await page.goto(base);
      await page.locator(".ticket.alpine").waitFor();
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      assert.equal(await page.evaluate(() => window.playedOscillators), 0);
      await page
        .getByRole("button", { name: "Test Sound", exact: true })
        .click();
      await page.getByText("Audio ready", { exact: true }).waitFor();
      await page.waitForFunction(() => window.playedOscillators > 0);
      await page
        .getByRole("button", { name: "Close settings", exact: true })
        .click();
      await page.context().setOffline(true);
      for (const ride of ["alpine", "canyon"]) {
        const ticket = page.locator(".ticket." + ride);
        // A presenting headset can stop delivering window frames while
        // immersive frames continue. Keep input and timers available.
        await ticket.evaluate((button) => {
          const original = window.requestAnimationFrame;
          const frames = [];
          button.addEventListener(
            "click",
            () => {
              window.requestAnimationFrame = (callback) =>
                -frames.push(callback);
              window.resumePageFrames = () => {
                window.requestAnimationFrame = original;
                frames.forEach((callback) => original.call(window, callback));
              };
            },
            { capture: true, once: true },
          );
        });
        await (mobile ? ticket.tap() : ticket.click());
        try {
          await page
            .getByRole("button", { name: "Start Ride" })
            .waitFor({ timeout: 4000 });
        } finally {
          await page.evaluate(() => window.resumePageFrames?.());
        }
        await page.getByRole("button", { name: "Back", exact: true }).click();
      }
      await page.close();
      console.log(
        "PASS both rides board without network or page frames",
        mobile ? "touch" : "desktop",
      );
    }
  }
  if (checkStartup) {
    const startup = await browser.newPage({ serviceWorkers: "block" });
    let resume;
    const release = new Promise((resolve) => (resume = resolve));
    await startup.route("**/assets/*.js", async (route) => {
      await release;
      await route.continue();
    });
    try {
      await startup.goto(base, { waitUntil: "commit" });
      await startup.getByText("Loading SkyRushh…", { exact: true }).waitFor();
      assert.ok(await startup.locator("#startup-progress").isVisible());
      assert.ok(
        await startup.getByRole("heading", { name: "SkyRushh" }).isHidden(),
      );
      assert.ok(await startup.getByText("Choose your ride").isHidden());
      await startup.screenshot({ path: join(evidence, "startup-loading.png") });
    } finally {
      resume();
    }
    for (const name of [/Alpine Escape/, /Canyon Rush/]) {
      await startup.getByRole("button", { name }).waitFor();
    }
    assert.ok(await startup.locator("#startup").isHidden());
    assert.ok(
      await startup.evaluate(() =>
        document.fonts.check('400 72px "Racing Sans One"'),
      ),
    );
    await startup.close();

    const failed = await browser.newPage({ serviceWorkers: "block" });
    await failed.route("**/assets/*.js", (route) => route.abort());
    await failed.goto(base);
    await failed.getByRole("button", { name: "Retry" }).waitFor();
    assert.ok(await failed.locator("#lobby").isHidden());
    assert.ok(await failed.locator("#startup-progress").isHidden());
    await failed.unroute("**/assets/*.js");
    await failed.getByRole("button", { name: "Retry" }).click();
    await failed.getByRole("button", { name: /Alpine Escape/ }).waitFor();
    await failed.close();
    console.log(
      "PASS loading screen before app assets, seamless lobby reveal, WebGL fallback and retry",
    );
  }
  if (checkDenial) {
    const denied = await browser.newPage();
    await denied.addInitScript(() => {
      Object.defineProperty(window, "AudioContext", { value: undefined });
      Object.defineProperty(window, "webkitAudioContext", { value: undefined });
      const xr = Object.assign(new EventTarget(), {
        isSessionSupported: async () => true,
        requestSession: async () => {
          throw new DOMException("Testing declined session", "NotAllowedError");
        },
      });
      Object.defineProperty(navigator, "xr", { value: xr });
    });
    await denied.goto(base);
    await denied.getByRole("button", { name: "Enter VR" }).click();
    await denied.getByText("VR could not start.", { exact: false }).waitFor();
    await denied.locator(".alpine").click();
    await denied.getByRole("button", { name: "Start Ride" }).waitFor();
    await denied.getByRole("button", { name: "Start Ride" }).click();
    await denied.getByRole("button", { name: "Pause" }).waitFor();
    console.log(
      "PASS denied XR stays in browser and rides start without Web Audio",
    );
    await denied.close();
  }
  assert.deepEqual(issues, []);
} finally {
  await browser?.close();
  await server.close();
}
