import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto("https://tarrrif-devnet.vercel.app/?mock=1");
  await p.waitForSelector(".guide", { timeout: 10000 });
  await p.evaluate(() => document.fonts.ready);
  for (const name of ["intro", "rules", "technology"]) {
    await p.screenshot({ path: "proof/" + name + ".png" });
    console.log(
      name,
      await p.locator(".guide h2").innerText(),
      await p.locator("main").evaluate((e) => [e.scrollWidth, e.scrollHeight]),
    );
    await p.locator(".guide .quick").click();
  }
  await p.getByText("Sign in with Phantom", { exact: true }).waitFor();
  await p.reload();
  await p.getByText("Play vs bots", { exact: true }).waitFor();
} finally {
  await browser.close();
}
