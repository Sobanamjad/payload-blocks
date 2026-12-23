import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import type { SanitizedConfig } from 'payload'
import { postgresAdapter } from '@payloadcms/db-postgres'
import config from '@/payload.config'

export async function POST(req: NextRequest) {
  try {
    const staging = await getPayload({ config })

    const { user } = await staging.auth({ headers: req.headers })
    if (!(user as any)?.roles?.includes('admin')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { collection, selectedIds } = await req.json()

    if (!collection) {
      return NextResponse.json({ error: 'Collection is required' }, { status: 400 })
    }

    const url = process.env.PRODUCTION_DATABASE_URL
    if (!url) {
      return NextResponse.json({ error: 'PRODUCTION_DATABASE_URL missing' }, { status: 500 })
    }

    // alag key = alag connection
    const production = await getPayload({
      key: 'production',
      config: {
        ...(await config),
        db: postgresAdapter({ pool: { connectionString: url }, push: false }),
      } as SanitizedConfig,
    })

    // Fetch all records if no specific IDs provided, or fetch specific ones
    let docs
    if (selectedIds && selectedIds.length > 0) {
      docs = []
      for (const id of selectedIds) {
        const doc = await staging.findByID({
          collection,
          id: id as string,
          depth: 0,
        })
        if (doc) docs.push(doc)
      }
    } else {
      const result = await staging.find({ collection, limit: 1000, depth: 0 })
      docs = result.docs
    }

    let synced = 0
    const errors: string[] = []

    for (const doc of docs) {
      const { id, createdAt, updatedAt, logo, ...data } = doc as any
      try {
        // products mein slug nahi, is liye title se match
        const field = collection === 'products' ? 'title' : 'slug'
        if (!data[field]) throw new Error(`${field} missing`)

        // brand ki production wali ID lagayein
        if (collection === 'products' && data.brand) {
          const brand = (await staging.findByID({
            collection: 'brands',
            id: data.brand,
            depth: 0,
          })) as any
          const match = await production.find({
            collection: 'brands',
            where: { slug: { equals: brand.slug } },
            limit: 1,
          })
          if (!match.docs[0]) throw new Error('pehle Brands sync karein')
          data.brand = match.docs[0].id
        }

        const existing = await production.find({
          collection,
          where: { [field]: { equals: data[field] } },
          limit: 1,
        })

        if (existing.docs[0]) {
          await production.update({ collection, id: existing.docs[0].id, data })
        } else {
          await production.create({ collection, data })
        }
        synced++
      } catch (error) {
        errors.push(
          `${data.title || data.slug || id}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        )
      }
    }

    console.log('[Sync]', { collection, synced, errors })

    return NextResponse.json({
      success: errors.length === 0,
      message: `Synced ${synced}, failed ${errors.length} (${collection})`,
      errors,
    })
  } catch (error) {
    console.error('Sync error:', error)
    return NextResponse.json({ error: 'Failed to sync data' }, { status: 500 })
  }
}
