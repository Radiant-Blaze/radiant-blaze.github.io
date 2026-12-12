"""Validate all generated feeds, their source coverage, discovery, and page links."""

from datetime import datetime
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urlparse
import json
import re
import sys
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
ORIGIN = "https://radiant-blaze.github.io"
PUBLIC_AUTHOR = "Radiant Blaze"
EXPECTED_COUNTS = {"all": 30, "blog": 3, "ctf": 27}
CONTENT_NS = "http://purl.org/rss/1.0/modules/content/"
DC_NS = "http://purl.org/dc/elements/1.1/"
ATOM_NS = "http://www.w3.org/2005/Atom"
FEEDS = {
    "all": {
        "title": "Radiant Blaze",
        "rss": "rss.xml",
        "json": "feed.json",
        "rss_url": f"{ORIGIN}/rss.xml",
        "json_url": f"{ORIGIN}/feed.json",
    },
    "blog": {
        "title": "Radiant Blaze Blog",
        "description": "Recent blog posts from Radiant Blaze.",
        "rss": "feeds/blog.xml",
        "json": "feeds/blog.json",
        "rss_url": f"{ORIGIN}/feeds/blog.xml",
        "json_url": f"{ORIGIN}/feeds/blog.json",
    },
    "ctf": {
        "title": "Radiant Blaze CTF Writeups",
        "description": "Recent CTF writeups from Radiant Blaze.",
        "rss": "feeds/ctf.xml",
        "json": "feeds/ctf.json",
        "rss_url": f"{ORIGIN}/feeds/ctf.xml",
        "json_url": f"{ORIGIN}/feeds/ctf.json",
    },
}


def fail(message):
    raise AssertionError(message)


def require(condition, message):
    if not condition:
        fail(message)


def absolute_canonical(value, label):
    require(isinstance(value, str) and value.startswith(f"{ORIGIN}/"),
            f"{label} must be an absolute canonical {ORIGIN} URL")
    parsed = urlparse(value)
    require(parsed.scheme == "https" and parsed.netloc == "radiant-blaze.github.io",
            f"{label} must use the canonical origin")
    require(not parsed.query and not parsed.fragment, f"{label} must not include a query or fragment")


def route_exists(value):
    parsed = urlparse(value)
    pathname = unquote(parsed.path)
    if pathname.endswith("/"):
        target = DIST / pathname.strip("/") / "index.html"
    else:
        target = DIST / pathname.lstrip("/")
    require(target.is_file(), f"feed item route does not exist: {value}")


def parse_rss_date(value, label):
    require(isinstance(value, str) and value.strip(), f"RSS publication date is missing: {label}")
    try:
        return parsedate_to_datetime(value)
    except (TypeError, ValueError, OverflowError) as error:
        fail(f"invalid RSS publication date for {label}: {error}")


def parse_iso_date(value, label):
    require(isinstance(value, str) and value.strip(), f"JSON publication date is missing: {label}")
    try:
        return datetime.fromisoformat(value[:-1] + "+00:00" if value.endswith("Z") else value)
    except (TypeError, ValueError, OverflowError) as error:
        fail(f"invalid JSON publication date for {label}: {error}")


def route_urls():
    order_path = DIST / "astro-article-order.json"
    require(order_path.is_file(), "missing generated article route order")
    routes = json.loads(order_path.read_text(encoding="utf-8"))
    expected = {"blog": set(), "ctf": set()}
    for route in routes:
        kind = "blog" if route.startswith("generated/posts/") else "ctf" if route.startswith("generated/writeups/") else None
        require(kind is not None, f"unexpected article route in generated index: {route}")
        encoded = "/".join(quote(segment, safe="-_.~") for segment in route.split("/"))
        expected[kind].add(f"{ORIGIN}/{encoded}")
    require(expected["blog"], "no blog article routes were generated")
    require(expected["ctf"], "no CTF writeup routes were generated")
    return expected


def parse_feed(category, expected_routes):
    config = FEEDS[category]
    rss_path = DIST / config["rss"]
    json_path = DIST / config["json"]
    require(rss_path.is_file(), f"missing generated feed: {config['rss']}")
    require(json_path.is_file(), f"missing generated feed: {config['json']}")

    try:
        rss_root = ET.parse(rss_path).getroot()
    except ET.ParseError as error:
        fail(f"{config['rss']} is not valid XML: {error}")
    require(rss_root.tag == "rss" and rss_root.attrib.get("version") == "2.0",
            f"{config['rss']} must be an RSS 2.0 document")
    channel = rss_root.find("channel")
    require(channel is not None, f"{config['rss']} has no channel")
    for field in ("title", "link", "description", "language"):
        value = channel.findtext(field)
        require(isinstance(value, str) and value.strip(), f"{config['rss']} is missing channel {field}")
    require(channel.findtext("title") == config["title"], f"{config['rss']} has the wrong channel title")
    require(channel.findtext("link") == f"{ORIGIN}/", f"{config['rss']} has the wrong home link")
    rss_description = channel.findtext("description")
    require(channel.findtext("generator") == "Radiant Blaze", f"{config['rss']} has the wrong generator")
    require(channel.find("lastBuildDate") is None,
            f"{config['rss']} must omit lastBuildDate without a trustworthy timestamp")
    self_link = channel.find(f"{{{ATOM_NS}}}link")
    require(self_link is not None, f"{config['rss']} is missing its atom self-link")
    require(self_link.attrib.get("href") == config["rss_url"], f"{config['rss']} self-link is incorrect")
    require(self_link.attrib.get("type") == "application/rss+xml", f"{config['rss']} self-link MIME type is incorrect")
    if "description" in config:
        require(channel.findtext("description") == config["description"],
                f"{config['rss']} has the wrong channel description")

    rss_items = []
    rss_times = []
    for item in channel.findall("item"):
        title = item.findtext("title")
        link = item.findtext("link")
        guid = item.find("guid")
        description = item.findtext("description")
        encoded = item.find(f"{{{CONTENT_NS}}}encoded")
        creator = item.find(f"{{{DC_NS}}}creator")
        require(isinstance(title, str) and title.strip(), f"{config['rss']} contains an empty title")
        absolute_canonical(link, f"{config['rss']} item link")
        require(guid is not None and guid.text == link and guid.attrib.get("isPermaLink") == "true",
                f"{config['rss']} GUID is not its stable canonical item URL: {title}")
        published = parse_rss_date(item.findtext("pubDate"), title)
        require(isinstance(description, str) and description.strip(),
                f"{config['rss']} description is missing: {title}")
        require(encoded is not None and (encoded.text or "").strip(),
                f"{config['rss']} full HTML is missing: {title}")
        require(creator is not None and (creator.text or "").strip(),
                f"{config['rss']} author is missing: {title}")
        require(creator.text == PUBLIC_AUTHOR,
                f"{config['rss']} item author should use the public creator identity: {title}")
        categories = [node.text for node in item.findall("category") if node.text]
        require(categories, f"{config['rss']} categories are missing: {title}")
        route_exists(link)
        rss_items.append({
            "title": title,
            "url": link,
            "description": description,
            "date": published,
            "content_html": encoded.text,
            "tags": categories,
            "author": creator.text,
        })
        rss_times.append(published.timestamp())

    require(rss_items, f"{config['rss']} contains no items")
    require(len(rss_items) == EXPECTED_COUNTS[category],
            f"{config['rss']} should contain {EXPECTED_COUNTS[category]} items, got {len(rss_items)}")
    rss_urls = [item["url"] for item in rss_items]
    require(len(rss_urls) == len(set(rss_urls)), f"{config['rss']} contains duplicate URLs")
    require(rss_times == sorted(rss_times, reverse=True), f"{config['rss']} is not newest first")

    try:
        feed = json.loads(json_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        fail(f"{config['json']} is not valid JSON: {error}")
    require(feed.get("version") == "https://jsonfeed.org/version/1.1",
            f"{config['json']} must use JSON Feed 1.1")
    for field in ("title", "home_page_url", "feed_url", "description", "language"):
        require(isinstance(feed.get(field), str) and feed[field].strip(),
                f"{config['json']} is missing {field}")
    require(feed["title"] == config["title"], f"{config['json']} has the wrong title")
    require(feed["feed_url"] == config["json_url"], f"{config['json']} self URL is incorrect")
    require(feed["home_page_url"] == f"{ORIGIN}/", f"{config['json']} home URL is incorrect")
    require(isinstance(feed.get("authors"), list) and feed["authors"],
            f"{config['json']} is missing feed-level authors")
    require(isinstance(feed["authors"][0], dict) and isinstance(feed["authors"][0].get("name"), str)
            and feed["authors"][0]["name"].strip(), f"{config['json']} has invalid feed-level authors")
    require([author.get("name") for author in feed["authors"]] == [PUBLIC_AUTHOR],
            f"{config['json']} feed-level authors should contain only the public creator identity")
    require(feed["description"] == rss_description, f"{config['rss']} and {config['json']} descriptions differ")
    if "description" in config:
        require(feed["description"] == config["description"],
                f"{config['json']} has the wrong description")
    require(len(feed.get("items", [])) == len(rss_items),
            f"{config['rss']} and {config['json']} item counts differ")

    json_items = feed["items"]
    json_ids = [item.get("id") for item in json_items]
    require(len(json_ids) == len(set(json_ids)), f"{config['json']} contains duplicate IDs")
    json_times = []
    for rss_item, item in zip(rss_items, json_items):
        for field in ("id", "url", "title", "summary", "content_html", "content_text", "date_published"):
            require(field in item, f"{config['json']} item is missing {field}: {rss_item['title']}")
        absolute_canonical(item["id"], f"{config['json']} item id")
        absolute_canonical(item["url"], f"{config['json']} item URL")
        require(item["id"] == item["url"] == rss_item["url"],
                f"{config['json']} ID/URL mismatch: {rss_item['title']}")
        require(item["title"] == rss_item["title"], f"feed title mismatch: {rss_item['title']}")
        require(item["summary"] == rss_item["description"], f"feed summary mismatch: {rss_item['title']}")
        require(item["content_html"] == rss_item["content_html"],
                f"full HTML differs between feeds: {rss_item['title']}")
        require(isinstance(item["content_text"], str) and item["content_text"].strip(),
                f"plain text is missing: {rss_item['title']}")
        published = parse_iso_date(item["date_published"], rss_item["title"])
        require(published.timestamp() == rss_item["date"].timestamp(),
                f"publication date differs between feeds: {rss_item['title']}")
        json_times.append(published.timestamp())
        require(item.get("tags") == rss_item["tags"], f"tags differ between feeds: {rss_item['title']}")
        require(isinstance(item.get("authors"), list) and item["authors"],
                f"item author is missing: {rss_item['title']}")
        require([author.get("name") for author in item["authors"]] == [rss_item["author"]],
                f"author differs between feeds: {rss_item['title']}")
        if "image" in item:
            absolute_canonical(item["image"], f"{config['json']} image")
            image_file = DIST / unquote(urlparse(item["image"]).path).lstrip("/")
            require(image_file.is_file(), f"JSON image is missing from build output: {item['image']}")
        route_exists(item["url"])

    require(json_times == sorted(json_times, reverse=True), f"{config['json']} is not newest first")
    actual_routes = set(rss_urls)
    require(actual_routes == expected_routes,
            f"{category} feed content coverage is incorrect: expected {len(expected_routes)}, got {len(actual_routes)}")
    return {
        "title": feed["title"],
        "description": feed["description"],
        "rss_items": rss_items,
        "json_items": json_items,
        "urls": rss_urls,
    }


class LinkCollector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.anchors = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "link":
            self.links.append(attributes)
        elif tag == "a":
            self.anchors.append(attributes)


def html_links(relative_path):
    file = DIST / relative_path
    require(file.is_file(), f"missing generated page: {relative_path}")
    parser = LinkCollector()
    parser.feed(file.read_text(encoding="utf-8"))
    return parser


def contains_domain_link(anchors, domain):
    for anchor in anchors:
        href = anchor.get("href", "")
        host = (urlparse(href).hostname or "").lower()
        if host == domain or host.endswith(f".{domain}"):
            return True
    return False


def feed_alternates(parser):
    return [
        (link.get("type"), link.get("title"), link.get("href"))
        for link in parser.links
        if link.get("rel") == "alternate"
        and link.get("type") in ("application/rss+xml", "application/feed+json")
    ]


def validate_discovery():
    base = [
        ("application/rss+xml", "Radiant Blaze", FEEDS["all"]["rss_url"]),
        ("application/feed+json", "Radiant Blaze", FEEDS["all"]["json_url"]),
    ]
    html_files = sorted(DIST.rglob("*.html"))
    require(html_files, "no generated HTML pages exist")
    for file in html_files:
        page = file.relative_to(DIST).as_posix()
        if re.fullmatch(r"google[0-9a-z]+\.html", file.name, re.IGNORECASE):
            continue
        category = "blog" if page == "pages/blog.html" else "ctf" if page == "pages/ctf.html" else None
        parser = html_links(page)
        expected = base + ([
            ("application/rss+xml", FEEDS[category]["title"], FEEDS[category]["rss_url"]),
            ("application/feed+json", FEEDS[category]["title"], FEEDS[category]["json_url"]),
        ] if category else [])
        actual = feed_alternates(parser)
        require(len(actual) == len(set(actual)), f"{page} has duplicate feed discovery links")
        require(sorted(actual) == sorted(expected), f"{page} has incorrect feed autodiscovery links: {actual}")

    for page, urls in (
        ("pages/blog.html", (FEEDS["blog"]["rss_url"], FEEDS["blog"]["json_url"])),
        ("pages/ctf.html", (FEEDS["ctf"]["rss_url"], FEEDS["ctf"]["json_url"])),
    ):
        parser = html_links(page)
        hrefs = {urlparse(anchor.get("href", "")).path for anchor in parser.anchors}
        require({urlparse(url).path for url in urls}.issubset(hrefs),
                f"{page} is missing its category feed links")

    feed_page = html_links("pages/feed.html")
    feed_html = (DIST / "pages/feed.html").read_text(encoding="utf-8")
    expected_urls = {
        url
        for config in FEEDS.values()
        for url in (config["rss_url"], config["json_url"])
    }
    copied_urls = set(re.findall(r'data-copy-feed="([^"]+)"', feed_html))
    require(copied_urls == expected_urls, "feed page copy controls do not cover all six endpoints")
    for category in FEEDS.values():
        for field in ("rss_url", "json_url"):
            require(category[field] in feed_html, "feed page is missing a direct link or copy URL")
    for label in ("COPY RSS URL", "COPY JSON URL", "COPY BLOG RSS URL", "COPY CTF JSON URL"):
        require(label in feed_html, f"feed page is missing copy control: {label}")
    require(
        contains_domain_link(feed_page.anchors, "feedly.com")
        and contains_domain_link(feed_page.anchors, "inoreader.com"),
        "existing feed reader links are missing",
    )
    direct_urls = {anchor.get("href") for anchor in feed_page.anchors}
    require(expected_urls.issubset(direct_urls), "feed page direct subscription links are incomplete")


def validate_homepage_activity(all_feed):
    parser = html_links("index.html")
    activity = [
        anchor for anchor in parser.anchors
        if "home-activity-item" in anchor.get("class", "").split()
    ]
    expected = all_feed["urls"][:min(4, len(all_feed["urls"]))]
    require(len(activity) == len(expected), "homepage activity does not contain the newest four articles")
    actual = [anchor.get("href") for anchor in activity]
    require(actual == [urlparse(url).path for url in expected],
            "homepage activity order/URLs differ from the shared all-content feed")
    for href in actual:
        route_exists(f"{ORIGIN}{href}")
    html = (DIST / "index.html").read_text(encoding="utf-8")
    require("home-activity-type--blog" in html and "home-activity-type--ctf" in html,
            "homepage activity is not visually distinguished by content type")
    require("<time datetime=" in html and "home-activity-meta" in html,
            "homepage activity publication date metadata is missing")


def main():
    expected = route_urls()
    coverage = {
        "all": expected["blog"] | expected["ctf"],
        "blog": expected["blog"],
        "ctf": expected["ctf"],
    }
    results = {
        category: parse_feed(category, coverage[category])
        for category in ("all", "blog", "ctf")
    }
    require(set(results["blog"]["urls"]).isdisjoint(results["ctf"]["urls"]),
            "Blog and CTF feeds contain overlapping items")
    require(set(results["blog"]["urls"]) | set(results["ctf"]["urls"]) == set(results["all"]["urls"]),
            "category feed coverage does not match the all-content feed")
    validate_discovery()
    validate_homepage_activity(results["all"])

    print(json.dumps({
        "feeds": {
            category: {
                "title": result["title"],
                "items": len(result["urls"]),
                "rssJsonParity": True,
            }
            for category, result in results.items()
        },
        "homepageActivity": min(4, len(results["all"]["urls"])),
        "autodiscoveryAndSubscriptions": True,
        "failures": 0,
    }, indent=2))


if __name__ == "__main__":
    try:
        main()
    except AssertionError as error:
        print(f"Feed validation failed: {error}", file=sys.stderr)
        raise SystemExit(1)
