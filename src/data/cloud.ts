/**
 * Inside a Claude page the browser's own storage can disappear, so the page's
 * database keeps a copy. Screens only ever read Dexie. Elsewhere nothing here
 * does anything.
 */
export type Collection = 'drillResults' | 'settings' | 'swings' | 'swingLogs'

interface Snapshot { id: string; data(): unknown }
export interface CloudDb {
  doc(path: string): { set(value: object): Promise<unknown>; delete(): Promise<unknown> }
  collection(path: string): { get(): Promise<{ docs: Snapshot[]; metadata: { fromCache: boolean } }> }
}

/** Resolves null outside Claude. */
let opening: Promise<CloudDb | null> = Promise.resolve(null)
let queue: Promise<unknown> = Promise.resolve()

export function openCloud(claude = (globalThis as { claude?: { use(name: 'db'): Promise<CloudDb | null> } }).claude) {
  opening = claude ? claude.use('db').catch(() => null) : Promise.resolve(null)
  return opening
}

/** Copies one row, or removes it when null. A failed copy is made up for at the next start. */
export function send(collection: Collection, key: string, row: object | null) {
  // sent one at a time and in order; through JSON because undefined is not allowed
  queue = queue.then(async () => {
    const doc = (await opening)?.doc(`${collection}/${key}`)
    await (row ? doc?.set(JSON.parse(JSON.stringify(row)) as object) : doc?.delete())
  }).catch((e: unknown) => console.warn('Not copied:', e))
}
/** Resolves once everything sent so far has been tried. */
export const sent = () => queue
