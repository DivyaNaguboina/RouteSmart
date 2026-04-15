import React, { useState, useEffect, useCallback } from 'react'
import { api } from '../utils/api'
import { useCity } from '../context/CityContext'
import { useAuth } from '../context/AuthContext'
import { Card, SectionHeader, Badge, Button, EmptyState } from '../components/ui/index'
import styles from './Incidents.module.css'

const INC_TYPES = [
  { value:'accident',     label:'🚗 Accident',      color:'#FF4757', bg:'rgba(255,71,87,0.12)'    },
  { value:'pothole',      label:'🕳 Pothole',        color:'#FFD200', bg:'rgba(255,210,0,0.12)'    },
  { value:'flood',        label:'🌊 Flooding',       color:'#4FC3F7', bg:'rgba(79,195,247,0.12)'   },
  { value:'construction', label:'🏗 Construction',   color:'#A78BFA', bg:'rgba(167,139,250,0.12)'  },
  { value:'roadblock',    label:'🚧 Road Block',     color:'#FF6348', bg:'rgba(255,99,72,0.12)'    },
  { value:'other',        label:'⚠️ Other',          color:'#38EF7D', bg:'rgba(56,239,125,0.12)'   },
]

const SEVERITY = [
  { value:'low',    label:'🟡 Low — Passable',        multiplier: 1.5 },
  { value:'medium', label:'🟠 Medium — Slow Traffic',  multiplier: 2.5 },
  { value:'high',   label:'🔴 High — Avoid Road',      multiplier: 4.0 },
]

const INC_ICONS = { accident:'🚗', pothole:'🕳', flood:'🌊', construction:'🏗', roadblock:'🚧', other:'⚠️' }

export default function Incidents({ toast }) {
  // ALL HOOKS FIRST
  const { city } = useCity()
  const { user }  = useAuth()

  const [incidents,  setIncidents]  = useState([])
  const [graphData,  setGraphData]  = useState(null)
  const [loading,    setLoading]    = useState(false)
  const [showForm,   setShowForm]   = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [filter,     setFilter]     = useState('all')

  // Form state
  const [incType,    setIncType]    = useState('accident')
  const [severity,   setSeverity]   = useState('medium')
  const [fromNode,   setFromNode]   = useState('')
  const [toNode,     setToNode]     = useState('')
  const [description,setDescription]= useState('')

  const load = useCallback(async () => {
    if (!city) return
    setLoading(true)
    try {
      const [incData, graphD] = await Promise.all([
        api.getIncidents(city.key),
        api.getGraph(city.key, city.display)
      ])
      setIncidents(Array.isArray(incData) ? incData : [])
      if (graphD && !graphD.error) setGraphData(graphD)
    } catch { toast('❌ Backend offline. Run: python app.py', 'error') }
    finally { setLoading(false) }
  }, [city])

  useEffect(() => { load() }, [load])

  // EARLY RETURN after all hooks
  if (!city) {
    return (
      <div style={{ display:'flex', flexDirection:'column', alignItems:'center',
        justifyContent:'center', height:'calc(100vh - 50px)', background:'var(--bg)', gap:16 }}>
        <div style={{ fontSize:48 }}>🌍</div>
        <div style={{ fontFamily:'var(--font-display)', fontSize:22, fontWeight:800, color:'var(--text-1)' }}>
          Select Your City
        </div>
        <div style={{ fontSize:14, color:'var(--text-3)' }}>
          Choose a city from the sidebar to view incidents
        </div>
      </div>
    )
  }

  // All nodes for dropdown
  const allNodes = graphData?.nodes || []

  const submit = async () => {
    if (!fromNode) { toast('⚠️ Select the affected location', 'warning'); return }

    setSubmitting(true)
    const selectedNode = allNodes.find(n => n.id === fromNode)
    const toSelectedNode = toNode ? allNodes.find(n => n.id === toNode) : null
    const sevObj = SEVERITY.find(s => s.value === severity)

    try {
      await api.reportIncident({
        city:        city.key,
        from_node:   fromNode,
        to_node:     toNode || fromNode,
        road_name:   selectedNode
          ? (toSelectedNode
            ? `${selectedNode.name} → ${toSelectedNode.name}`
            : selectedNode.name)
          : '',
        type:        incType,
        severity:    severity,
        multiplier:  sevObj?.multiplier || 2.5,
        description: description || incType,
        lat:         selectedNode?.lat || null,
        lng:         selectedNode?.lng || null,
      })

      // Also apply traffic weight immediately
      if (fromNode && toNode && toNode !== fromNode) {
        await api.setTraffic({
          city:       city.key,
          from:       fromNode,
          to:         toNode,
          multiplier: sevObj?.multiplier || 2.5
        })
      }

      toast(`⚠️ Incident reported at ${selectedNode?.name}! Routes updated.`, 'warning')
      setFromNode(''); setToNode(''); setDescription(''); setIncType('accident'); setSeverity('medium')
      setShowForm(false)
      await load()
    } catch { toast('❌ Failed to report incident', 'error') }
    setSubmitting(false)
  }

  const upvote  = async (id) => { await api.upvoteIncident(id);  toast('👍 Upvoted','success');  load() }
  const resolve = async (id) => { await api.resolveIncident(id); toast('✅ Marked as resolved','success'); load() }

  const filtered = filter === 'all' ? incidents : incidents.filter(i => i.type === filter)

  return (
    <div className={styles.page}>

      {/* Header */}
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>⚠️ Incident Reports</h2>
          <p className={styles.sub}>{city.display} — {incidents.length} active · Reports immediately affect routing</p>
        </div>
        <button className={styles.reportBtn} onClick={() => setShowForm(v => !v)}>
          {showForm ? '✕ Cancel' : '+ Report Incident'}
        </button>
      </div>

      {/* Report Form */}
      {showForm && (
        <div className={styles.formCard}>
          <div className={styles.formTitle}>📌 Report a Road Incident</div>
          <div className={styles.formSub}>This will immediately affect route calculations for all users</div>

          {/* Incident Type */}
          <div className={styles.fieldLabel}>Incident Type</div>
          <div className={styles.typeGrid}>
            {INC_TYPES.map(t => (
              <button key={t.value}
                className={styles.typeBtn}
                style={{
                  background: incType === t.value ? t.bg : 'var(--bg-3)',
                  border: `1.5px solid ${incType === t.value ? t.color : 'var(--line)'}`,
                  color: incType === t.value ? t.color : 'var(--text-2)',
                  boxShadow: incType === t.value ? `0 4px 12px ${t.color}33` : 'none'
                }}
                onClick={() => setIncType(t.value)}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Severity */}
          <div className={styles.fieldLabel}>Severity</div>
          <div className={styles.severityRow}>
            {SEVERITY.map(s => (
              <button key={s.value}
                className={styles.sevBtn}
                style={{
                  background: severity === s.value ? 'var(--blue-soft)' : 'var(--bg-3)',
                  border: `1.5px solid ${severity === s.value ? 'var(--blue)' : 'var(--line)'}`,
                  color: severity === s.value ? 'var(--blue)' : 'var(--text-2)',
                }}
                onClick={() => setSeverity(s.value)}>
                {s.label}
              </button>
            ))}
          </div>

          {/* Location — From Node Dropdown */}
          <div className={styles.fieldLabel}>📍 Incident Location (Required)</div>
          <select
            className={styles.select}
            value={fromNode}
            onChange={e => setFromNode(e.target.value)}>
            <option value="">-- Select location where incident occurred --</option>
            {allNodes.map(n => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.type})
              </option>
            ))}
          </select>

          {/* To Node — optional for road segment */}
          <div className={styles.fieldLabel}>🔴 Affected Road End Point (Optional — for road segment)</div>
          <select
            className={styles.select}
            value={toNode}
            onChange={e => setToNode(e.target.value)}>
            <option value="">-- Select end point to block a road segment --</option>
            {allNodes.filter(n => n.id !== fromNode).map(n => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.type})
              </option>
            ))}
          </select>

          {fromNode && toNode && toNode !== fromNode && (
            <div className={styles.impactNote}>
              ⚡ This will increase travel cost on: {allNodes.find(n=>n.id===fromNode)?.name} ↔ {allNodes.find(n=>n.id===toNode)?.name}
            </div>
          )}
          {fromNode && !toNode && (
            <div className={styles.impactNote}>
              📍 Incident pinned at: {allNodes.find(n=>n.id===fromNode)?.name}
            </div>
          )}

          {/* Description */}
          <div className={styles.fieldLabel}>Description (Optional)</div>
          <textarea
            className={styles.textarea}
            rows={3}
            placeholder="Describe what you see — e.g. large pothole near the bus stop, road completely flooded..."
            value={description}
            onChange={e => setDescription(e.target.value)}
          />

          <button className={styles.submitBtn} onClick={submit} disabled={submitting || !fromNode}>
            {submitting ? '⏳ Reporting...' : '⚠️ Submit Incident Report'}
          </button>
        </div>
      )}

      {/* Stats */}
      <div className={styles.statsRow}>
        {INC_TYPES.map(t => {
          const count = incidents.filter(i => i.type === t.value).length
          return (
            <div key={t.value} className={styles.statCard}
              style={{ borderColor: count > 0 ? t.color + '44' : 'var(--line)',
                       background: count > 0 ? t.bg : 'var(--card)' }}>
              <span style={{ fontSize:22 }}>{t.label.split(' ')[0]}</span>
              <div style={{ fontFamily:'var(--font-display)', fontSize:20, fontWeight:800, color: count > 0 ? t.color : 'var(--text-3)' }}>
                {count}
              </div>
              <div style={{ fontSize:10, color:'var(--text-3)', fontWeight:600 }}>
                {t.label.split(' ').slice(1).join(' ')}
              </div>
            </div>
          )
        })}
      </div>

      {/* Filter */}
      <div className={styles.filterRow}>
        <span style={{ fontSize:12, color:'var(--text-3)', fontWeight:600 }}>Filter:</span>
        {['all', ...INC_TYPES.map(t => t.value)].map(f => (
          <button key={f}
            className={styles.filterBtn}
            style={{
              background: filter === f ? 'var(--grad-primary)' : 'var(--bg-3)',
              color: filter === f ? 'white' : 'var(--text-3)',
              border: `1px solid ${filter === f ? 'transparent' : 'var(--line)'}`,
              boxShadow: filter === f ? '0 4px 10px rgba(108,99,255,0.3)' : 'none'
            }}
            onClick={() => setFilter(f)}>
            {f === 'all' ? '🗂 All' : INC_ICONS[f] + ' ' + f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* List */}
      <div className={styles.list}>
        {loading ? (
          <div className={styles.loading}>
            <div style={{ width:24, height:24, border:'3px solid var(--line)', borderTopColor:'var(--blue)', borderRadius:'50%', animation:'spin 0.8s linear infinite', margin:'0 auto 12px' }} />
            Loading incidents...
          </div>
        ) : filtered.length === 0 ? (
          <div className={styles.emptyState}>
            <div style={{ fontSize:52, marginBottom:12 }}>✅</div>
            <div style={{ fontFamily:'var(--font-display)', fontSize:16, fontWeight:700, color:'var(--text-2)' }}>
              No {filter === 'all' ? '' : filter} incidents reported
            </div>
            <div style={{ fontSize:12, color:'var(--text-3)', marginTop:6 }}>
              {city.display} roads are clear
            </div>
          </div>
        ) : filtered.map((inc, i) => {
          const incTypeObj = INC_TYPES.find(t => t.value === inc.type) || INC_TYPES[5]
          return (
            <div key={inc.id || i} className={styles.incCard}
              style={{ borderLeft: `4px solid ${incTypeObj.color}`, background: incTypeObj.bg }}>

              <div className={styles.incTop}>
                <div className={styles.incIconBox} style={{ background: incTypeObj.bg, border: `1px solid ${incTypeObj.color}44` }}>
                  <span style={{ fontSize:22 }}>{INC_ICONS[inc.type] || '⚠️'}</span>
                </div>
                <div className={styles.incMain}>
                  <div className={styles.incTypeLabel} style={{ color: incTypeObj.color }}>
                    {incTypeObj.label} · {inc.severity ? inc.severity.charAt(0).toUpperCase()+inc.severity.slice(1)+' severity' : ''}
                  </div>
                  <div className={styles.incLocation}>
                    📍 {inc.road_name || 'Location not specified'}
                  </div>
                  {inc.description && inc.description !== inc.type && (
                    <div className={styles.incDesc}>{inc.description}</div>
                  )}
                  <div className={styles.incMeta}>
                    🕐 {inc.reported_at
                      ? new Date(inc.reported_at).toLocaleString('en-IN', { dateStyle:'short', timeStyle:'short' })
                      : 'Just now'}
                    &nbsp;·&nbsp; 👍 {inc.upvotes || 0} upvotes
                    {inc.from_node && inc.to_node && inc.from_node !== inc.to_node && (
                      <span style={{ color:'var(--red)', marginLeft:8, fontWeight:600 }}>
                        🚧 Routing affected
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className={styles.incActions}>
                <button className={styles.actionBtn}
                  style={{ background:'var(--blue-soft)', color:'var(--blue)', border:'1px solid rgba(79,195,247,0.25)' }}
                  onClick={() => upvote(inc.id)}>
                  👍 Upvote ({inc.upvotes || 0})
                </button>
                <button className={styles.actionBtn}
                  style={{ background:'var(--green-soft)', color:'var(--green)', border:'1px solid rgba(56,239,125,0.25)' }}
                  onClick={() => resolve(inc.id)}>
                  ✅ Mark Resolved
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
