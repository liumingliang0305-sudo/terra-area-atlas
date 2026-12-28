import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.url() + " " + r.status());
});
await page.goto(process.argv[2] || "http://127.0.0.1:8319", {
  waitUntil: "networkidle",
});
async function check(selector, text) {
  await page.locator(selector).filter({ hasText: text }).first().waitFor();
  console.log(selector, text);
}
async function find(place) {
  await page.fill("#q", place);
  await page.keyboard.press("Enter");
  await check("h1", place);
  await page.waitForTimeout(1100);
}
await check("#detail", "9,600,000");
await page.mouse.move(775, 365);
await check("#hint", "中国");
await page.click('#rows [data-place="BRA"]');
await check("#profile", "巴西利亚");
await page.click("#profile");
await check(".country", "铁矿砂");
await check(".amounts", "715.87");
assert.match(
  await page.locator('article a[href$="/baxi.pdf"]').getAttribute("href"),
  /mofcom\.gov\.cn/,
);
assert.equal(await page.locator('article a[href*="cs.mfa.gov.cn"]').count(), 1);
assert.equal(await page.locator('article a[href*="fmprc.gov.cn"]').count(), 2);
await page.keyboard.press("Escape");
await page.click("#home");
await check("#profile", "北京");
await page.click("#enter");
await check("#listTitle", "省级");
await page.waitForTimeout(700);
await page.click("#all");
assert.equal(await page.locator("article .row").count(), 34);
await page.locator('article button[data-place="440000"]').click();
await check("h1", "广东省");
await page.click("#enter");
await check("#listTitle", "市级");
await find("深圳市");
await check(".num", "1,991.64");
await page.click("#up");
await check("#listTitle", "省级");
await find("美国");
await page.click("#enter");
await check("#listTitle", "各州");
await page.waitForTimeout(900);
await page.click("#all");
assert.equal(await page.locator("article .row").count(), 51);
await page.keyboard.press("Escape");
await find("加利福尼亚州");
await check(".num", "423,967");
await find("日本");
await page.click("#enter");
await check("#listTitle", "分区");
await find("台湾省");
await check(".num", "36,014");
await page.click("#home");
await page.waitForTimeout(1100);
await page.click("#info");
await check("article", "333");
await page.click("#close");
await page.setViewportSize({ width: 390, height: 844 });
await page.click("#enter");
await check(".crumb", "省级");
await find("浙江省");
await page.click("#enter");
await check(".crumb", "市级");
await find("杭州市");
assert.equal(await page.locator("#profile").count(), 0);
await find("尼日利亚");
await page.click("#profile");
await check(".country", "阿布贾");
await check(".country", "职衔");
await page.click("#close");
await find("梵蒂冈");
await page.click("#profile");
await check(".country", "未匹配");
assert.equal(await page.locator(".trade").count(), 0);
await page.keyboard.press("Escape");
await find("南极洲");
await check(".noProfile", "暂无");
assert.equal(await page.locator("#profile").count(), 0);
console.log(await page.locator(".num").innerText());
console.log("Errors", errors);
assert.deepEqual(errors, []);
await browser.close();
