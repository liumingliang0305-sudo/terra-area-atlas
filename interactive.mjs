import { chromium } from "playwright";
import fs from "node:fs";
const browser = await chromium.launch({ channel: "chrome" });
const stats = {};
for (let round = 0; round < 3; round++)
  for (const version of round % 2 ? ["src", "baseline"] : ["baseline", "src"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    await page.addInitScript(() => {
      const ctx = CanvasRenderingContext2D.prototype,
        old = ctx.stroke;
      window.timings = [];
      ctx.stroke = function (...args) {
        if (this.canvas.id === "earth" && this.lineWidth === 1 && !args.length)
          timings.push(performance.now());
        return old.apply(this, args);
      };
    });
    await page.goto("http://127.0.0.1:8376/" + version + "/", {
      waitUntil: "networkidle",
    });
    await page.waitForTimeout(350);
    const state = await page.evaluate(async () => {
      const raf = () =>
        new Promise((r) => requestAnimationFrame(() => r(performance.now())));
      const canvas = document.querySelector("#earth"),
        clicks = [],
        ready = timings.slice(),
        ids = [];
      for (const [x, y] of [
        [859, 235],
        [862, 397],
        [722, 460],
        [860, 234],
        [721, 459],
        [858, 393],
        [858, 232],
        [720, 461],
        [859, 400],
      ]) {
        await raf();
        const t = performance.now();
        canvas.onpointerup({
          type: "pointerup",
          clientX: x,
          clientY: y,
          pointerId: 1,
        });
        await raf();
        const dt = (await raf()) - t;
        clicks.push(dt);
        ids.push(document.querySelector("h1").textContent);
      }
      return { ready, clicks, ids };
    });
    console.log(version, JSON.stringify(state));
    (stats[version] ??= []).push(state);
    await page.close();
  }
fs.writeFileSync("timings.json", JSON.stringify(stats));
await browser.close();
