import { getPayload } from 'payload'
import config from '@payload-config'
import {
  assertEnvironment,
  backfillSyncIds,
  ensureSyncIdSchema,
  getSyncedCollections,
  loadAllDocs,
  localApi,
  readExportFiles,
  walkFields,
} from './lib.js'

interface PendingRecord {
  slug: string
  syncId: string
  data: Record<string, unknown>
  /** number of unresolved relations seen in the previous pass */
  prevMissing: number
}

/**
 * Import data/sync/*.json into the PRODUCTION database.
 * - matched by syncId: existing records are updated, new ones created
 * - relations are converted from syncIds back to production ids
 * - circular/self references resolved over multiple passes
 * - records are never deleted
 */
async function main(): Promise<void> {
  assertEnvironment('production')

  const payload = await getPayload({ config })
  const synced = getSyncedCollections(payload)
  await ensureSyncIdSchema(payload, synced)

  const syncedSlugs = new Set(synced.map((c) => c.slug))
  const fieldsBySlug = new Map(synced.map((c) => [c.slug, c.fields]))

  // Backfill syncIds on existing production docs, then build syncId -> production id maps
  const syncIdToId = new Map<string, Map<string, number>>()
  for (const { slug } of synced) {
    const initial = await loadAllDocs(payload, slug)
    const backfilled = await backfillSyncIds(payload, slug, initial)
    if (backfilled > 0) {
      console.log(`   ↺ ${slug}: backfilled syncId on ${backfilled} existing production doc(s)`)
    }
    const docs = backfilled > 0 ? await loadAllDocs(payload, slug) : initial
    const map = new Map<string, number>()
    for (const doc of docs) {
      if (doc.syncId) map.set(doc.syncId as string, doc.id as number)
    }
    syncIdToId.set(slug, map)
  }

  const exports = readExportFiles(synced.map((c) => c.slug))

  const created = new Map<string, number>()
  const updated = new Map<string, number>()

  let pending: PendingRecord[] = []
  for (const { slug } of synced) {
    for (const record of exports.get(slug) ?? []) {
      pending.push({
        slug,
        syncId: record.syncId,
        data: record.data,
        prevMissing: Infinity,
      })
    }
  }

  const makeContext = () => ({
    isSynced: (slug: string) => syncedSlugs.has(slug),
    resolve: (slug: string, value: unknown) => {
      // value is the exported syncId; production ids are numbers
      const id = syncIdToId.get(slug)?.get(String(value))
      return id
    },
  })

  let pass = 0
  while (pending.length > 0) {
    pass++
    const stillPending: PendingRecord[] = []
    let savedThisPass = 0

    for (const record of pending) {
      const fields = fieldsBySlug.get(record.slug) ?? []
      const { data, missing } = walkFields(fields, record.data, makeContext())

      // Only re-save when progress was made (fewer missing refs) or on first pass
      const madeProgress = missing.length < record.prevMissing
      if (!madeProgress && record.prevMissing !== Infinity) {
        stillPending.push(record)
        continue
      }

      const existingId = syncIdToId.get(record.slug)?.get(record.syncId)

      const dataWithSyncId: Record<string, unknown> = { ...data, syncId: record.syncId }

      if (existingId) {
        await localApi(payload).update({
          collection: record.slug,
          id: existingId,
          data: dataWithSyncId,
          context: { isSync: true },
        })
        if (missing.length === 0) {
          updated.set(record.slug, (updated.get(record.slug) ?? 0) + 1)
        }
      } else {
        const createdDoc = await localApi(payload).create({
          collection: record.slug,
          data: dataWithSyncId,
          context: { isSync: true },
        })
        syncIdToId.get(record.slug)?.set(record.syncId, createdDoc.id as number)
        if (missing.length === 0) {
          created.set(record.slug, (created.get(record.slug) ?? 0) + 1)
        }
      }
      savedThisPass++

      record.prevMissing = missing.length
      if (missing.length > 0) {
        stillPending.push(record)
      }
    }

    if (stillPending.length > 0 && savedThisPass === 0) {
      console.error('❌ Import cannot make progress. Unresolved references:')
      for (const record of stillPending) {
        const fields = fieldsBySlug.get(record.slug) ?? []
        const { missing } = walkFields(fields, record.data, makeContext())
        for (const m of missing) {
          console.error(
            `   ${record.slug}/${record.syncId} needs ${m.slug} with syncId "${m.ref}", which does not exist in the export or the production database.`,
          )
        }
      }
      process.exit(1)
    }

    pending = stillPending
  }

  for (const { slug } of synced) {
    const c = created.get(slug) ?? 0
    const u = updated.get(slug) ?? 0
    console.log(`📥 ${slug}: ${c} created, ${u} updated`)
  }

  await payload.destroy()
  console.log('✅ Import complete')
}

main().catch((error) => {
  console.error('❌ Import failed:')
  console.error(error)
  process.exit(1)
})
