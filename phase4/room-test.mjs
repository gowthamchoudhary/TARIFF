import { chromium } from "playwright-core";
import { generateKeyPairSync, sign } from "node:crypto";
import { PublicKey, Transaction } from "@solana/web3.js";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
mkdirSync("proof", { recursive: true });
const url = process.env.GAME_URL || "http://127.0.0.1:3105/";
const contexts = [];
async function profile(id) {
  const pair = generateKeyPairSync("ed25519");
  const key = {
    publicKey: new PublicKey(
      pair.publicKey.export({ type: "spki", format: "der" }).subarray(-32),
    ),
  };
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
    return [...sign(null, tx.serializeMessage(), pair.privateKey)];
  });
  await page.exposeFunction("testRoom", (arr) => {
    const msg = Buffer.from(arr);
    assert.equal(new URL(page.url()).origin, new URL(url).origin);
    const [title, mode, owner, at, nonce] = msg.toString().split("\n");
    if (title === new URL(url).origin) {
      assert.equal(mode, "Sign in to TARRRIF on Solana Devnet");
      assert.equal(
        owner,
        "View your matches. This does not authorize transactions.",
      );
      assert.equal(at, key.publicKey.toBase58());
      return [...sign(null, msg, pair.privateKey)];
    }
    assert.equal(title, "TARRRIF devnet room");
    assert.equal(mode, "solo");
    assert.equal(owner, key.publicKey.toBase58());
    assert(Math.abs(Date.now() - Number(at)) < 30000 && nonce.length === 36);
    return [...sign(null, msg, pair.privateKey)];
  });
  await page.addInitScript(() => localStorage.setItem("tarrrif:guide:v1", "1"));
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
          async signMessage(m) {
            return {
              signature: Uint8Array.from(await window.testRoom([...m])),
            };
          },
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

  const solo = process.argv.includes("solo");
  if (solo) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText("Sign up", { exact: true }).click();
    await page.getByPlaceholder("Your name").fill(id);
    await page.getByText("Sign up with Phantom", { exact: true }).click();
    await page.getByText("Skip to rooms", { exact: true }).click();
    await page.waitForSelector(".passport");
    if (process.argv.includes("hard5")) {
      await page.getByRole("button", { name: "5 rounds", exact: true }).click();
      await page.getByRole("button", { name: "Hard", exact: true }).click();
      await page
        .locator(".matchOptions")
        .screenshot({ path: "proof/hard5.png" });
    }
    await page.screenshot({ path: "proof/rooms-home.png" });
    await page.locator(".roomhome .quick").click();
    await page.waitForSelector(".join .seats button, .join [role=alert]", {
      timeout: 300000,
    });
    console.log("SOLO", page.url());
    if (await page.locator(".join [role=alert]").count())
      throw Error(await page.locator(".join [role=alert]").innerText());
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
  if (
    !solo ||
    (await page.getByText("Connect Phantom", { exact: true }).count())
  )
    await page.getByText("Connect Phantom", { exact: true }).click();
  assert.equal(await page.locator(".seats .chosen").count(), 0);
  if (solo)
    await page.waitForFunction(
      () => document.querySelector(".join input")?.value === "Indigo",
    );
  await page.getByPlaceholder("Your name").fill(id);
  await page
    .locator(".seats button")
    .nth(id === "Indigo" ? 1 : 2)
    .click();
  await page.getByText("Join & authorize session", { exact: true }).click();
  await page.waitForSelector(".joined,.join [role=alert]:visible");
  if (await page.locator(".join [role=alert]").isVisible())
    throw Error(await page.locator(".join [role=alert]").innerText());
  await shot(id + "-joined");
  console.log(id, "joined");
  if (process.argv.includes("hard5")) {
    assert.match(await page.locator(".joininfo").innerText(), /5 rounds/);
    assert.match(await page.locator(".join").innerText(), /Hard/);
  }
  return page;
}
try {
  const solo = process.argv.includes("solo");
  const [a, b] = await Promise.all(
    solo ? [profile("Indigo")] : [profile("Indigo"), profile("Copper")],
  );
  await Promise.all(
    [a, b]
      .filter(Boolean)
      .map((p) => p.waitForSelector(".livebar", { timeout: 60000 })),
  );
  if (solo) {
    await a.waitForSelector(".coach");
    await a.setViewportSize({ width: 1560, height: 900 });
    await a.waitForTimeout(1800);
    await a.screenshot({ path: "proof/brazil-world.png" });
  }
  const watch = await contexts.at(-1).newPage();
  await watch.goto(a.url() + "&watch=1");
  await watch.waitForSelector(".livebar b");
  assert.equal(await watch.evaluate(() => !!window.phantom), false);
  assert.equal(await watch.locator("nav").count(), 0);
  assert.equal(await watch.locator(".mine").count(), 0);
  console.log("Watch read only", await watch.locator(".livebar b").innerText());
  await a.setViewportSize({ width: 390, height: 844 });
  await a.waitForTimeout(1500);
  await a.screenshot({ path: "proof/room-phone.png" });
  if (solo) {
    const coach = await a.locator(".coach").boundingBox();
    const receipts = await a.locator(".livebar").boundingBox();
    assert(coach && receipts && coach.y + coach.height < receipts.y);
    await a.locator(".coach button").first().click();
    await a.waitForSelector(".panel");
  }
  assert.match(await a.locator(".mine").innerText(), /Brazil/i);
  const game = await a.locator(".livebar a").first().getAttribute("href");
  await a.reload();
  await a.waitForSelector(".livebar", { timeout: 30000 });
  assert.match(await a.locator(".mine").innerText(), /Brazil/i);
  assert.equal(
    await a.locator(".livebar a").first().getAttribute("href"),
    game,
  );
  const sizes = await a
    .locator("nav button")
    .evaluateAll((xs) => xs.map((el) => [el.offsetWidth, el.offsetHeight]));
  console.log("Phone targets", sizes);
  assert(sizes.every(([w, h]) => w >= 44 && h >= 44));
  await a.locator("nav button").filter({ hasText: "Feed" }).click();
  await a.locator(".panel .primary").click();
  await a.waitForSelector('.livebar a[href*="/tx/"]');
  console.log(
    "After reload",
    await a.locator('.livebar a[href*="/tx/"]').getAttribute("href"),
  );
  assert.equal(await a.evaluate(() => window.approvals), 0);
  await a.screenshot({ path: "proof/refreshed.png" });
  if (solo) {
    const room = new URL(a.url()).searchParams.get("room");
    await a.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await a.goto(new URL(url).origin);
    await a.getByText("Log in", { exact: true }).click();
    await a.getByText("Skip to rooms", { exact: true }).click();
    await a.locator('.passport a[href*="' + room + '"]').waitFor();
    console.log("Account restored", await a.locator(".passport").innerText());
  }
} finally {
  for (const c of contexts) await c.close();
}
