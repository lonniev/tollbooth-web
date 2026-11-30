/**
 * A Secure Courier request's form, and the reply to it.
 *
 * The operator (tollbooth-dpyc `courier_form_schema`) puts a JSON Schema
 * (draft 2020-12) in the request rumor's private `form` tag: a flat object of
 * string fields, sensitive ones `writeOnly` + `format: password`, each with a
 * `propertyOrder`, and two read-only constants, `nonce` and
 * `rendezvous_relay`, that the reply sends back unchanged. `x-courier-kind`
 * says whether it is a credentials form or an approval.
 *
 * The reply is a JSON object of string values, which tollbooth-dpyc's
 * `_parse_reply` reads with newlines and quotes intact. It holds only the
 * form's own fields and the two constants. It never goes into a URL.
 */

export const COURIER_FORM_DIALECT = "https://json-schema.org/draft/2020-12/schema";
export const COURIER_KINDS = ["credentials", "approval"] as const;
export type CourierKind = (typeof COURIER_KINDS)[number];

export interface CourierField {
  name: string;
  title: string;
  description?: string;
  default?: string;
  examples?: string[];
  /** Allowed values (`enum` in the schema), if the field is a closed set. */
  enum?: string[];
  /** A secret: show as a password box, never echo it back. */
  sensitive: boolean;
  required: boolean;
}

export interface CourierForm {
  kind: CourierKind;
  service: string;
  title: string;
  /** The operator's greeting, shown above the fields. */
  description?: string;
  /** For a peer-grant approval: the npub the patron would let see their account. */
  peerNpub?: string;
  /** For a sponsor request: the patron asking to be sponsored. */
  patronNpub?: string;
  nonce: string;
  rendezvousRelay: string;
  /** In `propertyOrder`. */
  fields: CourierField[];
}

export class CourierFormError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CourierFormError";
  }
}

const CONTROL = new Set(["nonce", "rendezvous_relay"]);

/**
 * A relay the page may open: `wss://` with a host and no userinfo. Plain
 * `ws://` is refused; an https page cannot open it, and it would carry the
 * request and the reply's wrap in the clear.
 */
export function isRelayUrl(text: string): boolean {
  if (/\s/.test(text)) return false;
  let url: URL;
  try { url = new URL(text); } catch { return false; }
  return url.protocol === "wss:" && url.hostname !== "" && url.username === "" && url.password === "";
}
type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

function constant(props: Json, name: string): string {
  const p = props[name];
  if (!isObj(p) || p.type !== "string" || typeof p.const !== "string" || p.readOnly !== true || !p.const) {
    throw new CourierFormError(`The form's ${name} is not a read-only constant.`);
  }
  return p.const;
}

/** Read a `form` tag's JSON (text or parsed). Throws CourierFormError on anything off-contract. */
export function parseCourierForm(input: string | unknown): CourierForm {
  let raw: unknown = input;
  if (typeof input === "string") {
    try { raw = JSON.parse(input); } catch { throw new CourierFormError("The form is not JSON."); }
  }
  if (!isObj(raw)) throw new CourierFormError("The form is not an object.");
  if (raw.$schema !== COURIER_FORM_DIALECT) throw new CourierFormError("The form is not JSON Schema draft 2020-12.");
  if (raw.type !== "object" || !isObj(raw.properties)) throw new CourierFormError("The form has no fields.");
  const kind = raw["x-courier-kind"];
  if (!COURIER_KINDS.includes(kind as CourierKind)) throw new CourierFormError(`Unknown courier kind ${JSON.stringify(kind)}.`);
  const service = str(raw["x-service"]);
  if (!service) throw new CourierFormError("The form names no service.");
  if (raw["x-peer-npub"] && raw["x-patron-npub"]) throw new CourierFormError("A form names a peer or an asking patron, never both.");
  const props = raw.properties;
  const required = new Set(Array.isArray(raw.required) ? raw.required.filter((r): r is string => typeof r === "string") : []);
  if (!required.has("nonce") || !required.has("rendezvous_relay")) throw new CourierFormError("The form does not require its nonce and relay.");
  const nonce = constant(props, "nonce");
  const rendezvousRelay = constant(props, "rendezvous_relay");
  if (!isRelayUrl(rendezvousRelay)) throw new CourierFormError("The rendezvous relay is not a wss:// websocket URL.");

  const fields = Object.entries(props)
    .filter(([name]) => !CONTROL.has(name))
    .map(([name, p], index) => {
      if (!isObj(p) || p.type !== "string") throw new CourierFormError(`Field ${name} is not a text field.`);
      const order = typeof p.propertyOrder === "number" ? p.propertyOrder : Number.MAX_SAFE_INTEGER;
      const examples = Array.isArray(p.examples) ? p.examples.filter((e): e is string => typeof e === "string") : undefined;
      const enumerated = Array.isArray(p.enum) ? p.enum.filter((e): e is string => typeof e === "string") : undefined;
      const field: CourierField = {
        name,
        title: str(p.title) || name,
        sensitive: p.writeOnly === true || p.format === "password",
        required: required.has(name),
      };
      if (str(p.description)) field.description = p.description as string;
      if (str(p.default)) field.default = p.default as string;
      if (examples?.length) field.examples = examples;
      if (enumerated?.length) field.enum = enumerated;
      return { field, order, index };
    })
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map((x) => x.field);

  const form: CourierForm = {
    kind: kind as CourierKind, service, title: str(raw.title) || service, nonce, rendezvousRelay, fields,
  };
  if (str(raw.description)) form.description = raw.description as string;
  if (str(raw["x-peer-npub"])) form.peerNpub = raw["x-peer-npub"] as string;
  if (str(raw["x-patron-npub"])) form.patronNpub = raw["x-patron-npub"] as string;
  return form;
}

/**
 * The reply to `form`: a JSON object of its fields (in form order) and the
 * two constants. Throws CourierFormError on an unknown field, a non-text
 * value, or an empty required field. Optional fields left empty are omitted.
 */
export function buildCourierReply(form: CourierForm, values: Record<string, string>): string {
  const known = new Set(form.fields.map((f) => f.name));
  for (const [name, value] of Object.entries(values)) {
    if (CONTROL.has(name)) throw new CourierFormError(`${name} is set by the form, not the reply.`);
    if (!known.has(name)) throw new CourierFormError(`The form has no field ${name}.`);
    if (typeof value !== "string") throw new CourierFormError(`Field ${name} must be text.`);
  }
  const reply: Record<string, string> = {};
  const missing: string[] = [];
  for (const f of form.fields) {
    const v = values[f.name];
    if (v === undefined || !v.trim()) {
      if (f.required) missing.push(f.title);
      continue;
    }
    reply[f.name] = v;
  }
  if (missing.length) throw new CourierFormError(`Fill in: ${missing.join(", ")}.`);
  reply.nonce = form.nonce;
  reply.rendezvous_relay = form.rendezvousRelay;
  return JSON.stringify(reply);
}

/** The values a form starts with: each field's default, else empty. */
export function initialValues(form: CourierForm): Record<string, string> {
  return Object.fromEntries(form.fields.map((f) => [f.name, f.default ?? ""]));
}

/** Offered or allowed values, examples first then enum, each value once. */
export function fieldChoices(field: CourierField): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of [...(field.examples ?? []), ...(field.enum ?? [])]) {
    if (!v || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}

export function isChoiceField(field: CourierField): boolean {
  return fieldChoices(field).length > 0;
}

/**
 * An approval's reply values: choice fields keep what the patron picked (or
 * their default); empty non-choice fields become "approved", because the
 * signed reply is the proof and those values are immaterial.
 */
export function approvalValues(form: CourierForm, values: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of form.fields) {
    const picked = (values[f.name] ?? "").trim();
    if (isChoiceField(f)) {
      const value = picked || (f.default ?? "").trim();
      if (value) out[f.name] = value;
    } else {
      out[f.name] = picked || "approved";
    }
  }
  return out;
}
