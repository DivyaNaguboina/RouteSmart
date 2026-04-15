import React, { useState, useEffect } from 'react'
import { MapContainer, TileLayer, Polyline, CircleMarker, Popup } from 'react-leaflet'
import { api } from '../utils/api'
import { useCity } from '../context/CityContext'
import { useAuth } from '../context/AuthContext'
import { Card, SectionHeader, Badge, Button, EmptyState } from '../components/ui/index'
import styles from './Dashboard.module.css'

const TYPE_ICONS = { transport:'🚌', hospital:'🏥', building:'🏛', market:'🛒', sports:'⚽', gate:'🚪', default:'📍' }

// ── ALL HOOKS FIRST — UNCONDITIONALLY ──
export default function Dashboard({ toast }) {
  const { city }  = useCity()
  const { user }  = useAuth()
  const [graphData, setGraphData] = useState(null)
  const [stats,     setStats]     = useState(null)
  const [blocked,   setBlocked]   = useState([])
  const [incidents, setIncidents] = useState([])
  const [loading,   setLoading]   = useState(false)

  // useEffect always runs — null guard INSIDE
  useEffect(() => {
    if (!city) return
    setLoading(true)
    Promise.all([
      api.getGraph(city.key, city.display),
      api.getStats(city.key),
      api.getBlocked(city.key),
      api.getIncidents(city.key)
    ])
    .then(([g, s, b, i]) => {
      if (g && !g.error) setGraphData(g)
      if (s && !s.error) setStats(s)
      setBlocked(Array.isArray(b) ? b : [])
      setIncidents(Array.isArray(i) ? i : [])
    })
    .catch(() => toast('❌ Backend offline. Run: python app.py', 'error'))
    .finally(() => setLoading(false))
  }, [city])

  // NOW safe to return early
  if (!city) {
    return (
      <div style={{display:'flex',alignItems:'center',justifyContent:'center',
        height:'calc(100vh - 50px)',background:'var(--ink)',flexDirection:'column',gap:16}}>
        <div style={{fontSize:48}}>🌍</div>
        <div style={{fontFamily:'var(--font-display)',fontSize:22,fontWeight:800,color:'var(--text-1)'}}>Select Your City</div>
        <div style={{fontSize:14,color:'var(--text-3)'}}>Click the city button in the sidebar</div>
      </div>
    )
  }

  const mapCenter = graphData?.nodes?.[0]
    ? [graphData.nodes[0].lat, graphData.nodes[0].lng]
    : city.key.includes('hyderabad') ? [17.385, 78.487] : [16.74, 77.996]

  const safeNodes = Array.isArray(graphData?.nodes) ? graphData.nodes : []
  const safeEdges = Array.isArray(graphData?.edges) ? graphData.edges : []

  const unblockRoad = async (from, to) => {
    await api.unblockRoad({ from, to, city: city.key })
    toast('✅ Road unblocked', 'success')
    const [newGraph, newBlocked] = await Promise.all([
      api.getGraph(city.key, city.display),
      api.getBlocked(city.key)
    ])
    if (newGraph && !newGraph.error) setGraphData(newGraph)
    setBlocked(Array.isArray(newBlocked) ? newBlocked : [])
  }

  return (
    <div className={styles.page}>
      {/* Stat strip */}
      <div className={styles.statStrip}>
        {[
          { v: stats?.graph?.nodes ?? safeNodes.length,  l:'Map Nodes',       c:'volt'   },
          { v: stats?.graph?.edges ?? safeEdges.length,  l:'Road Segments',   c:'mint'   },
          { v: blocked.length,                            l:'Blocked Roads',   c:'rose'   },
          { v: incidents.length,                          l:'Live Incidents',  c:'amber'  },
          { v: (stats?.cache?.hit_rate_pct ?? 0)+'%',    l:'Cache Hit Rate',  c:'violet' },
        ].map((s,i) => (
          <div key={i} className={`${styles.statCard} fade-up stagger-${i+1}`}>
            <div className={`${styles.statVal} ${styles['c_'+s.c]}`}>{s.v}</div>
            <div className={styles.statLbl}>{s.l}</div>
          </div>
        ))}
      </div>

      <div className={styles.grid}>
        {/* Map */}
        <div className={`${styles.mapCard} fade-up`}>
          <div className={styles.mapHeader}>
            <SectionHeader icon="🗺" title={`${city.display} — Live Road Map`} sub={`${safeNodes.length} nodes · ${safeEdges.length} road segments`} />
            <div className={styles.legendRow}>
              {[['#1E40AF','Normal'],['#FBBF24','Moderate'],['#EF4444','Heavy/Blocked']].map(([c,l])=>(
                <span key={l} className={styles.leg}><span className={styles.legDot} style={{background:c}}/>{l}</span>
              ))}
            </div>
          </div>
          {safeNodes.length > 0 ? (
            <MapContainer center={mapCenter} zoom={15} className={styles.map}>
              <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                attribution="© OpenStreetMap © CartoDB" />
              {safeEdges.map((e,i) => {
                const f = safeNodes.find(n=>n.id===e.from)
                const t = safeNodes.find(n=>n.id===e.to)
                if (!f||!t) return null
                return (
                  <Polyline key={i} positions={[[f.lat,f.lng],[t.lat,t.lng]]}
                    pathOptions={{
                      color: e.blocked ? '#EF4444'
                        : e.traffic_level==='heavy' ? '#EF4444'
                        : e.traffic_level==='moderate' ? '#FBBF24' : '#1E3A6A',
                      weight:3, opacity:0.8
                    }}>
                    <Popup>
                      <div style={{color:'#F0F6FF',padding:6,fontSize:12}}>
                        <b>{e.road_name}</b><br/>
                        {(e.distance/1000).toFixed(2)} km
                        {e.blocked && <span style={{color:'#F87171'}}> · BLOCKED</span>}
                      </div>
                    </Popup>
                  </Polyline>
                )
              })}
              {safeNodes.map(node => (
                <CircleMarker key={node.id} center={[node.lat,node.lng]}
                  radius={7}
                  pathOptions={{color:'white',weight:2,fillColor:'#63AAFF',fillOpacity:0.9}}>
                  <Popup>
                    <div style={{color:'#F0F6FF',padding:6}}>
                      <b>{TYPE_ICONS[node.type]||'📍'} {node.name}</b>
                      <br/><small style={{color:'#8BA8C8'}}>{node.type} · ID {node.id}</small>
                    </div>
                  </Popup>
                </CircleMarker>
              ))}
            </MapContainer>
          ) : (
            <div className={styles.mapPlaceholder}>
              {loading ? 'Loading map...' : 'No map data — backend offline?'}
            </div>
          )}
        </div>

        {/* Right column */}
        <div className={styles.rightCol}>
          {/* Blocked roads */}
          <Card className="fade-up stagger-2">
            <SectionHeader icon="🚧" title="Blocked Roads" sub={`${blocked.length} currently closed`} />
            {blocked.length === 0
              ? <EmptyState icon="✅" title="All roads open" sub="No blockages reported" />
              : blocked.map((b,i) => {
                  const fn = safeNodes.find(n=>String(n.id)===String(b.from_node))
                  const tn = safeNodes.find(n=>String(n.id)===String(b.to_node))
                  return (
                    <div key={i} className={styles.blockedItem}>
                      <span className={styles.blockedIcon}>🚧</span>
                      <div className={styles.blockedInfo}>
                        <div className={styles.blockedNodes}>{fn?.name||'Node '+b.from_node} → {tn?.name||'Node '+b.to_node}</div>
                        <div className={styles.blockedReason}>{b.reason || 'No reason'}</div>
                      </div>
                      <Button variant="success" size="sm" onClick={() => unblockRoad(b.from_node, b.to_node)}>✓</Button>
                    </div>
                  )
                })
            }
          </Card>

          {/* Incidents */}
          <Card className="fade-up stagger-3">
            <SectionHeader icon="⚠️" title="Live Incidents" sub={`${incidents.length} active`} />
            {incidents.length === 0
              ? <EmptyState icon="✅" title="No incidents" sub="Roads are clear" />
              : incidents.slice(0,5).map((inc,i) => (
                <div key={i} className={styles.incItem}>
                  <span className={styles.incType}>
                    {{accident:'🚗',pothole:'🕳',flood:'🌊',construction:'🏗',other:'⚠️'}[inc.type]||'⚠️'}
                  </span>
                  <div className={styles.incInfo}>
                    <div className={styles.incTitle}>{inc.type?.charAt(0).toUpperCase()+inc.type?.slice(1)}</div>
                    <div className={styles.incRoad}>{inc.road_name || 'Unknown road'}</div>
                  </div>
                  <div className={styles.incVotes}>👍 {inc.upvotes}</div>
                </div>
              ))
            }
          </Card>

          {/* Node directory */}
          <Card className="fade-up stagger-4">
            <SectionHeader icon="📍" title="Location Directory" sub={`${safeNodes.length} places`} />
            <div className={styles.nodeList}>
              {safeNodes.map(n => (
                <div key={n.id} className={styles.nodeItem}>
                  <span>{TYPE_ICONS[n.type]||'📍'}</span>
                  <span className={styles.nodeName}>{n.name}</span>
                  <Badge color="volt">{n.type}</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
