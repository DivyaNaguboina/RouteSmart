// context/AuthContext.jsx
import React, { createContext, useContext, useState, useEffect } from 'react'
import { getUser, getToken, setAuth, clearAuth, api } from '../utils/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  // Initialize user from localStorage immediately — no loading flash
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('rs_user')
      return saved ? JSON.parse(saved) : null
    } catch { return null }
  })

  // loading is only true on very first app open with no cached user
  const [loading, setLoading] = useState(false)

  // Silently refresh user data from backend — NEVER log out on failure
  useEffect(() => {
    const token = getToken()
    if (!token) return  // no token = no user, nothing to verify

    // Background refresh — does NOT block rendering, does NOT clear auth on failure
    api.me()
      .then(u => {
        if (u && !u.error && u.id) {
          // Update local user data silently
          setUser(u)
          localStorage.setItem('rs_user', JSON.stringify(u))
        }
        // On any error — do nothing. User stays logged in with cached data.
        // They will get an error only when they try to use a specific feature.
      })
      .catch(() => {
        // Backend offline or network error — keep user logged in
        // App works with cached data
      })
  }, []) // Run once on mount, silently in background

  const login = async (email, password) => {
    const res = await api.login({ email, password })
    if (res.error) return { error: res.error }
    setAuth(res.token, res.user)
    setUser(res.user)
    return { user: res.user }
  }

  const register = async (name, email, password, city, city_display) => {
    const res = await api.register({ name, email, password, city, city_display })
    if (res.error) return { error: res.error }
    setAuth(res.token, res.user)
    setUser(res.user)
    return { user: res.user }
  }

  const logout = async () => {
    await api.logout().catch(() => {})
    clearAuth()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      login,
      register,
      logout,
      isAdmin: user?.role === 'admin'
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
