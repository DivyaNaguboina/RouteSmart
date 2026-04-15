"""
trie.py — Trie Data Structure for Location Autocomplete
DSA: Trie (Prefix Tree) + Min-Heap for ranked results
Time: O(L) insert/search where L = word length
"""

import heapq


class TrieNode:
    def __init__(self):
        self.children = {}       # char -> TrieNode
        self.is_end = False
        self.node_id = None      # graph node ID
        self.full_name = ""      # full location name
        self.search_count = 0    # popularity score


class Trie:
    def __init__(self):
        self.root = TrieNode()

    def insert(self, name, node_id):
        """Insert a location name into the Trie."""
        node = self.root
        for char in name.lower():
            if char not in node.children:
                node.children[char] = TrieNode()
            node = node.children[char]
        node.is_end = True
        node.node_id = node_id
        node.full_name = name

    def increment_search(self, name):
        """Increment popularity of a searched location."""
        node = self.root
        for char in name.lower():
            if char not in node.children:
                return
            node = node.children[char]
        if node.is_end:
            node.search_count += 1

    def search_prefix(self, prefix, top_k=8):
        """
        Find all locations matching a prefix, ranked by popularity.
        Uses Min-Heap to return top-K results.
        """
        node = self.root
        for char in prefix.lower():
            if char not in node.children:
                return []  # no matches
            node = node.children[char]

        # Collect all words from this prefix node
        results = []
        self._collect_all(node, results)

        # Sort by search count (popularity) descending
        results.sort(key=lambda x: -x["count"])
        return results[:top_k]

    def _collect_all(self, node, results):
        """DFS to collect all complete words from a TrieNode."""
        if node.is_end:
            results.append({
                "name": node.full_name,
                "node_id": node.node_id,
                "count": node.search_count
            })
        for child in node.children.values():
            self._collect_all(child, results)

    def fuzzy_search(self, query, max_distance=2, top_k=5):
        """
        Spell-correction using Levenshtein distance DP.
        Finds locations even with typos.
        """
        all_words = []
        self._collect_all(self.root, all_words)

        heap = []  # (distance, name, node_id)
        for item in all_words:
            dist = levenshtein(query.lower(), item["name"].lower())
            if dist <= max_distance:
                heapq.heappush(heap, (dist, item["name"], item["node_id"]))

        results = []
        while heap and len(results) < top_k:
            dist, name, node_id = heapq.heappop(heap)
            results.append({"name": name, "node_id": node_id, "distance": dist})
        return results


def levenshtein(s1, s2):
    """
    Levenshtein Edit Distance — Dynamic Programming.
    Time: O(m*n), Space: O(m*n)
    Used for spell correction in search.
    """
    m, n = len(s1), len(s2)
    dp = [[0] * (n + 1) for _ in range(m + 1)]

    for i in range(m + 1):
        dp[i][0] = i
    for j in range(n + 1):
        dp[0][j] = j

    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if s1[i - 1] == s2[j - 1]:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                dp[i][j] = 1 + min(
                    dp[i - 1][j],      # deletion
                    dp[i][j - 1],      # insertion
                    dp[i - 1][j - 1]   # substitution
                )
    return dp[m][n]
