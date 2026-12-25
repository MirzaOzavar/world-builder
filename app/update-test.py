"""Installs the application that was just built, lets it find a "newer" version on
a server in place of GitHub, and looks whether it replaced itself and is open
again. For Windows and macOS; run it only on a computer without the application.

With a folder as its argument it installs the released version that lies there
instead, and looks whether the update leaves one application that uses the same data
and shows the right name.
"""

import hashlib
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata
from pathlib import Path

WINDOWS = sys.platform == "win32"
BUNDLE = Path("src-tauri/target/release/bundle")
EARLIER = Path(sys.argv[1]) if len(sys.argv) > 1 else None
CONFIG = json.loads(Path("src-tauri/tauri.conf.json").read_text(encoding="utf-8"))
NAME = "Eä the World Builder"

if WINDOWS:
    update = next(BUNDLE.glob("nsis/*-setup.exe"))
    place = Path(os.environ["LOCALAPPDATA"]) / "World Builder" / "world-builder.exe"
    program = place
    data = Path(os.environ["LOCALAPPDATA"]) / CONFIG["identifier"] / "data"
else:
    update = next(BUNDLE.glob("macos/*.app.tar.gz"))
    place = Path("/Applications/World Builder.app")
    program = place / "Contents/MacOS/world-builder"
    data = Path.home() / "Library/Application Support" / CONFIG["identifier"] / "data"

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


def powershell(command):
    command = f"[Console]::OutputEncoding = [Text.Encoding]::UTF8; {command}"
    done = subprocess.run(["powershell", "-NoProfile", "-Command", command], capture_output=True, check=True)
    return done.stdout.decode("utf-8").split("\r\n")[:-1]


def shortcuts():
    folders = [Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs", Path.home() / "Desktop"]
    return [sorted(p.name for p in folder.glob("*World Builder*")) for folder in folders]


def names_on_windows():
    """What the user sees of an installed application, and what must be there once."""
    import winreg

    listed = []
    root = r"Software\Microsoft\Windows\CurrentVersion\Uninstall"
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, root) as key:
        for i in range(winreg.QueryInfoKey(key)[0]):
            with winreg.OpenKey(key, winreg.EnumKey(key, i)) as entry:
                try:
                    name = winreg.QueryValueEx(entry, "DisplayName")[0]
                    version = winreg.QueryValueEx(entry, "DisplayVersion")[0]
                except OSError:
                    continue
                if "World Builder" in name:
                    listed.append((name, version))
    folders = [p.name for p in place.parent.parent.glob("*World Builder*")]
    described = powershell(f"(Get-Item '{program}').VersionInfo.FileDescription")
    print(listed, folders, shortcuts(), described)
    return {
        "listed once": listed == [(NAME, CONFIG["version"])],
        "one folder": folders == ["World Builder"],
        "shortcuts": shortcuts() == [[f"{NAME}.lnk"]] * 2,
        "description": described == [NAME],
    }


def names_on_macos():
    # The application has only English texts. Its name must not depend on the
    # language of the computer, which this argument sets for one program.
    look = """
        import Foundation
        let path = CommandLine.arguments[1]
        print(Locale.preferredLanguages[0])
        print(FileManager.default.displayName(atPath: path))
        print(Bundle(path: path)?.localizedInfoDictionary?["CFBundleDisplayName"] ?? "none")
    """
    folder = Path(tempfile.mkdtemp())
    (folder / "look.swift").write_text(look)
    subprocess.run(["swiftc", folder / "look.swift", "-o", folder / "look"], check=True)
    result = {}
    for language in ("en", "tr"):
        command = [folder / "look", place, "-AppleLanguages", f"({language})"]
        lines = subprocess.run(command, capture_output=True, text=True, check=True).stdout.splitlines()
        print(lines)
        names = [unicodedata.normalize("NFC", line).removesuffix(".app") for line in lines[1:]]
        result[f"name in {language}"] = lines[0] == language and names == [NAME, NAME]
    apps = [p.name for p in place.parent.glob("*World Builder*")]
    print(apps)
    return result | {"one application": apps == [place.name]}


def uninstall():
    if not WINDOWS:
        shutil.rmtree(place)
        return {}
    subprocess.run([place.parent / "uninstall.exe", "/S"], check=True)
    for _ in range(30):
        if not place.parent.exists() and shortcuts() == [[], []]:
            break
        time.sleep(1)
    print("after uninstalling:", shortcuts())
    return {"nothing left": not place.parent.exists() and shortcuts() == [[], []], "data stays": data.exists()}


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), GitHub)
threading.Thread(target=server.serve_forever, daemon=True).start()

if EARLIER and WINDOWS:
    subprocess.run([next(EARLIER.glob("*-setup.exe")), "/S"], check=True)
    earlier = program.read_bytes()
    replaced = lambda: program.exists() and program.read_bytes() != earlier
elif WINDOWS:
    subprocess.run([update, "/S"], check=True)
    whole = program.read_bytes()
    # Tells the installed one from the one that comes.
    with program.open("ab") as file:
        file.write(b"old")
    replaced = lambda: program.exists() and program.read_bytes() == whole
else:
    if EARLIER:
        subprocess.run(["tar", "-xzf", next(EARLIER.glob("*.app.tar.gz")), "-C", place.parent], check=True)
    else:
        shutil.copytree(BUNDLE / "macos/World Builder.app", place, symlinks=True)
    before = place.stat().st_ino
    replaced = lambda: program.exists() and place.stat().st_ino != before

if EARLIER:
    # The user worked with it: it made its data.
    first = subprocess.Popen([program])
    time.sleep(8)
    first.kill()
    first.wait()
    kept = {p.relative_to(data): p.stat().st_ino for p in data.rglob("*") if p.suffix in (".db", ".sqlite")}
    print("its data:", kept)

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
if EARLIER:
    same = {p: (data / p).stat().st_ino for p in kept if (data / p).exists()}
    result["same data"] = bool(kept) and same == kept
result |= names_on_windows() if WINDOWS else names_on_macos()
print(result)
for pid in new:
    subprocess.run(["taskkill", "/F", "/PID", pid] if WINDOWS else ["kill", pid])

if not WINDOWS:
    # Opened from the window of the installer it cannot replace itself. It must
    # not try, and go on.
    asked.clear()
    image = next(BUNDLE.glob("dmg/*.dmg"))
    window = Path("/Volumes/update test")
    subprocess.run(["hdiutil", "attach", image, "-nobrowse", "-readonly", "-mountpoint", window], check=True)
    about = subprocess.run(["diskutil", "info", window], capture_output=True, text=True).stdout
    result["title of the installer"] = f" {NAME}\n" in unicodedata.normalize("NFC", about)
    inside = subprocess.Popen(
        [window / "World Builder.app/Contents/MacOS/world-builder", "--self-test"],
        env={**os.environ, "UPDATE_TEST": f"http://127.0.0.1:{server.server_port}"},
    )
    time.sleep(15)
    result["goes on inside the installer"] = inside.poll() is None
    result["looked for a version there"] = any(path.endswith("/releases/latest") for path in asked)
    result["downloaded nothing there"] = "/file" not in asked
    inside.kill()
    inside.wait()
    subprocess.run(["hdiutil", "detach", "-force", window])
time.sleep(2)
result |= uninstall()
print(result)
sys.exit(0 if all(result.values()) else 1)
