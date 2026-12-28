import { chromium } from "playwright";
import { build } from "esbuild";
import fs from "node:fs";
const version = process.argv[2] || "src",
  rounds = Number(process.argv[3] || 3);
const script =
  fs.readFileSync(version === "baseline" ? "original.js" : "app.js", "utf8") +
  `
window.probe={
 ready:()=>!!(layers.world&&terrain&&!frame),
 pick,go,draw,zoomBy,
 start:()=>[cx,cy,base],
 move:x=>{lon=x;draw(true)},
 set:(x,y,k)=>{lon=x;lat=y;z=k;draw()},
 state:()=>[group,selected,lon,lat,z],
 view:(key,id)=>{group=key;selected=id;draw()},
 load,
};
`;
const js = (
  await build({
    stdin: { contents: script, resolveDir: process.cwd() },
    minify: true,
    bundle: true,
    write: false,
  })
).outputFiles[0].text;
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.error(e.message));
await page.route("**/app.js", (r) =>
  r.fulfill({ body: js, contentType: "text/javascript" }),
);
await page.goto("http://127.0.0.1:8376/" + version + "/");
await page.waitForFunction(() => window.probe?.ready());
console.log("ready (ms)", await page.evaluate(() => performance.now()));
await page.waitForTimeout(350);
const stats = [];
for (let round = 0; round < rounds; round++) {
  const result = await page.evaluate(async () => {
    const { pick, draw, start, move, set, load, view } = probe;
    const [x, y, r] = start(),
      now = () => performance.now(),
      tick = () => new Promise(requestAnimationFrame);
    const out = {},
      pts = [];
    for (let i = 0; i < 1000; i++) {
      let a = i * 2.39996323,
        b = Math.sqrt((i + 0.5) / 1000) * r * 0.99;
      pts.push([x + b * Math.cos(a), y + b * Math.sin(a)]);
    }
    function picking(key) {
      const ids = [];
      const t = now();
      for (const pt of pts) ids.push(pick(...pt)?.id || "");
      out[key] = now() - t;
      out[key + "IDs"] = ids;
    }
    view("world", "CHN");
    set(109, 28, 1);
    await tick();
    picking("worldPick");
    let t = now();
    for (let i = 0; i < 6; i++)
      view("world", ["CHN", "JPN", "RUS", "CAN", "IND", "AUS"][i]);
    out.selection = (now() - t) / 6;
    view("world", "CHN");
    async function frames(name, start, step) {
      await tick();
      const initial = now();
      let spent = 0;
      for (let i = 0; i < 45; i++) {
        const t = now();
        move(start + i * step);
        spent += now() - t;
        await tick();
      }
      out[name + "Ms"] = spent / 45;
      out[name + "FPS"] = 45000 / (now() - initial);
    }
    await frames("rotate", 100, 1.7);
    t = now();
    for (let i = 0; i < 6; i++) set(109 + i, 28, 1);
    out.settle = (now() - t) / 6;
    await load("CHN");
    await load("440000");
    set(105, 31, 2.1);
    view("CHN", "CHN");
    picking("provincePick");
    await frames("province", 105, 0.28);
    set(113, 23.6, 12);
    view("440000", "440000");
    picking("cityPick");
    await frames("city", 113, 0.02);
    t = now();
    for (let i = 0; i < 6; i++) set(113 + 0.05 * i, 23.6, 12);
    out.citySettle = (now() - t) / 6;
    return out;
  });
  stats.push(result);
  console.log(
    version,
    round,
    JSON.stringify(
      Object.fromEntries(
        Object.entries(result)
          .filter(([k]) => !k.endsWith("IDs"))
          .map(([k, v]) => [k, +v.toFixed(3)]),
      ),
    ),
  );
  fs.writeFileSync(version + "-bench.json", JSON.stringify(stats));
}
await browser.close();
