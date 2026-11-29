// PasskeySigner in a real browser: Chromium, a real module Worker, IndexedDB,
// and a CDP virtual authenticator with PRF (ctap2.1, internal, resident keys, UV).
// Run with `npm run test:e2e`; needs `npx playwright install chromium`.

import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { build } from "esbuild";
import { nip19 } from "nostr-tools";
import { chromium, type Browser, type CDPSession, type Page } from "playwright";

const bundle = async (entry: string) => (await build({
  entryPoints: [entry], bundle: true, format: "esm", write: false, platform: "browser", target: "es2022",
})).outputFiles[0].text;

let server: http.Server;
let base = "";
let browser: Browser;
let page: Page;
let cdp: CDPSession;

type Courier = {
  enroll(windowMs?: number): Promise<{ pubkey: string; shown?: string }>;
  unlock(): Promise<string>;
  sign(): Promise<{ ok: boolean; pubkey: string }>;
  roundTrip(): Promise<{ opened: string; back: string }>;
  stored(): Promise<Record<string, unknown>[]>;
  forget(): Promise<unknown[]>;
};
const call = <K extends keyof Courier>(name: K, ...args: Parameters<Courier[K]>) =>
  page.evaluate(([n, a]) => ((globalThis as unknown as { courier: Record<string, (...x: unknown[]) => unknown> }).courier[n as string](...(a as unknown[]))), [name, args] as const) as ReturnType<Courier[K]>;

async function credentialCount(authenticatorId: string) {
  return ((await cdp.send("WebAuthn.getCredentials", { authenticatorId })) as { credentials: unknown[] }).credentials.length;
}

describe("PasskeySigner in Chromium", () => {
  let authenticatorId = "";

  before(async () => {
    const [pageJs, workerJs] = await Promise.all([bundle("e2e/passkeyPage.ts"), bundle("src/passkey/worker.ts")]);
    server = http.createServer((req, res) => {
      const js = req.url === "/page.js" ? pageJs : req.url === "/worker.js" ? workerJs : null;
      res.setHeader("content-type", js ? "text/javascript" : "text/html");
      res.end(js ?? '<!doctype html><script type="module" src="/page.js"></script>');
    });
    await new Promise<void>((ok) => server.listen(0, ok));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
    browser = await chromium.launch();
    page = await browser.newPage();
    cdp = await page.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    ({ authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2", ctap2Version: "ctap2_1", transport: "internal", hasResidentKey: true,
        hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true,
      },
    }) as { authenticatorId: string });
    await page.goto(base);
    await page.waitForFunction(() => "courier" in globalThis);
  });

  after(async () => {
    await browser?.close();
    server?.close();
  });

  it("enrols a generated key: one resident passkey, shown nsec matches, only the wrap stored", async () => {
    const { pubkey, shown } = await call("enroll");
    assert.equal(await credentialCount(authenticatorId), 1);
    assert.equal(nip19.decode(shown!).type, "nsec");
    const [record] = await call("stored");
    assert.equal(record.pubkey, pubkey);
    assert.deepEqual(Object.keys(record).sort(), ["createdAt", "credentialId", "ct", "iv", "pubkey", "rpId", "v"]);
    const sig = await call("sign");
    assert.deepEqual(sig, { ok: true, pubkey });
  });

  it("after a reload, the passkey unlocks the stored key in a fresh worker", async () => {
    const [before] = await call("stored");
    await page.reload();
    await page.waitForFunction(() => "courier" in globalThis);
    assert.equal(await call("unlock"), before.pubkey);
    assert.deepEqual(await call("roundTrip"), { opened: "a courier request", back: "a reply", probe: true });
  });

  it("once the window closes, signing asks the passkey again and still works", async () => {
    await call("forget");
    const { pubkey } = await call("enroll", 50);
    await page.waitForTimeout(120);
    assert.deepEqual(await call("sign"), { ok: true, pubkey });
  });

  it("forget leaves no key on the device", async () => {
    assert.deepEqual(await call("forget"), []);
  });
});
