/**
 * Storage adapter.
 * - On Vercel: Upstash Redis (KV_REST_API_URL / KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL / _TOKEN).
 * - Locally without Redis: JSON files under ./data (not for production).
 */
import "server-only";
import fs from "fs/promises";
import path from "path";
import { Redis } from "@upstash/redis";

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

export const storageBackend = redis ? "upstash-redis" : "local-json";

// ---------------------------------------------------------------------------
// Local JSON fallback: one file holding a key/value map and list map
// ---------------------------------------------------------------------------
const DATA_DIR = process.env.VERCEL ? path.join("/tmp", "versal-data") : path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "versal-store.json");
type LocalStore = { kv: Record<string, unknown>; lists: Record<string, unknown[]>; counters: Record<string, number> };
let localCache: LocalStore | null = null;
let writeChain: Promise<void> = Promise.resolve();

async function loadLocal(): Promise<LocalStore> {
  if (localCache) return localCache;
  try {
    localCache = JSON.parse(await fs.readFile(FILE, "utf-8")) as LocalStore;
  } catch {
    localCache = { kv: {}, lists: {}, counters: {} };
  }
  localCache.kv ||= {};
  localCache.lists ||= {};
  localCache.counters ||= {};
  return localCache;
}

function persistLocal() {
  writeChain = writeChain.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(localCache, null, 2), "utf-8");
  });
  return writeChain;
}

// ---------------------------------------------------------------------------
// Public primitives
// ---------------------------------------------------------------------------
export async function kvGet<T>(key: string): Promise<T | null> {
  if (redis) return ((await redis.get<T>(key)) ?? null) as T | null;
  const s = await loadLocal();
  return (s.kv[key] as T) ?? null;
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  if (redis) {
    await redis.set(key, value);
    return;
  }
  const s = await loadLocal();
  s.kv[key] = value;
  await persistLocal();
}

export async function kvDel(key: string): Promise<void> {
  if (redis) {
    await redis.del(key);
    return;
  }
  const s = await loadLocal();
  delete s.kv[key];
  await persistLocal();
}

/** Push to the front of a list (newest first). */
export async function listPush<T>(key: string, value: T): Promise<void> {
  if (redis) {
    await redis.lpush(key, value);
    return;
  }
  const s = await loadLocal();
  (s.lists[key] ||= []).unshift(value);
  await persistLocal();
}

export async function listRange<T>(key: string, start = 0, stop = -1): Promise<T[]> {
  if (redis) return (await redis.lrange<T>(key, start, stop)) as T[];
  const s = await loadLocal();
  const list = (s.lists[key] || []) as T[];
  return stop === -1 ? list.slice(start) : list.slice(start, stop + 1);
}

export async function incr(key: string): Promise<number> {
  if (redis) return await redis.incr(key);
  const s = await loadLocal();
  s.counters[key] = (s.counters[key] || 0) + 1;
  await persistLocal();
  return s.counters[key];
}
