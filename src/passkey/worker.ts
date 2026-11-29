/**
 * The Worker entry for the passkey key holder. A site starts it with
 *
 *     new Worker(new URL("@tollbooth-dpyc/web/passkey-worker", import.meta.url), { type: "module" })
 *
 * (or its bundler's equivalent) and hands it to `workerChannel`.
 */

import { createKeyHolder, type HolderRequest } from "./keyHolder.ts";

const holder = createKeyHolder();
const scope = globalThis as unknown as {
  addEventListener(type: "message", fn: (e: MessageEvent<{ id: number; req: HolderRequest }>) => void): void;
  postMessage(message: unknown): void;
};

scope.addEventListener("message", (e) => {
  const { id, req } = e.data ?? {};
  holder.handle(req)
    .catch((err: unknown) => ({ ok: false as const, error: (err as Error)?.message ?? "Key holder failed." }))
    .then((res) => scope.postMessage({ id, res }));
});
