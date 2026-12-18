import fs from "node:fs";
import { feature } from "topojson-client";
import { geoEquirectangular } from "d3-geo";
import clip from "polygon-clipping";
const atlas = JSON.parse(
  fs.readFileSync("node_modules/world-atlas/countries-50m.json"),
);
const countries = atlas.objects.countries;
countries.geometries = countries.geometries.filter(
  (a) => ![356, 10].includes(+a.id),
);
let india;
function multi(g) {
  return g.type === "Polygon" ? [g.coordinates] : g.coordinates;
}
if (fs.existsSync("india.geojson")) {
  const data = JSON.parse(
    fs.readFileSync("india.geojson", "utf8").replace(/^\uFEFF/, ""),
  );
  const shapes = (data.features || [data]).map((x) => multi(x.geometry || x));
  india = clip.union(...shapes);
  if (!india.length) throw Error("Empty India geometry");
}
const project = geoEquirectangular()
  .scale(180 / Math.PI)
  .translate([0, 0]);
const xy = (p) => {
  const [x, y] = project(p);
  return [+x.toFixed(3), +((-y - 14) * 1.34).toFixed(3)];
};
// Unwrap crossing rings before cutting them into two pieces at +/-180.
function projectPieces(poly) {
  const rings = poly.map((r) => r.map(xy));
  if (
    !rings.some((r) => r.some(([x], i) => i && Math.abs(x - r[i - 1][0]) > 180))
  )
    return [rings];
  const unwrapped = rings.map((r) => {
    let last = r[0][0];
    return r.map(([x, y]) => {
      while (x - last > 180) x -= 360;
      while (x - last < -180) x += 360;
      last = x;
      return [x, y];
    });
  });
  const result = [];
  for (const offset of [-360, 0, 360]) {
    const cut = clip.intersection(unwrapped, [
      [
        [offset - 180, -140],
        [offset + 180, -140],
        [offset + 180, 140],
        [offset - 180, 140],
        [offset - 180, -140],
      ],
    ]);
    for (const p of cut)
      result.push(p.map((r) => r.map(([x, y]) => [x - offset, y])));
  }
  return result;
}
const output = [];
for (const f of feature(atlas, countries).features) {
  if (!f.geometry) continue;
  let polys = multi(f.geometry);
  if (india && [586, 156, 524, 64, 50, 104, 4].includes(+f.id))
    polys = clip.difference(polys, india);
  output.push([+f.id || 0, polys.flatMap(projectPieces)]);
}
if (india) output.push([356, india.flatMap(projectPieces)]);
fs.writeFileSync("public/world.json", JSON.stringify(output));
console.log(output.length, "features, India geometry:", !!india);
