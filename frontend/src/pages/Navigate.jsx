import React, { useState, useEffect, useCallback, useRef } from 'react'
import { MapContainer, TileLayer, Polyline, CircleMarker, Popup, Tooltip as LTooltip, useMap, Marker } from 'react-leaflet'
import L from 'leaflet'
import { api } from '../utils/api'
import { useCity } from '../context/CityContext'
import { useAuth } from '../context/AuthContext'
import { Spinner } from '../components/ui/index'
import PlaceSearch from '../components/map/PlaceSearch'
import styles from './Navigate.module.css'

// Haversine distance in metres
function haversineJS(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180
  const dp = (lat2 - lat1) * Math.PI / 180, dl = (lng2 - lng1) * Math.PI / 180
  const a = Math.sin(dp/2)**2 + Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
}

// Auto-fit map to path
function FitBounds({ coords }) {
  const map = useMap()
  useEffect(() => {
    if (coords?.length > 1) {
      try { map.fitBounds(coords, { padding:[60,60], animate:true }) } catch {}
    } else if (coords?.length === 1) {
      try { map.setView(coords[0], 16, { animate: true }) } catch {}
    }
  }, [coords, map])
  return null
}

// Zoom to a single point (used when GPS location found)
function ZoomToPoint({ point, zoom }) {
  const map = useMap()
  useEffect(() => {
    if (point) {
      try { map.setView(point, zoom || 16, { animate: true }) } catch {}
    }
  }, [point, zoom, map])
  return null
}

// Transport mode config with cost details
const MODES = [
  { id:'drive', icon:'🚗', label:'Drive',  speed:40, farePerKm:6,   baseFare:0,  fuelNote:'~₹6/km (petrol)'         },
  { id:'bike',  icon:'🏍', label:'Bike',   speed:35, farePerKm:2.5, baseFare:0,  fuelNote:'~₹2.5/km (petrol)'       },
  { id:'auto',  icon:'🛺', label:'Auto',   speed:25, farePerKm:18,  baseFare:30, fuelNote:'₹30 base + ₹18/km'       },
  { id:'walk',  icon:'🚶', label:'Walk',   speed:5,  farePerKm:0,   baseFare:0,  fuelNote:'Free'                    },
]

const NODE_TYPE_COLORS = {
  hospital:   '#FF4757',  // Red
  police:     '#1E90FF',  // Blue
  petrol:     '#FFA502',  // Orange
  market:     '#2ED573',  // Green
  transport:  '#7B68EE',  // Purple
  education:  '#FF6348',  // Coral
  government: '#57606F',  // Gray-blue
  emergency:  '#FF2D55',  // Bright red
  sports:     '#26de81',  // Light green
  junction:   '#a29bfe',  // Lavender
  landmark:   '#fd79a8',  // Pink
  default:    '#4FC3F7',  // Cyan
}

// Larger radius for important POIs
const NODE_RADIUS = {
  hospital: 9, police: 8, petrol: 7, market: 7,
  transport: 8, emergency: 10, default: 5
}

export default function Navigate({ toast }) {
  const { city }  = useCity()
  const { user }  = useAuth()
  const watchRef  = useRef(null)

  // Core state
  const [graphData, setGraphData] = useState(null)
  const [source, setSource]       = useState(null)
  const [dest, setDest]           = useState(null)
  const [waypoints, setWaypoints] = useState([])   // NEW: via-stops
  const [transport, setTransport] = useState('drive')
  const [result, setResult]       = useState(null)
  const [altRoutes, setAltRoutes] = useState([])
  const [loading, setLoading]     = useState(false)
  const [mapCenter, setMapCenter] = useState([16.74, 77.996])
  const [pathDetails, setPathDetails] = useState(null)

  // Live tracking
  const [liveTracking, setLiveTracking] = useState(false)
  const [userPos, setUserPos]     = useState(null)

  // Journey memory state
  const [journeys, setJourneys]         = useState([])
  const [freqJourneys, setFreqJourneys] = useState([])
  const [journeysLoaded, setJourneysLoaded] = useState(false)

  // UI panels
  const [activePanel, setActivePanel] = useState('route') // 'route' | 'nearby' | 'sos' | 'history'
  const [nearbyType, setNearbyType]   = useState('hospital')
  const [nearbyResults, setNearbyResults] = useState([])

  // Load graph
  useEffect(() => {
    if (!city) return
    setGraphData(null); setResult(null); setSource(null); setDest(null)
    setWaypoints([]); setPathDetails(null)
    api.getGraph(city.key, city.display)
      .then(d => {
        if (d && !d.error) {
          setGraphData(d)
          if (d.nodes?.length) setMapCenter([d.nodes[0].lat, d.nodes[0].lng])
        }
      })
      .catch(() => toast('❌ Backend offline. Run: python app.py', 'error'))
  }, [city])

  // Cleanup GPS
  useEffect(() => () => { if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current) }, [])

  // ── Live tracking ────────────────────────────────────────
  const startLiveTracking = () => {
    if (!navigator.geolocation) { toast('❌ GPS not supported', 'error'); return }
    setLiveTracking(true)
    watchRef.current = navigator.geolocation.watchPosition(
      pos => setUserPos({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy) }),
      err => { toast('GPS error: ' + err.message, 'error'); setLiveTracking(false) },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    )
    toast('🔴 Live tracking active', 'success')
  }

  const stopLiveTracking = () => {
    if (watchRef.current !== null) { navigator.geolocation.clearWatch(watchRef.current); watchRef.current = null }
    setLiveTracking(false); setUserPos(null)
    toast('⏹ Tracking stopped', 'info')
  }

  // ── GPS snap ─────────────────────────────────────────────
  const useGPS = async () => {
    if (!navigator.geolocation) { toast('❌ GPS not supported', 'error'); return }
    if (!city) { toast('⚠️ Select city first', 'warning'); return }
    toast('📍 Getting location...', 'info')
    navigator.geolocation.getCurrentPosition(async pos => {
      const { latitude: lat, longitude: lng } = pos.coords
      try {
        const nearest = await api.nearestNode(lat, lng, city.key)
        if (nearest?.node_id) {
          setSource({ id: nearest.node_id, name: nearest.node_name, lat: nearest.lat, lng: nearest.lng })
          toast(`📍 ${nearest.node_name} (${nearest.distance_metres}m away)`, 'success')
        }
      } catch { toast('❌ Could not snap to road', 'error') }
    }, err => toast('❌ ' + err.message, 'error'), { enableHighAccuracy: true, timeout: 10000 })
  }

  // ── Waypoint management ───────────────────────────────────
  const addWaypoint = (node) => {
    if (!node) return
    if (waypoints.find(w => w.id === node.id)) { toast('⚠️ Already added', 'warning'); return }
    setWaypoints(prev => [...prev, node])
    toast(`📌 Via: ${node.name}`, 'success')
  }

  const removeWaypoint = (id) => setWaypoints(prev => prev.filter(w => w.id !== id))

  // ── Find route ────────────────────────────────────────────
  const findRoute = useCallback(async () => {
    if (!city)   { toast('⚠️ Select city from sidebar', 'warning'); return }
    if (!source) { toast('⚠️ Enter your starting point', 'warning'); return }
    if (!dest)   { toast('⚠️ Enter your destination', 'warning'); return }

    setLoading(true); setResult(null); setPathDetails(null)

    try {
      let finalResult = null

      if (waypoints.length === 0) {
        // Direct route
        const data = await api.getRoute({ city: city.key, source: source.id, destination: dest.id, algorithm: 'astar', mode: 'dist' })
        if (data.error) { toast('❌ ' + data.error, 'error'); setLoading(false); return }
        finalResult = data
      } else {
        // Route with waypoints — chain multiple routes
        const stops = [source, ...waypoints, dest]
        let fullPath = [], totalDist = 0, totalTime = 0, allDirs = []
        let allCoords = []

        for (let i = 0; i < stops.length - 1; i++) {
          const seg = await api.getRoute({ city: city.key, source: stops[i].id, destination: stops[i+1].id, algorithm: 'astar', mode: 'dist' })
          if (seg.error) { toast(`❌ No route: ${stops[i].name} → ${stops[i+1].name}`, 'error'); setLoading(false); return }
          const segPath = i === 0 ? seg.path : seg.path.slice(1)
          fullPath = [...fullPath, ...segPath]
          totalDist += seg.total_distance_km || 0
          totalTime += seg.total_time_min    || 0
          allDirs   = [...allDirs, ...seg.directions.slice(0, -1)]
          allCoords = [...allCoords, ...(i === 0 ? seg.path_coords : seg.path_coords.slice(1))]
        }
        allDirs.push(`Arrive at ${dest.name}`)
        finalResult = {
          path: fullPath, path_coords: allCoords,
          total_distance_km: Math.round(totalDist * 100) / 100,
          total_time_min: Math.round(totalTime * 10) / 10,
          directions: allDirs, algorithm: 'A* (Multi-stop)'
        }
      }

      setResult(finalResult)

      // Build road-by-road breakdown
      const coords = finalResult.path_coords || []
      if (coords.length > 1) {
        let cum = 0
        const details = coords.slice(0, -1).map((a, i) => {
          const b = coords[i+1]
          const seg = Math.round(haversineJS(a.lat, a.lng, b.lat, b.lng))
          cum += seg
          return { nodeNum: i+1, from: a.name, to: b.name, segDist: seg, cumDist: cum }
        })
        setPathDetails(details)
      }

      const mode = MODES.find(m => m.id === transport)
      const speed = mode?.speed || 40
      const actualTime = Math.round((finalResult.total_distance_km / speed) * 60)
      const fare = mode?.farePerKm ? `· ₹${Math.round(finalResult.total_distance_km * mode.farePerKm)} est. fare` : ''
      toast(`✅ ${finalResult.total_distance_km} km · ~${actualTime} min ${fare}`, 'success')

      // ── Auto-save to Journey Memory ──────────────────────
      if (user && source?.id && dest?.id) {
        api.saveJourney({
          city:        city.key,
          source_id:   source.id,
          source_name: source.name,
          dest_id:     dest.id,
          dest_name:   dest.name,
          path:        finalResult.path || [],
          distance_km: finalResult.total_distance_km,
          time_min:    finalResult.total_time_min,
          transport
        }).then(() => loadJourneys()).catch(() => {})
      }

    } catch { toast('❌ Connection failed. Is backend running?', 'error') }
    setLoading(false)
  }, [city, source, dest, waypoints, transport])

  // ── Find alternatives ─────────────────────────────────────
  const findAlternatives = async () => {
    if (!city || !source || !dest) { toast('⚠️ Set source and destination first', 'warning'); return }
    setLoading(true)
    try {
      const routes = await api.getAlternatives({ city: city.key, source: source.id, destination: dest.id, mode: 'dist' })
      if (Array.isArray(routes)) setAltRoutes(routes)
      toast(`🔀 ${routes.length} routes found`, 'info')
    } catch { toast('❌ Error', 'error') }
    setLoading(false)
  }

  // ── Nearby search ─────────────────────────────────────────
  const findNearby = () => {
    if (!graphData) { toast('⚠️ Map not loaded. Try again.', 'warning'); return }

    // Filter nodes by exact type matching the database
    const list = (graphData.nodes || []).filter(n => {
      if (nearbyType === 'hospital')  return n.type === 'hospital'
      if (nearbyType === 'police')    return n.type === 'police'
      if (nearbyType === 'petrol')    return n.type === 'petrol'
      if (nearbyType === 'market')    return n.type === 'market'
      if (nearbyType === 'transport') return n.type === 'transport'
      return n.type === nearbyType
    })

    if (list.length === 0) {
      toast(`⚠️ No ${nearbyType} found in ${city?.display}. Try selecting a different category.`, 'warning')
      setNearbyResults([])
      return
    }

    // Sort by distance — use user GPS if available, else use source, else use map center
    const ref = userPos
      ? { lat: userPos.lat, lng: userPos.lng }
      : source
      ? { lat: source.lat, lng: source.lng }
      : { lat: parseFloat(graphData.nodes[0]?.lat || 16.74), lng: parseFloat(graphData.nodes[0]?.lng || 77.99) }

    list.sort((a, b) =>
      haversineJS(ref.lat, ref.lng, a.lat, a.lng) -
      haversineJS(ref.lat, ref.lng, b.lat, b.lng)
    )

    setNearbyResults(list.slice(0, 8))
    toast(`✅ Found ${Math.min(list.length, 8)} ${nearbyType}(s) — sorted by distance`, 'success')
  }

  // ── SOS ───────────────────────────────────────────────────
  const sendSOS = async () => {
    if (!graphData) { toast('⚠️ Map not loaded', 'warning'); return }
    const hospitals = (graphData.nodes || []).filter(n => n.type === 'hospital')
    if (hospitals.length === 0) { toast('⚠️ No hospitals in map', 'warning'); return }
    const closest = hospitals[0]
    setDest({ id: closest.id, name: closest.name, lat: closest.lat, lng: closest.lng })
    setActivePanel('route')
    toast(`🚨 Emergency! Routing to ${closest.name}`, 'error')
    if (userPos || source) setTimeout(findRoute, 500)
  }

  // ── Fare estimate ─────────────────────────────────────────
  const getFareEstimate = () => {
    if (!result) return null
    const dist = result.total_distance_km || 0
    const mode = MODES.find(m => m.id === transport)
    if (!mode?.farePerKm) return { display: 'Free 🚶', color: '#34D399', detail: 'Walking is always free!', isFree: true }
    const base = transport === 'auto' ? 30 : 0
    const fare = Math.round(base + dist * mode.farePerKm)
    const color = transport === 'auto' ? '#FBBF24' : transport === 'drive' ? '#F87171' : '#A78BFA'
    return {
      display: `₹${fare} – ₹${fare + 20}`,
      color,
      detail: mode.fuelNote,
      isFree: false
    }
  }

  // ── Clear ─────────────────────────────────────────────────
  // ── Load journey history ─────────────────────────────
  const loadJourneys = async () => {
    if (!city || !user) return
    try {
      const [all, freq] = await Promise.all([
        api.getJourneys(city.key),
        api.getFrequentJourneys(city.key)
      ])
      if (Array.isArray(all))  setJourneys(all)
      if (Array.isArray(freq)) setFreqJourneys(freq)
      setJourneysLoaded(true)
    } catch (e) {}
  }

  // ── Return journey (backtrack to source) ────────────────
  const returnJourney = () => {
    if (!source || !dest) { toast('⚠️ No active route to reverse', 'warning'); return }
    const prevSource = source
    const prevDest   = dest
    setSource(prevDest)
    setDest(prevSource)
    setResult(null); setPathDetails(null); setAltRoutes([])
    toast(`↩️ Reversed: ${prevDest.name} → ${prevSource.name}`, 'success')
    setTimeout(() => findRoute(), 300)
  }

  // ── Load journey from history ─────────────────────────
  const loadJourneyFromHistory = (journey) => {
    setSource({ id: journey.source_id, name: journey.source_name, lat: 0, lng: 0 })
    setDest({ id: journey.dest_id, name: journey.dest_name, lat: 0, lng: 0 })
    // Get real coordinates from graph
    if (graphData) {
      const srcNode = graphData.nodes?.find(n => n.id === journey.source_id)
      const dstNode = graphData.nodes?.find(n => n.id === journey.dest_id)
      if (srcNode) setSource({ id: srcNode.id, name: srcNode.name, lat: srcNode.lat, lng: srcNode.lng })
      if (dstNode) setDest({ id: dstNode.id, name: dstNode.name, lat: dstNode.lat, lng: dstNode.lng })
    }
    setActivePanel('route')
    toast(`📍 Loaded: ${journey.source_name} → ${journey.dest_name}`, 'success')
    setTimeout(() => findRoute(), 400)
  }

  // ── Reverse a journey from history ───────────────────
  const reverseJourneyFromHistory = (journey) => {
    if (graphData) {
      const srcNode = graphData.nodes?.find(n => n.id === journey.dest_id)
      const dstNode = graphData.nodes?.find(n => n.id === journey.source_id)
      if (srcNode) setSource({ id: srcNode.id, name: srcNode.name, lat: srcNode.lat, lng: srcNode.lng })
      if (dstNode) setDest({ id: dstNode.id, name: dstNode.name, lat: dstNode.lat, lng: dstNode.lng })
    }
    setActivePanel('route')
    toast(`↩️ Reversed: ${journey.dest_name} → ${journey.source_name}`, 'success')
    setTimeout(() => findRoute(), 400)
  }

  const clearAll = () => {
    setSource(null); setDest(null); setWaypoints([])
    setResult(null); setAltRoutes([]); setPathDetails(null)
    if (liveTracking) stopLiveTracking()
  }

  const pathCoords = result?.path_coords?.map(p => [p.lat, p.lng]) || []
  const fare = getFareEstimate()
  const modeObj = MODES.find(m => m.id === transport)

  // No city
  if (!city) {
    return (
      <div className={styles.noCity}>
        <div className={styles.noCityInner}>
          <div className={styles.noCityIcon}>🗺</div>
          <h2>Select Your City</h2>
          <p>Choose <strong>Mahabubnagar District</strong> for full district routing including Jadcherla, Shadnagar, and villages — or <strong>Hyderabad</strong> for city routing.</p>
          <div className={styles.noCityHint}>👈 Click the city button in the sidebar</div>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.page}>

      {/* ── LEFT PANEL ── */}
      <div className={styles.panel}>

        {/* Panel tabs */}
        <div className={styles.panelTabs}>
          {[
            { id:'route',   icon:'🗺', label:'Route'   },
            { id:'nearby',  icon:'📍', label:'Nearby'  },
            { id:'history', icon:'🕐', label:'History' },
            { id:'sos',     icon:'🚨', label:'SOS'     },
          ].map(t => (
            <button key={t.id}
              className={`${styles.panelTab} ${activePanel === t.id ? styles.tabActive : ''}`}
              onClick={() => setActivePanel(t.id)}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* ── ROUTE PANEL ── */}
        {activePanel === 'route' && (
          <div className={styles.panelContent}>

            {/* Transport mode */}
            <div className={styles.transportRow}>
              {MODES.map(m => (
                <button key={m.id}
                  className={`${styles.transportBtn} ${transport === m.id ? styles.transportActive : ''}`}
                  onClick={() => setTransport(m.id)}>
                  <span>{m.icon}</span>
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            {/* Source */}
            <div className={styles.routePoint}>
              <div className={styles.pointDot} style={{background:'#34D399'}} />
              <div className={styles.pointInput}>
                <PlaceSearch placeholder="From — starting point"
                  value={source} onChange={setSource} city={city} accentColor="#34D399" />
              </div>
            </div>

            {/* Waypoints */}
            {waypoints.map((wp, i) => (
              <div key={wp.id} className={styles.routePoint}>
                <div className={styles.pointLine} />
                <div className={styles.pointDot} style={{background:'#FBBF24'}} />
                <div className={styles.waypointChip}>
                  <span className={styles.wpIcon}>📌</span>
                  <span className={styles.wpName}>{wp.name}</span>
                  <button className={styles.wpRemove} onClick={() => removeWaypoint(wp.id)}>✕</button>
                </div>
              </div>
            ))}

            {/* Add waypoint */}
            <div className={styles.routePoint}>
              <div className={styles.pointLine} />
              <div className={styles.pointDot} style={{background:'#FBBF24',opacity:0.5}} />
              <div className={styles.pointInput}>
                <PlaceSearch placeholder="+ Add stop via (optional)"
                  value={null} onChange={addWaypoint} city={city} accentColor="#FBBF24" />
              </div>
            </div>

            {/* Destination */}
            <div className={styles.routePoint}>
              <div className={styles.pointLine} />
              <div className={styles.pointDot} style={{background:'#F87171'}} />
              <div className={styles.pointInput}>
                <PlaceSearch placeholder="To — destination"
                  value={dest} onChange={setDest} city={city} accentColor="#F87171" />
              </div>
            </div>

            {/* GPS + Live */}
            <div className={styles.gpsRow}>
              <button className={styles.gpsBtn} onClick={useGPS}>
                📍 My Location
              </button>
              <button className={`${styles.liveBtn} ${liveTracking ? styles.liveBtnActive : ''}`}
                onClick={liveTracking ? stopLiveTracking : startLiveTracking}>
                {liveTracking ? '⏹ Stop Live' : '🔴 Live Track'}
              </button>
              {waypoints.length > 0 && (
                <button className={styles.clearWpBtn} onClick={() => setWaypoints([])}>
                  ✕ Clear Stops
                </button>
              )}
            </div>

            {/* Find route button */}
            <button className={styles.findBtn} onClick={findRoute} disabled={loading || !source || !dest}>
              {loading
                ? <><span className={styles.btnSpinner}/> Finding route...</>
                : <>{modeObj?.icon} Get {modeObj?.label} Directions</>
              }
            </button>

            {/* Return Journey Button */}
            {result && (
              <button onClick={returnJourney}
                style={{
                  width:'100%', padding:'11px', marginBottom:8, cursor:'pointer',
                  background:'linear-gradient(135deg,rgba(56,239,125,0.12),rgba(17,153,142,0.12))',
                  border:'1.5px solid rgba(56,239,125,0.35)', borderRadius:'var(--r-md)',
                  color:'var(--green)', fontFamily:'var(--font-display)', fontSize:14,
                  fontWeight:800, transition:'all 0.2s', display:'flex',
                  alignItems:'center', justifyContent:'center', gap:8
                }}>
                ↩️ Return to {source?.name?.split(' ').slice(0,3).join(' ')}
              </button>
            )}

            <button className={styles.altBtn} onClick={findAlternatives} disabled={loading || !source || !dest}>
              🔀 Show Alternative Routes
            </button>

            {/* Quick-start from frequent journeys */}
            {!result && freqJourneys.length > 0 && (
              <div style={{marginTop:8}}>
                <div style={{fontSize:11,fontWeight:700,color:'var(--text-3)',textTransform:'uppercase',letterSpacing:'0.5px',marginBottom:8}}>
                  ⚡ Quick Start — Recent Routes
                </div>
                {freqJourneys.slice(0,3).map((j,i) => (
                  <div key={j.id}
                    style={{
                      display:'flex', alignItems:'center', gap:10, padding:'10px 12px',
                      background:`linear-gradient(135deg, rgba(108,99,255,${0.06+i*0.02}), transparent)`,
                      border:'1px solid rgba(108,99,255,0.15)', borderRadius:'var(--r-md)',
                      cursor:'pointer', marginBottom:6, transition:'all 0.2s'
                    }}
                    onClick={() => loadJourneyFromHistory(j)}>
                    <div style={{width:32,height:32,borderRadius:'var(--r-sm)',background:'var(--grad-primary)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:14,flexShrink:0}}>
                      {j.transport_mode==='walk'?'🚶':j.transport_mode==='auto'?'🛺':j.transport_mode==='bike'?'🏍':'🚗'}
                    </div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:12,fontWeight:700,color:'var(--text-1)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
                        {j.source_name} → {j.dest_name}
                      </div>
                      <div style={{fontSize:10,color:'var(--text-3)',marginTop:2}}>
                        {j.distance_km}km · {j.use_count}x used
                      </div>
                    </div>
                    <span style={{fontSize:11,color:'var(--blue)',fontWeight:600,flexShrink:0}}>Go →</span>
                  </div>
                ))}
              </div>
            )}

            {/* Result */}
            {result && (
              <div className={styles.resultCard}>
                <div className={styles.resultTop}>
                  <div className={styles.resultMain}>
                    <span className={styles.resultDist}>{result.total_distance_km} km</span>
                    <span className={styles.resultSep}>·</span>
                    <span className={styles.resultTime}>
                      ~{Math.round((result.total_distance_km / (modeObj?.speed || 40)) * 60)} min
                    </span>
                    {waypoints.length > 0 && (
                      <span className={styles.waypointBadge}>{waypoints.length + 2} stops</span>
                    )}
                  </div>
                  {fare && (
                  <div className={styles.fareBadge} style={{color:fare.color,borderColor:fare.color+'44',background:fare.color+'18'}}>
                    💰 {fare.display}
                  </div>
                )}
                </div>

                {/* Big highlighted fare card */}
                {fare && (
                  <div style={{
                    background: `linear-gradient(135deg, ${fare.color}22, ${fare.color}0a)`,
                    border: `2px solid ${fare.color}`,
                    borderRadius: 'var(--r-md)', padding: '16px 18px', marginBottom: 14,
                    boxShadow: `0 4px 20px ${fare.color}33`,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                  }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: fare.color, textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 4 }}>
                        💰 Estimated Fare — {modeObj?.label}
                      </div>
                      <div style={{
                        fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 900,
                        color: fare.color, lineHeight: 1, letterSpacing: '-1px'
                      }}>
                        {fare.display}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 5 }}>{fare.detail}</div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 28, marginBottom: 4 }}>{modeObj?.icon}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-2)', fontWeight: 700 }}>{result.total_distance_km} km</div>
                      <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
                        ~{Math.round((result.total_distance_km / (modeObj?.speed || 40)) * 60)} min
                      </div>
                    </div>
                  </div>
                )}

                {/* Directions */}
                <div className={styles.dirList}>
                  {result.directions?.map((d, i) => (
                    <div key={i} className={styles.dirItem}>
                      <div className={styles.dirBullet}>{i + 1}</div>
                      <div className={styles.dirText}>{d}</div>
                    </div>
                  ))}
                </div>

                {/* Road breakdown */}
                {pathDetails && (
                  <details className={styles.breakdownDetails}>
                    <summary className={styles.breakdownSummary}>
                      📍 Road-by-Road Breakdown ({pathDetails.length} segments)
                    </summary>
                    <div className={styles.breakdownTable}>
                      {pathDetails.map((d, i) => (
                        <div key={i} className={`${styles.breakdownRow} ${i%2===0?styles.rowEven:''}`}>
                          <span className={styles.bdNum}>{d.nodeNum}</span>
                          <span className={styles.bdSeg}>{d.from} → {d.to}</span>
                          <span className={styles.bdDist}>{d.segDist}m</span>
                          <span className={styles.bdTotal}>{(d.cumDist/1000).toFixed(2)}km</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}

            {/* Alternative routes */}
            {altRoutes.length > 0 && (
              <div className={styles.altSection}>
                <div className={styles.altTitle}>Alternative Routes</div>
                {altRoutes.map((r, i) => (
                  <div key={i} className={styles.altItem}
                    onClick={() => { setResult(r); setAltRoutes([]) }}>
                    <div className={styles.altDot} style={{background:['#63AAFF','#34D399','#FBBF24'][i]}}/>
                    <div className={styles.altInfo}>
                      <div className={styles.altName}>Route {i+1}{i===0?' — Recommended':''}</div>
                      <div className={styles.altMeta}>{r.total_distance_km} km · {r.nodes_explored} road checks</div>
                    </div>
                    <span className={styles.altSelect}>Use →</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── NEARBY PANEL ── */}
        {activePanel === 'nearby' && (
          <div className={styles.panelContent}>
            <div className={styles.nearbyTitle}>Find Nearby Places</div>
            <div className={styles.nearbyTypes}>
              {[
                { id:'hospital',  icon:'🏥', label:'Hospital',  color:'#FF6B6B', grad:'linear-gradient(135deg,#FF416C,#FF4B2B)' },
                { id:'police',    icon:'👮', label:'Police',    color:'#4FC3F7', grad:'linear-gradient(135deg,#2193B0,#6DD5FA)' },
                { id:'petrol',    icon:'⛽', label:'Petrol',    color:'#FFD200', grad:'linear-gradient(135deg,#F7971E,#FFD200)' },
                { id:'market',    icon:'🛒', label:'Market',    color:'#38EF7D', grad:'linear-gradient(135deg,#11998E,#38EF7D)' },
                { id:'transport', icon:'🚌', label:'Bus Stop',  color:'#A78BFA', grad:'linear-gradient(135deg,#8E2DE2,#4A00E0)' },
              ].map(t => (
                <button key={t.id}
                  className={`${styles.nearbyType} ${nearbyType===t.id?styles.nearbyActive:''}`}
                  style={nearbyType===t.id ? {background:t.grad,color:'white',border:'none',boxShadow:`0 4px 12px ${t.color}44`} : {}}
                  onClick={() => { setNearbyType(t.id); setNearbyResults([]); }}>
                  <span style={{fontSize:18}}>{t.icon}</span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
            <button className={styles.findBtn} onClick={findNearby} style={{marginBottom:12}}>
              🔍 Find Nearest {nearbyType.charAt(0).toUpperCase()+nearbyType.slice(1)}
            </button>

            {nearbyResults.length > 0 && (
              <div className={styles.nearbyList}>
                <div style={{fontSize:11,fontWeight:700,color:'var(--text-3)',textTransform:'uppercase',letterSpacing:'0.5px',marginBottom:8,padding:'0 2px'}}>
                  {nearbyResults.length} found — sorted by distance
                </div>
                {nearbyResults.map((n, i) => {
                  const distM = userPos
                    ? Math.round(haversineJS(userPos.lat,userPos.lng,n.lat,n.lng))
                    : source
                    ? Math.round(haversineJS(source.lat,source.lng,n.lat,n.lng))
                    : null
                  const distStr = distM !== null
                    ? (distM < 1000 ? distM+'m' : (distM/1000).toFixed(1)+'km')
                    : null
                  const walkMin = distM ? Math.round(distM/83) : null  // 5km/h walking
                  const driveMin = distM ? Math.round(distM/667) : null // 40km/h drive

                  const typeIcons = {hospital:'🏥',police:'👮',petrol:'⛽',market:'🛒',transport:'🚌',education:'🎓',government:'🏛',emergency:'🚒',sports:'⚽',junction:'🚦',landmark:'📍'}
                  const typeColors = {hospital:'#FF6B6B',police:'#4FC3F7',petrol:'#FFD200',market:'#38EF7D',transport:'#A78BFA',education:'#FB923C',government:'#63AAFF',emergency:'#FF4B2B'}
                  const col = typeColors[n.type] || '#63AAFF'

                  return (
                    <div key={n.id} className={styles.nearbyItem}
                      style={{borderLeft:`3px solid ${col}22`,background:`linear-gradient(135deg,${col}08,transparent)`}}
                      onClick={() => {
                        setDest({id:n.id,name:n.name,lat:n.lat,lng:n.lng})
                        setActivePanel('route')
                        toast(`📍 Set destination: ${n.name}`, 'success')
                      }}>
                      <div className={styles.nearbyItemIconBox} style={{background:`${col}22`,border:`1px solid ${col}44`}}>
                        <span style={{fontSize:20}}>{typeIcons[n.type]||'📍'}</span>
                      </div>
                      <div className={styles.nearbyItemInfo}>
                        <div className={styles.nearbyItemName}>{n.name}</div>
                        <div className={styles.nearbyItemMeta}>
                          {distStr && (
                            <span className={styles.nearbyDist} style={{color:col}}>
                              📍 {distStr}
                            </span>
                          )}
                          {walkMin && (
                            <span className={styles.nearbyTime}>🚶 {walkMin}min</span>
                          )}
                          {driveMin && driveMin < walkMin && (
                            <span className={styles.nearbyTime}>🚗 {driveMin}min</span>
                          )}
                        </div>
                        <div className={styles.nearbyRank}>
                          {i === 0 && <span className={styles.nearestBadge}>⭐ Nearest</span>}
                        </div>
                      </div>
                      <button className={styles.nearbyRouteBtn}
                        style={{background:`linear-gradient(135deg,${col},${col}88)`}}
                        onClick={(e) => {
                          e.stopPropagation()
                          setDest({id:n.id,name:n.name,lat:n.lat,lng:n.lng})
                          setActivePanel('route')
                          setTimeout(() => findRoute(), 200)
                        }}>
                        Get Route
                      </button>
                    </div>
                  )
                })}
              </div>
            )}

            {nearbyResults.length === 0 && (
              <div style={{textAlign:'center',padding:'30px 0',color:'var(--text-3)'}}>
                <div style={{fontSize:40,marginBottom:12}}>🔍</div>
                <div style={{fontSize:13,fontWeight:600}}>Select a category and click Find</div>
                <div style={{fontSize:12,marginTop:6}}>Shows nearest places with distance and route</div>
              </div>
            )}
          </div>
        )}

        {/* ── SOS PANEL ── */}
        {activePanel === 'sos' && (
          <div className={styles.panelContent}>
            <div className={styles.sosPanel}>
              <div className={styles.sosIcon}>🚨</div>
              <div className={styles.sosTitle}>Emergency SOS</div>
              <div className={styles.sosSub}>Instantly find and navigate to the nearest emergency service</div>
              <button className={styles.sosBtn} onClick={sendSOS}>
                🏥 Route to Nearest Hospital
              </button>
              <button className={styles.sosBtn} style={{background:'rgba(59,130,246,0.15)',borderColor:'rgba(59,130,246,0.4)',color:'#63AAFF'}}
                onClick={() => {
                  const police = (graphData?.nodes||[]).filter(n=>n.name.toLowerCase().includes('police'))
                  if (police[0]) { setDest({id:police[0].id,name:police[0].name,lat:police[0].lat,lng:police[0].lng}); setActivePanel('route'); setTimeout(findRoute,300) }
                  else toast('No police station in map data','warning')
                }}>
                👮 Route to Nearest Police Station
              </button>
              <div className={styles.sosNote}>
                💡 Enable Live Tracking first for accurate GPS routing
              </div>
              <div className={styles.emergencyNumbers}>
                <div className={styles.emergTitle}>Emergency Numbers</div>
                <div className={styles.emergList}>
                  <div className={styles.emergItem}><span>🚑 Ambulance</span><strong>108</strong></div>
                  <div className={styles.emergItem}><span>🚒 Fire</span><strong>101</strong></div>
                  <div className={styles.emergItem}><span>👮 Police</span><strong>100</strong></div>
                  <div className={styles.emergItem}><span>🆘 Helpline</span><strong>112</strong></div>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* ── HISTORY PANEL ── */}
      {activePanel === 'history' && (
        <div className={styles.panelContent}>

          {/* Header */}
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
            <div>
              <div style={{fontFamily:'var(--font-display)',fontSize:17,fontWeight:800,color:'var(--text-1)'}}>🕐 Journey Memory</div>
              <div style={{fontSize:11,color:'var(--text-3)',marginTop:2}}>Your travel history — repeat or reverse any trip</div>
            </div>
            {journeys.length > 0 && (
              <button onClick={async()=>{await api.clearJourneys();setJourneys([]);setFreqJourneys([]);toast('🗑 History cleared','info')}}
                style={{background:'var(--red-soft)',border:'1px solid rgba(255,107,107,0.25)',borderRadius:8,padding:'5px 10px',color:'var(--red)',fontSize:11,fontWeight:700,cursor:'pointer',fontFamily:'var(--font-body)'}}>
                Clear All
              </button>
            )}
          </div>

          {journeys.length === 0 ? (
            <div style={{textAlign:'center',padding:'48px 0',color:'var(--text-3)'}}>
              <div style={{fontSize:52,marginBottom:14}}>🗺</div>
              <div style={{fontFamily:'var(--font-display)',fontSize:15,fontWeight:700,color:'var(--text-2)',marginBottom:8}}>No journeys yet</div>
              <div style={{fontSize:12,lineHeight:1.6}}>
                Every route you search is saved here automatically.<br/>
                Come back after your first route!
              </div>
            </div>
          ) : (
            <div style={{display:'flex',flexDirection:'column',gap:10}}>
              {journeys.map((j,i) => {
                const dt = new Date(j.traveled_at)
                const dateStr = dt.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'2-digit'})
                const timeStr = dt.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})
                const modeIcon = {drive:'🚗',bike:'🏍',auto:'🛺',walk:'🚶'}[j.transport_mode] || '🚗'
                const isFrequent = j.use_count >= 3

                return (
                  <div key={j.id} style={{
                    background:'var(--card)',
                    border:`1px solid ${isFrequent ? 'rgba(255,210,0,0.3)' : 'var(--line)'}`,
                    borderRadius:'var(--r-lg)', padding:'14px',
                    boxShadow: isFrequent ? '0 0 12px rgba(255,210,0,0.08)' : 'none',
                    transition:'all 0.2s',
                  }}>

                    {/* Frequent badge */}
                    {isFrequent && (
                      <div style={{marginBottom:8}}>
                        <span style={{fontSize:10,fontWeight:700,color:'var(--orange)',background:'var(--orange-soft)',padding:'2px 8px',borderRadius:10}}>
                          ⭐ Frequent Route — {j.use_count}x traveled
                        </span>
                      </div>
                    )}

                    {/* Route */}
                    <div style={{display:'flex',alignItems:'flex-start',gap:12,marginBottom:10}}>
                      {/* Mode icon */}
                      <div style={{
                        width:42,height:42,borderRadius:'var(--r-md)',flexShrink:0,
                        background:'var(--grad-primary)',
                        display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,
                        boxShadow:'0 4px 10px rgba(108,99,255,0.3)'
                      }}>
                        {modeIcon}
                      </div>

                      {/* Source and Destination */}
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:3}}>
                          <div style={{width:8,height:8,borderRadius:'50%',background:'var(--green)',flexShrink:0}}/>
                          <div style={{fontSize:13,fontWeight:700,color:'var(--text-1)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
                            {j.source_name}
                          </div>
                        </div>
                        <div style={{fontSize:10,color:'var(--text-3)',paddingLeft:14,marginBottom:3}}>↓</div>
                        <div style={{display:'flex',alignItems:'center',gap:6}}>
                          <div style={{width:8,height:8,borderRadius:'50%',background:'var(--red)',flexShrink:0}}/>
                          <div style={{fontSize:13,fontWeight:700,color:'var(--text-1)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
                            {j.dest_name}
                          </div>
                        </div>
                      </div>

                      {/* Delete */}
                      <button onClick={async(e)=>{e.stopPropagation();await api.deleteJourney(j.id);loadJourneys();toast('Removed','info')}}
                        style={{background:'none',border:'none',color:'var(--text-3)',cursor:'pointer',fontSize:16,padding:'2px 4px',flexShrink:0,borderRadius:6,transition:'all 0.2s'}}
                        title="Remove">✕</button>
                    </div>

                    {/* Stats row */}
                    <div style={{display:'flex',gap:6,marginBottom:12,flexWrap:'wrap',alignItems:'center'}}>
                      {j.distance_km && (
                        <span style={{fontSize:11,fontWeight:600,color:'var(--blue)',background:'var(--blue-soft)',padding:'3px 8px',borderRadius:10}}>
                          📏 {j.distance_km} km
                        </span>
                      )}
                      {j.time_min && (
                        <span style={{fontSize:11,fontWeight:600,color:'var(--green)',background:'var(--green-soft)',padding:'3px 8px',borderRadius:10}}>
                          ⏱ ~{Math.round(j.time_min)} min
                        </span>
                      )}
                      <span style={{fontSize:10,color:'var(--text-3)',marginLeft:'auto'}}>
                        {dateStr} {timeStr}
                      </span>
                    </div>

                    {/* Action buttons */}
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                      <button
                        onClick={() => loadJourneyFromHistory(j)}
                        style={{
                          padding:'9px 8px', border:'none', borderRadius:'var(--r-sm)',
                          background:'var(--grad-primary)', color:'white',
                          fontSize:12, fontWeight:700, cursor:'pointer',
                          fontFamily:'var(--font-display)', transition:'all 0.2s',
                          boxShadow:'0 4px 12px rgba(108,99,255,0.25)'
                        }}>
                        🗺 Repeat Route
                      </button>
                      <button
                        onClick={() => reverseJourneyFromHistory(j)}
                        style={{
                          padding:'9px 8px',
                          border:'1.5px solid rgba(56,239,125,0.4)',
                          borderRadius:'var(--r-sm)',
                          background:'rgba(56,239,125,0.08)', color:'var(--green)',
                          fontSize:12, fontWeight:700, cursor:'pointer',
                          fontFamily:'var(--font-display)', transition:'all 0.2s'
                        }}>
                        ↩️ Return Journey
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── MAP ── */}
      <div className={styles.mapWrap}>
        {graphData ? (
          <MapContainer center={mapCenter} zoom={14} className={styles.map}
            zoomControl={true}
            scrollWheelZoom={true}
            doubleClickZoom={true}
            touchZoom={true}
          >
            {/* Light mode tile layer — same as Google Maps feel */}
            <TileLayer
              url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
              attribution="© OpenStreetMap © CartoDB"
            />

            {/* Auto-zoom when route found */}
            {pathCoords.length > 1 && <FitBounds coords={pathCoords} />}

            {/* Auto-zoom to user GPS location */}
            {userPos && !pathCoords.length && (
              <ZoomToPoint point={[userPos.lat, userPos.lng]} zoom={16} />
            )}

            {/* Auto-zoom to source when selected */}
            {source?.lat && !pathCoords.length && !userPos && (
              <ZoomToPoint point={[source.lat, source.lng]} zoom={15} />
            )}

            {/* Road edges */}
            {(graphData.edges||[]).map((e,i) => {
              const f = (graphData.nodes||[]).find(n=>n.id===e.from)
              const t = (graphData.nodes||[]).find(n=>n.id===e.to)
              if (!f||!t) return null
              return (
                <Polyline key={i} positions={[[f.lat,f.lng],[t.lat,t.lng]]}
                  pathOptions={{
                    color: e.blocked?'#DC2626':e.traffic_level==='heavy'?'#DC2626':e.traffic_level==='moderate'?'#D97706':'#64748B',
                    weight:2, opacity:0.7
                  }}>
                  <Popup><div style={{color:'#1e293b',padding:6,fontSize:12}}>
                    <b>{e.road_name}</b><br/>{(e.distance/1000).toFixed(2)} km
                    {e.blocked&&<span style={{color:'#DC2626'}}> · BLOCKED</span>}
                  </div></Popup>
                </Polyline>
              )
            })}

            {/* Nodes with distance tooltip */}
            {(graphData.nodes||[]).map(node => {
              const distFromUser = userPos ? Math.round(haversineJS(userPos.lat,userPos.lng,node.lat,node.lng)) : null
              const nodeColor = NODE_TYPE_COLORS[node.type] || NODE_TYPE_COLORS.default
              return (
                <CircleMarker key={node.id} center={[node.lat,node.lng]}
                  radius={NODE_RADIUS[node.type] || NODE_RADIUS.default}
                  pathOptions={{color:'white',weight:1.5,fillColor:nodeColor,fillOpacity:0.92}}>
                  <LTooltip direction="top" offset={[0,-8]} opacity={0.97}
                    className={styles.nodeTooltip}>
                    <span>{node.name}{distFromUser?` · ${distFromUser<1000?distFromUser+'m':(distFromUser/1000).toFixed(1)+'km'}`:''}</span>
                  </LTooltip>
                  <Popup>
                    <div style={{padding:8,minWidth:170}}>
                      <div style={{fontWeight:700,fontSize:13,marginBottom:4,color:'#1e293b'}}>{node.name}</div>
                      <div style={{fontSize:11,color:'#64748b',marginBottom:8,textTransform:'capitalize'}}>{node.type}</div>
                      {distFromUser && <div style={{fontSize:11,color:'#059669',marginBottom:8}}>📍 {distFromUser<1000?distFromUser+'m':(distFromUser/1000).toFixed(1)+'km'} from you</div>}
                      <div style={{display:'flex',gap:6}}>
                        <button onClick={()=>setSource({id:node.id,name:node.name,lat:node.lat,lng:node.lng})}
                          style={{flex:1,padding:'6px 4px',background:'#15803D',border:'none',borderRadius:6,color:'#fff',cursor:'pointer',fontSize:11,fontWeight:700}}>
                          🟢 From Here
                        </button>
                        <button onClick={()=>setDest({id:node.id,name:node.name,lat:node.lat,lng:node.lng})}
                          style={{flex:1,padding:'6px 4px',background:'#B91C1C',border:'none',borderRadius:6,color:'#fff',cursor:'pointer',fontSize:11,fontWeight:700}}>
                          🔴 Go Here
                        </button>
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              )
            })}

            {/* Computed route */}
            {pathCoords.length > 1 && (
              <>
                <Polyline positions={pathCoords}
                  pathOptions={{color:'#1D4ED8',weight:7,opacity:0.9}} />
                <Polyline positions={pathCoords}
                  pathOptions={{color:'#3B82F6',weight:4,opacity:0.7}} />
              </>
            )}

            {/* Alt routes */}
            {altRoutes.map((r,i) => {
              const c = (r.path_coords||[]).map(p=>[p.lat,p.lng])
              return c.length>1 ? (
                <Polyline key={i} positions={c}
                  pathOptions={{color:['#6366F1','#F59E0B','#8B5CF6'][i],weight:i===0?5:3,opacity:0.55,dashArray:'8,5'}} />
              ) : null
            })}

            {/* Source */}
            {source?.lat && (
              <CircleMarker center={[source.lat,source.lng]} radius={13}
                pathOptions={{color:'white',weight:3,fillColor:'#16A34A',fillOpacity:1}}>
                <Popup><div style={{padding:6,color:'#1e293b'}}>🟢 <b>{source.name}</b><br/><small style={{color:'#64748b'}}>Starting point</small></div></Popup>
              </CircleMarker>
            )}

            {/* Waypoints */}
            {waypoints.map((wp,i) => wp.lat && (
              <CircleMarker key={wp.id} center={[wp.lat,wp.lng]} radius={9}
                pathOptions={{color:'white',weight:2,fillColor:'#D97706',fillOpacity:1}}>
                <Popup><div style={{padding:6,color:'#1e293b'}}>📌 Via {i+1}: <b>{wp.name}</b></div></Popup>
              </CircleMarker>
            ))}

            {/* Destination */}
            {dest?.lat && (
              <CircleMarker center={[dest.lat,dest.lng]} radius={13}
                pathOptions={{color:'white',weight:3,fillColor:'#DC2626',fillOpacity:1}}>
                <Popup><div style={{padding:6,color:'#1e293b'}}>🔴 <b>{dest.name}</b><br/><small style={{color:'#64748b'}}>Destination</small></div></Popup>
              </CircleMarker>
            )}

            {/* "You Are Here" — Google Maps style pulsing blue dot */}
            {userPos && (() => {
              const youAreHereIcon = L.divIcon({
                className: '',
                html: `
                  <div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;">
                    <div style="position:absolute;width:40px;height:40px;border-radius:50%;background:rgba(59,130,246,0.2);animation:youHerePulse 2s ease-out infinite;"></div>
                    <div style="position:absolute;width:22px;height:22px;border-radius:50%;background:#3B82F6;border:3px solid white;box-shadow:0 2px 8px rgba(59,130,246,0.6);"></div>
                    <div style="position:absolute;bottom:44px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#1D4ED8;color:white;font-size:11px;font-weight:700;padding:4px 10px;border-radius:20px;box-shadow:0 2px 8px rgba(0,0,0,0.25);font-family:system-ui,sans-serif;letter-spacing:0.3px;">
                      📍 You are here
                    </div>
                  </div>
                `,
                iconSize: [40, 40],
                iconAnchor: [20, 20],
              })
              return (
                <Marker position={[userPos.lat, userPos.lng]} icon={youAreHereIcon}>
                  <Popup>
                    <div style={{padding:6,color:'#1e293b'}}>
                      📍 <b>Your Location</b><br/>
                      <small style={{color:'#64748b'}}>±{userPos.acc}m accuracy</small>
                    </div>
                  </Popup>
                </Marker>
              )
            })()}

          </MapContainer>
        ) : (
          <div className={styles.mapLoad}>
            <Spinner size={44}/>
            <div className={styles.mapLoadText}>Loading {city.display}...</div>
            <div className={styles.mapLoadSub}>Fetching road network</div>
          </div>
        )}

        {/* Map legend */}
        <div className={styles.legend}>
          <div className={styles.legItem}><span style={{background:'#1D4ED8'}} className={styles.legDot}/>Route</div>
          <div className={styles.legItem}><span style={{background:'#EF4444'}} className={styles.legDot}/>Hospital</div>
          <div className={styles.legItem}><span style={{background:'#7C3AED'}} className={styles.legDot}/>Transport</div>
          <div className={styles.legItem}><span style={{background:'#D97706'}} className={styles.legDot}/>Market/Via</div>
          <div className={styles.legItem}><span style={{background:'#3B82F6',borderRadius:'50%',width:10,height:10,display:'inline-block',boxShadow:'0 0 0 4px rgba(59,130,246,0.25)'}} className={styles.legDot}/>You are here</div>
        </div>
      </div>
    </div>
  )
}
