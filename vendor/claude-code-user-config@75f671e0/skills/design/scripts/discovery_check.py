#!/usr/bin/env python3
"""Discovery check (row 3084): reads a built site's dist/ folder for the share-card and search facts the Discovery
sources (references/sources.md, "Discovery sources (SEO and GEO)") ask of every page. Standard library only.

    discovery_check.py <dist folder>     one line per finding: id, file, detail. Exit 1 on any finding, 0 clean, 2 usage.
    discovery_check.py --fixtures        each red folder in fixtures/discovery/red/<id>-<what>/ fires its id and no other,
                                         the green folder fires none; ends with "fixtures ok".

Checks, per HTML page:
  D1 og-size      og:image:width and og:image:height are given and equal the image file's real size
  D2 og-alt       og:image:alt is present and not empty
  D3 twitter-alt  twitter:image:alt equals og:image:alt
  D4 hash-name    the og:image file name carries a content hash (a segment of 8+ letters and digits, both kinds), so a
                  new picture gets a new URL and the platforms' caches fetch it
  D5 desc-repeat  meta description is present and no other page has the same one
  D6 desc-digit   meta description holds no digit (a count or a year goes stale in a cached card)
  D7 person-image a JSON-LD Person's image is not the og:image (the face and the share card are different pictures)
  D8 jsonld-parse every application/ld+json block parses as JSON
  D9 canonical    exactly one <link rel="canonical"> with a non-blank href

What the checks read, by the HTML parsing spec (WHATWG HTML 13.2.6.4.2 to 13.2.6.4.4, "before head", "in head",
"after head"):
  In head   A <meta>, <link> or <base> counts only while the parser is in the head. The head opens at <head>, or, with
            that tag left out, at the first head-only element (base, basefont, bgsound, link, meta, noframes, script,
            style, template, title, noscript). It closes at </head>, at <body>, at any other start tag, or at text that is
            not white space outside title, style, script, noscript and template; after that it never reopens. An element
            inside a <template> never counts (its content is inert). JSON-LD counts anywhere outside a template.
  Usable    Every value read (content, href, alt, JSON-LD image) is missing unless it holds a non-blank character.
            Only the first <meta> per property or name counts, as the platforms' scrapers read it.
  URLs      Resolved as a browser does: urljoin against the page's own URL (dist/about/index.html is /about/index.html),
            or against the head's first non-blank <base href>. Any host maps to the dist folder by path; the files
            are not on the web yet.
  JSON      Strict JSON (RFC 8259): NaN, Infinity and -Infinity do not parse.
  Same URL  Two URLs are compared, and a URL is looked up in dist/, in one normal form: host in lower case, default
            port dropped, path percent-decoded.
Scope: the input is our own build output, read with the standard library's HTMLParser, not a full HTML5 tree builder.
  A page is UTF-8; a leading byte-order mark is dropped, as a browser drops it. Title and textarea content is text
  (RCDATA), whatever this Python's parser does by default. Input the check cannot read as a browser would is an error
  (exit 2), never a finding: a page that is not UTF-8, and a JSON-LD <script> with no end tag.
"""
import html.parser
import json
import os
import re
import struct
import sys
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
FIXTURES = os.path.join(HERE, "fixtures", "discovery")
IDS = ("D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9")
HASH_SEG = re.compile(r"^(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{8,}$")


HEAD_ONLY = {"base", "basefont", "bgsound", "link", "meta", "noframes", "script", "style", "template", "title",
             "noscript"}
TEXT_HOLDERS = {"title", "style", "script", "noscript"}  # their text never ends the head
RCDATA = ("title", "textarea")  # content is text, never tags (older Pythons parse tags there)


class Page(html.parser.HTMLParser):
    """Reads one page by the module doc's "In head" and "Usable" rules."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta = {}  # first value per property/name, stripped
        self.canonicals = 0  # canonical links with a non-blank href
        self.base = ""  # first non-blank <base href> in the head
        self.ld = []
        self._in_ld = False
        self._buf = []
        self._mode = "before"  # before -> head -> after; "after" is final
        self._template = 0
        self._holder = 0

    def _in_head(self):
        return self._mode == "head" and not self._template

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if self._mode == "before":
            if tag == "head" or tag in HEAD_ONLY:
                self._mode = "head"
            elif tag != "html":
                self._mode = "after"
        elif self._mode == "head" and not self._template and tag != "head" and tag not in HEAD_ONLY:
            self._mode = "after"
        if tag == "meta" and self._in_head():
            key = (a.get("property") or a.get("name") or "").strip().lower()
            if key and key not in self.meta:
                self.meta[key] = a.get("content", "").strip()
        elif tag == "link" and self._in_head() and "canonical" in a.get("rel", "").lower().split():
            if a.get("href", "").strip():
                self.canonicals += 1
        elif tag == "base" and self._in_head() and not self.base:
            self.base = a.get("href", "").strip()
        elif tag == "script" and not self._template and a.get("type", "").strip().lower() == "application/ld+json":
            self._in_ld, self._buf = True, []
        if tag == "template":
            self._template += 1
        elif tag in TEXT_HOLDERS:
            self._holder += 1
        if tag in RCDATA:
            self.set_cdata_mode(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag == "script":  # HTML ignores the slash: the script runs on to its </script> (#1040)
            self.set_cdata_mode(tag)
        elif tag == "template" or tag in TEXT_HOLDERS:
            self.handle_endtag(tag)

    def handle_data(self, data):
        if self._in_ld:
            self._buf.append(data)
        # HTML's own white space only: a no-break space is text, and ends the head (#1040)
        if self._mode != "after" and data.strip(" \t\n\f\r") and not self._template and not self._holder:
            self._mode = "after"

    def handle_endtag(self, tag):
        if tag == "script" and self._in_ld:
            self.ld.append("".join(self._buf))
            self._in_ld = False
        if tag == "head":
            self._mode = "after"
        elif tag == "template" and self._template:
            self._template -= 1
        elif tag in TEXT_HOLDERS and self._holder:
            self._holder -= 1


def image_size(path):
    """(width, height) of a PNG, JPEG, GIF or WebP file, else None (a truncated header is None, never a crash)."""
    with open(path, "rb") as f:
        data = f.read()
    if data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR":
        return struct.unpack(">II", data[16:24]) if len(data) >= 24 else None
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return struct.unpack("<HH", data[6:10]) if len(data) >= 10 else None
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        kind = data[12:16]
        if len(data) < (25 if kind == b"VP8L" else 30):
            return None
        if kind == b"VP8X":
            return (int.from_bytes(data[24:27], "little") + 1, int.from_bytes(data[27:30], "little") + 1)
        if kind == b"VP8 ":
            w, h = struct.unpack("<HH", data[26:30])
            return (w & 0x3FFF, h & 0x3FFF)
        if kind == b"VP8L":
            b = int.from_bytes(data[21:25], "little")
            return ((b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1)
        return None
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7 or marker == 0xFF:
                i += 1 if marker == 0xFF else 2
                continue
            seg = struct.unpack(">H", data[i + 2:i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack(">HH", data[i + 5:i + 9])
                return (w, h)
            i += 2 + seg
    return None


PAGE_HOST = "dist.invalid"  # stands for the site's own host: any host maps to dist/ by path


def page_url(rel, base):
    """The URL a browser resolves against: the page's own URL, or the head's <base href> resolved against it."""
    url = "https://%s/%s" % (PAGE_HOST, rel.replace(os.sep, "/"))
    return urllib.parse.urljoin(url, base) if base else url


def resolve(base_url, url):
    """urljoin as a browser does; a blank value is missing (None)."""
    url = (url or "").strip()
    return urllib.parse.urljoin(base_url, url) if url else None


def normal(url):
    """(host, path) in the module doc's "Same URL" form: lower-case host, no default port, percent-decoded path."""
    p = urllib.parse.urlsplit(url)
    host = (p.hostname or "").lower()
    try:
        port = p.port
    except ValueError:
        port = None
    if port and port != {"http": 80, "https": 443}.get(p.scheme.lower()):
        host = "%s:%d" % (host, port)
    return host, urllib.parse.unquote(p.path)


def local_path(dist, url):
    """The file in dist/ that a resolved URL names, else None."""
    path = normal(url)[1]
    if not path:
        return None
    root = os.path.abspath(dist)  # absolute on both sides, so "." and its full path give the same answer
    p = os.path.abspath(os.path.join(root, path.lstrip("/")))
    return p if p.startswith(root + os.sep) and os.path.isfile(p) else None


def has_hash(name):
    """A dot segment after the first (preview.Ab3dEf_g.jpg) or a dash part of the first (og-3f9a2c1b.png) mixes
    letters and digits over 8+ characters. An all-letter or all-digit segment (a date) does not count."""
    segs = name.split(".")[:-1]
    segs = segs[1:] + [s for x in segs[:1] for s in x.split("-")[1:]]
    return any(HASH_SEG.match(s) for s in segs)


PERSON = {"Person", "schema:Person", "http://schema.org/Person", "https://schema.org/Person"}
IMAGE = ("image", "schema:image", "http://schema.org/image", "https://schema.org/image")


def is_person(t):
    """@type names a Person: the term, or its Schema.org IRI, as a scalar or in an array."""
    return any(isinstance(x, str) and x.strip() in PERSON for x in (t if isinstance(t, list) else [t]))


def persons(node):
    if isinstance(node, list):
        for x in node:
            yield from persons(x)
    elif isinstance(node, dict):
        t = node.get("@type")
        if is_person(t):
            yield node
        for v in node.values():
            if isinstance(v, (dict, list)):
                yield from persons(v)


def image_urls(v):
    if isinstance(v, str):
        return [v] if v.strip() else []
    if isinstance(v, dict):
        return [x for x in (v.get("url"), v.get("contentUrl"), v.get("@id")) if isinstance(x, str)]
    if isinstance(v, list):
        return [u for x in v for u in image_urls(x)]
    return []


def same_url(a, b):
    """Two resolved URLs name the same file: same path, and same host unless one is the page's own."""
    (ha, pa), (hb, pb) = normal(a), normal(b)
    return pa == pb and (PAGE_HOST in (ha, hb) or ha == hb)


def strict_constant(name):
    raise ValueError("%s is not JSON" % name)


def check(dist):
    pages = []
    def fail(err):  # an unreadable folder is an error (exit 2), never a skipped one
        raise err

    for root, dirs, files in os.walk(dist, onerror=fail):
        dirs.sort()
        for name in sorted(files):
            if name.endswith(".html"):
                pages.append(os.path.join(root, name))
    if not pages:  # an empty or wrong folder is a usage error (exit 2), never a clean build
        raise ValueError("no .html page under %s" % dist)
    out, descs = [], {}
    for path in pages:
        rel = os.path.relpath(path, dist)
        p = Page()
        with open(path, encoding="utf-8-sig") as f:
            p.feed(f.read())
        p.close()
        if p._in_ld:  # out of scope (module doc): an error, not a finding
            raise ValueError("%s: a JSON-LD <script> has no end tag" % rel)
        m = p.meta
        base = page_url(rel, p.base)
        og_raw = m.get("og:image", "")
        og = resolve(base, og_raw)
        if og:
            img = local_path(dist, og)
            size = image_size(img) if img else None
            w, h = m.get("og:image:width", ""), m.get("og:image:height", "")
            if size is None:
                out.append(("D1", rel, "og:image %s: no image file of a known kind in dist" % og_raw))
            elif (w, h) != (str(size[0]), str(size[1])):
                out.append(("D1", rel, "og:image:width/height %r x %r, file is %d x %d" % (w, h, size[0], size[1])))
            stem = os.path.basename(normal(og)[1])
            if not has_hash(stem):
                out.append(("D4", rel, "og:image name %s carries no content hash" % stem))
        else:
            out.append(("D1", rel, "no og:image"))
        alt = m.get("og:image:alt", "")
        if not alt:
            out.append(("D2", rel, "og:image:alt missing or blank"))
        if m.get("twitter:image:alt", "") != alt:
            out.append(("D3", rel, "twitter:image:alt %r differs from og:image:alt %r" % (m.get("twitter:image:alt"), alt)))
        desc = m.get("description", "")
        if not desc:
            out.append(("D5", rel, "no meta description"))
        else:
            descs.setdefault(desc, []).append(rel)
            if re.search(r"\d", desc):
                out.append(("D6", rel, "description holds a digit: %r" % desc))
        for block in p.ld:
            try:
                data = json.loads(block, parse_constant=strict_constant)
            except ValueError as e:
                out.append(("D8", rel, "JSON-LD does not parse: %s" % e))
                continue
            for person in persons(data):
                if og and any(same_url(resolve(base, u), og) for k in IMAGE for u in image_urls(person.get(k))):
                    out.append(("D7", rel, "Person image is the og:image %s" % og_raw))
        if p.canonicals != 1:
            out.append(("D9", rel, "%d canonical links with an href, want 1" % p.canonicals))
    for desc, rels in descs.items():
        if len(rels) > 1:
            for rel in rels:
                out.append(("D5", rel, "description repeated on %s" % ", ".join(r for r in rels if r != rel)))
    return out


def fixtures():
    bad = []
    green = os.path.join(FIXTURES, "green")
    got = check(green)
    if got:
        bad.append("green fires %s" % sorted({g[0] for g in got}))
    red = os.path.join(FIXTURES, "red")
    seen = set()
    for name in sorted(os.listdir(red)):
        want = name.split("-")[0]
        seen.add(want)
        ids = {g[0] for g in check(os.path.join(red, name))}
        if ids != {want}:
            bad.append("red %s fires %s, want only %s" % (name, sorted(ids), want))
    for i in IDS:
        if i not in seen:
            bad.append("no red fixture for %s" % i)
    for b in bad:
        print("FAIL " + b)
    if bad:
        return 1
    print("fixtures ok")
    return 0


def main(argv):
    if argv == ["--fixtures"]:
        return fixtures()
    if len(argv) != 1 or not os.path.isdir(argv[0]):
        print(__doc__.strip().splitlines()[2], file=sys.stderr)
        return 2
    try:
        found = check(argv[0])
    except (OSError, ValueError) as e:  # an error is never a finding: exit 2, not 1 (UnicodeDecodeError is a ValueError)
        print("error: %s" % e, file=sys.stderr)
        return 2
    for i, rel, detail in found:
        print("%s %s: %s" % (i, rel, detail))
    print("%d finding(s)" % len(found) if found else "discovery ok")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
