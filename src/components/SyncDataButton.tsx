'use client'

import { useState } from 'react'

export default function SyncDataButton() {
  const [selectedCollection, setSelectedCollection] = useState('')
  const [isSyncing, setIsSyncing] = useState(false)
  const [message, setMessage] = useState('')

  const collections = [
    { slug: 'users', label: 'Users' },
    { slug: 'media', label: 'Media' },
    { slug: 'pages', label: 'Pages' },
    { slug: 'products', label: 'Products' },
    { slug: 'categories', label: 'Categories' },
    { slug: 'tags', label: 'Tags' },
    { slug: 'brands', label: 'Brands' },
  ]

  const handleSync = async () => {
    if (!selectedCollection) {
      setMessage('Please select a collection')
      return
    }

    setIsSyncing(true)
    setMessage('')

    try {
      const response = await fetch('/api/sync-data', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ collection: selectedCollection }),
      })

      const data = await response.json()

      if (response.ok) {
        setMessage(`✅ ${data.message}`)
      } else {
        setMessage(`❌ ${data.error}`)
      }
    } catch (_error) {
      setMessage('❌ Failed to sync data')
    } finally {
      setIsSyncing(false)
    }
  }

  return (
    <div style={{ padding: '20px', background: '#1a1a1a', borderRadius: '8px', marginBottom: '20px' }}>
      <h3 style={{ color: '#fff', marginBottom: '15px' }}>Sync Data to Production</h3>
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        <select
          value={selectedCollection}
          onChange={(e) => setSelectedCollection(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: '4px',
            border: '1px solid #333',
            background: '#2a2a2a',
            color: '#fff',
            minWidth: '200px',
          }}
        >
          <option value="">Select Collection</option>
          {collections.map((col) => (
            <option key={col.slug} value={col.slug}>
              {col.label}
            </option>
          ))}
        </select>
        <button
          onClick={handleSync}
          disabled={isSyncing || !selectedCollection}
          style={{
            padding: '8px 16px',
            background: selectedCollection ? '#3b82f6' : '#333',
            color: '#fff',
            border: 'none',
            borderRadius: '4px',
            cursor: selectedCollection && !isSyncing ? 'pointer' : 'not-allowed',
          }}
        >
          {isSyncing ? 'Syncing...' : 'Sync Data'}
        </button>
      </div>
      {message && (
        <div
          style={{
            marginTop: '10px',
            padding: '8px',
            borderRadius: '4px',
            background: message.startsWith('✅') ? '#22c55e20' : '#ef444420',
            color: message.startsWith('✅') ? '#22c55e' : '#ef4444',
          }}
        >
          {message}
        </div>
      )}
    </div>
  )
}
