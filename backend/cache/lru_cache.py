"""
lru_cache.py — LRU Cache using Doubly Linked List + HashMap
DSA: O(1) get and put operations
Caches recently computed routes for instant re-access.
"""


class DLLNode:
    """Doubly Linked List Node."""
    def __init__(self, key, value):
        self.key = key
        self.value = value
        self.prev = None
        self.next = None


class LRUCache:
    def __init__(self, capacity=50):
        self.capacity = capacity
        self.cache = {}  # key -> DLLNode (HashMap for O(1) lookup)

        # Sentinel head and tail nodes
        self.head = DLLNode(None, None)  # Most Recently Used end
        self.tail = DLLNode(None, None)  # Least Recently Used end
        self.head.next = self.tail
        self.tail.prev = self.head

        self.hits = 0
        self.misses = 0

    def get(self, key):
        """Get cached value. Move to front (most recently used)."""
        if key in self.cache:
            node = self.cache[key]
            self._move_to_front(node)
            self.hits += 1
            return node.value
        self.misses += 1
        return None

    def put(self, key, value):
        """Insert or update cache entry."""
        if key in self.cache:
            node = self.cache[key]
            node.value = value
            self._move_to_front(node)
        else:
            node = DLLNode(key, value)
            self.cache[key] = node
            self._add_to_front(node)

            # Evict LRU if over capacity
            if len(self.cache) > self.capacity:
                lru = self.tail.prev
                self._remove(lru)
                del self.cache[lru.key]

    def _add_to_front(self, node):
        node.prev = self.head
        node.next = self.head.next
        self.head.next.prev = node
        self.head.next = node

    def _remove(self, node):
        node.prev.next = node.next
        node.next.prev = node.prev

    def _move_to_front(self, node):
        self._remove(node)
        self._add_to_front(node)

    def stats(self):
        total = self.hits + self.misses
        hit_rate = round(self.hits / total * 100, 1) if total > 0 else 0
        return {
            "size": len(self.cache),
            "capacity": self.capacity,
            "hits": self.hits,
            "misses": self.misses,
            "hit_rate_pct": hit_rate
        }

    def clear(self):
        self.cache.clear()
        self.head.next = self.tail
        self.tail.prev = self.head
        self.hits = 0
        self.misses = 0
