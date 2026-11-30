/**
 * PasskeySigner: a Nostr key that lives on this device, wrapped under a
 * WebAuthn PRF passkey, and decrypted only inside the key-holder Worker.
 *
 *   - Enrol: import an nsec, or generate one and show it once. A passkey is
 *     created for rpId `tollbooth-dpyc.com` (discoverable, user verification
 *     required, user.id = the pubkey), its PRF derives the wrap key, and the
 *     wrapped nsec is stored in IndexedDB.
 *   - Unlock: the patron verifies with the passkey; the Worker unwraps and
 *     holds the key for a short window, then wipes it. An operation after the
 *     window asks for the passkey again.
 *   - Never: published to a relay, exported, or sent to a server. Losing the
 *     device or the passkey loses this copy of the key.
 */

import type { EventTemplate, VerifiedEvent } from "nostr-tools";
import { nip19 } from "nostr-tools";
import type { Signer } from "../signer.ts";
import { COURIER_RP_ID } from "./kek.ts";
import type { HolderRequest, HolderResponse, KeyChannel } from "./keyHolder.ts";
import { indexedDbVault, type KeyVault, type VaultRecord } from "./vault.ts";
import { createPasskey, evaluatePrf, type Credentials } from "./webauthn.ts";

export interface PasskeyOptions {
  /** The key holder, normally `workerChannel(new Worker(…))`. */
  channel: KeyChannel;
  vault?: KeyVault;
  credentials?: Credentials;
  rpId?: string;
  /** How long one unlock lasts; capped by the holder. */
  windowMs?: number;
}

type Resolved = Required<Omit<PasskeyOptions, "windowMs">> & { windowMs?: number };

function resolve(o: PasskeyOptions): Resolved {
  const credentials = o.credentials ?? (globalThis.navigator?.credentials as Credentials | undefined);
  if (!credentials) throw new Error("This browser has no passkeys (WebAuthn).");
  return { channel: o.channel, vault: o.vault ?? indexedDbVault(), credentials, rpId: o.rpId ?? COURIER_RP_ID, windowMs: o.windowMs };
}

async function ask(channel: KeyChannel, req: HolderRequest, transfer?: Transferable[]): Promise<Extract<HolderResponse, { ok: true }>> {
  const res = await channel.call(req, transfer);
  if (!res.ok) throw Object.assign(new Error(res.error), { code: res.code });
  return res;
}

const buf = (b: Uint8Array) => [b.buffer as ArrayBuffer];

export class PasskeySigner implements Signer {
  readonly kind = "passkey" as const;
  readonly #o: Resolved;
  readonly #record: VaultRecord;

  private constructor(o: Resolved, record: VaultRecord) {
    this.#o = o;
    this.#record = record;
  }

  /**
   * Make a device key: import `nsec`, or generate one. Returns the signer,
   * unlocked, and for a generated key its nsec, which the page shows once
   * and does not keep.
   */
  static async enroll(opts: PasskeyOptions & { nsec?: string; userName?: string }): Promise<{ signer: PasskeySigner; nsecShownOnce?: string }> {
    const o = resolve(opts);
    let imported: Uint8Array | undefined;
    if (opts.nsec !== undefined) {
      const d = nip19.decode(opts.nsec.trim());
      if (d.type !== "nsec") throw new Error("Expected an nsec1… key.");
      imported = Uint8Array.from(d.data);
    }
    const staged = await ask(o.channel, { op: "stage", secretKey: imported }, imported ? buf(imported) : []);
    const pubkey = staged.pubkey!;
    try {
      const userName = opts.userName ?? nip19.npubEncode(pubkey).slice(0, 20) + "…";
      const created = await createPasskey({ credentials: o.credentials, rpId: o.rpId, pubkey, userName });
      const prf = created.prf ?? (await evaluatePrf({ credentials: o.credentials, rpId: o.rpId, credentialIds: [created.credentialId] })).prf;
      const sealed = await ask(o.channel, { op: "seal", prf, windowMs: o.windowMs }, buf(prf));
      const record: VaultRecord = { ...sealed.wrapped!, credentialId: created.credentialId, rpId: o.rpId, createdAt: Math.floor(Date.now() / 1000) };
      await o.vault.put(record);
      return { signer: new PasskeySigner(o, record), nsecShownOnce: staged.nsec };
    } catch (e) {
      await o.channel.call({ op: "lock" });
      throw e;
    }
  }

  /**
   * Unlock a device key with its passkey. With `pubkey`, that key's passkey;
   * without, the patron picks among this device's passkeys.
   */
  static async unlock(opts: PasskeyOptions & { pubkey?: string }): Promise<PasskeySigner> {
    const o = resolve(opts);
    const records = opts.pubkey ? [await o.vault.get(opts.pubkey)].filter((r): r is VaultRecord => !!r) : await o.vault.list();
    const mine = records.filter((r) => r.rpId === o.rpId);
    if (!mine.length) throw new Error("No passkey key is stored on this device.");
    const signer = new PasskeySigner(o, mine[0]);
    return signer.#unlockFrom(mine);
  }

  /** The device keys stored here, as pubkeys. */
  static async stored(vault: KeyVault = indexedDbVault()): Promise<string[]> {
    return (await vault.list()).map((r) => r.pubkey);
  }

  async #unlockFrom(records: VaultRecord[]): Promise<PasskeySigner> {
    const o = this.#o;
    // Name only the wraps stored here (not an empty allow list). A stale
    // passkey for this rpId — one left after forget(), or one from another
    // device copy — must not be chosen in place of the wrap we can open.
    // No authenticatorAttachment or hints are set, so any provider that
    // holds one of these credentials may be offered.
    const got = await evaluatePrf({ credentials: o.credentials, rpId: o.rpId, credentialIds: records.map((r) => r.credentialId) });
    const record = records.find((r) => r.credentialId === got.credentialId);
    if (!record || (got.pubkey && got.pubkey !== record.pubkey)) {
      got.prf.fill(0);
      throw new Error("That passkey does not belong to a key stored here.");
    }
    await ask(o.channel, { op: "unlock", prf: got.prf, wrapped: record, windowMs: o.windowMs }, buf(got.prf));
    return record === this.#record ? this : new PasskeySigner(o, record);
  }

  /** Run on the holder; when its window has closed, verify again once and retry. */
  async #run<T>(req: HolderRequest): Promise<T> {
    try {
      return (await ask(this.#o.channel, req)).result as T;
    } catch (e) {
      if ((e as { code?: string }).code !== "locked") throw e;
      await this.#unlockFrom([this.#record]);
      return (await ask(this.#o.channel, req)).result as T;
    }
  }

  get pubkey(): string { return this.#record.pubkey; }

  async getPublicKey(): Promise<string> { return this.#record.pubkey; }
  signEvent(template: EventTemplate): Promise<VerifiedEvent> { return this.#run({ op: "signEvent", template }); }
  nip44Encrypt(pubkey: string, text: string): Promise<string> { return this.#run({ op: "nip44Encrypt", pubkey, text }); }
  nip44Decrypt(pubkey: string, text: string): Promise<string> { return this.#run({ op: "nip44Decrypt", pubkey, text }); }
  nip04Decrypt(pubkey: string, text: string): Promise<string> { return this.#run({ op: "nip04Decrypt", pubkey, text }); }

  /** Wipe the decrypted key now. The device copy stays. */
  async lock(): Promise<void> { await this.#o.channel.call({ op: "lock" }); }

  /** Lock, and delete this key's wrapped copy from the device. The passkey itself is removed in the OS or browser. */
  async forget(): Promise<void> {
    await this.lock();
    await this.#o.vault.delete(this.#record.pubkey);
  }
}
