# Changelog

Changes not yet released live in `changelog.d/`, one file per change — see the README there for why, and `scripts/changelog.py` for what folds them in at release time.

## [4.21.0] — 2026-12-31

### Added

- Profile settings now include an Imperial / Metric units pick, stored locally, with formatters for temperature, wind, pressure, distance, and area.

## [4.20.0] — 2026-12-31

### Removed

- The shared MCP query cache is gone. Front ends keep loaded answers in their own state, and `mayAutoCallTool` reads the published price list so only free or 1-sat tools run on load.

## [4.19.0] — 2026-12-31

### Added

- Operator front ends can share one MCP answer across callers. `cachedQuery` keys a tool plus its arguments, joins in-flight loads, keeps weather and HomeData fresh for a few minutes and parcel or site data longer, and `invalidateTool` drops every page of a list after a save or delete.

## [4.18.0] — 2026-12-31

### Added

- Shared front ends get a card gallery (grid or snap carousel), a ghosted
  out-of-credits preview, and optional date presets, extra search boxes and a
  trailing Clear on `TableFilter`. Existing table paging and the original
  search + From/To bar stay as they were.

## [4.17.0] — 2026-12-29

### Added

- The shared account menu accepts a settings block, so a site can put theme and text size beside Sign out instead of in the bar.
- Profile settings place the existing light/dark theme toggle and text-size control in that menu. The toggle marks the theme the system is showing when the stored pick is still "system".
- A signed-out Profile menu can open without an npub, so theme and text size stay available before sign-in.

## [4.16.2] — 2026-12-29

### Changed

- When a sign-in ends, the gate says why: a grant that ran out (with its
  length and local end time), a reset after an interrupted renewal, site
  data the browser no longer had, or a revoked sign-in. Older servers that
  send no code still show the previous generic line.

## [4.16.1] — 2026-12-25

### Fixed

- Account sections pack their cards into the shortest column, so a short
  card no longer leaves a blank the height of a tall neighbour. Log out
  stays full width under the You cards. Dropdowns inside a card stay
  visible, and an open field keeps its focus when a neighbour grows.

## [4.16.0] — 2026-12-25

### Added

- Account pages now show **Sessions & grants** for a signed-in patron: active
  holder sessions (with a This session badge), peer grants, multi-select
  revoke, and sign-out of this session. Ending another session asks for a
  Secure Courier approval. An operator that does not yet list
  `list_active_grants` hides the panel and leaves the rest of Profile alone.

## [4.15.1] — 2026-12-24

### Fixed

- `InfoTip` keeps its helper sentence in a readable bubble. The panel had
  shrunk to the `(i)` on Safari and iPad, wrapping the sentence into a tall
  strip down the page.

## [4.15.0] — 2026-12-24

### Added

- `InfoTip` draws a small `(i)` beside a form field label and holds the
  helper sentence in a popup. Hover, keyboard focus, or a tap opens it;
  a second tap, Escape, or a press elsewhere puts it away. The control is
  `type="button"`, so it never submits the form it sits in.

### Fixed

- The sign-in gate is wider on a tablet and a desktop (`max-w-2xl`, still
  full width on a phone). The proof step's two actions read "Use Browser"
  and "Done. Verify" in every language, each on one line, centred in matching
  pills with no link underline. The 0xchat and Pricing Studio cards drop the
  list bullets and link underlines a site without Tailwind's reset was
  showing.

## [4.14.1] — 2026-12-19

### Changed

- Deposited and consumed wallet marks are a money bag and money with wings, so the two kinds stay distinct at phone size. Available balance, expired, active tranches, next expiry, an open invoice and a settled top-up keep the marks they had.

## [4.14.0] — 2026-12-19

### Added

- The wallet marks each accounting kind with the same emoji on the Balance card, the Lightning invoice and the Statement: available balance, deposited, consumed, expired, active tranches, next expiry, an open invoice, and a settled top-up. The marks are decorative, so the labels stay as they were.

## [4.13.0] — 2026-12-19

### Added

- A nav chip can stay in step with the wallet. `useBalance`, and without React `loadBalance`, `currentBalance` and `onBalanceChange`, share one reading of the signed-in patron's balance, so a Refresh or a settled top-up on the wallet updates the chip without a route change. Sign-out and a change of npub clear the figure. Redeeming a coupon records a discount and does not change the balance.

### Changed

- The wallet Balance card leads with the amount in tabular figures, puts Refresh in the title row, and shows deposited, consumed, expired and active tranches as a grid that wraps on a narrow card. Next expiry is a date and a time without seconds; the full timestamp, seconds included, is on the time for a hover.
- Those labels no longer carry the number or the timestamp inside the string. `wallet.deposited`, `wallet.consumed`, `wallet.expired` and `wallet.activeTranches` are the words beside the figure, and `wallet.nextExpiry` is the words beside the time. A site that overrode the old sentences should override these labels.

- MCP Registry examples use the `com.tollbooth-dpyc/*` namespace.

## [4.12.2] — 2026-12-08

### Fixed

- `sendDm` (and so every Secure Courier reply from the browser) stamps its gift wrap and seal with the real time instead of blurring them up to two days into the past. nostr-tools' `createWrap` did the blurring, and a relay that drops or never serves an old-looking event, such as memlay behind relay.snort.social (it acknowledged wraps backdated 45 hours or more and never served them), turned a patron's reply into `courier_not_found`. Encryption, the throwaway wrap key and the sealed sender are unchanged. Readers still look three days back, so other clients' blurred wraps are still found.

## [4.12.1] — 2026-12-06

### Changed

- The "A tour?" offer always shows the `Esc` key cap on the No button, on a phone as well as on a mouse or trackpad. The ✕ was already always shown.

## [4.12.0] — 2026-12-06

### Added

- `useTour(page, { busy })`: while `busy` is true the quiet-while offer waits, so a site can keep "A tour?" from interrupting a round in progress. A tour asked for from a guide still starts, and is not stopped when `busy` turns true. `offerDue` takes the same flag as an optional fifth argument.

### Fixed

- The "A tour?" offer shows a ✕, and an `Esc` key cap on the No button where there is a keyboard. Esc, the ✕ and a tap outside all answer No, which marks the page. While the question is open the rest of the page is set `inert`, so a touch, Enter or Space cannot reach a board that is still running behind it.

## [4.11.0] — 2026-12-02

### Added

- The wallet can name and mark each credit tranche the same way it already names amount tiles. Pass `decorateTranche`; with no hook the list is unchanged.

## [4.10.0] — 2026-12-01

### Added

- Sponsorship's "Ask by npub or NIP-05" box now takes a NIP-05 address
  (`name@domain`, `_@domain`) as well as an npub. `PeersPanel` uses the shared
  `NpubField`, so the address is looked up at the domain's
  `/.well-known/nostr.json` and shown as the person's chip (name, short npub,
  ✓ NIP-05) before either ask is sent. The operator still gets the npub.
- `lookupNip05(address)` returns the hex key or the reason there is none:
  `unknown` (the domain names no such person), `unreachable` (offline or no such
  host), `blocked` (the host is up but CORS keeps browsers from reading its
  nostr.json) or `garbled` (no usable nostr.json). `NpubField` words each one
  instead of "names no npub" for all four. `resolveNip05` keeps its signature.

## [4.9.0] — 2026-11-29

### Changed

- The sign-in gate's first step matches the compact awaiting step. The long
  uppercase field label is now a screen-reader label ("npub, NIP-05 address
  or nsec"; the placeholder shows what goes in); the main button carries an
  icon ("💬 Send message", or "🔑 Sign in" for an nsec); a small chip names
  the way in ("🔒 Secure · proof by message" for an npub or address,
  "🔑 Convenient · stays in this browser" for an nsec); and "Generate a new
  key" is a small control beside it instead of a full-width button under a
  "Need a new identity?" heading. The "We send a message to your npub…"
  sentence is gone, with `signin.npubExplain` and `signin.needIdentity` in
  every language. The register line is smaller, the 0xchat and Pricing Studio
  cards sit in one row with smaller marks (their descriptions from a tablet
  up), and the lead above them is "New to Nostr?". No change to how a typed
  npub, address or nsec is read, or to signing in or making a key.

## [4.8.0] — 2026-11-29

### Changed

- The sign-in gate's awaiting step is widgets, not paragraphs. The courier_url
  link is now a primary "🔐 Answer in browser" button (hidden when no safe
  courier_url arrived, and Verify is then the primary); the confirmation code
  is a large chip under "Match this code"; the sender fingerprint is a small
  🔒 chip; Resend and "Use a different npub" share one small row. The "You can
  also answer in your browser" line, the "Approve it only if the codes match"
  paragraph and the "Reply with any text" line are gone, with their words in
  every language (`signin.sent.reply`, `signin.code.explain`,
  `signin.courier.explain`). Margins and padding are tighter, the welcome and
  register lines step aside once the message is out, and the step strip is one
  row of glyphs, so the whole step fits an iPad in landscape and a phone
  without scrolling. No change to the sign-in calls or their order.

## [4.7.0] — 2026-11-29

### Added

- `CourierForm` (`@tollbooth-dpyc/web/react`) draws a parsed Secure Courier
  form. An approval hides raw confirm-style fields, shows choice fields
  (examples and `enum`) as chips with the default selected, fills empty
  non-choice fields with "approved", and offers one Confirm & reply
  button. A credentials form stays a normal field list. `approvalValues`,
  `fieldChoices` and `isChoiceField` are the shared helpers.

### Fixed

- Passkey enrolment no longer treats `prf.enabled === false` at
  `credentials.create()` as a final failure. Some providers, including on
  current Safari, omit or deny PRF at create and still return it from
  `credentials.get()`. Enrolment always tries `evaluatePrf` for the new
  credential when create yields no `results.first`, and throws
  `PrfUnsupportedError` only when get also has no PRF. Create and get do
  not set `authenticatorAttachment` or `hints`, so the OS can offer every
  passkey provider on the device. Unlock names the stored credential ids,
  so a leftover passkey for this rpId cannot be chosen in their place.

## [4.6.0] — 2026-11-29

### Changed

- The shared sign-in gate (`NpubGate`) shows an "Open in browser" link next
  to the session phrase when `request_npub_proof` returns a `courier_url`.
  The link opens in a new tab. Only an https URL on
  `https://courier.tollbooth-dpyc.com`, or a `courierOrigin` set in
  `configureTollbooth`, is rendered, and only when its fragment is a v1
  courier link (`safeCourierPageUrl`). The Nostr-client path is unchanged.
  `NpubProofResult` includes `courier_url`. `proveStart` still returns the
  nonce string. `proveStartWithLink` returns `{ nonce, courier_url? }` and
  is what a page uses when it will offer the Courier link; `proveStart`
  delegates to it.

## [4.5.0] — 2026-11-29

### Added

- Secure Courier in the browser: `parseCourierLink` reads a `courier_url`'s hints; `findCourierRequest` and `openDm` find and open the request on its relay (NIP-17 gift wrap or NIP-04) with any `Signer`; `parseCourierForm` reads its JSON Schema form; `verifyProvenanceAttestation` checks the operator's attestation as tollbooth-dpyc does; `buildCourierReply` and `sendCourierReply` answer it with the JSON object tollbooth-dpyc's `_parse_reply` reads, on the rendezvous relay only. Contract tests run against tollbooth-dpyc's golden forms and a real request and replies it generated (`fixtures/courier/`). Full Nostr clients answer the same request as before.

- `Signer`: one interface for whatever holds the patron's key, with `sessionKeySigner`, `nip07Signer`, `nip46Signer` / `connectBunker` (a NIP-46 bunker through nostr-tools' `BunkerSigner`) and `secretKeySigner`; `defaultSigner()` picks the session key, else a NIP-44 extension. `sendDm` takes an optional `signer`, plus `relays`, `tags` and `copyToSelf`; `wrapDm` builds the NIP-17 wraps without publishing. With no new options, `sendDm` sends as before. The groundwork for Secure Courier in the browser.

- `PasskeySigner`: a Nostr key kept on this device behind a WebAuthn PRF passkey (rpId `tollbooth-dpyc.com`, discoverable, user verification required, user.id = the pubkey). The PRF output derives an AES-GCM key through HKDF-SHA256 (salt `tollbooth-courier/kek/v1`); the wrapped nsec is stored in IndexedDB only, never published or exported. Enrol by importing an nsec, or by generating one that is shown once. The key is decrypted only in the key-holder Worker (`@tollbooth-dpyc/web/passkey-worker`), held for a short window and then wiped. An end-to-end test runs it in Chromium with a PRF virtual authenticator (`npm run test:e2e`).

### Security

- Secure Courier, from the P1.5 security review (`SECURITY-REVIEW.md`): `findCourierRequest` prefers the request the link's operator attested over a newer one carrying the same (shareable) nonce, and skips events past their NIP-40 `expiration`. `sendCourierReply` refuses a request that is not `fromLinkedOperator` with the new `CourierUnverifiedError` unless the page passes `allowUnverified: true`. Courier links and forms take `wss://` relays only (`isRelayUrl`). The key holder's docs and the README no longer claim the Worker protects the key from a script injected into the page; they say what does (the page's CSP).

## [4.4.0] — 2026-11-29

### Added

- `npubToHex` and `isNpub`: the strict reader for an npub that arrives as data. It takes an exact `npub1…` with a valid checksum and a 32-byte key, lowercase or all-uppercase. Text that is not bech32 throws nostr-tools' own error; an nsec, note, nprofile or wrong-length npub throws `NotAnNpubError`. `npubFromInput` stays the forgiving reader for what people type. The SDK's own DM recipient check and NIP-05 match now use it, with no change in what they accept or say.

## [4.3.1] — 2026-11-28

### Fixed

- `makeNotFound()` now serves a real file under a probed path, such as `/.well-known/ai-catalog.json` or `apple-app-site-association`. It answers 404 only where Pages would have served the page.

## [4.3.0] — 2026-11-28

### Added

- `makeNotFound()` in `pages-proxy` answers 404 for paths a site does not serve, such as `/.well-known/*`, `/sse` and `/health`. Before, Pages served the page there with a 200.

## [4.2.2] — 2026-11-26

### Changed

- The sign-in field's label and placeholder name all three things it takes: an npub, a NIP-05 address or an nsec.

### Fixed

- Sign-in takes a NIP-05 address (name@domain) as well as an npub; the operator resolves it and sends the proof DM to the key it names.

## [4.2.1] — 2026-11-25

### Changed

- Refreshed dependencies (Renovate lock-file maintenance and package updates).

## [4.2.0] — 2026-11-22

### Added

- `MonthCalendar` (from `/react`): a month of a site's events, a day's marks, and the picked day's list. ChipIn and CommissionMarket each drew their own; now one component draws all of them. `dayKey`, `monthWeeks`, `shiftMonth`, `monthOf` and `eventsByDay` come with it, and `dayKey` takes an optional time zone so a day can be the patron's.

## [4.1.0] — 2026-11-20

### Added

- `sendDm` / `canSendDm` (`nostrDm.ts`): send a NIP-17 DM as the signed-in npub, signed by the session key or a NIP-07 extension that encrypts NIP-44, to the recipient's inbox relays and the shared `DM_RELAYS`, with a copy to the sender. `sendSessionKeyDm` now sends through it.

### Changed

- i18n: `sessionKey.dm.recipientMustBeNpub` and `sessionKey.dm.npubUnreadable` are now `dm.recipientMustBeNpub` and `dm.npubUnreadable`; `dm.noSigner` is new. `SESSION_KEY_DM_RELAYS` is now `DM_RELAYS` (in `nostrDm.ts`), and `sendSessionKeyDm` no longer takes `nsecBytes` or `relays`.

### Fixed

- `Term`: an open ⓘ panel slides back inside the screen when the side it opens to would run off it, so a ⓘ near a card's edge no longer spills out of view.

## [4.0.0] — 2026-11-20

### Changed

- **Breaking:** `AccountPage` draws its sections in groups, each a `<details>` that folds:
  - **You**: Nostr profile, appearance, time zone, session key, then Log out.
  - **Money**: usage, peers.
  - **This site**.
  - **Operator**: drawn for the operator alone.
  - **About**: build.

  `before`, `between` and `after` are gone. A site hands its own panels to `panels.you`, `panels.money`, `panels.site` or `panels.operator`. A group's body is a grid, never CSS columns, which split cards.
- A guided tour step whose control sits inside a folded `<details>` opens it first.
- `OperatorProperties` shows each property's description as a line under it (it was only a hover title, which a tablet never shows), and a number's value with its unit (`PropertyInfo.unit`, new in tollbooth-dpyc), such as "75%" or "3 commissions". Inside the Operator group it draws no heading of its own.

## [3.17.0] — 2026-11-20

### Added

- `OperatorProperties` (and `AccountPage`'s `operator` option) take `omit`: properties a site edits in a panel of its own, left out of the generic list.

### Fixed

- Signing an escrow payout in the browser works: the check takes the NUT-08 blank outputs (amount 0) a Cashu melt carries for its fee change, or none, and still refuses a payout output that carries sats. It used to refuse every real payout.

## [3.16.0] — 2026-11-19

### Added

- `termsOfUse()` writes the sections every site shares (your key, fees, the Good Brew café, the DPYC™ marks) after a site's own. `TermsOfUse` draws the page. `NpubGate`'s `termsHref` adds "By signing in, you accept the Terms of use" to the card, in six languages.

## [3.15.1] — 2026-11-19

### Changed

- Hindi addresses the reader informally (तुम), like French, Spanish and Chinese already do; Japanese drops a redundant あなた where the sentence reads naturally without it.

## [3.15.0] — 2026-11-19

### Added

- `Term`: a tap-to-define disclosure for a site's vocabulary (opens on the finger's lift, closes on a press elsewhere, Escape or after a reading time), with `dwellMs`. First written for Good Earth and FieldData.
- The Good Brew shelf: `cafeCollections`, `cafeProducts` and their parsers, and `makeCafeProxy` for a site's `/cafe` Pages Function. First written for FieldData.

## [3.14.0] — 2026-11-19

### Changed

- `OperatorProperties`: a `number` property with both a minimum and a maximum is a slider with its value beside it, kept when it is let go of. An unbounded number is still a number field.

## [3.13.0] — 2026-11-18

### Added

- `NpubField` / `NpubListField` / `NpubChip` (react): ask for an npub helpfully. A typed or pasted `npub1…`, `nostr:` link, hex key, nprofile or NIP-05 address (`name@domain`) is checked as it is entered and becomes a chiclet: a colour from the npub, the person's Nostr picture and name, the NIP-05 address with ✓ when it names this very key, copy and Remove. A list field takes a pasted list, keeps each npub once and has a `max`. An nsec is refused outright. Styled by `theme.css` (`.tb-npub-*`); a site passes its own input and button classes with `look`. Pure helpers `npubFromInput`, `npubsFromText`, `withNpubs`, `resolveNip05`, `nip05Names`, `npubCard`.
- The sign-in gate and the session-key DM box show the chiclet for an npub typed into them.

## [3.12.0] — 2026-11-18

### Added

- `escrowSigning`: sign a Cashu escrow move with the signed-in npub's own key without signing blind. `checkedEscrowMessage` rebuilds the NUT-20 or NUT-11 message from the operator's parts, refuses sats not locked to the signer, payouts above what is held, and anything that is not a Cashu message, then hands back the digest; `signEscrow` / `signEscrowWithSessionKey` sign it (BIP-340). `pricingStudioEscrowLink` opens Pricing Studio on a job's escrow.

## [3.11.2] — 2026-11-18

### Fixed

- The sign-in gate no longer holds itself to a narrow centred column (`max-w-md`); it uses the width of the page or card a site puts it in.

- An unset property shows as an empty field, never the word "null"; its first suggestion (or its default) shows faintly in it as an example, and a text property with suggestions offers them to pick.

## [3.11.1] — 2026-11-18

### Fixed

- The Operator panel on the account page now appears for the operator. Its two calls, `get_operator_properties` and `set_operator_property`, were sent with the signed-in npub, which the SDK's tools refuse as an unexpected argument, so the panel hid itself on every site.

## [3.11.0] — 2026-11-17

### Added

- `@tollbooth-dpyc/web/markdown`: `MarkdownText` draws what a person wrote in Markdown safely (no raw HTML, links only to http(s) and mailto, pictures only from https), and `MarkdownEditor` is a sheet to write it in, with a toolbar, a preview and the characters left. Styles in `markdown.css`; its words in all six languages. Moved here from ChipIn so every site can use it.

## [3.10.1] — 2026-11-16

### Changed

- French now says « tu » throughout, matching every DPYC site.

## [3.10.0] — 2026-11-16

### Added

- A guest's first language now follows where they are. With no stored choice, the site asks its own Cloudflare edge for the guest's country (`/cdn-cgi/trace`, no other company involved): a country that speaks one of the six languages is shown in it, a country that speaks several lets the browser's language choose among them, and anywhere else reads English. It used to follow the browser alone.
- Sites translate with the package's machinery and nothing of their own: `Tx` (from `/react`) takes `ns` to draw a site's sentence with a link inside it; `registerNamespace` also takes structured content (lists of lessons, quotes), read with `useContent(ns, key)` or `content(ns, key)`, English for any piece a language lacks; `useLanguageLocale()` gives the locale for dates and numbers as React state; `localeProblems(en, locale)` lets a site's test hold its translations to English. See "Languages" in the README.

## [3.9.0] — 2026-11-16

### Added

- Every screen the package draws can now be read in English, French, Spanish, Japanese, Chinese or Hindi. All of its text comes from one English resource through i18next, and a language's translation is fetched only when a reader chooses it. Until a translation ships, and for any word one lacks, the screen reads in English, so a site that changes nothing looks as it did.
- `LanguageChooser` (from `@tollbooth-dpyc/web/react`) is the ready-made control: six buttons in each language's own name. Place `<LanguageChooser />` anywhere, for example on the Profile page, and import `@tollbooth-dpyc/web/theme.css` for its look or pass `classNames={{ root, chip, active }}`. The choice is kept on the device under `tollbooth:language`. With no choice stored, `AppShell` starts in the browser's language.
- A site translates its own text without importing i18next. Register once, before rendering: `registerNamespace("mysite", en, { fr: () => import("./locales/fr.ts"), es: () => import("./locales/es.ts") })`, where `en` is a flat object such as `{ "home.greeting": "Hello {{name}}", "home.rows_one": "{{count}} row", "home.rows_other": "{{count}} rows" }` and each loader's module default-exports the same keys. In a component, `const t = useT("mysite")` then `t("home.greeting", { name })` and `t("home.rows", { count })`. Outside React, `translate(key, vars, "mysite")`.
- `useLanguage()` gives `{ language, setLanguage, languages }` for a site that draws its own control. `getLanguage`, `setLanguage`, `startLanguage`, `onLanguageChange`, `languageLocale` and `LANGUAGES` are exported from the package root.
- Dates and numbers the package writes follow the chosen language.
- `i18next` and `react-i18next` are dependencies of the package, so a site installs nothing new.
- A visitor whose language is not one of the six reads English, with dates and numbers in their own browser's style.

## [3.8.0] — 2026-11-15

### Added

- `InvoiceQr` and `WalletChooser` are exported from `@tollbooth-dpyc/web/react`. A site may draw any Lightning invoice as a code to scan, and may offer the "Need a wallet?" chooser on a page of its own, such as a guide a guest reads before signing in. The wallet itself stays one piece: `WalletPage`, `WalletCard`, `CouponsPanel`, `useTopUp` and `PAY_FROM_CASH_LINE` remain private. The chooser's look is in `price-sheet.css`, which `wallet.css` already imports.

## [3.7.2] — 2026-11-14

### Changed

- `PeersPanel` is one "Sponsorship" card: Your sponsors (n), Accounts you sponsor (n) and Ask by npub are its parts. Its ask buttons sit on the right.
- `--tb-wallet-pad` sets the wallet cards' padding (1rem by default), so a site can match its own cards.

## [3.7.1] — 2026-11-13

### Fixed

- NpubGate, SessionKeyClaim and NostrProfilePanel size their text in rem, so it follows the reader's text size; the standard size looks the same.

## [3.7.0] — 2026-11-13

### Added

- Text size: the reader picks Standard, Large, Larger or Largest under Appearance on the Profile. It is kept per site and applied by `configureTollbooth`, so every rem-sized word grows from the first frame. `TextSizeToggle` and the `textSize` helpers are exported.

## [3.6.0] — 2026-11-12

### Added

- `operatorClient` proves the signed-in npub at another operator without a key in the browser: `proveStart(npub)` connects this page there as a holder of its own and sends the DM, `proveFinish(npub, nonce)` collects the approval, and `proves(npub)` says whether it already holds. Each operator's holder tokens are kept apart, and this site's own holder bearer is never sent elsewhere. `holderConnection` is the holder flow for any operator; the site's own holder works as before.

## [3.5.2] — 2026-11-12

### Fixed

- `operatorClient` calls carry only the arguments they are given: the signed-in npub is no longer added to another service's tools. The Oracle's `list_services`, which takes no npub, refused the call.

## [3.5.1] — 2026-11-12

### Added

- `operatorClient(url, { prefix })` takes the operator's tool prefix when it is known, or `""` for a service whose tools are unprefixed, such as the Oracle's `list_services`.

## [3.5.0] — 2026-11-12

### Added

- `operatorClient(url)` calls another operator's MCP from this page as the signed-in npub. It signs each request with this tab's key, or goes anonymous; this site's holder bearer never leaves for another operator. A refusal from another operator throws `ProofRequiredError` and leaves this page's sign-in alone. Its tool prefix is read from the operator's own tool list (`prefixFromTools`).

### Changed

- `PeersPanel` speaks of sponsors: "Your sponsors" and "Accounts you sponsor". Its ask box takes an npub and either asks them to sponsor you or offers to sponsor them; the other side approves the DM. Needs tollbooth-dpyc 0.120.0.

## [3.4.0] — 2026-11-12

### Added

- `PeersPanel`, on the Profile page after usage: who may see and fund this account (with Revoke), the accounts this npub funds (balance, Top up, Stop), and "Fund another account", which asks the patron by Nostr DM. Needs tollbooth-dpyc 0.119.1 on the operator. `AccountPage` takes `peers: false` to leave it out.
- `checkBalance`, `purchaseCredits`, `checkPayment` and `getAccountStatement` take `forNpub`, for a peer acting on an account it was granted; such calls are best-effort, so a refusal never signs the peer out.
- Wrappers for `list_peer_grants`, `request_peer_grant`, `receive_peer_grant` and `revoke_peer_grant`.

## [3.3.0] — 2026-11-08

### Added

- `@tollbooth-dpyc/web/agent-guide`: a Vite plugin that builds `/llms.txt` from the service's own sections plus the shared ones, links it from `<head>`, and gives an empty `#root` an intro a fetcher without JavaScript can read.

## [3.2.0] — 2026-10-31

### Added

- `WalletFunds` and `WalletStatement`: the wallet in two pieces, for a page that puts the statement lower down.

### Changed

- The wallet's Statement comes last, after Coupons.
- In the wallet, "Need a wallet?" comes before Strike and Cash App, whose line now reads "No Wallet yet? Use cash with these."

## [3.1.1] — 2026-10-31

### Fixed

- The amount tiles fill the width of their section, in even rows of two, three or six.

## [3.1.0] — 2026-10-31

### Added

- Strike and Cash App appear in the wallet with their logos and links, before an invoice and on it, and in "Need a wallet?".
- `walletSteps` and `walletTour` walk the wallet, and `accountTour` includes them.

## [3.0.0] — 2026-10-31

### Added

- One wallet on every site: `Wallet`, and `BalanceAndTopUp` for a Profile or a modal, styled through `wallet.css`. An open invoice shows a QR code, Open in wallet, Copy and Open checkout, and tells someone with no bitcoin how to pay. Amounts are 100, 500, 1,000, 5,000 and 25,000, plus Custom.

### Removed

- **Breaking:** `WalletPage`, `WalletCard`, `CouponsPanel`, `WalletChooser` and `useTopUp` are no longer exported, and `AccountPage` has no coupons section. Use `Wallet` or `BalanceAndTopUp`, set the variables in `wallet.css`, and name tiles with `decorateTile`.

## [2.9.0] — 2026-10-30

### Added

- `WalletPage` takes `renderTopUp` to draw a preset amount the site's own way, `topUpAside` to set something beside the presets, and `classNames.topUpRow` for their row.

## [2.8.0] — 2026-10-30

### Added

- `PatronCredentialsPanel` and the `getPatronOnboardingStatus`, `requestPatronCredentials`, `receivePatronCredentials` wrappers: the bring-your-own-keys Secure Courier exchange, for any operator whose patrons deliver vendor keys.

## [2.7.0] — 2026-10-29

### Added

- Properties, the browser half of the wheel's: `useProperty(name, fallback)` reads and sets one setting the same way whether it follows the account (kept with the npub, on every device) or the device. `AppShell` settles a device with the account on sign-in: the account wins, and the first sign-in on a device writes a choice the account lacks up once. The time zone and the tour switch now follow the account, keeping the storage they had. `OperatorProperties`, a new `operator` section of `AccountPage` drawn for the operator alone, sets what the operator may tune — e.g. which LLM model each use runs on. Needs tollbooth-dpyc with properties.

## [2.6.1] — 2026-10-27

### Fixed

- A page waking after an hour no longer signs its patron out. Calls that found the holder token lapsing each refreshed it, the operator read the second spent refresh token as theft and disconnected the holder, and the page kept sending the dead bearer. Now one refresh runs at a time across every tab, and a bearer the operator answers with 401 is replaced by a fresh connection and the request sent once more.

## [2.6.0] — 2026-10-25

### Changed

- A top-up's Pay button now opens the patron's own Lightning wallet on the invoice (`lightning:` + BOLT11), and BTCPay's checkout stays beside it for its QR code. New `payLink(invoice)` gives sites the same link.
- An open invoice now says "Watching for your payment." while the page checks it, and the button reads "Check now". The page checks every 7 s (was 5 s), and `useTopUp` returns `watching`.
- "Need a wallet?" shows custody and card buying as plain text, and offers only the store the device installs from: App Store on iPhone, iPad and Mac, Google Play on Android, and neither elsewhere.

## [2.5.1] — 2026-10-25

### Fixed

- Calls to an `oracle_*` tool no longer add the signed-in npub, which those tools refused. That's why "Need a wallet?" said the list didn't load.

## [2.5.0] — 2026-10-25

### Added

- `WalletChooser`: a "Need a wallet?" card on the price sheet. It opens the steps from no wallet to paid, and the wallets people use this week with their App Store, Google Play and web links, read live from the Oracle. `PriceSheet` shows it wherever the operator serves `oracle_lightning_wallets`, and `walletHelp={false}` turns it off.

## [2.4.1] — 2026-10-23

### Fixed

- The price sheet keeps its "sats" label beneath each fare, under the ₿ sign, so 20 sats no longer reads as 20 bitcoin.

## [2.4.0] — 2026-10-22

### Changed

- The price sheet sets a small ₿ before each fare, the way a price tag sets $ or €, in place of the "sats" label beneath it.

## [2.3.0] — 2026-10-20

### Added

- Hover a tool's card on the `PriceSheet`, or focus it (a tap on a phone),
  to see how to call it: every parameter with its type, whether it is
  required, its default and what it is for. The sheet reads these from the
  MCP `tools/list`. If that read fails, the cards show as before. A new
  `schemas` prop takes the schemas when a site already has them, or `null`
  for none.
- `listTools()` returns every tool the operator lists with its input schema.
  `toolSignature()` and `signatureLines()` format a schema as call syntax
  without React.

## [2.2.0] — 2026-10-20

### Added

- `PriceSheet`, an optional page that lists each tool a patron can call with
  what it does and its live fare from the pricing model, grouped by fare. It
  also shows how long a tranche of credit lasts: N days, never, or not set yet.
  It is styled by `price-sheet.css` using only the theme tokens, so it looks
  the same at every operator and still takes each site's palette and fonts.
  `priceSheet()` gives the same reading without React. `PricingModelResult`
  now types the wheel's `expiration` field.

## [2.1.0] — 2026-10-18

### Changed

- DM sign-in no longer leaves the page: the tab connects to the operator by fetch (`/authorize` answered in JSON), with no browser redirect. Needs operators on tollbooth-dpyc 0.104.0 or later.

## [2.0.1] — 2026-10-18

### Fixed

- DM sign-in now comes back to the page it started on. A site whose `/` is not its sign-in page (The Bee's Knees) lost the operator's reply and looped back to sign-in without sending the DM.

## [2.0.0] — 2026-10-17

### Changed

- **Breaking:** identity rides only on the connection, for tollbooth-dpyc 0.103 operators. A DM sign-in makes the tab a holder, and the operator keeps the proof. The page stores no proof token, sends no `dpop_token`, and a site without `operatorUrl` offers sign-in with a key only.
- **Breaking:** the Courier phrase is `nonce`. `requestNpubProof` returns `nonce`, `receiveNpubProof(patronNpub, nonce)` succeeds only when `held_by_connection`, and `checkProofStatus(patronNpub)` takes no token.
- **Breaking:** `recordRecentLogin(npub, expiresInSec)`. A recent login is reusable only while this tab is a holder.

### Removed

- `getStoredProof`, `setStoredProof`, `clearStoredProof`, `RecentLogin.proof` and `Claim.proof`. The `dm_proof` funding row is now `held`, with the statuses `valid`, `lapsed`, `not_held` and `unknown`.

## [1.9.0] — 2026-10-17

### Added

- A patron who signs in by DM connects as a *holder* when the site sets `operatorUrl`: one standard OAuth round trip to the operator (no login page), the grant stays with the operator, and the page names only the npub on each call. Tokens refresh on their own; signing out disconnects the holder.

### Changed

- While a page holds the signed-in npub's key, every request to the operator is signed with it (NIP-98 `Authorization: Nostr`, bound to method, URL and body hash) and tool calls carry only `npub` — no proof in the arguments. Needs operators on tollbooth-dpyc ≥ 0.102.0. `signInlineProof` is gone; `signRequest` replaces it.

## [1.8.2] — 2026-10-17

### Fixed

- The Pages proxy sends every request upstream with a bearer: the page's own `Authorization` when it has one, else `Bearer anonymous`, so an operator with tollbooth-dpyc holder bearer on keeps answering every web app. `authorization` is now an allowed CORS header and `www-authenticate` is exposed.

## [1.8.1] — 2026-10-16

### Fixed

- A stored proof grant the service refuses for good (`proof_invalid`: expired, revoked, another npub or operator, malformed) now signs the patron out, from any call including best-effort ones. Before, only `proof_required` and `proof_refresh_needed` did, so a patron whose grant had expired stayed "signed in" while every page failed. A session key's inline proof and the service-side `operator_unknown` / `revocations_unavailable` still never sign anyone out.

## [1.8.0] — 2026-10-11

### Added

- A guided tour, as mechanics: `TourProvider`, `useTour`, `useTourSwitch`,
  `useTourReplay` and `tourTarget` in `/react`; the preference under
  `<prefix>:tour:v1` (on, toured, replay) with its rules in `tour/state`; the
  offer ("Would you like a tour of this page?") after ten seconds untouched,
  settable with `configureTollbooth({ tourIdleMs })`; `lintTours` for a site's
  copy; and the two tours every site shares, `signInTour()` and
  `accountTour()`, pointing at `data-tour` names the gate and the account
  panels now carry (`TB_TARGETS`). Lifted from Good Earth's tour; a site
  supplies its names and its words (owner: "let's go DRY", and "trigger on
  extended idleness"). driver.js 1.9.0 is the package's first runtime
  dependency; `tour.css` draws its popover in the site's tokens.
- A device that already holds a patron npub but no tour preference starts with
  the tutorial off: a patron who has been here a season is shown nothing until
  they ask.

## [1.7.1] - 2026-09-27

### Fixed
- The collapsed Debug tab is an overlay, not a row. `DebugPanel` reserved an
  in-flow spacer as tall as the tab even while collapsed, which took a whole
  row from every screen (owner: "we want an overlay and not a row stealer").
  The spacer now exists only while the log is open, when it is tall enough
  to hide a page's last line; collapsed, the tab floats in the corner.
  `debugSpacerRoom(open, measured)` is the rule, tested.

## [1.7.0] - 2026-09-27

### Changed
- The sign-in sequence is a picture, not a list. `SignInSteps` runs left to
  right in tiles that wrap three to a row, each with one emoji, a label of a
  few words and the actor as a caption, with a `connector` between tiles;
  the tile under way is drawn in ink, the rest recede. Every `SignInStep`
  now carries a `glyph`.
- `SignInLinks` shows each app's own mark (`SignInLink.logo`, a bundled
  96 px data URI — no third-party request on sign-in): 0xchat's and Pricing
  Studio's, side by side on wide screens.
- The gate's field reads "Enter npub (secure) or nsec (convenient)" with
  "npub1…" as its placeholder; the "we send a message…" line appears only
  once an npub is typed; "Need a new identity?" introduces the key button.
  Owner's review of 1.6.0: "just a wall of text… left to right, not top down…
  small relevant emoticons… brand logos."

## [1.6.0] - 2026-09-27

### Added
- `NpubGate` welcomes the visitor and shows them the way. `welcome` takes the
  site's own words about what this place is for, above the card; a register
  line names the network — Tollbooth DPYC™, DPYC™ — Don't Pester Your
  Customer™: no email, no password, no KYC. Below the card, `SignInSteps`
  draws the nine-step sequence (you, this page, the operator, your Nostr
  client) with the step under way lit from the gate's real stage, and
  `SignInLinks` offers the two tools a newcomer needs: 0xchat and Pricing
  Studio, available on the App Store, with the trademark credit. Both are
  exported headless (`classNames` per part, `data-state` and `aria-current`
  on the steps) with `SIGN_IN_STEPS`, `stepState`, `gateStage`,
  `SIGN_IN_LINKS` for a site that draws its own. `steps`, `links` and
  `linksCredit` switch each off; `NpubGateProps` and `NpubGateClassNames`
  are exported at last.
- `AppShell` takes `gateOptions` and hands them to its gate.

### Changed
- The gate's fixed copy speaks the visitor's language: "message" and
  "reply", never "DM"; "Send message" and "Resend" on the buttons.

## [1.5.1] - 2026-09-26

### Fixed
- AppShell reports a failed service check (statusState/statusError/retryStatus).
  `useAppShell()` now says whether `service_status` is `"connecting"`,
  `"ready"` or `"failed"`, gives the failure as one short, secret-scrubbed
  line, and `retryStatus()` asks again — so a site can tell "still connecting"
  from "connection failed" instead of showing "Connecting…" through an outage.
  The failure is also written to the debug log.

## [1.5.0] - 2026-09-26

### Added
- `AppShell` and `useAppShell()`: the signed-in/out frame eXcalibur, Roastify
  and Cypher each wrote — the session (package `useSession`), the `NpubGate`
  with the operator fingerprint and the lapsed-sign-in note, `service_status`,
  the theme applied before paint and followed across tabs, the npub's kind-0
  avatar seeded, an optional footer, and `DebugPanel` mounted last. Routes stay
  the site's (`children` / `signedOut` render props). `fit="viewport"` pins
  the frame to the screen so the debug log's spacer never pushes a bottom rail
  off it.
- `SiteNav`: brand, pages (icon, label, badge), a right-side slot and the
  avatar account menu (identity, links, Log out); folds into an accessible
  menu button on phones (aria-expanded, focus in and back, Escape, press or
  focus outside, arrow keys, 40 px targets). Router-agnostic via `isActive`
  and `renderLink`; `matchesPath` does segment-bounded active matching.
- `AccountPage`: the Profile composition in one order (Nostr profile, session
  key, usage, time zone, theme, coupons, build), each section optional or
  given its own props, with `before` / `between` / `after` for a site's panels
  and an optional Log out chip.
- `RefreshButton`: an icon button that spins, disables and sets `aria-busy`
  while its refresh promise runs.
- Every new component takes `classNames` per part and brings no typography or
  colour of its own.

## [1.4.2] - 2026-09-25

### Changed
- The session-key actions are icon buttons (with labels for screen readers):
  Reveal/Conceal (eye), Copy (turns to a check for 1.5 s), Download .env,
  Password manager (key) and Send by DM are 44 px round buttons, each with an
  `aria-label` and a matching `title`, and a visible focus ring — one row on
  an iPad. Their outlined look can be replaced with `classNames.action`.

## [1.4.1] - 2026-09-25

### Fixed
- The debug log scrubs secrets inside URLs (query tokens, bearer-like path
  segments, userinfo): a secret-named query or fragment parameter (`token`,
  `code`, `sig`, `key`, `session`, …) keeps its name and loses its value; a
  path segment of 32+ hex or a 24+ character base64url token becomes
  `[redacted]` with the host and path shape kept
  (`https://host/calendar/[redacted].ics`); `user:pass@` becomes
  `[redacted]@`. The client now scrubs before it truncates a line, so a
  secret cut in half by the preview limit is still caught.

## [1.4.0] - 2026-09-25

### Added
- **Time zone** (`timezone.ts`, lifted from eXcalibur; Roastify held a copy):
  the display-zone preference under `<prefix>:timezone` ("auto" or an IANA
  name; an unknown name or a fixed offset reads as "auto"), `TIMEZONE_OPTIONS`,
  `detectBrowserTimeZone` / `isValidTimeZone` / `normalizeTimezonePref` /
  `resolveTimeZone` / `displayTimeZone`, `readTimezonePref` /
  `writeTimezonePref` / `onTimezoneChange`, `getZonedParts`,
  `getTimeZoneOffsetMs`, `zonedWallTimeToUtcMs`, `formatDateTime` / `Date` /
  `Time`, `formatHourLabel`, `hourInZone`, `isoToDatetimeLocalValue` /
  `datetimeLocalValueToIso`, `startOfLocalDayIso` / `startOfNextLocalDayIso` /
  `localDateFilterBounds`. A wall time that does not exist on a spring-forward
  morning moves an hour on, and a doubled one on a fall-back night is the
  earlier (tested across both New York changes).
- `useTimezone()` → `[pref, zone, setPref]`, shared by every component on the
  page and followed across tabs; `TimezonePicker`, a select with
  "Automatic (<zone>)" (`classNames`, `autoLabel`, `optionLabel`, `options`).
- `UsageSummary`: the account-statement card — balance, deposited, consumed,
  expired, and the period's spend, calls and top-ups, with its top tools
  (`days`, `figures`, `labels`, `topTools`, `renderRow`, `classNames`). The
  arithmetic is `usageFacts` (tested).
- `PatronFundingStatus` / `OperatorFundingStatus` (lifted from eXcalibur): rows
  read fresh and stamped in the patron's zone — sign-in proof, credit balance
  and tranche expiry (`thresholds: { low, empty }`); operator credentials,
  Authority balance (`authorityThresholds`), database and background jobs.
  The operator panel shows only when the signed-in npub equals
  `session_status.operator_npub`. `siteRows` adds a site's own checks. The
  rules are `funding.ts` (tested).
- `BuildInfoPanel` (lifted from eXcalibur / Roastify / Optionality): front-end
  version (passed in), MCP server version, wheel and commit linked to its
  repository from `service_status`, the Tollbooth-DPYC™ links, licence and
  patent notice. `buildFacts` (tested) links only https URLs.

### Changed
- `DebugPanel` stamps use `displayTimeZone()` — the same preference and
  validation as every other clock, not a second reading of the key.

## [1.3.1] - 2026-09-25

### Fixed
- TableFilter's panel stays on screen when its trigger grows or the window
  changes. It was kept inside the viewport only when it opened, so ticking a
  question (which widens the mark with its summary) pushed it past the right
  edge — 30 px on Good Earth's Crops at 390 px. It is now re-placed whenever
  the mark or the panel changes size, and on resize, scroll and orientation
  change, at most once a frame, keeping 8 px from both edges
  (`reclampPanel` / `oncePerFrame`, tested).

## [1.3.0] - 2026-09-25

### Changed
- `WalletPage` and `WalletCard`: tapping a preset amount only fills the amount
  (the chosen chip is marked, `aria-pressed`); the Lightning invoice is made
  only by the explicit "Create invoice". `WalletPage` shows "Create invoice"
  with or without the any-amount box. The logic is `amountReducer` /
  `presetChosen` (framework-free, tested).

### Removed
- `CallOptions.quietProof` (added in 1.2.0). A read whose proof has lapsed now
  always signs the patron out and shows the gate — the patron should see that
  their access lapsed, not a page that quietly stops loading. No front end
  used it (checked across the fleet's `frontend/src`).

### Added
- `classNames.primary` on `WalletPage` (Create invoice, Open checkout),
  `WalletCard` (Create invoice, Pay) and `CouponsPanel` (Redeem): the action
  that moves things forward, in place of `chip`, so a site keeps its accent
  while every other action stays an outlined chip. `WalletCard` takes
  `classNames` (`chip`, `chipActive`, `primary`) for the first time; its
  defaults are the old look.
- Every standard-tool wrapper takes the same optional `CallOptions` as
  `callTool`, last (`listCanonicalIdentities({ bestEffort: true })`). A
  wrapper that is best-effort by default stays so unless the caller says
  otherwise.
- `TableFilter`: the questions panel is slid back inside the viewport once
  open (and on resize), keeping 8 px from each edge, by the CSS `translate`
  property — a site's own `transform` is untouched; a panel wider than the
  viewport also gets a max-width. The arithmetic is `nudgeIntoView` (tested).
  `clearPlacement: "beside" | "panel"` puts Clear inside the panel.
- `SortHeader` `as="div"` renders `<div role="columnheader">` for a grid of
  divs; `ariaSort(col, activeCol, dir)` is exported for a site drawing its own.
- `CouponsPanel` `formHeading` / `listHeading` sub-labels (e.g. "Redeem a
  code", "Active"), styled by `classNames.subheading`.

### Noted for 2.0
- `ServiceStatus.lifecycle` / `.message` are `session_status` fields, not
  `service_status` ones; removing them is breaking, so they stay until 2.0.

## [1.2.0] - 2026-09-25

### Fixed
- Inline proofs carry a nonce: `signInlineProof` now signs
  `tags: [["u", tool], ["nonce", <32 hex>]]`, the same shape as the Python
  SDK's `create_proof`. Two calls to the same tool in the same wall-clock
  second no longer sign byte-identical events that the server's replay guard
  refuses (seen live: nav and wallet both calling check_balance at once). The
  wheel's `verify_proof` reads only the `u` tag, so the nonce is inert to it.
- `get_pricing_model` is sent without the npub/proof envelope — its wheel
  signature takes none, and the strict schema refused one.
- The call log's scrubber takes a quoted secret whole up to its own closing
  quote, so a credential value holding `'` or `\"` (or cut off by the log's
  truncation) no longer lets its tail through.

### Added
- Standard-tool wrappers: `sessionStatus(patronNpub?)` with a typed
  `SessionLifecycle`; `getOperatorOnboardingStatus()`,
  `checkAuthorityBalance()`; `getPricingModel()`,
  `listCanonicalIdentities()`; `getPatronCredentialFields()`,
  `updatePatronCredential(field, value)`, `deletePatronCredential(field)` —
  values go in, only field names come back, and the log scrubs the value.
- `checkPrice(toolId, toolKwargs?)` passes `tool_kwargs` for tools priced by
  their arguments.
- `CallOptions.quietProof`: a background read whose proof bounced throws
  `ProofRequiredError` but leaves the session alone and does not emit
  `onProofExpired`, so a badge or poll never sends the patron to sign-in.
  Opt-in; the default is unchanged.
- `useSession().dismissNotice()` clears the lapsed-session notice.
- `ServiceStatus`, `CheckBalanceResult`, `CheckPriceResult` and
  `CheckPaymentResult` carry the fields the wheel actually returns
  (`patron_auth`, `build_info`, `invoice_summary`, `constraint_effects`,
  `persisted`, …).

## [1.1.0] - 2026-09-24

Five more widgets every fleet front end carried its own copy of, as mechanics
only: each takes `classNames` per part (and a render prop where one helps),
adds no typography or colour of its own, and draws its actions as chips.

### Added
- `NetworkError` and `isNetworkError(e)`: `callTool` / `callToolWithContent`
  now throw a `NetworkError` (carrying the runtime `tool` name and the
  original `cause`) when the call never reached the service — offline, a
  fetch failure, an abort, a timeout before an answer, or the Pages proxy's
  own 502 — and a plain `Error` for anything the service answered. An
  offline outbox can now test `isNetworkError(e)` instead of matching the
  `<slug>_<tool>: ` message prefix (which is kept). `isTransportFailure(e)`
  is the classifier behind it.
- `WalletPage` (React): balance with deposited / consumed / expired /
  tranches, a stale-ledger notice, pending invoices and credit about to
  expire; a Lightning top-up from preset chips or any amount; credit
  tranches; the account statement on request; and coupons. `before` and
  `children` take a site's own panels; `formatDate` / `formatDateTime` take
  its time-zone formatter.
- `useTopUp` (React) and `topUpReducer`: purchase_credits → invoice →
  check_payment, polled every `pollMs` (default 5 s) while the tab is
  visible, up to `maxChecks` (default 60), with a manual check and cancel.
  `WalletCard` now runs on it too, so an open invoice settles on its own.
- `CouponsPanel` (React): redeem a code, list what is held, remove one.
  `listMyCoupons`, `redeemCoupon`, `forgetCoupon` and the coupon types join
  the standard-tool wrappers.
- `TableFilter` (React): any of a search box (regex, applied on Enter or its
  chip), a date range with an optional date-field select, and a panel of
  toggle / number questions behind a mark; one Clear chip while anything is
  on. `filterRows`, `searchMatcher`, `inDateRange`, `filterActive` for
  filtering in the browser.
- `SortHeader`, `PageControls`, `TableShell` (React), with `lastPage`,
  `clampPage`, `pageCount`, `pageRows` and `nextSort`.
- `useTheme` and `ThemeToggle` (React), `bootstrapTheme`, `readTheme`,
  `writeTheme`, `applyTheme`, `resolveTheme`: dark / light / system,
  persisted under `<prefix>:theme`, followed across tabs and, in system,
  live with the OS. Applying sets the `dark` class, `data-theme` and
  `color-scheme` together, so class-based and attribute-based sheets both
  work.
- `ErrorBoundary` (React): a render crash is pushed to the debug log and
  shown with Copy error + log / Try again / Reload chips, or your
  `fallback`. `errorReport` builds the copied text.
- `theme.css`: `:root[data-theme="dark"]` so an explicit dark pick wins over
  a light OS.

### Fixed
- `AccountStatementResult` now describes what the wheel's
  `account_statement` returns (`account_summary`, `purchase_history`,
  `active_tranches`, `tool_usage_all_time`, `daily_usage`); the fields it
  listed before were never sent. `CheckBalanceResult` gains the tranche,
  pending-invoice and stale-ledger fields the wheel does send.

## [1.0.0] - 2026-09-24

First stable release — the API is now semver-stable. Patch and minor releases
stay compatible; breaking changes come only as a new major.

### Fixed
- `DebugPanel` keeps its own space. The bar is still fixed to the bottom of
  the viewport, but beside it the panel now renders an in-flow spacer as tall
  as the bar is right now — the collapsed tab or the open log, measured with a
  `ResizeObserver` — plus `env(safe-area-inset-bottom)`, so page content (a
  loading quote on a phone) always scrolls clear of it. With no
  `ResizeObserver` (or before the first measure) the spacer reserves the
  collapsed bar. No props change and nothing covers the page. Mount the panel
  last in the app shell so the spacer is the last thing in the page's flow.

## [0.5.0] - 2026-09-24

### Changed (breaking)
- `QuoteScroller` no longer styles its content. The package keeps the
  mechanics — loading and caching, shuffle-then-step, the interval, the
  cross-fade, reduced motion, pausing while hidden, `aria-live`, the reserved
  height and the spinner — and the site brings every visual choice. Migrate by
  passing `classNames={{ root, heading, spinner, figure, text, mark, author }}`
  (or `renderQuote` for full markup). With neither, quotes render as plain
  text that inherits from the page. `className` is gone: use
  `classNames.root`. New `marks` prop: curly quotes by default, `false` for
  none, or `[open, close]`. The reserved height is now the tallest quote as
  the site styles it, not the longest by character count.

### Changed
- `SessionKeyClaim`: showing the key on screen is now a **Reveal** chip,
  first in the row beside Copy / Download .env / Password manager / Send by
  DM; it reads **Conceal** while the key is shown. The key box sits below the
  row. Still two deliberate taps before the key is painted.

## [0.4.0] - 2026-09-24

### Added
- `QuoteScroller` (React): rotating quotations for a wait, the loading screen
  six fleet front ends each carried a copy of. The site passes its own
  `quotes`; an optional `source` URL names a remote corpus that supersedes
  them once it loads. Shuffled, then walked, so nothing repeats until every
  quote has shown. Cross-fades (instantly under reduced motion), stops while
  the tab is hidden, announces politely, and reserves its longest quote's
  height so the page does not jump. `heading`, `spinner`, `intervalMs`
  (default 3500) and `className`. Themed only through `--tb-*` tokens.
- `loadQuotes(source, fallback)`, `peekQuotes`, `validQuotes`, `shuffle` and
  the `Quote` type: the framework-free half. A corpus is fetched once per page
  per URL, concurrent callers share the request, a failure is remembered, and
  malformed rows are dropped.

## [0.3.0] - 2026-09-24

### Added
- `DebugPanel` (React): the on-screen MCP activity log every fleet front end
  carried its own copy of. Collapsed, one tab coloured by what the log holds
  (a failure, or a notice such as sign in / top up); open, the log newest
  first with Copy and Clear. Remembers whether it was open. Themed only through
  `--tb-*` tokens, 40px tap targets, the page beneath stays tappable.
  `children` is the site's own section (eXcalibur's scheduler controls).
- `useDebugLog()` (React), on `useSyncExternalStore`.
- `debugLogText`, `debugSeverity`, `captureGlobalErrors`, `redact`, and
  `configureDebugLog({ max, persist })` — a cap (default 200) and an opt-in
  copy in localStorage so the log survives a reload.
- `--tb-notice-bg`, `--tb-notice-line`, `--tb-notice-ink` theme tokens.

### Changed
- `debugPush` scrubs every message before storing it: nsec/ncryptsec strings,
  64+ hex runs (keys, signatures — and, over-eagerly, event ids), bearer
  tokens, the value of any secret-named field (`dpop_token`, `proof`,
  `poison`, `*_token`, `password`, `api_key`, …) and the `value` of a
  credential update. None of the fleet's copies scrubbed.
- The log keeps 200 entries (was 60) and stamps times in the site's stored
  display zone when it has one.

## [0.2.0] - 2026-09-24

### Added
- `SessionKeyClaim` (React): lets a patron whose browser holds their session
  nsec take a copy — clipboard, a `<SLUG>_NSEC` `.env` file, the browser's
  password manager, or a NIP-17 DM to an npub they own. Renders nothing when
  the browser holds no key for the signed-in npub (NIP-07 or courier proof).
  Lifted from goodearth-mcp so every operator site gets it.
- `shareOrDownload` / `handOffMode`: hand a file to the share sheet on a
  touch-first device, a download everywhere else.
- `configureTollbooth({ avatarChoices })`: a site offers glyphs in its own
  voice; the picker and the default avatar both draw from them.
- `getSessionNsecBytes` and `sessionKeyClaimVisible` are exported.

### Changed
- `publishProfile(npub, content)` takes the npub it publishes for, as the
  panel already knows it. It used to read the stored patron npub, which a
  site keeping its sign-in under other keys (taxsort) does not have.
- `AVATAR_CHOICES` is now `DEFAULT_AVATAR_CHOICES`; read the site's set with
  `avatarChoices()`.
- `NostrProfilePanel` takes `onPublished(profile)`, called once relays accept
  the kind-0, for a site that mirrors the name or avatar (a leaderboard).
- `NostrProfilePanel` lays its fields out two across on a wide screen and
  sits tighter. A new npub starts with empty fields instead of showing the
  previous patron's until the relays answer.

## [0.1.1] - 2026-09-24

### Fixed
- `publishConfig` no longer forces provenance. npm can only make a provenance
  record inside CI, so it blocked a publish from a laptop; the release workflow
  already passes `--provenance` itself.

## [0.1.0] - 2026-09-23

### Added
- First release: the browser half of Tollbooth DPYC, lifted from the copies in
  goodearth-mcp and beesknees-mcp and made configurable instead of forked.
- `configureTollbooth({ slug, appName, mcpUrl })` — the only per-site setup.
- MCP client (`callTool`, `callToolWithContent` for image results), the npub
  proof envelope, `ProofRequiredError` and `onProofExpired`.
- Identity storage that survives blocked site data, recent logins, the
  last-typed npub kept apart from the proven identity.
- Session nsec and inline kind-27235 proofs; kind-0 profile signing.
- Typed wrappers for the standard wheel tools (balance, top-up, payment,
  statement, price, proofs, profile).
- React: `NpubGate`, `NostrProfilePanel`, `AvatarPicker`, `Avatar`,
  `WalletCard`, `useSession`, themed through `theme.css` tokens.
- `@tollbooth-dpyc/web/pages-proxy`: `makeMcpProxy()` for the `/mcp` Pages Function.
