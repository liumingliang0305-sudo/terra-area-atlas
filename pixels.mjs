import { chromium } from "playwright";
import { build } from "esbuild";
import sharp from "sharp";
import fs from "node:fs";
const browser = await chromium.launch({ channel: "chrome" });
const views = [
  ["world", "CHN", 109, 28, 1],
  ["world", "RUS", 65, 65, 0.8],
  ["world", "USA", -97, 33, 1.48],
  ["world", "FJI", 179, -13, 2.42],
  ["world", "ATA", 0, -89, 1.07],
  ["CHN", "CHN", 105, 31, 2.1],
  ["440000", "440300", 113, 23.6, 12],
  ["USA", "USA", -96, 38, 2.22],
  ["world", "BRA", -65, -26, 1, true],
  ["CHN", "440000", 110, 32, 3.9, true],
  ["world", "CHN", 109, 28, 1, "mobile"],
  ["CHN", "CHN", 105, 31, 2.1, "mobile"],
];
for (const version of ["baseline", "src"]) {
  const script =
    fs.readFileSync(version === "baseline" ? "original.js" : "app.js", "utf8") +
    `window.probe={ready:()=>!!(layers.world&&terrain&&!frame),async set(key,id,x,y,k,fast){
if(key!=='world')await load(key)
group=key;selected=id;lon=x;lat=y;z=k;update();draw(fast)
}};`;
  const js = (
    await build({
      stdin: { contents: script, resolveDir: process.cwd() },
      minify: true,
      bundle: true,
      write: false,
    })
  ).outputFiles[0].text;
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.on("pageerror", (e) => console.error(e.message));
  await page.route("**/app.js", (r) =>
    r.fulfill({ body: js, contentType: "text/javascript" }),
  );
  await page.goto("http://127.0.0.1:8376/" + version + "/");
  await page.waitForFunction(() => window.probe?.ready());
  for (let [i, [k, id, x, y, z, f]] of views.entries()) {
    if (f === "mobile") await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(
      (args) => probe.set(...args),
      [k, id, x, y, z, f === true],
    );
    const name = version + i + ".png";
    await page.screenshot({ path: name });
    if (version === "src") {
      const a = await sharp("baseline" + i + ".png")
          .raw()
          .toBuffer(),
        b = await sharp(name).raw().toBuffer();
      let changed = 0,
        large = 0,
        max = 0;
      for (let j = 0; j < a.length; j += 3) {
        const d = Math.max(
          Math.abs(a[j] - b[j]),
          Math.abs(a[j + 1] - b[j + 1]),
          Math.abs(a[j + 2] - b[j + 2]),
        );
        if (d) changed++;
        if (d > 5) large++;
        max = Math.max(max, d);
      }
      console.log(i, k, { changed, large, max });
    }
  }
  await page.close();
}
await browser.close();
