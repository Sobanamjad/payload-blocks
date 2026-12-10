import { randomUUID } from 'node:crypto'
import type { Field, FieldHook } from 'payload'

/**
 * Stable, human-independent identity for a document.
 * Used to match records between the staging and production databases
 * during data sync, so renaming a record updates it instead of duplicating it.
 *
 * - Existing value is always kept (never regenerated on update)
 * - New documents (and duplicates) get a fresh random UUID
 */
const ensureSyncId: FieldHook = ({ value, previousValue }) => {
  return value || previousValue || randomUUID()
}

export const syncIdField: Field = {
  name: 'syncId',
  type: 'text',
  unique: true,
  index: true,
  label: 'Sync ID',
  admin: {
    hidden: true,
    readOnly: true,
    description: 'Stable ID used to match this record across environments. Managed by the sync scripts.',
  },
  hooks: {
    beforeChange: [ensureSyncId],
    // Duplicating a document must NOT copy the syncId — a new one is generated on save
    beforeDuplicate: [() => undefined],
  },
}
