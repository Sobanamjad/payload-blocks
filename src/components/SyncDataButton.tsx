'use client'

import { useState, useEffect } from 'react'

interface Record {
  id: string | number
  [key: string]: any
}

export default function SyncDataButton() {
  const [selectedCollection, setSelectedCollection] = useState('')
  const [isSyncing, setIsSyncing] = useState(false)
  const [message, setMessage] = useState('')
  const [records, setRecords] = useState<Record[]>([])
  const [selectedRecords, setSelectedRecords] = useState<Set<string | number>>(new Set())
  const [isLoadingRecords, setIsLoadingRecords] = useState(false)

  const collections = [
    { slug: 'users', label: 'Users' },
    { slug: 'media', label: 'Media' },
    { slug: 'pages', label: 'Pages' },
    { slug: 'products', label: 'Products' },
    { slug: 'categories', label: 'Categories' },
    { slug: 'tags', label: 'Tags' },
    { slug: 'brands', label: 'Brands' },
  ]

  // Fetch records when collection is selected
  useEffect(() => {
    if (!selectedCollection) {
      setRecords([])
      setSelectedRecords(new Set())
      return
    }

    const fetchRecords = async () => {
      setIsLoadingRecords(true)
      try {
        const response = await fetch(`/api/${selectedCollection}?limit=100&depth=0`)
        const data = await response.json()
        setRecords(data.docs || [])
        setSelectedRecords(new Set())
      } catch (error) {
        setMessage('❌ Failed to fetch records')
      } finally {
        setIsLoadingRecords(false)
      }
    }

    fetchRecords()
  }, [selectedCollection])

  const handleRecordToggle = (id: string | number) => {
    const newSelected = new Set(selectedRecords)
    if (newSelected.has(id)) {
      newSelected.delete(id)
    } else {
      newSelected.add(id)
    }
    setSelectedRecords(newSelected)
  }

  const handleSelectAll = () => {
    if (selectedRecords.size === records.length) {
      setSelectedRecords(new Set())
    } else {
      setSelectedRecords(new Set(records.map(r => r.id)))
    }
  }

  const handleSync = async () => {
    if (!selectedCollection) {
      setMessage('Please select a collection')
      return
    }

    if (selectedRecords.size === 0) {
      setMessage('Please select at least one record')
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
        body: JSON.stringify({
          collection: selectedCollection,
          selectedIds: Array.from(selectedRecords),
        }),
      })

      const data = await response.json()

      if (response.ok) {
        setMessage(`✅ ${data.message}`)
        setSelectedRecords(new Set())
      } else {
        setMessage(`❌ ${data.error}`)
      }
    } catch (_error) {
      setMessage('❌ Failed to sync data')
    } finally {
      setIsSyncing(false)
    }
  }

  const getRecordLabel = (record: Record) => {
    // Try to find a meaningful label
    if (record.name) return record.name
    if (record.title) return record.title
    if (record.email) return record.email
    if (record.slug) return record.slug
    return `ID: ${record.id}`
  }

  return (
    <div style={{ padding: '20px', background: '#1a1a1a', borderRadius: '8px', marginBottom: '20px' }}>
      <h3 style={{ color: '#fff', marginBottom: '15px' }}>Sync Data to Production</h3>
      
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '15px' }}>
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
      </div>

      {isLoadingRecords && (
        <div style={{ color: '#888', marginTop: '10px' }}>Loading records...</div>
      )}

      {records.length > 0 && (
        <div style={{ marginTop: '15px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ color: '#fff' }}>
              Select Records ({selectedRecords.size} / {records.length})
            </span>
            <button
              onClick={handleSelectAll}
              style={{
                padding: '4px 8px',
                background: '#333',
                color: '#fff',
                border: '1px solid #444',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              {selectedRecords.size === records.length ? 'Deselect All' : 'Select All'}
            </button>
          </div>

          <div
            style={{
              maxHeight: '200px',
              overflowY: 'auto',
              background: '#2a2a2a',
              borderRadius: '4px',
              padding: '10px',
              border: '1px solid #333',
            }}
          >
            {records.map((record) => (
              <div
                key={record.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '8px',
                  borderBottom: '1px solid #333',
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedRecords.has(record.id)}
                  onChange={() => handleRecordToggle(record.id)}
                  style={{ marginRight: '10px' }}
                />
                <span style={{ color: '#fff', fontSize: '14px' }}>
                  {getRecordLabel(record)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={handleSync}
        disabled={isSyncing || !selectedCollection || selectedRecords.size === 0}
        style={{
          marginTop: '15px',
          padding: '8px 16px',
          background: selectedCollection && selectedRecords.size > 0 ? '#3b82f6' : '#333',
          color: '#fff',
          border: 'none',
          borderRadius: '4px',
          cursor: selectedCollection && selectedRecords.size > 0 && !isSyncing ? 'pointer' : 'not-allowed',
        }}
      >
        {isSyncing ? 'Syncing...' : `Sync Data (${selectedRecords.size} selected)`}
      </button>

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
