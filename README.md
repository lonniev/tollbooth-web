# @tollbooth-dpyc/web

The browser half of [Tollbooth DPYC](https://github.com/lonniev/tollbooth-dpyc):
the shared code every operator front end needs, so a site holds only its own
features. It is the peer of the `tollbooth-dpyc` Python wheel.

- **npub sign-in** — a Nostr DM challenge, or an in-browser session key
- **identity on the connection** — every request signed with the tab's session
  key (NIP-98), or carried by the tab's holder connection, whose npubs a DM
  proved; a call names only the npub
- **MCP client** — one shared connection to the operator, typed wrappers for
  the standard tools (balance, top-up, statement, price, profile)
- **React components** — `AppShell` / `useAppShell`, `SiteNav`, `AccountPage`,
  `RefreshButton`, `NpubGate`, `NostrProfilePanel`, `SessionKeyClaim`, `Wallet`,
  `BalanceAndTopUp`, `PatronCredentialsPanel`, `UsageSummary`, `PriceSheet`, `PatronFundingStatus` /
  `OperatorFundingStatus`, `BuildInfoPanel`, `TimezonePicker`, `TableFilter`,
  `SortHeader` / `PageControls` / `TableShell`, `CardGallery` / `GalleryCarousel`,
  `GhostedPreview`, `ThemeToggle`, `ErrorBoundary`,
  `AvatarPicker`, `DebugPanel`, `QuoteScroller`, `Term`, `InfoTip`, `GrantsPanel`, `useSession`,
  `useBalance`, `useTheme`, `useTimezone`, `useDebugLog`
- **Time zone** — the patron's display zone and the conversions every clock
  needs (render, datetime-local, day-filter bounds), DST-correct
- **Mechanics, not looks** — the newer components take `classNames` per part
  and add no typography or colour of their own; actions are chips
- **Debug log** — every call, result and error from `callTool`, scrubbed of
  nsecs, hex keys, tokens and proofs before it is stored
- **Pages proxy** — the `/mcp` Cloudflare Pages Function

## Use

```ts
// main.tsx — once, before rendering
import { configureTollbooth } from "@tollbooth-dpyc/web";

configureTollbooth({ slug: "chart", appName: "ChartRemotely", mcpUrl: "/mcp" });
```

```tsx
import { callTool, callToolWithContent } from "@tollbooth-dpyc/web";
import { NpubGate, Wallet, useSession } from "@tollbooth-dpyc/web/react";

const displays = await callTool("agent_status");               // chart_agent_status
const { data, images } = await callToolWithContent("snapshot_display", { display: "Desk" });
```

Short tool names are used throughout; the slug is added for you, and the proof
is bound to the full runtime name.

```js
// functions/mcp.js
import { makeMcpProxy } from "@tollbooth-dpyc/web/pages-proxy";
export const onRequest = makeMcpProxy("https://chartremotely-mcp.fastmcp.app/mcp");
```

### Agent guide (`/llms.txt`)

A fetcher that runs no JavaScript gets an empty `#root` from a single-page app.
The Vite plugin builds `/llms.txt` from the service's own sections plus the sections
every operator shares: connecting an agent, payments and identity, license and marks,
and links. It also links the guide from `<head>`, and puts a short intro in an empty
`#root`.

```ts
// vite.config.ts
import { agentGuide } from "@tollbooth-dpyc/web/agent-guide";

plugins: [react(), agentGuide({
  name: "FieldData",
  summary: "What a grower's own weather station and soil probes measured.",
  site: "https://fielddata.tollbooth-dpyc.com",
  mcpUrl: "https://fielddata-mcp.fastmcp.app/mcp",
  toolPrefix: "fielddata",
  source: "https://github.com/lonniev/fielddata-mcp",
  body: "agent-guide.md",   // the service's own "## " sections, no title
})]
```

The build fails if `body` carries a title or one of the shared headings. It also
fails if a URL is not https, or if `toolPrefix` is not a lowercase identifier.
A `#root` that already holds markup keeps it.

### Network failures

`callTool` throws a `NetworkError` when the call never reached the service
(offline, fetch failed, timed out before an answer, the proxy could not reach
the operator) and a plain `Error` for anything the service said. Only the
first is safe to queue and send again:

```ts
import { callTool, isNetworkError } from "@tollbooth-dpyc/web";

try {
  await callTool("task_save", task);
} catch (e) {
  if (isNetworkError(e)) outbox.push({ tool: "task_save", args: task }); // e.tool is the runtime name
  else throw e;
}
```

### Wallet, coupons, tables, theme, error boundary

Mechanics only: the calls, states, paging and persistence are the package's;
every class is yours. Pass `classNames` (each component's type lists its
parts); without them the markup is plain and inherits from the page.

```tsx
import { bootstrapTheme, filterRows, pageRows } from "@tollbooth-dpyc/web";
import {
  ErrorBoundary, PageControls, SortHeader, TableFilter, TableShell,
  ThemeToggle,
} from "@tollbooth-dpyc/web/react";

bootstrapTheme();            // main.tsx, after configureTollbooth: <prefix>:theme → <html>

<ErrorBoundary classNames={{ root: "p-6", chip: "chip" }}>
  <App />
</ErrorBoundary>

<ThemeToggle themes={["dark", "light", "system"]} classNames={{ chip: "chip", active: "chip-on" }} />

<TableFilter
  search={{ value: search, onSearch: setSearch, title: "Case-insensitive regular expression" }}
  dates={{ from, to, onFrom: setFrom, onTo: setTo, field, fields, onField: setField }}
  onClear={clearAll}
  classNames={{ root: "flex gap-2", input: "field", chip: "chip" }}
/>

<SortHeader as="div" label="Date" col="date" activeCol={col} dir={dir} onSort={sortBy} />  // a div grid
```

`TableFilter`'s panel slides itself back on screen on a
phone; `clearPlacement="panel"` puts Clear inside it. Optional extras, all
off until a site passes them: `searches` for a second box, `dates.presets`
for named windows (`datePresetRange` fills From/To), and `clearAlign="end"`.
Every standard-tool wrapper takes the same optional `CallOptions` as `callTool`, last
(`listCanonicalIdentities({ bestEffort: true })`).

### Card gallery and ghosted preview

`CardGallery` draws visual cards as a wrapping grid or a snap carousel.
Pictures lazy-load; a missing or failed picture shows a monogram. Pass
`objectPosition` (`"center"`, or `"center top"` for portraits) and
`aspectRatio`. `theme.css` keeps the track inside the page at phone, tablet
and desktop widths.

```tsx
import { CardGallery, GhostedPreview } from "@tollbooth-dpyc/web/react";

<CardGallery
  items={cards}
  selectedId={openId}
  onSelect={(item) => setOpenId(item.id)}
  objectPosition="center"
/>

<GhostedPreview
  banner={<a href="/wallet">Buy credits</a>}
  mode="gallery"
  images={previewUrls}
  objectPosition="center top"
/>
```

`GhostedPreview` pairs that banner with a muted, `aria-hidden` sketch: gallery
cards or a table skeleton (`columns`, `rows`). The sketch holds no names,
values or sample records.

### Price sheet

`PriceSheet` is an optional page that lists every tool a patron can call, with
what it does and its current fare, read live from `get_pricing_model`. It also
shows how long a tranche of credit lasts. Tools are grouped by fare, cheapest
first, and the free tools fold away underneath. The call is free and needs no
sign-in, so a visitor can read the sheet before buying anything.

This component ships with its own look, so the sheet reads the same at every
operator. It uses only the `--tb-*` tokens, so a site's palette and dark mode
carry over. Import its stylesheet beside `theme.css`, give it the site's fonts
if you like, and add a route:

```css
@import "@tollbooth-dpyc/web/theme.css";
@import "@tollbooth-dpyc/web/price-sheet.css";
.tb-ps { --tb-ps-display-font: var(--font-display); --tb-ps-data-font: var(--font-data); }
```

```tsx
<Route path="/prices" element={<PriceSheet />} />
```

Hovering a card, or focusing it (a tap on a phone), shows the tool's call
syntax from `tools/list`: each parameter with its type, default and purpose.
Operator-only and unpriced tools are left out unless you pass `restricted` or
`unpriced`. `label` renames a tool, and `before` and `children` hold site
content. `priceSheet(model, { slug })` is the same reading without React.

### Wallet

The wallet is the brand: its layout, scope and behavior are the same on every
site, so it has no layout props. `Wallet` is Balance, Top up, Tranches, Coupons
and Statement, always in that order. `WalletFunds` and `WalletStatement` are the
same wallet in two pieces, for a page that puts the statement lower down.
`BalanceAndTopUp` is the one short form, for a Profile or a modal. A site says
where it goes. Each accounting kind carries a decorative mark — available,
deposited, consumed, expired, tranches, expiry, invoice, paid — so the figures
scan the same way on every site.

An amount tile only fills the amount; the invoice is made by the explicit
"Create invoice". An open invoice shows its QR code, Open in wallet, Copy invoice
and Open checkout, and is checked on its own until it settles.

A site restyles it with the variables in `wallet.css`, may decorate the
`.tb-wallet-*` boxes, and may name and mark the amount tiles and the credit
tranches. `wallet.css` brings `price-sheet.css` with it.

```css
@import "@tollbooth-dpyc/web/theme.css";
@import "@tollbooth-dpyc/web/wallet.css";
:root { --tb-tile-bg: #fbf3dc; --tb-wallet-display-font: var(--font-display); }
```

```tsx
<Wallet
  decorateTile={(sats) => ({ name: sats >= 5_000 ? "Harvest" : "Seed", mark: <Sprout size={20} /> })}
  decorateTranche={(tr) => ({ name: tr.amount_sats >= 5_000 ? "Harvest" : "Seed", mark: <Sprout size={20} /> })}
/>
```

A nav chip reads the same figure Wallet does. `useBalance()` re-renders when
Wallet loads, Refresh is pressed, or a top-up settles — no route change.
Unknown is `null`, never 0. Sign-out and a change of npub clear it. Without
React, `loadBalance`, `currentBalance` and `onBalanceChange` are the same
store. Redeeming a coupon records a discount and does not change the balance.

```tsx
import { useBalance } from "@tollbooth-dpyc/web/react";

function BalanceChip() {
  const { sats } = useBalance();
  return <span>{sats === null ? "—" : `${sats.toLocaleString()} sats`}</span>;
}
```

### Time zone

The patron picks a display zone once — "auto" (the browser's) or an IANA name,
never a fixed offset — and every clock follows. It is kept under
`<prefix>:timezone`; `useTimezone()` re-renders on any change, from this page
or another tab. Storage stays UTC; convert at the edges:

```tsx
import { datetimeLocalValueToIso, formatDateTime, isoToDatetimeLocalValue, localDateFilterBounds } from "@tollbooth-dpyc/web";
import { TimezonePicker, useTimezone } from "@tollbooth-dpyc/web/react";

const [, zone] = useTimezone();
formatDateTime(post.sent_at, zone);                       // render
isoToDatetimeLocalValue(post.publish_at, zone);           // → <input type="datetime-local">
datetimeLocalValueToIso(value, zone);                     // ← back to UTC ISO
localDateFilterBounds("2026-03-08", "2026-03-08", zone);  // the patron's midnights, as instants

<TimezonePicker label="Display time zone" classNames={{ select: "field" }} />
```

Around a DST change a missing wall time (02:30 on a spring-forward morning)
moves an hour on and a doubled one (01:30 on a fall-back night) is the
earlier; day bounds give the 23- and 25-hour days their true length.
`displayTimeZone()` is the zone for code outside React.

### Usage, funding, build

```tsx
import { BuildInfoPanel, OperatorFundingStatus, PatronFundingStatus, UsageSummary } from "@tollbooth-dpyc/web/react";

<UsageSummary days={30} figures={["balance", "deposited", "consumed"]} classNames={{ root: "card p-5", figures: "grid grid-cols-3" }} />

<PatronFundingStatus thresholds={{ low: 100 }} siteRows={xConnectionRows} classNames={{ root: "card p-5", ok: "text-green-600" }} />
<OperatorFundingStatus authorityThresholds={{ low: 500 }} />

<BuildInfoPanel
  status={status}
  frontend={{ version: __APP_VERSION__, commit: __BUILD_COMMIT__, builtAt: __BUILD_TIME__, source: "https://github.com/you/site" }}
  intro={<p>…the site's own words…</p>}
/>
```

- `UsageSummary` reads `account_statement`: balance and lifetime totals, the
  period's spend, calls and top-ups (from its daily log), and its top tools.
  `figures` picks the numbers, `renderRow` draws a tool row.
- `PatronFundingStatus`: sign-in proof and credit balance, with tranche expiry;
  `OperatorFundingStatus`: credentials still to deliver, the Authority balance,
  the database and background jobs. Every row is read fresh and stamped with
  when, in the patron's zone. **The operator panel renders nothing — and calls
  nothing operator-only — unless the signed-in npub equals the `operator_npub`
  that `session_status` reports.** That is display only; the server enforces
  its own ACL. `siteRows` adds a site's own checks.
- `BuildInfoPanel`: the front end's version (yours, passed in), the MCP
  server's version, wheel and commit linked to its repository (from
  `service_status`; only https links), the Tollbooth-DPYC™ links, the licence
  and the patent notice. `children` adds rows after the MCP server section.

### Patron credentials

For an operator whose patrons bring their own vendor keys. `PatronCredentialsPanel`
checks what is on file, sends the Secure Courier DM and collects the reply. The
key never touches the browser. The site supplies the words:

```tsx
<PatronCredentialsPanel
  npub={session.npub}
  heading="Your vendor account"
  connectedText="This site reads your own vendor account."
  inviteText="Connect your vendor account: you reply to a Nostr message with your keys."
  keySource={{ href: "https://vendor.example/developers", label: "Get a key" }}
  classNames={{ root: "card p-4", primary: "chip-accent", chip: "chip" }}
/>
```

### App shell, site nav, account page, refresh

The frame a site used to write for itself. `AppShell` holds the session, the
sign-in gate, `service_status`, the theme and the debug log (mounted last);
it owns no routes. `useAppShell()` gives any component inside the same npub,
`signOut` and status, so the site keeps no session context of its own.

```tsx
import { AccountPage, AppShell, RefreshButton, SiteNav, matchesPath, useAppShell } from "@tollbooth-dpyc/web/react";

<AppShell
  signedOut={({ gate }) => <><TopBar /><Hero />{gate}</>}
  footer={({ status }) => <Footer status={status} />}
  debug={{ children: <SchedulerLogSection /> }}
  fit="page"                                     // "viewport" for a bottom rail
>
  {() => <BrowserRouter><Nav /><Routes>…</Routes></BrowserRouter>}
</AppShell>

function Nav() {
  const { session } = useAppShell();
  const { pathname } = useLocation();
  return (
    <SiteNav
      brand={<Link to="/">eXcalibur</Link>}
      items={[{ href: "/", label: "Posts", end: true }, { href: "/wallet", label: "Wallet", icon: <Wallet /> }]}
      isActive={(href, item) => matchesPath(pathname, href, item.end)}
      renderLink={({ href, ...p }) => <Link to={href} {...p} />}
      trailing={<BalanceChip />}
      account={{ npub: session.npub, links: [{ href: "/profile", label: "Profile & theme" }], onSignOut: session.signOut }}
      classNames={{ root: "flex items-center gap-1.5", list: "flex gap-1", item: "chip", active: "chip-on", end: "ml-auto flex gap-3" }}
    />
  );
}

<AccountPage
  npub={session.npub}
  panels={{ site: <XConnectPanel />, money: <Wallet /> }}
  timezone={{ note: (pref, zone) => (pref === "auto" ? `Currently ${zone}.` : `Using ${zone}.`) }}
  build={{ status, frontend: { version: __APP_VERSION__, source: "https://github.com/you/site" } }}
  onSignOut={session.signOut}
  classNames={{ root: "space-y-5", group: "grid gap-3", groupSummary: "text-lg font-semibold", section: "card p-5", signOut: "chip" }}
/>

<RefreshButton onRefresh={load} label="Refresh posts" classNames={{ root: "h-12 w-12 rounded-lg" }} />
```

- `AppShell`: signed in → `children(shell)`; signed out → `signedOut(shell)`,
  placing `shell.gate` (the `NpubGate`, wired to the operator fingerprint and
  the lapsed-sign-in note), or the gate alone. The frame is a column: "page"
  grows with the content; "viewport" pins it to the screen and lets the
  content shrink, so the debug log's spacer never pushes a bottom rail off.
  `shell.statusState` is `"connecting"`, `"ready"` or `"failed"`;
  `shell.statusError` is the failure as one short, scrubbed line; and
  `shell.retryStatus()` runs the check again — so a banner can say
  "connection failed" rather than "Connecting…" through an outage.
- `SiteNav`: brand, pages (icon, label, badge), `trailing`, and an account
  menu (avatar → identity, links, Log out). Below `collapse` (default
  `(max-width: 639px)`; `false` never) the pages fold into a menu button.
  Both popovers set `aria-expanded`, focus their first item, close on Escape
  (focus back to the button), on a press or focus outside, and move with the
  arrows, Home and End; tap targets are at least 40 px. Router-agnostic:
  `isActive` and `renderLink` (plain `<a>` and `location.pathname` by
  default); `matchesPath(pathname, href, end)` is segment-bounded.
- `AccountPage`: one grouping for every site, each group a `<details>` that
  folds: **You** (Nostr profile, appearance, time zone, session key, sessions
  and grants, then Log out), **Money** (usage, peers), **This site**,
  **Operator** (operator properties; drawn for the operator alone), **About**
  (build). Sessions and grants lists holder sessions and peer grants, with
  multi-select revoke; an operator that does not yet list those tools hides
  the panel. Each built-in
  section is `false` or its own props; `panels.you|money|site|operator` hold
  the site's own panels, after that group's sections. A group's body packs
  its cards into the shortest column (`classNames.groupBody` styles that
  pack), so a short card does not leave a blank the height of a tall
  neighbour. One column on a phone stays in normal flow. Never CSS columns,
  which split cards. Log out sits under the You pack, full width. A tour
  step pointing inside a folded group opens it first.
- `RefreshButton`: spins (`motion-safe:animate-spin`, or
  `classNames.spinning`), is disabled and `aria-busy` while `onRefresh`'s
  promise runs or `busy` is set; `label` is the tooltip and accessible name.

### Sign-in gate

`NpubGate` (or `AppShell`'s `gateOptions`) takes `welcome` — the site's own
words about what this place is for, above the card. Under the card it shows
`SignInSteps`, the nine-step sequence (you enter your npub; this page asks the
operator for a proof; a message reaches your Nostr client; you approve it for
a time you choose; your signed reply travels back; you tap Verify; the
operator checks the signature and hands the page a proof; the page unlocks)
with the step under way lit from the gate's real stage, and `SignInLinks` —
0xchat and Pricing Studio on the App Store, with the trademark credit
(`linksCredit={false}` where the page's footer already carries it). Both are
headless and exported on their own; `classNames.steps` / `classNames.links`
restyle them inside the gate. `steps={false}` / `links={false}` remove them.

The first step is widgets too: one field (its label is for a screen reader;
the placeholder shows what goes in), the typed npub's profile chip, a
"💬 Send message" (or, for an nsec, "🔑 Sign in") button, a small chip naming
the way in — "🔒 Secure · proof by message" for an npub or NIP-05 address,
"🔑 Convenient · stays in this browser" for an nsec — and a small "Generate a
new key" control. The 0xchat and Pricing Studio cards sit in one row, their
one-line descriptions shown from a tablet up.

Once the message is out, the card is widgets, not paragraphs: the
confirmation code in a large chip under "Match this code", the operator's
fingerprint as a small 🔒 chip, Verify, and Resend and "Use a different npub"
as small controls in one row. The site's `welcome` and the register line step
aside until the gate is back at the start, and the step strip is one row of
glyphs (the steps under way name themselves from a tablet up).

When `request_npub_proof` returns a `courier_url`, the awaiting panel also
offers a primary "🔐 Use Browser" button (`signin.courier.open`; Verify reads
"Done. Verify"; `classNames.courierLink` restyles it): a new tab (`rel="noopener noreferrer"`)
on the Courier page, so a patron can answer without a Nostr client. Only an
https URL on `https://courier.tollbooth-dpyc.com`, or a `courierOrigin` passed
to `configureTollbooth`, is rendered, and only when its fragment is a v1
courier link (`safeCourierPageUrl`). Without one the button is not drawn and
Verify is the primary. The Nostr-client path stays.

`operatorClient().proveStart` still returns the nonce string.
`proveStartWithLink` returns `{ nonce, courier_url? }` when a page will
offer the Courier page; `proveStart` delegates to it.

### Reading an npub

Two readers, for two jobs. `npubFromInput` is forgiving and is for a field
where a person types or pastes: it trims, and it takes a `nostr:` link, a hex
key, an nprofile or a NIP-05 address, and refuses an nsec.

`npubToHex` is strict and is for an npub that arrives as data. It returns the
64-hex key only for an exact `npub1…` with a valid checksum and a 32-byte key.
It does not trim and does not read any other form. An all-uppercase npub is
accepted, because bech32 allows it and the front ends always have; mixed case
is not. Text that is not bech32 throws nostr-tools' own error, which says what
is wrong. Bech32 of another kind (an nsec, a note, an nprofile) or another
length throws `NotAnNpubError`, so a site can word that case in its own
language. `isNpub` is true exactly where `npubToHex` would read the text.

```ts
import { isNpub, NotAnNpubError, npubToHex } from "@tollbooth-dpyc/web";

isNpub(text);           // boolean
const hex = npubToHex(npub); // throws on anything but an exact npub
```


### Signers

A `Signer` is whatever holds the patron's key: it signs, and encrypts and
decrypts NIP-44 (NIP-04 decrypt where it can, for legacy kind-4 DMs). One
interface, several holders:

- `sessionKeySigner()`: the browser-held session nsec, read on each call so
  sign-out stops it at once
- `nip07Signer()`: a browser extension at `window.nostr`; `null` when it cannot
  encrypt NIP-44
- `nip46Signer(bunker)` / `connectBunker("bunker://…", clientKey)`: a remote
  bunker such as Amber, Clave or Pricing Studio; the key stays there
- `secretKeySigner(bytes)`: a key held in memory, for tests and one-shot tools

`defaultSigner()` is the session key, else a NIP-44 extension, else `null`.
`sendDm` takes an optional `signer`; without one it uses `defaultSigner()`, as
before. It also takes `relays` (publish only there, no inbox lookup), `tags`
(private rumor tags) and `copyToSelf`. `wrapDm` builds the two NIP-17 wraps
without publishing.


### PasskeySigner: a device key behind a passkey

`PasskeySigner` keeps a Nostr key on this device, wrapped under a WebAuthn PRF
passkey, for patrons with no Nostr client. It is the default signer of the
Secure Courier page (courier.tollbooth-dpyc.com).

- Enrol: `PasskeySigner.enroll({ channel })` generates a key and returns its
  nsec once for the page to show, or `enroll({ channel, nsec })` imports one.
  It creates a discoverable passkey for rpId `tollbooth-dpyc.com` with user
  verification required and user.id = the pubkey. Create does not set
  `authenticatorAttachment` or `hints`, so the OS can offer every passkey
  provider on the device. When create omits PRF results (or reports
  `prf.enabled === false`), enrolment always tries `credentials.get()` for
  the new credential and only then throws `PrfUnsupportedError`.
- Wrap: the passkey's PRF output, through HKDF-SHA256 (salt
  `tollbooth-courier/kek/v1`), is a non-extractable AES-GCM-256 key. The nsec
  is wrapped with a fresh IV and the pubkey bound in as AAD, and stored in
  IndexedDB. Never published to a relay, never exported: losing the device or
  the passkey loses this copy.
- Unlock: `PasskeySigner.unlock({ channel })` asks for the stored passkey
  (`allowCredentials` is the wrap's credential id, so a leftover passkey
  for this rpId cannot be chosen in its place). Create and get still set
  no `authenticatorAttachment` or `hints`, so any provider that holds that
  credential (Apple Passwords, 1Password, and others) may be offered. The
  key is decrypted only in the key-holder Worker, held for a short window
  (2 minutes by default, 15 at most), then zero-filled; the next operation
  asks again.
- Threat model: the Worker keeps the decrypted key out of the page's memory,
  not out of reach of a script injected into the page. The PRF output passes
  through the page on each unlock, and while unlocked any page script can ask
  the Worker to sign or decrypt. A page that holds a PasskeySigner needs a
  strict CSP (scripts from its own origin only, no inline script) and no
  third-party scripts. Every subdomain of `tollbooth-dpyc.com` can ask the
  same passkey for the same PRF output, so each is inside the trust boundary.

```ts
import { PasskeySigner, workerChannel } from "@tollbooth-dpyc/web";

const worker = new Worker(new URL("@tollbooth-dpyc/web/passkey-worker", import.meta.url), { type: "module" });
const signer = await PasskeySigner.unlock({ channel: workerChannel(worker) });
```

`npm run test:e2e` runs it in Chromium with a virtual authenticator that has
PRF (`npx playwright install chromium` first).


### Secure Courier in the browser

An operator's `open_channel` sends a Secure Courier request as a NIP-17 DM
(and a NIP-04 twin), and may return a `courier_url` whose fragment holds hints
only: `v`, `relay`, `nonce`, `op`, `to`, `svc`, `exp`. These read and answer
that request with any `Signer`:

- `parseCourierLink(url)`: the hints, checked for shape; nothing in them is
  trusted
- `findCourierRequest({ link, signer })`: DMs to the signer on the link's
  relay, opened (`openDm`: gift wrap → seal → rumor, or kind 4), until one
  carries the link's nonce
- `readCourierRequest(dm, patronNpub, operatorNpub)`: the `form` rumor tag
  (`parseCourierForm`, JSON Schema 2020-12, credentials or approval) and the
  `attestation` tag (`verifyProvenanceAttestation`, the same checks as
  tollbooth-dpyc's `verify_provenance_attestation`; `fromLinkedOperator` says
  the link's operator signed it). The nonce is not secret, so anyone can send
  a DM carrying it: `findCourierRequest` prefers the request the link's
  operator attested, and skips events past their NIP-40 `expiration`
- `sendCourierReply({ request, values, signer })`: `buildCourierReply`'s JSON
  object (what tollbooth-dpyc's `_parse_reply` reads), NIP-17 wrapped to the
  request's sender, on the rendezvous relay only, quoting the request in an
  `e` tag. It refuses a request that is not `fromLinkedOperator` with
  `CourierUnverifiedError` unless the page passes `allowUnverified: true`
  after showing the patron why
- Relays are `wss://` only (`isRelayUrl`), in the link and in the form. The
  link's `op` is a hint too: whether that npub is a DPYC operator, and which
  one, is the page's question to the registry

All of it is optional for the patron: a full Nostr client (Pricing Studio,
Amber, Clave) answers the same DM unchanged. `fixtures/courier/` holds the
contract fixtures from tollbooth-dpyc and says how to refresh them.

`CourierForm` (`@tollbooth-dpyc/web/react`) draws a parsed form. An approval
hides raw confirm-style fields, shows choice fields (examples and `enum`) as
chips with the default selected, fills empty non-choice fields with
"approved", and offers one Confirm & reply button (`approvalValues`). A
credentials form is a normal field list, with secrets as password inputs.
Headless via `classNames`.

### Guided tour

A page can walk itself through: small popovers in turn, each pointing at a
control and saying what it is for. The package carries the mechanics — the
popover (driver.js), the preference, who sees it, the offer, the copy lint
and the two tours every site shares (the sign-in gate and the account page's
panels). A site supplies its `data-tour` names and its own words.

```tsx
import { signInTour, accountTour, type Tour } from "@tollbooth-dpyc/web";
import { TourProvider, useTour, useTourSwitch, useTourReplay, tourTarget } from "@tollbooth-dpyc/web/react";

const TOURS: Record<string, Tour> = {
  signin: signInTour(),
  account: accountTour("account", [{ target: "account.sound", title: "Sound", says: "The hive hums. Switch it off here." }]),
  play: { page: "play", steps: [
    { target: "play.practice", title: "Practice", says: "A round against the house, free. Tap it to learn the moves." },
  ]},
};

<TourProvider tours={TOURS}>…</TourProvider>          // once, around the app
useTour("play", { actions: { "open-lobby": () => setMode("live") } });  // once per page
<button {...tourTarget("play.practice")}>Practice</button>
```

Who sees it: a new device starts with the live tutorial on; a device that
already holds a patron npub starts with it off. On a page that is due, after
ten seconds untouched (`configureTollbooth({ tourIdleMs })`, or
`TourProvider idleMs`), a centred popover asks whether they would like a tour;
Yes starts it, No marks the page and always shows an `Esc` key cap; Esc, the ✕ and a tap outside all answer No,
and while the question is open the rest of the page is `inert`, so nothing
behind it takes a tap or a key. A page in the middle of something the offer
would interrupt, such as a round of a game, passes `useTour(page, { busy })`:
the offer waits, and a tour asked for from a guide still starts. A step whose control is absent is skipped;
a step with `before` has the page open something first, by the name the page
registered in `actions`. "Stop the tutorial" sits in every popover. The site's
own switch and replay button take their mechanics from `useTourSwitch()` and
`useTourReplay()`.

Import `@tollbooth-dpyc/web/tour.css` beside `theme.css`; the popover takes the
site's `--tb-*` tokens, and `.tb-tour` can be restyled further. The package's
markup carries `tb.gate.*` and `tb.account.*` names (`TB_TARGETS`); the two
shared tours point at them. `lintTours(TOURS)` in a site's test holds the copy
to the voice: one or two short sentences saying what a thing is. A sentence
carrying "not", "no", "never", "instead of" or "rather than" fails it.

### Debug panel

`callTool` logs to a shared, scrubbed ring buffer; `DebugPanel` shows it as a
bar along the bottom of the page with Copy and Clear. Put it once, **last** in
the app shell. The bar is fixed to the viewport, but it also keeps its own
room in the page: an in-flow spacer as tall as the bar is right now (collapsed
or open) plus the iOS safe-area inset, so the page's last line always scrolls
clear of it. Mounted last, that spacer is the page's last thing; mounted
earlier, the room opens up there instead. Anything the site alone needs goes
in as children, drawn above the log:

```tsx
import { configureDebugLog, debugPush } from "@tollbooth-dpyc/web";
import { DebugPanel } from "@tollbooth-dpyc/web/react";

configureDebugLog({ persist: true });   // optional: outlive a reload; max defaults to 200

<DebugPanel>
  <button onClick={loadSchedulerRuns}>Scheduler ↻</button>
</DebugPanel>
```

A site's own `debugPush` lines are scrubbed the same way. Stamps follow the
patron's display time zone (see Time zone).

### Quote scroller

Something to read while a page loads. The quotes are the site's own; the
package only scrolls them. Name a remote corpus to edit the set without a
redeploy — it is fetched once per page and replaces the inline set when it
arrives, or never, if it cannot be had.

The package owns the mechanics (timing, cross-fade, reduced motion, pausing
while the tab is hidden, `aria-live`, and a reserved height taken from the
tallest quote as *your* styles lay it out). How the quotes look is yours:
without `classNames` they are plain text inheriting from the page.

```tsx
import { QuoteScroller } from "@tollbooth-dpyc/web/react";
import type { Quote } from "@tollbooth-dpyc/web";

const QUOTES: Quote[] = [{ text: "Observe the seasons.", author: "Hesiod" }];

<QuoteScroller
  quotes={QUOTES}
  source="https://raw.githubusercontent.com/lonniev/dpyc-community/main/quotes-agrarian.json"
  heading="Reading the ledger…"
  spinner
  classNames={{
    root: "px-4 py-6 text-center",
    heading: "mb-5 font-mono text-[11px] uppercase tracking-[0.3em] text-[var(--tb-accent)]",
    figure: "mx-auto flex max-w-xl flex-col gap-3",
    text: "font-serif text-[17px] italic leading-relaxed",
    mark: "not-italic text-[var(--tb-accent)]",
    author: "font-mono text-[10.5px] uppercase tracking-[0.22em] text-[var(--tb-muted)]",
  }}
/>
```

Props: `quotes`, `source`, `heading`, `spinner`, `intervalMs` (default 3500),
`classNames` (`root`, `heading`, `spinner`, `figure`, `text`, `mark`,
`author`), `marks` (curly quotes by default; `false` for none, or
`[open, close]`), and `renderQuote(quote)` to draw a quote's markup yourself
(then `text`, `mark` and `author` are unused).

### A word and what it means

`<Term>` is a tap-to-define disclosure for a site's vocabulary. Tap the word and
its sentence opens under it. It closes on a press elsewhere, on Escape, or by
itself once there has been time to read it (`dwellMs`). It toggles when the
finger lifts, because the iPad can drop the click. With no `label` it is a bare
ⓘ beside a field label or a column header.

The words are the site's own: keep a glossary in the reader's language and pass
its sentence as `said`. How it looks is yours, through `classNames`.

```tsx
import { Term } from "@tollbooth-dpyc/web/react";

<Term label="deemed acceptance" said={glossary.deemed} classNames={{ word: "term", panel: "term-panel" }} />
<label>Deposit <Term said={glossary.deposit} badgeLabel={t("whatThisMeans")} classNames={{ badge: "term-badge", panel: "term-panel" }} /></label>
```

Props: `label`, `said`, `children` (what this page adds under the shared
meaning), `align` (`"right"` by default), `badgeLabel`, and `classNames`
(`root`, `word`, `badge`, `panel`, `extra`).

### A helper sentence beside a field label

`<InfoTip>` is the small `(i)` that sits inline beside a form field's label
and holds the helper sentence that used to stack under the form. Hover,
keyboard focus, or a tap opens it. A second tap, Escape, a press elsewhere,
or leaving the `(i)` puts it away. A tap pins it open so a tablet can read
it. The control is `type="button"`, so it never submits the form, and a tap
inside a `<label>` leaves the field unfocused. The panel keeps a readable
width and stays on screen on a narrow display.

The sentence is the site's own. A default look uses the `--tb-*` tokens;
`classNames`, `className` and `style` restyle it.

```tsx
import { InfoTip } from "@tollbooth-dpyc/web/react";

<label>
  Wait (s)
  <InfoTip
    text="Time in seconds to allow you to notice and respond. This is not the invoice expiration duration."
    label="More info about Wait (s)"
  />
</label>
```

Props: `text` (or `tip`, or `children`), `label` (the `(i)` button's
accessible name; default "More info"), `className`, `style`, and
`classNames` (`root`, `button`, `panel`).

### The Good Brew shelf

A site that shows what the Good Brew café sells reads its public catalog
through its own Pages Function, because the store sends no CORS headers. Only
the two catalog reads pass, and orders are placed at the café.

```js
// functions/cafe/[[path]].js
import { makeCafeProxy } from "@tollbooth-dpyc/web/pages-proxy";
export const onRequestGet = makeCafeProxy("MySite-Catalog/1.0 (+https://mysite.tollbooth-dpyc.com)");
```

```ts
import { cafeCollections, cafeProducts } from "@tollbooth-dpyc/web";
const shelf = await cafeCollections(["books", "mcps"]);   // the site's collections, in its order
const page = await cafeProducts("books", 0);              // zero-based, like PageControls
```

Descriptions arrive as plain words, handles are checked, and only the store's
own images (`cdn.shopify.com`) are kept.

### Languages

Every screen the package draws reads in English, French, Spanish, Japanese, Chinese or Hindi, through i18next. English is bundled; a language's file is fetched only when chosen.

**Which language first.** The reader's stored choice (`tollbooth:language`, the same on every site). With none, the guest's country, read from the site's own Cloudflare edge (`/cdn-cgi/trace`): a country that speaks one of the six is shown in it; one that speaks several (India, Canada, the US, Singapore…) lets the browser's language choose among them; anywhere else is English. `AppShell` does this once. Nothing is stored until the reader chooses.

**The chooser.** `<LanguageChooser />` from `/react`, styled by `theme.css` or `classNames={{ root, chip, active }}`.

**A site's own words.** A site adds words only; it brings no i18n code of its own.

```ts
// main.tsx, before render
registerNamespace("mysite", en, { fr: () => import("./i18n/fr.ts"), es: () => import("./i18n/es.ts") });
registerNamespace("mysite-content", { lessons, quotes }, { fr: () => import("./content/fr.ts") });
```

- Words: `const t = useT("mysite")`, then `t("home.greeting", { name })`. Plurals are `_one` / `_other` keys read with `{ count }`. Outside React, `translate(key, vars, "mysite")`.
- A sentence with a link inside it: `"home.more": "Read <guide>the guide</guide> first."`, drawn by `<Tx ns="mysite" k="home.more" components={{ guide: <a href="/guide" /> }} />`. A self-closing `<sats/>` draws the element with its own children, for a styled number or a link whose words come from elsewhere. Never name a tag after an empty HTML element (`link`, `img`, `br`, `input`, `meta`…): the words fall outside it.
- Structured content (lists of lessons, quotes): `useContent<Lesson[]>("mysite-content", "lessons")`, English for any piece a language lacks.
- Dates and numbers: `const locale = useLanguageLocale()` (outside React, `languageLocale()`).
- A test that holds each translation to English: `assert.deepEqual(localeProblems(en, fr), [])` (same keys, `{{placeholders}}` and `<tags>`).

### Styling

Components use Tailwind classes coloured only through CSS variables. Tell
Tailwind to scan the package, import the default tokens, and override any of
them after:

```css
@import "tailwindcss";
@import "@tollbooth-dpyc/web/theme.css";
@source "../node_modules/@tollbooth-dpyc/web/dist";

:root { --tb-accent: #4cc38a; }
```

## Terms of use: the shared sections, and the page

A site's terms of use are between each person and its operator. Every site says the same about keys, fees, the Good Brew café and the DPYC™ marks, so `termsOfUse` writes those sections once. A site brings only its own sections:

```ts
import { termsOfUse } from "@tollbooth-dpyc/web";
import { TermsOfUse } from "@tollbooth-dpyc/web/react";

const SECTIONS = termsOfUse({
  name: "FieldData",
  own: [{ title: "The service", says: ["FieldData returns readings…", "It is provided as is…"] }],
  cafe: true,                                   // adds "The Catalog"
  marks: ["Ecowitt is a trademark of its owner, and no affiliation is implied."],
});

<TermsOfUse heading={t("termsOfUse.title")} sections={SECTIONS} classNames={{ section: "card p-5", title: "text-lg" }} />
```

The page comes back in this order: the site's sections, then "Your key to the account", "Fees", "The Catalog" (when `cafe` is set), and "Marks". The terms stay in English; only the heading is translated. `NpubGate` takes `termsHref="/terms-of-use"` (through `AppShell`'s `gateOptions`) and then says, in the reader's language, that signing in accepts them.

## Markdown: show it, and a big editor to write it

`@tollbooth-dpyc/web/markdown` is its own entry point, so a site that shows no
Markdown never loads the parser.

- `MarkdownText` draws what a person wrote. Nothing in it can run: raw HTML is
  skipped, links go only to http(s) or mailto and open in a new tab, and a
  picture shows only from an https address.
- `MarkdownEditor` is a sheet over the page (the whole screen on a phone) with a
  toolbar (bold, italic, heading, lists, checklist, quote, link, code), a
  preview, and the characters left. The site names what is being written.

```css
@import "@tollbooth-dpyc/web/markdown.css";
```

```tsx
import { MarkdownEditor, MarkdownText } from "@tollbooth-dpyc/web/markdown";

{editing && <MarkdownEditor value={brief} maxLength={4000} title="The brief"
  placeholder="What, by when, and what done looks like" onDone={(text) => { setBrief(text); setEditing(false); }} />}
<MarkdownText text={brief} />
```

## Stability

From 1.0.0 the public API — everything exported from `@tollbooth-dpyc/web`,
`/react`, `/pages-proxy`, `/agent-guide`, `/markdown` and the `theme.css` tokens — follows semver. Patch and
minor releases are safe to take unattended (the fleet's Renovate preset
auto-merges them); a breaking change ships only as a new major, which Renovate
holds for review.

## Develop

```sh
npm install
npm test       # node --test, no browser needed
npm run build  # tsc → dist/
```

Releases publish from a `v*` tag through npm trusted publishing; see
`.github/workflows/release.yml`.

## Licence

Apache-2.0
