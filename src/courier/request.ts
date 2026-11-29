/**
 * A Secure Courier request, end to end in the browser: read the link's hints,
 * find and open the DM on the rendezvous relay, check its form and
 * attestation, and send the reply back to the same relay.
 *
 * The link (`courier_url` from tollbooth-dpyc's `open_channel`) carries hints
 * only, in the URL fragment: v, relay, nonce, op, to, svc, exp. Nothing in it
 * is trusted. What the page shows comes from the DM it decrypts, and the
 * operator's identity from the attestation it verifies.
 *
 * Optional by design: a patron with a full Nostr client (Pricing Studio,
 * Amber, Clave) answers the same DM there, and the operator cannot tell the
 * difference.
 */

import { nip19, type Event as NostrEvent, type Filter } from "nostr-tools";
import { SimplePool } from "nostr-tools/pool";
import { sendDm, type DmResult, type Publish } from "../nostrDm.ts";
import { isNpub } from "../npubInput.ts";
import type { Signer } from "../signer.ts";
import { verifyProvenanceAttestation, type AttestationVerdict } from "./attestation.ts";
import { buildCourierReply, CourierFormError, parseCourierForm, type CourierForm } from "./form.ts";
import { openDm, type OpenedDm } from "./unwrap.ts";

export interface CourierLink {
  relay: string;
  nonce: string;
  /** The operator's npub (the attestation must be signed by it to show as this operator). */
  operatorNpub: string;
  /** The patron the request is for. */
  recipientNpub: string;
  service: string;
  /** Unix seconds after which the request cannot be answered. */
  expiresAt: number;
}

export class CourierLinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CourierLinkError";
  }
}

/** Read a courier link's fragment (`#v=1&relay=…`), or a whole URL. Version 1 only. */
export function parseCourierLink(input: string): CourierLink {
  const hash = input.includes("#") ? input.slice(input.indexOf("#") + 1) : input;
  const q = new URLSearchParams(hash);
  if (q.get("v") !== "1") throw new CourierLinkError("This courier link is from a newer or unknown version.");
  const need = (k: string) => {
    const v = q.get(k);
    if (!v) throw new CourierLinkError(`The courier link has no ${k}.`);
    return v;
  };
  const relay = need("relay");
  if (!/^wss?:\/\/[^\s]+$/.test(relay)) throw new CourierLinkError("The courier link's relay is not a websocket URL.");
  const operatorNpub = need("op");
  const recipientNpub = need("to");
  if (!isNpub(operatorNpub) || !isNpub(recipientNpub)) throw new CourierLinkError("The courier link's npubs are not valid.");
  const exp = Number(need("exp"));
  if (!Number.isSafeInteger(exp) || exp <= 0) throw new CourierLinkError("The courier link's expiry is not a time.");
  return { relay, nonce: need("nonce"), operatorNpub, recipientNpub, service: need("svc"), expiresAt: exp };
}

export interface CourierRequest {
  dm: OpenedDm;
  /** Absent for a legacy NIP-04 request or a client with no form; show `dm.content` then. */
  form?: CourierForm;
  attestation: AttestationVerdict | null;
  /** The attestation verified and was signed by the operator the link names. */
  fromLinkedOperator: boolean;
}

/** Read the form and attestation a request DM carries, checked against who it is for. */
export function readCourierRequest(dm: OpenedDm, recipientNpub: string, operatorNpub?: string): CourierRequest {
  const tag = (name: string) => (dm.encryption === "nip44" ? dm.tags.find((t) => t[0] === name)?.[1] : undefined);
  const formText = tag("form");
  let form: CourierForm | undefined;
  if (formText !== undefined) form = parseCourierForm(formText);
  const attText = tag("attestation");
  const nonce = form?.nonce ?? dm.content.match(/nonce\s*=\s*@@@([^@]+)@@@/)?.[1]?.trim() ?? "";
  const attestation = attText === undefined ? null : verifyProvenanceAttestation(attText, {
    senderPubkeyHex: dm.senderPubkey, subjectNpub: recipientNpub, challenge: nonce,
  });
  const operatorHex = operatorNpub && isNpub(operatorNpub) ? (nip19.decode(operatorNpub).data as string) : undefined;
  return {
    dm, form, attestation,
    fromLinkedOperator: !!attestation?.valid && !!operatorHex && attestation.operatorPubkeyHex === operatorHex,
  };
}

export type QueryRelay = (relay: string, filter: Filter) => Promise<NostrEvent[]>;

async function poolQuery(relay: string, filter: Filter): Promise<NostrEvent[]> {
  const pool = new SimplePool();
  try {
    return await pool.querySync([relay], filter, { maxWait: 5000 });
  } finally {
    try { pool.close([relay]); } catch { /* already quiet */ }
  }
}

/**
 * Find the request a link points at: DMs to the signer on the link's relay,
 * opened, newest first, until one carries the link's nonce. Null when none
 * does (expired, already answered, or not for this key).
 */
export async function findCourierRequest(opts: {
  link: CourierLink;
  signer: Signer;
  query?: QueryRelay;
  now?: number;
}): Promise<CourierRequest | null> {
  const { link, signer } = opts;
  const me = await signer.getPublicKey();
  if (nip19.npubEncode(me) !== link.recipientNpub) {
    throw new CourierLinkError("This request is for another npub. Unlock that key to answer it.");
  }
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  if (link.expiresAt < now) throw new CourierLinkError("This request has expired. Ask for a new one.");
  const query = opts.query ?? poolQuery;
  // A gift wrap's created_at is blurred up to two days back; the rumor inside carries the real time.
  const events = await query(link.relay, { kinds: [1059, 4], "#p": [me], since: now - 3 * 24 * 60 * 60, limit: 200 });
  const opened: OpenedDm[] = [];
  for (const ev of events) {
    try { opened.push(await openDm(ev, signer)); } catch { /* not ours, or not a DM */ }
  }
  opened.sort((a, b) => b.createdAt - a.createdAt);
  const matches: CourierRequest[] = [];
  for (const dm of opened) {
    let req: CourierRequest;
    try { req = readCourierRequest(dm, link.recipientNpub, link.operatorNpub); } catch (e) {
      if (e instanceof CourierFormError) continue;
      throw e;
    }
    const nonce = req.form?.nonce ?? (dm.content.includes(`@@@${link.nonce}@@@`) ? link.nonce : undefined);
    if (nonce === link.nonce) matches.push(req);
  }
  // The operator sends each request twice, NIP-17 and NIP-04; the NIP-17 one carries the form.
  return matches.find((m) => m.form) ?? matches[0] ?? null;
}

/**
 * Answer a request: the reply JSON, NIP-17 wrapped by `signer`, to the DM's
 * sender, on the form's rendezvous relay only, quoting the request in an `e`
 * tag. No copy to self, so nothing of the reply lingers on other relays.
 */
export async function sendCourierReply(opts: {
  request: CourierRequest;
  values: Record<string, string>;
  signer: Signer;
  publish?: Publish;
}): Promise<DmResult> {
  const { request } = opts;
  if (!request.form) throw new CourierFormError("This request has no form to answer.");
  const body = buildCourierReply(request.form, opts.values);
  return sendDm({
    to: nip19.npubEncode(request.dm.senderPubkey),
    body,
    signer: opts.signer,
    relays: [request.form.rendezvousRelay],
    tags: [["e", request.dm.id]],
    copyToSelf: false,
    publish: opts.publish,
  });
}
