import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  type Group,
  InstancedMesh,
  type Matrix4,
  MeshLambertMaterial,
  Object3D,
  type Quaternion,
} from "three";

export type Shape = "box" | "rock" | "pine" | "mesa" | "pillar";
const primitives = {
  box: () => new BoxGeometry(),
  rock: () => new DodecahedronGeometry(0.5),
  pine: () => new CylinderGeometry(0, 0.5, 1, 7),
  mesa: () => new CylinderGeometry(0.36, 0.5, 1, 8),
  pillar: () => new CylinderGeometry(0.5, 0.5, 1, 8),
};
// One draw per primitive per spatial cell, with per-instance colors.
export class Batch {
  parts = new Map<
    string,
    { kind: Shape; matrices: Matrix4[]; colors: Color[] }
  >();
  tmp = new Object3D();
  put(
    kind: Shape,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    q?: Quaternion,
  ) {
    const key =
      kind +
      ":" +
      Math.floor((x + 60) / 180) +
      ":" +
      Math.floor((z + 60) / 180);
    let part = this.parts.get(key);
    if (!part) {
      part = { kind, matrices: [], colors: [] };
      this.parts.set(key, part);
    }
    this.tmp.position.set(x, y, z);
    this.tmp.scale.set(w, h, d);
    if (q) this.tmp.quaternion.copy(q);
    else this.tmp.quaternion.identity();
    this.tmp.updateMatrix();
    part.matrices.push(this.tmp.matrix.clone());
    part.colors.push(new Color(color));
  }
  build(group: Group) {
    const material = new MeshLambertMaterial({ flatShading: true });
    const shapes = new Map<Shape, BufferGeometry>();
    for (const { kind, matrices, colors } of this.parts.values()) {
      if (!shapes.has(kind)) shapes.set(kind, primitives[kind]());
      const mesh = new InstancedMesh(
        shapes.get(kind)!,
        material,
        matrices.length,
      );
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, colors[i]);
      });
      group.add(mesh);
    }
  }
}
