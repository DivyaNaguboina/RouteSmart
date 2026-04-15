import React, { useState, useEffect } from 'react'
import { MapContainer, TileLayer, Polyline, CircleMarker, Popup } from 'react-leaflet'
import { api } from '../utils/api'
import { useCity } from '../context/CityContext'
import { useAuth } from '../context/AuthContext'
import { Card, SectionHeader, StatChip, Badge, Button, EmptyState } from '../components/ui/index'
import NodeSearch from '../components/map/NodeSearch'
import styles from './Delivery.module.css'

// ── ALL HOOKS FIRST ──
export default function Delivery({ toast }) {
  const { city }  = useCity()
  const { user }  = useAuth()
  const [graphData, setGraphData] = useState(null)
  const [depot,     setDepot]     = useState(null)
  const [stops,     setStops]     = useState([])
  const [addStop,   setAddStop]   = useState(null)
  const [mode,      setMode]      = useState('dist')
  const [result,    setResult]    = useState(null)
  const [loading,   setLoading]   = useState(false)

  // useEffect always runs — null guard inside
  useEffect(() => {
    if (!city) return
    api.getGraph(city.key, city.display)
      .then(d => { if (d && !d.error) setGraphData(d) })
      .catch(() => toast('❌ Backend offline. Run: python app.py', 'error'))
  }, [city])

  // Early return AFTER all hooks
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

  const handleAddStop = (node) => {
    if (!node) return
    if (stops.find(s=>s.id===node.id)) { toast('⚠️ Stop already added','warning'); return }
    setStops(prev=>[...prev,node])
    setAddStop(null)
    toast(`📦 Added: ${node.name}`,'success')
  }

  const removeStop = (id) => setStops(prev=>prev.filter(s=>s.id!==id))

  const optimize = async () => {
    if (!depot)          { toast('⚠️ Set depot location','warning'); return }
    if (stops.length<2)  { toast('⚠️ Add at least 2 delivery stops','warning'); return }
    setLoading(true); setResult(null)
    try {
      const data = await api.getMultiStop({ city:city.key, start:depot.id, stops:stops.map(s=>s.id), mode })
      if (data.error) { toast('❌ '+data.error,'error'); setLoading(false); return }
      setResult(data)
      toast(`📦 Route optimized — ${data.total_distance_km??data.total_time_min} ${mode==='dist'?'km':'min'}`,'success')
    } catch { toast('❌ Optimization failed','error') }
    setLoading(false)
  }

  const pathCoords = result?.path_coords?.map(p=>[p.lat,p.lng]) || []
  const mapCenter  = graphData?.nodes?.[0]
    ? [graphData.nodes[0].lat, graphData.nodes[0].lng]
    : city.key.includes('hyderabad') ? [17.385,78.487] : [16.74,77.996]
  const stopColors = ['#FBBF24','#F87171','#A78BFA','#34D399','#63AAFF','#FB923C']
  const safeNodes  = Array.isArray(graphData?.nodes) ? graphData.nodes : []
  const safeEdges  = Array.isArray(graphData?.edges) ? graphData.edges : []

  return (
    <div className={styles.page}>
      <div className={styles.left}>
        <Card className="fade-up">
          <SectionHeader icon="📦" title="Delivery Route Optimizer"
            sub="Add stops — RouteSmart finds optimal order using Greedy Nearest-Neighbor" />

          <div className={styles.fieldLabel}>🏭 Depot / Start Location</div>
          <NodeSearch placeholder="Select depot or warehouse" value={depot} onChange={setDepot}
            graphData={graphData} accentColor="#FBBF24" />

          <div className={styles.modeRow}>
            <button className={`${styles.modeBtn} ${mode==='dist'?styles.active:''}`} onClick={()=>setMode('dist')}>📏 Min Distance</button>
            <button className={`${styles.modeBtn} ${mode==='time'?styles.active:''}`} onClick={()=>setMode('time')}>⏱ Min Time</button>
          </div>

          <div className={styles.fieldLabel}>📍 Add Delivery Stop</div>
          <NodeSearch placeholder="Search location to add as stop"
            value={addStop}
            onChange={val => { setAddStop(val); if(val) handleAddStop(val) }}
            graphData={graphData} accentColor="#F87171" />

          <div className={styles.stopsSection}>
            <div className={styles.fieldLabel}>📋 Stops Queue ({stops.length})</div>
            {stops.length === 0
              ? <EmptyState icon="📦" title="No stops added" sub="Search and add delivery stops above" />
              : stops.map((s,i) => (
                <div key={s.id} className={styles.stopItem}>
                  <div className={styles.stopNum} style={{background:stopColors[i%stopColors.length]}}>{i+1}</div>
                  <div className={styles.stopName}>{s.name}</div>
                  <button className={styles.removeBtn} onClick={()=>removeStop(s.id)}>✕</button>
                </div>
              ))
            }
          </div>

          <Button variant="primary" size="lg" onClick={optimize}
            disabled={loading||!depot||stops.length<2} className={styles.optBtn}>
            {loading ? '⏳ Optimizing...' : '📦 Optimize Delivery Route'}
          </Button>
        </Card>

        {result && (
          <Card className="fade-up">
            <SectionHeader icon="✅" title="Optimized Route" sub="Greedy Nearest-Neighbor Algorithm" />
            <div className={styles.statsRow}>
              <StatChip value={result.total_distance_km??'—'} label="km total" color="volt" />
              <StatChip value={result.stops_count}            label="stops"    color="mint" />
              <StatChip value={result.total_time_min??'—'}    label="min est." color="amber" />
            </div>
            <Badge color="amber">📦 {result.algorithm}</Badge>
            <div className={styles.segments}>
              <div className={styles.fieldLabel} style={{marginTop:12}}>Segment Breakdown</div>
              {(result.segments||[]).map((seg,i) => (
                <div key={i} className={styles.segItem}>
                  <div className={styles.segNum} style={{background:stopColors[i%stopColors.length]}}>{i+1}</div>
                  <div className={styles.segInfo}>
                    <div className={styles.segRoute}>{seg.from} → {seg.to}</div>
                    <div className={styles.segMeta}>{seg.distance_km??'—'} km · {seg.time_min??'—'} min</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <div className={styles.mapWrap}>
        {safeNodes.length > 0 ? (
          <MapContainer center={mapCenter} zoom={15} className={styles.map}>
            <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
              attribution="© OpenStreetMap © CartoDB" />
            {safeEdges.map((e,i) => {
              const f=safeNodes.find(n=>n.id===e.from), t=safeNodes.find(n=>n.id===e.to)
              if(!f||!t) return null
              return <Polyline key={i} positions={[[f.lat,f.lng],[t.lat,t.lng]]}
                pathOptions={{color:'#1E3A6A',weight:2,opacity:0.6}} />
            })}
            {safeNodes.map(n => (
              <CircleMarker key={n.id} center={[n.lat,n.lng]} radius={5}
                pathOptions={{color:'white',weight:1.5,fillColor:'#63AAFF',fillOpacity:0.8}}>
                <Popup><div style={{color:'#F0F6FF',padding:6,fontSize:13}}><b>{n.name}</b></div></Popup>
              </CircleMarker>
            ))}
            {pathCoords.length>1 && (
              <Polyline positions={pathCoords} pathOptions={{color:'#FBBF24',weight:5,opacity:0.9}} />
            )}
            {depot && safeNodes.find(n=>n.id===depot.id) && (() => {
              const n=safeNodes.find(nd=>nd.id===depot.id)
              return <CircleMarker center={[n.lat,n.lng]} radius={13}
                pathOptions={{color:'white',weight:3,fillColor:'#FBBF24',fillOpacity:1}}>
                <Popup><div style={{color:'#F0F6FF',padding:6}}>🏭 <b>Depot: {n.name}</b></div></Popup>
              </CircleMarker>
            })()}
            {stops.map((s,i) => {
              const n=safeNodes.find(nd=>nd.id===s.id)
              if(!n) return null
              return <CircleMarker key={s.id} center={[n.lat,n.lng]} radius={10}
                pathOptions={{color:'white',weight:2,fillColor:stopColors[i%stopColors.length],fillOpacity:1}}>
                <Popup><div style={{color:'#F0F6FF',padding:6}}>📦 Stop {i+1}: <b>{n.name}</b></div></Popup>
              </CircleMarker>
            })}
          </MapContainer>
        ) : (
          <div className={styles.mapLoad}>
            {city ? 'Loading map data...' : 'Select city to load map'}
          </div>
        )}
      </div>
    </div>
  )
}
