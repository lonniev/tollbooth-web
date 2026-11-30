- `CourierForm` (`@tollbooth-dpyc/web/react`) draws a parsed Secure Courier
  form. An approval hides raw confirm-style fields, shows choice fields
  (examples and `enum`) as chips with the default selected, fills empty
  non-choice fields with "approved", and offers one Confirm & reply
  button. A credentials form stays a normal field list. `approvalValues`,
  `fieldChoices` and `isChoiceField` are the shared helpers.
