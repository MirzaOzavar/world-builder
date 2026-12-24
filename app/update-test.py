"""Installs the application that was just built, lets it find a "newer" version on
a server in place of GitHub, and looks whether it replaced itself and is open
again. For Windows and macOS; run it only on a computer without World Builder.
"""

import hashlib
import http.server
import json
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

WINDOWS = sys.platform == "win32"
BUNDLE = Path("src-tauri/target/release/bundle")

if WINDOWS:
    update = next(BUNDLE.glob("nsis/*-setup.exe"))
    place = Path(os.environ["LOCALAPPDATA"]) / "World Builder" / "world-builder.exe"
    program = place
else:
    update = next(BUNDLE.glob("macos/*.app.tar.gz"))
    place = Path("/Applications/World Builder.app")
    program = place / "Contents/MacOS/world-builder"

if place.exists():
    sys.exit(f"{place} is there already")
content = update.read_bytes()
asked = []


class GitHub(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        asked.append(self.path)
        here = f"http://127.0.0.1:{self.server.server_port}"
        if self.path.endswith("/releases/latest"):
            asset = {
                "name": update.name,
                "url": f"{here}/file",
                "size": len(content),
                "digest": "sha256:" + hashlib.sha256(content).hexdigest(),
            }
            body = json.dumps({"tag_name": "v999.0.0", "assets": [asset]}).encode()
        else:
            body = content
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


def running():
    if WINDOWS:
        command = ["tasklist", "/FI", "IMAGENAME eq world-builder.exe", "/FO", "CSV", "/NH"]
        lines = subprocess.run(command, capture_output=True, text=True).stdout.splitlines()
        return {line.split('","')[1] for line in lines if line.startswith('"world-builder')}
    found = subprocess.run(["pgrep", "-f", str(program)], capture_output=True, text=True)
    return set(found.stdout.split())


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), GitHub)
threading.Thread(target=server.serve_forever, daemon=True).start()

if WINDOWS:
    subprocess.run([update, "/S"], check=True)
    whole = program.read_bytes()
    # Tells the installed one from the one that comes.
    with program.open("ab") as file:
        file.write(b"old")
    replaced = lambda: program.exists() and program.read_bytes() == whole
else:
    shutil.copytree(BUNDLE / "macos/World Builder.app", place, symlinks=True)
    before = place.stat().st_ino
    replaced = lambda: program.exists() and place.stat().st_ino != before

old = subprocess.Popen(
    [program, "--self-test"],
    env={**os.environ, "UPDATE_TEST": f"http://127.0.0.1:{server.server_port}"},
)
status = old.wait(timeout=90)
print("the old version ended with", status, "after asking for", asked)
new = set()
for _ in range(90):
    time.sleep(1)
    try:
        new = running() - {str(old.pid)}
        if new and replaced():
            break
    except OSError:
        pass  # It is being written at this moment.
time.sleep(3)
result = {"replaced": replaced(), "open again": bool(new & running()), "ended well": status == 0}
print(result)
for pid in new:
    subprocess.run(["taskkill", "/F", "/PID", pid] if WINDOWS else ["kill", pid])

if not WINDOWS:
    # Opened from the window of the installer it cannot replace itself. It must
    # not try, and go on.
    asked.clear()
    image = next(BUNDLE.glob("dmg/*.dmg"))
    window = Path("/Volumes/World Builder test")
    subprocess.run(["hdiutil", "attach", image, "-nobrowse", "-readonly", "-mountpoint", window], check=True)
    inside = subprocess.Popen(
        [window / "World Builder.app/Contents/MacOS/world-builder", "--self-test"],
        env={**os.environ, "UPDATE_TEST": f"http://127.0.0.1:{server.server_port}"},
    )
    time.sleep(15)
    result["goes on inside the installer"] = inside.poll() is None
    result["looked for a version there"] = any(path.endswith("/releases/latest") for path in asked)
    result["downloaded nothing there"] = "/file" not in asked
    print(result, asked)
    inside.kill()
    inside.wait()
    subprocess.run(["hdiutil", "detach", "-force", window])
sys.exit(0 if all(result.values()) else 1)
