// Use the same height grid for generated terrain and the feet of track supports.
export const groundStep = 12;
export function terrainVertex(alpine: boolean, x: number, z: number) {
  const base =
    1.7 +
    1.7 * Math.sin(x * 0.087) * Math.cos(z * 0.062) +
    0.92 * Math.cos(x * 0.041 + z * 0.113);
  const lake = ((x - 41) / 34) ** 2 + ((z + 24) / 86) ** 2;
  return alpine ? base - Math.max(0, 1 - lake) * 6 : base;
}

export function terrainHeight(alpine: boolean, x: number, z: number) {
  const left = Math.floor(x / groundStep) * groundStep;
  const near = Math.floor(z / groundStep) * groundStep;
  const u = (x - left) / groundStep;
  const v = (z - near) / groundStep;
  const b = terrainVertex(alpine, left + groundStep, near);
  const c = terrainVertex(alpine, left, near + groundStep);
  return u + v <= 1
    ? terrainVertex(alpine, left, near) * (1 - u - v) + b * u + c * v
    : terrainVertex(alpine, left + groundStep, near + groundStep) *
        (u + v - 1) +
        b * (1 - v) +
        c * (1 - u);
}
