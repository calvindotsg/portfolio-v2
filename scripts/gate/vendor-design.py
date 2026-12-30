#!/usr/bin/env python3
"""Refresh the design checks ./gate runs, from a commit of their source repository.

    python3 scripts/gate/vendor-design.py <checkout of claude-code-user-config> <commit>

Writes vendor/claude-code-user-config@<short sha>/ with its SOURCE and SHA256SUMS. Then point DESIGN_VENDOR in
./gate at the new folder and remove the old one.

The source is private and this repository is public. The source's comments cite private notes, so every line that is
only a comment stays behind. The code is unchanged: Python must parse to the same tree, and node must parse the rest.
"""
import ast
import hashlib
import os
import subprocess
import sys

SKILL = "skills/design"
SCRIPTS = ["a11y_check.mjs", "cdp.mjs", "controls.mjs", "slop_lint.py"]
VERBATIM = ["vendor/axe-core/LICENSE", "vendor/axe-core/axe.min.js"]
SOURCE = """repository: calvindotsg/claude-code-user-config
commit:     {commit}
path:       skills/design
files:      the scripts ./gate runs, the two modules a11y_check.mjs imports and the axe-core build it injects;
            SHA256SUMS pins each
axe-core:   4.14.1 (Deque Systems), MPL-2.0, from its npm release, unmodified, with the v4.14.1 tag's LICENSE.
            The source's provenance note for it (vendor/axe-core/README.md there) is left out: nothing runs it.
changes:    lines that are only a comment are left out of the scripts, because they cite private notes. The code is the
            commit's. The fixtures stay in the source repository, so --fixtures does not run here;
            scripts/gate/design-red/ holds this repository's own red page for each sign the gate enforces.
refresh:    python3 scripts/gate/vendor-design.py <checkout> <commit>, when a change next touches the gate's design
            rows, and at the latest at the yearly goals change in January 2028.
"""


def without_comments(name, text):
    mark = "#" if name.endswith(".py") else "//"
    kept = [line for i, line in enumerate(text.splitlines(True))
            if not line.lstrip().startswith(mark) or (i == 0 and line.startswith("#!"))]
    out = "".join(kept)
    if name.endswith(".py") and ast.dump(ast.parse(out)) != ast.dump(ast.parse(text)):
        sys.exit("%s: leaving out its comment lines changed the code" % name)
    return out


def main(checkout, commit):
    def git(*args):
        return subprocess.run(["git", "-C", checkout, *args], check=True, stdout=subprocess.PIPE).stdout

    commit = git("rev-parse", commit + "^{commit}").decode().strip()
    root = "vendor/claude-code-user-config@" + commit[:8]
    files = {}
    for name in SCRIPTS:
        text = git("show", "%s:%s/scripts/%s" % (commit, SKILL, name)).decode()
        files["%s/scripts/%s" % (SKILL, name)] = without_comments(name, text).encode()
    for name in VERBATIM:
        files["%s/%s" % (SKILL, name)] = git("show", "%s:%s/%s" % (commit, SKILL, name))
    os.makedirs(root)
    for path, data in files.items():
        os.makedirs(os.path.dirname(os.path.join(root, path)), exist_ok=True)
        with open(os.path.join(root, path), "wb") as f:
            f.write(data)
        if path.endswith(".mjs"):
            subprocess.run(["node", "--check", os.path.join(root, path)], check=True)
    with open(os.path.join(root, "SHA256SUMS"), "w") as f:
        f.writelines("%s  %s\n" % (hashlib.sha256(files[p]).hexdigest(), p) for p in sorted(files))
    with open(os.path.join(root, "SOURCE"), "w") as f:
        f.write(SOURCE.format(commit=commit))
    print(root)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
