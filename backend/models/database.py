"""
database.py — Complete SQLite Database with Auth
Users, Admins, Sessions, City Graphs, Routes, Incidents
"""
import sqlite3, json, hashlib, secrets
from datetime import datetime, timedelta

DB_PATH = "routesmart.db"

def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_conn()
    c = conn.cursor()
    c.executescript('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            city TEXT NOT NULL,
            city_display TEXT NOT NULL,
            role TEXT DEFAULT "user",
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_login TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token TEXT UNIQUE NOT NULL,
            role TEXT NOT NULL,
            expires_at TIMESTAMP NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS city_graphs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            city_key TEXT UNIQUE NOT NULL,
            city_display TEXT NOT NULL,
            nodes_json TEXT NOT NULL,
            edges_json TEXT NOT NULL,
            node_count INTEGER DEFAULT 0,
            edge_count INTEGER DEFAULT 0,
            downloaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS route_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            city_key TEXT,
            source_name TEXT,
            dest_name TEXT,
            algorithm TEXT,
            path TEXT,
            distance_km REAL,
            time_min REAL,
            searched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS incidents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            city_key TEXT NOT NULL,
            from_node TEXT,
            to_node TEXT,
            road_name TEXT,
            type TEXT,
            description TEXT,
            lat REAL,
            lng REAL,
            upvotes INTEGER DEFAULT 0,
            active INTEGER DEFAULT 1,
            reported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS blocked_roads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            city_key TEXT NOT NULL,
            from_node TEXT NOT NULL,
            to_node TEXT NOT NULL,
            reason TEXT,
            blocked_by TEXT DEFAULT "admin",
            blocked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS traffic_overrides (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            city_key TEXT NOT NULL,
            from_node TEXT NOT NULL,
            to_node TEXT NOT NULL,
            multiplier REAL DEFAULT 1.0,
            set_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS popular_routes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            city_key TEXT,
            route_key TEXT UNIQUE,
            source_name TEXT,
            dest_name TEXT,
            query_count INTEGER DEFAULT 1,
            last_queried TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS admin_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            admin_id INTEGER,
            city_key TEXT,
            action TEXT,
            details TEXT,
            performed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS journeys (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id        INTEGER NOT NULL,
            city_key       TEXT NOT NULL,
            source_id      TEXT NOT NULL,
            source_name    TEXT NOT NULL,
            dest_id        TEXT NOT NULL,
            dest_name      TEXT NOT NULL,
            path_json      TEXT NOT NULL,
            distance_km    REAL,
            time_min       REAL,
            transport_mode TEXT DEFAULT "drive",
            traveled_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            use_count      INTEGER DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS journeys (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id        INTEGER NOT NULL,
            city_key       TEXT NOT NULL,
            source_id      TEXT NOT NULL,
            source_name    TEXT NOT NULL,
            dest_id        TEXT NOT NULL,
            dest_name      TEXT NOT NULL,
            path_json      TEXT NOT NULL,
            distance_km    REAL,
            time_min       REAL,
            transport_mode TEXT DEFAULT 'drive',
            traveled_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            use_count      INTEGER DEFAULT 1
        );
    ''')
    # Default admin account
    admin_pass = hash_password("admin123")
    c.execute('INSERT OR IGNORE INTO users (name,email,password,city,city_display,role) VALUES (?,?,?,?,?,?)',
              ("Super Admin","admin@routesmart.com",admin_pass,"hyderabad_telangana_india","Hyderabad, India","admin"))

    # Pre-made demo user accounts
    demo_users = [
        ("Divya (Mahabubnagar)", "user@demo.com",     "user123",    "mahabubnagar_telangana_india","Mahabubnagar, Telangana","user"),
        ("Raj (Hyderabad)",      "hyd@demo.com",      "hyd123",     "hyderabad_telangana_india",  "Hyderabad, Telangana",  "user"),
        ("Student User",         "student@demo.com",  "student123", "mahabubnagar_telangana_india","Mahabubnagar, Telangana","user"),
    ]
    for name, email, pwd, city, city_display, role in demo_users:
        c.execute("INSERT OR IGNORE INTO users (name,email,password,city,city_display,role) VALUES (?,?,?,?,?,?)",
                  (name, email, hash_password(pwd), city, city_display, role))

    conn.commit()
    conn.close()

# ── Password ──────────────────────────────────────────────
def hash_password(p): return hashlib.sha256(p.encode()).hexdigest()
def verify_password(p,h): return hash_password(p)==h
def generate_token(): return secrets.token_hex(32)

# ── Auth ──────────────────────────────────────────────────
def register_user(name,email,password,city,city_display,role="user"):
    conn=get_conn()
    try:
        conn.execute('INSERT INTO users (name,email,password,city,city_display,role) VALUES (?,?,?,?,?,?)',
                     (name,email,hash_password(password),city,city_display,role))
        conn.commit()
        user=conn.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
        return dict(user),None
    except sqlite3.IntegrityError: return None,"Email already registered"
    finally: conn.close()

def login_user(email,password):
    conn=get_conn()
    user=conn.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
    conn.close()
    if not user: return None,"Email not found"
    if not verify_password(password,user["password"]): return None,"Incorrect password"
    return dict(user),None

def create_session(user_id,role):
    token=generate_token()
    expires=(datetime.now()+timedelta(days=7)).isoformat()
    conn=get_conn()
    conn.execute('INSERT INTO sessions (user_id,token,role,expires_at) VALUES (?,?,?,?)',(user_id,token,role,expires))
    conn.execute('UPDATE users SET last_login=? WHERE id=?',(datetime.now().isoformat(),user_id))
    conn.commit(); conn.close()
    return token

def validate_token(token):
    if not token: return None
    conn=get_conn()
    row=conn.execute('''SELECT u.*,s.token,s.expires_at FROM sessions s
                        JOIN users u ON s.user_id=u.id WHERE s.token=?''',(token,)).fetchone()
    conn.close()
    if not row: return None
    if datetime.fromisoformat(row["expires_at"])<datetime.now(): return None
    return dict(row)

def logout_user(token):
    conn=get_conn()
    conn.execute('DELETE FROM sessions WHERE token=?',(token,))
    conn.commit(); conn.close()

def get_all_users():
    conn=get_conn()
    rows=conn.execute('SELECT id,name,email,city_display,role,created_at,last_login FROM users ORDER BY created_at DESC').fetchall()
    conn.close()
    return [dict(r) for r in rows]

# ── City graphs ───────────────────────────────────────────
def save_city_graph(city_key,city_display,nodes,edges):
    conn=get_conn()
    conn.execute('INSERT OR REPLACE INTO city_graphs (city_key,city_display,nodes_json,edges_json,node_count,edge_count,downloaded_at) VALUES (?,?,?,?,?,?,?)',
                 (city_key,city_display,json.dumps(nodes),json.dumps(edges),len(nodes),len(edges),datetime.now().isoformat()))
    conn.commit(); conn.close()

def load_city_graph(city_key):
    conn=get_conn()
    row=conn.execute('SELECT * FROM city_graphs WHERE city_key=?',(city_key,)).fetchone()
    conn.close()
    if not row: return None,None
    return json.loads(row["nodes_json"]),json.loads(row["edges_json"])

def list_cached_cities():
    conn=get_conn()
    rows=conn.execute('SELECT city_key,city_display,node_count,edge_count,downloaded_at FROM city_graphs').fetchall()
    conn.close()
    return [dict(r) for r in rows]

# ── Routes ────────────────────────────────────────────────
def save_route(user_id,city_key,src,dst,algo,path,dist,time):
    conn=get_conn()
    conn.execute('INSERT INTO route_history (user_id,city_key,source_name,dest_name,algorithm,path,distance_km,time_min) VALUES (?,?,?,?,?,?,?,?)',
                 (user_id,city_key,src,dst,algo,json.dumps(path),dist,time))
    key=f"{city_key}_{src}_{dst}"
    conn.execute('INSERT INTO popular_routes (city_key,route_key,source_name,dest_name) VALUES (?,?,?,?) ON CONFLICT(route_key) DO UPDATE SET query_count=query_count+1,last_queried=CURRENT_TIMESTAMP',
                 (city_key,key,src,dst))
    conn.commit(); conn.close()

def get_route_history(user_id=None,city_key=None,limit=20):
    conn=get_conn()
    if user_id:
        rows=conn.execute('SELECT * FROM route_history WHERE user_id=? ORDER BY searched_at DESC LIMIT ?',(user_id,limit)).fetchall()
    else:
        rows=conn.execute('SELECT * FROM route_history ORDER BY searched_at DESC LIMIT ?',(limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_popular_routes(city_key=None,limit=10):
    conn=get_conn()
    if city_key:
        rows=conn.execute('SELECT * FROM popular_routes WHERE city_key=? ORDER BY query_count DESC LIMIT ?',(city_key,limit)).fetchall()
    else:
        rows=conn.execute('SELECT * FROM popular_routes ORDER BY query_count DESC LIMIT ?',(limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

# ── Incidents ─────────────────────────────────────────────
def add_incident(user_id,city_key,from_node,to_node,road_name,inc_type,desc,lat,lng):
    conn=get_conn()
    conn.execute('INSERT INTO incidents (user_id,city_key,from_node,to_node,road_name,type,description,lat,lng) VALUES (?,?,?,?,?,?,?,?,?)',
                 (user_id,city_key,from_node,to_node,road_name,inc_type,desc,lat,lng))
    conn.commit(); conn.close()

def get_incidents(city_key=None):
    conn=get_conn()
    if city_key:
        rows=conn.execute('SELECT * FROM incidents WHERE city_key=? AND active=1 ORDER BY reported_at DESC',(city_key,)).fetchall()
    else:
        rows=conn.execute('SELECT * FROM incidents WHERE active=1 ORDER BY reported_at DESC').fetchall()
    conn.close()
    return [dict(r) for r in rows]

def upvote_incident(inc_id):
    conn=get_conn(); conn.execute('UPDATE incidents SET upvotes=upvotes+1 WHERE id=?',(inc_id,)); conn.commit(); conn.close()

def resolve_incident(inc_id):
    conn=get_conn(); conn.execute('UPDATE incidents SET active=0 WHERE id=?',(inc_id,)); conn.commit(); conn.close()

# ── Traffic & Roads ───────────────────────────────────────
def block_road_db(city_key,from_node,to_node,reason,blocked_by):
    conn=get_conn()
    conn.execute('INSERT INTO blocked_roads (city_key,from_node,to_node,reason,blocked_by) VALUES (?,?,?,?,?)',
                 (city_key,str(from_node),str(to_node),reason,blocked_by))
    conn.commit(); conn.close()

def unblock_road_db(city_key,from_node,to_node):
    conn=get_conn()
    conn.execute('DELETE FROM blocked_roads WHERE city_key=? AND from_node=? AND to_node=?',(city_key,str(from_node),str(to_node)))
    conn.commit(); conn.close()

def get_blocked_roads(city_key):
    conn=get_conn()
    rows=conn.execute('SELECT * FROM blocked_roads WHERE city_key=?',(city_key,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def set_traffic_db(city_key,from_node,to_node,multiplier):
    conn=get_conn()
    conn.execute('INSERT OR REPLACE INTO traffic_overrides (city_key,from_node,to_node,multiplier) VALUES (?,?,?,?)',
                 (city_key,str(from_node),str(to_node),multiplier))
    conn.commit(); conn.close()

def get_traffic_db(city_key):
    conn=get_conn()
    rows=conn.execute('SELECT * FROM traffic_overrides WHERE city_key=?',(city_key,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def log_admin_action(admin_id,city_key,action,details=""):
    conn=get_conn()
    conn.execute('INSERT INTO admin_log (admin_id,city_key,action,details) VALUES (?,?,?,?)',(admin_id,city_key,action,details))
    conn.commit(); conn.close()

def get_admin_log(city_key=None,limit=50):
    conn=get_conn()
    if city_key:
        rows=conn.execute('SELECT l.*,u.name as admin_name FROM admin_log l LEFT JOIN users u ON l.admin_id=u.id WHERE l.city_key=? ORDER BY l.performed_at DESC LIMIT ?',(city_key,limit)).fetchall()
    else:
        rows=conn.execute('SELECT l.*,u.name as admin_name FROM admin_log l LEFT JOIN users u ON l.admin_id=u.id ORDER BY l.performed_at DESC LIMIT ?',(limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


# ── Journey Memory — Backtracking Feature ──────────────────
def save_journey(user_id, city_key, src_id, src_name, dst_id, dst_name, path, dist_km, time_min, transport='drive'):
    conn = get_conn()
    existing = conn.execute(
        "SELECT id FROM journeys WHERE user_id=? AND city_key=? AND source_id=? AND dest_id=? ORDER BY traveled_at DESC LIMIT 1",
        (user_id, city_key, src_id, dst_id)
    ).fetchone()
    if existing:
        conn.execute("UPDATE journeys SET use_count=use_count+1, traveled_at=CURRENT_TIMESTAMP, distance_km=?, time_min=? WHERE id=?",
                     (dist_km, time_min, existing['id']))
    else:
        conn.execute("INSERT INTO journeys (user_id,city_key,source_id,source_name,dest_id,dest_name,path_json,distance_km,time_min,transport_mode) VALUES (?,?,?,?,?,?,?,?,?,?)",
                     (user_id, city_key, src_id, src_name, dst_id, dst_name, json.dumps(path), dist_km, time_min, transport))
    conn.commit(); conn.close()

def get_journeys(user_id, city_key=None, limit=30):
    conn = get_conn()
    q = "SELECT * FROM journeys WHERE user_id=?"
    params = [user_id]
    if city_key: q += " AND city_key=?"; params.append(city_key)
    q += " ORDER BY traveled_at DESC LIMIT ?"; params.append(limit)
    rows = conn.execute(q, params).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_frequent_journeys(user_id, city_key=None, limit=5):
    conn = get_conn()
    q = "SELECT * FROM journeys WHERE user_id=?"
    params = [user_id]
    if city_key: q += " AND city_key=?"; params.append(city_key)
    q += " ORDER BY use_count DESC, traveled_at DESC LIMIT ?"; params.append(limit)
    rows = conn.execute(q, params).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def delete_journey(journey_id, user_id):
    conn = get_conn()
    conn.execute("DELETE FROM journeys WHERE id=? AND user_id=?", (journey_id, user_id))
    conn.commit(); conn.close()

def clear_journey_history(user_id):
    conn = get_conn()
    conn.execute("DELETE FROM journeys WHERE user_id=?", (user_id,))
    conn.commit(); conn.close()
