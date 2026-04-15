"""
map_loader.py — Real City Map Downloader
Downloads actual road networks from OpenStreetMap for ANY city in the world.
Uses OSMnx library. Falls back to Nominatim geocoding for place search.
"""
import json, math, hashlib, requests
from models.database import save_city_graph, load_city_graph

# ── Supported popular Indian cities (instant search suggestions) ──
# Supported cities and regions
POPULAR_CITIES = [
    {
        "key":     "mahabubnagar_district_telangana",
        "display": "Mahabubnagar District",
        "lat":     16.7388,
        "lng":     77.9956,
        "desc":    "Full district — Mahabubnagar city, Jadcherla, Shadnagar, Kothakota, villages"
    },
    {
        "key":     "hyderabad_telangana_india",
        "display": "Hyderabad, Telangana",
        "lat":     17.3850,
        "lng":     78.4867,
        "desc":    "State capital — HITEC City, Gachibowli, Banjara Hills, Charminar corridor"
    },
    {
        "key":     "mahabubnagar_telangana_india",
        "display": "Mahabubnagar City",
        "lat":     16.7388,
        "lng":     77.9956,
        "desc":    "City center only — detailed local map"
    },
]

def city_key_to_query(city_key):
    """Convert city_key like 'hyderabad_telangana_india' to 'Hyderabad, Telangana, India'"""
    return ", ".join(part.replace("_", " ").title() for part in city_key.split("_"))

def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    p1,p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2-lat1)
    dl = math.radians(lng2-lng1)
    a = math.sin(dp/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return R*2*math.atan2(math.sqrt(a), math.sqrt(1-a))

def load_graph_for_city(city_key, city_display, force_reload=False):
    """
    Load graph for a city. Uses cache if available.
    Downloads from OpenStreetMap if not cached.
    Returns (nodes_dict, edges_list, error_message)
    """
    # Try cache first
    if not force_reload:
        nodes, edges = load_city_graph(city_key)
        if nodes and edges:
            print(f"✅ Loaded {city_display} from cache: {len(nodes)} nodes, {len(edges)} edges")
            return nodes, edges, None

    print(f"⬇️  Downloading {city_display} from OpenStreetMap...")

    try:
        import osmnx as ox
        ox.settings.log_console = False
        ox.settings.use_cache = True

        query = city_key_to_query(city_key)
        G = ox.graph_from_place(query, network_type="drive", simplify=True)
        nodes_raw, edges_raw = ox.graph_to_gdfs(G)

        nodes = {}
        for node_id, row in nodes_raw.iterrows():
            nodes[str(node_id)] = {
                "id": str(node_id),
                "name": f"Junction {str(node_id)[-4:]}",
                "lat": float(row.geometry.y),
                "lng": float(row.geometry.x),
                "type": "junction"
            }

        edges = []
        seen = set()
        for (u, v, k), row in edges_raw.iterrows():
            key = (str(u), str(v))
            rev = (str(v), str(u))
            if key in seen: continue
            seen.add(key)
            seen.add(rev)

            name = row.get("name", "")
            if isinstance(name, list): name = name[0] if name else "Unnamed Road"
            if not name or str(name) == "nan": name = "Unnamed Road"

            length = float(row.get("length", 100))
            edges.append({
                "from": str(u),
                "to": str(v),
                "distance": round(length),
                "road_name": str(name),
                "bidirectional": True
            })

        save_city_graph(city_key, city_display, nodes, edges)
        print(f"✅ Downloaded {city_display}: {len(nodes)} nodes, {len(edges)} edges")
        return nodes, edges, None

    except ImportError:
        # OSMnx not installed — use fallback with sample data
        print("⚠️  OSMnx not installed. Using sample city data.")
        return _fallback_city_data(city_key, city_display)
    except Exception as e:
        print(f"❌ OSMnx download failed: {e}. Using fallback.")
        return _fallback_city_data(city_key, city_display)


def _fallback_city_data(city_key, city_display):
    """
    Fallback graph with REAL location names and REAL GPS coordinates
    for Mahabubnagar and Hyderabad.
    Used when OSMnx is not installed.
    Install osmnx for full road-level accuracy.
    """

    if city_key == "mahabubnagar_district_telangana":
        # Full district map with villages, towns, highways
        nodes = {
            # Mahabubnagar City
            "1":  {"id":"1",  "name":"Mahabubnagar Bus Stand",       "lat":16.7388, "lng":77.9956, "type":"transport"},
            "2":  {"id":"2",  "name":"Mahabubnagar Railway Station", "lat":16.7342, "lng":77.9889, "type":"transport"},
            "3":  {"id":"3",  "name":"Gandhi Chowk",                 "lat":16.7378, "lng":77.9942, "type":"market"},
            "4":  {"id":"4",  "name":"Government Hospital Mahbubnagar","lat":16.7415,"lng":77.9985,"type":"hospital"},
            "5":  {"id":"5",  "name":"District Collector Office",    "lat":16.7401, "lng":77.9970, "type":"building"},
            "6":  {"id":"6",  "name":"Mahabubnagar Court",           "lat":16.7425, "lng":77.9960, "type":"building"},
            # NH44 Corridor
            "10": {"id":"10", "name":"NH44 Mahabubnagar Junction",   "lat":16.7350, "lng":77.9910, "type":"gate"},
            "11": {"id":"11", "name":"Jadcherla Junction NH44",      "lat":16.8650, "lng":78.0150, "type":"gate"},
            "12": {"id":"12", "name":"Shadnagar Junction",           "lat":17.0650, "lng":78.2000, "type":"gate"},
            "13": {"id":"13", "name":"Kothur Junction",              "lat":17.1200, "lng":78.2400, "type":"gate"},
            "14": {"id":"14", "name":"Hyderabad ORR South",          "lat":17.2100, "lng":78.3200, "type":"gate"},
            # Jadcherla Town
            "20": {"id":"20", "name":"Jadcherla Bus Stand",          "lat":16.8700, "lng":78.0200, "type":"transport"},
            "21": {"id":"21", "name":"Jadcherla Railway Station",    "lat":16.8650, "lng":78.0100, "type":"transport"},
            "22": {"id":"22", "name":"Jadcherla Government Hospital","lat":16.8720, "lng":78.0250, "type":"hospital"},
            "23": {"id":"23", "name":"Jadcherla Market",             "lat":16.8680, "lng":78.0180, "type":"market"},
            # Shadnagar Town
            "30": {"id":"30", "name":"Shadnagar Bus Stand",          "lat":17.0700, "lng":78.2050, "type":"transport"},
            "31": {"id":"31", "name":"Shadnagar Government Hospital","lat":17.0730, "lng":78.2100, "type":"hospital"},
            "32": {"id":"32", "name":"Shadnagar Railway Station",    "lat":17.0620, "lng":78.1950, "type":"transport"},
            "33": {"id":"33", "name":"Shadnagar Market",             "lat":17.0680, "lng":78.2020, "type":"market"},
            # Kothakota
            "40": {"id":"40", "name":"Kothakota Town Centre",        "lat":16.6200, "lng":77.9000, "type":"market"},
            "41": {"id":"41", "name":"Kothakota Bus Stop",           "lat":16.6180, "lng":77.8980, "type":"transport"},
            # Narayanpet
            "50": {"id":"50", "name":"Narayanpet Bus Stand",         "lat":16.7450, "lng":77.4960, "type":"transport"},
            "51": {"id":"51", "name":"Narayanpet Market",            "lat":16.7430, "lng":77.4940, "type":"market"},
            # Achampet
            "60": {"id":"60", "name":"Achampet Town",                "lat":16.5550, "lng":78.5200, "type":"market"},
            "61": {"id":"61", "name":"Achampet Bus Stand",           "lat":16.5540, "lng":78.5180, "type":"transport"},
            # Wanaparthy
            "70": {"id":"70", "name":"Wanaparthy Bus Stand",         "lat":16.3620, "lng":78.0630, "type":"transport"},
            "71": {"id":"71", "name":"Wanaparthy Market",            "lat":16.3610, "lng":78.0620, "type":"market"},
            # Villages on key routes
            "80": {"id":"80", "name":"Palmoor Village",              "lat":16.8000, "lng":77.9800, "type":"building"},
            "81": {"id":"81", "name":"Devarkadra",                   "lat":16.6900, "lng":77.9500, "type":"market"},
            "82": {"id":"82", "name":"Balanagar Junction",           "lat":16.8200, "lng":78.0000, "type":"gate"},
            "83": {"id":"83", "name":"Maddur Village",               "lat":16.9200, "lng":78.0600, "type":"building"},
            "84": {"id":"84", "name":"Kistampet",                    "lat":16.9800, "lng":78.1200, "type":"building"},
            "85": {"id":"85", "name":"Kondurg",                      "lat":17.0000, "lng":78.1600, "type":"market"},
        }
        roads = [
            # NH44 Main Highway
            ("10","11","NH44 National Highway",5000),
            ("11","12","NH44 National Highway",8500),
            ("12","13","NH44 National Highway",4500),
            ("13","14","NH44 National Highway",7000),
            # City to NH44
            ("1","10","Mahabubnagar NH44 Road",3500),
            ("2","10","Railway Station Road",4200),
            ("3","1","Station Road",800),
            ("4","5","Hospital Road",600),
            ("5","6","Court Road",500),
            ("5","3","Collector Road",1200),
            # Jadcherla connections
            ("11","20","Jadcherla Town Road",1800),
            ("20","21","Bus Stand Railway Road",900),
            ("20","22","Hospital Road Jadcherla",1200),
            ("20","23","Market Road Jadcherla",600),
            # Shadnagar connections
            ("12","30","Shadnagar Town Road",2200),
            ("30","31","Hospital Road Shadnagar",800),
            ("30","32","Railway Station Road Shadnagar",1500),
            ("30","33","Market Road Shadnagar",600),
            # Villages on NH44
            ("10","80","Palmoor Road",6500),
            ("80","81","Devarkadra Road",8000),
            ("80","82","Balanagar Road",3000),
            ("82","11","NH44 Village Connector",4000),
            ("11","83","Maddur Village Road",5500),
            ("83","84","Village Road",5000),
            ("84","85","Kondurg Road",4000),
            ("85","12","Kondurg Shadnagar Road",5000),
            # District connections
            ("1","81","Devarkadra Road",12000),
            ("81","40","Kothakota Road",25000),
            ("40","41","Kothakota Internal",500),
            ("1","50","Narayanpet Road",55000),
            ("60","81","Achampet Road",45000),
            ("70","40","Wanaparthy Road",42000),
        ]
        # Build edges list (district roads have explicit distances)
        edges_list = []
        for entry in roads:
            u, v, road, dist = entry
            if u in nodes and v in nodes:
                edges_list.append({"from":u,"to":v,"distance":dist,"road_name":road,"bidirectional":True})
        edges = edges_list

    elif city_key == "mahabubnagar_telangana_india":
        nodes = {
            # ── Transport ──────────────────────────────────────────
            "1":  {"id":"1",  "name":"Mahabubnagar Bus Stand",           "lat":16.7388, "lng":77.9956, "type":"transport"},
            "2":  {"id":"2",  "name":"Mahabubnagar Railway Station",     "lat":16.7342, "lng":77.9889, "type":"transport"},
            "3":  {"id":"3",  "name":"RTC Bus Depot",                    "lat":16.7395, "lng":77.9948, "type":"transport"},
            # ── Hospitals / Medical ────────────────────────────────
            "10": {"id":"10", "name":"Government General Hospital",      "lat":16.7415, "lng":77.9985, "type":"hospital"},
            "11": {"id":"11", "name":"Mahabubnagar District Hospital",   "lat":16.7412, "lng":77.9980, "type":"hospital"},
            "12": {"id":"12", "name":"Mahabubnagar Medical College",     "lat":16.7420, "lng":77.9990, "type":"hospital"},
            "13": {"id":"13", "name":"108 Emergency Hospital",           "lat":16.7400, "lng":77.9965, "type":"hospital"},
            "14": {"id":"14", "name":"Primary Health Centre MBN",        "lat":16.7375, "lng":77.9935, "type":"hospital"},
            # ── Police ────────────────────────────────────────────
            "20": {"id":"20", "name":"Town Police Station",              "lat":16.7372, "lng":77.9958, "type":"police"},
            "21": {"id":"21", "name":"District SP Office",               "lat":16.7401, "lng":77.9962, "type":"police"},
            "22": {"id":"22", "name":"Traffic Police Post",              "lat":16.7380, "lng":77.9945, "type":"police"},
            "23": {"id":"23", "name":"Women Police Station",             "lat":16.7368, "lng":77.9955, "type":"police"},
            # ── Petrol Pumps ──────────────────────────────────────
            "30": {"id":"30", "name":"HP Petrol Pump NH44",              "lat":16.7350, "lng":77.9912, "type":"petrol"},
            "31": {"id":"31", "name":"Indian Oil Petrol Pump",           "lat":16.7365, "lng":77.9930, "type":"petrol"},
            "32": {"id":"32", "name":"BPCL Petrol Pump Bypass",         "lat":16.7325, "lng":77.9875, "type":"petrol"},
            "33": {"id":"33", "name":"Shell Petrol Station East",        "lat":16.7398, "lng":78.0005, "type":"petrol"},
            # ── Markets / Commercial ──────────────────────────────
            "40": {"id":"40", "name":"Gandhi Chowk Market",             "lat":16.7378, "lng":77.9942, "type":"market"},
            "41": {"id":"41", "name":"Main Bazaar",                     "lat":16.7370, "lng":77.9935, "type":"market"},
            "42": {"id":"42", "name":"Mahabubnagar Market Centre",      "lat":16.7410, "lng":77.9960, "type":"market"},
            "43": {"id":"43", "name":"Subhash Nagar Shopping Area",     "lat":16.7385, "lng":77.9970, "type":"market"},
            "44": {"id":"44", "name":"Old Town Market",                 "lat":16.7362, "lng":77.9930, "type":"market"},
            # ── Government Offices ────────────────────────────────
            "50": {"id":"50", "name":"District Collector Office",       "lat":16.7401, "lng":77.9970, "type":"government"},
            "51": {"id":"51", "name":"Zilla Parishad Office",           "lat":16.7418, "lng":77.9975, "type":"government"},
            "52": {"id":"52", "name":"Mahabubnagar Municipality",       "lat":16.7398, "lng":77.9955, "type":"government"},
            "53": {"id":"53", "name":"Court Complex",                   "lat":16.7425, "lng":77.9960, "type":"government"},
            "54": {"id":"54", "name":"Post Office Main",                "lat":16.7408, "lng":77.9952, "type":"government"},
            # ── Education ─────────────────────────────────────────
            "60": {"id":"60", "name":"SRSR College",                    "lat":16.7430, "lng":77.9968, "type":"education"},
            "61": {"id":"61", "name":"Mahabubnagar ITI College",        "lat":16.7432, "lng":77.9935, "type":"education"},
            "62": {"id":"62", "name":"Zilla Parishad High School",      "lat":16.7405, "lng":77.9940, "type":"education"},
            # ── Sports / Recreation ───────────────────────────────
            "70": {"id":"70", "name":"Mahabubnagar Stadium",            "lat":16.7445, "lng":77.9980, "type":"sports"},
            "71": {"id":"71", "name":"City Central Park",               "lat":16.7392, "lng":77.9962, "type":"sports"},
            # ── Junctions / Gates ─────────────────────────────────
            "80": {"id":"80", "name":"NH44 Highway Junction",           "lat":16.7350, "lng":77.9910, "type":"junction"},
            "81": {"id":"81", "name":"Jadcherla Road Junction",         "lat":16.7440, "lng":77.9945, "type":"junction"},
            "82": {"id":"82", "name":"Kurnool Road Junction",           "lat":16.7380, "lng":78.0010, "type":"junction"},
            "83": {"id":"83", "name":"Hyderabad Road Junction",         "lat":16.7330, "lng":77.9880, "type":"junction"},
            "84": {"id":"84", "name":"Cross Roads Centre",              "lat":16.7400, "lng":77.9950, "type":"junction"},
            "85": {"id":"85", "name":"Bypass Road Junction",            "lat":16.7320, "lng":77.9870, "type":"junction"},
            # ── Hotels / Fuel ─────────────────────────────────────
            "90": {"id":"90", "name":"Fire Station",                    "lat":16.7385, "lng":77.9945, "type":"emergency"},
            "91": {"id":"91", "name":"Sub Jail",                        "lat":16.7435, "lng":77.9955, "type":"government"},
            "92": {"id":"92", "name":"BSNL Office",                     "lat":16.7405, "lng":77.9940, "type":"government"},
            "93": {"id":"93", "name":"SBI Main Branch",                 "lat":16.7382, "lng":77.9950, "type":"market"},
        }
        roads = [
            # Transport connections
            ("1","40","Station Road"),("1","3","Bus Depot Road"),("1","20","Police Station Road"),
            ("1","80","NH44 Access Road"),("2","80","Railway NH44 Road"),("2","83","Hyderabad Road"),
            ("3","52","Municipal Road"),("3","84","Cross Roads"),
            # Hospital connections
            ("10","11","Hospital Complex Road"),("10","50","Collector Hospital Road"),
            ("11","12","Medical College Road"),("12","51","ZP Medical Road"),
            ("13","84","Emergency Road"),("14","44","PHC Market Road"),
            ("10","53","Court Hospital Road"),
            # Police connections
            ("20","40","Gandhi Chowk Police Road"),("20","22","Traffic Road"),
            ("21","50","SP Collector Road"),("21","84","SP Road"),
            ("22","1","Traffic Bus Stand Road"),("23","20","Women Police Road"),
            # Petrol connections
            ("30","80","NH44 Petrol Road"),("31","44","Old Town Petrol Road"),
            ("32","85","Bypass Petrol Road"),("33","82","East Petrol Road"),
            ("30","83","NH44 South Road"),
            # Market connections
            ("40","41","Market Road"),("40","84","Cross Market Road"),
            ("41","44","Bazaar Road"),("42","43","Shopping Road"),
            ("42","84","City Centre Road"),("43","10","Hospital Market Road"),
            # Government connections
            ("50","51","Govt Complex Road"),("50","10","Collector Hospital Road"),
            ("51","53","ZP Court Road"),("52","84","Municipal Road"),
            ("53","21","Court SP Road"),("54","42","Post Office Road"),
            # Education connections
            ("60","53","College Court Road"),("60","70","College Stadium Road"),
            ("61","80","ITI Highway Road"),("62","52","School Municipal Road"),
            # Sports connections
            ("70","51","Stadium ZP Road"),("71","52","Park Municipal Road"),
            # Junction connections
            ("80","85","NH44 Bypass Road"),("81","70","Jadcherla Stadium Road"),
            ("82","33","East Road"),("84","1","Central Bus Road"),
            ("84","93","SBI Road"),("84","40","Central Market Road"),
            # Emergency
            ("90","1","Fire Station Road"),("90","20","Fire Police Road"),
            ("91","53","Sub Jail Court Road"),("92","62","BSNL School Road"),
            ("93","40","Bank Market Road"),
        ]
    elif city_key == "hyderabad_telangana_india":
        nodes = {
            # ── Landmarks ─────────────────────────────────────────
            "1":  {"id":"1",  "name":"Charminar",                    "lat":17.3616, "lng":78.4747, "type":"landmark"},
            "2":  {"id":"2",  "name":"Hyderabad Railway Station",    "lat":17.3762, "lng":78.4762, "type":"transport"},
            "3":  {"id":"3",  "name":"Secunderabad Railway Station", "lat":17.4344, "lng":78.5012, "type":"transport"},
            "4":  {"id":"4",  "name":"MGBS Bus Stand",               "lat":17.3783, "lng":78.4796, "type":"transport"},
            "5":  {"id":"5",  "name":"Hitech City",                  "lat":17.4435, "lng":78.3772, "type":"landmark"},
            "6":  {"id":"6",  "name":"Gachibowli",                   "lat":17.4401, "lng":78.3489, "type":"landmark"},
            "7":  {"id":"7",  "name":"Banjara Hills",                "lat":17.4156, "lng":78.4347, "type":"market"},
            "8":  {"id":"8",  "name":"Ameerpet",                     "lat":17.4375, "lng":78.4483, "type":"transport"},
            # ── Hospitals ─────────────────────────────────────────
            "10": {"id":"10", "name":"Nizam's Institute of Medical Sciences","lat":17.4062,"lng":78.4691,"type":"hospital"},
            "11": {"id":"11", "name":"Yashoda Hospital Secunderabad","lat":17.4344,"lng":78.5010,"type":"hospital"},
            "12": {"id":"12", "name":"Apollo Hospital Jubilee Hills", "lat":17.4225, "lng":78.4084, "type":"hospital"},
            "13": {"id":"13", "name":"Gandhi Hospital",               "lat":17.3916, "lng":78.4776, "type":"hospital"},
            "14": {"id":"14", "name":"Osmania General Hospital",      "lat":17.3690, "lng":78.4740, "type":"hospital"},
            "15": {"id":"15", "name":"KIMS Hospital Gachibowli",      "lat":17.4401, "lng":78.3489, "type":"hospital"},
            # ── Police ────────────────────────────────────────────
            "20": {"id":"20", "name":"Hyderabad Police Commissionerate","lat":17.3850,"lng":78.4867,"type":"police"},
            "21": {"id":"21", "name":"Banjara Hills Police Station",  "lat":17.4156, "lng":78.4347, "type":"police"},
            "22": {"id":"22", "name":"Gachibowli Police Station",     "lat":17.4401, "lng":78.3489, "type":"police"},
            "23": {"id":"23", "name":"Ameerpet Police Station",       "lat":17.4375, "lng":78.4483, "type":"police"},
            "24": {"id":"24", "name":"LB Nagar Police Station",       "lat":17.3451, "lng":78.5478, "type":"police"},
            # ── Petrol Pumps ──────────────────────────────────────
            "30": {"id":"30", "name":"HP Petrol Pump Banjara Hills",  "lat":17.4200, "lng":78.4400, "type":"petrol"},
            "31": {"id":"31", "name":"Indian Oil Ameerpet",           "lat":17.4380, "lng":78.4490, "type":"petrol"},
            "32": {"id":"32", "name":"BPCL Hitech City",              "lat":17.4450, "lng":78.3800, "type":"petrol"},
            "33": {"id":"33", "name":"Shell Gachibowli",              "lat":17.4420, "lng":78.3500, "type":"petrol"},
            # ── Markets ───────────────────────────────────────────
            "40": {"id":"40", "name":"Laad Bazaar Charminar",         "lat":17.3620, "lng":78.4750, "type":"market"},
            "41": {"id":"41", "name":"Begum Bazaar",                  "lat":17.3770, "lng":78.4700, "type":"market"},
            "42": {"id":"42", "name":"Punjagutta Market",             "lat":17.4255, "lng":78.4496, "type":"market"},
            "43": {"id":"43", "name":"Kukatpally Market",             "lat":17.4849, "lng":78.4125, "type":"market"},
            # ── Key Junctions ─────────────────────────────────────
            "50": {"id":"50", "name":"Mehdipatnam Junction",          "lat":17.3946, "lng":78.4353, "type":"junction"},
            "51": {"id":"51", "name":"Lakdi Ka Pul",                  "lat":17.4050, "lng":78.4614, "type":"junction"},
            "52": {"id":"52", "name":"Punjagutta Junction",           "lat":17.4255, "lng":78.4496, "type":"junction"},
            "53": {"id":"53", "name":"Madhapur Junction",             "lat":17.4487, "lng":78.3924, "type":"junction"},
            "54": {"id":"54", "name":"LB Nagar",                      "lat":17.3451, "lng":78.5478, "type":"transport"},
            "55": {"id":"55", "name":"Dilsukhnagar",                  "lat":17.3688, "lng":78.5258, "type":"transport"},
            # ── Others ────────────────────────────────────────────
            "60": {"id":"60", "name":"Shamshabad Airport",            "lat":17.2403, "lng":78.4294, "type":"transport"},
            "61": {"id":"61", "name":"Tank Bund Road",                "lat":17.4089, "lng":78.4741, "type":"landmark"},
            "62": {"id":"62", "name":"Necklace Road",                 "lat":17.4050, "lng":78.4700, "type":"landmark"},
        }
        roads = [
            ("1","40","Charminar Road"),("1","4","MG Road"),("1","14","Osmania Hospital Road"),
            ("2","4","Station Road"),("2","51","Necklace Road"),("3","23","Ameerpet Road"),
            ("4","41","Begum Bazaar Road"),("4","51","Tank Bund"),("5","53","IT Corridor"),
            ("5","32","Hitech Petrol Road"),("6","22","Gachibowli Road"),("6","15","KIMS Road"),
            ("7","21","Banjara Hills Road"),("7","30","Petrol Banjara"),("8","23","Ameerpet Road"),
            ("8","52","Punjagutta Road"),("10","51","NIMS Road"),("10","13","Gandhi NIMS Road"),
            ("11","3","Yashoda Secu Road"),("12","7","Apollo Hills Road"),("13","4","Gandhi Road"),
            ("14","1","Osmania Charminar Road"),("20","51","Commissionerate Road"),
            ("21","52","Police Hills Road"),("22","6","Gachibowli Police Road"),
            ("30","7","Banjara Road"),("31","8","Ameerpet Road"),("32","5","Hitech Road"),
            ("33","6","Gachibowli Road"),("40","41","Bazaar Road"),("41","51","Old City Road"),
            ("42","52","Punjagutta Road"),("50","7","Mehdipatnam Road"),("50","51","Ring Road"),
            ("51","61","Tank Bund Road"),("52","42","Punjagutta Road"),("53","5","Madhapur Road"),
            ("54","55","LB Nagar Road"),("55","1","Dilsukhnagar Road"),("60","6","Airport Road"),
            ("61","62","Lakefront Road"),("62","51","Necklace Road"),
        ]
    else:
        # Should never reach here since only 2 cities supported
        return {}, [], "Unsupported city"

    # Build nodes dict and edges list with real distances
    edges = []
    for entry in roads:
        if len(entry) == 4:
            u, v, road, dist = entry
        else:
            u, v, road = entry
            if u in nodes and v in nodes:
                n1, n2 = nodes[u], nodes[v]
                dist = round(haversine(n1["lat"],n1["lng"],n2["lat"],n2["lng"]))
            else:
                continue
        if u in nodes and v in nodes:
            edges.append({"from":u,"to":v,"distance":max(int(dist),100),"road_name":road,"bidirectional":True})

    save_city_graph(city_key, city_display, nodes, edges)
    print(f"✅ Loaded {city_display}: {len(nodes)} nodes, {len(edges)} edges (real locations)")
    return nodes, edges, None


def geocode_place(query, city_hint=""):
    """
    Search for a place using Nominatim (free, no API key).
    Returns list of matching places with coordinates.
    """
    try:
        search = f"{query}, {city_hint}, India" if city_hint else f"{query}, India"
        url = "https://nominatim.openstreetmap.org/search"
        params = {"q": search, "format": "json", "limit": 8, "countrycodes": "in"}
        headers = {"User-Agent": "RouteSmart/3.0 (educational project)"}
        res = requests.get(url, params=params, headers=headers, timeout=5)
        results = res.json()
        return [{
            "name": r["display_name"].split(",")[0].strip(),
            "full_address": r["display_name"],
            "lat": float(r["lat"]),
            "lng": float(r["lon"]),
            "type": r.get("type","place")
        } for r in results]
    except Exception as e:
        print(f"Geocode error: {e}")
        return []


def search_cities(query):
    """Search available cities matching a query string."""
    q = query.lower()
    return [c for c in POPULAR_CITIES if q in c["display"].lower() or q in c["key"]]
