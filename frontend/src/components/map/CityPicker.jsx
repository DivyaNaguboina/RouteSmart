import React, { useState, useRef, useEffect } from 'react'
import { api } from '../../utils/api'
import styles from './CityPicker.module.css'

export default function CityPicker({ value, onChange, compact = false }) {
  const [query, setQuery]     = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen]       = useState(false)
  const [popular, setPopular] = useState([])
  const timer = useRef(null)
  const wrapRef = useRef(null)

  useEffect(() => {
    api.getCities().then(setPopular).catch(() => {})
    const handler = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleInput = (e) => {
    const q = e.target.value
    setQuery(q)
    clearTimeout(timer.current)
    if (!q) { setResults(popular); return }
    timer.current = setTimeout(async () => {
      const found = popular.filter(c => c.display.toLowerCase().includes(q.toLowerCase()))
      setResults(found)
    }, 150)
  }

  const select = (city) => {
    onChange({ key: city.key, display: city.display })
    setQuery(city.display)
    setOpen(false)
  }

  const handleFocus = () => {
    setResults(popular)
    setOpen(true)
    setQuery('')
  }

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <div className={`${styles.inputBox} ${open ? styles.open : ''}`}>
        <span className={styles.globe}>🌍</span>
        <input
          className={styles.input}
          placeholder="Search your city..."
          value={query || (value ? value.display : '')}
          onInput={handleInput}
          onFocus={handleFocus}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          autoComplete="off"
        />
        {value && <span className={styles.check}>✓</span>}
      </div>

      {open && results.length > 0 && (
        <div className={styles.dropdown}>
          <div className={styles.dropHeader}>Popular Cities</div>
          {results.map(c => (
            <div key={c.key} className={`${styles.cityItem} ${value?.key===c.key?styles.selected:''}`}
              onMouseDown={() => select(c)}>
              <span className={styles.cityIcon}>📍</span>
              <span className={styles.cityName}>{c.display}</span>
              {value?.key===c.key && <span className={styles.cityCheck}>✓</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
