import { topology } from "topojson-server";
import { presimplify, simplify } from "topojson-simplify";
import fs from "node:fs";
fs.mkdirSync("src/geo", { recursive: true });
for (let f of fs.readdirSync("geo")) {
  let raw = JSON.parse(fs.readFileSync("geo/" + f));
  let t = topology({ land: raw }, 1e7);
  fs.writeFileSync("src/geo/" + f, JSON.stringify(t));
  if (f === "world.json") {
    let basic = presimplify(t);
    let obj = simplify(basic, 0.009);
    const { quantize } = await import("topojson-client");
    fs.writeFileSync("src/low.json", JSON.stringify(quantize(obj, 1e6)));
  }
}
