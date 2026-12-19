import * as T from "three";
import { ids, coords } from "./game";
type Point = [number, number];
export type Land = [number, Point[][][]][];
export const Y = (lat: number) => (lat - 14) * 1.34;
export const rise = 0.894427;
const W = 488,
  H = 300,
  S = 4;
function random(seed = 7) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
function paint() {
  const c = document.createElement("canvas");
  c.width = W * S;
  c.height = H * S;
  const x = c.getContext("2d")!;
  x.scale(S, -S);
  x.translate(W / 2, -H / 2);
  x.lineJoin = "round";
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 2;
  return { x, t };
}
function pathOf(poly: Point[][]) {
  const path = new Path2D();
  for (const ring of poly) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i];
      if (i) path.lineTo(x, y);
      else path.moveTo(x, y);
    }
    path.closePath();
  }
  return path;
}
function scenery(index: number, x: number, y: number, z: number) {
  const group = new T.Group(),
    r = random(11 + index),
    parts = new Map<string, { m: T.Matrix4; c: T.Color }[]>();
  function piece(
    type: string,
    col: string,
    a: number,
    b: number,
    h: number,
    w: number,
    d: number,
    t: number,
    rot = 0,
  ) {
    const mat = new T.Matrix4()
      .makeRotationZ(rot)
      .scale(new T.Vector3(w, d, t))
      .setPosition(x + a, y + b, z + h + t / 2);
    if (!parts.has(type)) parts.set(type, []);
    parts.get(type)!.push({ m: mat, c: new T.Color(col) });
  }
  const box = (
    ...args: Parameters<typeof piece> extends [string, ...infer R] ? R : never
  ) => piece("box", ...args);
  const roof = (
    a: number,
    b: number,
    h: number,
    w: number,
    t: number,
    c = "#cb4933",
  ) => piece("roof", c, a, b, h, w, w, t, Math.PI / 4);
  for (let i = 0; i < 14; i++) {
    const a = r() * 10 - 5,
      b = r() * 4 - 2;
    piece("round", "#587832", a + 0.45, b - 0.4, 0.01, 1.5, 0.65, 0.08);
  }
  const stone = "#fff3c8",
    wood = "#874630",
    teal = "#127f83";
  piece("round", "#7b762e", 0, -0.3, 0, 5.1, 2.8, 0.14);
  box("#ad7644", 0, 0, 0.05, 6.6, 3.9, 0.75);
  box(stone, 0, 0, 0.8, 6.9, 4.1, 0.42);
  if (index === 0 || index === 3) {
    box(stone, 0, 0, 1, 4, 2.8, 3);
    piece("round", index === 0 ? "#fffdf6" : teal, 0, 0, 3.5, 2, 2, 3.6);
    roof(0, 0, 7, 0.38, 1.2, "#ffd240");
    for (const i of [-1, 1]) {
      piece("column", stone, i * 2.8, -1, 1, 0.39, 0.39, 4.1);
      roof(i * 2.8, -1, 5, 0.75, 1, teal);
    }
  } else if (index === 2) {
    for (let i = -2; i <= 2; i++)
      piece("column", stone, i, -1.45, 1, 0.36, 0.36, 2.6);
    box(stone, 0, 0, 3.5, 6, 3, 0.8);
    piece("column", "#e9e8cf", 0, 0, 4, 1.5, 1.5, 1.7);
    piece("round", "#b7dada", 0, 0, 5, 1.6, 1.6, 2.6);
    roof(0, 0, 7.5, 0.35, 1.1, stone);
  } else if (index === 1) {
    box("#8d8778", 0, 0, 1, 3.1, 2.5, 1.6);
    box("#fffcf3", 0, 0, 2.6, 1.3, 1.2, 8.7);
    box("#ffffff", 0, 0, 9.8, 8, 1, 0.85);
    piece("round", stone, 0, 0, 11.3, 0.86, 0.84, 1.85);
  } else if (index === 5) {
    for (let j = -1; j <= 1; j++) {
      piece("cone", stone, j * 2, 0, 1, 2.1, 2, 4.6 - j * 0.75);
      piece("cone", "#ffffff", j * 2, -0.6, 1, 1.5, 1.6, 3.5 - j * 0.75);
    }
  } else if (index === 7) {
    for (let j of [-1, 1]) box("#d2311c", j * 1.9, 0, 1, 0.65, 0.7, 5.6);
    box("#f04223", 0, 0, 5, 6.5, 0.8, 0.58);
    box("#d83019", 0, 0, 6.6, 7.4, 1, 0.65);
    box("#302d33", 0, 0, 7.2, 8, 1.2, 0.43);
  } else {
    for (let j = 0; j < 3; j++) {
      box(
        index === 6 ? teal : "#b93726",
        0,
        0,
        1 + j * 2,
        4 - j * 0.75,
        2.4,
        1.6,
      );
      roof(
        0,
        0,
        2.25 + j * 2,
        4.4 - j * 0.7,
        1.55,
        index === 6 ? "#a0ede0" : "#f8b939",
      );
    }
    roof(0, 0, 7.7, 0.5, 1.6, wood);
  }
  if ([0, 2, 3, 4].includes(index)) {
    for (const sign of [-1, 1])
      for (let j = 0; j < 2; j++) {
        const x = sign * (1.55 - 0.68 * j);
        box("#534635", x, -1.57, 1.55, 0.33, 0.16, 1.08);
      }
  }
  if (index === 3 || index === 0) box(wood, 0, -1.45, 1, 0.85, 0.15, 2);
  for (let i = 0; i < (index >= 6 ? 4 : 15); i++) {
    const a = (i % 2 ? 1 : -1) * (3 + r() * 5),
      b = r() * 6 - 3,
      h = 1.7 + r() * 2.2;
    piece("column", wood, a, b, 0.05, 0.18, 0.18, h / 2);
    for (let j = 0; j < 2; j++)
      piece(
        "cone",
        j ? (i % 3 ? "#37a252" : "#8bba36") : "#176c40",
        a,
        b,
        0.55 + j * 0.85,
        1.15 - j * 0.3,
        1.15 - j * 0.3,
        h * 0.8,
      );
  }
  if (index < 6)
    for (let j = 0; j < 3; j++) {
      const a = -6 + j * 2.2,
        b = 3 + r(),
        h = 3 + r() * 3;
      piece("cone", "#808b84", a, b, 0, 2.9, 2.7, h);
      piece("cone", "#fcffff", a, b, h * 0.64, 1.08, 0.98, h * 0.4);
    }
  for (const [type, list] of parts) {
    const g =
      type === "box"
        ? new T.BoxGeometry()
        : type === "round"
          ? new T.SphereGeometry(1, 10, 6).scale(1, 1, 0.5)
          : new T.CylinderGeometry(
              type === "column" ? 1 : 0,
              1,
              1,
              type === "roof" ? 4 : 7,
            ).rotateX(Math.PI / 2);
    const mesh = new T.InstancedMesh(
      g,
      new T.MeshStandardMaterial({ flatShading: true, roughness: 1 }),
      list.length,
    );
    list.forEach(({ m, c }, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c);
    });
    group.add(mesh);
  }
  return group;
}
export function terrain(data: Land) {
  const group = new T.Group(),
    o = paint(),
    land = paint(),
    r = random(),
    coast = new Path2D();
  const countries = ids.map(() => new T.Group()),
    hits: T.Mesh[] = [],
    shapes = new Map<number, Path2D>();
  const batches = Array.from({ length: 9 }, () => ({
    p: [] as number[],
    uv: [] as number[],
    idx: [] as number[],
    side: [] as number[],
  }));
  const active = [
    "#f1b839",
    "#83c537",
    "#4eb349",
    "#efb945",
    "#a3c033",
    "#f3b54a",
    "#80c92b",
    "#7fc935",
  ];
  const x = land.x;
  x.fillStyle = "#d4d776";
  x.fillRect(-244, -150, 488, 300);
  for (const [id, polys] of data) {
    const i = ids.indexOf(id),
      top = i < 0 ? 0.5 : 2.25,
      b = batches[i + 1],
      path = new Path2D();
    for (const poly of polys) {
      const rings = poly
        .map((ring) => ring.slice(0, -1).map(([a, b]) => new T.Vector2(a, b)))
        .filter((q) => q.length >= 3);
      if (
        !rings.length ||
        Math.abs(T.ShapeUtils.area(rings[0])) < (i < 0 ? 0.14 : 0.02)
      )
        continue;
      const p = pathOf(poly);
      path.addPath(p);
      coast.addPath(p);
      const offset = b.p.length / 3;
      const triangles = T.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
      for (const ring of rings) {
        ring.forEach(({ x, y }, k) => {
          b.p.push(x, y, top);
          b.uv.push(0.5 + x / W, 0.5 + y / H);
          const next = ring[(k + 1) % ring.length];
          b.side.push(
            x,
            y,
            top,
            x,
            y,
            -1,
            next.x,
            next.y,
            -1,
            x,
            y,
            top,
            next.x,
            next.y,
            -1,
            next.x,
            next.y,
            top,
          );
        });
      }
      for (const face of triangles) b.idx.push(...face.map((j) => j + offset));
    }
    if (i >= 0) shapes.set(i, path);
    const shade = x.createLinearGradient(0, 95, 0, -100);
    for (const [j, c] of [
      "#ecfcfc",
      "#8fc58a",
      "#7eb954",
      "#b0c949",
      "#f6ce60",
      "#90c937",
      "#4f9d41",
      "#a8cc68",
      "#e2e8bb",
    ].entries())
      shade.addColorStop(j / 8, c);
    x.fillStyle = i >= 0 ? active[i] : shade;
    x.fill(path, "evenodd");
    x.strokeStyle = i >= 0 ? "#fff6b6" : "#eee8a5";
    x.lineWidth = i >= 0 ? 0.72 : 0.38;
    x.stroke(path);
  }
  for (let j = 0; j < 33000; j++) {
    const a = r() * 370 - 185,
      b = r() * 200 - 100;
    x.fillStyle = j % 2 ? "#ffffff18" : "#35280010";
    x.beginPath();
    x.ellipse(a, b, r() * 2.5, r() * 0.76, -0.23, 0, Math.PI * 2);
    x.fill();
  }
  const sea = o.x;
  sea.fillStyle = "#0988b9";
  sea.fillRect(-244, -150, 488, 300);
  for (const [j, c] of [
    "#1497c6",
    "#1ca3cf",
    "#22b5d4",
    "#36d0db",
    "#94edef",
    "#fbde8c",
  ].entries()) {
    sea.lineWidth = [32, 21, 14, 8, 4, 2][j];
    sea.strokeStyle = c;
    sea.stroke(coast);
  }
  for (let j = 0; j < 2700; j++) {
    const a = r() * 480 - 240,
      b = r() * 290 - 145;
    sea.strokeStyle = j % 4 ? "#f4ffff43" : "#004a9425";
    sea.lineWidth = 0.25 + r() * 0.3;
    sea.beginPath();
    sea.moveTo(a, b);
    sea.quadraticCurveTo(a + 1, b - 0.6, a + 2.5 + r() * 2, b);
    sea.stroke();
  }
  const fade = sea.createLinearGradient(0, -150, 0, 150);
  for (const [p, c] of [
    [0, "#0988b9"],
    [0.1, "#0988b900"],
    [0.9, "#0988b900"],
    [1, "#0988b9"],
  ] as const)
    fade.addColorStop(p, c);
  sea.fillStyle = fade;
  sea.fillRect(-244, -150, 488, 300);
  const ocean = new T.Mesh(
    new T.PlaneGeometry(W, H),
    new T.MeshBasicMaterial({ map: o.t }),
  );
  ocean.position.z = -1;
  group.add(ocean);
  batches.forEach(({ p, uv, idx, side }, k) => {
    if (!p.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const walls = new T.BufferGeometry();
    walls.setAttribute("position", new T.Float32BufferAttribute(side, 3));
    const parent = k ? countries[k - 1] : group;
    const face = new T.Mesh(
      g,
      new T.MeshBasicMaterial({ map: land.t, side: T.DoubleSide }),
    );
    const edge = new T.Mesh(
      walls,
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        color: k ? "#93522d" : "#bc8c52",
      }),
    );
    parent.add(face, edge);
    if (k) {
      face.userData.id = k - 1;
      hits.push(face);
      const outline: number[] = [];
      for (let j = 0; j < side.length; j += 18)
        outline.push(side[j], side[j + 1], 2.3, side[j + 6], side[j + 7], 2.3);
      const rim = new T.BufferGeometry();
      rim.setAttribute("position", new T.Float32BufferAttribute(outline, 3));
      parent.add(
        new T.LineSegments(rim, new T.LineBasicMaterial({ transparent: true })),
      );
    }
  });
  countries.forEach((c, i) => {
    group.add(c);
    const [a, b] = coords[i];
    const [dx, dy] = [
      [0, 0],
      [-6, -5],
      [-7, -4],
      [-2, -2],
      [-6, -3],
      [5, -4],
      [0, 0],
      [0, 0],
    ][i];
    if (i !== 0 || shapes.has(0)) {
      const model = scenery(i, 0, 0, 0);
      model.scale.setScalar(
        i === 0 ? 0.92 : i >= 6 ? 0.82 : i === 3 ? 1.22 : 1.65,
      );
      model.scale.z *= 1.52;
      model.rotation.z = -0.28;
      model.position.set(a + dx, Y(b) + dy, 2.3);
      c.add(model);
    }
  });
  return { group, countries, hits, texture: land.t };
}
