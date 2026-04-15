"""
app.py — RouteSmart v3 Backend
Multi-city, authenticated navigation platform.
Run: python app.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from flask import Flask, request, jsonify
from flask_cors import CORS
from functools import wraps

from graph.graph import Graph
from graph.dijkstra import dijkstra, dijkstra_top_k
from graph.astar import astar, find_nearest_node
from graph.multi_stop import optimize_delivery_route
from search.trie import Trie
from cache.lru_cache import LRUCache
from map_loader import load_graph_for_city, geocode_place, search_cities, POPULAR_CITIES
from models.database import (
    init_db, register_user, login_user, create_session,
    validate_token, logout_user, get_all_users,
    save_route, get_route_history, get_popular_routes,
    add_incident, get_incidents, upvote_incident, resolve_incident,
    block_road_db, unblock_road_db, get_blocked_roads,
    set_traffic_db, get_traffic_db,
    log_admin_action, get_admin_log,
    list_cached_cities,
    save_journey, get_journeys, get_frequent_journeys, delete_journey, clear_journey_history
)

app = Flask(__name__)
CORS(app, supports_credentials=True)

# ── In-memory graph store per city ───────────────────────
# city_key -> Graph object
city_graphs = {}
city_tries  = {}
route_cache = LRUCache(capacity=200)

# ── Auth decorators ───────────────────────────────────────
def get_current_user():
    token = request.headers.get("Authorization","").replace("Bearer ","")
    return validate_token(token)

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error":"Authentication required. Please login."}), 401
        return f(*args, user=user, **kwargs)
    return decorated

def admin_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error":"Authentication required."}), 401
        if user.get("role") != "admin":
            return jsonify({"error":"Admin access required."}), 403
        return f(*args, user=user, **kwargs)
    return decorated

# ── Graph loader helper ───────────────────────────────────
def get_graph(city_key, city_display=""):
    if city_key not in city_graphs:
        nodes, edges, err = load_graph_for_city(city_key, city_display or city_key)
        if not nodes:
            return None, None, "Could not load city graph"

        g = Graph()
        for nid, n in nodes.items():
            g.add_node(nid, n["name"], n["lat"], n["lng"], n.get("type", "junction"))
        for e in edges:
            g.add_edge(e["from"], e["to"], e["distance"],
                       e.get("road_name","Road"), e.get("bidirectional",True))

        # Restore blocked roads and traffic from DB
        for b in get_blocked_roads(city_key):
            g.block_road(b["from_node"], b["to_node"])
        for t in get_traffic_db(city_key):
            g.set_traffic(t["from_node"], t["to_node"], t["multiplier"])

        city_graphs[city_key] = g

        # Build trie
        t = Trie()
        for nid, n in nodes.items():
            t.insert(n["name"], nid)
        city_tries[city_key] = t

    return city_graphs[city_key], city_tries.get(city_key), None


# ════════════════════════════════════════════════════════════
#  AUTH ROUTES
# ════════════════════════════════════════════════════════════

@app.route("/api/auth/register", methods=["POST"])
def register():
    d = request.json
    name     = d.get("name","").strip()
    email    = d.get("email","").strip().lower()
    password = d.get("password","")
    city     = d.get("city","")
    city_display = d.get("city_display","")

    if not all([name, email, password, city]):
        return jsonify({"error":"All fields required"}), 400
    if len(password) < 6:
        return jsonify({"error":"Password must be at least 6 characters"}), 400

    user, err = register_user(name, email, password, city, city_display, role="user")
    if err:
        return jsonify({"error": err}), 409

    token = create_session(user["id"], user["role"])
    return jsonify({
        "token": token,
        "user": {
            "id": user["id"], "name": user["name"],
            "email": user["email"], "role": user["role"],
            "city": user["city"], "city_display": user["city_display"]
        }
    })


@app.route("/api/auth/login", methods=["POST"])
def login():
    d = request.json
    email    = d.get("email","").strip().lower()
    password = d.get("password","")

    user, err = login_user(email, password)
    if err:
        return jsonify({"error": err}), 401

    token = create_session(user["id"], user["role"])
    return jsonify({
        "token": token,
        "user": {
            "id": user["id"], "name": user["name"],
            "email": user["email"], "role": user["role"],
            "city": user["city"], "city_display": user["city_display"]
        }
    })


@app.route("/api/auth/logout", methods=["POST"])
@login_required
def logout(user):
    token = request.headers.get("Authorization","").replace("Bearer ","")
    logout_user(token)
    return jsonify({"status": "logged out"})


@app.route("/api/auth/me", methods=["GET"])
@login_required
def me(user):
    return jsonify({
        "id": user["id"], "name": user["name"],
        "email": user["email"], "role": user["role"],
        "city": user["city"], "city_display": user["city_display"]
    })


# ════════════════════════════════════════════════════════════
#  CITY ROUTES
# ════════════════════════════════════════════════════════════

@app.route("/api/cities", methods=["GET"])
def list_cities():
    return jsonify(POPULAR_CITIES)


@app.route("/api/cities/search", methods=["GET"])
def search_city():
    q = request.args.get("q","")
    return jsonify(search_cities(q))


@app.route("/api/cities/cached", methods=["GET"])
def cached_cities():
    return jsonify(list_cached_cities())


@app.route("/api/cities/load", methods=["POST"])
def load_city():
    d = request.json
    city_key     = d.get("city_key","")
    city_display = d.get("city_display","")
    force        = d.get("force", False)

    if not city_key:
        return jsonify({"error":"city_key required"}), 400

    g, t, err = get_graph(city_key, city_display)
    if err:
        return jsonify({"error": err}), 500

    return jsonify({
        "status": "loaded",
        "city_key": city_key,
        "nodes": g.node_count(),
        "edges": g.edge_count()
    })


@app.route("/api/graph", methods=["GET"])
def get_graph_data():
    city_key     = request.args.get("city","")
    city_display = request.args.get("city_display","")

    if not city_key:
        return jsonify({"error":"city parameter required"}), 400

    g, t, err = get_graph(city_key, city_display)
    if err:
        return jsonify({"error": err}), 500

    return jsonify(g.to_dict())


# ════════════════════════════════════════════════════════════
#  GEOCODING — search any real place
# ════════════════════════════════════════════════════════════

@app.route("/api/geocode", methods=["GET"])
def geocode():
    query     = request.args.get("q","").strip()
    city_hint = request.args.get("city","")
    if not query:
        return jsonify([])
    results = geocode_place(query, city_hint)
    return jsonify(results)


@app.route("/api/search", methods=["GET"])
def search_node():
    query    = request.args.get("q","").strip()
    city_key = request.args.get("city","")

    if not city_key:
        return jsonify([])

    g, t, err = get_graph(city_key)
    if err or not t:
        return jsonify([])

    if len(query) < 1:
        return jsonify([{"node_id": nid, "name": n["name"], "type": n.get("type","junction")}
                        for nid, n in list(g.nodes.items())[:15]])

    results = t.search_prefix(query, top_k=10)
    if not results and len(query) >= 3:
        results = t.fuzzy_search(query, max_distance=2, top_k=5)
        for r in results: r["fuzzy"] = True

    for r in results:
        node = g.nodes.get(r.get("node_id"))
        if node:
            r["lat"] = node["lat"]
            r["lng"] = node["lng"]
    return jsonify(results)


# ════════════════════════════════════════════════════════════
#  ROUTING
# ════════════════════════════════════════════════════════════

@app.route("/api/route", methods=["POST"])
def get_route():
    d        = request.json
    city_key = d.get("city","")
    src      = d.get("source")
    dst      = d.get("destination")
    algo     = d.get("algorithm","dijkstra")
    mode     = d.get("mode","dist")

    if not all([city_key, src, dst]):
        return jsonify({"error":"city, source and destination required"}), 400

    g, t, err = get_graph(city_key)
    if err: return jsonify({"error":err}), 500

    # Cache check
    cache_key = f"{algo}_{mode}_{city_key}_{src}_{dst}"
    cached = route_cache.get(cache_key)
    if cached:
        return jsonify({**cached, "from_cache": True})

    result = astar(g, src, dst, mode) if algo=="astar" else dijkstra(g, src, dst, mode)
    if result.get("error"):
        return jsonify(result), 404

    result["path_coords"] = [
        {"id":n,"lat":g.nodes[n]["lat"],"lng":g.nodes[n]["lng"],"name":g.nodes[n]["name"]}
        for n in result["path"] if n in g.nodes
    ]

    route_cache.put(cache_key, result)

    # Save history (auth optional)
    user = get_current_user()
    uid  = user["id"] if user else None
    save_route(uid, city_key,
               g.nodes.get(src,{}).get("name",str(src)),
               g.nodes.get(dst,{}).get("name",str(dst)),
               algo, result["path"],
               result.get("total_distance_km"),
               result.get("total_time_min"))

    return jsonify(result)


@app.route("/api/route/alternatives", methods=["POST"])
def get_alternatives():
    d        = request.json
    city_key = d.get("city","")
    src      = d.get("source")
    dst      = d.get("destination")
    mode     = d.get("mode","dist")

    g, t, err = get_graph(city_key)
    if err: return jsonify({"error":err}), 500

    results = dijkstra_top_k(g, src, dst, k=3, weight_type=mode)
    for r in results:
        r["path_coords"] = [
            {"id":n,"lat":g.nodes[n]["lat"],"lng":g.nodes[n]["lng"],"name":g.nodes[n]["name"]}
            for n in r.get("path",[]) if n in g.nodes
        ]
    return jsonify(results)


@app.route("/api/route/multistop", methods=["POST"])
def multi_stop():
    d        = request.json
    city_key = d.get("city","")
    start    = d.get("start")
    stops    = d.get("stops",[])
    mode     = d.get("mode","dist")

    if len(stops) < 2:
        return jsonify({"error":"Need at least 2 stops"}), 400

    g, t, err = get_graph(city_key)
    if err: return jsonify({"error":err}), 500

    result = optimize_delivery_route(g, start, stops, mode)
    result["path_coords"] = [
        {"id":n,"lat":g.nodes[n]["lat"],"lng":g.nodes[n]["lng"],"name":g.nodes[n]["name"]}
        for n in result.get("full_path",[]) if n in g.nodes
    ]
    return jsonify(result)


@app.route("/api/route/compare", methods=["POST"])
def compare():
    d        = request.json
    city_key = d.get("city","")
    src      = d.get("source")
    dst      = d.get("destination")
    mode     = d.get("mode","dist")

    g, t, err = get_graph(city_key)
    if err: return jsonify({"error":err}), 500

    dijk   = dijkstra(g, src, dst, mode)
    a_star = astar(g, src, dst, mode)
    for r in [dijk, a_star]:
        r["path_coords"] = [
            {"id":n,"lat":g.nodes[n]["lat"],"lng":g.nodes[n]["lng"],"name":g.nodes[n]["name"]}
            for n in r.get("path",[]) if n in g.nodes
        ]
    return jsonify({
        "dijkstra": dijk, "astar": a_star,
        "comparison": {
            "dijkstra_nodes": dijk.get("nodes_explored",0),
            "astar_nodes":    a_star.get("nodes_explored",0),
            "astar_efficiency_pct": round(
                (1 - a_star.get("nodes_explored",1)/max(dijk.get("nodes_explored",1),1))*100, 1
            )
        }
    })


@app.route("/api/nearest-node", methods=["POST"])
def nearest_node():
    d        = request.json
    lat      = float(d.get("lat"))
    lng      = float(d.get("lng"))
    city_key = d.get("city","")

    g, t, err = get_graph(city_key)
    if err: return jsonify({"error":err}), 500

    result = find_nearest_node(lat, lng, g)
    return jsonify(result) if result else (jsonify({"error":"No nodes"}), 404)


# ════════════════════════════════════════════════════════════
#  INCIDENTS — both users and admins can manage
# ════════════════════════════════════════════════════════════

@app.route("/api/incidents", methods=["GET"])
def get_all_incidents():
    city_key = request.args.get("city","")
    return jsonify(get_incidents(city_key or None))


@app.route("/api/incidents/report", methods=["POST"])
def report_incident():
    d        = request.json
    city_key = d.get("city","")
    user     = get_current_user()
    uid      = user["id"] if user else None
    frm      = d.get("from_node")
    to       = d.get("to_node")
    multiplier = float(d.get("multiplier", 2.5))

    add_incident(uid, city_key, frm, to,
                 d.get("road_name",""), d.get("type","other"),
                 d.get("description",""), d.get("lat"), d.get("lng"))

    # Apply traffic weight to graph and persist to DB
    g, t, err = get_graph(city_key)
    if not err and frm and to and frm != to:
        g.set_traffic(frm, to, multiplier)
        set_traffic_db(city_key, frm, to, multiplier)
        route_cache.clear()
    elif not err and frm:
        # Even single-point incident — mark neighbors as congested
        for neighbor in g.get_neighbors(frm):
            g.set_traffic(frm, neighbor["to"], min(multiplier, 2.0))
        route_cache.clear()

    return jsonify({"status":"reported", "traffic_applied": frm is not None})


@app.route("/api/incidents/<int:inc_id>/upvote", methods=["POST"])
def upvote(inc_id):
    upvote_incident(inc_id)
    return jsonify({"status":"upvoted"})


@app.route("/api/incidents/<int:inc_id>/resolve", methods=["POST"])
def resolve(inc_id):
    """Resolve incident and restore normal traffic on that road."""
    from models.database import get_conn
    conn = get_conn()
    inc = conn.execute("SELECT * FROM incidents WHERE id=?", (inc_id,)).fetchone()
    conn.close()

    resolve_incident(inc_id)

    # Restore traffic if road segment was affected
    if inc and inc["from_node"] and inc["to_node"] and inc["from_node"] != inc["to_node"]:
        city_key = inc["city_key"]
        g, t, err = get_graph(city_key)
        if not err:
            g.clear_traffic(inc["from_node"], inc["to_node"])
            # Also remove from DB
            from models.database import get_conn as gc2
            conn2 = gc2()
            conn2.execute(
                "DELETE FROM traffic_overrides WHERE city_key=? AND from_node=? AND to_node=?",
                (city_key, inc["from_node"], inc["to_node"])
            )
            conn2.commit(); conn2.close()
            route_cache.clear()

    return jsonify({"status":"resolved"})


# ════════════════════════════════════════════════════════════
#  TRAFFIC — users AND admins can block/set traffic
# ════════════════════════════════════════════════════════════

@app.route("/api/traffic/block", methods=["POST"])
@login_required
def block_road(user):
    d        = request.json
    city_key = d.get("city","")
    frm      = d.get("from")
    to       = d.get("to")
    reason   = d.get("reason","")

    g, t, err = get_graph(city_key)
    if err: return jsonify({"error":err}), 500

    g.block_road(frm, to)
    block_road_db(city_key, frm, to, reason, user["name"])
    route_cache.clear()

    if user["role"] == "admin":
        log_admin_action(user["id"], city_key, "block_road", f"{frm}→{to}: {reason}")

    return jsonify({"status":"blocked","from":frm,"to":to})


@app.route("/api/traffic/unblock", methods=["POST"])
@login_required
def unblock_road(user):
    d        = request.json
    city_key = d.get("city","")
    frm      = d.get("from")
    to       = d.get("to")

    g, t, err = get_graph(city_key)
    if err: return jsonify({"error":err}), 500

    g.unblock_road(frm, to)
    unblock_road_db(city_key, frm, to)
    route_cache.clear()

    if user["role"] == "admin":
        log_admin_action(user["id"], city_key, "unblock_road", f"{frm}→{to}")

    return jsonify({"status":"unblocked"})


@app.route("/api/traffic/set", methods=["POST"])
@login_required
def set_traffic(user):
    d        = request.json
    city_key = d.get("city","")
    frm      = d.get("from")
    to       = d.get("to")
    mult     = float(d.get("multiplier",1.0))

    g, t, err = get_graph(city_key)
    if err: return jsonify({"error":err}), 500

    g.set_traffic(frm, to, mult)
    set_traffic_db(city_key, frm, to, mult)
    route_cache.clear()

    if user["role"] == "admin":
        log_admin_action(user["id"], city_key, "set_traffic", f"{frm}→{to}: {mult}x")

    return jsonify({"status":"traffic updated","multiplier":mult})


@app.route("/api/traffic/blocked", methods=["GET"])
def get_blocked():
    city_key = request.args.get("city","")
    return jsonify(get_blocked_roads(city_key))


# ════════════════════════════════════════════════════════════
#  HISTORY & ANALYTICS
# ════════════════════════════════════════════════════════════

@app.route("/api/history", methods=["GET"])
def history():
    user     = get_current_user()
    city_key = request.args.get("city","")
    if user:
        return jsonify(get_route_history(user_id=user["id"]))
    return jsonify(get_route_history(limit=20))


@app.route("/api/popular-routes", methods=["GET"])
def popular():
    city_key = request.args.get("city","")
    return jsonify(get_popular_routes(city_key or None))


@app.route("/api/stats", methods=["GET"])
def stats():
    city_key = request.args.get("city","")
    g, t, err = get_graph(city_key) if city_key else (None, None, None)
    incidents_count = len(get_incidents(city_key or None))
    graph_stats = {}
    if g:
        gd = g.to_dict()
        graph_stats = gd.get("stats", {})
        graph_stats["active_incidents"] = incidents_count
    return jsonify({
        "graph": graph_stats,
        "cache": route_cache.stats(),
        "incidents": incidents_count
    })


# ════════════════════════════════════════════════════════════
#  JOURNEY MEMORY — BACKTRACKING FEATURE
# ════════════════════════════════════════════════════════════

@app.route("/api/journeys", methods=["GET"])
@login_required
def get_all_journeys(user):
    city_key = request.args.get("city", "")
    journeys = get_journeys(user["id"], city_key or None)
    return jsonify(journeys)


@app.route("/api/journeys/frequent", methods=["GET"])
@login_required
def get_top_journeys(user):
    city_key = request.args.get("city", "")
    journeys = get_frequent_journeys(user["id"], city_key or None)
    return jsonify(journeys)


@app.route("/api/journeys/save", methods=["POST"])
@login_required
def record_journey(user):
    d = request.json
    city_key = d.get("city", "")
    src_id   = d.get("source_id")
    src_name = d.get("source_name", "")
    dst_id   = d.get("dest_id")
    dst_name = d.get("dest_name", "")
    path     = d.get("path", [])
    dist     = d.get("distance_km")
    time     = d.get("time_min")
    transport = d.get("transport", "drive")

    if not all([city_key, src_id, dst_id]):
        return jsonify({"error": "Missing required fields"}), 400

    save_journey(user["id"], city_key, src_id, src_name, dst_id, dst_name,
                 path, dist, time, transport)
    return jsonify({"status": "saved"})


@app.route("/api/journeys/<int:journey_id>", methods=["DELETE"])
@login_required
def remove_journey(user, journey_id):
    delete_journey(journey_id, user["id"])
    return jsonify({"status": "deleted"})


@app.route("/api/journeys/clear", methods=["DELETE"])
@login_required
def clear_journeys(user):
    clear_journey_history(user["id"])
    return jsonify({"status": "cleared"})


# ════════════════════════════════════════════════════════════
#  ADMIN ONLY ROUTES
# ════════════════════════════════════════════════════════════

@app.route("/api/admin/users", methods=["GET"])
@admin_required
def admin_users(user):
    return jsonify(get_all_users())


@app.route("/api/admin/log", methods=["GET"])
@admin_required
def admin_log(user):
    city_key = request.args.get("city","")
    return jsonify(get_admin_log(city_key or None))


@app.route("/api/admin/clear-cache", methods=["POST"])
@admin_required
def clear_cache(user):
    route_cache.clear()
    log_admin_action(user["id"], "", "clear_cache", "")
    return jsonify({"status":"cache cleared"})


@app.route("/api/admin/reload-city", methods=["POST"])
@admin_required
def reload_city(user):
    d        = request.json
    city_key = d.get("city_key","")
    city_display = d.get("city_display","")
    if city_key in city_graphs:
        del city_graphs[city_key]
    if city_key in city_tries:
        del city_tries[city_key]
    nodes, edges, err = load_graph_for_city(city_key, city_display, force_reload=True)
    log_admin_action(user["id"], city_key, "reload_city", "")
    return jsonify({"status":"reloaded","nodes":len(nodes) if nodes else 0})


if __name__ == "__main__":
    init_db()
    print("✅ RouteSmart v3 — Multi-City Navigation Platform")
    print("   Default admin: admin@routesmart.com / admin123")
    print("   API running at: http://localhost:5000")
    app.run(debug=True, port=5000)
