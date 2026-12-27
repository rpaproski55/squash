/** At start: brings this device and the page's database level, both ways. */
import { openCloud, send, type CloudDb } from './cloud'
import { db, scoreKey, type DrillResult, type Setting, type SwingReview } from './db'

/** The settings worth having on every device. */
const SHARED = ['level', 'heightCm']

async function read<T>(cloud: CloudDb, name: string) {
  const { docs, metadata } = await cloud.collection(name).get()
  return { rows: docs.map((d) => ({ ...(d.data() as T) })), whole: !metadata.fromCache }
}

export async function sync(cloud: CloudDb) {
  const scores = await read<DrillResult>(cloud, 'drillResults')
  const there = new Set(scores.rows.map(scoreKey))
  await db.transaction('rw', db.drillResults, async () => {
    const here = new Set((await db.drillResults.toArray()).map(scoreKey))
    await db.drillResults.bulkAdd(scores.rows.filter((r) => !here.has(scoreKey(r))).map(({ id: _, ...row }) => row))
  })

  const swings = await read<SwingReview>(cloud, 'swings')
  const stamps = new Map(swings.rows.map((r) => [r.id, r.updatedAt]))
  await db.transaction('rw', db.swings, async () => {
    const here = new Map((await db.swings.toArray()).map((r) => [r.id, r.updatedAt]))
    await db.swings.bulkPut(swings.rows.filter((r) => r.updatedAt > (here.get(r.id) ?? 0)))
  })

  const settings = await read<Setting>(cloud, 'settings')
  for (const row of settings.rows) if (SHARED.includes(row.key) && !(await db.settings.get(row.key))) await db.settings.put(row)

  // an old copy of the database says nothing about what is missing from it
  if (scores.whole) for (const r of await db.drillResults.toArray()) if (!there.has(scoreKey(r))) send('drillResults', scoreKey(r), r)
  if (swings.whole) for (const r of await db.swings.toArray()) if (r.updatedAt > (stamps.get(r.id) ?? 0)) send('swings', r.id, r)
  if (settings.whole) for (const r of await db.settings.bulkGet(SHARED)) if (r && !settings.rows.some((s) => s.key === r.key)) send('settings', r.key, r)
}

export async function startSync() {
  const cloud = await openCloud()
  if (cloud) await sync(cloud).catch((e: unknown) => console.warn('Not synced:', e))
}
