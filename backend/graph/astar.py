"""
astar.py — A* Pathfinding Algorithm
DSA: Min-Heap + Haversine Heuristic
Time Complexity: O(E log V) — faster than Dijkstra for single-target queries
"""

import heapq
import math


def haversine(lat1, lng1, lat2, lng2):
    """
    Calculate real-world distance in metres between two GPS coordinates.
    Used as the heuristic function for A*.
    """
    R = 6371000  # Earth radius in metres
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (math.sin(dphi / 2) ** 2 +
         math.cos(phi1) * math.cos(phi2) * math.sin(dlng / 2) ** 2)
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def astar(graph, source_id, dest_id, weight_type="dist"):
    """
    A* Algorithm — finds shortest path using heuristic to guide search.
    Explores fewer nodes than Dijkstra's by using geographical distance as hint.
    
    f(n) = g(n) + h(n)
    g(n) = actual cost from source to n
    h(n) = estimated cost from n to destination (Haversine distance)
    """
    if source_id not in graph.nodes or dest_id not in graph.nodes:
        return {"error": "Node not found", "path": [], "weight": float('inf')}

    dest_node = graph.nodes[dest_id]

    def heuristic(node_id):
        """Haversine distance from node to destination — admissible heuristic."""
        node = graph.nodes.get(node_id)
        if not node:
            return 0
        dist_m = haversine(node["lat"], node["lng"], dest_node["lat"], dest_node["lng"])
        if weight_type == "time":
            speed_mps = 8.33  # 30 km/h
            return dist_m / speed_mps
        return dist_m

    # ── Initialize ───────────────────────────────────────────────────
    g_score = {node: float('inf') for node in graph.nodes}
    g_score[source_id] = 0

    f_score = {node: float('inf') for node in graph.nodes}
    f_score[source_id] = heuristic(source_id)

    parent = {node: None for node in graph.nodes}
    road_taken = {}

    # Min-heap: (f_score, node_id)
    heap = [(f_score[source_id], source_id)]
    visited = set()
    nodes_explored = []

    # ── Main A* loop ─────────────────────────────────────────────────
    while heap:
        current_f, current_node = heapq.heappop(heap)

        if current_node in visited:
            continue
        visited.add(current_node)
        nodes_explored.append(current_node)

        # Reached destination
        if current_node == dest_id:
            break

        for neighbor in graph.get_neighbors(current_node, weight_type):
            to_node = neighbor["to"]
            tentative_g = g_score[current_node] + neighbor["weight"]

            if tentative_g < g_score[to_node]:
                g_score[to_node] = tentative_g
                f_score[to_node] = tentative_g + heuristic(to_node)
                parent[to_node] = current_node
                road_taken[to_node] = neighbor["road_name"]
                heapq.heappush(heap, (f_score[to_node], to_node))

    # ── Reconstruct path ─────────────────────────────────────────────
    if g_score[dest_id] == float('inf'):
        return {
            "error": "No path found",
            "path": [],
            "nodes_explored": len(nodes_explored)
        }

    path = []
    path_with_roads = []
    current = dest_id
    while current is not None:
        path.append(current)
        if current in road_taken:
            path_with_roads.append({"node": current, "via_road": road_taken[current]})
        current = parent[current]
    path.reverse()
    path_with_roads.reverse()

    # Build directions using shared helper from dijkstra module
    from graph.dijkstra import _build_directions
    directions = _build_directions(path_with_roads, graph, weight_type, g_score)

    return {
        "path": path,
        "path_with_roads": path_with_roads,
        "total_distance_km": round(g_score[dest_id] / 1000, 2) if weight_type == "dist" else None,
        "total_time_min": round(g_score[dest_id] / 60, 1) if weight_type == "time" else None,
        "nodes_explored": len(nodes_explored),
        "directions": directions,
        "algorithm": "A*"
    }


def find_nearest_node(user_lat, user_lng, graph):
    """
    Find the closest graph node to a GPS coordinate.
    DSA: Min-Heap for O(N log N) nearest-node extraction.
    """
    heap = []
    for node_id, node in graph.nodes.items():
        dist = haversine(user_lat, user_lng, node["lat"], node["lng"])
        heapq.heappush(heap, (dist, node_id))

    if not heap:
        return None

    closest_dist, closest_id = heapq.heappop(heap)
    node = graph.nodes[closest_id]

    return {
        "node_id": closest_id,
        "node_name": node["name"],
        "lat": node["lat"],
        "lng": node["lng"],
        "distance_metres": round(closest_dist, 1)
    }
