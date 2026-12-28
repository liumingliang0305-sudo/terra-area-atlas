import fs from "node:fs";
const data = (k) => JSON.parse(fs.readFileSync(k + ".json"));
const a = data("baseline-bench"),
  b = data("src-bench"),
  t = data("timings");
const med = (vs) => vs.toSorted((x, y) => x - y)[Math.floor(vs.length / 2)];
for (const k of Object.keys(a[0])) {
  if (k.endsWith("IDs")) {
    console.log(k, a[0][k].filter((x, i) => x !== b[0][k][i]).length);
    continue;
  }
  const v = med(a.map((it) => it[k])),
    u = med(b.map((it) => it[k]));
  console.log(k, v, u, v / u);
}
for (let key in t)
  console.log(
    key,
    "clicks",
    med(t[key].flatMap((x) => x.clicks)),
    "ready",
    t[key].map((x) => x.ready),
  );
