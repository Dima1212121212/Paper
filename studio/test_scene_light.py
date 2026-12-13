"""Browser regression: UI theme, separate light observer, persistent source and deletion."""
import json
import math
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright,expect

base=(sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:8764/").rstrip("/")
expect.set_options(timeout=24000)
with sync_playwright() as w:
    args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]
    browser=w.chromium.launch(args=args)
    p=browser.new_page(viewport={"width":1430,"height":950},accept_downloads=True)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(base+"/scene.html",wait_until="domcontentloaded")
    p.wait_for_function("window.studioRender")
    theme=p.get_by_role("switch",name="Тёмная тема")
    expect(theme).to_be_checked()
    assert p.locator("html").evaluate("n=>getComputedStyle(n).backgroundColor")=="rgb(14, 17, 23)"
    assert theme.bounding_box()["x"]<p.locator("#openScene").bounding_box()["x"]
    theme.uncheck()
    expect(p.locator("html")).to_have_attribute("data-scene-theme","light")
    assert p.locator("html").evaluate("n=>getComputedStyle(n).backgroundColor")=="rgb(244, 243, 237)"
    p.reload(wait_until="domcontentloaded")
    p.wait_for_function("window.studioRender")
    expect(theme).not_to_be_checked()
    theme.check()

    before={}
    with p.expect_download() as evt: p.locator("#saveScene").click()
    before=json.loads(Path(evt.value.path()).read_text(encoding="utf8"))
    stage=p.locator("#sceneStage")
    regular=stage.evaluate("c=>c.toDataURL()")
    light=p.get_by_role("button",name="Источник света")
    assert light.bounding_box()["x"]>p.locator("#sceneQA").bounding_box()["x"]
    light.click()
    expect(light).to_have_attribute("aria-pressed","true")
    expect(stage).to_have_attribute("data-mode","light")
    expect(p.locator("#lightViewNote")).to_be_visible()
    assert stage.evaluate("c=>c.toDataURL()")!=regular
    rect=stage.bounding_box();x,y=rect["x"]+rect["width"]*.48,rect["y"]+rect["height"]*.47
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+63,y+19,steps=6);p.mouse.up()
    def state():
        return p.evaluate("JSON.parse(localStorage.getItem('papercraft-studio-multi-scene-v2'))")
    moved=state()
    assert moved["camera"]["light"]!=before["camera"]["light"]
    assert all(moved["camera"][k]==v for k,v in before["camera"].items() if k!="light")
    assert moved["objects"]==before["objects"]
    r=lambda pos: math.dist(pos,[0,.35,0])
    p.mouse.wheel(0,-190)
    p.wait_for_function("previous=>JSON.parse(localStorage.getItem('papercraft-studio-multi-scene-v2')).camera.light[1]!==previous",arg=moved["camera"]["light"][1])
    close=state()
    assert r(close["camera"]["light"])<r(moved["camera"]["light"])
    assert close["camera"]["zoom"]==before["camera"]["zoom"]
    p.mouse.wheel(0,190)
    p.wait_for_function("previous=>JSON.parse(localStorage.getItem('papercraft-studio-multi-scene-v2')).camera.light[1]!==previous",arg=close["camera"]["light"][1])
    farther=state()
    assert r(farther["camera"]["light"])>r(close["camera"]["light"])
    light.click()
    expect(stage).to_have_attribute("data-mode","objects")
    expect(p.locator("#lightViewNote")).to_be_hidden()
    expect(light).to_have_attribute("aria-pressed","false")
    assert state()==farther
    assert stage.evaluate("c=>c.toDataURL()")!=regular, "Moving the light must change the regular rendered view"
    with p.expect_download() as evt: p.locator("#saveScene").click()
    saved=json.loads(Path(evt.value.path()).read_text(encoding="utf8"))
    assert saved==farther
    p.reload(wait_until="domcontentloaded");p.wait_for_function("window.studioRender")
    expect(theme).to_be_checked()
    expect(stage).to_have_attribute("data-mode","objects")
    assert state()["camera"]["light"]==farther["camera"]["light"]
    expect(p.locator("#objectList button")).to_have_count(2)
    p.get_by_role("button",name="Выбрать Бочка").click()
    p.get_by_role("button",name="Удалить объект Бочка").click()
    expect(p.locator("#objectList button")).to_have_count(1)
    assert len(state()["objects"])==1 and state()["objects"][0]["label"]=="Скамья"
    assert not errors,errors
    print("PASS: default dark, theme and light persisted; light observer independent of normal camera; real drag and wheel; JSON save; object deleted.")
    browser.close()

