"""
multi_stop.py — Multi-Stop Delivery Route Optimizer
DSA: Greedy Nearest-Neighbor + Dijkstra's for inter-stop distances
Optimizes order of visiting N delivery locations.
"""

from graph.dijkstra import dijkstra
import math


def optimize_delivery_route(graph, start_id, stop_ids, weight_type="dist"):
    """
    Find near-optimal order to visit all delivery stops.
    Uses Greedy Nearest-Neighbor heuristic.

    Args:
        graph: Graph object
        start_id: Starting node (depot / current location)
        stop_ids: List of delivery stop node IDs
        weight_type: "dist" or "time"

    Returns:
        Optimized route with full path details
    """
    if not stop_ids:
        return {"error": "No stops provided"}

    # ── Precompute all pairwise shortest paths ────────────────────────
    all_nodes = [start_id] + list(stop_ids)
    dist_matrix = {}  # (from, to) -> {distance, path}

    for i in all_nodes:
        for j in all_nodes:
            if i != j:
                result = dijkstra(graph, i, j, weight_type)
                dist_matrix[(i, j)] = result

    # ── Greedy nearest-neighbor ──────────────────────────────────────
    unvisited = set(stop_ids)
    current = start_id
    ordered_stops = []
    total_key = "total_distance_km" if weight_type == "dist" else "total_time_min"
    total = 0

    while unvisited:
        nearest = None
        nearest_cost = float('inf')

        for stop in unvisited:
            path_data = dist_matrix.get((current, stop), {})
            cost = path_data.get(total_key) or float('inf')
            if cost < nearest_cost:
                nearest_cost = cost
                nearest = stop

        if nearest is None:
            break

        ordered_stops.append(nearest)
        total += nearest_cost
        unvisited.remove(nearest)
        current = nearest

    # ── Build full combined path ─────────────────────────────────────
    full_path = []
    segments = []
    prev = start_id

    for stop in ordered_stops:
        segment = dist_matrix.get((prev, stop), {})
        seg_path = segment.get("path", [])

        if full_path and seg_path:
            seg_path = seg_path[1:]  # avoid duplicate junction node
        full_path.extend(seg_path)

        node_name = graph.nodes.get(stop, {}).get("name", str(stop))
        segments.append({
            "from": graph.nodes.get(prev, {}).get("name", str(prev)),
            "to": node_name,
            "distance_km": segment.get("total_distance_km"),
            "time_min": segment.get("total_time_min"),
            "sub_path": seg_path
        })
        prev = stop

    return {
        "ordered_stops": ordered_stops,
        "full_path": full_path,
        "segments": segments,
        "total_distance_km": round(total, 2) if weight_type == "dist" else None,
        "total_time_min": round(total, 1) if weight_type == "time" else None,
        "stops_count": len(ordered_stops),
        "algorithm": "Greedy Nearest-Neighbor"
    }
