import { chromium } from "playwright-core";
import { Keypair, Transaction } from "@solana/web3.js";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
mkdirSync("proof", { recursive: true });
const url = process.env.GAME_URL || "http://127.0.0.1:3105/";
const contexts = [];
async function profile(id) {
  const key = Keypair.generate();
  const context = await chromium.launchPersistentContext(
    mkdtempSync(join(tmpdir(), "tarrrif-judge-")),
    {
      channel: "chrome",
      headless: true,
      viewport: { width: 1440, height: 900 },
      args: [
        "--enable-gpu",
        "--ignore-gpu-blocklist",
        "--disable-background-timer-throttling",
      ],
    },
  );
  contexts.push(context);
  const page = context.pages()[0];
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) => console.log(id, "PAGE", e.message.slice(0, 230)));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(id, "ERROR", m.text().slice(0, 230));
  });
  page.on("requestfailed", (r) =>
    console.log(id, "failed", r.url().slice(0, 80), r.failure()),
  );
  await page.exposeFunction("testSign", (arr) => {
    assert.equal(new URL(page.url()).origin, new URL(url).origin);
    const tx = Transaction.from(Buffer.from(arr));
    assert.equal(tx.instructions.length, 1);
    assert.deepEqual(
      [...tx.instructions[0].data.subarray(0, 8)],
      [62, 198, 214, 193, 213, 159, 108, 210],
    );
    assert(tx.feePayer.equals(key.publicKey));
    assert(
      tx.instructions.every(
        (ix) =>
          ix.programId.toBase58() ===
          "U277dpLfpudKVzniMYiGza15yfSnZAEsUmTV1HoKTCy",
      ),
    );
    tx.partialSign(key);
    return [...tx.signature];
  });
  await page.addInitScript(
    (pub) => {
      if (!location.search.includes("intro=1"))
        localStorage.setItem("tarrrif-tour", "1");
      window.isPhantomInstalled = true;
      window.approvals = 0;
      window.phantom = {
        solana: {
          isPhantom: true,
          isConnected: false,
          publicKey: { toBytes: () => Uint8Array.from(pub) },
          async connect() {
            this.isConnected = true;
          },
          async disconnect() {
            this.isConnected = false;
          },
          on() {},
          off() {},
          async signTransaction(t) {
            window.approvals++;
            const sig = await window.testSign([
              ...t.serialize({ requireAllSignatures: false }),
            ]);
            t.addSignature(t.feePayer, Uint8Array.from(sig));
            return t;
          },
        },
      };
    },
    [...key.publicKey.toBytes()],
  );
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (process.argv.includes("prize")) {
    await page.waitForSelector(".prize a[target]");
    console.log(
      "PRIZE",
      await page.locator(".prize a[target]").getAttribute("href"),
    );
    await page.screenshot({ path: "proof/trophy.png" });
    return;
  }
  if (process.argv.includes("quick")) {
    await page.evaluate(() => localStorage.removeItem("tarrrif-tour"));
    await page.goto(url + "?intro=1");
    await page.waitForSelector(".tour");
    await page.screenshot({ path: "proof/tour.png" });
    await page.evaluate(() => (window.phantom.solana.network = "mainnet-beta"));
    await page.locator(".quick").click();
    await page.getByText(/Check your network/).waitFor();
    assert.equal(await page.evaluate(() => window.approvals), 0);
    await page.evaluate(() => (window.phantom.solana.network = "devnet"));
    await page.locator(".quick").click();
    await page.waitForSelector(".joined");
    await page.getByText(/No devnet SOL/).waitFor();
    assert.equal(await page.evaluate(() => window.approvals), 1);
    await page.screenshot({ path: "proof/quick.png" });
    console.log("QUICK joined");
    await page.waitForSelector(".livebar", { timeout: 45000 });
    await page.waitForTimeout(10000);
    await page.screenshot({ path: "proof/bots.png" });
    await page.waitForSelector(".prize a[target]", { timeout: 360000 });
    console.log(
      "AWARD",
      await page.locator(".prize a[target]").getAttribute("href"),
    );
    await page.screenshot({ path: "proof/award.png" });
    return;
  }
  await page.waitForSelector(".join .seats button", { timeout: 35000 });
  const shot = (name) => page.screenshot({ path: "proof/" + name + ".png" });
  console.log(
    id,
    key.publicKey.toBase58(),
    (await page.locator("body").innerText()).slice(0, 450),
  );
  await page.waitForTimeout(1100);
  await shot(id + "-lobby");
  if (process.argv.includes("inspect")) return;
  await page.getByText("Connect Phantom", { exact: true }).click();
  await page.getByPlaceholder("Your name").fill(id);
  await page
    .locator(".seats button")
    .nth(id === "Indigo" ? 0 : 2)
    .click();
  await page.getByText("Join & authorize session", { exact: true }).click();
  await page.waitForSelector(".joined,.join [role=alert]:visible");
  if (await page.locator(".join [role=alert]").isVisible())
    throw Error(await page.locator(".join [role=alert]").innerText());
  await shot(id + "-joined");
  console.log(id, "joined");
  return page;
}
try {
  const a = await profile("Indigo");
  if (a) {
    const b = await profile("Copper");
    await a.waitForSelector(".livebar", { timeout: 60000 });
    await b.waitForSelector(".livebar");
    console.log("LIVE");
    await a.screenshot({ path: "proof/live.png" });
    const shot = async (page, name) =>
      page.screenshot({ path: "proof/" + name + ".png" });
    const action = async (page, name, prepare = async () => {}) => {
      const old = await page
        .locator('a[href*="/tx/"]')
        .first()
        .getAttribute("href");
      await page.locator("nav button").filter({ hasText: name }).click();
      await prepare(page);
      await page.locator(".panel .primary").click();
      await page.waitForFunction(
        (prev) =>
          document.querySelector('a[href*="/tx/"]')?.href !== prev ||
          document.querySelector(".toast")?.innerText.includes("failed"),
        old,
        { timeout: 11000 },
      );
      console.log(
        name,
        await page.locator('.livebar a[href*="/tx/"]').getAttribute("href"),
      );
      await page.locator(".panel").waitFor({ state: "hidden", timeout: 8000 });
    };
    const pick = (page, text) =>
      page.locator(".choices button").filter({ hasText: text }).click();
    const qty = (page, n) =>
      page.locator("input[type=number]").first().fill(String(n));
    try {
      await action(a, "Feed");
      await action(a, "Tariffs", async (p) => {
        await p.locator("select").first().selectOption("2");
        await p.locator("select").last().selectOption("25");
      });
      await action(a, "Offer", async (p) => {
        await pick(p, "Energy");
        await qty(p, 4);
      });
      await action(b, "Offer", async (p) => {
        await p.locator(".order").first().click();
        await shot(p, "fill");
      });
      await b.waitForTimeout(1100);
      await shot(b, "deal");
      await action(a, "Upgrade", (p) => pick(p, "Green"));
      await action(b, "Buy", (p) => pick(p, "Minerals"));
      await action(b, "Sell", (p) => pick(p, "Minerals"));
      console.log(
        "APPROVALS",
        await a.evaluate(() => window.approvals),
        await b.evaluate(() => window.approvals),
      );
      for (const page of [a, b]) {
        assert.equal(await page.evaluate(() => window.approvals), 1);
        const ws = await page.locator(".livebar").getAttribute("data-ws");
        console.log("Websocket updates", ws);
        assert(Number(ws) > 0);
      }
    } catch (e) {
      console.log("TEST FAILURE", e.message.slice(0, 450));
      process.exitCode = 1;
      for (const [i, p] of [a, b].entries()) {
        console.log((await p.locator("body").innerText()).slice(-460));
        await shot(p, "error" + i);
        await p.keyboard.press("Escape");
      }
    }
    await a.locator(".result").waitFor({ timeout: 120000 });
    await shot(a, "climate");
    await a.locator("header").getByText("War 30").waitFor({ timeout: 60000 });
    await a.locator("header button").click();
    await a.waitForTimeout(500);
    await shot(a, "pairs");
    console.log("PAIRS", await a.locator(".panel").innerText());
    await a.keyboard.press("Escape");
    await b
      .locator("header")
      .getByText("Climate + War")
      .waitFor({ timeout: 145000 });
    await shot(b, "final-round");
    await b.locator(".result").waitFor({ timeout: 100000 });
    await shot(b, "results");
    await b.locator(".panel h2").waitFor({ timeout: 60000 });
    await a.locator(".panel h2").waitFor({ timeout: 60000 });
    await shot(a, "winner");
    console.log("WINNER", await a.locator(".panel").innerText());
    assert.equal(
      await a.locator(".panel h2").innerText(),
      await b.locator(".panel h2").innerText(),
    );
  }
} finally {
  for (const c of contexts) await c.close();
}
