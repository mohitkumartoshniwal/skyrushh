import {
  defaultRideSpeed,
  rideSpeedMultipliers,
  type RideSpeedMultiplier,
  type Route,
} from "./routes.ts";
export type Phase =
  | "lobby"
  | "loading"
  | "error"
  | "boarding"
  | "countdown"
  | "riding"
  | "braking"
  | "paused"
  | "interrupted"
  | "complete";
export class Ride {
  phase: Phase = "lobby";
  route?: Route;
  distance = 0;
  speed = 0;
  countdown = 0;
  speedMultiplier: RideSpeedMultiplier = defaultRideSpeed;
  private discard = false;
  get moving() {
    return this.phase === "riding" || this.phase === "braking";
  }
  get paused() {
    return this.phase === "paused" || this.phase === "interrupted";
  }
  get canChangeSpeed() {
    return this.phase === "boarding" || this.paused;
  }
  get fraction() {
    return this.route ? this.distance / this.route.length : 0;
  }
  get eta() {
    if (!this.route || this.phase === "complete") return 0;
    const i = Math.floor(this.fraction * this.route.steps);
    return Math.ceil(
      this.route.speedProfiles[this.speedMultiplier].remaining[i],
    );
  }
  cycleSpeed() {
    if (!this.canChangeSpeed) return;
    const next = rideSpeedMultipliers.indexOf(this.speedMultiplier) + 1;
    this.speedMultiplier =
      rideSpeedMultipliers[next % rideSpeedMultipliers.length];
  }
  reset(phase: "lobby" | "loading" | "error" = "lobby") {
    this.phase = phase;
    this.route = undefined;
    this.distance = this.speed = this.countdown = 0;
    this.discard = false;
  }
  board(route: Route) {
    this.reset();
    this.route = route;
    this.phase = "boarding";
  }
  start() {
    if (this.phase !== "boarding") return;
    this.countdown = 3;
    this.phase = "countdown";
  }
  pause(interrupt = false) {
    if (this.phase === "countdown") {
      this.phase = "boarding";
      this.countdown = 0;
    } else if (this.moving) {
      this.phase = interrupt ? "interrupted" : "paused";
      this.speed = 0;
    }
  }
  resume() {
    if (!this.paused) return;
    this.phase = "riding";
    this.discard = true;
  }
  tick(dt: number) {
    if (this.discard) {
      this.discard = false;
      return;
    }
    if (!this.route || dt <= 0 || !Number.isFinite(dt)) return;
    dt = Math.min(0.1, dt);
    if (this.phase === "countdown") {
      this.countdown -= dt;
      if (this.countdown > 1e-8) return;
      dt = Math.max(0, -this.countdown);
      this.countdown = 0;
      this.phase = "riding";
    }
    const route = this.route;
    const { targets } = route.speedProfiles[this.speedMultiplier];
    while (this.moving && dt > 1e-9) {
      const h = Math.min(dt, 1 / 120);
      dt -= h;
      const left = route.length - this.distance;
      const i = Math.min(
        route.steps - 1,
        Math.floor(this.fraction * route.steps),
      );
      if (left < 30) this.phase = "braking";
      const target = Math.min(targets[i], Math.sqrt(3.4 * left));
      const next = Math.max(
        this.speed - 2.4 * h,
        Math.min(target, this.speed + 1.65 * h),
      );
      this.distance += (this.speed + next) * 0.5 * h;
      this.speed = next;
      if (route.length - this.distance <= 0.001) {
        this.distance = route.length;
        this.speed = 0;
        this.phase = "complete";
      }
    }
  }
}
