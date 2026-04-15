import React, { useState, useRef, useEffect } from 'react'
import { api } from '../../utils/api'
import styles from './PlaceSearch.module.css'

const TYPE_ICONS = {
  junction:'🔵', transport:'🚌', hospital:'🏥', building:'🏛',
  market:'🛒', sports:'⚽', gate:'🚪', library:'📚',
  canteen:'🍽', hostel:'🏠', research:'🔬', parking:'🅿',
  amenity:'📍', place:'📍', road:'🛣', default:'📍'
}

export default function PlaceSearch({ placeholder, value, onChange, city, accentColor='#63AAFF' }) {
  const [query, setQuery]     = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen]       = useState(false)
  const [focused, setFocused] = useState(false)
  const [searching, setSearching] = useState(false)
  const timer = useRef(null)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!focused) setQuery(value?.name || '')
  }, [value, focused])

  useEffect(() => {
    const h = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const search = async (q) => {
    if (!city) return
    setSearching(true)

    // Search local graph nodes first (instant)
    const nodeRes = await api.searchNodes(q, city.key).catch(() => [])

    // Also geocode real places (slightly slower)
    const geoRes  = await api.geocode(q, city.display).catch(() => [])

    // Merge: graph nodes first, then geocoded places
    const merged = [
      ...nodeRes.slice(0,6).map(r => ({
        id:   r.node_id,
        name: r.name,
        lat:  r.lat,
        lng:  r.lng,
        type: r.type || 'junction',
        source: 'graph'
      })),
      ...geoRes.slice(0,4).map(r => ({
        id:   null,
        name: r.name,
        full: r.full_address,
        lat:  r.lat,
        lng:  r.lng,
        type: r.type || 'place',
        source: 'geocode'
      }))
    ]
    setResults(merged)
    setOpen(merged.length > 0)
    setSearching(false)
  }

  const handleInput = (e) => {
    const q = e.target.value
    setQuery(q)
    clearTimeout(timer.current)

    if (q.length === 0) {
      // Show all nodes when empty
      if (city) {
        api.searchNodes('', city.key).then(res => {
          setResults(res.slice(0,12).map(r => ({
            id: r.node_id, name: r.name,
            lat: r.lat, lng: r.lng, type: r.type || 'junction', source: 'graph'
          })))
          setOpen(true)
        }).catch(() => {})
      }
      return
    }

    timer.current = setTimeout(() => search(q), 200)
  }

  const select = async (item) => {
    // If geocoded result without graph node ID, snap to nearest graph node
    if (!item.id && item.lat && city) {
      try {
        const nearest = await api.nearestNode(item.lat, item.lng, city.key)
        onChange({
          id:   nearest.node_id,
          name: item.name,
          lat:  nearest.lat,
          lng:  nearest.lng,
          snapped: true,
          snappedTo: nearest.node_name
        })
      } catch {
        onChange({ id: null, name: item.name, lat: item.lat, lng: item.lng })
      }
    } else {
      onChange({ id: item.id, name: item.name, lat: item.lat, lng: item.lng })
    }
    setQuery(item.name)
    setOpen(false)
    setFocused(false)
  }

  const handleFocus = () => {
    setFocused(true)
    setQuery('')
    if (city) {
      api.searchNodes('', city.key).then(res => {
        setResults(res.slice(0,12).map(r => ({
          id: r.node_id, name: r.name,
          lat: r.lat, lng: r.lng, type: r.type || 'junction', source: 'graph'
        })))
        setOpen(true)
      }).catch(() => {})
    }
  }

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <div className={`${styles.box} ${focused ? styles.focused : ''}`}
        style={focused ? { borderColor: accentColor, boxShadow:`0 0 0 3px ${accentColor}22` } : {}}>
        <div className={styles.dot} style={{ background: value ? accentColor : 'var(--text-3)' }} />
        <input
          className={styles.input}
          placeholder={placeholder}
          value={query}
          onInput={handleInput}
          onFocus={handleFocus}
          onBlur={() => setTimeout(() => { setFocused(false); if (!value) setQuery(''); else setQuery(value.name); setOpen(false) }, 160)}
          autoComplete="off"
        />
        {searching && <div className={styles.spinner} />}
        {value && !searching && (
          <button className={styles.clear} onMouseDown={() => { onChange(null); setQuery('') }}>✕</button>
        )}
      </div>

      {value?.snapped && (
        <div className={styles.snappedNote}>📍 Snapped to nearest road: {value.snappedTo}</div>
      )}

      {open && results.length > 0 && (
        <div className={styles.dropdown}>
          {/* Group header */}
          {results.some(r => r.source==='graph') && (
            <div className={styles.groupHeader}>📍 Map Nodes</div>
          )}
          {results.filter(r => r.source==='graph').map((r,i) => (
            <div key={i} className={styles.item} onMouseDown={() => select(r)}>
              <span className={styles.icon}>{TYPE_ICONS[r.type] || TYPE_ICONS.default}</span>
              <div className={styles.itemInfo}>
                <div className={styles.itemName}>{r.name}</div>
                <div className={styles.itemType}>{r.type}</div>
              </div>
            </div>
          ))}

          {results.some(r => r.source==='geocode') && (
            <div className={styles.groupHeader}>🌍 Real Places (OpenStreetMap)</div>
          )}
          {results.filter(r => r.source==='geocode').map((r,i) => (
            <div key={'g'+i} className={styles.item} onMouseDown={() => select(r)}>
              <span className={styles.icon}>📍</span>
              <div className={styles.itemInfo}>
                <div className={styles.itemName}>{r.name}</div>
                <div className={styles.itemFull}>{r.full?.split(',').slice(1,3).join(',')}</div>
              </div>
              <span className={styles.geocodeBadge}>OSM</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
