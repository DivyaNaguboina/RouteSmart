import React, { useState, useEffect } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useCity } from '../../context/CityContext'
import CityPicker from '../map/CityPicker'
import styles from './Layout.module.css'

// Navigation items
const USER_NAV = [
  { to:'/',          icon:'🧭', label:'Navigate',  gradient:'var(--grad-primary)' },
  { to:'/dashboard', icon:'🗺',  label:'Dashboard', gradient:'var(--grad-blue)'    },
  { to:'/delivery',  icon:'📦', label:'Delivery',  gradient:'var(--grad-amber)'   },
  { to:'/incidents', icon:'⚠️', label:'Incidents', gradient:'var(--grad-danger)'  },
  { to:'/analytics', icon:'📊', label:'Analytics', gradient:'var(--grad-success)' },
]

const ADMIN_NAV = [
  { to:'/admin',     icon:'⚙️', label:'Control',   gradient:'var(--grad-violet)'  },
  { to:'/incidents', icon:'⚠️', label:'Incidents', gradient:'var(--grad-danger)'  },
  { to:'/analytics', icon:'📊', label:'Analytics', gradient:'var(--grad-success)' },
  { to:'/dashboard', icon:'🗺',  label:'City Map',  gradient:'var(--grad-blue)'    },
]

export default function Layout({ children, toast }) {
  const [collapsed, setCollapsed] = useState(false)
  const [showCity,  setShowCity]  = useState(false)
  const [theme,     setTheme]     = useState(() => localStorage.getItem('rs_theme') || 'dark')

  const { user, logout, isAdmin } = useAuth()
  const { city, selectCity }      = useCity()
  const navigate = useNavigate()

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('rs_theme', theme)
  }, [theme])

  const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark')

  const handleLogout = async () => {
    await logout()
    toast('👋 Logged out', 'info')
    navigate('/auth')
  }

  const handleCityChange = (c) => {
    selectCity(c)
    setShowCity(false)
    toast(`🌍 Switched to ${c.display}`, 'success')
  }

  const allNav = isAdmin ? ADMIN_NAV : USER_NAV

  return (
    <div className={`${styles.shell} ${theme === 'light' ? styles.light : ''}`}>

      {/* ── SIDEBAR ── */}
      <aside className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''}`}>

        {/* Brand */}
        <div className={styles.brand}>
          <div className={styles.brandLogo}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <defs>
                <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
                  <stop stopColor="#6C63FF"/>
                  <stop offset="1" stopColor="#4FC3F7"/>
                </linearGradient>
              </defs>
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="url(#lg)"/>
              <circle cx="12" cy="9" r="2.5" fill="white"/>
            </svg>
          </div>
          {!collapsed && (
            <div className={styles.brandText}>
              <span className={styles.brandName}>Route<span className={styles.brandAccent}>Smart</span></span>
              <span className={styles.brandVer}>v4.0</span>
            </div>
          )}
          <button className={styles.collapseBtn} onClick={() => setCollapsed(v => !v)}>
            {collapsed ? '›' : '‹'}
          </button>
        </div>

        {/* City selector */}
        {!collapsed && (
          <div className={styles.citySection}>
            <button className={styles.cityBtn} onClick={() => setShowCity(v => !v)}>
              <div className={styles.cityDotWrap}>
                <span className={styles.cityDot} />
              </div>
              <span className={styles.cityLabel}>{city?.display || 'Select City'}</span>
              <span className={styles.cityChevron}>{showCity ? '▲' : '▼'}</span>
            </button>
            {showCity && (
              <div className={styles.cityPickerWrap}>
                <CityPicker value={city} onChange={handleCityChange} />
              </div>
            )}
          </div>
        )}

        {/* Nav */}
        <nav className={styles.nav}>
          <div className={styles.navLabel_}>
            {!collapsed && <span>{isAdmin ? 'Admin' : 'Menu'}</span>}
          </div>
          {allNav.map(item => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'}
              className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navActive : ''}`}>
              {({ isActive }) => (
                <>
                  <div className={styles.navIconWrap}
                    style={{ background: isActive ? item.gradient : 'transparent',
                             boxShadow: isActive ? '0 4px 12px rgba(108,99,255,0.3)' : 'none' }}>
                    <span className={styles.navIcon}>{item.icon}</span>
                  </div>
                  {!collapsed && (
                    <span className={`${styles.navLabel} ${isActive ? styles.navLabelActive : ''}`}>
                      {item.label}
                    </span>
                  )}
                  {!collapsed && isActive && <div className={styles.navActivePip} />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom section */}
        <div className={styles.sidebarBottom}>

          {/* Theme toggle */}
          <button className={styles.themeToggle} onClick={toggleTheme} title="Toggle theme">
            <span className={styles.themeIcon}>{theme === 'dark' ? '☀️' : '🌙'}</span>
            {!collapsed && <span className={styles.themeLabel}>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
          </button>

          {/* User card */}
          {user && (
            <div className={styles.userCard}>
              <div className={styles.userAvatar}
                style={{ background: isAdmin ? 'var(--grad-violet)' : 'var(--grad-primary)' }}>
                {user.name?.charAt(0).toUpperCase()}
              </div>
              {!collapsed && (
                <div className={styles.userInfo}>
                  <div className={styles.userName}>{user.name}</div>
                  <div className={styles.userRole}>{isAdmin ? '⚙️ Admin' : '👤 User'}</div>
                </div>
              )}
              {!collapsed && (
                <button className={styles.logoutBtn} onClick={handleLogout} title="Logout">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>
                  </svg>
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* ── MAIN ── */}
      <div className={styles.main}>

        {/* Top bar */}
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            {city ? (
              <div className={styles.cityPill}>
                <span className={styles.cityPillDot} />
                {city.display}
              </div>
            ) : (
              <div className={styles.cityPillEmpty}>🌍 No city selected</div>
            )}
          </div>
          <div className={styles.topbarRight}>
            <div className={styles.techBadge} style={{ background:'var(--blue-soft)', color:'var(--blue)', border:'1px solid rgba(79,195,247,0.2)' }}>
              ⚡ A* + Dijkstra's
            </div>
            <div className={styles.techBadge} style={{ background:'var(--green-soft)', color:'var(--green)', border:'1px solid rgba(56,239,125,0.2)' }}>
              🔍 Trie Search
            </div>
            <div className={styles.techBadge} style={{ background:'var(--purple-soft)', color:'var(--purple)', border:'1px solid rgba(167,139,250,0.2)' }}>
              💾 LRU Cache
            </div>
            {isAdmin && (
              <div className={styles.techBadge} style={{ background:'var(--orange-soft)', color:'var(--orange)', border:'1px solid rgba(255,210,0,0.2)' }}>
                ⚙️ Admin
              </div>
            )}
          </div>
        </header>

        <main className={styles.content}>
          {children}
        </main>
      </div>
    </div>
  )
}
