import json
from pathlib import Path
import subprocess
import sys
import time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
url = "http://127.0.0.1:8767"
server = subprocess.Popen([sys.executable, str(root / "studio/studio.py"), "--no-browser", "--port", "8767"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try:
            urlopen(url + "/api/assets").close()
            break
        except OSError:
            time.sleep(.1)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("pageerror", lambda error: print(error, flush=True))
        page.goto(url + "/folded-preview.html")
        page.wait_for_function("window.foldedPreview !== undefined")
        from PIL import Image, ImageDraw
        from io import BytesIO
        import base64

        names = page.locator("#list button").all_text_contents()
        results = {}
        phases = ("net", "fold", "assembled")
        sheets = {phase: Image.new("RGB", (1280, 480), "#efe9dc") for phase in phases}
        for index, name in enumerate(names):
            page.evaluate("i => foldedPreview.seek(i, 'assembled')", index)
            results[name] = page.evaluate("() => foldedPreview.inspect()")
            if results[name]["geometry"]:
                continue
            for phase in phases:
                data = page.evaluate("""async ([i,phase]) => {
                  await foldedPreview.seek(i,phase);
                  return document.querySelector('canvas').toDataURL('image/png').split(',')[1];
                }""", [index, phase])
                frame = Image.open(BytesIO(base64.b64decode(data))).resize((256,144), Image.Resampling.LANCZOS)
                x, y = index % 5 * 256, index // 5 * 160
                sheets[phase].paste(frame,(x,y))
                ImageDraw.Draw(sheets[phase]).text((x+7,y+144),name,fill="#34362d")
        result = results
        for phase, sheet in sheets.items():
            sheet.save(Path(__file__).with_name("review-" + phase + ".jpg"), quality=91)
        print(json.dumps(result, indent=2))
        if not result or any(r["geometry"] for r in result.values()):
            sys.exit(1)
finally:
    server.terminate()
    server.wait()
