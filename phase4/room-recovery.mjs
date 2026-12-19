import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const url = process.env.GAME_URL;
if (!url || !new URL(url).searchParams.get("room"))
  throw Error("Pass an active GAME_URL with a room ID");
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(35000);
  const watch = url + "&watch=1";
  await p.route("https://devnet-as.magicblock.app/**", (r) => r.abort());
  await p.goto(watch);
  await p
    .locator(".waiting .primary")
    .getByText(/Retry/)
    .or(p.locator(".waiting button", { hasText: "Retry" }))
    .first()
    .waitFor();
  console.log("RPC retry visible");
  await p.unroute("https://devnet-as.magicblock.app/**");
  await p.route("https://devnet-as.magicblock.app/**", async (r) => {
    const response = await r.fetch();
    const json = await response.json();
    if (
      r.request().postDataJSON()?.method === "getMultipleAccounts" &&
      json.result?.value?.length === 11
    ) {
      const game = json.result.value[8]?.data;
      if (!game) return r.fulfill({ response, json });
      const bytes = Buffer.from(game[0], "base64");
      bytes[41] = 1;
      bytes.writeBigInt64LE(1n, 42);
      game[0] = bytes.toString("base64");
    }
    await r.fulfill({ response, json });
  });
  await p.locator(".waiting button", { hasText: "Retry" }).click();
  await p.locator(".recovery").waitFor();
  assert.match(await p.locator(".recovery").innerText(), /Round delayed/i);
  console.log("Stuck message visible");
  await p.unroute("https://devnet-as.magicblock.app/**");
  await p.locator(".recovery button").evaluate((b) => b.click());
  await p.waitForSelector(".livebar");
  assert.equal(await p.locator(".recovery").count(), 0);
  assert.equal(await p.locator("nav").count(), 0);
  console.log("Reconnected, watch only");
  const c = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await c.addInitScript(() => {
    localStorage.setItem("tarrrif:guide:v1", "1");
    window.isPhantomInstalled = true;
    window.phantom = {
      solana: {
        isPhantom: true,
        isConnected: false,
        network: "mainnet-beta",
        publicKey: { toBytes: () => new Uint8Array(32).fill(7) },
        async connect() {
          this.isConnected = true;
        },
        on() {},
        off() {},
      },
    };
  });
  await c.goto(new URL(url).origin + "/?rooms=1");
  await c.locator(".quick").click();
  await c.getByText(/Wrong network/).waitFor();
  console.log("Network warning visible");
} finally {
  await browser.close();
}
