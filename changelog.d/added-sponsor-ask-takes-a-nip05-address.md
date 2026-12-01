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
