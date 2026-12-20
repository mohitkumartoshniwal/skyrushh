import { CatmullRomCurve3, Vector3, Matrix4, Quaternion } from "three";

export const rideSpeedMultipliers = [0.65, 1, 1.25, 1.5, 2] as const;
export type RideSpeedMultiplier = (typeof rideSpeedMultipliers)[number];
export const defaultRideSpeed = 2;

type SpeedProfile = { targets: number[]; remaining: number[] };

export const rides = {
  alpine: {
    name: "Alpine Escape",
    intensity: "Gentle",
    seconds: 90,
    seed: 109,
    points: [
      [0, 9, 0],
      [0, 9, -16],
      [0, 13, -37],
      [3, 29, -81],
      [13, 42, -125],
      [35, 46, -157],
      [73, 42, -168],
      [106, 27, -155],
      [127, 13, -124],
      [130, 9, -84],
      [115, 15, -50],
      [88, 19, -22],
      [81, 12, 13],
      [103, 9, 48],
      [104, 11, 85],
      [75, 13, 108],
      [34, 9, 102],
      [7, 9, 78],
      [0, 9, 50],
      [0, 9, 22],
    ],
    zones: [
      [0, 0.82],
      [0.21, 0.88],
      [0.28, 1.04],
      [0.39, 1.49],
      [0.52, 1.05],
      [0.64, 1.1],
      [0.77, 1.23],
      [0.91, 1],
      [1, 0.8],
    ],
    gate: 0.57,
  },
  canyon: {
    name: "Canyon Rush",
    intensity: "Moderate",
    seconds: 120,
    seed: 203,
    points: [
      [0, 16, 0],
      [0, 16, -20],
      [-3, 22, -51],
      [-15, 42, -101],
      [-11, 61, -161],
      [18, 68, -199],
      [65, 67, -205],
      [112, 51, -177],
      [148, 22, -132],
      [188, 12, -112],
      [235, 15, -125],
      [275, 22, -105],
      [283, 17, -61],
      [255, 10, -23],
      [209, 8, -15],
      [164, 14, -30],
      [117, 19, -16],
      [93, 10, 21],
      [108, 8, 68],
      [94, 10, 114],
      [52, 15, 136],
      [14, 16, 119],
      [0, 16, 76],
      [0, 16, 36],
    ],
    zones: [
      [0, 0.85],
      [0.19, 0.87],
      [0.26, 1.02],
      [0.36, 1.61],
      [0.48, 1.19],
      [0.59, 1.35],
      [0.69, 1.2],
      [0.8, 1.08],
      [0.94, 0.98],
      [1, 0.8],
    ],
    gate: 0.64,
  },
};
export type RideId = keyof typeof rides;
const up = new Vector3(0, 1, 0);
export class Route {
  curve: CatmullRomCurve3;
  length: number;
  points: Vector3[] = [];
  rotations: Quaternion[] = [];
  readonly speedProfiles: Record<RideSpeedMultiplier, SpeedProfile> = {
    0.65: { targets: [], remaining: [] },
    1: { targets: [], remaining: [] },
    1.25: { targets: [], remaining: [] },
    1.5: { targets: [], remaining: [] },
    2: { targets: [], remaining: [] },
  };
  steps: number;
  id: RideId;
  constructor(id: RideId) {
    this.id = id;
    const spec = rides[id];
    this.curve = new CatmullRomCurve3(
      spec.points.map(([x, y, z]) => new Vector3(x, y, z)),
      true,
    );
    this.curve.arcLengthDivisions = 5000;
    this.length = this.curve.getLength();
    this.steps = Math.ceil(this.length * 2);
    const matrix = new Matrix4();
    for (let i = 0; i <= this.steps; i++) {
      const u = i / this.steps;
      const p = this.curve.getPointAt(u);
      const ahead = this.curve.getPointAt((u + 0.001) % 1);
      const behind = this.curve.getPointAt((u + 0.999) % 1);
      this.points.push(p);
      this.rotations.push(
        new Quaternion().setFromRotationMatrix(
          matrix.lookAt(behind, ahead, up),
        ),
      );
      const j = Math.max(
        1,
        spec.zones.findIndex(([at]) => at >= u),
      );
      const [a, v] = spec.zones[j - 1],
        [b, w] = spec.zones[j];
      const t = (u - a) / (b - a);
      const profile = v + (w - v) * t * t * (3 - 2 * t);
      const bend = this.curve
        .getTangentAt((u + 0.004) % 1)
        .angleTo(this.curve.getTangentAt((u + 0.996) % 1));
      const limit = Math.min(
        Math.sqrt((4 * this.length * 0.008) / Math.max(0.001, bend)),
        Math.sqrt(3.4 * (this.length * (1 - u))),
      );
      const normalSpeed = Math.min(
        ((profile * this.length) / spec.seconds) *
          (id === "alpine" ? 1.007 : 0.966),
        limit,
      );
      for (const multiplier of rideSpeedMultipliers) {
        this.speedProfiles[multiplier].targets.push(
          Math.min(normalSpeed * multiplier, limit),
        );
      }
    }
    for (const { targets, remaining } of Object.values(this.speedProfiles)) {
      remaining[this.steps] = 0;
      for (let i = this.steps - 1; i >= 0; i--)
        remaining[i] =
          remaining[i + 1] +
          (2 * this.length) / this.steps / (targets[i] + targets[i + 1]);
    }
  }
  sample(d: number, p: Vector3, q: Quaternion) {
    const k = Math.max(0, Math.min(this.steps, (d / this.length) * this.steps)),
      i = Math.min(this.steps - 1, Math.floor(k));
    p.lerpVectors(this.points[i], this.points[i + 1], k - i);
    q.slerpQuaternions(this.rotations[i], this.rotations[i + 1], k - i);
  }
}
