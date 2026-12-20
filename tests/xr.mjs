import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
const cli = spawn(
  process.execPath,
  ["node_modules/@iwsdk/cli/bin/iwsdk.js", "mcp", "stdio"],
  { windowsHide: true, stdio: ["pipe", "pipe", "inherit"] },
);
const lines = createInterface({ input: cli.stdout })[Symbol.asyncIterator]();
let sequence = 0;
const evidence = process.env.SKYRUSH_EVIDENCE || "evidence";
async function send(method, params, notify = false) {
  const id = notify ? undefined : ++sequence;
  cli.stdin.write(
    JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
  );
  if (notify) return;
  while (true) {
    const { value, done } = await lines.next();
    if (done) throw Error("IWSDK CLI closed");
    if (!value.startsWith("{")) continue;
    const packet = JSON.parse(value);
    if (packet.id !== id) continue;
    if (packet.error || packet.result.isError)
      throw Error(
        JSON.stringify(packet.error ?? packet.result.content).slice(0, 450),
      );
    return packet.result;
  }
}
async function call(name, args = {}) {
  const result = await send("tools/call", { name, arguments: args });
  const data = result.content.find((x) => x.type === "text")?.text;
  return data ? JSON.parse(data) : result.structuredContent;
}
async function capture(name) {
  const result = await call("browser_screenshot");
  copyFileSync(
    result.screenshotPath ?? result.data.screenshotPath,
    join(evidence, "xr-" + name + ".png"),
  );
}
try {
  mkdirSync(evidence, { recursive: true });
  await send("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "skyrushh", version: "1" },
  });
  await send("notifications/initialized", {}, true);
  const status = () => call("xr_get_session_status");
  assert.equal((await status()).runtimeKind, "emulated");
  if ((await status()).sessionActive) {
    await call("xr_end_session");
    await wait(500);
  }
  await call("xr_accept_session");
  await wait(800);
  assert.equal((await status()).sessionMode, "immersive-vr");
  const find = async (name) =>
    (await call("ecs_find_entities", { namePattern: name })).entities.find(
      (x) => x.name === name,
    ).entityIndex;
  const panel = await find("Dashboard"),
    root = await find("SkyRushh");
  const state = async () =>
    (await call("ecs_query_entity", { entityIndex: root })).components.find(
      (x) => x.componentId === "RideStatus",
    ).values;
  const control = async (id) =>
    (await call("ui_inspect", { entityIndex: panel, selector: "#" + id }))
      .elements[0];
  await call("xr_set_input_mode", { mode: "controller" });
  let device = "controller-right";
  await call("xr_set_transform", {
    device,
    position: { x: 0.25, y: 1.35, z: -0.35 },
  });
  await wait(500);
  await call("xr_set_transform", {
    device: "headset",
    position: { x: 0, y: 1.6, z: 0 },
  });
  await call("xr_look_at", {
    device: "headset",
    target: { x: 0, y: 1.6, z: -3 },
  });
  await capture("lobby");
  async function aim(id) {
    const { phase } = await state();
    const columns = {
      primary: -0.305,
      secondary: 0,
      leave: 0.305,
      sound: -0.305,
      comfort: 0,
      mix: 0.305,
      music: -0.305,
      effects: 0,
      ambience: 0.305,
    };
    const extra = ["sound", "comfort", "mix"].includes(id);
    const levels = ["music", "effects", "ambience"].includes(id);
    const x = columns[id] * (phase === "countdown" ? 0.5 : 1);
    // UIKit centers the entire dashboard, so revealing the audio row also
    // shifts the centers of the rows above it.
    const start = levels ? -0.15 : extra ? -0.07 : 0;
    for (const offset of [0, -0.03, 0.03, -0.06, 0.06, -0.09, 0.09].map(
      (d) => d + start,
    )) {
      await call("xr_look_at", {
        device,
        target: { x, y: 1.6 + offset, z: -1.55 },
      });
      await wait(120);
      if ((await control(id)).state.hovered) return;
    }
    throw Error("Ray missed " + id + " " + JSON.stringify(await control(id)));
  }
  async function click(id) {
    await aim(id);
    await call("xr_select", { device, duration: 0.2 });
    await wait(450);
    console.log(id, await state());
  }
  async function head(x, y, z) {
    await call("xr_set_transform", {
      device: "headset",
      position: { x, y, z },
    });
  }
  async function look(x, y, z) {
    await call("xr_look_at", { device: "headset", target: { x, y, z } });
  }
  async function seek(fraction) {
    await call("ecs_set_component", {
      entityIndex: root,
      componentId: "RideReview",
      field: "seek",
      value: fraction,
    });
  }
  async function grip() {
    for (const value of [1, 0]) {
      await call("xr_set_gamepad_state", {
        device,
        buttons: [{ index: 1, value }],
      });
      await wait(200);
    }
  }
  if (process.argv.includes("--boarding")) {
    await call("xr_set_connected", {
      device: "controller-left",
      connected: false,
    });
    for (const ride of ["alpine", "canyon"]) {
      await click(ride === "alpine" ? "primary" : "secondary");
      assert.equal((await state()).ride, ride);
      assert.equal((await state()).phase, "boarding");
      if (ride === "alpine") await click("primary");
      assert.match(
        (await control("detail")).text,
        /Track ready\. About [1-9]\d* sec\./,
      );
      assert.equal((await control("secondary")).text, "Speed: 1.5x");
      await capture(ride + "-boarding");
      await click("leave");
      assert.equal((await state()).phase, "lobby");
    }
    await call("xr_set_connected", {
      device: "controller-left",
      connected: true,
    });
    console.log("PASS IWER boards both rides and displays a nonzero estimate");
  } else if (process.argv.includes("--settings")) {
    // Isolate hover from the right-hand ray used for the click.
    await call("xr_set_connected", {
      device: "controller-left",
      connected: false,
    });
    for (const [button, field] of [
      ["sound", "muted"],
      ["comfort", "vignette"],
    ]) {
      const before = (await state())[field];
      await click(button);
      assert.equal((await state())[field], !before);
      await click(button);
      assert.equal((await state())[field], before);
    }
    await click("mix");
    for (const level of ["music", "effects", "ambience"]) {
      const before = (await state())[level];
      await click(level);
      assert.equal(
        (await state())[level],
        before >= 100 ? 0 : Math.min(100, before + 10),
      );
    }
    await capture("audio-mix");
    await call("xr_set_connected", {
      device: "controller-left",
      connected: true,
    });
    console.log("PASS XR mute, vignette and all three audio levels");
  } else {
    for (const ride of ["alpine", "canyon"]) {
      await click(ride === "alpine" ? "primary" : "secondary");
      await wait(600);
      assert.equal((await state()).ride, ride);
      assert.equal((await state()).phase, "boarding");
      if (ride === "alpine") {
        await capture("advice");
        await click("primary");
      }
      await capture(ride + "-boarding");
      assert.equal((await state()).speedMultiplier, 1.5);
      await click("secondary");
      assert.equal((await state()).speedMultiplier, 0.65);
      await click("primary");
      assert.equal((await state()).phase, "countdown");
      await click("primary");
      assert.equal((await state()).phase, "boarding");
      assert.equal((await state()).distance, 0);
      await click("primary");
      await wait(3500);
      assert.equal((await state()).phase, "riding");
      assert.equal((await control("primary")).state.visible, false);
      await capture(ride + "-moving");
      await grip();
      assert.equal((await state()).phase, "paused");
      assert.equal((await control("primary")).state.visible, true);
      for (const speed of [1, 1.25, 1.5]) {
        await click("secondary");
        assert.equal((await state()).speedMultiplier, speed);
      }
      const frozen = (await state()).distance;
      await head(0.22, 1.51, -0.05);
      await look(0.35, 0.67, -2);
      await capture(ride + "-paused");
      assert.equal((await state()).distance, frozen);
      await head(0, 1.6, 0);
      await look(0, 1.6, -3);
      await click("primary");
      assert.equal((await state()).phase, "riding");
      assert.equal((await control("primary")).state.visible, false);
      await grip();
      assert.equal((await state()).phase, "paused");
      await click("leave");
      assert.equal((await state()).phase, "lobby");
    }
    await click("primary");
    await click("primary");
    await wait(3300);
    await seek(0.27);
    await look(0, 0.72, -2);
    await call("xr_set_device_state", { state: { stereoEnabled: true } });
    await capture("alpine-crest");
    const renderStats = await call("scene_get_render_stats");
    writeFileSync(
      join(evidence, "xr-stereo-crest.json"),
      JSON.stringify(renderStats, null, 2),
    );
    await call("xr_set_device_state", { state: { stereoEnabled: false } });
    await look(0, 1.6, -3);
    await seek(0.9999);
    await wait(850);
    assert.equal((await state()).phase, "complete");
    await capture("complete");
    await click("primary");
    assert.equal((await state()).phase, "boarding");
    assert.equal((await state()).distance, 0);
    await click("primary");
    await wait(3300);
    await seek(0.9999);
    await wait(850);
    await click("secondary");
    assert.equal((await state()).ride, "canyon");
    assert.equal((await state()).phase, "boarding");
    await click("leave");
    if (process.argv.includes("--hands")) {
      await call("xr_set_input_mode", { mode: "hand" });
      await wait(1500);
      device = "hand-right";
      await call("xr_set_transform", {
        device,
        position: { x: 0.22, y: 1.35, z: -0.33 },
        anchor: "wrist",
        orientation: { fingers: "forward", thumb: "up" },
      });
      await wait(300);
      await capture("hand");
      await click("primary");
      assert.equal((await state()).phase, "boarding");
      await click("primary");
      await wait(3500);
      assert.equal((await state()).phase, "riding");
      assert.equal((await control("primary")).state.visible, false);
      await look(0, 1.6, -3);
      await call("xr_select", { device, duration: 0.2 });
      await wait(450);
      assert.equal((await state()).phase, "paused");
      assert.equal((await control("primary")).state.visible, true);
      await capture("hand-pause");
      const stoppedAt = (await state()).distance;
      await click("primary");
      assert.equal((await state()).phase, "riding");
      assert.equal((await control("primary")).state.visible, false);
      assert.ok((await state()).distance > stoppedAt);
      await call("xr_set_input_mode", { mode: "controller" });
    }
  }
  await call("xr_end_session");
  await wait(350);
  assert.equal((await status()).sessionActive, false);
  assert.equal((await state()).phase, "lobby");
  assert.equal((await state()).distance, 0);
} finally {
  cli.stdin.end();
}
