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

# directory, program, short name, title, and a caption for the front page
MODELS = [
    ("simple-automaton", "reiter", "Reiter", "Reiter’s automaton",
     "Reiter (2005). Discrete vapor diffusion on a hexagonal grid."),
    ("packard-automaton", "packard", "Packard", "Packard’s automaton",
     "Packard (1984). Vaporless neighbor-counting rule on a hexagonal grid."),
    ("dla", "dla", "DLA", "Diffusion-limited aggregation",
     "Witten & Sander (1981). Stochastic walkers aggregating on contact."),
    ("spherical-automaton", "sphere", "Sphere", "A growing sphere",
     "Exact diffusion–attachment crossover for an isotropic ice sphere."),
    ("cylindrical-automaton", "cylinder", "Cylinder", "Cylindrical automaton",
     "Libbrecht (2013). Axisymmetric 3D crystals with measured barriers."),
    ("gravner-griffeath", "snowfake", "Gravner–Griffeath", "Gravner and Griffeath’s automaton",
     "Gravner & Griffeath (2009). 3D hexagonal automaton, 23 parameters."),
    ("kelly-boyer", "kelly_boyer", "Kelly–Boyer", "Kelly and Boyer’s automaton",
     "Kelly & Boyer (2014). 3D Laplace solver with measured attachment rates."),
    ("front-tracking", "front", "Front tracking", "Front tracking",
     "Yokoyama & Kuroda (1990). Boundary-integral growth of a tracked curve."),
    ("phase-field", "phase", "Phase field", "Phase field",
     "Demange et al. (2017). Diffuse-interface PDEs for crystal growth."),
]


def highlight(code):
    """Python as HTML, with its comments marked."""
    pattern = r'#.*|f?"""[\s\S]*?"""|f?"[^"\n]*"'
    parts, end = [], 0
    for match in re.finditer(pattern, code):
        text = html.escape(match.group(), quote=False)
        parts += [html.escape(code[end:match.start()], quote=False),
                  f'<span class="comment">{text}</span>' if text[0] == "#" or text[:3] == '"""' else text]
        end = match.end()
    return "".join(parts) + html.escape(code[end:], quote=False)


def template(name):
    return Template(tidy((SITE / name).read_text()))


def tidy(text):
    """Keep formulas on one line, and numbers with their units and with the words before them."""
    text = re.sub(r"(\d)\s(?=°C|[µnm]m\b)", "\\1\u00a0", text)
    text = re.sub(r"\b(Figure|section|Chapter)\s(?=\d)", "\\1\u00a0", text)
    text = re.sub(r"(\d|</(?:var|sub|sup)>)\s([=≥≈−×]|&lt;|&gt;)\s(?=[\d−]|<var>|exp|tanh)", "\\1\u00a0\\2\u00a0", text)
    return re.sub(r"/(?=<var>|√)", "/\u2060", text)


def links(here):
    """The list of models at the top of every page."""
    return "\n".join(
        f'<a href="../{slug}/"{" aria-current=page" if slug == here else ""}>{i} {short}</a>'
        for i, (slug, _, short, _, _) in enumerate(MODELS, 1)
    )


def model_page(i):
    slug, program, _, title, summary = MODELS[i]
    code = {ending: (REPO / slug / f"{program}.{ending}").read_text() for ending in ("py", "rs")}
    backward = (
        f'<a href="../{MODELS[i - 1][0]}/">← {i}. {MODELS[i - 1][3]}</a>'
        if i > 0 else ""
    )
    onward = (
        f'<a href="../{MODELS[i + 1][0]}/">{i + 2}. {MODELS[i + 1][3]} →</a>'
        if i + 1 < len(MODELS) else ""
    )
    return template("model.html").substitute(
        slug=slug, program=program, title=title, summary=summary, number=i + 1, links=links(slug), github=GITHUB,
        text=tidy((SITE / "pages" / f"{slug}.html").read_text().strip()), python=highlight(code["py"]),
        py_lines=code["py"].count("\n"), rust_lines=code["rs"].count("\n"), backward=backward, onward=onward,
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
    for file in [SITE / "style.css", SITE / "icon.svg", *(SITE / "js").rglob("*.js"), *(SITE / "fonts").iterdir()]:
        put(file.relative_to(SITE), file.read_bytes())
    for i, (slug, program, *_) in enumerate(MODELS):
        wasm = REPO / "target/wasm32-unknown-unknown/release" / f"{program}.wasm"
        put(f"wasm/{program}.wasm", wasm.read_bytes())
        put(f"{slug}/index.html", model_page(i))
    plates = "\n".join(
        f'<div><a href="{slug}/" aria-label="{title}"><canvas data-model="{program}"></canvas></a>'
        f'<p><a href="{slug}/">{i}. {title}</a><br>{caption}</p></div>'
        for i, (slug, program, _, title, caption) in enumerate(MODELS, 1)
    )
    put("index.html", template("home.html").substitute(plates=plates, github=GITHUB))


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
