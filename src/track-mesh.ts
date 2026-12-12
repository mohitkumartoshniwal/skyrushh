import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type Group,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from "three";
import { type Route, rides } from "./routes.ts";
import type { Batch, Shape } from "./scenery-batch.ts";
import { terrainHeight } from "./terrain.ts";

export function buildTrack(batch: Batch, group: Group, r: Route) {
  const up = new Vector3(0, 1, 0);
  const p = new Vector3(),
    q = new Quaternion(),
    a = new Vector3(),
    b = new Vector3();
  const n = Math.ceil(r.length / 0.82);
  const railMaterial = new MeshLambertMaterial({ vertexColors: true });
  const railColors = [new Color("#ff542b"), new Color("#334860")];
  const sides = 6;
  // Adjacent meshes share the same boundary ring, including the station seam.
  // Open-ended chunks avoid coplanar caps and let the renderer cull distant track.
  const chunkSize = 96;
  for (let start = 0; start < n; start += chunkSize) {
    const end = Math.min(n, start + chunkSize);
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    for (const offset of [-0.72, 0.72, 0]) {
      const spine = offset === 0;
      const radius = spine ? 0.16 : 0.074;
      const color = railColors[spine ? 1 : 0];
      const first = positions.length / 3;
      for (let i = start; i <= end; i++) {
        r.sample(((i % n) * r.length) / n, p, q);
        for (let side = 0; side < sides; side++) {
          const angle = (side * Math.PI * 2) / sides;
          a.set(
            offset + Math.cos(angle) * radius,
            (spine ? -0.26 : 0) + Math.sin(angle) * radius,
            0,
          )
            .applyQuaternion(q)
            .add(p);
          positions.push(a.x, a.y, a.z);
          colors.push(color.r, color.g, color.b);
          if (i === end) continue;
          const from = first + (i - start) * sides;
          const s = from + side,
            t = from + ((side + 1) % sides);
          indices.push(s, s + sides, t, t, s + sides, t + sides);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, railMaterial);
    mesh.name = "Continuous rails";
    group.add(mesh);
  }
  for (let i = 0; i < n; i++) {
    r.sample((i / n) * r.length, p, q);
    b.set(0, -0.115, 0).applyQuaternion(q).add(p);
    batch.put("box", "#485469", b.x, b.y, b.z, 1.7, 0.12, 0.2, q);
    if (i % 10 === 0) {
      const h = p.y - 0.4;
      batch.put("box", "#64768a", p.x, (h - 5) / 2, p.z, 0.6, h + 5, 0.6);
      batch.put("box", "#394e67", p.x, h - 0.02, p.z, 1.7, 0.32, 0.65, q);
      const ground = terrainHeight(r.id === "alpine", p.x, p.z);
      batch.put("box", "#a8acaa", p.x, ground - 0.35, p.z, 1.35, 1.5, 1.35);
      if (i % 20 === 0 && h - ground > 15) {
        const top = new Vector3(p.x, h - 0.6, p.z);
        for (const side of [-1, 1]) {
          const foot = new Vector3(side * 2.2, 0, 0).applyQuaternion(q).add(p);
          foot.y = terrainHeight(r.id === "alpine", foot.x, foot.z) - 0.48;
          const length = foot.distanceTo(top);
          const brace = new Quaternion().setFromUnitVectors(
            up,
            b.subVectors(top, foot).normalize(),
          );
          b.lerpVectors(top, foot, 0.5);
          batch.put("box", "#687e93", b.x, b.y, b.z, 0.34, length, 0.34, brace);
        }
      }
    }
  }
  const y = r.points[0].y;
  for (const s of [-1, 1]) {
    batch.put("box", "#b47340", s * 2.05, y + 0.02, 0, 2, 0.3, 14);
    for (let j = -6; j <= 6; j += 4) {
      batch.put(
        "box",
        "#77412b",
        s * 2.7,
        (y + 3.4) / 2,
        j,
        0.32,
        y + 3.4,
        0.32,
      );
      batch.put("box", "#ffdf96", s * 2.4, y + 2.75, j, 0.32, 0.46, 0.32);
      if (s === 1) batch.put("box", "#7c3922", 0, y + 3.35, j, 5.8, 0.28, 0.28);
    }
    batch.put("box", "#663522", s * 2.7, y + 1.05, 0, 0.18, 0.18, 14);
    for (let i = 0; i < 25; i++)
      batch.put(
        "box",
        i % 2 ? "#c5824f" : "#c07a45",
        s * 2.05,
        y + 0.18,
        i * 0.56 - 6.72,
        2,
        0.045,
        0.545,
      );
    batch.put(
      "box",
      "#a33825",
      s * 1.65,
      y + 3.98,
      0,
      3.6,
      0.23,
      15,
      new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -s * 0.32),
    );
    batch.put(
      "box",
      "#713c26",
      s * 1.37,
      y + 3.87,
      -6,
      3,
      0.17,
      0.25,
      new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -s * 0.32),
    );
    for (const z of [-6, -2, 2, 6]) {
      batch.put("box", "#473331", s * 2.4, y + 3.11, z, 0.06, 0.54, 0.06);
      batch.put("box", "#4b3533", s * 2.4, y + 2.99, z, 0.44, 0.08, 0.44);
      batch.put("box", "#4b3533", s * 2.4, y + 2.5, z, 0.38, 0.07, 0.38);
    }
  }
  const alpine = r.id === "alpine";
  const local = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    shape: Shape = "box",
  ) => {
    a.set(x, y, z).applyQuaternion(q).add(p);
    batch.put(shape, color, a.x, a.y, a.z, w, h, d, q);
  };
  const half = alpine ? 9 : 2;
  for (let i = -half; i <= half; i++) {
    r.sample(r.length * rides[r.id].gate + i * 1.25, p, q);
    for (const side of [-1, 1]) {
      local(side * 4.8, -2, 0, 4.2, 12.8, 1.8, alpine ? "#555466" : "#bd563a");
      local(side * 7, -5, 0, 8, 23, 6, alpine ? "#777983" : "#ea7640", "rock");
      if (Math.abs(i) === half) {
        const base = terrainHeight(alpine, p.x, p.z) - p.y - 0.7;
        const shoulder = 2.6;
        local(
          side * 5.8,
          (base + shoulder) / 2,
          0,
          7,
          shoulder - base,
          6,
          alpine ? "#777983" : "#df6136",
          "mesa",
        );
        local(
          side * 4.6,
          1.2,
          0,
          4.2,
          7,
          4,
          alpine ? "#737582" : "#db6339",
          "rock",
        );
        local(
          side * 3.9,
          3.6,
          0,
          3.8,
          3.4,
          4,
          alpine ? "#8d8c92" : "#f7883e",
          "rock",
        );
        if (alpine) {
          local(side * 2.61, 1.6, 0, 0.28, 4.6, 0.4, "#703d20");
          local(side * 2.34, 2.1, 0, 0.34, 0.58, 0.47, "#ffdd78");
        }
      }
      if (alpine && i % 4 === 0) {
        local(side * 2.68, 1.7, 0, 0.25, 0.45, 0.28, "#ffca62");
        local(side * 2.8, 1.2, 0, 0.25, 5, 0.32, "#643e2a");
      }
    }
    local(0, 4.8, 0, 10, 2.8, 1.7, alpine ? "#535267" : "#e67940");
    local(0, 6, 0, 13, 4, 5, alpine ? "#779442" : "#fa9950", "rock");
    if (!alpine) local(0, 4.6, 0, 7, 2.6, 4.5, "#f0793d", "rock");
  }
}
