// context/CityContext.jsx
import React, { createContext, useContext, useState } from 'react'

const CityContext = createContext(null)

export function CityProvider({ children }) {
  const [city, setCity] = useState(() => {
    try {
      const saved = localStorage.getItem('rs_city')
      return saved ? JSON.parse(saved) : null
    } catch { return null }
  })

  const selectCity = (cityObj) => {
    setCity(cityObj)
    if (cityObj) localStorage.setItem('rs_city', JSON.stringify(cityObj))
    else localStorage.removeItem('rs_city')
  }

  return (
    <CityContext.Provider value={{ city, selectCity }}>
      {children}
    </CityContext.Provider>
  )
}

export function useCity() {
  return useContext(CityContext)
}
