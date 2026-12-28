import { feature } from "topojson-client";
import { geoArea } from "d3-geo";
import fs from "node:fs";
import assert from "node:assert/strict";
const root = "src/",
  read = (f) => JSON.parse(fs.readFileSync(root + f));
const places = read("places.json");
const stats = {};
const ids = new Map(places.map((p) => [p.id, p]));
assert.equal(ids.size, places.length);
for (const p of places) {
  assert(p.p === "world" || ids.has(p.p), p.id);
  assert(p.a > 0 && p.n, p.id);
  if (p.f) assert(fs.existsSync(root + "flags/" + p.f + ".svg"));
  stats[p.s] = (stats[p.s] || 0) + 1;
}
const groups = [...new Set(places.map((p) => p.p))];
for (let group of groups) {
  const t = read("geo/" + group + ".json");
  const features = feature(t, t.objects.land).features;
  assert.deepEqual(
    features.map((f) => f.id).sort(),
    places
      .filter((p) => p.p === group)
      .map((p) => p.id)
      .sort(),
  );
  for (const f of features) {
    const size = geoArea(f);
    assert(size > 0 && size < 4, group + "/" + f.id + " " + size);
  }
}
console.log(places.length, groups.length, stats);
