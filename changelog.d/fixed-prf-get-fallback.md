- Passkey enrolment no longer treats `prf.enabled === false` at
  `credentials.create()` as a final failure. Some providers, including on
  current Safari, omit or deny PRF at create and still return it from
  `credentials.get()`. Enrolment always tries `evaluatePrf` for the new
  credential when create yields no `results.first`, and throws
  `PrfUnsupportedError` only when get also has no PRF. Create and get do
  not set `authenticatorAttachment` or `hints`, so the OS can offer every
  passkey provider on the device. Unlock names the stored credential ids,
  so a leftover passkey for this rpId cannot be chosen in their place.
