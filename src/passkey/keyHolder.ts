/**
 * The key holder: the only place a passkey-wrapped nsec is ever decrypted.
 *
 * Runs inside a dedicated Web Worker (`worker.ts`), so the decrypted key is
 * never in the page's memory: the page gets back only a pubkey, a signed
 * event, a ciphertext or a plaintext. The decrypted key stays in this closure.
 * It is wiped (zero-filled) when the unlock window ends, on `lock`, and
 * whenever it is replaced. The PRF output is wiped as soon as the
 * key-encryption key is derived from it. Key bytes handed in (an imported
 * nsec, a PRF output) are zero-filled after use; a caller transfers their
 * buffers so no copy is left.
 *
 * What the Worker does not do: protect the key from a script running in the
 * page. WebAuthn runs only in a window, so the PRF output passes through the
 * page on every unlock, and the wrapped key sits in the page origin's
 * IndexedDB. A script that can watch an unlock can unwrap the key itself, and
 * while the key is unlocked any page script can ask this holder to sign or
 * decrypt. The defence against an injected script is the page's CSP.
 *
 * The one time key material leaves: `stage` of a freshly generated key
 * returns its nsec so the page can show it once.
 */

import { generateSecretKey, nip19, type EventTemplate } from "nostr-tools";
import { keyOps } from "../signer.ts";
import { deriveKek, unwrapSecretKey, wrapSecretKey, type WrappedKey } from "./kek.ts";

/** Default and ceiling for how long an unlock lasts. */
export const UNLOCK_WINDOW_MS = 2 * 60 * 1000;
export const MAX_UNLOCK_WINDOW_MS = 15 * 60 * 1000;

export type HolderRequest =
  | { op: "stage"; secretKey?: Uint8Array }
  | { op: "seal"; prf: Uint8Array; windowMs?: number }
  | { op: "unlock"; prf: Uint8Array; wrapped: WrappedKey; windowMs?: number }
  | { op: "signEvent"; template: EventTemplate }
  | { op: "nip44Encrypt" | "nip44Decrypt" | "nip04Decrypt"; pubkey: string; text: string }
  | { op: "status" }
  | { op: "lock" };

export type HolderResponse =
  | { ok: true; pubkey?: string; nsec?: string; wrapped?: WrappedKey; result?: unknown; unlocked?: boolean }
  | { ok: false; error: string; code?: "locked" | "nothing-staged" | "bad-request" };

export interface KeyHolder {
  handle(req: HolderRequest): Promise<HolderResponse>;
}

const locked: HolderResponse = { ok: false, error: "The key is locked. Verify with your passkey again.", code: "locked" };

export function createKeyHolder(opts: { setTimer?: typeof setTimeout; clearTimer?: typeof clearTimeout } = {}): KeyHolder {
  const setTimer = opts.setTimer ?? setTimeout;
  const clearTimer = opts.clearTimer ?? clearTimeout;
  let key: Uint8Array | null = null;
  let staged: Uint8Array | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const wipe = (b: Uint8Array | null) => { b?.fill(0); };
  const lockNow = () => {
    wipe(key); key = null;
    wipe(staged); staged = null;
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
  };
  const hold = (sk: Uint8Array, windowMs?: number) => {
    wipe(key);
    key = sk;
    if (timer !== undefined) clearTimer(timer);
    const ms = Math.min(Math.max(windowMs ?? UNLOCK_WINDOW_MS, 1), MAX_UNLOCK_WINDOW_MS);
    timer = setTimer(lockNow, ms);
    // Node keeps a process alive for a pending timer; a browser has no unref.
    (timer as { unref?: () => void }).unref?.();
  };

  async function handle(req: HolderRequest): Promise<HolderResponse> {
    switch (req.op) {
      case "stage": {
        let sk: Uint8Array;
        if (req.secretKey) {
          if (req.secretKey.length !== 32) { wipe(req.secretKey); return { ok: false, error: "A Nostr secret key is 32 bytes.", code: "bad-request" }; }
          sk = Uint8Array.from(req.secretKey);
          wipe(req.secretKey);
        } else {
          sk = generateSecretKey();
        }
        wipe(staged);
        staged = sk;
        const pubkey = keyOps(sk).getPublicKey();
        return req.secretKey ? { ok: true, pubkey } : { ok: true, pubkey, nsec: nip19.nsecEncode(sk) };
      }
      case "seal": {
        if (!staged) { wipe(req.prf); return { ok: false, error: "No key is waiting to be sealed.", code: "nothing-staged" }; }
        const kek = await deriveKek(req.prf).finally(() => wipe(req.prf));
        const wrapped = await wrapSecretKey(kek, staged);
        const sk = staged;
        staged = null;
        hold(sk, req.windowMs);
        return { ok: true, pubkey: wrapped.pubkey, wrapped };
      }
      case "unlock": {
        const kek = await deriveKek(req.prf).finally(() => wipe(req.prf));
        try {
          const sk = await unwrapSecretKey(kek, req.wrapped);
          hold(sk, req.windowMs);
          return { ok: true, pubkey: req.wrapped.pubkey };
        } catch (e) {
          return { ok: false, error: (e as Error).message };
        }
      }
      case "status":
        return { ok: true, unlocked: key !== null };
      case "lock":
        lockNow();
        return { ok: true };
      default: {
        if (!key) return locked;
        const ops = keyOps(key);
        try {
          switch (req.op) {
            case "signEvent": return { ok: true, result: ops.signEvent(req.template) };
            case "nip44Encrypt": return { ok: true, result: ops.nip44Encrypt(req.pubkey, req.text) };
            case "nip44Decrypt": return { ok: true, result: ops.nip44Decrypt(req.pubkey, req.text) };
            case "nip04Decrypt": return { ok: true, result: await ops.nip04Decrypt(req.pubkey, req.text) };
          }
        } catch (e) {
          return { ok: false, error: (e as Error).message };
        }
        return { ok: false, error: "Unknown request.", code: "bad-request" };
      }
    }
  }
  return { handle };
}

/** How the page talks to the holder. */
export interface KeyChannel {
  call(req: HolderRequest, transfer?: Transferable[]): Promise<HolderResponse>;
}

/** A channel to the holder in a dedicated Worker running `worker.ts`. */
export function workerChannel(worker: Worker): KeyChannel {
  let next = 0;
  const waiting = new Map<number, (r: HolderResponse) => void>();
  worker.addEventListener("message", (e: MessageEvent<{ id: number; res: HolderResponse }>) => {
    const done = waiting.get(e.data?.id);
    if (done) { waiting.delete(e.data.id); done(e.data.res); }
  });
  return {
    call: (req, transfer = []) => new Promise((resolve) => {
      const id = ++next;
      waiting.set(id, resolve);
      worker.postMessage({ id, req }, transfer);
    }),
  };
}

/**
 * A channel to a holder in this same thread. No isolation from page scripts:
 * for tests, and for runtimes with no Worker.
 */
export function inThreadChannel(holder: KeyHolder = createKeyHolder()): KeyChannel {
  return { call: (req) => holder.handle(req) };
}
