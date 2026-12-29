import { openDB, type IDBPDatabase } from 'idb'
import type { Backup } from './types'

export const STORES = ['kv', 'sessions', 'cardio', 'measures', 'photos', 'foods', 'meals', 'routines', 'overrides'] as const
export type Store = (typeof STORES)[number]
const KEY: Partial<Record<Store, string>> = { kv: 'k', overrides: 'date' }

let handle: Promise<IDBPDatabase> | null = null
export const db = () => (handle ??= openDB('forja', 1, {
  upgrade(d) { for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: KEY[s] ?? 'id' }) },
  blocking() { void handle?.then((d) => d.close()); handle = null },
  terminated() { handle = null },
}))

export const all = async <T>(s: Store): Promise<T[]> => (await db()).getAll(s)
export const get = async <T>(s: Store, k: string): Promise<T | undefined> => (await db()).get(s, k)
// structuredClone falha em proxies; JSON não serve para Blob. Os registros são objetos simples.
export const put = async (s: Store, v: unknown) => { await (await db()).put(s, v) }
export const del = async (s: Store, k: string) => { await (await db()).delete(s, k) }
export const setKv = (k: string, v: unknown) => put('kv', { k, v })

// ── Backup ────────────────────────────────────────────────────────────────────
const toBase64 = async (b: Blob) => {
  const bytes = new Uint8Array(await b.arrayBuffer()); let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { type: b.type, data: btoa(s) }
}
const fromBase64 = (o: { type: string; data: string }) => new Blob([Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0))], { type: o.type })

export const exportAll = async (photos: boolean): Promise<Backup> => {
  const data: Record<string, unknown[]> = {}
  for (const s of STORES) {
    if (s === 'photos') {
      if (photos) data.photos = await Promise.all((await all<{ blob: Blob }>('photos')).map(async (p) => ({ ...p, blob: await toBase64(p.blob) })))
    } else data[s] = (await all<{ k?: string }>(s)).filter((r) => s !== 'kv' || r.k !== 'active')
  }
  return { app: 'forja', version: 1, exportedAt: new Date().toISOString(), data }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const DATE = /^\d{4}-\d{2}-\d{2}$/
/** Confere a estrutura inteira antes de tocar no banco. Lança erro com mensagem para a pessoa. */
export const validateBackup = (x: unknown): Backup => {
  if (!isObj(x) || x.app !== 'forja' || !isObj(x.data)) throw new Error('Este arquivo não é um backup do Forja.')
  if (x.version !== 1) throw new Error('Este backup é de uma versão mais nova do app. Atualize e tente de novo.')
  for (const [s, rows] of Object.entries(x.data)) {
    if (!(STORES as readonly string[]).includes(s) || !Array.isArray(rows)) throw new Error('O backup está danificado e não foi importado.')
    const key = KEY[s as Store] ?? 'id'
    for (const r of rows) {
      const ok = isObj(r) && typeof r[key] === 'string'
        && (r.date === undefined || DATE.test(String(r.date)))
        && (s !== 'sessions' || (Array.isArray(r.items) && r.items.every((i) => isObj(i) && typeof i.ex === 'string' && Array.isArray(i.sets)) && typeof r.start === 'number' && typeof r.end === 'number'))
        && (s !== 'routines' || Array.isArray(r.items))
        && (s !== 'photos' || (isObj(r.blob) && typeof r.blob.data === 'string' && /^image\/(jpeg|png|webp)$/.test(String(r.blob.type))))
      if (!ok) throw new Error('O backup está danificado e não foi importado.')
    }
  }
  return x as unknown as Backup
}

/** Importa em uma única transação: ou entra tudo, ou nada muda. */
export const importAll = async (b: Backup, mode: 'substituir' | 'juntar') => {
  const ready = Object.fromEntries(Object.entries(b.data).map(([s, rows]) =>
    [s, s === 'photos' ? (rows as { blob: { type: string; data: string } }[]).map((p) => ({ ...p, blob: fromBase64(p.blob) })) : rows]))
  const tx = (await db()).transaction([...STORES], 'readwrite')
  for (const s of STORES) {
    // Um backup sem fotos não apaga as fotos que já estão no aparelho.
    if (mode === 'substituir' && !(s === 'photos' && !ready.photos)) void tx.objectStore(s).clear()
    for (const r of ready[s] ?? []) if (!(mode === 'juntar' && s === 'kv')) void tx.objectStore(s).put(r)
  }
  await tx.done
}
export const wipe = async () => {
  const tx = (await db()).transaction([...STORES], 'readwrite')
  for (const s of STORES) void tx.objectStore(s).clear()
  await tx.done
}
