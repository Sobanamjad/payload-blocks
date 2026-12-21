import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import type { Payload } from 'payload'

// Production database URL (Neon)
const PRODUCTION_DB_URL = 'postgresql://neondb_owner:npg_BC8w1XsIavhL@ep-delicate-queen-bndqud7r-pooler.c-10.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { collection } = body

    if (!collection) {
      return NextResponse.json({ error: 'Collection is required' }, { status: 400 })
    }

    // Get data from current database (staging)
    const payload = await getPayload({ config })
    const currentData = await payload.find({
      collection: collection as keyof Payload['collections'],
      limit: 1000,
      depth: 0,
    })

    console.log(`[Sync Debug] Found ${currentData.docs?.length || 0} records in ${collection}`)

    if (!currentData.docs || currentData.docs.length === 0) {
      return NextResponse.json({ message: 'No data found to sync' }, { status: 200 })
    }

    // Temporarily override DATABASE_URL for production sync
    const originalDbUrl = process.env.DATABASE_URL
    process.env.DATABASE_URL = PRODUCTION_DB_URL

    let syncedCount = 0
    let skippedCount = 0
    const errors: string[] = []

    try {
      console.log('[Sync Debug] Connecting to production database...')

      // Create production payload instance with new DATABASE_URL
      const productionPayload = await getPayload({ config })

      console.log('[Sync Debug] Production payload connected')

      // Sync each record to production
      for (const doc of currentData.docs) {
        try {
          const docData = doc as unknown as Record<string, unknown>
          console.log(`[Sync Debug] Syncing record: ${(doc as unknown as Record<string, unknown>).slug || (doc as unknown as Record<string, unknown>).id}`)

          // Check if record already exists in production by slug (if available)
          const existing = await productionPayload.find({
            collection: collection as keyof Payload['collections'],
            where: docData.slug ? { slug: { equals: docData.slug as string } } : undefined,
            limit: 1,
          })

          if (existing.docs && existing.docs.length > 0) {
            // Update existing record
            await productionPayload.update({
              collection: collection as keyof Payload['collections'],
              id: existing.docs[0].id,
              data: {
                ...docData,
                id: undefined, // Don't update ID
                createdAt: undefined, // Preserve original creation time
              },
            })
            syncedCount++
            console.log(`[Sync Debug] Updated record ${(doc as unknown as Record<string, unknown>).slug}`)
          } else {
            // Create new record
            await productionPayload.create({
              collection: collection as keyof Payload['collections'],
              data: {
                ...docData,
                id: undefined, // Let production assign new ID
              },
            })
            syncedCount++
            console.log(`[Sync Debug] Created record ${(doc as unknown as Record<string, unknown>).slug}`)
          }
        } catch (error) {
          skippedCount++
          const errorMsg = `Failed to sync record ${(doc as unknown as Record<string, unknown>).id || (doc as unknown as Record<string, unknown>).slug}: ${error instanceof Error ? error.message : 'Unknown error'}`
          console.error(`[Sync Debug] ${errorMsg}`)
          errors.push(errorMsg)
        }
      }

      console.log(`[Sync Debug] Sync complete: ${syncedCount} synced, ${skippedCount} skipped`)
    } finally {
      // Restore original DATABASE_URL
      process.env.DATABASE_URL = originalDbUrl
    }

    return NextResponse.json({
      success: true,
      message: `Synced ${syncedCount} records from ${collection} to production`,
      synced: syncedCount,
      skipped: skippedCount,
      errors: errors.length > 0 ? errors : undefined,
      collection,
    })
  } catch (error) {
    console.error('Sync error:', error)
    return NextResponse.json(
      { error: 'Failed to sync data', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
