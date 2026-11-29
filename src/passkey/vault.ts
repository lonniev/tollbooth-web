/**
 * Where wrapped keys live: IndexedDB on this device, and nowhere else.
 *
 * A record holds only the AES-GCM wrap of an nsec and the passkey credential
 * that opens it. There is no relay publishing and no export: losing the
 * device, the passkey or the browser's site data loses the key. The page says
 * so when the patron enrols.
 */

import type { WrappedKey } from "./kek.ts";

export interface VaultRecord extends WrappedKey {
  /** Base64url WebAuthn credential id of the passkey that opens it. */
  credentialId: string;
  rpId: string;
  createdAt: number;
}

export interface KeyVault {
  get(pubkey: string): Promise<VaultRecord | undefined>;
  list(): Promise<VaultRecord[]>;
  put(record: VaultRecord): Promise<void>;
  delete(pubkey: string): Promise<void>;
}

/** A vault in memory, for tests and private windows. */
export function memoryVault(): KeyVault {
  const rows = new Map<string, VaultRecord>();
  return {
    get: async (pubkey) => (rows.has(pubkey) ? { ...rows.get(pubkey)! } : undefined),
    list: async () => [...rows.values()].map((r) => ({ ...r })),
    put: async (record) => void rows.set(record.pubkey, { ...record }),
    delete: async (pubkey) => void rows.delete(pubkey),
  };
}

const DB = "tollbooth-courier";
const STORE = "wrapped-keys";

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** The device vault: one IndexedDB object store keyed by pubkey. */
export function indexedDbVault(factory: IDBFactory = globalThis.indexedDB): KeyVault {
  let db: Promise<IDBDatabase> | undefined;
  const open = () => (db ??= new Promise((resolve, reject) => {
    const r = factory.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "pubkey" }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
  const store = async (mode: IDBTransactionMode) => (await open()).transaction(STORE, mode).objectStore(STORE);
  return {
    get: async (pubkey) => request<VaultRecord | undefined>((await store("readonly")).get(pubkey)),
    list: async () => request<VaultRecord[]>((await store("readonly")).getAll()),
    put: async (record) => void (await request((await store("readwrite")).put(record))),
    delete: async (pubkey) => void (await request((await store("readwrite")).delete(pubkey))),
  };
}
