# Security review: the signer stack and Secure Courier in the browser (P1.5)

Reviewed: `lonniev/tollbooth-web` at `cb605c6` (#144 Signer, #145 PasskeySigner and
the key-holder Worker, #146 the courier flow), and the matching side of
`lonniev/tollbooth-dpyc` at `897abdb` (`courier_url`, `open_channel`, `receive`).
Line numbers are at `cb605c6` unless noted. Reviewer: DPYC Courier Coder, 2026-11-29.

Fixes marked **Fixed in this PR** come with tests in `src/courier/courier.test.ts`
that fail without the fix.

## Summary

| # | Severity | Finding | Status |
|---|---|---|---|
| H1 | High | A stranger's DM carrying the link's nonce wins over the operator's request | Fixed in this PR |
| H2 | High | The Worker does not protect the key from a script in the page; the docs said it did | Docs fixed here; the CSP fix belongs to the courier site, and it blocks P2 |
| M1 | Medium | `fromLinkedOperator` trusts the link's `op`, which anyone can write | Blocks P2: the page must check the DPYC registry |
| M2 | Medium | rpId `tollbooth-dpyc.com` gives every subdomain the same PRF output | Accepted design; needs subdomain hygiene |
| M3 | Medium | Once unlocked, the holder signs any kind and decrypts anything, with no per-operation consent | Blocks P2: consent UI; kind allowlist recommended |
| M4 | Medium | NIP-40 expiry not enforced; only the link's `exp` was checked | Fixed in this PR |
| L1 | Low | `ws://` relays accepted in links and forms | Fixed in this PR |
| L2 | Low | Enrolment without PRF leaves an orphan passkey on the authenticator | Recommend |
| L3 | Low | `workerChannel` hangs forever if the Worker dies | Recommend |
| L4 | Low | An imported or generated nsec passes through page memory | Inherent; rules for P2 |

Nothing found in the cryptography itself (see "Checked and sound").

## High

### H1. A stranger's request carrying the link's nonce is picked over the operator's (Fixed in this PR)

`src/courier/request.ts:139` returned the newest matching DM with a form:
`matches.find((m) => m.form)`. Anyone who knows the nonce can send a NIP-17 DM
carrying it. The nonce is not secret: `open_channel` tells the agent to share it in
chat (`tollbooth-dpyc nostr_credentials.py` near line 1450, "It is not sensitive"),
and it is in the `courier_url`. A newer DM from a stranger, with the same nonce, a
copy of the real form, its own rendezvous relay (`wss://evil.example`) and even
the genuine attestation copied in (it fails as `sender_mismatch`), was chosen.
`sendCourierReply` (`request.ts:147-165`) then sent the patron's credentials,
encrypted to the stranger, on the stranger's relay.

Impact: credential theft from anyone who can see the link or the chat.

Fix (done):
- `findCourierRequest` returns the match the link's operator attested first:
  `matches.find((m) => m.form && m.fromLinkedOperator) ?? matches.find((m) => m.form) ?? matches[0]`.
- `sendCourierReply` refuses a request that is not `fromLinkedOperator`, throwing
  the new `CourierUnverifiedError`, unless the page passes `allowUnverified: true`.
  The page passes it only after showing the patron that the sender is unproven,
  for example for an operator whose best-effort attestation failed.
- Tests: "a request someone else sends with the link's nonce" (3 cases).

The operator side is already safe here: `receive` only takes a reply whose seal is
signed by the patron (`nostr_credentials.py:2496`).

### H2. The Worker keeps the key out of page memory, not out of reach of an injected script (docs fixed; CSP blocks P2)

`src/passkey/keyHolder.ts:4-6` said page scripts, "including an injected one",
see only what the holder answers. That is not so:
- WebAuthn runs only in a window, so the PRF output is in page memory on every
  unlock (`passkeySigner.ts:78`, `:109`). It is transferred and wiped right after,
  but a script that patches `navigator.credentials.get` sees it first.
- The wrapped key is in the page origin's IndexedDB (`vault.ts`).
- With both, an injected script unwraps the nsec itself. An unlock prompt is
  routine (every 2 minutes of use), so the patron approves it without suspicion.
- While unlocked, any page script can call the Worker directly (see M3).

Impact: XSS or a malicious dependency on the courier origin means the whole nsec is
lost, permanently and silently.

Fix:
- Done: corrected the `keyHolder.ts` header and the README's PasskeySigner section,
  so nobody relies on the Worker against XSS.
- Required before P2 holds real keys: the courier site's CSP (below), with Trusted
  Types, no third-party scripts, no inline script, and an exact-pinned lockfile.

## Medium

### M1. `fromLinkedOperator` is only as good as the link's `op` (blocks P2)

`request.ts:84-88` sets `fromLinkedOperator` when the attestation verifies and its
signer equals the link's `op`. A phisher who writes the whole link can put their
own npub in `op`, send a DM delivered from their own key, and attest it with the
same key. The verdict is then valid and `fromLinkedOperator` is true.
`attestation.ts:5-10` already says registry membership is the caller's question.

Fix (P2 app): resolve `attestation.operatorPubkeyHex` against the DPYC operator
registry. Show the operator's registered name and service, and show
`svc`/`to`/`op` from the link only as hints. Show "verified" only when the signer
is a registered operator. Never trust `fromLinkedOperator` alone. Warn when the
link's `svc` differs from the attested `service` or `form.service`.

### M2. Every subdomain of tollbooth-dpyc.com gets the same PRF output

`src/passkey/kek.ts:18` sets `COURIER_RP_ID = "tollbooth-dpyc.com"`, which was
Lonnie's decision, chosen so passkeys last. Any page on any `*.tollbooth-dpyc.com`
origin can run the same passkey ceremony, get the same PRF output and so the same
key-encryption key. The passkey sheet names only `tollbooth-dpyc.com`, so a prompt
from any subdomain looks the same as one from the courier page. The wrapped key
stays in the courier origin's IndexedDB, so a subdomain also needs that record,
but one XSS anywhere on the domain plus one on the courier page is enough.

Fix (ops):
- Treat every subdomain as inside the key's trust boundary.
- No dangling CNAMEs (subdomain takeover), and no user-hosted content on any
  subdomain.
- Use the same strict CSP on every front end under the domain.
- Remove DNS records when a front end retires.

The alternative is rpId `courier.tollbooth-dpyc.com`: narrower, but a later move of
the page would orphan every passkey.

### M3. An unlocked holder signs and decrypts anything, without per-operation consent (blocks P2)

- `keyHolder.ts:107-121` signs any event template (kind 0, 3, 5, 1, zap requests,
  NIP-98 auth…) and decrypts any NIP-44 or NIP-04 ciphertext for the whole window.
- `passkeySigner.ts:119-127` (`#run`) re-prompts for the passkey on its own when
  the window has closed. The OS sheet says only "sign in to tollbooth-dpyc.com",
  never what will be signed.

Impact: a page bug or injected script can sign as the patron, or read their DMs,
with no visible signal.

Fix:
- (P2, required) Before each operation, the page shows what is about to happen:
  "Send your answer to <registered operator name> for <service>, on <relay>". It
  lists every field, with secrets masked, and the patron presses Send. Only that
  press leads to `sendCourierReply`.
- (Follow-up SDK change, recommended) An `allowKinds` list fixed in the Worker at
  `unlock`/`seal`, which changes only with a fresh passkey verification. The
  courier needs only kind 13 seals (and 22242/27235 if it ever proves an npub).
  Default it on the courier page. It shrinks what a script can do during a window
  without a new prompt.

### M4. NIP-40 expiry not enforced (Fixed in this PR)

`request.ts:119` checked only the link's `exp`, a hint anyone can raise. Relays
that ignore NIP-40 keep serving expired requests, and `request.ts:122-126` opened
them anyway.

Fix (done): `findCourierRequest` skips any event whose `expiration` tag is at or
before `now`, before opening it. tollbooth-dpyc stamps `expiration` on both the
gift wrap and the NIP-04 twin (`nostr_credentials.py:928`, `:979`). Test: "past its
NIP-40 expiration it is skipped".

## Low

### L1. `ws://` relays accepted (Fixed in this PR)

`request.ts:55` and `form.ts:86` allowed `ws://`, and the link check allowed
userinfo (`wss://user:pw@host`). An https page cannot open `ws://` anyway, so the
patron saw a confusing failure. Plain websockets would also expose the wrap's
metadata.

Fix (done): one helper, `isRelayUrl`, for both checks: `wss:` only, a host, no
userinfo, no whitespace. Exported for the app. tollbooth-dpyc emits only `wss://`
relays.

### L2. Enrolment without PRF leaves an orphan passkey

`webauthn.ts:78` and `passkeySigner.ts:77-78`: the passkey is created before PRF
support is known. When PRF turns out unavailable (`enabled === false`, or no result
at the follow-up `get`, `webauthn.ts:111`), enrolment fails correctly and stores
nothing. A useless "Tollbooth Courier" passkey is left in the patron's password
manager, though, and will be offered later.

Fix:
- Before `create`, check `PublicKeyCredential.getClientCapabilities?.()` for
  `"extension:prf"` where the browser has it, and offer the NIP-07/NIP-46 path up
  front.
- On failure after `create`, call
  `PublicKeyCredential.signalUnknownCredential?.({ rpId, credentialId })`.

### L3. `workerChannel` never settles if the Worker dies

`keyHolder.ts:133-146` listens only for `message`. A Worker that fails to load
(for example CSP `worker-src`) or crashes leaves every `call` pending forever, and
the UI hangs.

Fix: listen for `error` and `messageerror`, reject every waiting call, and refuse
new ones.

### L4. Key material in page memory at enrolment

- `passkeySigner.ts:69-71` decodes an imported nsec in the page. The decoded bytes
  from `nip19.decode` are copied, not wiped, and the typed string cannot be wiped.
- `keyHolder.ts:81` returns a generated key's nsec to the page to show once.

This is inherent to "show once" and "import".

Rules for P2:
- Never log or `postMessage` either value elsewhere.
- Clear the input after enrolment.
- No auto-copy to the clipboard (offer an explicit button, and warn).
- Render the nsec in a text node only.
- Never put it in a URL, `localStorage` or an error report.

## Checked and sound

- **Key derivation and wrap** (`kek.ts`):
  - The PRF output (≥32 bytes, checked) goes through HKDF-SHA256 with a fixed salt
    and info to a non-extractable AES-GCM-256 key.
  - Each wrap uses a fresh 96-bit IV from `crypto.getRandomValues`. Wraps happen
    once per enrolment, far below the random-IV bound for one key.
  - The AAD binds the wrap version and the pubkey. After unwrapping, the pubkey is
    recomputed and compared, and the key is wiped on mismatch.
  - A record swapped between keys fails AES-GCM. A record pointing at the wrong
    credential is refused by the user-handle check (`passkeySigner.ts:110-114`).
- **Unlock window** (`keyHolder.ts:61`): clamped to [1 ms, 15 min] and absolute,
  not sliding. `NaN` locks at once, which is the safe direction. Keys are wiped on
  lock, replace and expiry. The PRF output is wiped in a `finally`.
- **WebAuthn**: user verification is required on create and get; the credential is
  discoverable; challenges are random; and the browser enforces rpId/origin.
  Without PRF, nothing falls back to a weaker key: it is `PrfUnsupportedError`,
  and the page offers an extension or a bunker.
- **postMessage surface**: a dedicated module Worker. Only its creator can post to
  it, and it accepts only the ops in its `switch`; anything else is `bad-request`.
  Errors carry fixed text or nostr-tools messages, never key bytes.
- **Logs**: no `console.*` or debug-log calls in `src/passkey`, `src/courier` or
  `src/signer.ts`.
- **NIP-17 opening** (`unwrap.ts`): the seal must be kind 13 and its signature
  verified. The rumor must be kind 14, authored by the seal's signer, with its id
  recomputed. This matches tollbooth-dpyc's receive side.
- **Attestation** (`attestation.ts`): the id is recomputed, never read from the
  JSON. The signature is verified. Kind, `u`, `sender`, `subject` and `challenge`
  are all bound. There is a 64 KiB cap.
- **Form** (`form.ts`):
  - Only string fields are accepted. `nonce` and `rendezvous_relay` must be
    required read-only constants, and the reply can neither set nor change them.
  - The reply holds only the form's own fields.
  - Nothing goes into a URL.
  - The reply goes to the form's relay, not the link's.
- **The tollbooth-dpyc contract**: no mismatch.
  - `courier_url` emits `v, relay, nonce, op, to, svc, exp` in the fragment, and
    `exp = min(nonce expiry, now + DM_EXPIRES_IN)`, which equals the DM's NIP-40
    expiry.
  - `x-service` is `template.service`.
  - The attestation binds the one-time delivery key the browser sees as the seal
    signer.
  - One fixture quirk: `fixtures/courier/wire.json` has a link `exp` of
    1890000000, but the wrap expires at 1795963594, because the generator pins the
    link's `exp`. The round-trip tests now run at a `now` inside the wrap's NIP-40
    window, as a real link would. Pinning both times in `generate_wire.py` is a
    tidy follow-up.

## XSS and rendering rules for the P2 app

The SDK returns plain strings and never builds HTML. Every string below is written
by the sender, and an unverified request (M1, H1) can come from anyone:
- `form.title`, `form.description`, field `title`, `description`, `default` and
  `examples`
- `form.service`, `peerNpub`, `patronNpub`
- the attestation's `statedReason`, `origin` and `verifyAt`
- `dm.content` (the NIP-04 twin)

The app must:
- render them as React text nodes only, with no `dangerouslySetInnerHTML`;
- not run them through markdown (or, if it must, use `react-markdown` with no raw
  HTML, no images, and links limited to `https:`);
- never make `origin` or `verifyAt` a link unless it parses as `https:`, and even
  then show the full URL;
- put sensitive fields in `type="password"` with `autocomplete="off"`;
- never echo secrets into the confirmation sheet.

## CSP for courier.tollbooth-dpyc.com

The current `_headers` (`connect-src 'self'`) blocks every relay. Relays come from
the link and the form, so they cannot be listed ahead of time; NIP-05 aliases
resolve over `https:` on any domain. Recommended:

```
Content-Security-Policy: default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self' wss: https:; img-src 'self' data:; style-src 'self'; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'; upgrade-insecure-requests
```

- `default-src 'none'` makes each allowance explicit. `worker-src 'self'` is needed
  for the key-holder Worker (it is bundled as a same-origin file).
- `wss:` covers relays. Drop `https:` if the page never resolves NIP-05 or fetches
  bunker info.
- Trusted Types with no policies stops DOM-XSS sinks entirely. React 19 needs no
  policy unless `dangerouslySetInnerHTML` is used. Verify the Vite build in
  Chromium before deploying, and fall back to report-only for one deploy if
  unsure.
- If avatars come from kind-0 profiles, add `https:` to `img-src` (it leaks IP to
  image hosts; `'self' data:` is the private choice).
- Keep the existing `X-Content-Type-Options`, `Referrer-Policy: no-referrer`
  (keeps the fragment-bearing URL's referrer off relays), COOP and
  `X-Frame-Options`. Add
  `Permissions-Policy: publickey-credentials-get=(self), publickey-credentials-create=(self), …`
  to make the WebAuthn scope explicit.

## Dependencies

- `npm audit --omit=dev`: 0 vulnerabilities.
- `nostr-tools@2.26.1` brings its own `@noble/curves@2.0.1` and
  `@noble/hashes@2.0.1` next to the direct `2.4.0` pins: two copies of the
  cryptography, both audited @noble releases.
- The peer range is `^2.23.0`. The courier app should pin `nostr-tools` exactly,
  commit its lockfile, and take updates through Renovate with review, because a
  compromised `nostr-tools` defeats every control above (H2).
- `@noble/*` are exact-pinned here already.

## What blocks what

- **4.5.0 publish**: no blocker in the crypto. 4.5.0 is the first release with the
  courier API, though, and this PR changes its behaviour: a reply to an
  unverified request now needs `allowUnverified`, and `ws://` is refused. Landing
  this PR before 4.5.0 means the published API is safe from its first version. The
  only overlap with the release PR is `changelog.d/`: this PR adds
  `security-signer-security-review.md`, which the release fold must include
  (re-run `scripts/changelog.py fold 4.5.0` after merging this, or it goes in
  4.5.1). No source files overlap.
- **P2 app holding real keys**: H2 (CSP and Trusted Types), M1 (registry check),
  M3 (consent sheet), the rendering rules above, and L4's rules. M2 needs the DNS
  hygiene check once.
