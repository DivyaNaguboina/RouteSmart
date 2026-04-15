import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import CityPicker from '../components/map/CityPicker'
import styles from './Auth.module.css'

export default function Auth({ toast }) {
  const [tab, setTab]             = useState('login')
  const [email, setEmail]         = useState('')
  const [password, setPassword]   = useState('')
  const [name, setName]           = useState('')
  const [city, setCity]           = useState(null)
  const [loading, setLoading]     = useState(false)
  const [showPass, setShowPass]   = useState(false)

  const { login, register } = useAuth()
  const navigate = useNavigate()

  const handleLogin = async (e) => {
    e.preventDefault()
    if (!email || !password) { toast('⚠️ Enter email and password', 'warning'); return }
    setLoading(true)
    const res = await login(email, password)
    setLoading(false)
    if (res.error) { toast('❌ ' + res.error, 'error'); return }
    toast(`✅ Welcome back, ${res.user.name}!`, 'success')
    navigate(res.user.role === 'admin' ? '/admin' : '/')
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    if (!name || !email || !password) { toast('⚠️ Fill all fields', 'warning'); return }
    if (!city) { toast('⚠️ Select your city', 'warning'); return }
    if (password.length < 6) { toast('⚠️ Password must be at least 6 characters', 'warning'); return }
    setLoading(true)
    const res = await register(name, email, password, city.key, city.display)
    setLoading(false)
    if (res.error) { toast('❌ ' + res.error, 'error'); return }
    toast(`✅ Account created! Welcome, ${res.user.name}!`, 'success')
    navigate('/')
  }

  return (
    <div className={styles.page}>
      {/* Left panel — branding */}
      <div className={styles.left}>
        <div className={styles.logo}>
          <div className={styles.logoIcon}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="url(#lg)"/>
              <circle cx="12" cy="9" r="2.5" fill="white"/>
              <defs><linearGradient id="lg" x1="5" y1="2" x2="19" y2="22"><stop stopColor="#63AAFF"/><stop offset="1" stopColor="#34D399"/></linearGradient></defs>
            </svg>
          </div>
          <span className={styles.logoText}>Route<strong>Smart</strong></span>
        </div>

        <h1 className={styles.headline}>Navigate Any City.<br/>Know Every Road.</h1>
        <p className={styles.subline}>Real road networks. Real GPS. Real-time routing for every city in India — powered by custom DSA algorithms.</p>

        <div className={styles.features}>
          {[
            ['🗺', 'Any City in India',    'Real OpenStreetMap data for every city, town and campus'],
            ['⚡', 'Dijkstra\'s + A*',     'Custom-built algorithms — not black-box libraries'],
            ['📍', 'GPS Navigation',       'Snap to your real location, route to real destinations'],
            ['🚧', 'Live Traffic Updates', 'Community-reported incidents, road closures in real time'],
          ].map(([icon, title, desc]) => (
            <div key={title} className={styles.feature}>
              <span className={styles.featIcon}>{icon}</span>
              <div>
                <div className={styles.featTitle}>{title}</div>
                <div className={styles.featDesc}>{desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right panel — form */}
      <div className={styles.right}>
        <div className={styles.card}>
          {/* Tabs */}
          <div className={styles.tabs}>
            <button className={`${styles.tab} ${tab==='login'?styles.tabActive:''}`} onClick={()=>setTab('login')}>Sign In</button>
            <button className={`${styles.tab} ${tab==='register'?styles.tabActive:''}`} onClick={()=>setTab('register')}>Create Account</button>
          </div>

          {/* Login Form */}
          {tab === 'login' && (
            <form onSubmit={handleLogin} className={styles.form}>
              <h2 className={styles.formTitle}>Welcome back</h2>
              <p className={styles.formSub}>Sign in to your RouteSmart account</p>

              <div className={styles.field}>
                <label className={styles.label}>Email</label>
                <input className={styles.input} type="email" placeholder="you@example.com"
                  value={email} onChange={e=>setEmail(e.target.value)} autoFocus />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Password</label>
                <div className={styles.passWrap}>
                  <input className={styles.input} type={showPass?'text':'password'} placeholder="••••••••"
                    value={password} onChange={e=>setPassword(e.target.value)} />
                  <button type="button" className={styles.passToggle} onClick={()=>setShowPass(v=>!v)}>
                    {showPass?'🙈':'👁'}
                  </button>
                </div>
              </div>

              <button className={styles.submitBtn} type="submit" disabled={loading}>
                {loading ? '⏳ Signing in...' : '🔐 Sign In'}
              </button>

              <div className={styles.hint}>
                <div className={styles.hintBox}>
                  <div className={styles.hintTitle}>Demo Accounts</div>
                  <div className={styles.hintRow}><span>📍 Mahabubnagar:</span><span>user@demo.com / user123</span></div>
                  <div className={styles.hintRow}><span>📍 Hyderabad:</span><span>hyd@demo.com / hyd123</span></div>
                  <div className={styles.hintRow}><span>📍 Student:</span><span>student@demo.com / student123</span></div>
                </div>
              </div>
              <div style={{textAlign:'center',marginTop:16,fontSize:12,color:'var(--text-3)'}}>
                Are you an admin? <Link to="/admin-login" style={{color:'var(--amber)',fontWeight:600,textDecoration:'none'}}>Admin Login →</Link>
              </div>
            </form>
          )}

          {/* Register Form */}
          {tab === 'register' && (
            <form onSubmit={handleRegister} className={styles.form}>
              <h2 className={styles.formTitle}>Create your account</h2>
              <p className={styles.formSub}>Join RouteSmart — free forever</p>

              <div className={styles.field}>
                <label className={styles.label}>Full Name</label>
                <input className={styles.input} type="text" placeholder="Your name"
                  value={name} onChange={e=>setName(e.target.value)} autoFocus />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Email</label>
                <input className={styles.input} type="email" placeholder="you@example.com"
                  value={email} onChange={e=>setEmail(e.target.value)} />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Password</label>
                <div className={styles.passWrap}>
                  <input className={styles.input} type={showPass?'text':'password'} placeholder="Min 6 characters"
                    value={password} onChange={e=>setPassword(e.target.value)} />
                  <button type="button" className={styles.passToggle} onClick={()=>setShowPass(v=>!v)}>
                    {showPass?'🙈':'👁'}
                  </button>
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Your City</label>
                <CityPicker value={city} onChange={setCity} />
                {city && <div className={styles.cityChosen}>✅ {city.display}</div>}
              </div>

              <button className={styles.submitBtn} type="submit" disabled={loading}>
                {loading ? '⏳ Creating account...' : '🚀 Create Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
