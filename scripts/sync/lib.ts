import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Field, Payload } from 'payload'

export const DATA_DIR = path.resolve(process.cwd(), 'data/sync')

/** Fields that carry data but must never be exported (DB-managed) */
const STRIPPED_KEYS = new Set(['id', 'createdAt', 'updatedAt'])

export interface SyncedCollection {
  slug: string
  fields: Field[]
}

interface CollectionWithCustom {
  slug: string
  auth?: unknown
  upload?: unknown
  dbName?: string
  fields?: Field[]
  custom?: Record<string, unknown>
}

/**
 * Every collection flagged with `custom: { sync: true }` is synced.
 * A collection opts in with exactly two lines in its config:
 *
 *   custom: { sync: true },
 *   fields: [syncIdField, ...],
 *
 * No script edits are ever required for new collections.
 */
export function getSyncedCollections(payload: Payload): SyncedCollection[] {
  const synced: SyncedCollection[] = []

  for (const collection of payload.config.collections) {
    const c = collection as CollectionWithCustom
    if (!c.custom?.sync) continue

    if (c.auth) {
      throw new Error(
        `Collection "${c.slug}" is an auth collection and must not be flagged with custom.sync: true.`,
      )
    }
    if (c.upload) {
      throw new Error(
        `Collection "${c.slug}" is an upload collection and must not be flagged with custom.sync: true.`,
      )
    }

    const hasSyncId = (c.fields ?? []).some(
      (f) => 'name' in f && (f as { name?: string }).name === 'syncId',
    )
    if (!hasSyncId) {
      throw new Error(
        `Collection "${c.slug}" has custom.sync: true but is missing the syncIdField. Add "syncIdField" as its first field.`,
      )
    }

    synced.push({ slug: c.slug, fields: c.fields ?? [] })
  }

  if (synced.length === 0) {
    throw new Error('No collections are flagged for sync (custom: { sync: true }).')
  }

  return synced
}

/** Default physical table name for a collection under the Postgres adapter. */
export function tableNameFor(payload: Payload, slug: string): string {
  const collection = payload.config.collections.find((c) => c.slug === slug) as
    { dbName?: string } | undefined
  return collection?.dbName || slug
}

/**
 * Make sure the syncId column + unique index exist in the database.
 * Idempotent, safe to run on every export/import.
 */
export async function ensureSyncIdSchema(
  payload: Payload,
  synced: SyncedCollection[],
): Promise<void> {
  for (const { slug } of synced) {
    const table = tableNameFor(payload, slug)
    await payload.db.pool.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS sync_id text`)
    await payload.db.pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "${table}_sync_id_idx" ON "${table}" (sync_id)`,
    )
  }
}

/** Untyped Local API accessor — sync scripts work with dynamic collection slugs. */
type LocalAPI = {
  find(options: {
    collection: string
    depth?: number
    limit?: number
    pagination?: boolean
  }): Promise<{ docs: Record<string, unknown>[] }>
  update(options: {
    collection: string
    id: number
    data: Record<string, unknown>
    context?: Record<string, unknown>
  }): Promise<unknown>
  create(options: {
    collection: string
    data: Record<string, unknown>
    context?: Record<string, unknown>
  }): Promise<Record<string, unknown>>
}

export function localApi(payload: Payload): LocalAPI {
  return payload as unknown as LocalAPI
}

/** Load every doc of a synced collection. */
export async function loadAllDocs(
  payload: Payload,
  slug: string,
): Promise<Record<string, unknown>[]> {
  const result = await localApi(payload).find({
    collection: slug,
    depth: 0,
    limit: 0,
    pagination: false,
  })
  return result.docs
}

/**
 * Assign a syncId to any document missing one.
 * Uses the same beforeChange hook path, so hooks stay consistent.
 */
export async function backfillSyncIds(
  payload: Payload,
  slug: string,
  docs: Record<string, unknown>[],
): Promise<number> {
  let backfilled = 0
  for (const doc of docs) {
    if (doc.syncId) continue
    await localApi(payload).update({
      collection: slug,
      id: doc.id as number,
      data: { syncId: randomUUID() },
      context: { isSync: true },
    })
    backfilled++
  }
  return backfilled
}

export interface MissingRef {
  /** slug of the collection the reference points to */
  slug: string
  /** the syncId that could not be resolved (import) or the source doc id (export) */
  ref: string
}

export interface WalkContext {
  /** is the target collection part of the sync? */
  isSynced: (slug: string) => boolean
  /** convert a stored relationship value (doc id on export, syncId on import) to its counterpart */
  resolve: (slug: string, value: unknown) => unknown
}

export interface WalkResult {
  data: Record<string, unknown>
  missing: MissingRef[]
}

interface RelationshipLikeField {
  type: 'relationship' | 'upload'
  name: string
  hasMany?: boolean
  relationTo: string | string[]
}

interface TabLike {
  name?: string
  fields: Field[]
}

interface BlockLike {
  slug: string
  fields: Field[]
}

interface ArrayLikeField {
  type: 'array' | 'blocks'
  name: string
  fields?: Field[]
  blocks?: BlockLike[]
}

interface GroupLikeField {
  type: 'group' | 'collapsible'
  name?: string
  fields: Field[]
}

interface NamedField {
  name: string
  [key: string]: unknown
}

function isNamedField(field: Field): field is Field & NamedField {
  return 'name' in field && typeof (field as NamedField).name === 'string'
}

/**
 * Walk the full field tree (rows, collapsibles, named/unnamed tabs and groups,
 * arrays, blocks) and:
 *
 * - copy plain data fields, stripping id/createdAt/updatedAt
 * - convert every relationship/upload value through ctx.resolve
 * - drop relations pointing at collections that are not synced
 * - collect references that could not be resolved (deferred to a later pass)
 *
 * Array/block row ids are dropped automatically because output is rebuilt
 * from the field definitions.
 */
export function walkFields(
  fields: Field[],
  data: Record<string, unknown> | undefined,
  ctx: WalkContext,
): WalkResult {
  const out: Record<string, unknown> = {}
  const missing: MissingRef[] = []

  if (!data) return { data: out, missing }

  for (const field of fields) {
    switch (field.type) {
      case 'tabs': {
        const tabs = (field as unknown as { tabs: TabLike[] }).tabs
        for (const tab of tabs) {
          if (tab.name) {
            out[tab.name] = walkFields(
              tab.fields,
              data[tab.name] as Record<string, unknown>,
              ctx,
            ).data
          } else {
            Object.assign(out, walkFields(tab.fields, data, ctx).data)
          }
        }
        break
      }

      case 'collapsible': {
        Object.assign(out, walkFields((field as unknown as GroupLikeField).fields, data, ctx).data)
        break
      }

      case 'group': {
        const group = field as unknown as GroupLikeField
        if (group.name) {
          out[group.name] = walkFields(
            group.fields,
            data[group.name] as Record<string, unknown>,
            ctx,
          ).data
        } else {
          Object.assign(out, walkFields(group.fields, data, ctx).data)
        }
        break
      }

      case 'array': {
        const arrayField = field as unknown as ArrayLikeField
        const rows = data[arrayField.name]
        if (Array.isArray(rows)) {
          out[arrayField.name] = rows.map(
            (row) => walkFields(arrayField.fields ?? [], row as Record<string, unknown>, ctx).data,
          )
        }
        break
      }

      case 'blocks': {
        const blocksField = field as unknown as ArrayLikeField
        const rows = data[blocksField.name]
        if (Array.isArray(rows)) {
          const blockBySlug = new Map((blocksField.blocks ?? []).map((b) => [b.slug, b]))
          out[blocksField.name] = rows.map((row) => {
            const typed = row as Record<string, unknown>
            const block = blockBySlug.get(String(typed.blockType))
            if (!block) return null
            const walked = walkFields(block.fields ?? [], typed, ctx).data
            const result: Record<string, unknown> = { blockType: typed.blockType, ...walked }
            if (typed.blockName) result.blockName = typed.blockName
            return result
          })
        }
        break
      }

      case 'relationship':
      case 'upload': {
        const rel = field as unknown as RelationshipLikeField
        const raw = data[rel.name]
        if (raw === null || raw === undefined) {
          out[rel.name] = null
          break
        }

        if (typeof rel.relationTo === 'string') {
          if (!ctx.isSynced(rel.relationTo)) break // drop: target not synced
          const values = rel.hasMany ? (Array.isArray(raw) ? raw : [raw]) : [raw]
          const converted: unknown[] = []
          for (const value of values) {
            const resolved = ctx.resolve(rel.relationTo, value)
            if (resolved === undefined) {
              missing.push({ slug: rel.relationTo, ref: String(value) })
            } else {
              converted.push(resolved)
            }
          }
          if (converted.length > 0) {
            out[rel.name] = rel.hasMany ? converted : converted[0]
          }
        } else {
          // polymorphic relation
          const items = Array.isArray(raw) ? raw : [raw]
          const converted: { relationTo: string; value: unknown }[] = []
          for (const item of items) {
            const typed = item as { relationTo?: string; value?: unknown }
            if (!typed?.relationTo) continue
            if (!ctx.isSynced(typed.relationTo)) continue // drop this target
            const resolved = ctx.resolve(typed.relationTo, typed.value)
            if (resolved === undefined) {
              missing.push({ slug: typed.relationTo, ref: String(typed.value) })
            } else {
              converted.push({ relationTo: typed.relationTo, value: resolved })
            }
          }
          if (converted.length > 0) {
            out[rel.name] = Array.isArray(raw) ? converted : converted[0]
          }
        }
        break
      }

      case 'join': {
        // joins are derived data — never exported
        break
      }

      default: {
        if (isNamedField(field) && !STRIPPED_KEYS.has(field.name)) {
          out[field.name] = data[field.name]
        }
        break
      }
    }
  }

  return { data: out, missing }
}

/** Read all export files from data/sync, keyed by slug. */
export function readExportFiles(
  slugs: string[],
): Map<string, { syncId: string; data: Record<string, unknown> }[]> {
  const result = new Map<string, { syncId: string; data: Record<string, unknown> }[]>()
  for (const slug of slugs) {
    const file = path.join(DATA_DIR, `${slug}.json`)
    if (!fs.existsSync(file)) {
      result.set(slug, [])
      continue
    }
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as {
      syncId: string
      data: Record<string, unknown>
    }[]
    result.set(slug, parsed)
  }
  return result
}

/** Assert the guard env is correct and the DATABASE_URL matches it. */
export function assertEnvironment(expectedEnv: 'staging' | 'production'): void {
  if (process.env.SYNC_ENV !== expectedEnv) {
    console.error(
      `❌ SYNC_ENV is "${process.env.SYNC_ENV ?? 'unset'}" but this script must run with SYNC_ENV=${expectedEnv}.`,
    )
    console.error('   Use: pnpm run sync:export (staging) / pnpm run sync:import (production)')
    process.exit(1)
  }
  const dbUrl = process.env.DATABASE_URL ?? ''
  const expectedDb = expectedEnv === 'staging' ? 'blocks_staging' : 'blocks_production'
  if (!dbUrl.includes(expectedDb)) {
    console.error(
      `❌ DATABASE_URL does not point at ${expectedDb} (got: ${dbUrl || 'unset'}). Aborting to protect the wrong database.`,
    )
    process.exit(1)
  }
}
