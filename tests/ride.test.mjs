import test from "node:test";
import assert from "node:assert/strict";
import { Route, rides } from "../src/routes.ts";
import { Ride } from "../src/ride.ts";
import { readSettings } from "../src/audio.ts";
for (const id of Object.keys(rides)) {
  const route = new Route(id);
  test(
    id + " closed rails, level seam, continuous orientation and clearance",
    () => {
      assert.ok(route.points[0].distanceTo(route.points.at(-1)) < 1e-5);
      assert.ok(route.rotations[0].angleTo(route.rotations.at(-1)) < 1e-4);
      for (let i = 1; i < route.steps; i++) {
        assert.ok(route.points[i].y > 6.5);
        assert.ok(route.rotations[i].angleTo(route.rotations[i - 1]) < 0.1);
        assert.ok(
          Math.abs(route.points[i].distanceTo(route.points[i - 1]) - 0.5) <
            0.01,
        );
      }
    },
  );
  test(id + " single lap and timing at 30, 60 and 90 Hz", () => {
    const durations = [30, 60, 90].map((fps) => {
      const r = new Ride();
      r.board(route);
      r.tick(1);
      assert.equal(r.distance, 0);
      r.start();
      let frames = 0;
      while (r.phase !== "complete" && frames < fps * 160) {
        r.tick(1 / fps);
        frames++;
      }
      assert.equal(r.phase, "complete");
      assert.equal(r.distance, route.length);
      r.start();
      r.tick(0.1);
      assert.equal(r.speed, 0);
      return frames / fps - 3;
    });
    console.log(id, durations);
    assert.ok(Math.max(...durations) - Math.min(...durations) < 0.05);
    assert.ok(Math.abs(durations[1] - rides[id].seconds) < 3);
  });
  test(id + " faster setting shortens the lap and stops at the station", () => {
    const normal = new Ride();
    const fast = new Ride();
    normal.board(route);
    fast.board(route);
    assert.equal(fast.speedMultiplier, 1);
    fast.cycleSpeed();
    assert.equal(fast.speedMultiplier, 0.65);
    assert.ok(fast.eta > normal.eta);
    fast.cycleSpeed();
    assert.equal(fast.speedMultiplier, 1.25);
    assert.ok(fast.eta < normal.eta);

    const runLap = (ride) => {
      ride.start();
      let frames = 0;
      let sawBraking = false;
      while (ride.phase !== "complete" && frames < 180 * 60) {
        ride.tick(1 / 60);
        sawBraking ||= ride.phase === "braking";
        frames++;
      }
      assert.ok(sawBraking);
      assert.equal(ride.phase, "complete");
      assert.equal(ride.distance, route.length);
      assert.equal(ride.speed, 0);
      return frames;
    };

    assert.ok(runLap(fast) < runLap(normal));
    fast.cycleSpeed();
    assert.equal(fast.speedMultiplier, 1);
  });
  test(
    id + " cancel, interrupt, discard suspended delta, ramp and switch",
    () => {
      const r = new Ride();
      r.start();
      r.resume();
      assert.equal(r.phase, "lobby");
      r.board(route);
      r.start();
      r.tick(0.1);
      r.pause();
      assert.equal(r.phase, "boarding");
      r.start();
      for (let i = 0; i < 150; i++) r.tick(0.1);
      const d = r.distance,
        v = r.speed,
        t = r.eta;
      r.cycleSpeed();
      r.tick(0.1);
      assert.ok(r.eta > t && r.speed < v);
      r.pause(true);
      r.tick(60);
      assert.equal(r.phase, "interrupted");
      const stop = r.distance;
      assert.ok(stop > d);
      r.resume();
      r.tick(100);
      assert.equal(r.distance, stop);
      r.tick(0.1);
      assert.ok(r.speed > 0 && r.speed < 0.2);
      r.pause();
      r.tick(0.1);
      assert.equal(r.speed, 0);
      r.reset("loading");
      r.board(new Route(id === "alpine" ? "canyon" : "alpine"));
      assert.equal(r.distance, 0);
      assert.equal(r.phase, "boarding");
      assert.notEqual(r.route.id, id);
    },
  );
}
test("preferences recover from invalid or unavailable storage", () => {
  globalThis.localStorage = { getItem: () => "{" };
  assert.equal(readSettings().ambience, 40);
  globalThis.localStorage = {
    getItem: () => '{"effects":310,"music":"a","mute":true}',
  };
  assert.deepEqual(readSettings(), {
    effects: 100,
    music: 30,
    ambience: 40,
    mute: true,
    comfort: true,
  });
  delete globalThis.localStorage;
});
