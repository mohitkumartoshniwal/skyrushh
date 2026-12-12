import {
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type Scene,
} from "three";
import { type Route, rides } from "./routes.ts";
import { Batch } from "./scenery-batch.ts";
import { groundStep, terrainHeight, terrainVertex } from "./terrain.ts";
import { buildTrack } from "./track-mesh.ts";

const axis = new Vector3(0, 1, 0);
const turn = (rad: number) => new Quaternion().setFromAxisAngle(axis, rad);

function carriage() {
  const batch = new Batch(),
    group = new Group();
  group.name = "Carriage";
  batch.put("box", "#bc2a18", 0, 0.27, 0, 1.65, 0.26, 2.15);
  batch.put("box", "#ef3820", 0, 0.58, -1.03, 1.62, 0.55, 0.2);
  batch.put("box", "#ffb237", 0, 0.76, -0.92, 1.56, 0.06, 0.06);
  batch.put("box", "#243043", 0, 0.43, 0.15, 1.21, 0.16, 1.35);
  batch.put("box", "#283342", 0, 0.79, 0.55, 1.18, 0.83, 0.18);
  const across = new Quaternion().setFromAxisAngle(
    new Vector3(0, 0, 1),
    Math.PI / 2,
  );
  for (const s of [-1, 1]) {
    batch.put("box", "#e53720", s * 0.77, 0.56, 0, 0.15, 0.5, 2.1);
    batch.put("pillar", "#263043", s * 0.58, 0.67, -0.71, 0.085, 0.57, 0.085);
    for (const z of [-0.72, 0.72])
      batch.put(
        "pillar",
        "#2c3440",
        s * 0.72,
        0.19,
        z,
        0.23,
        0.18,
        0.23,
        across,
      );
  }
  batch.put("pillar", "#26344a", 0, 0.94, -0.71, 0.088, 1.22, 0.088, across);
  batch.build(group);
  return group;
}
export function buildPark(r: Route, scene: Scene, showRoute = false) {
  const group = new Group(),
    batch = new Batch(),
    alpine = r.id === "alpine";
  group.name = rides[r.id].name;
  let seed = rides[r.id].seed;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const cx = alpine ? 60 : 135,
    cz = -35;
  const sky = alpine ? "#82ceff" : "#ffcf9b";
  scene.background = new Color(sky);
  scene.fog = new Fog(
    alpine ? "#c6e5ff" : "#ffd5b6",
    alpine ? 32 : 75,
    alpine ? 390 : 460,
  );
  const sun = new DirectionalLight("#fff0d4", 2.05);
  sun.position.set(-100, 170, 65);
  group.add(
    sun,
    new HemisphereLight("#fffaff", alpine ? "#b5cfab" : "#ffc19c", 1.8),
  );
  const pos: number[] = [],
    cols: number[] = [];
  const vertex = (x: number, z: number, c: Color) => {
    pos.push(x, terrainVertex(alpine, x, z), z);
    cols.push(c.r, c.g, c.b);
  };
  for (let x = -300; x < 570; x += 12)
    for (let z = -420; z < 360; z += 12) {
      const c = new Color(alpine ? "#9cc950" : "#f3a961").multiplyScalar(
        0.84 + random() * 0.26,
      );
      vertex(x, z, c);
      vertex(x, z + 12, c);
      vertex(x + 12, z, c);
      vertex(x + 12, z, c);
      vertex(x, z + 12, c);
      vertex(x + 12, z + 12, c);
    }
  const ground = new BufferGeometry();
  ground.setAttribute("position", new Float32BufferAttribute(pos, 3));
  ground.setAttribute("color", new Float32BufferAttribute(cols, 3));
  ground.computeVertexNormals();
  group.add(new Mesh(ground, new MeshLambertMaterial({ vertexColors: true })));
  if (alpine) batch.put("box", "#26bfdb", 41, 0.28, -24, 75, 0.1, 177);
  for (let i = 0; i < 46; i++) {
    const angle = i * 2.4,
      radius = (alpine ? 303 : 325) + random() * 110;
    const x = cx + Math.cos(angle) * radius,
      z = cz + Math.sin(angle) * radius;
    const h = 40 + random() * (alpine ? 89 : 115),
      w = 92 + random() * 107;
    if (alpine) {
      batch.put(
        "pine",
        i % 2 ? "#718ab5" : "#83a5c4",
        x,
        h / 2 - 8,
        z,
        w,
        h,
        w,
        turn(i),
      );
      batch.put(
        "pine",
        "#fcfdff",
        x,
        h * 0.84 - 8,
        z,
        w * 0.332,
        h * 0.33,
        w * 0.332,
        turn(i),
      );
      batch.put(
        "pine",
        "#6987a1",
        x + 32,
        h * 0.31 - 8,
        z + 17,
        w * 0.84,
        h * 0.64,
        w * 0.87,
        turn(i + 2),
      );
      batch.put(
        "rock",
        i % 2 ? "#4e946e" : "#699f72",
        cx + (x - cx) * 0.76,
        -5,
        cz + (z - cz) * 0.76,
        w * 0.79,
        h * 0.95,
        w * 0.8,
        turn(i),
      );
    } else {
      batch.put("mesa", "#c85d39", x, h * 0.27 - 7, z, w, h * 0.58, w, turn(i));
      batch.put(
        "mesa",
        "#db7346",
        x,
        h * 0.6 - 7,
        z,
        w * 0.7,
        h * 0.28,
        w * 0.7,
        turn(i),
      );
      batch.put(
        "mesa",
        "#f69050",
        x,
        h * 0.76 - 7,
        z,
        w * 0.53,
        h * 0.06,
        w * 0.53,
        turn(i),
      );
    }
  }
  const clear = (x: number, z: number, rad: number) =>
    !r.points.some(
      (p, i) => i % 6 === 0 && (p.x - x) ** 2 + (p.z - z) ** 2 < rad * rad,
    );
  for (let i = 0; i < (alpine ? 205 : 115); i++) {
    const x = cx + random() * 475 - 235,
      z = cz + random() * 440 - 220;
    const w = 10 + random() * (alpine ? 58 : 34),
      h = alpine ? 8 + w * 0.66 : 10 + random() * 43;
    if (!clear(x, z, w * 0.55 + 5)) continue;
    if (alpine)
      batch.put("rock", i % 2 ? "#85b54a" : "#73a94a", x, -2, z, w, h, w);
    else {
      batch.put("mesa", "#c05231", x, h * 0.24 - 2, z, w, h * 0.58, w);
      batch.put(
        "mesa",
        "#ed7840",
        x,
        h * 0.62 - 2,
        z,
        w * 0.75,
        h * 0.28,
        w * 0.75,
      );
      batch.put(
        "mesa",
        "#ff9949",
        x,
        h * 0.78 - 2,
        z,
        w * 0.64,
        h * 0.065,
        w * 0.64,
      );
    }
  }
  for (let i = 0; i < (alpine ? 1580 : 460); i++) {
    const x = cx + random() * 421 - 210,
      z = cz + random() * 420 - 210,
      y = terrainHeight(alpine, x, z);
    if (y < 0.65 || !clear(x, z, 5.6)) continue;
    const h = 2 + random() * 6;
    if (i % 4 === 0)
      batch.put(
        "rock",
        alpine ? "#8d999c" : "#bb5834",
        x,
        y - 0.2,
        z,
        h * 0.75,
        h * 0.63,
        h * 0.7,
        turn(i),
      );
    else if (alpine) {
      batch.put("box", "#795135", x, y, z, 0.39, h * 0.68, 0.39);
      batch.put(
        "pine",
        i % 2 ? "#126952" : "#22704b",
        x,
        y + h * 0.42,
        z,
        h * 0.65,
        h * 0.75,
        h * 0.65,
      );
      batch.put(
        "pine",
        i % 2 ? "#308344" : "#4a993a",
        x,
        y + h * 0.71,
        z,
        h * 0.51,
        h * 0.7,
        h * 0.51,
      );
    } else {
      batch.put("pillar", "#517745", x, y + h * 0.19, z, 0.45, h * 0.64, 0.45);
      for (const s of [-1, 1]) {
        batch.put(
          "box",
          "#597c42",
          x + s * 0.35,
          y + h * 0.21,
          z,
          0.75,
          0.28,
          0.3,
        );
        batch.put(
          "pillar",
          "#597c42",
          x + s * 0.66,
          y + h * 0.275,
          z,
          0.3,
          h * 0.18,
          0.3,
        );
      }
    }
  }
  for (let i = 0; i < 45; i++) {
    const x = cx + random() * 600 - 300,
      z = cz + random() * 600 - 300,
      y = 105 + random() * 65;
    for (let k = 0; k < 3; k++)
      batch.put(
        "rock",
        "#ffffff",
        x + k * 12,
        y + (k === 1 ? 3 : 0),
        z,
        26,
        6 + random() * 7,
        17,
      );
  }
  buildTrack(batch, group, r);
  if (showRoute && import.meta.env.DEV) {
    const points = r.points.map((point) =>
      point.clone().add(new Vector3(0, 0.3, 0)),
    );
    const preview = new Line(
      new BufferGeometry().setFromPoints(points),
      new LineBasicMaterial({ color: "#f7ff16", depthTest: false }),
    );
    preview.name = "Ride centerline debug";
    preview.renderOrder = 20;
    group.add(preview);
  }
  batch.build(group);
  const car = carriage();
  group.add(car);
  return {
    group,
    car,
    dispose() {
      group.removeFromParent();
      const dispose = new Set<{ dispose(): void }>();
      group.traverse((o) => {
        if (o instanceof Mesh || o instanceof Line) {
          dispose.add(o.geometry);
          dispose.add(o.material);
          if (o instanceof InstancedMesh) dispose.add(o);
        }
      });
      dispose.forEach((x) => x.dispose());
      scene.fog = null;
    },
  };
}

export function lobbyScenery() {
  const lobby = new Group(),
    batch = new Batch();
  lobby.name = "Lookout";
  const sun = new DirectionalLight("#fff4d7", 1.9);
  sun.position.set(20, 35, 5);
  lobby.add(new HemisphereLight("#fffaff", "#bcdace", 1.8), sun);
  batch.put("pillar", "#49bad1", 0, -3.3, 0, 220, 1, 220);
  batch.put("pillar", "#c08451", 0, -0.26, 0, 8, 0.5, 8);
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      h = 11 + 9 * Math.sin(i * 17);
    batch.put("pine", "#91a9c3", x * 41, h / 2 - 3, z * 41, 27, h, 27, turn(i));
    batch.put(
      "pine",
      "#ffffff",
      x * 41,
      h * 0.85 - 3,
      z * 41,
      8.3,
      h * 0.31,
      8.3,
      turn(i),
    );
    batch.put(
      "rock",
      "#70a957",
      x * 21,
      -2,
      z * 21,
      13,
      5 + (i % 5),
      12,
      turn(i),
    );
    batch.put("pine", "#217657", x * 16, 1, z * 16, 2.6, 5 + (i % 3), 2.6);
  }
  batch.build(lobby);
  return lobby;
}
