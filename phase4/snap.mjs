import { chromium } from "playwright-core";
const b = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-background-timer-throttling",
  ],
});
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("error", e.message.slice(0, 300)));
page.on("console", (e) => {
  if (e.type() === "error") console.log(e.text().slice(0, 260));
});
await page.goto("http://127.0.0.1:" + (process.env.PORT || 3094) + "/?mock=1");
await page.waitForTimeout(4000);
console.log(
  await page.evaluate(() => [
    document.querySelector("canvas")?.dataset.gpu,
    document.body.innerText.slice(0, 100),
  ]),
);
await page.screenshot({ path: "shots/world.png" });
await page.locator('[aria-label="Brazil details"]').click({ timeout: 3000 });
await page.waitForTimeout(950);
await page.screenshot({ path: "shots/brazil.png" });
await b.close();

