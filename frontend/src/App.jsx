import React from 'react'
import ErrorBoundary from './components/ui/ErrorBoundary'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { CityProvider } from './context/CityContext'
import Layout from './components/layout/Layout'
import Auth from './pages/Auth'
import Navigate_ from './pages/Navigate'
import Dashboard from './pages/Dashboard'
import Delivery from './pages/Delivery'
import Incidents from './pages/Incidents'
import Analytics from './pages/Analytics'
import Admin from './pages/Admin'
import AdminAuth from './pages/AdminAuth'
import { useToast } from './hooks/useToast'
import ToastContainer from './components/ui/ToastContainer'

function ProtectedRoute({ children, adminOnly = false }) {
  const { user } = useAuth()
  // If no user in localStorage at all, redirect to login
  if (!user) return <Navigate to="/auth" replace />
  if (adminOnly && user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

function AppRoutes({ toast }) {
  const { user } = useAuth()

  return (
    <Routes>
      {/* Public auth page */}
      <Route path="/auth" element={
        user ? <Navigate to="/" replace /> : <Auth toast={toast} />
      } />

      {/* Protected app pages */}
      <Route path="/" element={
        <ProtectedRoute><Layout toast={toast}><Navigate_ toast={toast} /></Layout></ProtectedRoute>
      } />
      <Route path="/dashboard" element={
        <ProtectedRoute><Layout toast={toast}><Dashboard toast={toast} /></Layout></ProtectedRoute>
      } />
      <Route path="/delivery" element={
        <ProtectedRoute><Layout toast={toast}><Delivery toast={toast} /></Layout></ProtectedRoute>
      } />
      <Route path="/incidents" element={
        <ProtectedRoute><Layout toast={toast}><Incidents toast={toast} /></Layout></ProtectedRoute>
      } />
      <Route path="/analytics" element={
        <ProtectedRoute><Layout toast={toast}><Analytics toast={toast} /></Layout></ProtectedRoute>
      } />
      <Route path="/admin" element={
        <ProtectedRoute adminOnly><Layout toast={toast}><Admin toast={toast} /></Layout></ProtectedRoute>
      } />
      <Route path="/admin-login" element={
        user?.role === 'admin' ? <Navigate to="/admin" replace /> : <AdminAuth toast={toast} />
      } />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  const { toasts, toast } = useToast()

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <CityProvider>
            <AppRoutes toast={toast} />
            <ToastContainer toasts={toasts} />
          </CityProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
