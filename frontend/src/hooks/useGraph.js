// hooks/useGraph.js — Shared graph state across all pages
import { useState, useEffect, useCallback } from 'react'
import { api } from '../utils/api'

export function useGraph() {
  const [graphData, setGraphData]   = useState(null)
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)

  const loadGraph = useCallback(async () => {
    try {
      setLoading(true)
      const data = await api.getGraph()
      setGraphData(data)
      setLastUpdated(new Date())
      setError(null)
    } catch (e) {
      setError('Cannot connect to backend. Run: cd backend && python app.py')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadGraph() }, [loadGraph])

  return { graphData, loading, error, reload: loadGraph }
}
