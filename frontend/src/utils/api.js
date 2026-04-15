// utils/api.js
const BASE = '/api'

export function getToken() { return localStorage.getItem('rs_token') || '' }
export function getUser() {
  try {
    const raw = localStorage.getItem('rs_user')
    if (!raw || raw === 'null' || raw === 'undefined') return null
    const parsed = JSON.parse(raw)
    // Validate it has required fields
    if (!parsed || !parsed.id || !parsed.email) return null
    return parsed
  } catch { return null }
}
export function setAuth(token, user) { localStorage.setItem('rs_token', token); localStorage.setItem('rs_user', JSON.stringify(user)) }
export function clearAuth() { localStorage.removeItem('rs_token'); localStorage.removeItem('rs_user') }

function authH() { return { 'Content-Type':'application/json', 'Authorization':`Bearer ${getToken()}` } }
function baseH() { return { 'Content-Type':'application/json' } }

async function post(url, body, auth=false) {
  const res = await fetch(BASE+url, { method:'POST', headers: auth ? authH() : baseH(), body: JSON.stringify(body) })
  return res.json()
}
async function get(url, auth=false) {
  const res = await fetch(BASE+url, { headers: auth ? authH() : {} })
  return res.json()
}

export const api = {
  // Auth
  register:       b          => post('/auth/register', b),
  login:          b          => post('/auth/login', b),
  logout:         ()         => post('/auth/logout', {}, true),
  me:             ()         => get('/auth/me', true),

  // Cities
  getCities:      ()         => get('/cities'),
  searchCities:   q          => get(`/cities/search?q=${encodeURIComponent(q)}`),
  loadCity:       (k,d)      => post('/cities/load', { city_key:k, city_display:d }),
  getCachedCities:()         => get('/cities/cached'),

  // Graph
  getGraph:       (c,d='')   => get(`/graph?city=${encodeURIComponent(c)}&city_display=${encodeURIComponent(d)}`),

  // Search
  geocode:        (q,c='')   => get(`/geocode?q=${encodeURIComponent(q)}&city=${encodeURIComponent(c)}`),
  searchNodes:    (q,c)      => get(`/search?q=${encodeURIComponent(q)}&city=${encodeURIComponent(c)}`),

  // Routing
  getRoute:       b          => post('/route', b),
  getAlternatives:b          => post('/route/alternatives', b),
  getMultiStop:   b          => post('/route/multistop', b),
  compare:        b          => post('/route/compare', b),
  nearestNode:    (lat,lng,c)=> post('/nearest-node', {lat,lng,city:c}),

  // Traffic (login required)
  blockRoad:      b          => post('/traffic/block', b, true),
  unblockRoad:    b          => post('/traffic/unblock', b, true),
  setTraffic:     b          => post('/traffic/set', b, true),
  getBlocked:     c          => get(`/traffic/blocked?city=${encodeURIComponent(c)}`),

  // Incidents
  getIncidents:   c          => get(`/incidents?city=${encodeURIComponent(c)}`),
  reportIncident: b          => post('/incidents/report', b),
  upvoteIncident: id         => post(`/incidents/${id}/upvote`, {}),
  resolveIncident:id         => post(`/incidents/${id}/resolve`, {}),

  // Analytics
  getHistory:     c          => get(`/history?city=${encodeURIComponent(c)}`, true),
  getPopular:     c          => get(`/popular-routes?city=${encodeURIComponent(c)}`),
  getStats:       c          => get(`/stats?city=${encodeURIComponent(c)}`),

  // Journey Memory
  getJourneys:      c     => get(`/journeys?city=${encodeURIComponent(c)}`, true),
  getFrequentJourneys: c  => get(`/journeys/frequent?city=${encodeURIComponent(c)}`, true),
  saveJourney:      b     => post('/journeys/save', b, true),
  deleteJourney:    id    => fetch('/api/journeys/'+id, {method:'DELETE', headers:{Authorization:`Bearer ${getToken()}`}}).then(r=>r.json()),
  clearJourneys:    ()    => fetch('/api/journeys/clear', {method:'DELETE', headers:{Authorization:`Bearer ${getToken()}`}}).then(r=>r.json()),

  // Admin
  adminUsers:     ()         => get('/admin/users', true),
  adminLog:       c          => get(`/admin/log?city=${encodeURIComponent(c)}`, true),
  clearCache:     ()         => post('/admin/clear-cache', {}, true),
  reloadCity:     (k,d)      => post('/admin/reload-city', {city_key:k,city_display:d}, true),
}
