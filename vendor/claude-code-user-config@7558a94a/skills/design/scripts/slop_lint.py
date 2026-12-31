#!/usr/bin/env python3
"""Layer A of the design anti-slop standard (plans/design-orchestration.md section 3): static rules S01 to S20 and S41.

Reads built HTML and CSS files, or a dist/ folder. A README is read too when named (README.md): only the rules on
words and lists (README_IDS), since GitHub draws the rest. One line per finding: id, level, file, snippet.
Exit 1 on any block finding, 2 on a usage or DESIGN.md error, 0 otherwise.

    slop_lint.py [--design-md DESIGN.md] <file-or-folder>...
    slop_lint.py --fixtures      red fixtures fire their own id; green fixtures have no block finding
    slop_lint.py --ids           print the ids this lint knows (implemented, then rendered)

S21 to S40 and S42 need a rendered page: they are known here, not implemented (a11y_check.mjs builds some). S41 is static.

Ideas and several patterns come from two sources, credited in full in references/signs.md:
unslop references/signs.md (CC-BY-4.0, Damir Sokolovsky) and open-design apps/daemon/src/lint-artifact.ts
(Apache-2.0). Python 3.9 and standard library only.
"""
import colorsys
import os
import re
import sys
from html import escape
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))

RULES = {
    "S01": ("block", "gradient between two hues"),
    "S02": ("block", "gradient text"),
    "S03": ("block", "emoji as icons, the sparkle"),
    "S04": ("block", "coloured glow or neon border"),
    "S05": ("warn", "glass on a card"),
    "S06": ("block", "literal colour outside the token block"),
    "S07": ("warn", "accent token used more than twice"),
    "S08": ("warn", "heading at weight 800 or 900"),
    "S09": ("block", "hype words, greeting headline, exclamation marks"),
    "S10": ("block", "fake data"),
    "S11": ("warn", "transition all, hover scale, idle pulse, layout animation"),
    "S12": ("warn", "more than 8 fully round elements"),
    "S13": ("warn", "every section centred and stacked"),
    "S14": ("block", "coloured rail on a rounded card"),
    "S15": ("warn", "digits in a column without tabular-nums"),
    "S16": ("block", "colour defined only in a dark or data-theme block"),
    "S17": ("warn", "display face the design system does not name"),
    "S18": ("warn", "every block a plated card"),
    "S19": ("warn", "one-item list, repeated section text"),
    "S20": ("warn", "copy density on a scanning surface"),
    "S41": ("block", "an empty-data line in place of blank rows"),
}
RENDERED = {
    "S47": "block", "S48": "block", "S49": "block", "S50": "block", "S51": "block", "S52": "block", "S53": "block", "S54": "block",
    "S21": "block", "S22": "warn", "S23": "block", "S24": "block", "S25": "block", "S26": "block",
    "S27": "block", "S28": "block", "S29": "block", "S30": "block", "S31": "block", "S32": "block",
    "S33": "block", "S34": "block", "S35": "block", "S36": "warn", "S37": "warn",
    "S38": "block", "S39": "block", "S40": "block", "S42": "block",
}

EMPTY_DATA_RE = re.compile(r"(?:^|[.:;!?]\s+)No\s+[A-Za-z][\w-]*(?:\s+[A-Za-z][\w-]*)?\s+(?:in|for|during)\s+(?:19|20)\d\d\b")
COLOR_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\([^)]*\)")
ROUND_RE = re.compile(r"border-radius\s*:\s*(?:50%|100%|9999px|999px|100vmax)", re.I)
TOKEN_SEL_RE = re.compile(r"(^|[\s,>])(:root|html|:host)\b|\[data-theme|\.dark\b|\.light\b")
DARK_SEL_RE = re.compile(r"\[data-theme[^\]]*\]|\.dark\b")


README_IDS = ("S03", "S09", "S10", "S19", "S20")


class Finding:
    def __init__(self, rid, path, snippet):
        self.id, self.path = rid, path
        self.snippet = re.sub(r"\s+", " ", snippet).strip()[:140]
        self.level = RULES[rid][0]

    def line(self):
        return "%s %s %s: %s" % (self.id, self.level, self.path, self.snippet)



class Rule:
    def __init__(self, sel, decls, ctx):
        self.sel, self.decls, self.ctx = sel, decls, ctx


def parse_css(css):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    rules, stack, buf, paren = [], [], "", 0

    def add_decl():
        if stack and ":" in buf:
            prop, _, val = buf.partition(":")
            stack[-1]["decls"].append((prop.strip().lower(), val.strip()))

    for ch in css:
        if ch == "(":
            paren += 1
        elif ch == ")":
            paren = max(0, paren - 1)
        if ch == "{" and paren == 0:
            stack.append({"sel": buf.strip(), "decls": []})
            buf = ""
        elif ch == "}" and paren == 0:
            add_decl()
            buf = ""
            if stack:
                node = stack.pop()
                ctx = [n["sel"] for n in stack if n["sel"].startswith("@")]
                if node["decls"] or not node["sel"].startswith("@"):
                    rules.append(Rule(node["sel"], node["decls"], ctx))
        elif ch == ";" and paren == 0:
            add_decl()
            buf = ""
        else:
            buf += ch
    return rules


def is_token_rule(r):
    return bool(TOKEN_SEL_RE.search(r.sel)) and not r.sel.startswith("@")


def is_dark_rule(r):
    if DARK_SEL_RE.search(r.sel):
        return True
    return any("prefers-color-scheme" in c and "dark" in c for c in r.ctx)


def parse_color(text):
    """(h, s, v) for a hex, rgb or hsl colour, or None."""
    m = re.match(r"#([0-9a-fA-F]{3,8})$", text)
    if m:
        h = m.group(1)
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h[:3])
        if len(h) < 6:
            return None
        r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
        return colorsys.rgb_to_hsv(r, g, b)
    m = re.match(r"rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)", text)
    if m:
        r, g, b = (min(float(x), 255) / 255.0 for x in m.groups())
        return colorsys.rgb_to_hsv(r, g, b)
    m = re.match(r"hsla?\(\s*([\d.]+)(?:deg)?[ ,]+([\d.]+)%[ ,]+([\d.]+)%", text)
    if m:
        h, s, l = float(m.group(1)) / 360.0, float(m.group(2)) / 100.0, float(m.group(3)) / 100.0
        r, g, b = colorsys.hls_to_rgb(h, l, s)
        return colorsys.rgb_to_hsv(r, g, b)
    return None


def hue_gap(a, b):
    d = abs(a - b) % 1.0
    return min(d, 1 - d) * 360


def coloured(value):
    """True when a shadow or border value carries a colour that is not neutral: a var(), or a saturated colour."""
    if "var(" in value:
        return True
    for m in COLOR_RE.finditer(value):
        hsv = parse_color(m.group(0))
        if hsv and hsv[1] > 0.25 and hsv[2] > 0.2:
            return True
    return False



VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.kids = []      # Nodes and strings

    def text(self):
        out = []
        for k in self.kids:
            out.append(k if isinstance(k, str) else k.text())
        return " ".join(" ".join(out).split())

    def classes(self):
        return (self.attrs.get("class") or "").split()

    def walk(self):
        yield self
        for k in self.kids:
            if not isinstance(k, str):
                for n in k.walk():
                    yield n


class Tree(HTMLParser):
    def __init__(self):
        HTMLParser.__init__(self, convert_charrefs=True)
        self.root = Node("#root", [], None)
        self.cur = self.root
        self.styles = []
        self._in_style = False

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.cur)
        self.cur.kids.append(n)
        if tag == "style":
            self._in_style = True
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.cur.kids.append(Node(tag, attrs, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not None and n.tag != tag:
            n = n.parent
        if n is not None and n.parent is not None:
            self.cur = n.parent
        if tag == "style":
            self._in_style = False

    def handle_data(self, data):
        if self._in_style:
            self.styles.append(data)
        else:
            self.cur.kids.append(data)


def parse_html(text):
    t = Tree()
    t.feed(text)
    return t


def ui_text_nodes(root):
    """Visible text strings, one per text node, outside script, style, code and pre."""
    out = []

    def go(n, skip):
        for k in n.kids:
            if isinstance(k, str):
                s = " ".join(k.split())
                if s and not skip:
                    out.append(s)
            else:
                go(k, skip or k.tag in ("script", "style", "code", "pre", "noscript"))
    go(root, False)
    return out


MD_SKIP_RE = re.compile(
    r"^(?P<lead>[ \t>]*(?:(?:[-*+]|\d+[.)])[ \t]+)?)(?P<fence>`{3,}(?=[^`\n]*$)|~{3,}).*?(?:^[ \t>]*(?P=fence)[`~]*[ \t]*$|\Z)"
    r"|(?P<code>(?<!`)(?P<tick>`+)(?!`)[^\n]*?(?<!`)(?P=tick)(?!`))"
    r"|<!--.*?-->", re.S | re.M)


def readme_html(text):
    """The words of a Markdown README as plain HTML: headings, paragraphs and lists. Code blocks are left out, a link
    keeps its words, and each depth of a nested list is its own list, so a parent item is not counted with its children."""
    text = MD_SKIP_RE.sub(lambda m: m.group("code") or m.group("lead") or "", text.expandtabs(4))
    text = re.sub(r"^( *)(?:> ?)+(?:\[!\w+\])?", r"\1", text, flags=re.M)
    text = re.sub(r"^ {0,3}\[[^\]^][^\]]*\]:.*$", "", text, flags=re.M)    # "[badge]: https://...", never drawn
    out, lists, starts, para = [], {}, {}, []

    def inline(s):
        s = re.sub(r"(`+)(.+?)\1", lambda m: "<code>%s</code>" % escape(m.group(2)), s)
        s = re.sub(r"!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])?", "", s)
        s = re.sub(r"\[([^\[\]]*)\](?:\([^)]*\)|\[[^\]]*\])", r"\1", s)
        return re.sub(r"\*\*|__", "", s)

    def flush():
        if para:
            out.append("<p>%s</p>" % inline(" ".join(para)))
        for depth in sorted(lists):
            out.append("<ul>%s</ul>" % "".join("<li>%s</li>" % inline(i) for i in lists[depth]))
        para[:] = []
        lists.clear()

    def close_below(depth):
        for deeper in [d for d in lists if d > depth]:
            out.append("<ul>%s</ul>" % "".join("<li>%s</li>" % inline(i) for i in lists.pop(deeper)))

    depth, blank = None, True
    for ln in text.splitlines():
        indent = len(ln) - len(ln.lstrip())
        if ln.strip() and blank and indent - max([starts[d] for d in lists if starts[d] <= indent] or [0]) >= 4:
            continue    # an indented code block, measured from the text of the item that holds it
        rule = re.match(r" {0,3}([-*_])(?: *\1){2,} *$", ln)
        item = re.match(r"( *(?:[-*+]|\d+[.)]))( +|$)(?:\[[ xX]\] )?(.*)", ln)
        if item and para and not re.match(r" *(?:[-*+]|1[.)]) +\S", ln):
            item = None    # a wrapped line that opens with a number: only "1." starts a list inside a paragraph
        head = re.match(r"(#{1,6})\s+(.*)", ln)
        if rule:
            flush()
        elif item:
            if para:
                flush()
            depth = indent
            close_below(depth)
            lists.setdefault(depth, []).append(item.group(3))
            starts[depth] = len(item.group(1)) + (len(item.group(2)) if 0 < len(item.group(2)) < 5 else 1)
        elif head:
            flush()
            out.append("<h%d>%s</h%d>" % (len(head.group(1)), inline(head.group(2)), len(head.group(1))))
        elif not ln.strip():
            if para:
                flush()
        elif lists and (ln[0].isspace() or not blank):
            if blank:    # a new paragraph belongs to the item its indent reaches, not to the last nested one
                depth = max([d for d in lists if starts[d] <= indent] or [min(lists)])
                close_below(depth)
            lists[depth][-1] += " " + ln.strip()
        else:
            if lists:
                flush()
            para.append(ln.strip())
        blank = not ln.strip() or bool(head or rule)
    flush()
    return "\n".join(out)



class Design:
    def __init__(self):
        self.exempt = []     # copy Calvin wrote, exempt from S09
        self.waivers = {}    # id -> reason line
        self.fonts = []      # faces the design system names
        self.errors = []


def parse_design_md(path):
    d = Design()
    if not path:
        return d
    with open(path, encoding="utf-8") as f:
        lines = f.read().splitlines()
    section = ""
    for ln in lines:
        m = re.match(r"#{1,6}\s+(.*)", ln)
        if m:
            h = m.group(1).lower()
            section = "exempt" if "exempt" in h else "waiv" if "waiv" in h else "font" if ("font" in h or "typeface" in h) else ""
            continue
        b = re.match(r"\s*[-*]\s+(.*)", ln)
        if not b or not section:
            continue
        body = b.group(1)
        if section in ("exempt", "font"):
            q = re.search(r"`([^`]+)`|\"([^\"]+)\"|“([^”]+)”", body)
            val = next((g for g in q.groups() if g), "") if q else re.split(r"\s+[—-]\s+|:", body)[0].strip()
            (d.exempt if section == "exempt" else d.fonts).append(val.strip())
        else:
            wm = re.match(r"(S\d\d)\b(.*)", body)
            if not wm:
                d.errors.append("waiver line does not start with an id: %s" % body[:60])
                continue
            rest = wm.group(2)
            has_record = re.search(r"\b(?:record|commit)\s+[0-9a-f]{7,40}\b", rest)
            reason = re.sub(r"\b(?:record|commit)\s+[0-9a-f]{7,40}\b", "", rest).strip(" —-|:,.")
            if wm.group(1) not in RULES:
                d.errors.append("waiver names an id the lint does not implement: %s" % wm.group(1))
            elif not has_record or len(reason) < 4:
                d.errors.append("waiver %s needs a reason and a record or commit id" % wm.group(1))
            else:
                d.waivers[wm.group(1)] = reason
    return d



HYPE_RE = re.compile(
    r"\b(revolutionary|seamless(?:ly)?|cutting[- ]edge|game[- ]chang(?:ing|er)|supercharge[d]?|unleash(?:es|ed)?|"
    r"next[- ]level|world[- ]class|blazing(?:ly)?[- ]fast|effortless(?:ly)?|empower(?:s|ing)?|delve|"
    r"reimagine[d]?|transform(?:s|ing)? your|unlock the power)\b", re.I)
GREETING_RE = re.compile(r"\b(hi,? i['’]?m|hi,? i am|hello,? i['’]?m|welcome back|hey there)\b", re.I)
EMOJI_RE = re.compile("[\U0001F300-\U0001FAFF☀-⛿✅❌✨⭐❤⚡]")
SPARKLE_RE = re.compile("[✨\U0001F31F⭐❇]")
FAKE_RE = re.compile(r"lorem|ipsum|\[X\]|123,456|\b99\.9+%|\b\d+x\b", re.I)
NUMERIC_CELL = re.compile(r"^[\s$€£+\-]*\d[\d.,]*\s*%?\s*[A-Za-z]{0,3}$")


def check_css(rules, path, design, out, spec_ctx=True, theme=None):
    """theme: when a dict, S16 is not judged here; this file's base names and dark definitions are added to it
    (theme["base"] a set, theme["dark"] {prop: (full, path)}) so the caller can judge S16 across a page's styles."""
    add = lambda rid, snip: out.append(Finding(rid, path, snip))
    base_vars, dark_vars = set(), {}
    accent_uses = 0
    for r in rules:
        token = is_token_rule(r)
        in_frames = any(c.startswith("@keyframes") or c.startswith("@-webkit-keyframes") for c in r.ctx)
        props = dict(r.decls)
        for prop, val in r.decls:
            full = "%s: %s" % (prop, val)
            for gm in re.finditer(r"(?:linear|radial|conic)-gradient\(((?:[^()]|\([^()]*\))*)\)", val):
                hues = []
                for cm in COLOR_RE.finditer(gm.group(1)):
                    hsv = parse_color(cm.group(0))
                    if hsv and hsv[1] > 0.2 and hsv[2] > 0.2:
                        hues.append(hsv[0])
                if any(hue_gap(a, b) >= 40 for i, a in enumerate(hues) for b in hues[i + 1:]):
                    add("S01", full)
            if prop in ("box-shadow", "text-shadow", "filter", "-webkit-filter", "drop-shadow"):
                for sm in re.finditer(r"(?<![\w-])0(?:px)?\s+0(?:px)?\s+(\d+)px([^,;]*)", val):
                    if int(sm.group(1)) >= 12 and coloured(sm.group(2)):
                        add("S04", full)
                        break
            if not token and not in_frames and COLOR_RE.search(val) and not (prop.startswith("--") and token):
                add("S06", "%s { %s }" % (r.sel[:40], full))
            if prop.startswith("--") and COLOR_RE.search(val):
                if is_dark_rule(r) or "[data-theme" in r.sel:
                    dark_vars.setdefault(prop, full)
                elif token:
                    base_vars.add(prop)
            if prop.startswith("--") and not COLOR_RE.search(val) and token and not is_dark_rule(r):
                base_vars.add(prop)
            if not token and re.search(r"var\(\s*--accent\b", val):
                accent_uses += 1
            if prop in ("backdrop-filter", "-webkit-backdrop-filter") and "blur" in val and \
                    re.search(r"card|panel|tile|glass|box", r.sel, re.I):
                add("S05", "%s { %s }" % (r.sel[:40], full))
            if prop == "font-weight" and val.strip() in ("800", "900", "extrabold", "black") and \
                    re.search(r"(^|[\s,>])h[1-6]\b|heading|title", r.sel, re.I):
                add("S08", "%s { %s }" % (r.sel[:40], full))
            if prop == "transition" and re.match(r"all\b", val) or prop == "transition-property" and val.strip() == "all":
                add("S11", full)
            if prop in ("transition", "transition-property") and re.search(r"\b(width|height|top|left)\b", val):
                add("S11", full)
            if prop in ("animation", "animation-name") and "pulse" in val and not re.search(r"live", r.sel, re.I):
                add("S11", "%s { %s }" % (r.sel[:40], full))
            if in_frames and prop in ("width", "height", "top", "left"):
                add("S11", "@keyframes %s: %s" % (prop, val))
            if prop == "transform" and "scale(" in val and ":hover" in r.sel and re.search(r"card|tile|panel", r.sel, re.I):
                add("S11", "%s { %s }" % (r.sel[:40], full))
            if prop in ("background-clip", "-webkit-background-clip") and val.strip().startswith("text"):
                add("S02", "%s { %s }" % (r.sel[:40], full))
        radius = props.get("border-radius", "").strip()
        rounded = bool(radius) and not re.match(r"^0(px|rem|em)?$", radius)
        for prop, val in r.decls:
            rail = False
            if prop in ("border-left", "border-inline-start", "border-right", "border-top") and rounded:
                w = re.search(r"(\d+(?:\.\d+)?)px", val)
                rail = bool(w) and float(w.group(1)) >= 3 and coloured(val)
            if prop == "box-shadow" and rounded and re.search(r"inset\s+-?[3-9]px\s+0(?:px)?\s+0", val) and coloured(val):
                rail = True
            if rail:
                add("S14", "%s { %s: %s; border-radius: %s }" % (r.sel[:40], prop, val, radius))
    if theme is not None:
        theme.setdefault("base", set()).update(base_vars)
        for prop, full in dark_vars.items():
            theme.setdefault("dark", {}).setdefault(prop, (full, path))
    else:
        judge_s16({"base": base_vars, "dark": {p: (full, path) for p, full in dark_vars.items()}}, out=out)
    if accent_uses > 2:
        add("S07", "var(--accent) used %d times" % accent_uses)
    if design.fonts:
        named = [f.lower() for f in design.fonts]
        for r in rules:
            if re.search(r"(^|[\s,>])h[1-3]\b|display", r.sel, re.I):
                for prop, val in r.decls:
                    if prop == "font-family" and "var(" not in val:
                        first = val.split(",")[0].strip(" '\"").lower()
                        if first and first not in named:
                            add("S17", "%s { font-family: %s }" % (r.sel[:30], val))


def judge_s16(*themes, out):
    """S16: a colour token set in a dark or data-theme block that no base token block among `themes` defines.
    The finding names the file that holds the dark definition."""
    base = set()
    for t in themes:
        base |= t.get("base", set())
    for t in themes:
        for prop, (full, where) in t.get("dark", {}).items():
            if prop not in base:
                out.append(Finding("S16", where, full))


def check_html(tree, path, ctx_rules, design, out):
    add = lambda rid, snip: out.append(Finding(rid, path, snip))
    nodes = list(tree.root.walk())
    texts = ui_text_nodes(tree.root)
    for t in texts:
        if EMOJI_RE.search(t):
            add("S03", t)
    for t in texts:
        rest = t
        for e in design.exempt:
            if e:
                rest = re.sub(re.escape(e), " ", rest, flags=re.I)
        m = HYPE_RE.search(rest) or GREETING_RE.search(rest)
        if m:
            add("S09", t)
        elif "!" in rest:
            add("S09", t)
    for t in texts:
        if EMPTY_DATA_RE.search(t):
            add("S41", t)
    for t in texts:
        m = FAKE_RE.search(t)
        if m and not (re.fullmatch(r"\d+x", m.group(0), re.I) and re.search(r"source|according|study", t, re.I)):
            add("S10", t)
    round_classes = set()
    for r in ctx_rules:
        if any(ROUND_RE.search("border-radius: " + v) for p, v in r.decls if p == "border-radius"):
            for m in re.finditer(r"\.([\w-]+)\s*(?:,|$)", r.sel):
                round_classes.add(m.group(1))
    n_round = 0
    for n in nodes:
        if set(n.classes()) & round_classes or ROUND_RE.search(n.attrs.get("style") or ""):
            n_round += 1
    if n_round > 8:
        add("S12", "%d fully round elements" % n_round)
    centred_cls, centred_tag, plated_cls = set(), False, set()
    for r in ctx_rules:
        props = dict(r.decls)
        sels = [s.strip() for s in r.sel.split(",")]
        if props.get("text-align", "").strip() == "center":
            for s in sels:
                if s in ("section", "main section", "main > section"):
                    centred_tag = True
                m = re.fullmatch(r"(?:section)?\.([\w-]+)", s)
                if m:
                    centred_cls.add(m.group(1))
        if all(k in props for k in ("border", "background", "border-radius", "box-shadow")) or \
                (("border" in props or "border-color" in props) and "background" in props and "border-radius" in props and "box-shadow" in props):
            for s in sels:
                m = re.fullmatch(r"(?:\w+)?\.([\w-]+)", s)
                if m:
                    plated_cls.add(m.group(1))
    sections = [n for n in nodes if n.tag == "section"]
    if len(sections) >= 3 and all(
            centred_tag or set(s.classes()) & centred_cls or "text-align:center" in (s.attrs.get("style") or "").replace(" ", "")
            for s in sections):
        add("S13", "%d sections, all text-align: center" % len(sections))
    blocks = [n for n in nodes if n.tag in ("section", "article")]
    if len(blocks) >= 3 and all(set(b.classes()) & plated_cls for b in blocks):
        add("S18", "%d blocks, all with border, fill, radius and shadow" % len(blocks))
    all_css = " ".join("%s:%s" % (p, v) for r in ctx_rules for p, v in r.decls)
    if not re.search(r"tabular-nums|\"tnum\"|'tnum'", all_css):
        for tbl in (n for n in nodes if n.tag == "table"):
            cells = [c.text() for c in tbl.walk() if c.tag == "td"]
            if sum(1 for c in cells if NUMERIC_CELL.match(c)) >= 3:
                add("S15", "table with numeric cells and no tabular-nums")
                break
    for lst in (n for n in nodes if n.tag in ("ul", "ol")):
        items = [k for k in lst.kids if not isinstance(k, str) and k.tag == "li"]
        if len(items) == 1:
            add("S19", "list of one item: %s" % items[0].text())
    seen = {}
    for s in sections:
        t = s.text().lower()
        if len(t.split()) >= 5:
            if t in seen:
                add("S19", "section text repeats another: %s" % t)
            seen[t] = True
    for lst in (n for n in nodes if n.tag in ("ul", "ol")):
        items = [k.text() for k in lst.kids if not isinstance(k, str) and k.tag == "li"]
        for it in items:
            if len(it.split()) > 18:
                add("S20", "%d words: %s" % (len(it.split()), it))
        keys = []
        for it in items:
            if re.match(r"^[^?]+\?\s+A \w+ that\b", it):
                keys.append("question-then-A-X-that")
            else:
                keys.append(" ".join(it.lower().split()[:2]))
        run = 1
        for i in range(1, len(keys)):
            run = run + 1 if keys[i] == keys[i - 1] else 1
            if run == 3:
                add("S20", "3 items in a row open with: %s" % keys[i])
    return out


def inline_rules(tree):
    rules = []
    for n in tree.root.walk():
        st = n.attrs.get("style")
        if st:
            rules.append(Rule("[style]", [(p.strip().lower(), v.strip()) for p, _, v in
                                          (d.partition(":") for d in st.split(";")) if p.strip()], []))
    return rules



def read(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def gather(paths):
    """The files to lint, and for each page the local stylesheets it links ({page: [css, ...]})."""
    files, links = [], {}
    for p in paths:
        if os.path.isdir(p):
            for d, _, names in os.walk(p):
                files += [os.path.join(d, n) for n in sorted(names) if n.lower().endswith((".html", ".htm", ".css"))]
        else:
            files.append(p)
    for f in list(files):
        if f.lower().endswith(".css") or not os.path.isfile(f):
            continue
        for n in parse_html(read(f)).root.walk():
            href = (n.attrs.get("href") or "").strip()
            if n.tag != "link" or "stylesheet" not in (n.attrs.get("rel") or "").lower().split() or not href:
                continue
            if re.match(r"[a-z][a-z0-9+.-]*:|//|/", href, re.I):
                continue  # remote or site-rooted: not a file beside the page
            css = os.path.normpath(os.path.join(os.path.dirname(f), re.split(r"[?#]", href)[0]))
            if not os.path.isfile(css):
                print("slop_lint: %s links %s, which is not there; its rules were not checked" % (f, href),
                      file=sys.stderr)
                continue
            same = [x for x in files if os.path.realpath(css) == os.path.realpath(x)]
            if same:
                css = same[0]
            else:
                files.append(css)
            links.setdefault(f, []).append(css)
    return files, links


def lint(paths, design):
    files, links = gather(paths)
    css_files = {f: parse_css(read(f)) for f in files if f.lower().endswith(".css")}
    shared = [r for rs in css_files.values() for r in rs]
    linked = set(c for cs in links.values() for c in cs)
    themes, pending = {}, []
    out = []
    for f in files:
        if f in css_files:
            themes[f] = {}
            check_css(css_files[f], f, design, out, theme=themes[f] if f in linked else None)
            for m in re.finditer(r"content\s*:\s*([\"'])(.*?)\1", read(f), re.S):
                if SPARKLE_RE.search(m.group(2)):
                    out.append(Finding("S03", f, "content: " + m.group(2)))
            continue
        text = read(f)
        if f.lower().endswith(".md"):
            words = []
            check_html(parse_html(readme_html(text)), f, [], design, words)
            out += [w for w in words if w.id in README_IDS]
            continue
        tree = parse_html(text)
        own = parse_css("\n".join(tree.styles)) + inline_rules(tree)
        page_theme = {}
        check_css(own, f, design, out, theme=page_theme)
        for s in tree.styles:
            for m in re.finditer(r"content\s*:\s*([\"'])(.*?)\1", s, re.S):
                if SPARKLE_RE.search(m.group(2)):
                    out.append(Finding("S03", f, "content: " + m.group(2)))
        for t in ui_text_nodes(tree.root):
            if SPARKLE_RE.search(t):
                pass  # already an S03 through EMOJI_RE
        check_html(tree, f, own + shared, design, out)
        pending.append((page_theme, links.get(f, [])))
    for page_theme, cs in pending:
        judge_s16(page_theme, *[themes.get(c, {}) for c in cs], out=out)
    seen, final, waived = set(), [], []
    for fd in out:
        key = (fd.id, fd.path, fd.snippet)
        if key in seen:
            continue
        seen.add(key)
        (waived if fd.id in design.waivers else final).append(fd)
    return final, waived


def run_cli(args):
    design_md, paths = None, []
    it = iter(args)
    for a in it:
        if a == "--design-md":
            design_md = next(it, None)
            if design_md is None or design_md.startswith("--"):
                print("slop_lint.py: --design-md needs a DESIGN.md path", file=sys.stderr)
                return 2
        else:
            paths.append(a)
    if not paths:
        print("usage: slop_lint.py [--design-md DESIGN.md] <file-or-folder-or-README.md>... | --fixtures | --ids",
              file=sys.stderr)
        return 2
    design = parse_design_md(design_md)
    if design.errors:
        for e in design.errors:
            print("DESIGN.md: " + e, file=sys.stderr)
        return 2
    found, waived = lint(paths, design)
    for fd in found:
        print(fd.line())
    for fd in waived:
        print("waived " + fd.line())
    blocks = sum(1 for fd in found if fd.level == "block")
    print("slop_lint: %d block, %d warn, %d waived" % (blocks, len(found) - blocks, len(waived)))
    return 1 if blocks else 0


def fixtures():
    fx = os.path.join(HERE, "fixtures")
    problems, nred, ngreen, covered = [], 0, 0, set()

    def sidecar(path):
        side = os.path.splitext(path)[0] + ".design.md"
        return side if os.path.exists(side) else None

    for kind in ("red", "green"):
        d = os.path.join(fx, kind)
        for name in sorted(os.listdir(d)):
            if not name.endswith((".html", ".md")) or name.endswith(".design.md"):
                continue
            path = os.path.join(d, name)
            design = parse_design_md(sidecar(path))
            if design.errors:
                problems.append("%s/%s: DESIGN.md errors %s" % (kind, name, design.errors))
                continue
            found, _ = lint([path], design)
            ids = sorted(set(f.id for f in found))
            blocks = sorted(set(f.id for f in found if f.level == "block"))
            if kind == "red":
                nred += 1
                rid = name.split("-")[0]
                if rid not in RULES:
                    problems.append("red/%s: file name must start with a rule id" % name)
                    continue
                covered.add(rid)
                if rid not in ids:
                    problems.append("red/%s: did not fire %s (fired %s)" % (name, rid, ids))
                extra = [b for b in blocks if b != rid]
                if extra:
                    problems.append("red/%s: also fired block rule %s" % (name, extra))
            else:
                ngreen += 1
                bad = ids if name.endswith(".md") else blocks    # a misread README shows first as a list warning
                if bad:
                    problems.append("green/%s: findings %s" % (name, bad))
    for rid in RULES:
        if rid not in covered:
            problems.append("no red fixture for %s" % rid)
    a, b = os.path.join(fx, "red", "S09-greeting.html"), os.path.join(fx, "green", "exempt-greeting.html")
    if not (os.path.exists(a) and os.path.exists(b) and read(a) == read(b)):
        problems.append("S09 exemption pair: red/S09-greeting.html and green/exempt-greeting.html must be the same page")
    if not os.path.exists(os.path.join(fx, "green", "exempt-greeting.design.md")):
        problems.append("S09 exemption pair: green/exempt-greeting.design.md is missing")
    bad = os.path.join(fx, "bad-waiver.design.md")
    if not (os.path.exists(bad) and parse_design_md(bad).errors):
        problems.append("fixtures/bad-waiver.design.md must be refused by the waiver parser")
    for argv in (["--design-md"], [fx, "--design-md"], ["--design-md", "--design-md", fx]):
        with open(os.devnull, "w") as null:
            saved = sys.stdout, sys.stderr
            sys.stdout = sys.stderr = null
            try:
                rc = run_cli(argv)
            finally:
                sys.stdout, sys.stderr = saved
        if rc != 2:
            problems.append("run_cli %s returned %s, want 2 (usage error)" % (argv, rc))
    for p in problems:
        print("FAIL " + p)
    print("slop_lint fixtures: %d red, %d green, %d problems" % (nred, ngreen, len(problems)))
    if problems:
        return 1
    print("fixtures ok")
    return 0


def main(argv):
    if argv and argv[0] == "--fixtures":
        return fixtures()
    if argv and argv[0] == "--ids":
        print("implemented " + " ".join(sorted(RULES)))
        print("rendered " + " ".join(sorted(RENDERED)))
        return 0
    return run_cli(argv)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
