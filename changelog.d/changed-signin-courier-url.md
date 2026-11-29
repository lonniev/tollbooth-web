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
