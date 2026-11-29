/**
 * A Secure Courier request form, drawn from a parsed `CourierForm`.
 *
 * An approval (Pricing Studio's consent card): hide raw confirm-style fields,
 * show choice fields as chips (examples and enum, default selected), and one
 * Confirm & reply button. Empty non-choice fields are filled with "approved"
 * when the patron confirms. A credentials form is a normal field list, with
 * secrets as password inputs; the nonce and relay are not shown (they are
 * already omitted from `form.fields`).
 *
 * Mechanics only: class names and labels are the site's to style and word.
 */

import type { FormEvent, ReactNode } from "react";
import {
  approvalValues, fieldChoices, isChoiceField, type CourierField, type CourierForm as CourierFormModel,
} from "../courier/form.ts";
import { cx } from "./cx.ts";

export interface CourierFormClassNames {
  root?: string;
  kind?: string;
  title?: string;
  description?: string;
  peer?: string;
  field?: string;
  label?: string;
  hint?: string;
  input?: string;
  choices?: string;
  choice?: string;
  choiceSelected?: string;
  error?: string;
  submit?: string;
  banner?: string;
}

export interface CourierFormProps {
  form: CourierFormModel;
  values: Record<string, string>;
  onChange(values: Record<string, string>): void;
  /** Called with the reply values (approvals already filled) when the patron confirms. */
  onSubmit(values: Record<string, string>): void;
  disabled?: boolean;
  /** Trust or attestation banner, drawn above the fields. */
  banner?: ReactNode;
  error?: string;
  /** Default "Confirm & reply" for an approval, "Review your answer" otherwise. */
  submitLabel?: string;
  classNames?: CourierFormClassNames;
}

export default function CourierForm({
  form, values, onChange, onSubmit, disabled, banner, error, submitLabel, classNames: c = {},
}: CourierFormProps) {
  const approval = form.kind === "approval";
  const submit = submitLabel ?? (approval ? "Confirm & reply" : "Review your answer");
  const visible = approval ? form.fields.filter(isChoiceField) : form.fields;

  const submitForm = (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    onSubmit(approval ? approvalValues(form, values) : values);
  };

  return (
    <form onSubmit={submitForm} noValidate className={c.root} aria-labelledby="courier-form-h">
      {banner && <div className={c.banner}>{banner}</div>}
      {!approval && (
        <>
          <p className={c.kind}>{form.kind === "credentials" ? "Credentials request" : "Approval request"} · {form.service}</p>
          <h2 id="courier-form-h">{form.title}</h2>
          {form.description && <p className={c.description}>{form.description}</p>}
        </>
      )}
      {approval && <h2 id="courier-form-h" className={c.title}>Approve this request</h2>}
      {form.peerNpub && (
        <p className={c.peer}>This would let <code>{form.peerNpub}</code> see your account.</p>
      )}
      {form.patronNpub && (
        <p className={c.peer}>Asked for by <code>{form.patronNpub}</code>.</p>
      )}
      {visible.map((f) => (
        isChoiceField(f)
          ? <ChoiceField key={f.name} field={f} value={values[f.name] ?? f.default ?? ""} disabled={disabled}
              onChange={(v) => onChange({ ...values, [f.name]: v })} classNames={c} />
          : <TextField key={f.name} field={f} value={values[f.name] ?? ""} disabled={disabled}
              onChange={(v) => onChange({ ...values, [f.name]: v })} classNames={c} />
      ))}
      {error && <p className={c.error} role="alert">{error}</p>}
      <button type="submit" className={c.submit} disabled={disabled}>{submit}</button>
    </form>
  );
}

function TextField(
  { field, value, disabled, onChange, classNames: c }: {
    field: CourierField; value: string; disabled?: boolean; onChange(value: string): void; classNames: CourierFormClassNames;
  },
) {
  const hintId = field.description ? `d-${field.name}` : undefined;
  return (
    <div className={c.field}>
      <label htmlFor={`f-${field.name}`} className={c.label}>
        {field.title}{field.required ? " (required)" : ""}
      </label>
      {field.description && <p className={c.hint} id={hintId}>{field.description}</p>}
      <input
        id={`f-${field.name}`} name={field.name} disabled={disabled}
        type={field.sensitive ? "password" : "text"} autoComplete="off" spellCheck={false}
        aria-describedby={hintId} className={c.input}
        list={field.examples?.length ? `x-${field.name}` : undefined}
        value={value} onChange={(e) => onChange(e.target.value)}
      />
      {field.examples?.length ? (
        <datalist id={`x-${field.name}`}>{field.examples.map((x) => <option key={x} value={x} />)}</datalist>
      ) : null}
    </div>
  );
}

function ChoiceField(
  { field, value, disabled, onChange, classNames: c }: {
    field: CourierField; value: string; disabled?: boolean; onChange(value: string): void; classNames: CourierFormClassNames;
  },
) {
  const choices = fieldChoices(field);
  const selected = value || field.default || "";
  const hintId = field.description ? `d-${field.name}` : undefined;
  const labelId = `l-${field.name}`;
  return (
    <div className={c.field}>
      <p id={labelId} className={c.label}>{field.title}{field.required ? " (required)" : ""}</p>
      {field.description && <p className={c.hint} id={hintId}>{field.description}</p>}
      <div role="radiogroup" aria-labelledby={labelId} aria-describedby={hintId} className={c.choices}>
        {choices.map((choice) => {
          const on = choice === selected;
          return (
            <button
              key={choice} type="button" role="radio" aria-checked={on}
              disabled={disabled} className={cx(c.choice, on && c.choiceSelected)}
              onClick={() => onChange(choice)}
            >
              {choice}
            </button>
          );
        })}
      </div>
    </div>
  );
}
