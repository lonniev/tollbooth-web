- The shared sign-in gate (`NpubGate`) shows an "Open in browser" link next
  to the session phrase when `request_npub_proof` returns a `courier_url`.
  The link opens in a new tab. Only an https URL on
  `https://courier.tollbooth-dpyc.com`, or a `courierOrigin` set in
  `configureTollbooth`, is rendered, and only when its fragment is a v1
  courier link (`safeCourierPageUrl`). The Nostr-client path is unchanged.
  `NpubProofResult` includes `courier_url`. `proveStart` now returns
  `{ nonce, courier_url? }` instead of the nonce string: a breaking change
  for 4.6.0. Purser's `ProveAt` is the known in-tree caller and will need a
  one-line follow-up when it bumps.
