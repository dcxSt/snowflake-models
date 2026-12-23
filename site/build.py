"""Build the website into dist/.

    python site/build.py            build it
    python site/build.py --serve    build it, and show it at http://localhost:8000

It needs Python, Rust and Rust's WebAssembly target (rustup target add wasm32-unknown-unknown).
"""
import argparse
import functools
import html
import http.server
import re
import shutil
import subprocess
import threading
from pathlib import Path
from string import Template

SITE = Path(__file__).resolve().parent
REPO = SITE.parent
DIST = REPO / "dist"
GITHUB = "https://github.com/dcxSt/snowflake-models"

# directory, program, short name, title, one line about it
MODELS = [
    ("simple-automaton", "reiter", "Reiter", "Reiter’s automaton",
     "A rule you can check by hand, with three numbers in it. Out come arms, side branches and ferns."),
    ("packard-automaton", "packard", "Packard", "Packard’s automaton",
     "A cell freezes if exactly one neighbor is ice. That is all, and it took a theorem to say where it leads."),
    ("dla", "dla", "DLA", "Diffusion-limited aggregation",
     "Let a molecule wander until it bumps into the crystal, and freeze it there. Repeat."),
    ("spherical-automaton", "sphere", "Ball", "A ball of ice",
     "The one crystal that can be solved exactly, and it has a surprise in it."),
    ("cylindrical-automaton", "cylinder", "Cylinder", "Coins and pencils",
     "Swap every hexagon for a circle, and the biggest puzzle in snowflakes fits on a flat grid."),
    ("gravner-griffeath", "snowfake", "Snowfakes", "Gravner and Griffeath’s snowfakes",
     "Four simple steps in three dimensions, and the first crystals that could pass for real."),
    ("kelly-boyer", "kelly_boyer", "Kelly–Boyer", "Kelly and Boyer’s model",
     "The same grid as the snowfakes, with the made-up rules replaced by physics."),
    ("front-tracking", "front", "Front", "Front tracking",
     "No cells this time, just the outline of the crystal. How does a facet stay flat?"),
    ("phase-field", "phase", "Phase field", "Phase field",
     "A snowflake that never knows where its own surface is."),
]

KEYWORDS = {
    "python": "and as break def elif else False for from if import in is lambda None not or return True while with",
    "rust": "as break const continue else enum extern false fn for if impl in let loop match mod move mut pub "
            "ref return self Self static struct true type unsafe use where while",
}
TOKENS = {
    "python": r'(?P<comment>#.*)|(?P<string>f?"""[\s\S]*?"""|f?"[^"\n]*")',
    "rust": r'(?P<comment>//.*)|(?P<string>"(?:\\.|[^"\\])*")|(?P<attribute>#!?\[[^\n]*\])',
}
SHARED = r"|(?P<number>\b\d[\d_]*(?:\.\d+)?(?:e-?\d+)?(?:[fiu]\d+|usize)?\b)|(?P<word>[A-Za-z_]\w*)"


def highlight(code, language):
    """The code as HTML, with its comments, strings, numbers and keywords marked."""
    keywords = KEYWORDS[language].split()

    def mark(match):
        kind, text = match.lastgroup, html.escape(match.group(), quote=False)
        if kind == "word":
            kind = "keyword" if text in keywords else None
        return f'<span class="{kind}">{text}</span>' if kind else text

    parts, end = [], 0
    for match in re.finditer(TOKENS[language] + SHARED, code):
        parts += [html.escape(code[end:match.start()], quote=False), mark(match)]
        end = match.end()
    return "".join(parts) + html.escape(code[end:], quote=False)


def template(name):
    return Template((SITE / name).read_text())


def links(here=None):
    """The list of models at the top of every page."""
    up = "../" if here else ""
    return "\n".join(
        f'<a href="{up}{slug}/"{" aria-current=page" if slug == here else ""}>{short}</a>'
        for slug, _, short, _, _ in MODELS
    )


def model_page(i):
    slug, program, _, title, hook = MODELS[i]
    code = {
        language: (REPO / slug / f"{program}.{ending}").read_text()
        for language, ending in (("python", "py"), ("rust", "rs"))
    }
    before, after = MODELS[i - 1], MODELS[(i + 1) % len(MODELS)]
    return template("model.html").substitute(
        slug=slug, program=program, title=title, hook=hook, number=i + 1, count=len(MODELS),
        links=links(slug), github=GITHUB, text=(SITE / "pages" / f"{slug}.html").read_text(),
        python=highlight(code["python"], "python"), rust=highlight(code["rust"], "rust"),
        python_lines=code["python"].count("\n"), rust_lines=code["rust"].count("\n"),
        before=before[0], before_title=before[3], after=after[0], after_title=after[3],
    )


def put(name, content):
    """Write a file into dist/, unless it is there already."""
    path = DIST / name
    content = content.encode() if isinstance(content, str) else content
    if not path.exists() or path.read_bytes() != content:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)


def build():
    subprocess.run(["cargo", "build", "--release", "--quiet", "--target", "wasm32-unknown-unknown"], cwd=REPO, check=True)
    for file in (SITE / "style.css", REPO / "assets" / "icon.svg"):
        put(file.name, file.read_bytes())
    for file in (SITE / "js").rglob("*.js"):
        put(file.relative_to(SITE), file.read_bytes())
    for i, (slug, program, *_) in enumerate(MODELS):
        wasm = REPO / "target/wasm32-unknown-unknown/release" / f"{program}.wasm"
        put(f"wasm/{program}.wasm", wasm.read_bytes())
        put(f"{slug}/index.html", model_page(i))
    cards = "\n".join(
        f'<a class="card" href="{slug}/"><canvas data-model="{program}" aria-hidden="true"></canvas>'
        f"<h3>{i + 1}. {title}</h3><p>{hook}</p></a>"
        for i, (slug, program, _, title, hook) in enumerate(MODELS)
    )
    put("index.html", template("home.html").substitute(links=links(), cards=cards, github=GITHUB))


class Server(http.server.SimpleHTTPRequestHandler):
    lock = threading.Lock()
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".wasm": "application/wasm"}

    def do_GET(self):
        if self.path.endswith("/"):  # reloading a page picks up any changes
            with self.lock:
                build()
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument("--serve", action="store_true", help="show it at http://localhost:PORT")
    options.add_argument("--port", type=int, default=8000)
    options = options.parse_args()
    shutil.rmtree(DIST, ignore_errors=True)
    build()
    size = sum(f.stat().st_size for f in DIST.rglob("*") if f.is_file())
    print(f"built {DIST.relative_to(REPO)}/, {size / 1000:.0f} kB")
    if options.serve:
        print(f"http://localhost:{options.port}  (reload a page to see your changes, Ctrl-C to stop)")
        with http.server.ThreadingHTTPServer(("localhost", options.port), functools.partial(Server, directory=DIST)) as server:
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                print()
