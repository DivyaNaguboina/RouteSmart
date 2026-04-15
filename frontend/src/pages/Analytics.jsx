import React, { useState, useEffect } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts'
import { api } from '../utils/api'
import { useCity } from '../context/CityContext'
import { useAuth } from '../context/AuthContext'
import styles from './Analytics.module.css'

const COLORS = ['#63AAFF', '#34D399', '#FBBF24', '#F87171', '#A78BFA', '#FB923C']

const Tip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background:'rgba(10,22,40,0.95)', border:'1px solid rgba(99,170,255,0.2)',
      borderRadius:8, padding:'10px 14px', fontSize:12, color:'#F0F6FF'
    }}>
      <div style={{ marginBottom:4, color:'#8BA8C8', fontWeight:700 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color }}>{p.name}: <strong>{p.value}</strong></div>
      ))}
    </div>
  )
}

function StatBox({ value, label, color = '#63AAFF', icon }) {
  return (
    <div style={{
      background:'var(--ink-3)', border:'1px solid var(--line)', borderRadius:'var(--r-md)',
      padding:'16px', display:'flex', flexDirection:'column', gap:6
    }}>
      <div style={{ fontSize:22, marginBottom:2 }}>{icon}</div>
      <div style={{ fontFamily:'var(--font-display)', fontSize:28, fontWeight:900, color, lineHeight:1 }}>
        {value ?? '—'}
      </div>
      <div style={{ fontSize:12, color:'var(--text-3)', fontWeight:600 }}>{label}</div>
    </div>
  )
}

export default function Analytics({ toast }) {
  // ALL HOOKS FIRST — before any return
  const { city } = useCity()
  const { user } = useAuth()

  const [history,   setHistory]   = useState([])
  const [popular,   setPopular]   = useState([])
  const [stats,     setStats]     = useState(null)
  const [incidents, setIncidents] = useState([])
  const [loading,   setLoading]   = useState(false)
  const [backendOk, setBackendOk] = useState(true)

  useEffect(() => {
    if (!city) return
    setLoading(true)
    setBackendOk(true)

    // Use only endpoints that exist: getHistory, getPopular, getStats, getIncidents
    Promise.all([
      api.getHistory(city.key),
      api.getPopular(city.key),
      api.getStats(city.key),
      api.getIncidents(city.key)
    ])
    .then(([h, p, s, i]) => {
      setHistory(Array.isArray(h) ? h : [])
      setPopular(Array.isArray(p) ? p : [])
      setStats((s && !s.error) ? s : null)
      setIncidents(Array.isArray(i) ? i : [])
      setBackendOk(true)
    })
    .catch(() => {
      setBackendOk(false)
      toast('❌ Backend offline. Run: python app.py', 'error')
    })
    .finally(() => setLoading(false))
  }, [city])

  // EARLY RETURNS after all hooks
  if (!city) {
    return (
      <div style={{
        display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
        height:'calc(100vh - 50px)', background:'var(--ink)', gap:16
      }}>
        <div style={{ fontSize:48 }}>📊</div>
        <div style={{ fontFamily:'var(--font-display)', fontSize:22, fontWeight:800, color:'var(--text-1)' }}>
          Select Your City
        </div>
        <div style={{ fontSize:14, color:'var(--text-3)' }}>
          Choose a city from the sidebar to view analytics
        </div>
      </div>
    )
  }

  if (!backendOk) {
    return (
      <div style={{
        display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
        height:'calc(100vh - 50px)', background:'var(--ink)', gap:16, padding:40
      }}>
        <div style={{ fontSize:48 }}>⚠️</div>
        <div style={{ fontFamily:'var(--font-display)', fontSize:22, fontWeight:800, color:'#F87171' }}>
          Backend Not Running
        </div>
        <div style={{ fontSize:14, color:'var(--text-3)', textAlign:'center', maxWidth:400 }}>
          Analytics data comes from the backend. Make sure it's running:
        </div>
        <div style={{
          background:'var(--ink-3)', border:'1px solid var(--line)', borderRadius:8,
          padding:'12px 20px', fontFamily:'monospace', fontSize:14, color:'#63AAFF'
        }}>
          cd backend → python app.py
        </div>
        <button
          onClick={() => window.location.reload()}
          style={{
            padding:'10px 24px', background:'#1A56CC', border:'none', borderRadius:8,
            color:'white', fontWeight:700, cursor:'pointer', fontSize:14
          }}>
          🔄 Retry
        </button>
      </div>
    )
  }

  if (loading) {
    return (
      <div style={{
        display:'flex', alignItems:'center', justifyContent:'center',
        height:'calc(100vh - 50px)', background:'var(--ink)', color:'var(--text-2)', fontSize:14, gap:12
      }}>
        <div style={{ width:20, height:20, border:'2px solid var(--line)', borderTopColor:'var(--volt)', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} />
        Loading analytics...
      </div>
    )
  }

  // Safe data for charts
  const cacheStats = stats?.cache || null
  const graphStats = stats?.graph || null

  const popularChart = popular.slice(0, 8).map(r => ({
    name: ((r.source_name || '').split(' ')[0] + '→' + (r.dest_name || '').split(' ')[0]).slice(0, 16),
    Searches: r.query_count || 0
  }))

  const incTypeChart = ['Accident', 'Pothole', 'Flood', 'Construction', 'Other'].map(t => ({
    name: t,
    value: incidents.filter(i => (i.type || '').toLowerCase() === t.toLowerCase()).length
  })).filter(d => d.value > 0)

  const historyChart = history.slice(0, 10).reverse().map((h, i) => ({
    '#': i + 1,
    'km': parseFloat(h.distance_km || 0).toFixed(1)
  }))

  return (
    <div className={styles.page}>

      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>📊 Analytics</h1>
          <div className={styles.cityTag}>{city.display}</div>
        </div>
        <button className={styles.refreshBtn}
          onClick={() => { setLoading(true); window.location.reload() }}>
          🔄 Refresh
        </button>
      </div>

      <div className={styles.content}>

        {/* Key Stats */}
        <div className={styles.statsGrid}>
          <StatBox icon="🔍" value={history.length}         label="Total Route Searches"  color="#63AAFF" />
          <StatBox icon="🗺" value={popular.length}         label="Unique Routes Searched" color="#34D399" />
          <StatBox icon="⚠️" value={incidents.length}       label="Incidents Reported"     color="#FBBF24" />
          <StatBox icon="🚧" value={graphStats?.blocked_roads ?? 0} label="Roads Blocked"  color="#F87171" />
          <StatBox icon="⚡" value={cacheStats ? `${cacheStats.hit_rate_pct}%` : '—'} label="Cache Hit Rate" color="#A78BFA" />
          <StatBox icon="💾" value={cacheStats ? `${cacheStats.hits}/${cacheStats.hits + cacheStats.misses}` : '—'} label="Cache Hits / Total" color="#34D399" />
        </div>

        {/* Popular routes chart */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>🔥 Most Searched Routes</div>
          {popularChart.length > 0 ? (
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={popularChart} margin={{ top:10, right:20, left:-10, bottom:60 }}>
                  <XAxis dataKey="name" tick={{ fill:'#8BA8C8', fontSize:11 }} angle={-35} textAnchor="end" interval={0} />
                  <YAxis tick={{ fill:'#8BA8C8', fontSize:11 }} />
                  <Tooltip content={<Tip />} />
                  <Bar dataKey="Searches" fill="#63AAFF" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className={styles.empty}>No route searches yet. Use the Navigate page to search routes.</div>
          )}
        </div>

        {/* Route history chart + incident pie */}
        <div className={styles.twoCol}>

          {/* Recent distance chart */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>📏 Recent Route Distances (km)</div>
            {historyChart.length > 0 ? (
              <div className={styles.chartWrap}>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={historyChart} margin={{ top:10, right:20, left:-10, bottom:5 }}>
                    <XAxis dataKey="#" tick={{ fill:'#8BA8C8', fontSize:11 }} />
                    <YAxis tick={{ fill:'#8BA8C8', fontSize:11 }} />
                    <Tooltip content={<Tip />} />
                    <Bar dataKey="km" fill="#34D399" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className={styles.empty}>No route history yet.</div>
            )}
          </div>

          {/* Incident type pie */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>🗂 Incident Types</div>
            {incTypeChart.length > 0 ? (
              <div className={styles.chartWrap} style={{ display:'flex', alignItems:'center', gap:20 }}>
                <PieChart width={160} height={160}>
                  <Pie data={incTypeChart} cx={75} cy={75} innerRadius={45} outerRadius={72}
                    dataKey="value" paddingAngle={3}>
                    {incTypeChart.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip content={<Tip />} />
                </PieChart>
                <div style={{ flex:1 }}>
                  {incTypeChart.map((d, i) => (
                    <div key={i} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                      <div style={{ width:10, height:10, borderRadius:'50%', background:COLORS[i%COLORS.length], flexShrink:0 }} />
                      <span style={{ fontSize:12, color:'var(--text-2)', flex:1 }}>{d.name}</span>
                      <span style={{ fontSize:12, fontWeight:700, color:COLORS[i%COLORS.length] }}>{d.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className={styles.empty}>No incidents reported yet.</div>
            )}
          </div>
        </div>

        {/* Cache performance */}
        {cacheStats && (
          <div className={styles.section}>
            <div className={styles.sectionTitle}>⚡ LRU Cache Performance</div>
            <div className={styles.cacheGrid}>
              {[
                { label:'Cache Size',    value:`${cacheStats.size} / ${cacheStats.capacity}`, desc:'routes stored' },
                { label:'Cache Hits',    value:cacheStats.hits,    desc:'instant responses' },
                { label:'Cache Misses',  value:cacheStats.misses,  desc:'computed from scratch' },
                { label:'Hit Rate',      value:`${cacheStats.hit_rate_pct}%`, desc:'efficiency' },
              ].map(c => (
                <div key={c.label} className={styles.cacheItem}>
                  <div className={styles.cacheValue}>{c.value}</div>
                  <div className={styles.cacheLabel}>{c.label}</div>
                  <div className={styles.cacheDesc}>{c.desc}</div>
                </div>
              ))}
            </div>
            <div className={styles.cacheBar}>
              <div className={styles.cacheBarFill}
                style={{ width:`${cacheStats.hit_rate_pct}%`, background:'var(--mint)' }} />
            </div>
            <div style={{ fontSize:11, color:'var(--text-3)', marginTop:6 }}>
              Cache hit rate: {cacheStats.hit_rate_pct}% — routes served instantly without re-computation
            </div>
          </div>
        )}

        {/* Route history table */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>📋 Recent Search History</div>
          {history.length > 0 ? (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>From</th>
                    <th>To</th>
                    <th>Distance</th>
                    <th>Time</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 15).map((h, i) => (
                    <tr key={i}>
                      <td style={{ color:'var(--text-3)' }}>{i + 1}</td>
                      <td>{h.source_name || '—'}</td>
                      <td>{h.dest_name || '—'}</td>
                      <td style={{ color:'var(--volt)', fontWeight:700 }}>
                        {h.distance_km ? parseFloat(h.distance_km).toFixed(2) + ' km' : '—'}
                      </td>
                      <td style={{ color:'var(--mint)' }}>
                        {h.time_min ? parseFloat(h.time_min).toFixed(1) + ' min' : '—'}
                      </td>
                      <td style={{ color:'var(--text-3)', fontSize:11 }}>
                        {h.searched_at ? new Date(h.searched_at).toLocaleDateString('en-IN') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.empty}>
              No search history yet. Go to Navigate and search some routes first.
            </div>
          )}
        </div>

        {/* Graph stats */}
        {graphStats && (
          <div className={styles.section}>
            <div className={styles.sectionTitle}>🗺 City Graph Statistics</div>
            <div className={styles.cacheGrid}>
              {[
                { label:'Total Nodes',     value:graphStats.nodes       || 0,  desc:'intersections & landmarks' },
                { label:'Total Roads',     value:graphStats.edges       || 0,  desc:'road segments' },
                { label:'Roads Blocked',   value:graphStats.blocked_roads || 0, desc:'closed by admin/users' },
                { label:'Active Incidents',value:graphStats.active_incidents || 0, desc:'reported issues' },
              ].map(c => (
                <div key={c.label} className={styles.cacheItem}>
                  <div className={styles.cacheValue}>{c.value}</div>
                  <div className={styles.cacheLabel}>{c.label}</div>
                  <div className={styles.cacheDesc}>{c.desc}</div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
