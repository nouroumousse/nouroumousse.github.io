#!/usr/bin/env python3
"""Sync the public archives of both Substack publications into a static JSON index.

RSS is preferred because it includes article HTML. If Substack blocks RSS from a
GitHub runner, try independent public RSS proxies, then Substack's undocumented
public archive endpoint. A failed publication never causes the other publication
to be discarded, and a failed fetch never deletes that publication's cached posts.
"""
import email.utils
import html
import json
import re
from html.parser import HTMLParser
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

FEEDS = [
    {"url": "https://nouroumousse.substack.com/feed", "name": "Noursletter", "key": "noursletter"},
    {"url": "https://tamazight.substack.com/feed", "name": "Tamazight", "key": "tamazight"},
]
OUTPUT = Path("data/substack-posts.json")
USER_AGENT = "Mozilla/5.0 (compatible; NourOumoussePortfolio/2.0; +https://nouroumousse.github.io/)"
TIMEOUT = 30


def local_name(tag):
    return tag.rsplit("}", 1)[-1].lower()


def child_text(element, *names):
    wanted = set(names)
    for child in element.iter():
        if local_name(child.tag) in wanted and child.text:
            return child.text.strip()
    return ""


def plain_text(value):
    value = re.sub(r"<(script|style)\b[^>]*>[\s\S]*?</\1>", " ", value, flags=re.I)
    value = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def parse_date(value):
    if not value:
        return ""
    try:
        try:
            parsed = email.utils.parsedate_to_datetime(str(value))
        except (TypeError, ValueError, OverflowError):
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError, OverflowError):
        return ""


def request_bytes(url, accept="application/rss+xml, application/atom+xml, application/json, application/xml, text/xml, */*"):
    last_error = None
    for attempt in range(3):
        request = urllib.request.Request(url, headers={
            "User-Agent": USER_AGENT,
            "Accept": accept,
            "Referer": "https://substack.com/",
        })
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            last_error = error
            if error.code not in (408, 425, 429, 500, 502, 503, 504) or attempt == 2:
                break
            retry_after = error.headers.get("Retry-After", "")
            try:
                delay = min(30, max(2, int(retry_after)))
            except (TypeError, ValueError):
                delay = 2 ** (attempt + 1)
            time.sleep(delay)
        except Exception as error:
            last_error = error
            if attempt == 2:
                break
            time.sleep(2 ** attempt)
    raise last_error


def make_id(feed, identity):
    slug = re.sub(r"[^a-z0-9]+", "-", str(identity).lower()).strip("-")[-110:]
    return feed["key"] + "-" + (slug or "post")


def make_post(feed, title, url, guid, published, summary, body):
    if not title or not url:
        return None
    url = urllib.parse.urljoin(feed["url"], url)
    return {
        "id": make_id(feed, guid or url),
        "title": html.unescape(str(title)).strip(),
        "url": url,
        "guid": str(guid or url),
        "published": parse_date(published),
        "publication": feed["name"],
        "publicationKey": feed["key"],
        "summary": plain_text(summary or body)[:360],
        "contentHtml": body or "<p>This post is available on the original publication.</p>",
    }


def parse_rss(feed, raw):
    root = ET.fromstring(raw)
    posts = []
    for item in (node for node in root.iter() if local_name(node.tag) in ("item", "entry")):
        title = child_text(item, "title")
        url = child_text(item, "link")
        if not url:
            for node in item.iter():
                if local_name(node.tag) == "link":
                    url = node.attrib.get("href", "")
                    if url:
                        break
        guid = child_text(item, "guid", "id") or url
        published = child_text(item, "pubdate", "published", "updated", "date")
        body = child_text(item, "encoded", "content")
        summary = child_text(item, "description", "summary")
        post = make_post(feed, title, url, guid, published, summary, body or summary)
        if post:
            posts.append(post)
    if not posts:
        raise RuntimeError("RSS response contained no parseable posts")
    return posts


def fetch_rss(feed):
    encoded = urllib.parse.quote(feed["url"], safe="")
    candidates = [
        "https://proxy.cors.dev/" + feed["url"],
        "https://api.allorigins.win/raw?url=" + encoded,
        "https://corsproxy.io/?" + encoded,
        feed["url"],
    ]
    errors = []
    for url in candidates:
        try:
            posts = parse_rss(feed, request_bytes(url))
            print(f'{feed["name"]}: retrieved {len(posts)} posts through {urllib.parse.urlparse(url).netloc}')
            return posts
        except Exception as error:
            errors.append(f"{urllib.parse.urlparse(url).netloc}: {error}")
            print(f'{feed["name"]}: RSS source failed ({errors[-1]})')
    raise RuntimeError("All RSS sources failed: " + " | ".join(errors))


def fetch_json(url):
    payload = json.loads(request_bytes(url, "application/json, */*").decode("utf-8-sig"))
    return payload


def fetch_archive_api(feed):
    """Fallback: read Substack's public archive API, following its cursor."""
    base = feed["url"].rsplit("/feed", 1)[0]
    cursor = ""
    posts = []
    seen_cursors = set()

    while True:
        url = base + "/api/v1/archive?sort=new&limit=12"
        if cursor:
            url += "&cursor=" + urllib.parse.quote(cursor, safe="")
        payload = fetch_json(url)

        if isinstance(payload, list):
            page = payload
            next_cursor = ""
        elif isinstance(payload, dict):
            page = payload.get("posts") or payload.get("items") or []
            next_cursor = payload.get("nextCursor") or payload.get("next_cursor") or ""
        else:
            raise RuntimeError("Unexpected archive API response")

        if not isinstance(page, list):
            raise RuntimeError("Archive API did not return a post list")

        for item in page:
            if not isinstance(item, dict):
                continue
            # Archive contains published posts only. Exclude explicit non-public entries.
            if item.get("is_published") is False:
                continue
            title = item.get("title") or ""
            slug = item.get("slug") or ""
            url = item.get("canonical_url") or (base + "/p/" + slug if slug else "")
            guid = item.get("id") or url
            body = item.get("body_html") or ""
            summary = item.get("subtitle") or item.get("description") or item.get("truncated_body_text") or ""

            # The archive list usually omits body_html. Fetch each public post body.
            if not body and slug:
                try:
                    detail = fetch_json(base + "/api/v1/posts/" + urllib.parse.quote(slug, safe=""))
                    if isinstance(detail, dict):
                        detail = detail.get("post") or detail
                    if isinstance(detail, dict):
                        body = detail.get("body_html") or ""
                        summary = detail.get("subtitle") or detail.get("description") or summary
                except Exception as error:
                    print(f'{feed["name"]}: body unavailable for "{title}": {error}')
                time.sleep(0.2)

            post = make_post(
                feed, title, url, guid,
                item.get("post_date") or item.get("published_at") or item.get("postDate"),
                summary, body,
            )
            if post:
                posts.append(post)

        if not next_cursor or not page or next_cursor in seen_cursors:
            break
        seen_cursors.add(next_cursor)
        cursor = next_cursor
        time.sleep(0.5)

    if not posts:
        raise RuntimeError("Substack archive API returned no published posts")
    print(f'{feed["name"]}: retrieved {len(posts)} posts through Substack archive API')
    return posts


class MetaCollector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.title = False
        self.title_text = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag.lower() == "meta":
            key = (attrs.get("property") or attrs.get("name") or "").lower()
            if key and attrs.get("content"):
                self.meta[key] = attrs["content"]
        elif tag.lower() == "title":
            self.title = True

    def handle_endtag(self, tag):
        if tag.lower() == "title":
            self.title = False

    def handle_data(self, data):
        if self.title:
            self.title_text.append(data)


def fetch_sitemap(feed, previous_posts):
    """Last-resort index from Substack's public sitemap when RSS/API are blocked."""
    base = feed["url"].rsplit("/feed", 1)[0]
    sitemap_url = base + "/sitemap.xml"
    encoded = urllib.parse.quote(sitemap_url, safe="")
    candidates = [
        "https://proxy.cors.dev/" + sitemap_url,
        "https://api.allorigins.win/raw?url=" + encoded,
        "https://corsproxy.io/?" + encoded,
        sitemap_url,
    ]
    root = None
    errors = []
    for url in candidates:
        try:
            root = ET.fromstring(request_bytes(url, "application/xml, text/xml, */*"))
            break
        except Exception as error:
            errors.append(str(error))
    if root is None:
        raise RuntimeError("Sitemap unavailable: " + " | ".join(errors))

    locations = []
    visited_sitemaps = set()

    def collect_sitemap(xml_root):
        for node in xml_root.iter():
            kind = local_name(node.tag)
            loc = child_text(node, "loc")
            if not loc:
                continue
            if kind == "url" and "/p/" in urllib.parse.urlparse(loc).path:
                locations.append((loc, child_text(node, "lastmod")))
            elif kind == "sitemap" and loc not in visited_sitemaps:
                visited_sitemaps.add(loc)
                nested_errors = []
                nested_root = None
                nested_candidates = [
                    "https://proxy.cors.dev/" + loc,
                    "https://api.allorigins.win/raw?url=" + urllib.parse.quote(loc, safe=""),
                    loc,
                ]
                for nested_url in nested_candidates:
                    try:
                        nested_root = ET.fromstring(request_bytes(nested_url, "application/xml, text/xml, */*"))
                        break
                    except Exception as nested_error:
                        nested_errors.append(str(nested_error))
                if nested_root is not None:
                    collect_sitemap(nested_root)
                else:
                    print(f'{feed["name"]}: nested sitemap unavailable: {loc}: {" | ".join(nested_errors)}')

    collect_sitemap(root)
    if not locations:
        raise RuntimeError("Sitemap contained no article URLs (including nested sitemap files)")

    old_by_url = {p.get("url"): p for p in previous_posts if isinstance(p, dict) and p.get("url")}
    posts = []
    for index, (url, lastmod) in enumerate(locations):
        old = old_by_url.get(url, {})
        meta = MetaCollector()
        page_html = ""
        page_errors = []
        page_candidates = [
            "https://proxy.cors.dev/" + url,
            "https://api.allorigins.win/raw?url=" + urllib.parse.quote(url, safe=""),
            url,
        ]
        for page_url in page_candidates:
            try:
                page_html = request_bytes(page_url, "text/html, application/xhtml+xml, */*").decode("utf-8", "replace")
                meta.feed(page_html)
                break
            except Exception as error:
                page_errors.append(str(error))

        slug = urllib.parse.urlparse(url).path.rstrip("/").split("/")[-1]
        title = (meta.meta.get("og:title") or (meta.title_text and "".join(meta.title_text)) or old.get("title") or slug.replace("-", " ").title())
        summary = meta.meta.get("og:description") or meta.meta.get("description") or old.get("summary") or ""
        published = meta.meta.get("article:published_time") or old.get("published") or lastmod
        body = old.get("contentHtml") or "<p>This post is available on the original publication.</p>"
        post = make_post(feed, title, url, url, published, summary, body)
        if post:
            posts.append(post)
        if index and index % 10 == 0:
            time.sleep(0.25)

    if not posts:
        raise RuntimeError("Sitemap contained no usable public articles")
    print(f'{feed["name"]}: retrieved {len(posts)} published article URLs through sitemap')
    return posts


def load_previous():
    try:
        data = json.loads(OUTPUT.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {"posts": []}
    except (OSError, json.JSONDecodeError):
        return {"posts": []}


def main():
    previous = load_previous()
    previous_posts = previous.get("posts", [])
    if not isinstance(previous_posts, list):
        previous_posts = []

    posts_by_publication = {
        feed["key"]: [post for post in previous_posts
                      if isinstance(post, dict) and post.get("publicationKey") == feed["key"]]
        for feed in FEEDS
    }
    successful = []
    failed = []

    for feed in FEEDS:
        try:
            try:
                fresh_posts = fetch_rss(feed)
            except Exception as rss_error:
                print(f'{feed["name"]}: trying Substack archive API after RSS failure: {rss_error}')
                try:
                    fresh_posts = fetch_archive_api(feed)
                except Exception as api_error:
                    print(f'{feed["name"]}: trying public sitemap after archive API failure: {api_error}')
                    fresh_posts = fetch_sitemap(feed, posts_by_publication[feed["key"]])

            # A successful empty archive is not trusted: it could be a transient upstream issue.
            if not fresh_posts:
                raise RuntimeError("No posts returned; keeping the last known-good publication index")
            posts_by_publication[feed["key"]] = fresh_posts
            successful.append(feed["key"])
        except Exception as error:
            failed.append(f'{feed["name"]}: {error}')
            print(f'{feed["name"]}: sync failed; preserving its previous {len(posts_by_publication[feed["key"]])} posts')

    if not successful:
        raise SystemExit("All Substack sources failed; the existing index was left untouched. " + " | ".join(failed))

    combined = []
    for feed in FEEDS:
        combined.extend(posts_by_publication[feed["key"]])
    combined.sort(key=lambda post: post.get("published") or "", reverse=True)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps({
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "sources": [
            {"name": feed["name"], "url": feed["url"], "status": "updated" if feed["key"] in successful else "stale"}
            for feed in FEEDS
        ],
        "posts": combined,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"Updated {len(successful)} of {len(FEEDS)} publications; {len(combined)} posts in index.")
    if failed:
        message = "Partial sync only; preserved unavailable publication indexes: " + " | ".join(failed)
        print("ERROR: " + message)
        raise SystemExit(message)


if __name__ == "__main__":
    main()
