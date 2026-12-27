import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { openCloud, sent, type CloudDb } from './cloud'
import { db, deleteResults, logDrillScores, rateSwing, saveSetting, saveSwing, type SwingReview } from './db'
import { sync } from './sync'

/** A page database in memory. `cached` answers as a copy from an earlier visit does. */
function fake(cached = false) {
  const docs = new Map<string, object>()
  const cloud: CloudDb = {
    doc: (path) => ({ set: async (v) => { docs.set(path, v) }, delete: async () => { docs.delete(path) } }),
    collection: (name) => ({
      get: async () => ({
        docs: cached ? [] : [...docs].filter(([p]) => p.startsWith(`${name}/`)).map(([p, v]) => ({ id: p.split('/')[1], data: () => Object.freeze(v) })),
        metadata: { fromCache: cached },
      }),
    }),
  }
  return { docs, cloud, open: () => openCloud({ use: async () => cloud }) }
}
const wipe = () => Promise.all([db.drillResults.clear(), db.swings.clear(), db.settings.clear()])
const review = { id: 's1', at: 5, updatedAt: 5, ratings: {}, noReplay: undefined } as unknown as SwingReview

beforeEach(async () => {
  await openCloud(undefined)
  await wipe()
})

describe('the copy in the page database', () => {
  it('brings everything back after the browser forgets', async () => {
    const f = fake()
    await f.open()
    await logDrillScores('drive-streak', { forehand: 7, backhand: 4 }, 100)
    await saveSetting('heightCm', 180)
    await saveSwing(review)
    await rateSwing('s1', { rating: ['prep-late', 'wrong'] })
    await sent()
    await wipe()
    await sync(f.cloud)
    expect((await db.drillResults.toArray()).map((r) => r.score).sort()).toEqual([4, 7])
    expect((await db.settings.get('heightCm'))?.value).toBe(180)
    expect((await db.swings.get('s1'))?.ratings).toEqual({ 'prep-late': 'wrong' })
    await sync(f.cloud)
    expect(await db.drillResults.count()).toBe(2)
  })

  it('sends what was logged while there was no connection', async () => {
    await logDrillScores('drive-streak', { forehand: 7 }, 100)
    await saveSwing(review)
    const f = fake()
    await f.open()
    await sync(f.cloud)
    await sent()
    expect([...f.docs.keys()].sort()).toEqual(['drillResults/100-drive-streak-forehand', 'swings/s1'])
  })

  it('takes a deleted score out of both', async () => {
    const f = fake()
    await f.open()
    await deleteResults((await logDrillScores('drive-streak', { forehand: 7 }, 100)) as number[])
    await sent()
    expect(f.docs.size).toBe(0)
  })

  it('neither deletes nor sends anything on an old, empty copy', async () => {
    await logDrillScores('drive-streak', { forehand: 7 }, 100)
    const f = fake(true)
    await f.open()
    await sync(f.cloud)
    await sent()
    expect(await db.drillResults.count()).toBe(1)
    expect(f.docs.size).toBe(0)
  })
})
