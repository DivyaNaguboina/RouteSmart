"""
dijkstra.py — Dijkstra's Shortest Path Algorithm
DSA: Min-Heap (Priority Queue) + HashMap
Time Complexity: O((V + E) log V)
Space Complexity: O(V)
"""

import heapq
import math


def dijkstra(graph, source_id, dest_id, weight_type="dist"):
    """
    Find shortest path from source to destination using Dijkstra's algorithm.
    
    Args:
        graph: Graph object with adjacency list
        source_id: Starting node ID
        dest_id: Target node ID
        weight_type: "dist" for shortest distance, "time" for fastest route
    
    Returns:
        dict with path (list of node IDs), total weight, path details
    """
    if source_id not in graph.nodes or dest_id not in graph.nodes:
        return {"error": "Node not found", "path": [], "weight": float('inf')}

    # ── Initialize ───────────────────────────────────────────────────
    # dist[node] = best known distance from source
    dist = {node: float('inf') for node in graph.nodes}
    dist[source_id] = 0

    # parent[node] = previous node in shortest path
    parent = {node: None for node in graph.nodes}

    # road_taken[node] = road name used to reach this node
    road_taken = {}

    # Min-heap: (distance, node_id)
    heap = [(0, source_id)]

    # visited set to avoid re-processing
    visited = set()

    # Track nodes explored (for visualization/stats)
    nodes_explored = []

    # ── Main Dijkstra loop ───────────────────────────────────────────
    while heap:
        current_dist, current_node = heapq.heappop(heap)

        # Skip if already processed with shorter path
        if current_node in visited:
            continue
        visited.add(current_node)
        nodes_explored.append(current_node)

        # Early termination — reached destination
        if current_node == dest_id:
            break

        # ── Relax all neighbors ──────────────────────────────────────
        for neighbor in graph.get_neighbors(current_node, weight_type):
            to_node = neighbor["to"]
            new_dist = current_dist + neighbor["weight"]

            if new_dist < dist[to_node]:
                dist[to_node] = new_dist
                parent[to_node] = current_node
                road_taken[to_node] = neighbor["road_name"]
                heapq.heappush(heap, (new_dist, to_node))

    # ── Reconstruct path ─────────────────────────────────────────────
    if dist[dest_id] == float('inf'):
        return {
            "error": "No path found — destination unreachable",
            "path": [],
            "weight": float('inf'),
            "nodes_explored": len(nodes_explored)
        }

    # Traceback from destination to source
    path = []
    path_with_roads = []
    current = dest_id
    while current is not None:
        path.append(current)
        if current in road_taken:
            path_with_roads.append({
                "node": current,
                "via_road": road_taken[current]
            })
        current = parent[current]
    path.reverse()
    path_with_roads.reverse()

    # Build readable turn-by-turn directions
    directions = _build_directions(path_with_roads, graph, weight_type, dist)

    return {
        "path": path,
        "path_with_roads": path_with_roads,
        "total_distance_m": dist[dest_id] if weight_type == "dist" else None,
        "total_time_s": dist[dest_id] if weight_type == "time" else None,
        "total_distance_km": round(dist[dest_id] / 1000, 2) if weight_type == "dist" else None,
        "total_time_min": round(dist[dest_id] / 60, 1) if weight_type == "time" else None,
        "nodes_explored": len(nodes_explored),
        "directions": directions,
        "algorithm": "Dijkstra"
    }


def dijkstra_top_k(graph, source_id, dest_id, k=3, weight_type="dist"):
    """
    Find top-K alternative shortest paths using Yen's algorithm (simplified).
    Returns k different paths from source to destination.
    """
    results = []
    blocked_edges = set()

    for i in range(k):
        result = dijkstra(graph, source_id, dest_id, weight_type)
        if result.get("error") or not result["path"]:
            break

        results.append(result)

        # Block last edge of this path to force alternative
        path = result["path"]
        if len(path) >= 2:
            last_edge = (path[-2], path[-1])
            graph.blocked.add(last_edge)
            blocked_edges.add(last_edge)

    # Restore all temporarily blocked edges
    for edge in blocked_edges:
        graph.blocked.discard(edge)

    return results


def _build_directions(path_with_roads, graph, weight_type, dist):
    """Build human-readable turn-by-turn directions."""
    if not path_with_roads:
        return []

    directions = []
    prev_road = None

    for i, step in enumerate(path_with_roads):
        node = graph.nodes.get(step["node"], {})
        road = step.get("via_road", "")

        if i == 0:
            directions.append(f"Start at {node.get('name', step['node'])}")
        elif road != prev_road and road:
            directions.append(f"Continue on {road} → {node.get('name', step['node'])}")
        
        prev_road = road

    if path_with_roads:
        last_node = graph.nodes.get(path_with_roads[-1]["node"], {})
        directions.append(f"Arrive at {last_node.get('name', '')}")

    return directions
