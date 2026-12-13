"""Open the existing Papercraft Studio, starting it only when needed."""
import argparse
import ctypes
from ctypes import wintypes
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
from urllib.request import build_opener, ProxyHandler
import webbrowser


ROOT = Path(__file__).resolve().parent
HOST, PORT = "127.0.0.1", 8764
URL = f"http://{HOST}:{PORT}/"
HTTP = build_opener(ProxyHandler({}))
CONSOLE = getattr(sys, "stderr", None)


def ready():
    try:
        with HTTP.open(URL, timeout=1) as page:
            head = page.read(32768).lower()
        return b"papercraft studio" in head and b"<title" in head
    except (OSError, ValueError):
        return False


def entry_url():
    scene = URL + "scene.html"
    try:
        with HTTP.open(scene, timeout=1) as page:
            if "text/html" in page.headers.get("Content-Type", ""):
                return scene
    except (OSError, ValueError):
        pass
    return URL


def listening():
    try:
        with socket.create_connection((HOST, PORT), timeout=0.5):
            return True
    except OSError:
        return False


def start():
    if ready():
        return "reused"
    if listening():
        for _ in range(10):
            time.sleep(0.3)
            if ready():
                return "reused"
        raise RuntimeError(f"Port {PORT} is already in use. No application was stopped.")
    log_dir = Path(os.environ.get("LOCALAPPDATA") or str(Path.home())) / "PapercraftStudio"
    log_dir.mkdir(parents=True, exist_ok=True)
    log_path = log_dir / "studio.log"
    console_python = Path(sys.executable).with_name("python.exe")
    executable = str(console_python if console_python.is_file() else Path(sys.executable))
    with log_path.open("ab") as log:
        proc = subprocess.Popen(
            [executable, "-B", "-u", str(ROOT / "studio.py"), "--port", str(PORT), "--no-browser"],
            cwd=ROOT, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
            creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP,
        )
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        if ready():
            return "started"
        if proc.poll() is not None:
            break
        time.sleep(0.25)
    raise RuntimeError(f"Papercraft Studio did not start.\nLog: {log_path}")


def main():
    global PORT, URL
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=PORT, help="Use a different local port for testing.")
    args = parser.parse_args()
    PORT = args.port
    URL = f"http://{HOST}:{PORT}/"
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateMutexW.argtypes = [wintypes.LPVOID, wintypes.BOOL, wintypes.LPCWSTR]
    kernel.CreateMutexW.restype = wintypes.HANDLE
    kernel.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]
    kernel.WaitForSingleObject.restype = wintypes.DWORD
    kernel.ReleaseMutex.argtypes = [wintypes.HANDLE]
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    mutex = kernel.CreateMutexW(None, False, f"Local\\PapercraftStudio{PORT}")
    if not mutex:
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        if kernel.WaitForSingleObject(mutex, 20000) not in (0, 0x80):
            raise RuntimeError("Another Papercraft Studio launcher did not finish.")
        try:
            result = start()
        finally:
            kernel.ReleaseMutex(mutex)
    finally:
        kernel.CloseHandle(mutex)
    url = entry_url()
    if getattr(sys, "stdout", None) is not None:
        print(f"Papercraft Studio {result}: {url}", flush=True)
    if not args.no_browser and not webbrowser.open(url):
        raise RuntimeError(f"Open Papercraft Studio in your browser: {url}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError) as exc:
        if CONSOLE is None:
            ctypes.windll.user32.MessageBoxW(None, str(exc), "Papercraft Studio", 0x10)
        else:
            print(str(exc), file=CONSOLE)
        sys.exit(1)
