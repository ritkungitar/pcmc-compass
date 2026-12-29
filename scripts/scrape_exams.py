#!/usr/bin/env python3
"""PCMC Compass — daily official portal scraper.

Fetches public notice/admission pages from official Indian exam portals,
extracts likely circular headlines, and merges them into data/live_updates.json.
Existing verified circulars are never deleted if a portal is down or changes markup.

Run locally:  python scripts/scrape_exams.py
Options:      --dry-run (print summary, do not write)
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

try:
    import requests
    from bs4 import BeautifulSoup
except ImportError:  # pragma: no cover
    print("Missing dependencies. Run: pip install requests beautifulsoup4", file=sys.stderr)
    sys.exit(1)

IST = timezone(timedelta(hours=5, minutes=30))
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36 PCMCCompassBot/1.0"
)
HEADERS = {"User-Agent": UA, "Accept": "text/html,application/xhtml+xml", "Accept-Language": "en-IN,en;q=0.9"}
TIMEOUT = 15
MAX_CIRCULARS = 24

PORTALS = [
    {"id": "nta-jee", "name": "NTA JEE Main", "url": "https://jeemain.nta.nic.in/", "keywords": ("jee", "main", "nta", "admit", "answer", "result", "registration", "notice", "session")},
    {"id": "josaa", "name": "JoSAA", "url": "https://josaa.nic.in/", "keywords": ("josaa", "seat", "allot", "choice", "counselling", "round", "opening", "closing", "notice")},
    {"id": "bitsat", "name": "BITSAT", "url": "https://admissions.bits-pilani.ac.in/", "keywords": ("bitsat", "admission", "application", "session", "slot", "deadline", "notice", "apply")},
    {"id": "kea-kcet", "name": "KEA KCET", "url": "https://cetonline.karnataka.gov.in/kea/", "keywords": ("kcet", "cet", "kea", "registration", "application", "notification", "notice", "admit")},
    {"id": "comedk", "name": "COMEDK", "url": "https://www.comedk.org/", "keywords": ("comedk", "uget", "registration", "application", "exam", "notice", "admit", "counselling")},
    {"id": "viteee", "name": "VITEEE", "url": "https://viteee.vit.ac.in/", "keywords": ("viteee", "vit", "application", "registration", "exam", "slot", "result", "notice")},
]

NOTICE_WORDS = (
    "notice", "notification", "registration", "application", "apply", "date", "dates",
    "exam", "admit", "result", "answer", "counselling", "counseling", "round", "schedule",
    "announce", "update", "release", "correction", "window", "deadline", "last date",
)
DATE_RE = re.compile(r"\b(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4})\b", re.I)
YEAR_RE = re.compile(r"\b(?:19|20)\d{2}\b")


def is_old_notice(text: str, now_year: int) -> bool:
    """True if the title mentions a year before the current year (e.g. 2025 in 2026)."""
    for match in YEAR_RE.finditer(text or ""):
        if int(match.group(0)) < now_year:
            return True
    return False


def find_data_file() -> Path:
    here = Path(__file__).resolve().parent
    for candidate in (here.parent / "data" / "live_updates.json", here.parent / "site" / "data" / "live_updates.json"):
        if candidate.exists():
            return candidate
    raise FileNotFoundError("Could not find data/live_updates.json or site/data/live_updates.json")


def clean(text: str) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    return text[:180]


def stable_id(portal_id: str, url: str, title: str) -> str:
    raw = f"{portal_id}|{url}|{title.lower()[:80]}"
    return "scrape-" + hashlib.sha1(raw.encode("utf-8")).hexdigest()[:12]


def fetch_page(url: str) -> str | None:
    try:
        res = requests.get(url, headers=HEADERS, timeout=TIMEOUT, allow_redirects=True)
        if res.status_code != 200:
            print(f"  [{res.status_code}] {url}")
            return None
        ctype = res.headers.get("content-type", "")
        if "html" not in ctype.lower() and "xml" not in ctype.lower():
            print(f"  [not html] {url}")
            return None
        res.encoding = res.apparent_encoding or "utf-8"
        return res.text
    except requests.RequestException as exc:
        print(f"  [error] {url}: {exc.__class__.__name__}")
        return None


def extract_notices(portal: dict, html: str, page_url: str) -> list[dict]:
    now_year = datetime.now(IST).year
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    found: dict[str, dict] = {}

    # 1) Anchor links (most official notice boards are link lists)
    for a in soup.find_all("a", href=True):
        title = clean(a.get_text(" ", strip=True))
        if len(title) < 18 or len(title) > 170:
            continue
        low = title.lower()
        kw_hit = any(k in low for k in portal["keywords"])
        notice_hit = any(w in low for w in NOTICE_WORDS)
        if not (kw_hit and notice_hit) and not DATE_RE.search(title):
            continue
        if low in ("click here", "read more", "view more", "download", "more"):
            continue
        href = urljoin(page_url, a["href"].strip())
        if not href.startswith(("http://", "https://")):
            continue
        host = urlparse(href).netloc
        if not host:
            continue
        title = re.sub(r"^(pdf|new|latest|notice|notification)\s*[:\-–]\s*", "", title, flags=re.I).strip()
        if is_old_notice(title, now_year):
            continue
        key = title.lower()
        if key not in found:
            found[key] = {"title": title[:160], "url": href}

    # 2) Headlines with dates, if anchors gave little
    if len(found) < 2:
        for tag in soup.find_all(["h2", "h3", "h4", "li", "p"]):
            title = clean(tag.get_text(" ", strip=True))
            if 18 <= len(title) <= 170 and DATE_RE.search(title) and any(w in title.lower() for w in NOTICE_WORDS):
                if is_old_notice(title, now_year):
                    continue
                key = title.lower()
                if key not in found:
                    found[key] = {"title": title[:160], "url": page_url}

    notices = []
    for item in list(found.values())[:5]:
        notices.append(
            {
                "id": stable_id(portal["id"], item["url"], item["title"]),
                "portal": portal["name"],
                "title": item["title"],
                "url": item["url"],
                "date": datetime.now(IST).strftime("%Y-%m-%d"),
                "verified": False,
                "source": "scraper",
            }
        )
    return notices


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    data_file = find_data_file()
    data = json.loads(data_file.read_text(encoding="utf-8"))
    now = datetime.now(IST)
    now_iso = now.isoformat(timespec="seconds")
    today = now.strftime("%Y-%m-%d")
    now_year = now.year

    # De-duplicate portals and drop stale alias entries (e.g. old "vitEEE" next to "viteee").
    canonical_by_url = {p["url"].rstrip("/").lower(): p["id"] for p in PORTALS}
    deduped: dict[str, dict] = {}
    for p in data.get("portals") or []:
        url_key = (p.get("url") or "").rstrip("/").lower()
        canonical_id = canonical_by_url.get(url_key)
        if canonical_id and p.get("id") != canonical_id:
            continue
        key = url_key or p.get("id", "")
        prev = deduped.get(key)
        if prev is None or (p.get("lastChecked") or "") > (prev.get("lastChecked") or ""):
            deduped[key] = p
    portals = list(deduped.values())
    portal_map = {p["id"]: p for p in portals if "id" in p}
    existing = data.get("circulars") or []
    # Drop unverified scraped notices from past years; verified seeds are always kept.
    existing = [
        c for c in existing
        if c.get("verified") or not is_old_notice(c.get("title", ""), now_year)
    ]
    by_id = {c.get("id"): c for c in existing if c.get("id")}
    known_urls = {(c.get("url") or "").rstrip("/") for c in existing if c.get("title")}

    fresh: list[dict] = []
    ok_count = 0
    for portal in PORTALS:
        print(f"Checking {portal['name']} …")
        html = fetch_page(portal["url"])
        entry = portal_map.get(portal["id"])
        if entry is None:
            entry = {"id": portal["id"], "name": portal["name"], "url": portal["url"], "status": "ok"}
            portals.append(entry)
            portal_map[portal["id"]] = entry
        entry["lastChecked"] = now_iso
        if not html:
            entry["status"] = "unreachable"
            continue
        ok_count += 1
        entry["status"] = "ok"
        notices = extract_notices(portal, html, portal["url"])
        added = 0
        for n in notices:
            if n["id"] in by_id or n["url"].rstrip("/") in known_urls:
                continue
            # Same headline already tracked under a different portal/link: skip
            if any(n["title"].lower()[:60] == c.get("title", "").lower()[:60] for c in existing + fresh):
                continue
            fresh.append(n)
            added += 1
            known_urls.add(n["url"].rstrip("/"))
        print(f"  ok, {added} new notice(s)")

    # Merge: scraped first (newest), then existing (verified seeds kept forever).
    merged = fresh + existing
    # Drop stale unverified scraped items beyond the cap; never drop verified ones.
    result = []
    unverified_kept = 0
    for c in merged:
        if c.get("verified"):
            result.append(c)
        elif unverified_kept < MAX_CIRCULARS:
            result.append(c)
            unverified_kept += 1
    # De-duplicate by id
    seen_ids = set()
    final = []
    for c in result:
        if c.get("id") in seen_ids:
            continue
        seen_ids.add(c.get("id"))
        final.append(c)

    data["portals"] = portals
    data["circulars"] = final[: MAX_CIRCULARS + max(0, len([c for c in merged if c.get("verified")]))]
    data.setdefault("meta", {})
    data["meta"]["lastChecked"] = now_iso
    data["meta"]["verified"] = today
    data["meta"]["portalsReachable"] = ok_count
    data["meta"]["portalsTotal"] = len(PORTALS)

    print(f"Portals reachable: {ok_count}/{len(PORTALS)}. New notices: {len(fresh)}. Total circulars: {len(data['circulars'])}.")
    if args.dry_run:
        print("Dry run: not writing", data_file)
        return 0
    data_file.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Updated {data_file}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
