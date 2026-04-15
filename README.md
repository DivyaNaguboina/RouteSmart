# 🗺 RouteSmart v2.0 — Multi-Page React Application

## Project Structure

```
routesmart_v2/
  backend/                    ← Python Flask API
  │  app.py                   ← Run this to start backend
  │  city_data.json           ← Mahbubnagar city graph
  │  routesmart.db            ← Auto-created SQLite database
  │  graph/
  │  │  graph.py              ← Adjacency List graph
  │  │  dijkstra.py           ← Dijkstra's + Min-Heap
  │  │  astar.py              ← A* + Haversine GPS heuristic
  │  │  multi_stop.py         ← Greedy delivery optimizer
  │  search/
  │  │  trie.py               ← Trie + Levenshtein DP
  │  cache/
  │  │  lru_cache.py          ← LRU Cache (DLL + HashMap)
  │  models/
  │     database.py           ← SQLite helpers
  │
  frontend/                   ← React + Vite application
     src/
       pages/
         Navigate.jsx         ← Page 1: Route finder with map
         Dashboard.jsx        ← Page 2: City overview
         Delivery.jsx         ← Page 3: Multi-stop optimizer
         Incidents.jsx        ← Page 4: Community reports
         Analytics.jsx        ← Page 5: Charts & statistics
         Algorithm.jsx        ← Page 6: DSA visualizer
         Admin.jsx            ← Page 7: Control panel
       components/
         layout/Layout.jsx    ← Sidebar navigation + topbar
         map/NodeSearch.jsx   ← Autocomplete search component
         ui/index.jsx         ← Shared UI: Card, Button, Badge...
       hooks/
         useGraph.js          ← Graph data hook
         useToast.js          ← Toast notifications
       utils/
         api.js               ← All API calls
```

---

## Setup in 3 Steps

### Step 1 — Start Backend
```bash
cd routesmart_v2/backend
pip install flask flask-cors
python app.py
```
You should see: `✅ RouteSmart started — 25 nodes, 35 edges`

### Step 2 — Install & Start Frontend
```bash
cd routesmart_v2/frontend
npm install
npm run dev
```
Open browser: `http://localhost:3000`

### Step 3 — Use the App!

---

## 7 Pages Explained

| Page | What it does |
|------|-------------|
| 🧭 Navigate | Find routes with Dijkstra's or A*, GPS, alternatives, comparison |
| 🗺 Dashboard | Full city map with live traffic, blocked roads, incidents |
| 📦 Delivery | Multi-stop delivery optimizer with Greedy NN algorithm |
| ⚠️ Incidents | Community incident reporting with upvotes and resolution |
| 📊 Analytics | Bar charts, pie charts, route history table, cache stats |
| ⚡ Algorithms | Step-by-step path animation, Dijkstra vs A* comparison |
| ⚙️ Admin | Block roads, set traffic, clear cache, node reference |

---

## DSA Used (All Custom Implemented)

| Component | File | Complexity |
|-----------|------|-----------|
| Adjacency List Graph | graph/graph.py | O(V+E) space |
| Dijkstra's + Min-Heap | graph/dijkstra.py | O((V+E)logV) |
| A* + Haversine | graph/astar.py | O(E logV) |
| Trie Autocomplete | search/trie.py | O(L) lookup |
| Levenshtein DP | search/trie.py | O(M×N) |
| LRU Cache (DLL+HashMap) | cache/lru_cache.py | O(1) get/put |
| Greedy Nearest-Neighbor | graph/multi_stop.py | O(N²) |
