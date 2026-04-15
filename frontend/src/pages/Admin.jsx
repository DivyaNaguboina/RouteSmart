import React, { useState, useEffect } from 'react'
import { api } from '../utils/api'
import { useCity } from '../context/CityContext'
import { useAuth } from '../context/AuthContext'
import { Card, SectionHeader, Badge, Button, EmptyState } from '../components/ui/index'
import styles from './Admin.module.css'

export default function Admin({ toast }) {
  const { city } = useCity()
  const { user } = useAuth()
  const [graphData, setGraphData]   = useState(null)
  const [blocked, setBlocked]       = useState([])
  const [blockFrom, setBlockFrom]   = useState('')
  const [blockTo, setBlockTo]       = useState('')
  const [blockReason, setBlockReason] = useState('')
  const [trafficFrom, setTrafficFrom] = useState('')
  const [trafficTo, setTrafficTo]   = useState('')
  const [trafficMult, setTrafficMult] = useState(1)
  const [loading, setLoading]       = useState(false)

  const load = async () => {
    try {
      const [g, b] = await Promise.all([api.getGraph(city?.key || "", city?.display || ""), api.getBlocked(city?.key || "")])
      setGraphData(g); setBlocked(b)
    } catch { toast('❌ Backend offline', 'error') }
  }

  useEffect(() => { load() }, [city])

  const doBlock = async () => {
    if (!blockFrom || !blockTo) { toast('⚠️ Select both nodes', 'warning'); return }
    setLoading(true)
    await api.blockRoad({ from: parseInt(blockFrom), to: parseInt(blockTo), reason: blockReason })
    toast('🚧 Road blocked successfully', 'warning')
    setBlockFrom(''); setBlockTo(''); setBlockReason('')
    await load(); setLoading(false)
  }

  const doUnblock = async (from, to) => {
    await api.unblockRoad({ from, to })
    toast('✅ Road unblocked', 'success')
    await load()
  }

  const doTraffic = async () => {
    if (!trafficFrom || !trafficTo) { toast('⚠️ Select both nodes', 'warning'); return }
    setLoading(true)
    await api.setTraffic({ from: parseInt(trafficFrom), to: parseInt(trafficTo), multiplier: parseFloat(trafficMult) })
    toast('🔴 Traffic level updated — routes recalculated', 'warning')
    setTrafficFrom(''); setTrafficTo(''); setTrafficMult(1)
    await load(); setLoading(false)
  }

  const doClearCache = async () => {
    await api.clearCache()
    toast('⚡ Cache cleared — all routes will be recomputed fresh', 'info')
  }

  const trafficLabel = v => {
    const labels = { 1:'🟢 Normal', 1.5:'🟡 Light', 2:'🟠 Moderate', 2.5:'🔴 Heavy', 3:'🔴 Very Heavy', 3.5:'⛔ Severe', 4:'⛔ Standstill' }
    return labels[v] || v + 'x'
  }

  const nodeOpts = graphData?.nodes?.map(n =>
    <option key={n.id} value={n.id}>{n.name}</option>
  )

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h2 className={styles.title}>Admin Control Panel</h2>
        <p className={styles.sub}>Manage road closures, traffic levels, and system settings</p>
      </div>

      <div className={styles.grid}>

        {/* Block Road */}
        <Card className="fade-up">
          <SectionHeader icon="🚧" title="Block a Road" sub="Instantly removes road from all routing" />
          <div className={styles.formGroup}>
            <label className={styles.label}>From Node</label>
            <select className={styles.select} value={blockFrom} onChange={e => setBlockFrom(e.target.value)}>
              <option value="">Select source node</option>
              {nodeOpts}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label className={styles.label}>To Node</label>
            <select className={styles.select} value={blockTo} onChange={e => setBlockTo(e.target.value)}>
              <option value="">Select destination node</option>
              {nodeOpts}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label className={styles.label}>Reason (optional)</label>
            <input className={styles.input} placeholder="e.g. Road construction, Flood, Event..."
              value={blockReason} onChange={e => setBlockReason(e.target.value)} />
          </div>
          <Button variant="danger" size="md" onClick={doBlock} disabled={loading} className={styles.fullBtn}>
            🚧 Block This Road
          </Button>
        </Card>

        {/* Traffic Control */}
        <Card className="fade-up stagger-2">
          <SectionHeader icon="🔴" title="Set Traffic Level" sub="Increases edge weight to simulate congestion" />
          <div className={styles.formGroup}>
            <label className={styles.label}>From Node</label>
            <select className={styles.select} value={trafficFrom} onChange={e => setTrafficFrom(e.target.value)}>
              <option value="">Select node</option>
              {nodeOpts}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label className={styles.label}>To Node</label>
            <select className={styles.select} value={trafficTo} onChange={e => setTrafficTo(e.target.value)}>
              <option value="">Select node</option>
              {nodeOpts}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label className={styles.label}>Traffic Level — <strong style={{color:'var(--amber)'}}>{trafficLabel(trafficMult)}</strong></label>
            <input type="range" className={styles.slider} min="1" max="4" step="0.5" value={trafficMult}
              onChange={e => setTrafficMult(e.target.value)} />
            <div className={styles.sliderLabels}>
              <span>🟢 Normal</span><span>🟡 Light</span><span>🔴 Heavy</span><span>⛔ Standstill</span>
            </div>
          </div>
          <Button variant="ghost" size="md" onClick={doTraffic} disabled={loading} className={styles.fullBtn}
            style={{borderColor:'rgba(251,191,36,0.3)', color:'var(--amber)'}}>
            🔴 Apply Traffic Level
          </Button>
        </Card>

        {/* System Controls */}
        <Card className="fade-up stagger-3">
          <SectionHeader icon="⚙️" title="System Controls" sub="Cache and data management" />
          <div className={styles.sysCard} onClick={doClearCache}>
            <div className={styles.sysIcon}>⚡</div>
            <div className={styles.sysInfo}>
              <div className={styles.sysTitle}>Clear Route Cache</div>
              <div className={styles.sysSub}>Forces all routes to be recomputed from scratch</div>
            </div>
            <Button variant="secondary" size="sm">Clear</Button>
          </div>
          <div className={styles.sysCard} onClick={load}>
            <div className={styles.sysIcon}>🔄</div>
            <div className={styles.sysInfo}>
              <div className={styles.sysTitle}>Refresh Graph Data</div>
              <div className={styles.sysSub}>Reload city graph from server</div>
            </div>
            <Button variant="secondary" size="sm">Reload</Button>
          </div>

          {/* Graph stats */}
          <div className={styles.statsBox}>
            <div className={styles.statRow}><span>Total Nodes</span><strong className={styles.statV}>{graphData?.stats?.nodes ?? '—'}</strong></div>
            <div className={styles.statRow}><span>Total Edges</span><strong className={styles.statV}>{graphData?.stats?.edges ?? '—'}</strong></div>
            <div className={styles.statRow}><span>Blocked Roads</span><strong className={styles.statV} style={{color:'var(--rose)'}}>{blocked.length}</strong></div>
          </div>
        </Card>

        {/* Currently Blocked */}
        <Card className={`${styles.wideCard} fade-up stagger-4`}>
          <SectionHeader icon="🚧" title="Currently Blocked Roads" sub={`${blocked.length} roads closed`} />
          {blocked.length === 0
            ? <EmptyState icon="✅" title="No roads blocked" sub="All roads are open for routing" />
            : (
              <div className={styles.blockedTable}>
                <div className={styles.tHead}>
                  <span>From Node</span><span>To Node</span><span>Reason</span><span>Action</span>
                </div>
                {blocked.map((b, i) => {
                  const from = graphData?.nodes?.find(n => n.id === b.from_node)
                  const to   = graphData?.nodes?.find(n => n.id === b.to_node)
                  return (
                    <div key={i} className={`${styles.tRow} ${i%2===0?styles.even:''}`}>
                      <span className={styles.tNode}>{from?.name || 'Node ' + b.from_node}</span>
                      <span className={styles.tNode}>{to?.name || 'Node ' + b.to_node}</span>
                      <span className={styles.tReason}>{b.reason || '—'}</span>
                      <Button variant="success" size="sm" onClick={() => doUnblock(b.from_node, b.to_node)}>✓ Unblock</Button>
                    </div>
                  )
                })}
              </div>
            )
          }
        </Card>

        {/* Node Reference Table */}
        <Card className={`${styles.wideCard} fade-up stagger-5`}>
          <SectionHeader icon="📍" title="Node Reference Map" sub="All graph nodes with IDs for admin use" />
          <div className={styles.nodeGrid}>
            {graphData?.nodes?.map(n => (
              <div key={n.id} className={styles.nodeCard}>
                <div className={styles.nodeId}>#{n.id}</div>
                <div className={styles.nodeName}>{n.name}</div>
                <Badge color="volt">{n.type}</Badge>
              </div>
            ))}
          </div>
        </Card>

      </div>
    </div>
  )
}
