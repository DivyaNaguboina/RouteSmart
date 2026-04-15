import React, { useState, useEffect, useRef } from 'react'
import { api } from '../utils/api'
import { useCity } from '../context/CityContext'
import { useAuth } from '../context/AuthContext'
import { Card, SectionHeader, Badge, Button, StatChip } from '../components/ui/index'
import NodeSearch from '../components/map/NodeSearch'
import styles from './Algorithm.module.css'

export default function Algorithm({ toast }) {
  const { city } = useCity()
  const { user } = useAuth()
  const [graphData, setGraphData]   = useState(null)
  const [source, setSource]         = useState(null)
  const [dest, setDest]             = useState(null)
  const [mode, setMode]             = useState('dist')
  const [result, setResult]         = useState(null)
  const [comparison, setComparison] = useState(null)
  const [loading, setLoading]       = useState(false)
  const [animStep, setAnimStep]     = useState(-1)
  const [isPlaying, setIsPlaying]   = useState(false)
  const animRef = useRef(null)

  useEffect(() => {
    city && api.getGraph(city.key, city.display).then(d => { if (d && !d.error) setGraphData(d) }).catch(() => toast('❌ Backend offline. Run: python app.py','error'))
  }, [])

  // Animation loop
  useEffect(() => {
    if (isPlaying && result) {
      animRef.current = setInterval(() => {
        setAnimStep(prev => {
          if (prev >= (result.path?.length || 0)) {
            setIsPlaying(false)
            clearInterval(animRef.current)
            return prev
          }
          return prev + 1
        })
      }, 600)
    }
    return () => clearInterval(animRef.current)
  }, [isPlaying, result])

  const runSingle = async () => {
    if (!source || !dest) { toast('⚠️ Select source and destination', 'warning'); return }
    setLoading(true); setResult(null); setComparison(null); setAnimStep(-1)
    try {
      const data = await api.getRoute({ source: source.id, destination: dest.id, algorithm: 'dijkstra', mode })
      setResult(data)
      toast('✅ Algorithm complete!', 'success')
    } catch { toast('❌ Error', 'error') }
    setLoading(false)
  }

  const runComparison = async () => {
    if (!source || !dest) { toast('⚠️ Select source and destination', 'warning'); return }
    setLoading(true); setResult(null); setComparison(null)
    try {
      const data = await api.compare({ source: source.id, destination: dest.id, mode })
      setComparison(data)
      toast('⚡ Comparison complete!', 'success')
    } catch { toast('❌ Error', 'error') }
    setLoading(false)
  }

  const startAnimation = () => { setAnimStep(0); setIsPlaying(true) }
  const stopAnimation  = () => { setIsPlaying(false); clearInterval(animRef.current) }
  const resetAnimation = () => { stopAnimation(); setAnimStep(-1) }

  const currentPath = result?.path?.slice(0, animStep) || []

  return (
    <div className={styles.page}>

      {/* Control panel */}
      <div className={styles.controls}>

        <Card className="fade-up">
          <SectionHeader icon="⚡" title="Algorithm Visualizer" sub="Step through Dijkstra's and A* in real time" />

          <NodeSearch placeholder="🟢 Source node" value={source} onChange={setSource} graphData={graphData} accentColor="#34D399" />
          <NodeSearch placeholder="🔴 Destination" value={dest}   onChange={setDest}   graphData={graphData} accentColor="#F87171" />

          <div className={styles.modeRow}>
            <button className={`${styles.modeBtn} ${mode==='dist'?styles.active:''}`} onClick={()=>setMode('dist')}>📏 Distance</button>
            <button className={`${styles.modeBtn} ${mode==='time'?styles.active:''}`} onClick={()=>setMode('time')}>⏱ Time</button>
          </div>

          <div className={styles.btnRow}>
            <Button variant="primary" size="md" onClick={runSingle} disabled={loading} className={styles.halfBtn}>
              ▶ Run Dijkstra's
            </Button>
            <Button variant="secondary" size="md" onClick={runComparison} disabled={loading} className={styles.halfBtn}>
              ⚡ Compare Both
            </Button>
          </div>
        </Card>

        {/* Animation controls */}
        {result && (
          <Card className="fade-up">
            <SectionHeader icon="🎬" title="Path Animation" sub="Watch the algorithm explore step by step" />
            <div className={styles.animProgress}>
              <div className={styles.animBar}>
                <div className={styles.animFill}
                  style={{ width: `${((animStep + 1) / (result.path?.length || 1)) * 100}%` }} />
              </div>
              <div className={styles.animSteps}>
                Step {Math.max(0, animStep)} / {result.path?.length || 0}
              </div>
            </div>
            <div className={styles.animBtns}>
              <Button variant="primary" size="sm" onClick={startAnimation} disabled={isPlaying}>▶ Play</Button>
              <Button variant="ghost"   size="sm" onClick={stopAnimation}  disabled={!isPlaying}>⏸ Pause</Button>
              <Button variant="ghost"   size="sm" onClick={resetAnimation}>↺ Reset</Button>
            </div>

            {animStep >= 0 && result.path?.[animStep] && (
              <div className={styles.currentStep}>
                <div className={styles.stepLabel}>Currently visiting:</div>
                <div className={styles.stepNode}>
                  {graphData?.nodes?.find(n => n.id === result.path[animStep])?.name || 'Node ' + result.path[animStep]}
                </div>
              </div>
            )}
          </Card>
        )}

        {/* DSA explanation */}
        <Card className="fade-up">
          <SectionHeader icon="📖" title="How It Works" />
          <div className={styles.dsaSteps}>
            {[
              { step:'1', title:"Initialize", desc:"Set distance to source = 0, all others = ∞. Add source to Min-Heap.", color:'volt' },
              { step:'2', title:"Extract Min", desc:"Pop node with smallest distance from Min-Heap — O(log V).", color:'mint' },
              { step:'3', title:"Relax Edges", desc:"For each neighbor: if dist[u] + w(u,v) < dist[v], update dist[v].", color:'amber' },
              { step:'4', title:"Push to Heap", desc:"Push updated neighbor with new distance into Min-Heap.", color:'violet' },
              { step:'5', title:"Repeat", desc:"Until destination is extracted or heap is empty.", color:'rose' },
              { step:'6', title:"Reconstruct", desc:"Trace parent pointers from destination back to source.", color:'mint' },
            ].map(s => (
              <div key={s.step} className={styles.dsaStep}>
                <div className={`${styles.dsaNum} ${styles['c_'+s.color]}`}>{s.step}</div>
                <div className={styles.dsaInfo}>
                  <div className={styles.dsaTitle}>{s.title}</div>
                  <div className={styles.dsaDesc}>{s.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Result panel */}
      <div className={styles.results}>

        {/* Single run result */}
        {result && (
          <Card className="fade-up">
            <SectionHeader icon="✅" title="Dijkstra's Result" />
            <div className={styles.statsRow}>
              <StatChip value={result.total_distance_km ?? '—'} label="km" color="volt" />
              <StatChip value={result.total_time_min ?? '—'}    label="min" color="mint" />
              <StatChip value={result.nodes_explored ?? '—'}    label="nodes explored" color="violet" />
              <StatChip value={result.path?.length ?? '—'}      label="path length" color="amber" />
            </div>

            {/* Path visualization */}
            <div className={styles.pathTitle}>Shortest Path Trace</div>
            <div className={styles.pathFlow}>
              {result.path?.map((nodeId, i) => {
                const node = graphData?.nodes?.find(n => n.id === nodeId)
                const isActive = i <= animStep
                return (
                  <React.Fragment key={nodeId}>
                    <div className={`${styles.pathNode} ${isActive ? styles.pathNodeActive : ''} ${i === 0 ? styles.pathNodeSource : ''} ${i === result.path.length-1 ? styles.pathNodeDest : ''}`}>
                      <div className={styles.pathNodeName}>{node?.name || nodeId}</div>
                      <div className={styles.pathNodeId}>#{nodeId}</div>
                    </div>
                    {i < result.path.length - 1 && (
                      <div className={`${styles.pathArrow} ${isActive ? styles.pathArrowActive : ''}`}>→</div>
                    )}
                  </React.Fragment>
                )
              })}
            </div>

            {/* Directions */}
            <div className={styles.pathTitle} style={{marginTop:16}}>Turn-by-Turn Directions</div>
            {result.directions?.map((d, i) => (
              <div key={i} className={styles.dirRow}>
                <div className={styles.dirNum}>{i+1}</div>
                <div className={styles.dirText}>{d}</div>
              </div>
            ))}
          </Card>
        )}

        {/* Comparison result */}
        {comparison && (
          <Card className="fade-up">
            <SectionHeader icon="⚡" title="Dijkstra vs A* Comparison" sub="Which algorithm is more efficient?" />
            <div className={styles.compareGrid}>
              {[
                { algo: "Dijkstra's", key: 'dijkstra', color: '#63AAFF' },
                { algo: 'A* Search',  key: 'astar',    color: '#34D399' }
              ].map(({ algo, key, color }) => {
                const r = comparison[key]
                const isWinner = key === 'astar' && comparison.comparison?.astar_efficiency_pct > 0
                  || key === 'dijkstra' && comparison.comparison?.astar_efficiency_pct <= 0
                return (
                  <div key={key} className={`${styles.compareCard} ${isWinner ? styles.winner : ''}`}
                    style={isWinner ? { borderColor: color } : {}}>
                    {isWinner && <div className={styles.winnerTag} style={{background:color,color:'#080E1A'}}>⚡ Winner</div>}
                    <div className={styles.compareName} style={{color}}>{algo}</div>
                    <div className={styles.compareMetrics}>
                      <div className={styles.cMetric}>
                        <div className={styles.cVal} style={{color}}>{r?.nodes_explored ?? '—'}</div>
                        <div className={styles.cLbl}>Nodes Explored</div>
                      </div>
                      <div className={styles.cMetric}>
                        <div className={styles.cVal} style={{color}}>{r?.total_distance_km ?? '—'}</div>
                        <div className={styles.cLbl}>Distance (km)</div>
                      </div>
                      <div className={styles.cMetric}>
                        <div className={styles.cVal} style={{color}}>{r?.total_time_min ?? '—'}</div>
                        <div className={styles.cLbl}>Time (min)</div>
                      </div>
                    </div>
                    <div className={styles.compareComplexity}>
                      <Badge color={key==='dijkstra'?'volt':'mint'}>
                        {key==='dijkstra' ? 'O((V+E) log V)' : 'O(E log V)'}
                      </Badge>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className={styles.efficiency}>
              <div className={styles.effLabel}>A* Efficiency Gain</div>
              <div className={styles.effBar}>
                <div className={styles.effFill}
                  style={{ width: Math.max(0, comparison.comparison?.astar_efficiency_pct || 0) + '%' }} />
              </div>
              <div className={styles.effPct}>
                {comparison.comparison?.astar_efficiency_pct > 0
                  ? `A* explored ${comparison.comparison.astar_efficiency_pct}% fewer nodes using GPS heuristic`
                  : 'Both algorithms performed similarly on this graph'}
              </div>
            </div>
          </Card>
        )}

        {/* Complexity reference */}
        <Card className="fade-up">
          <SectionHeader icon="📊" title="DSA Complexity Reference" sub="Time and space complexity of all algorithms used" />
          <div className={styles.complexTable}>
            {[
              { name:"Dijkstra's Algorithm", time:"O((V+E) log V)", space:"O(V)", ds:"Min-Heap + HashMap" },
              { name:"A* Search",            time:"O(E log V)",     space:"O(V)", ds:"Min-Heap + Heuristic" },
              { name:"Trie (Autocomplete)",  time:"O(L) lookup",    space:"O(N×L)", ds:"Prefix Tree" },
              { name:"LRU Cache",            time:"O(1) get/put",   space:"O(N)", ds:"DLL + HashMap" },
              { name:"Levenshtein DP",       time:"O(M×N)",         space:"O(M×N)", ds:"2D DP Table" },
              { name:"Greedy Nearest-Nbr",   time:"O(N²)",          space:"O(N)", ds:"Priority Queue" },
            ].map((row, i) => (
              <div key={i} className={`${styles.cRow} ${i%2===0?styles.cEven:''}`}>
                <div className={styles.cName}>{row.name}</div>
                <Badge color="volt">{row.time}</Badge>
                <Badge color="mint">{row.space}</Badge>
                <div className={styles.cDs}>{row.ds}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
