"""Run after changing the nasheed player, playlists or media. Uses only the Python standard library."""
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ARCHIVE = Path(__file__).resolve().parent
SITE = ARCHIVE.parent
ASSET_SUFFIXES = {".css", ".js", ".svg", ".png", ".webp", ".jpg", ".jpeg", ".ico", ".webmanifest", ".woff", ".woff2"}


def local_path(url):
    name = "/nasheeds/index.html" if url == "/nasheeds/" else unquote(urlsplit(url).path)
    return SITE / name.lstrip("/")


def assets_for_player(html, playlists):
    assets = {"/nasheeds/"} | {playlist["cover"] for playlist in playlists}
    # Includes the dynamically selected artwork and artwork embedded in SVG images.
    for url in re.findall(r"""["'`](/[^"'\s`<>]+)["'`]""", html):
        if Path(urlsplit(url).path).suffix.lower() in ASSET_SUFFIXES:
            assets.add(url)
    for url in list(assets):
        if url.endswith(".webmanifest"):
            manifest = json.loads(local_path(url).read_bytes())
            assets.update(urljoin(url, icon["src"]) for icon in manifest["icons"])
        elif url.endswith(".css"):
            styles = local_path(url).read_text()
            for reference in re.findall(r"url\(\s*([^)]*?)\s*\)", styles):
                reference = reference.strip("\"'")
                if reference and not reference.startswith(("#", "//")) and not urlsplit(reference).scheme:
                    assets.add(urljoin(url, reference))
    return assets


def entry(url, kind):
    data = local_path(url).read_bytes()
    # Use a Git blob ID so the value can also be compared with the source repository.
    digest = hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()
    return {"url": url, "bytes": len(data), "kind": kind, "revision": digest}


def main():
    html = (ARCHIVE / "index.html").read_text()
    library, _ = json.JSONDecoder().raw_decode(html.split("try{musicLibrary=", 1)[1])
    playlists = library["playlists"]
    tracks = [track["src"] for playlist in playlists for track in playlist["tracks"]]
    files = [entry(url, "asset") for url in sorted(assets_for_player(html, playlists))]
    files += [entry(url, "audio") for url in sorted(set(tracks))]
    catalogue = {"trackCount": len(tracks), "files": files}
    version = hashlib.sha256(json.dumps(catalogue, sort_keys=True).encode()).hexdigest()[:16]
    manifest = {"version": version, **catalogue}
    (ARCHIVE / "offline-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"{len(tracks)} playlist entries, {len(set(tracks))} recordings, {sum(f['bytes'] for f in files):,} bytes")


if __name__ == "__main__":
    main()
