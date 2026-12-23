/**
 * The artifact's database (claude.use('db')). Docs: settings/player,
 * clips/<id>, swings/<id>[-fix], judgements/<id>[-fix].
 */
interface Snap { exists: boolean; data: () => unknown }
interface Doc {
  get: () => Promise<Snap>
  set: (value: object) => Promise<unknown>
  onSnapshot: (next: (s: Snap) => void, error?: (e: unknown) => void) => () => void
}
export interface Db { doc: (path: string) => Doc }

declare global {
  interface Window { claude?: { use: (name: 'db') => Promise<Db | null> } }
}

export async function openDb(): Promise<Db | null> {
  return (await window.claude?.use('db')) ?? null
}

export function watch<T>(db: Db, path: string, next: (value: T | null) => void, error: () => void) {
  return db.doc(path).onSnapshot((s) => next(s.exists ? (s.data() as T) : null), error)
}

const queue = new Map<string, Promise<unknown>>()

/** Merge fields into a document, one write at a time per document. */
export function save(db: Db, path: string, fields: object): Promise<unknown> {
  const run = async () => {
    const snap = await db.doc(path).get()
    await db.doc(path).set({ ...(snap.exists ? (snap.data() as object) : {}), ...fields })
  }
  const next = (queue.get(path) ?? Promise.resolve()).catch(() => {}).then(run)
  queue.set(path, next)
  return next
}
