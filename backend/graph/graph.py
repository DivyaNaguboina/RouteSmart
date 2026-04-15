"""
graph.py — Core Graph Data Structure
Uses Adjacency List representation.
DSA: Weighted Directed Graph, O(V+E) space
"""

import math
import json
import os


class Graph:
    def __init__(self):
        # adjacency list: { node_id: [ {to, weight_dist, weight_time, road_name} ] }
        self.adj = {}
        # node data: { node_id: {id, name, lat, lng} }
        self.nodes = {}
        # blocked edges set: { (from, to) }
        self.blocked = set()
        # edge weight overrides (traffic): { (from, to): multiplier }
        self.traffic_weights = {}

    # ── Node operations ──────────────────────────────────────────────
    def add_node(self, node_id, name, lat, lng, node_type="junction"):
        self.nodes[node_id] = {"id": node_id, "name": name, "lat": lat, "lng": lng, "type": node_type}
        if node_id not in self.adj:
            self.adj[node_id] = []

    def get_node(self, node_id):
        return self.nodes.get(node_id)

    def get_all_nodes(self):
        return list(self.nodes.values())

    # ── Edge operations ──────────────────────────────────────────────
    def add_edge(self, from_id, to_id, distance_m, road_name="Road", bidirectional=True):
        """Add edge with distance in metres. Time estimated from distance."""
        speed_mps = 8.33  # ~30 km/h average city speed
        time_sec = distance_m / speed_mps

        edge = {
            "to": to_id,
            "weight_dist": distance_m,
            "weight_time": time_sec,
            "road_name": road_name
        }
        if from_id not in self.adj:
            self.adj[from_id] = []
        self.adj[from_id].append(edge)

        if bidirectional:
            reverse = {
                "to": from_id,
                "weight_dist": distance_m,
                "weight_time": time_sec,
                "road_name": road_name
            }
            if to_id not in self.adj:
                self.adj[to_id] = []
            self.adj[to_id].append(reverse)

    def get_neighbors(self, node_id, weight_type="dist"):
        """Return neighbors respecting blocked roads and traffic weights."""
        neighbors = []
        for edge in self.adj.get(node_id, []):
            to = edge["to"]
            if (node_id, to) in self.blocked:
                continue  # skip blocked road

            base_weight = edge[f"weight_{weight_type}"]
            # Apply traffic multiplier if exists
            multiplier = self.traffic_weights.get((node_id, to), 1.0)
            adjusted_weight = base_weight * multiplier

            neighbors.append({
                "to": to,
                "weight": adjusted_weight,
                "road_name": edge["road_name"],
                "is_congested": multiplier > 1.5
            })
        return neighbors

    def get_all_edges(self):
        """Return all edges for frontend rendering."""
        edges = []
        seen = set()
        for from_id, neighbors in self.adj.items():
            for edge in neighbors:
                to_id = edge["to"]
                key = tuple(sorted([from_id, to_id]))
                if key not in seen:
                    seen.add(key)
                    multiplier = self.traffic_weights.get((from_id, to_id), 1.0)
                    edges.append({
                        "from": from_id,
                        "to": to_id,
                        "distance": edge["weight_dist"],
                        "road_name": edge["road_name"],
                        "blocked": (from_id, to_id) in self.blocked,
                        "traffic_level": self._traffic_level(multiplier)
                    })
        return edges

    # ── Traffic controls ─────────────────────────────────────────────
    def block_road(self, from_id, to_id):
        self.blocked.add((from_id, to_id))
        self.blocked.add((to_id, from_id))

    def unblock_road(self, from_id, to_id):
        self.blocked.discard((from_id, to_id))
        self.blocked.discard((to_id, from_id))

    def set_traffic(self, from_id, to_id, multiplier):
        """multiplier: 1.0=normal, 2.0=heavy, 3.0=standstill"""
        self.traffic_weights[(from_id, to_id)] = multiplier
        self.traffic_weights[(to_id, from_id)] = multiplier

    def clear_traffic(self, from_id, to_id):
        self.traffic_weights.pop((from_id, to_id), None)
        self.traffic_weights.pop((to_id, from_id), None)

    def _traffic_level(self, multiplier):
        if multiplier >= 2.5:
            return "heavy"
        elif multiplier >= 1.5:
            return "moderate"
        return "light"

    # ── Stats ────────────────────────────────────────────────────────
    def node_count(self):
        return len(self.nodes)

    def edge_count(self):
        return sum(len(v) for v in self.adj.values()) // 2

    # ── Serialization ────────────────────────────────────────────────
    def to_dict(self):
        return {
            "nodes": self.get_all_nodes(),
            "edges": self.get_all_edges(),
            "stats": {
                "nodes": self.node_count(),
                "edges": self.edge_count(),
                "blocked_roads": len(self.blocked) // 2
            }
        }

    def load_from_json(self, filepath):
        with open(filepath, "r") as f:
            data = json.load(f)
        for n in data["nodes"]:
            self.add_node(n["id"], n["name"], n["lat"], n["lng"])
        for e in data["edges"]:
            self.add_edge(
                e["from"], e["to"], e["distance"],
                e.get("road_name", "Road"),
                e.get("bidirectional", True)
            )
        return self
