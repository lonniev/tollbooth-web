import { createRoot, type Root } from "react-dom/client";
import { useState, type FormEvent } from "react";
import InfoTip from "../src/react/InfoTip.tsx";

let root: Root | null = null;
let submitted = 0;

export function submissions(): number {
  return submitted;
}

function Form() {
  const [wait, setWait] = useState("5");
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submitted += 1;
  }
  return (
    <form onSubmit={onSubmit}>
      <label>
        Wait (s)
        <InfoTip
          text="Time in seconds to allow you to notice and respond. This is not the invoice expiration duration."
          label="More info about Wait (s)"
        />
        <input aria-label="Wait seconds" value={wait} onChange={(e) => setWait(e.target.value)} />
      </label>
      <button type="submit">Save</button>
    </form>
  );
}

export function mount(): void {
  submitted = 0;
  const host = document.getElementById("root");
  if (!host) throw new Error("missing #root");
  root = createRoot(host);
  root.render(<Form />);
}

export function unmount(): void {
  root?.unmount();
  root = null;
}
