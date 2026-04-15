import React from 'react'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('RouteSmart Error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          height: '100vh', background: '#080E1A',
          color: '#F0F6FF', fontFamily: 'sans-serif',
          padding: 40, textAlign: 'center'
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>⚠️</div>
          <h2 style={{ fontSize: 22, marginBottom: 12, color: '#F87171' }}>
            Something went wrong
          </h2>
          <p style={{ fontSize: 14, color: '#8BA8C8', marginBottom: 24, maxWidth: 400 }}>
            The app encountered an error. This usually happens when the backend is not running.
          </p>
          <p style={{ fontSize: 13, color: '#475569', marginBottom: 24 }}>
            Make sure backend is running: <code style={{ color: '#63AAFF' }}>python app.py</code>
          </p>
          <button
            onClick={() => { this.setState({ hasError: false }); window.location.href = '/' }}
            style={{
              padding: '12px 28px', background: '#1A56CC',
              border: 'none', borderRadius: 8,
              color: 'white', fontSize: 14,
              fontWeight: 700, cursor: 'pointer'
            }}>
            🔄 Reload App
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
