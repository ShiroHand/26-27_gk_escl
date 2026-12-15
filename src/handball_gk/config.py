"""Season-level settings. Change these when a new season starts."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"          # cached downloads (one file per match)
PROCESSED = ROOT / "data" / "processed"  # analysis tables (CSV)
DASH_DATA = ROOT / "dashboard" / "data"  # compact CSVs for the dashboard

SEASON = "2026-27"
CURRENT_SEASON = SEASON

# --- EHF Champions League -------------------------------------------------
EHF_CLUBS = "https://ehfcl.eurohandball.com/men/{season}/clubs/"
EHF_CLUB = "https://ehfcl.eurohandball.com/men/{season}/clubs/details/{cid}/{slug}/"
EHF_TICKER = "https://ticker.ehfcl.com//TickerData"
EHF_DETAILS = "https://ehfcl.eurohandball.com/umbraco/api/matchdetailapi/GetMatchDetails?matchId={mid}&culture=en-US&contentId=138650"

# --- Liga ASOBAL ----------------------------------------------------------
ASOBAL_ROUNDS = 30                      # regular-season rounds to scan
ASOBAL_RESULTS = "https://asobal.es/liga/resultados/{j}/"
ASOBAL_MATCH = "https://asobal.es/estadisticas/{pid}/"

# Team keys: the ASOBAL team code (e.g. BAR) for ASOBAL clubs, the EHF club id for the others.
# Clubs that play in both competitions: EHF club id -> ASOBAL code, so that both use one key.
EHF_TO_KEY = {"caQUSFvFaPlT7EN8zrPZaA": "BAR"}

# Short display names (otherwise the official name is used)
TEAM_SHORT = {"BAR": "Barça"}

# Goalkeeper display names for clubs where the two competitions spell them differently:
# team key -> {normalised fragment: display name}. Kept from the Barça dashboard.
GK_NAMES = {"BAR": {"hernandez": "Hernández", "hallgrimsson": "Hallgrímsson",
                                       "novakovic": "Novaković", "nielsen": "Nielsen", "saric": "Saric"}}

HEADERS = {"User-Agent": "Mozilla/5.0 (handball-gk research script)"}

# Pause after every request to the official sites, to keep the load on them low.
POLITE_DELAY = 1.5


def processed_dir(season):
    return ROOT / "data" / "processed" if season == CURRENT_SEASON else ROOT / "data" / season / "processed"


PAST_SEASONS = {}


def set_season(season):
    if season != SEASON:
        raise SystemExit(f"unknown season {season}; known: {SEASON}")
