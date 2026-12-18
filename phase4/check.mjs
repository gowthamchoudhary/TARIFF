import { chromium } from "playwright-core";
const browser = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-background-timer-throttling",
  ],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.setDefaultTimeout(45000);
page.on("pageerror", (e) => console.log("Error", e.message));
await page.addInitScript(() => {
  const f = window.setInterval;
  window.setInterval = (cb, ms, ...args) => {
    if (ms === 1000 && cb.toString().includes("winner")) { window.step = cb; return 0; }
    return f(cb, ms, ...args);
  };
});
await page.goto("http://127.0.0.1:" + (process.env.PORT || 3094) + "/?mock=1");
const wait = (ms) => page.waitForTimeout(ms),
  shot = (name) => page.screenshot({ path: "shots/" + name + ".png" }),
  click = (text) => page.getByText(text, { exact: true }).first().click();
await page.waitForSelector("canvas[data-gpu]");
await wait(900);
await shot("laptop");
await click("Offer");
await page.locator(".order").first().click();
await click("Confirm sale");
await wait(960);
await shot("trade");
await wait(2300);
await page.locator('[aria-label="USA details"]').click();
await wait(800);
await shot("america");
await page.keyboard.press("Escape");
await wait(650);
await page.setViewportSize({ width: 390, height: 844 });
await wait(800);
await shot("phone");
await page.locator('[aria-label="India details"]').click();
await wait(800);
await shot("tap");
await page.keyboard.press("Escape");
await page.setViewportSize({ width: 1366, height: 768 });
await wait(850);
console.log(await page.evaluate(() => typeof window.step));
await page.evaluate(() => {
  for (let j = 0; j < 115; j++) window.step();
});
await wait(180);
await shot("climate");
await page.evaluate(() => {
  for (let j = 0; j < 65; j++) window.step?.();
});
await wait(300);
await shot("war");
await page.evaluate(() => {
  for (let j = 0; j < 115; j++) window.step();
});
await wait(270);
await shot("war-alarm"); await page.evaluate(()=>{for(let j=0;j<5;j++)window.step()}); await wait(400); await shot("damage");
await page.evaluate(() => {
  for (let j = 0; j < 270; j++) window.step();
});
await wait(300);
await page.getByText(/wins/).waitFor();
await shot("winner");
await browser.close();



