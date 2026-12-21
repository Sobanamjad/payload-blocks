import type { CollectionConfig } from 'payload'
import { syncIdField } from '../fields/syncId'

export const Tags: CollectionConfig = {
  slug: 'tags',
  custom: {
    sync: true,
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'createdAt'],
  },
  access: {
    read: () => true,
    create: () => true,
    update: () => true,
    delete: () => true,
  },
  fields: [
    syncIdField,
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'color',
      type: 'text',
      admin: {
        description: 'Hex color code (e.g., #FF5733)',
      },
    },
  ],
  timestamps: true,
}
