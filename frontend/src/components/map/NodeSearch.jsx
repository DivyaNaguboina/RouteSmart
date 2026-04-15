import React, { useState, useRef, useEffect } from 'react'
import { api } from '../../utils/api'
import styles from './NodeSearch.module.css'

const TYPE_ICONS = {
  transport:'🚌', hospital:'🏥', building:'🏛', market:'🛒',
  sports:'⚽', gate:'🚪', library:'📚', canteen:'🍽',
  hostel:'🏠', research:'🔬', parking:'🅿', default:'📍'
}

export default function NodeSearch({ placeholder, value, onChange, graphData, accentColor = '#63AAFF' }) {
  const [query, setQuery]       = useState('')
  const [results, setResults]   = useState([])
  const [open, setOpen]         = useState(false)
  const [focused, setFocused]   = useState(false)
  const timer = useRef(null)
  const wrapRef = useRef(null)

  // Sync display text with value prop
  useEffect(() => {
    if (!focused) setQuery(value?.name || '')
  }, [value, focused])

  // Close dropdown on outside click
  useEffect(() => {
    const handler = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleInput = (e) => {
    const q = e.target.value
    setQuery(q)
    clearTimeout(timer.current)

    if (q.length === 0) {
      // Show all nodes
      if (graphData?.nodes) {
        setResults(graphData.nodes.map(n => ({ node_id: n.id, name: n.name, type: n.type })))
        setOpen(true)
      }
      return
    }

    timer.current = setTimeout(async () => {
      // Local filter first (instant)
      const local = graphData?.nodes?.filter(n =>
        n.name.toLowerCase().includes(q.toLowerCase())
      ).map(n => ({ node_id: n.id, name: n.name, type: n.type })) || []

      setResults(local)
      setOpen(true)

      // Then try backend for fuzzy/ranked
      try {
        const backend = await api.search(q)
        if (backend.length) {
          setResults(backend)
        }
      } catch {}
    }, 150)
  }

  const select = (item) => {
    onChange({ id: item.node_id, name: item.name })
    setQuery(item.name)
    setOpen(false)
    setFocused(false)
  }

  const handleFocus = () => {
    setFocused(true)
    setQuery('')
    if (graphData?.nodes) {
      setResults(graphData.nodes.map(n => ({ node_id: n.id, name: n.name, type: n.type })))
      setOpen(true)
    }
  }

  const handleBlur = () => {
    setTimeout(() => {
      setFocused(false)
      if (!value) setQuery('')
      else setQuery(value.name)
      setOpen(false)
    }, 150)
  }

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <div className={`${styles.inputBox} ${focused ? styles.focused : ''} ${value ? styles.hasValue : ''}`}
        style={focused ? { borderColor: accentColor, boxShadow: `0 0 0 3px ${accentColor}22` } : {}}>
        <div className={styles.dot} style={{ background: value ? accentColor : 'var(--text-3)' }} />
        <input
          className={styles.input}
          placeholder={placeholder}
          value={query}
          onInput={handleInput}
          onFocus={handleFocus}
          onBlur={handleBlur}
          autoComplete="off"
        />
        {value && (
          <button className={styles.clearBtn} onMouseDown={() => { onChange(null); setQuery(''); }}>✕</button>
        )}
      </div>

      {open && results.length > 0 && (
        <div className={styles.dropdown}>
          {results.slice(0, 10).map(r => (
            <div key={r.node_id} className={styles.item} onMouseDown={() => select(r)}>
              <span className={styles.itemIcon}>{TYPE_ICONS[r.type] || TYPE_ICONS.default}</span>
              <span className={styles.itemName}>{r.name}</span>
              <span className={styles.itemType}>{r.type}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
