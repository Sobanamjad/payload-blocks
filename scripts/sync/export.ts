import fs from 'node:fs'
import path from 'node:path'
import { getPayload } from 'payload'
import config from '@payload-config'
import {
  DATA_DIR,
  assertEnvironment,
  backfillSyncIds,
  ensureSyncIdSchema,
  getSyncedCollections,
  loadAllDocs,
  walkFields,
} from './lib.js'

/**
 * Export all synced collections from the STAGING database into data/sync/<slug>.json.
 * Records are matched by syncId, sorted for clean git diffs.
 */
async function main(): Promise<void> {
  assertEnvironment('staging')

  const payload = await getPayload({ config })
  const synced = getSyncedCollections(payload)
  await ensureSyncIdSchema(payload, synced)

  const syncedSlugs = new Set(synced.map((c) => c.slug))
  // staging doc id -> syncId, per collection
  const idToSyncId = new Map<string, Map<string, string>>()
  // backfilled docs are re-loaded, keep final docs per slug
  const docsBySlug = new Map<string, Record<string, unknown>[]>()

  for (const { slug } of synced) {
    const initial = await loadAllDocs(payload, slug)
    const backfilled = await backfillSyncIds(payload, slug, initial)
    if (backfilled > 0) {
      console.log(`   ↺ ${slug}: backfilled syncId on ${backfilled} doc(s)`)
    }
    const docs = backfilled > 0 ? await loadAllDocs(payload, slug) : initial
    docsBySlug.set(slug, docs)

    const map = new Map<string, string>()
    for (const doc of docs) {
      if (!doc.syncId) {
        console.error(`❌ ${slug}: doc ${doc.id} still has no syncId after backfill`)
        process.exit(1)
      }
      map.set(String(doc.id), doc.syncId as string)
    }
    idToSyncId.set(slug, map)
  }

  const walkContext = {
    isSynced: (slug: string) => syncedSlugs.has(slug),
    resolve: (slug: string, value: unknown) => idToSyncId.get(slug)?.get(String(value)),
  }

  fs.mkdirSync(DATA_DIR, { recursive: true })

  // remove stale export files for collections no longer synced
  for (const entry of fs.readdirSync(DATA_DIR)) {
    if (entry.endsWith('.json')) {
      const slug = entry.replace(/\.json$/, '')
      if (!syncedSlugs.has(slug)) fs.rmSync(path.join(DATA_DIR, entry))
    }
  }

  for (const { slug, fields } of synced) {
    const docs = docsBySlug.get(slug) ?? []
    const records = docs
      .map((doc) => {
        const { data, missing } = walkFields(fields, doc, walkContext)
        for (const m of missing) {
          console.error(
            `❌ ${slug}/${doc.id}: relation to synced collection "${m.slug}" (doc ${m.ref}) could not be resolved — the referenced document is missing a syncId.`,
          )
        }
        if (missing.length > 0) {
          process.exit(1)
        }
        return {
          syncId: doc.syncId as string,
          data: {
            ...data,
            syncId: doc.syncId,
          },
        }
      })
      .sort((a, b) => (a.syncId < b.syncId ? -1 : a.syncId > b.syncId ? 1 : 0))

    const file = path.join(DATA_DIR, `${slug}.json`)
    fs.writeFileSync(file, `${JSON.stringify(records, null, 2)}\n`)
    console.log(`📦 ${slug}: exported ${records.length} record(s) → ${path.relative(process.cwd(), file)}`)
  }

  await payload.destroy()
  console.log('✅ Export complete')
}

main().catch((error) => {
  console.error('❌ Export failed:')
  console.error(error)
  process.exit(1)
})
