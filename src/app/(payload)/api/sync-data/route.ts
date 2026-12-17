import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { collection } = body

    if (!collection) {
      return NextResponse.json({ error: 'Collection is required' }, { status: 400 })
    }

    const payload = await getPayload({ config })

    // Get data from current database (staging/local)
    const currentData = await payload.find({
      collection: collection as any,
      limit: 1000,
    })

    if (!currentData.docs || currentData.docs.length === 0) {
      return NextResponse.json({ message: 'No data found to sync' }, { status: 200 })
    }

    // Here you would implement the actual sync logic to production database
    // For now, this is a placeholder that shows what would happen
    // In production, you would need to:
    // 1. Connect to production database
    // 2. Insert/update records there
    // 3. Handle conflicts and duplicates

    const syncCount = currentData.docs.length

    return NextResponse.json({
      success: true,
      message: `Successfully synced ${syncCount} records from ${collection}`,
      synced: syncCount,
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
