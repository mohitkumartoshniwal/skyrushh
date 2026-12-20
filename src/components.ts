import { createComponent, defineComponents, Types } from "@iwsdk/core";
import { defaultRideSpeed } from "./routes";

export const RideStatus = createComponent("RideStatus", {
  phase: { type: Types.String, default: "lobby" },
  ride: { type: Types.String, default: "" },
  distance: { type: Types.Float64, default: 0 },
  speed: { type: Types.Float32, default: 0 },
  speedMultiplier: { type: Types.Float64, default: defaultRideSpeed },
  reduced: { type: Types.Boolean, default: false },
  muted: { type: Types.Boolean, default: false },
  vignette: { type: Types.Boolean, default: true },
  music: { type: Types.Float32, default: 30 },
  effects: { type: Types.Float32, default: 60 },
  ambience: { type: Types.Float32, default: 40 },
});
// Registered only in development so the emulator can prepare a finishing
// scenario without waiting two minutes after every control regression.
export const RideReview = import.meta.env.DEV
  ? createComponent("RideReview", {
      seek: { type: Types.Float32, default: -1 },
    })
  : undefined;
export default defineComponents(
  RideReview ? [RideStatus, RideReview] : [RideStatus],
);
