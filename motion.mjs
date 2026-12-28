import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(process.argv[2] || "http://127.0.0.1:8376/src/", {
  waitUntil: "networkidle",
});
const pos = () => page.locator("#coords").innerText();
const start = await pos();
await page.mouse.move(850, 400);
await page.locator("#hint").waitFor();
assert.match(await page.locator("#hint").innerText(), /中国/);
await page.mouse.down();
await page.mouse.move(970, 420, { steps: 15 });
await page.mouse.up();
await page.waitForTimeout(400);
assert.notEqual(start, await pos());
await page.click("#reset");
await page.waitForTimeout(1200);
await page.mouse.move(859, 394);
for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -65);
await page
  .locator(".crumb")
  .filter({ hasText: "省级" })
  .waitFor({ timeout: 7000 });
await page.waitForTimeout(500);
await page.click("#reset");
await page.waitForTimeout(1000);
await page.click("#layers");
for (const key of ["grid", "labels", "values", "terrain", "auto"]) {
  await page.click("#" + key);
  await page.waitForTimeout(100);
  await page.click("#" + key);
}
await page.click("#layers");
await page.click("#spin");
await page.waitForTimeout(500);
assert.notEqual(start, await pos());
await page.click("#spin");
assert.deepEqual(errors, []);
console.log("OK drag, hover, auto zoom, reset, layers, rotation");
await browser.close();
