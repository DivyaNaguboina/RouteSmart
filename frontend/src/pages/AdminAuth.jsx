import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import styles from './AdminAuth.module.css'

export default function AdminAuth({ toast }) {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading]   = useState(false)

  const { login } = useAuth()
  const navigate  = useNavigate()

  const handleLogin = async (e) => {
    e.preventDefault()
    if (!email || !password) { toast('⚠️ Enter email and password', 'warning'); return }
    setLoading(true)
    const res = await login(email, password)
    setLoading(false)
    if (res.error) { toast('❌ ' + res.error, 'error'); return }
    if (res.user.role !== 'admin') {
      toast('❌ This login is for admins only. Please use the user login.', 'error')
      return
    }
    toast(`✅ Welcome, ${res.user.name}!`, 'success')
    navigate('/admin')
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>

        {/* Header */}
        <div className={styles.header}>
          <div className={styles.iconWrap}>⚙️</div>
          <h1 className={styles.title}>Admin Portal</h1>
          <p className={styles.sub}>RouteSmart Control Centre — Authorised Personnel Only</p>
        </div>

        {/* Warning banner */}
        <div className={styles.warning}>
          🔒 This portal is restricted to system administrators only. Regular users must use the
          <Link to="/auth" className={styles.userLink}> User Login</Link>.
        </div>

        {/* Form */}
        <form onSubmit={handleLogin} className={styles.form}>
          <div className={styles.field}>
            <label className={styles.label}>Admin Email</label>
            <input className={styles.input} type="email"
              placeholder="admin@routesmart.com"
              value={email} onChange={e => setEmail(e.target.value)} autoFocus />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Admin Password</label>
            <div className={styles.passWrap}>
              <input className={styles.input} type={showPass ? 'text' : 'password'}
                placeholder="••••••••"
                value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" className={styles.eye}
                onClick={() => setShowPass(v => !v)}>
                {showPass ? '🙈' : '👁'}
              </button>
            </div>
          </div>

          <button className={styles.btn} type="submit" disabled={loading}>
            {loading ? '⏳ Verifying...' : '⚙️ Sign In as Admin'}
          </button>
        </form>

        {/* What admin can do */}
        <div className={styles.capSection}>
          <div className={styles.capTitle}>Admin Capabilities</div>
          <div className={styles.capGrid}>
            {[
              ['🚧', 'Block & Unblock Roads'],
              ['🔴', 'Set Traffic Levels'],
              ['👥', 'Manage All Users'],
              ['📋', 'View Action Logs'],
              ['⚠️', 'Resolve Incidents'],
              ['⚡', 'Clear Route Cache'],
            ].map(([icon, text]) => (
              <div key={text} className={styles.cap}>
                <span>{icon}</span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Back to user login */}
        <div className={styles.footer}>
          Not an admin? <Link to="/auth" className={styles.userLink}>Go to User Login →</Link>
        </div>
      </div>
    </div>
  )
}
