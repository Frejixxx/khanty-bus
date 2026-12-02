import json
import math
import os
import re
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parent.parent
PDF_DIR = Path(__file__).resolve().parent / "pdfs"
OUT_PATH = ROOT / "app" / "src" / "data" / "khanty_transit.json"

ROUTE_DEFS = [
    {"id": "1", "name": "1", "color": "#0A84FF", "priority": True, "weekday": "1_weekday.pdf", "weekend": "1_weekend.pdf"},
    {"id": "1a", "name": "1А", "color": "#30D158", "priority": True, "weekday": "1a_weekday.pdf", "weekend": "1a_weekend.pdf"},
    {"id": "4", "name": "4", "color": "#FF9F0A", "priority": True, "weekday": "4_weekday.pdf", "weekend": "4_weekend.pdf"},
    {"id": "8", "name": "8", "color": "#BF5AF2", "priority": True, "weekday": "8_weekday.pdf", "weekend": "8_weekend.pdf"},
    {"id": "2", "name": "2", "color": "#64D2FF", "priority": False, "weekday": "2_all.pdf", "weekend": "2_all.pdf"},
    {"id": "3", "name": "3", "color": "#FF375F", "priority": False, "weekday": "3_weekday.pdf", "weekend": "3_weekend.pdf"},
    {"id": "5", "name": "5", "color": "#5E5CE6", "priority": False, "weekday": "5_weekday.pdf", "weekend": "5_weekend.pdf"},
    {"id": "7", "name": "7", "color": "#FF6961", "priority": False, "weekday": "7_weekday.pdf", "weekend": "7_weekend.pdf"},
    {"id": "9", "name": "9", "color": "#32ADE6", "priority": False, "weekday": "9_weekday.pdf", "weekend": "9_weekend.pdf"},
    {"id": "10", "name": "10", "color": "#AC8E68", "priority": False, "weekday": "10_weekday.pdf", "weekend": "10_weekend.pdf"},
]

SYNONYMS = {
    "автовокзал": ["автовокзал", "авторечвокзал"],
    "автовокзал 1": ["автовокзал", "авторечвокзал"],
    "автовокзал 2": ["автовокзал"],
    "авторечвокзал-1": ["авторечвокзал", "автовокзал"],
    "авторечвокзал-2": ["автовокзал", "авторечвокзал"],
    "аграрная": ["аграрная"],
    "база внсс": ["внсс"],
    "водолечебница (югу)": ["водолечебница", "югу"],
    "георгия величко": ["георгия величко", "ул. георгия величко"],
    "гимназия 1": ["гимназия 1", "школа 1"],
    "городок геологов": ["городок геологов"],
    "горсвет": ["муп горсвет", "горсвет"],
    "гостиница олимпийская. мфц": ["гостиница олимпийская", "мфц"],
    "защитников отечества": ["защитники отечества"],
    "звездная": ["звездная улица", "звездная"],
    "ключевая улица": ["улица ключевая"],
    "кск мустанг": ["конноспортивный клуб мустанг", "конноспортивный клуб"],
    "ледовый дворец спорта": ["ледовый дворец"],
    "медицинская академия": ["медакадемия", "медицинская академия"],
    "микрорайон": ["м-н", "микрорайон"],
    "мкр. солнечный (су-967)": ["су-967", "мкр. солнечный"],
    "набережная": ["набережная улица"],
    "назымская": ["назымская экспедиция"],
    "нефтеюганские электрические сети": ["нефтеюганские электрические сети", "нефтеюганские электросети"],
    "п. рыбников": ["поселок рыбников", "рыбников"],
    "площадь свободы": ["пл. свободы", "площадь свободы"],
    "русский двор": ["гостиница русский двор", "русский двор"],
    "рынок": ["центральный рынок", "рынок"],
    "скорая помощь": ["станция скорой помощи", "станция cкорой помощи"],
    "сот урожай": ["сок урожай", "снт урожай", "сот урожай"],
    "стела": ["стелла", "стела"],
    "торговый дом сатурн": ["тд сатурн"],
    "труда": ["улица труда"],
    "тц лента": ["лента", "тц лента"],
    "техучасток": ["технический участок", "техучасток", "тех. участок"],
    "школа 1": ["школа 1", "школа 1 (пионерская)", "школа 1 (комсомольская)"],
    "школа 2": ["школа 2"],
    "школа 3": ["школа 3"],
    "школа 5": ["школа 5"],
    "школа 6": ["школа 6"],
    "школа 7": ["школа 7"],
    "юбилейный": ["магазин юбилейный", "юбилейный"],
    "югорская долина": ["гостиница югорская долина"],
    "югорская улица, 11": ["югорская улица"],
    "югорская улица, 14/6": ["югорская улица"],
    "ямская": ["ямская улица"],
}

MANUAL_COORDS = {
    "аграрная (по требованию)": (61.0402, 69.0663),
    "луговая": (60.9685, 69.0455),
    "технопарк": (61.0005, 68.9965),
    "центр активного долголетия": (61.0072, 68.9955),
    "жк финский дворик": (60.9658, 69.0315),
    "жк набережный": (60.9654, 69.0280),
    "жк югорская ривьера": (60.9653, 69.0225),
    "георгия величко": (60.9675, 69.0355),
}


def norm_name(s: str) -> str:
    s = s.lower().strip()
    # Fix accidental Latin 'c' in OSM data ('cкорой')
    s = s.replace("cкорой", "скорой")
    s = s.replace("ё", "е").replace("«", "").replace("»", "").replace('"', "")
    s = s.replace("№", "").replace("  ", " ")
    s = re.sub(r"\s*\(по требованию\)", "", s)
    if s.startswith("магазин "):
        s = s[len("магазин "):]
    s = re.sub(r"\s+", " ", s).strip()
    return s


def canonical_cluster_name(s: str) -> str:
    n = norm_name(s)
    mapping = {
        "школа 1 (пионерская)": "Школа №1",
        "школа 1 (комсомольская)": "Школа №1",
        "школа 1": "Школа №1",
        "школа 2": "Школа №2",
        "школа 3": "Школа №3",
        "школа 5": "Школа №5",
        "школа 6": "Школа №6",
        "школа 7": "Школа №7",
        "автовокзал 1": "Автовокзал 1",
        "автовокзал 2": "Автовокзал 2",
        "авторечвокзал-1": "Автовокзал 1",
        "авторечвокзал-2": "Автовокзал 2",
        "автовокзал": "Автовокзал",
        "юбилейный": "Магазин «Юбилейный»",
        "магазин юбилейный": "Магазин «Юбилейный»",
        "медицинская академия": "Медицинская академия",
        "медакадемия": "Медицинская академия",
        "горсвет": "Горсвет",
        "муп горсвет": "Горсвет",
        "сот урожай": "СОТ «Урожай»",
        "сок урожай": "СОТ «Урожай»",
        "микрорайон": "Микрорайон",
        "м-н": "Микрорайон",
        "площадь свободы": "Площадь Свободы",
        "пл. свободы": "Площадь Свободы",
        "рынок": "Центральный рынок",
        "центральный рынок": "Центральный рынок",
        "тц лента": "ТЦ «Лента»",
        "лента": "ТЦ «Лента»",
        "техучасток": "Техучасток",
        "технический участок": "Техучасток",
        "водолечебница (югу)": "Водолечебница (ЮГУ)",
        "водолечебница": "Водолечебница (ЮГУ)",
        "югу": "Водолечебница (ЮГУ)",
        "гостиница олимпийская. мфц": "Гостиница Олимпийская · МФЦ",
        "гостиница олимпийская": "Гостиница Олимпийская · МФЦ",
        "мфц": "Гостиница Олимпийская · МФЦ",
        "ледовый дворец спорта": "Ледовый дворец",
        "ледовый дворец": "Ледовый дворец",
        "звездная": "Звёздная",
        "звездная улица": "Звёздная",
        "аграрная": "Аграрная (по требованию)",
        "гимназия 1": "Гимназия №1",
        "детский сад 15": "Детский сад №15",
        "нефтеюганские электрические сети": "Нефтеюганские электрические сети",
        "торговый дом сатурн": "ТД «Сатурн»",
        "тд сатурн": "ТД «Сатурн»",
        "защитников отечества": "Защитники Отечества",
        "защитники отечества": "Защитники Отечества",
    }
    if n in mapping:
        return mapping[n]
    clean = re.sub(r"\s+", " ", s).strip()
    clean = re.sub(r"\bЛет Победы\b", "лет Победы", clean)
    return clean


def weekday_weekend_match_key(s: str) -> str:
    """Normalize names that vary slightly between weekday and weekend PDFs."""
    c = canonical_cluster_name(s)
    n = norm_name(c)
    if n in {"автовокзал", "автовокзал 1", "авторечвокзал"}:
        return "автовокзал_1_общ"
    if n in {"автовокзал 2"}:
        return "автовокзал_2"
    if n in {"водолечебница (югу)", "водолечебница"}:
        return "водолечебница"
    if n in {"гостиница олимпийская · мфц", "гостиница олимпийская", "олимпийская"}:
        return "олимпийская"
    return n


def time_to_service_mins(t: str) -> int:
    t = t.rstrip("*").strip()
    h, m = map(int, t.split(":"))
    if h < 4:
        h += 24
    return h * 60 + m


def parse_pdf(pdf_path: Path) -> dict:
    doc = pymupdf.open(pdf_path)
    all_rows = []
    for pno, page in enumerate(doc):
        words = page.get_text("words")
        y_bins = {}
        for x0, y0, x1, y1, w, *_ in words:
            ry = round(y0 / 4.0) * 4
            y_bins.setdefault(ry, []).append((round(x0, 1), w))
        for ry in sorted(y_bins):
            row = sorted(y_bins[ry], key=lambda t: t[0])
            all_rows.append((pno, ry, row))

    title = ""
    meta_notes = []
    directions = []
    cur_dir = None
    cur_stop = None
    time_re = re.compile(r"^\d{1,2}:\d{2}\*?$")

    for pno, ry, row in all_rows:
        txt = " ".join(w for _, w in row).strip()
        first_time_x = min((x for x, w in row if time_re.match(w)), default=999.0)
        # Keep non-time words strictly before the first time on that row (and < 265 if no times on header rows)
        left_cutoff = min(first_time_x, 265.0)
        left_words = [(x, w) for x, w in row if x < left_cutoff and not time_re.match(w)]
        row_times = [(x, w) for x, w in row if time_re.match(w)]
        left_txt = " ".join(w for _, w in left_words).strip()

        if re.match(r"^№\s*\d+[А-Яа-яA-Za-z]?\s", txt):
            title = txt
            continue
        if any(k in txt for k in ["РАБОЧИЕ", "ВЫХОДНЫЕ", "Протяженность", "Время движения", "Расписание движения"]):
            if "Отправление" in txt:
                meta_notes.append(txt)
            continue
        if "Отправление" in txt and left_words and not re.match(r"^\d{1,2}\s", left_txt):
            meta_notes.append(txt)
            continue

        if re.match(r"^В\s+НАПРАВ?ЛЕНИИ", txt):
            m = re.search(r"«([^»]+)»", txt)
            dir_name = m.group(1) if m else txt
            cur_dir = {"name": dir_name, "stops": [], "has_explicit_arrival": False}
            directions.append(cur_dir)
            cur_stop = None
            continue

        if left_words and re.match(r"^\d{1,2}$", left_words[0][1]) and len(left_words) >= 2:
            if cur_dir is None:
                cur_dir = {"name": title or "Основное направление", "stops": [], "has_explicit_arrival": False}
                directions.append(cur_dir)
            stop_num = int(left_words[0][1])
            stop_name = " ".join(w for _, w in left_words[1:]).strip()
            has_inline_arr = False
            if re.search(r"[–-]\s*ПРИБЫТИЕ$", stop_name, re.I):
                stop_name = re.sub(r"\s*[–-]\s*ПРИБЫТИЕ$", "", stop_name, flags=re.I).strip()
                has_inline_arr = True
            cur_stop = {
                "seq": stop_num,
                "name": stop_name,
                "times": [w for _, w in row_times],
                "has_arrival_label": has_inline_arr,
            }
            cur_dir["stops"].append(cur_stop)
            continue

        if left_txt == "ПРИБЫТИЕ":
            if cur_dir is not None:
                cur_dir["has_explicit_arrival"] = True
            if cur_stop is not None:
                cur_stop["has_arrival_label"] = True
                cur_stop["times"].extend([w for _, w in row_times])
            continue

        if cur_stop is not None and not left_words and row_times:
            cur_stop["times"].extend([w for _, w in row_times])

    # Split route 3 continuous ring at turnaround stop (~Поликлиника / Школа №1)
    if len(directions) == 1 and len(directions[0]["stops"]) > 24:
        stops_all = directions[0]["stops"]
        mid = len(stops_all) // 2
        for i, st in enumerate(stops_all):
            if "поликлиника" in st["name"].lower() and i >= 12:
                mid = i
                break
        first_half = stops_all[: mid + 1]
        second_half = stops_all[mid:]
        directions = [
            {"name": f"{first_half[0]['name']} – {first_half[-1]['name']}", "stops": first_half, "has_explicit_arrival": False},
            {"name": f"{second_half[0]['name']} – {second_half[-1]['name']}", "stops": second_half, "has_explicit_arrival": directions[0]["has_explicit_arrival"]},
        ]

    for di, d in enumerate(directions):
        if not d["stops"]:
            continue
        last_st = d["stops"][-1]
        is_arr = False
        if last_st["has_arrival_label"] or d["has_explicit_arrival"]:
            is_arr = True
        elif di + 1 < len(directions) and directions[di + 1]["stops"]:
            if norm_name(last_st["name"]) == norm_name(directions[di + 1]["stops"][0]["name"]):
                is_arr = True
        for st in d["stops"]:
            st["is_arrival_only"] = False
            cleaned = []
            seen = set()
            for t in st["times"]:
                t_clean = t.rstrip("*").strip()
                hh, mm = t_clean.split(":")
                t_fmt = f"{int(hh):02d}:{int(mm):02d}"
                if t_fmt not in seen:
                    seen.add(t_fmt)
                    cleaned.append(t_fmt)
            cleaned.sort(key=time_to_service_mins)
            st["times"] = cleaned
        if is_arr:
            last_st["is_arrival_only"] = True

    return {"title": title, "notes": meta_notes, "directions": directions}


def load_geo_sources():
    raw_dir = Path(os.environ["TEMP"]) / "hm_raw"
    with open(raw_dir / "dump.json", encoding="utf-8") as f:
        dump = json.load(f)
    with open(raw_dir / "patch.json", encoding="utf-8") as f:
        patch = json.load(f)

    def get_ptr(root, tokens):
        cur = root
        for t in tokens[:-1]:
            cur = cur[int(t)] if isinstance(cur, list) else cur[t]
        return cur, tokens[-1]

    for op in patch:
        tokens = [t.replace("~1", "/").replace("~0", "~") for t in op["path"][1:].split("/")]
        if not tokens[0]:
            continue
        parent, key = get_ptr(dump, tokens)
        if op["op"] == "add":
            if isinstance(parent, list):
                parent.insert(len(parent) if key == "-" else int(key), op["value"])
            else:
                parent[key] = op["value"]
        elif op["op"] == "replace":
            if isinstance(parent, list):
                parent[int(key)] = op["value"]
            else:
                parent[key] = op["value"]
        elif op["op"] == "remove":
            if isinstance(parent, list):
                parent.pop(int(key))
            else:
                parent.pop(key, None)

    s_fields = dump["nbusstop__meta"]["fields"]
    b_fields = dump["bus__meta"]["fields"]
    r_fields = dump["route__meta"]["fields"]

    bustime_stops = {}
    by_name = {}
    for sid, arr in dump["nbusstop"].items():
        obj = dict(zip(s_fields, arr))
        obj["id"] = int(sid)
        bustime_stops[int(sid)] = obj
        by_name.setdefault(norm_name(obj["name"]), []).append((obj["point_y"], obj["point_x"], f"bt:{sid}", obj["name"]))

    osm_path = raw_dir / "osm_stops.json"
    if osm_path.exists():
        with open(osm_path, encoding="utf-8") as f:
            osm = json.load(f)
        for el in osm.get("elements", []):
            name = el.get("tags", {}).get("name")
            if name and "lat" in el and "lon" in el:
                by_name.setdefault(norm_name(name), []).append((el["lat"], el["lon"], f"osm:{el['id']}", name))

    buses = {int(bid): dict(zip(b_fields, arr)) for bid, arr in dump["bus"].items()}
    bt_routes = {}
    for arr in dump["route"].values():
        r = dict(zip(r_fields, arr))
        b = buses.get(r["bus_id"])
        if not b:
            continue
        bt_routes.setdefault((norm_name(b["name"]), r["direction"]), []).append((r["order"], r["busstop_id"]))
    for k in bt_routes:
        bt_routes[k].sort()

    return bustime_stops, by_name, bt_routes


def haversine_m(lat1, lon1, lat2, lon2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def bearing_deg(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


def find_candidates(stop_name: str, by_name: dict):
    n = norm_name(stop_name)
    cands = list(by_name.get(n, []))
    if cands:
        return cands
    for k in [stop_name.lower().strip(), n]:
        if k in SYNONYMS:
            for alt in SYNONYMS[k]:
                c = by_name.get(norm_name(alt), [])
                if c:
                    cands.extend(c)
            if cands:
                return cands
    for k in [stop_name.lower().strip(), n]:
        if k in MANUAL_COORDS:
            lat, lon = MANUAL_COORDS[k]
            return [(lat, lon, "manual", stop_name)]
    return []


def resolve_route_coords(route_name: str, dir_idx: int, stops: list, bustime_stops: dict, by_name: dict, bt_routes: dict):
    bt_seq_ids = [sid for _, sid in bt_routes.get((norm_name(route_name), dir_idx), [])]
    if not bt_seq_ids and norm_name(route_name) == "1а" and dir_idx == 1:
        bt_seq_ids = [sid for _, sid in bt_routes.get(("1а", 0), [])]

    resolved = []
    for st in stops:
        cands = find_candidates(st["name"], by_name)
        chosen = None
        if cands and bt_seq_ids:
            bt_set = set(bt_seq_ids)
            for lat, lon, src, _ in cands:
                if src.startswith("bt:") and int(src[3:]) in bt_set:
                    chosen = (lat, lon, src)
                    break
        if not chosen and cands:
            chosen = (cands[0][0], cands[0][1], cands[0][2])
        resolved.append({"cands": cands, "chosen": chosen})

    for i, st in enumerate(stops):
        cands = resolved[i]["cands"]
        if len(cands) <= 1:
            continue
        next_name = norm_name(stops[i + 1]["name"]) if i + 1 < len(stops) else None
        best = None
        best_score = -1e9
        for lat, lon, src, _ in cands:
            score = 0.0
            if src.startswith("bt:"):
                sid = int(src[3:])
                bt_set = set(bt_seq_ids)
                if sid in bt_set:
                    score += 50.0
                if sid in bt_seq_ids and next_name:
                    pos = bt_seq_ids.index(sid)
                    if pos + 1 < len(bt_seq_ids):
                        nxt_bt = bustime_stops[bt_seq_ids[pos + 1]]["name"]
                        if norm_name(nxt_bt) == next_name or next_name in norm_name(nxt_bt):
                            score += 100.0
            if i > 0 and resolved[i - 1]["chosen"]:
                p_lat, p_lon, _ = resolved[i - 1]["chosen"]
                score -= haversine_m(p_lat, p_lon, lat, lon) / 1000.0
            if score > best_score:
                best_score = score
                best = (lat, lon, src)
        if best:
            resolved[i]["chosen"] = best

    missing = []
    for i, st in enumerate(stops):
        if resolved[i]["chosen"] is None:
            missing.append(st["name"])
            prev_i = next((j for j in range(i - 1, -1, -1) if resolved[j]["chosen"]), None)
            next_i = next((j for j in range(i + 1, len(stops)) if resolved[j]["chosen"]), None)
            if prev_i is not None and next_i is not None:
                p_lat, p_lon, _ = resolved[prev_i]["chosen"]
                n_lat, n_lon, _ = resolved[next_i]["chosen"]
                frac = (i - prev_i) / (next_i - prev_i)
                resolved[i]["chosen"] = (p_lat + (n_lat - p_lat) * frac, p_lon + (n_lon - p_lon) * frac, "interp")
            elif prev_i is not None:
                p_lat, p_lon, _ = resolved[prev_i]["chosen"]
                resolved[i]["chosen"] = (p_lat, p_lon, "interp_prev")
            elif next_i is not None:
                n_lat, n_lon, _ = resolved[next_i]["chosen"]
                resolved[i]["chosen"] = (n_lat, n_lon, "interp_next")
            else:
                resolved[i]["chosen"] = (61.0032, 69.0189, "fallback_city")

    for i, st in enumerate(stops):
        lat, lon, src = resolved[i]["chosen"]
        st["lat"] = round(lat, 6)
        st["lon"] = round(lon, 6)
        st["geo_src"] = src
    return missing


def build_direction_label(cluster_name: str, items: list) -> str:
    dests = []
    for x in items:
        if x["destination"] not in dests:
            dests.append(x["destination"])

    is_outer_north = cluster_name in {
        "Учхоз",
        "Уральская",
        "СОТ «Урожай»",
        "60 лет Победы",
        "Нефтеюганские электрические сети",
        "Аграрная (по требованию)",
    }
    omk_count = sum(1 for x in items if x["destination"] == "ОМК")
    uchhoz_omk_count = sum(1 for x in items if x["destination"] == "ОМК" and "Учхоз" in x["remainingStops"])

    if is_outer_north:
        return "На ОМК" if omk_count == len(items) else "В город"

    # If majority or all priority routes go through Учхоз to ОМК
    if uchhoz_omk_count > 0 and (uchhoz_omk_count == len(items) or uchhoz_omk_count / len(items) >= 0.4):
        return "В сторону Учхоза · ОМК"

    # Mixed city hub where some go to center and route 8 goes to ОМК
    if uchhoz_omk_count > 0:
        return "В центр · на ОМК"

    # Check common terminal directions
    avto_count = sum(1 for x in items if x["destination"] == "Авторечвокзал")
    bereg_count = sum(1 for x in items if x["destination"] == "Районная поликлиника")
    if avto_count > 0 and (avto_count + bereg_count) >= len(items) / 2:
        return "К Авторечвокзалу / Бер. зоне" if bereg_count > 0 else "К Авторечвокзалу"

    # Check if next stop is Главпочтамт (southbound along Komsomolskaya/Gagarina)
    if any(x["nextStops"] and x["nextStops"][0] == "Главпочтамт" for x in items):
        return "К Вокзалу · ул. Гагарина"

    if len(dests) == 1:
        d0 = dests[0]
        if d0 in {"ОМК", "Мелиораторов"}:
            return f"На {d0}"
        if d0.startswith("мкр."):
            return f"В {d0}"
        if d0 == "Ледовый дворец":
            return "К Ледовому дворцу"
        return f"К ост. {d0}"

    short = [d.replace("Районная поликлиника", "Бер. зона").replace("мкр. Восточный", "Восточный") for d in dests]
    return f"{short[0]} / {short[1]}"


def main():
    bustime_stops, by_name, bt_routes = load_geo_sources()
    routes_out = []
    all_missing = set()
    we_warnings = []

    for rdef in ROUTE_DEFS:
        wd = parse_pdf(PDF_DIR / rdef["weekday"])
        we = parse_pdf(PDF_DIR / rdef["weekend"])
        dirs_out = []

        for di, d_wd in enumerate(wd["directions"]):
            d_we = we["directions"][di] if di < len(we["directions"]) else {"stops": []}
            missing = resolve_route_coords(rdef["name"], di, d_wd["stops"], bustime_stops, by_name, bt_routes)
            all_missing.update(missing)

            we_by_seq = {st["seq"]: st for st in d_we["stops"]}
            we_by_key = {}
            for st in d_we["stops"]:
                we_by_key.setdefault(weekday_weekend_match_key(st["name"]), []).append(st)

            stops_out = []
            used_we = set()
            for si, st in enumerate(d_wd["stops"]):
                st_we = we_by_seq.get(st["seq"])
                if not st_we or weekday_weekend_match_key(st_we["name"]) != weekday_weekend_match_key(st["name"]):
                    cands_we = we_by_key.get(weekday_weekend_match_key(st["name"]), [])
                    st_we = next((c for c in cands_we if id(c) not in used_we), None)
                if not st_we and si < len(d_we["stops"]):
                    # Last fallback: same positional index if canonical names share stem
                    cand = d_we["stops"][si]
                    if id(cand) not in used_we and norm_name(cand["name"])[:5] == norm_name(st["name"])[:5]:
                        st_we = cand
                if st_we:
                    used_we.add(id(st_we))
                elif d_we["stops"] and not st["is_arrival_only"]:
                    we_warnings.append(f"Route {rdef['name']} d{di} stop #{st['seq']} '{st['name']}' missing in weekend PDF")

                stops_out.append({
                    "seq": st["seq"],
                    "name": canonical_cluster_name(st["name"]),
                    "rawName": st["name"],
                    "lat": st["lat"],
                    "lon": st["lon"],
                    "geoSrc": st["geo_src"],
                    "isArrivalOnly": st["is_arrival_only"],
                    "weekday": st["times"],
                    "weekend": st_we["times"] if st_we else [],
                })

            dirs_out.append({
                "dirIndex": di,
                "name": d_wd["name"],
                "origin": stops_out[0]["name"] if stops_out else "",
                "destination": stops_out[-1]["name"] if stops_out else "",
                "stops": stops_out,
            })

        routes_out.append({
            "id": rdef["id"],
            "name": rdef["name"],
            "color": rdef["color"],
            "priority": rdef["priority"],
            "notes": wd["notes"],
            "directions": dirs_out,
        })
        print(f"Route {rdef['name']}: {len(dirs_out)} dirs, stops={[len(d['stops']) for d in dirs_out]}")

    print("Missing geo names (interpolated):", sorted(all_missing))
    if we_warnings:
        print("Weekend match warnings:", we_warnings)

    clusters = []
    for r in routes_out:
        for d_idx, d in enumerate(r["directions"]):
            next_dir = r["directions"][d_idx + 1] if d_idx + 1 < len(r["directions"]) else None
            for idx, st in enumerate(d["stops"]):
                cname = st["name"]
                matched_cl = None
                for cl in clusters:
                    if cl["name"] == cname and haversine_m(cl["lat"], cl["lon"], st["lat"], st["lon"]) <= 550:
                        matched_cl = cl
                        break
                if not matched_cl:
                    matched_cl = {
                        "id": f"stop_{len(clusters) + 1}",
                        "name": cname,
                        "lat": st["lat"],
                        "lon": st["lon"],
                        "platforms": [],
                        "departures": [],
                    }
                    clusters.append(matched_cl)

                plat = None
                for p in matched_cl["platforms"]:
                    if haversine_m(p["lat"], p["lon"], st["lat"], st["lon"]) <= 25:
                        plat = p
                        break
                if not plat:
                    plat = {
                        "id": f"{matched_cl['id']}_p{len(matched_cl['platforms']) + 1}",
                        "lat": st["lat"],
                        "lon": st["lon"],
                        "nextHint": d["stops"][idx + 1]["name"] if idx + 1 < len(d["stops"]) else "",
                    }
                    matched_cl["platforms"].append(plat)

                matched_cl["lat"] = round(sum(p["lat"] for p in matched_cl["platforms"]) / len(matched_cl["platforms"]), 6)
                matched_cl["lon"] = round(sum(p["lon"] for p in matched_cl["platforms"]) / len(matched_cl["platforms"]), 6)

                if st["isArrivalOnly"]:
                    continue

                rem_stops = list(d["stops"][idx + 1 :])
                dest_name = d["destination"]
                if not rem_stops and next_dir and next_dir["stops"]:
                    rem_stops = [s for s in next_dir["stops"] if s["name"] != st["name"] or s["seq"] != st["seq"]]
                    dest_name = next_dir["destination"]
                if not rem_stops:
                    continue

                look_idx = min(len(rem_stops) - 1, 2)
                target_st = rem_stops[look_idx]
                if haversine_m(st["lat"], st["lon"], target_st["lat"], target_st["lon"]) < 40:
                    target_st = rem_stops[-1]
                brg = round(bearing_deg(st["lat"], st["lon"], target_st["lat"], target_st["lon"]))
                next_stops = [s["name"] for s in rem_stops[:3]]

                via_m = re.search(r"\((по [^)]+)\)", d["name"], re.I)
                via_hint = via_m.group(1) if via_m else ""
                if "гагарин" in via_hint.lower():
                    via_short = "через Гагарина"
                elif "объездн" in via_hint.lower():
                    via_short = "через Объездную"
                else:
                    via_short = ""

                matched_cl["departures"].append({
                    "routeId": r["id"],
                    "routeName": r["name"],
                    "routeColor": r["color"],
                    "priority": r["priority"],
                    "dirIndex": d["dirIndex"],
                    "dirName": d["name"],
                    "destination": dest_name,
                    "viaShort": via_short,
                    "platformId": plat["id"],
                    "platformLat": plat["lat"],
                    "platformLon": plat["lon"],
                    "bearing": brg,
                    "nextStops": next_stops,
                    "remainingStops": [s["name"] for s in rem_stops],
                    "weekday": st["weekday"],
                    "weekend": st["weekend"],
                })

    clusters = [c for c in clusters if c["departures"]]
    for cl in clusters:
        deps = cl["departures"]
        groups = []
        for dep in deps:
            best_g = None
            best_score = -1e9
            for g in groups:
                diff = abs(((dep["bearing"] - g["bearing"] + 180) % 360) - 180)
                same_next = any(dep["nextStops"] and x["nextStops"] and dep["nextStops"][0] == x["nextStops"][0] for x in g["items"])
                same_plat = len(cl["platforms"]) > 1 and any(dep["platformId"] == x["platformId"] for x in g["items"])

                dep_omk = dep["destination"] == "ОМК"
                grp_omk = any(x["destination"] == "ОМК" for x in g["items"])
                grp_non_omk = any(x["destination"] != "ОМК" for x in g["items"])
                is_outer_north = cl["name"] in {
                    "Учхоз", "Уральская", "СОТ «Урожай»", "60 лет Победы",
                    "Нефтеюганские электрические сети", "Аграрная (по требованию)",
                }
                if is_outer_north and ((dep_omk and grp_non_omk) or (not dep_omk and grp_omk)):
                    continue

                if (same_next and diff <= 85) or (same_plat and diff <= 85) or diff <= 58:
                    score = (200 if same_next else 0) + (100 if same_plat else 0) - diff
                    if score > best_score:
                        best_score = score
                        best_g = g
            if best_g is None:
                groups.append({"bearing": dep["bearing"], "items": [dep]})
            else:
                best_g["items"].append(dep)
                sx = sum(math.sin(math.radians(x["bearing"])) for x in best_g["items"])
                sy = sum(math.cos(math.radians(x["bearing"])) for x in best_g["items"])
                best_g["bearing"] = round((math.degrees(math.atan2(sx, sy)) + 360) % 360)

        dir_groups = []
        for gi, g in enumerate(groups):
            items = g["items"]
            dests = []
            for x in items:
                if x["destination"] not in dests:
                    dests.append(x["destination"])
            next_first = []
            for x in items:
                if x["nextStops"] and x["nextStops"][0] not in next_first:
                    next_first.append(x["nextStops"][0])

            label = build_direction_label(cl["name"], items)
            sample_next = items[0]["nextStops"][:2]
            if len(next_first) > 1:
                next_hint = "далее: " + " или ".join(next_first[:2])
            else:
                next_hint = "далее: " + " → ".join(sample_next) if sample_next else ""

            plat_lat = round(sum(x["platformLat"] for x in items) / len(items), 6)
            plat_lon = round(sum(x["platformLon"] for x in items) / len(items), 6)

            dir_groups.append({
                "id": f"{cl['id']}_d{gi + 1}",
                "label": label,
                "nextHint": next_hint,
                "destinations": dests,
                "bearing": g["bearing"],
                "platformLat": plat_lat,
                "platformLon": plat_lon,
                "branches": [
                    {
                        "routeId": x["routeId"],
                        "routeName": x["routeName"],
                        "routeColor": x["routeColor"],
                        "priority": x["priority"],
                        "dirIndex": x["dirIndex"],
                        "destination": x["destination"],
                        "viaShort": x["viaShort"],
                        "nextStops": x["nextStops"],
                        "weekday": x["weekday"],
                        "weekend": x["weekend"],
                    }
                    for x in items
                ],
            })

        cl["directionGroups"] = dir_groups
        del cl["departures"]

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "city": "Ханты-Мансийск",
        "source": "dep-hm.ru (М ДЭП)",
        "generatedAt": "2026-12-02",
        "routes": routes_out,
        "stops": sorted(clusters, key=lambda s: s["name"]),
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)

    print(f"\nSaved {OUT_PATH} ({OUT_PATH.stat().st_size // 1024} KB)")
    print(f"Total stop clusters: {len(clusters)}")
    for check_name in ["Учхоз", "Трансагентство", "Поликлиника", "Мелиораторов", "Площадь Свободы", "Теннисный центр", "Автовокзал"]:
        for cl in clusters:
            if cl["name"] == check_name:
                print(f"\n[{cl['name']}] ({cl['lat']}, {cl['lon']}) -> {len(cl['directionGroups'])} direction groups:")
                for dg in cl["directionGroups"]:
                    rlist = ", ".join(f"{b['routeName']}({b['viaShort'] or b['destination']})" for b in dg["branches"])
                    print(f"  * {dg['label']} | {dg['nextHint']} | brg={dg['bearing']}° | routes=[{rlist}]")


if __name__ == "__main__":
    main()
