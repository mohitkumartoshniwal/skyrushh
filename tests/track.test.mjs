import test from "node:test";
import assert from "node:assert/strict";
import { Scene, Vector3, Quaternion, Raycaster } from "three";
import { Route, rides } from "../src/routes.ts";
import { buildPark } from "../src/park.ts";

for (const id of Object.keys(rides)) {
  test(
    id +
      " rendered rail rings have continuous chunk boundaries and wheel gauge",
    () => {
      const route = new Route(id);
      const park = buildPark(route, new Scene());
      try {
        const rails = park.group.children.filter(
          (mesh) => mesh.name === "Continuous rails",
        );
        assert.ok(rails.length > 1);
        const readRing = (attribute, start) =>
          Array.from({ length: 6 }, (_, side) =>
            new Vector3().fromBufferAttribute(attribute, start + side),
          );
        const center = (ring) =>
          ring
            .reduce((sum, vertex) => sum.add(vertex), new Vector3())
            .divideScalar(ring.length);
        const position = new Vector3();
        const frame = new Quaternion();
        const routeIntervals = rails.reduce(
          (sum, mesh) => sum + mesh.geometry.attributes.position.count / 18 - 1,
          0,
        );
        let firstInterval = 0;
        for (const [chunk, mesh] of rails.entries()) {
          const vertices = mesh.geometry.attributes.position;
          const next =
            rails[(chunk + 1) % rails.length].geometry.attributes.position;
          const railLength = vertices.count / 3;
          for (let rail = 0; rail < 3; rail++) {
            const end = readRing(vertices, railLength * (rail + 1) - 6);
            const start = readRing(next, (next.count / 3) * rail);
            end.forEach((vertex, side) =>
              assert.ok(vertex.equals(start[side])),
            );
          }
          for (let ring = 0; ring < railLength / 6; ring++) {
            route.sample(
              ((firstInterval + ring) / routeIntervals) * route.length,
              position,
              frame,
            );
            const left = center(readRing(vertices, ring * 6));
            const right = center(readRing(vertices, railLength + ring * 6));
            assert.ok(Math.abs(left.distanceTo(right) - 1.44) < 0.0001);
            assert.ok(left.lerp(right, 0.5).distanceTo(position) < 0.0001);
          }
          firstInterval += railLength / 6 - 1;
        }
      } finally {
        park.dispose();
      }
    },
  );
  test(
    id + " station and enclosed feature clear the passenger envelope",
    () => {
      const route = new Route(id);
      const park = buildPark(route, new Scene());
      try {
        park.group.updateMatrixWorld(true);
        const position = new Vector3();
        const frame = new Quaternion();
        const origin = new Vector3();
        const direction = new Vector3();
        const ray = new Raycaster();
        const gate = rides[id].gate * route.length;
        const samples = [0, 2, 4, route.length - 4, route.length - 2];
        for (let offset = -14; offset <= 14; offset += 2)
          samples.push(gate + offset);
        for (const distance of samples) {
          route.sample(distance, position, frame);
          origin.set(0, 1.35, 0).applyQuaternion(frame).add(position);
          for (const side of [-1, 1]) {
            ray.set(origin, direction.set(side, 0, 0).applyQuaternion(frame));
            ray.far = 1.05;
            assert.equal(
              ray.intersectObject(park.group, true).length,
              0,
              `side clearance at ${distance}`,
            );
          }
          ray.set(origin, direction.set(0, 1, 0).applyQuaternion(frame));
          ray.far = 0.8;
          assert.equal(
            ray.intersectObject(park.group, true).length,
            0,
            `head clearance at ${distance}`,
          );
        }
      } finally {
        park.dispose();
      }
    },
  );
}
