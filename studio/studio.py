"""Run the local Papercraft Studio and its MP4 export worker."""
import argparse
import base64
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import shutil
import socket
import subprocess
import threading
import uuid
import webbrowser
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
JOBS = {}
LOCK = threading.Lock()
STATIC = {
    "index.html", "studio.css", "studio.mjs", "sequence.mjs", "spruce.mjs",
    "scene.html", "multi-scene.css", "multi-scene.mjs", "multi-scene-model.mjs",
    "assets/el.png", "assets/three.module.js", "assets/GLTFLoader.js",
    "assets/BufferGeometryUtils.js",
} | {path.relative_to(ROOT).as_posix() for path in (ROOT / "scene-qa").glob("*.mjs")}


def asset_library():
    assets = {"spruce-v6": ("V6 spruce", "cross", ROOT / "assets" / "el.png")}
    for label, folder in (("Shared", ROOT.parent / "assets"), ("Studio", ROOT / "assets")):
        for path in sorted(folder.rglob("*")):
            relative = path.relative_to(folder)
            extension = path.suffix.lower()
            if "preview" in {part.lower() for part in relative.parts[:-1]}:
                continue
            folded = label == "Shared" and relative.parts[0] == "folded_stock" and path.name.endswith(".fold.json")
            if (not folded and extension not in {".png", ".glb"}) or path == assets["spruce-v6"][2]:
                continue
            if not path.is_file() or not path.resolve().is_relative_to(folder.resolve()):
                continue
            # The shared Roman paper-card GLBs are flat companions to their PNGs.
            if (extension == ".glb" and relative.parts[0] == "ancient_rome"
                and relative.parts[1] in {"People", "Props"}
                and path.with_suffix(".png").is_file()):
                continue
            asset_id = f"{label.lower()}:{relative.as_posix()}"
            name = f"{label} / {relative.with_suffix('').as_posix().replace('-', ' ')} ({extension[1:].upper()})"
            if folded:
                name = "Folded paper / " + json.loads(path.read_text(encoding="utf-8"))["name"]
            assets[asset_id] = (name, "folded" if folded else "solid" if extension == ".glb" else "card", path)
    return assets


def ffmpeg_path():
    path = shutil.which("ffmpeg")
    if path:
        return path
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def update(job, **fields):
    with LOCK:
        JOBS[job].update(fields)


def render(job, origin, project):
    output = ROOT / "renders" / f"{job}.mp4"
    partial = output.with_suffix(".partial.mp4")
    try:
        from playwright.sync_api import sync_playwright
        ffmpeg = ffmpeg_path()
        update(job, message="Checking intersections, support and framing…")
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=[
                "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
            ])
            try:
                page = browser.new_page(viewport={"width": 1600, "height": 900})
                page.goto(origin)
                page.wait_for_function("window.studioRender", timeout=15000)
                scene = page.evaluate("data => window.studioRender.init(data)", project)
                result = scene["result"]
                if result["geometry"]:
                    update(job, state="error", result=result)
                    return
                frames = math.ceil(scene["duration"] * 30)
                output.parent.mkdir(exist_ok=True)
                command = [
                    ffmpeg, "-hide_banner", "-loglevel", "error", "-f", "image2pipe",
                    "-framerate", "30", "-vcodec", "mjpeg", "-i", "pipe:0",
                    "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "18",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(partial),
                ]
                with subprocess.Popen(command, stdin=subprocess.PIPE, stderr=subprocess.PIPE) as encoder:
                    try:
                        for index in range(frames):
                            frame = page.evaluate("n => window.studioRender.frame(n)", index)
                            encoder.stdin.write(base64.b64decode(frame))
                            if index % 8 == 0:
                                update(job, message=f"Rendering frame {index+1} of {frames}…")
                        encoder.stdin.close()
                        errors = encoder.stderr.read().decode(errors="replace")
                        if encoder.wait():
                            raise RuntimeError(errors.strip() or "FFmpeg failed.")
                    except BaseException:
                        encoder.kill()
                        raise
            finally:
                browser.close()
        if project["version"] == 2:
            # Analyze the encoded result before publication, not just the input frames.
            # Hard failures: decode error or frame loss. Motion / cuts can also give
            # high local contrast, so brightness outliers merit review, not rejection.
            import runpy
            update(job, message="Checking encoded frame count and temporal stability")
            try:
                qa = runpy.run_path(str(ROOT / "scene-qa" / "temporal.py"))
                temporal = qa["scan"](qa["decode"](ffmpeg, partial, 640, 360))
                if temporal["frames"] != frames:
                    raise RuntimeError(f"Expected {frames} frames, decoded {temporal['frames']}")
                result["temporal"] = {k: v for k, v in temporal.items() if k != "trace"}
            except ModuleNotFoundError as e:
                if e.name != "numpy":
                    raise
                result["temporal"] = {"unavailable": "numpy"}
        partial.replace(output)
        update(job, state="ready", result=result)
    except Exception as error:
        update(job, state="error", message=str(error))
    finally:
        partial.unlink(missing_ok=True)


class StudioHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}

    def send_json(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_head(self):
        path = urlsplit(self.path).path
        if path == "/" or path[1:] in STATIC:
            return super().send_head()
        self.send_error(404)
        return None

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in {"/folded.mjs", "/folded-preview.mjs", "/folded-preview.html", "/folded-project.json"}:
            file = ROOT.parent / "assets" / "folded_stock" / path[1:]
            mime = {".mjs": "text/javascript", ".html": "text/html", ".json": "application/json"}
            with file.open("rb") as content:
                self.send_response(200)
                self.send_header("Content-Type", mime[file.suffix])
                self.send_header("Content-Length", str(file.stat().st_size))
                self.end_headers()
                shutil.copyfileobj(content, self.wfile)
            return
        if path == "/api/assets":
            self.send_json(200, [{"id": key, "name": name, "kind": kind}
                for key, (name, kind, _) in asset_library().items()])
            return
        if path == "/api/asset":
            key = parse_qs(urlsplit(self.path).query).get("id", [""])[0]
            entry = asset_library().get(key)
            if not entry:
                self.send_json(404, {"error": "Asset is missing from the library."})
                return
            _, kind, file = entry
            try:
                content = file.open("rb")
            except FileNotFoundError:
                self.send_json(404, {"error": "Asset is missing from the library."})
                return
            with content:
                self.send_response(200)
                self.send_header("Content-Type", {"solid": "model/gltf-binary", "folded": "application/json"}.get(kind, "image/png"))
                self.send_header("Content-Length", str(file.stat().st_size))
                self.end_headers()
                shutil.copyfileobj(content, self.wfile)
            return
        if path.startswith(("/api/export/", "/api/video/")):
            job = path.rsplit("/", 1)[-1]
            with LOCK:
                state = dict(JOBS.get(job, {}))
            if not state:
                self.send_json(404, {"error": "Export not found. The studio may have restarted."})
            elif path.startswith("/api/export/"):
                self.send_json(200, state)
            elif state["state"] == "ready":
                output = ROOT / "renders" / f"{job}.mp4"
                with output.open("rb") as video:
                    self.send_response(200)
                    self.send_header("Content-Type", "video/mp4")
                    self.send_header("Content-Length", str(output.stat().st_size))
                    self.send_header("Content-Disposition", 'attachment; filename="papercraft-sequence.mp4"')
                    self.end_headers()
                    shutil.copyfileobj(video, self.wfile)
            else:
                self.send_json(409, {"error": "The video is still rendering."})
            return
        super().do_GET()

    def do_POST(self):
        if self.path != "/api/export":
            self.send_json(404, {"error": "Unknown endpoint."})
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json(415, {"error": "Expected JSON settings."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 196608:
                raise ValueError()
            project = json.loads(self.rfile.read(length))
            if not isinstance(project, dict) or project.get("version") not in (1, 2):
                raise ValueError()
        except (ValueError, UnicodeError):
            self.send_json(400, {"error": "Invalid settings file."})
            return
        with LOCK:
            if any(state["state"] == "working" for state in JOBS.values()):
                job = None
            else:
                job = uuid.uuid4().hex
                JOBS[job] = {"state": "working", "message": "Starting export…"}
        if not job:
            self.send_json(409, {"error": "An export is already running."})
            return
        page = "scene.html" if project["version"] == 2 else ""
        origin = f"http://127.0.0.1:{self.server.server_port}/{page}"
        threading.Thread(target=render, args=(job, origin, project), daemon=True).start()
        self.send_json(202, {"id": job})


class StudioServer(ThreadingHTTPServer):
    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.allow_reuse_address = False
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8764)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    handler = functools.partial(StudioHandler, directory=ROOT)
    with StudioServer(("127.0.0.1", args.port), handler) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"Papercraft Studio: {url}", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
