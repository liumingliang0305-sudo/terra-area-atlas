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

const profiles = JSON.parse(fs.readFileSync("profiles.json"));
const destinations = Object.values(profiles).filter((p) => p.consular);
assert.equal(destinations.length, 196);
for (const [id, p] of Object.entries(profiles)) {
  const place = ids.get(id);
  assert(place, id);
  if (p.consular) {
    assert.equal(place.p, "world");
    assert(
      p.capital &&
        p.population &&
        p.location &&
        p.language &&
        p.industry &&
        p.updated,
      id,
    );
    assert.match(p.consular, /^https:\/\/cs\.mfa\.gov\.cn\/ljmdd\//);
    for (const url of [p.overview, p.relations])
      assert.match(
        url,
        /^https:\/\/www\.fmprc\.gov\.cn\/web\/gjhdq_676201\/gj_676203\//,
      );
    assert.equal(
      new URL("../", p.overview).href,
      new URL("../", p.relations).href,
      id,
    );
  }
  for (const url of [p.guide, p.green].filter(Boolean))
    assert.match(
      url,
      /^https:\/\/www\.mofcom\.gov\.cn\/dl\/gbdqzn\/upload\/[\w-]+\.pdf$/,
    );
  if (p.trade) assert.match(p.trade, /^约?\d+(\.\d+)?[亿万]美元$/);
  if (p.flows) {
    assert(p.trade.endsWith("亿美元"));
    const [outgoing, incoming] = p.flows.map(Number);
    const total = parseFloat(p.trade.replace("约", ""));
    assert(Math.abs(total - outgoing - incoming) < 0.16, id);
  }
}
for (const key of ["consular", "overview", "relations", "guide", "green"]) {
  const urls = Object.values(profiles)
    .map((p) => p[key])
    .filter(Boolean);
  assert.equal(new Set(urls).size, urls.length, key);
  console.log(key, urls.length);
}
