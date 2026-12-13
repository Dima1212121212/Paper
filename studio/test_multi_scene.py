"""End-to-end smoke test for Studio scene authoring and the original page."""
from pathlib import Path
import json,sys,time
from playwright.sync_api import sync_playwright,expect

ROOT=Path(__file__).resolve().parents[1]
URL=sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:18765/"
lib="shared:folded_stock/"
key=lambda t,x,z,yaw=0,open=1:dict(time=t,x=x,z=z,yaw=yaw,open=open)
base=dict(version=2,duration=2,camera=dict(azimuth=27,elevation=45,zoom=.74,targetX=0,targetY=.38,targetZ=0,brightness=2.2,light=[-3,6,3]),objects=[
  dict(id="one",asset=lib+"alms_bench.fold.json",label="Скамья",thickness=.02,keys=[key(0,-.62,.3,0,0),key(.7,-.65,.4,20,1),key(2,-.55,.4,75,1)]),
  dict(id="two",asset=lib+"coopers_barrel.fold.json",label="Бочка",thickness=.02,keys=[key(.6,1.25,-.17,0,0),key(1.4,1.25,-.17,20,1),key(2,1.16,-.17,45,1)])
])
def read_saved(p):
    return p.evaluate("JSON.parse(localStorage.getItem('papercraft-studio-multi-scene-v2'))")
def field(p,name):
    return p.locator("#objectEditor").get_by_label(name,exact=True)
def set_number(p,name,n):
    f=field(p,name); f.fill(str(n));f.dispatch_event("change")
def launch_project(p,obj):
    p.locator("#sceneFile").set_input_files({"name":"scene-qa-fixture.json","mimeType":"application/json","buffer":json.dumps(obj).encode("utf8")})
    expect(p.locator("#sceneStatus")).to_have_text("Сцена открыта.",timeout=14000)
def seek(p,t):
    p.locator("#sceneSeek").evaluate("(n,t)=>{n.value=t;n.dispatchEvent(new Event('input'))}",t)
with sync_playwright() as w:
    args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]
    b=w.chromium.launch(args=args)
    p=b.new_page(viewport={"width":1500,"height":950},accept_downloads=True)
    errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(URL+"scene.html",wait_until="domcontentloaded")
    p.wait_for_function("window.studioRender")
    expect(p.locator("#objectList button")).to_have_count(2)
    expect(p.locator("#sceneTracks .track-row")).to_have_count(2)
    p.locator("#sceneAsset").select_option(lib+"gravel_path_straight.fold.json")
    p.locator("#addObject").click();expect(p.locator("#objectList button")).to_have_count(3)
    p.get_by_role("button",name="Дублировать").click();expect(p.locator("#objectList button")).to_have_count(4)
    q=read_saved(p);assert len({o["id"] for o in q["objects"]})==4
    assert q["objects"][2]["asset"]==q["objects"][3]["asset"]
    p.locator("#objectEditor").get_by_role("button",name="Удалить объект ",exact=False).click()
    expect(p.locator("#objectList button")).to_have_count(3)
    launch_project(p,base)
    expect(p.locator("#objectList button")).to_have_count(2)
    p.get_by_role("button",name="Выбрать Бочка").click()
    p.get_by_role("button",name="Повернуть всю траекторию на плюс 15 градусов").click()
    q=read_saved(p); assert q["objects"][1]["keys"][0]["yaw"]==15 and q["objects"][0]==base["objects"][0]
    seek(p,1.63);p.locator("#addKey").click()
    set_number(p,"Поворот, °",57);set_number(p,"Позиция X",1.03);set_number(p,"Сборка, %",80)
    q=read_saved(p)
    e=next(k for k in q["objects"][1]["keys"] if k["time"]==1.63)
    assert (e["yaw"],e["x"],e["open"])==(57,1.03,.8)
    assert q["objects"][0]==base["objects"][0]
    # Aim a real pointer gesture at a known assembled barrel center.
    seek(p,2)
    coords=p.evaluate("""async c=>{
      const T=await import('/assets/three.module.js');
      const r=document.querySelector('#sceneStage').getBoundingClientRect();
      const camera=new T.OrthographicCamera(-2.24,2.24,1.26,-1.26,.1,30);
      const e=c.elevation*Math.PI/180,a=c.azimuth*Math.PI/180;
      camera.position.set(c.targetX+7*Math.sin(a)*Math.cos(e),c.targetY+7*Math.sin(e),c.targetZ+7*Math.cos(a)*Math.cos(e));
      camera.lookAt(c.targetX,c.targetY,c.targetZ);camera.zoom=c.zoom;camera.updateProjectionMatrix();camera.updateMatrixWorld();
      const v=new T.Vector3(1.16,.34,-.17).project(camera);
      return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2];
    }""",base["camera"])
    p.mouse.move(*coords);p.mouse.down();p.mouse.move(coords[0]+27,coords[1]-10,steps=7);p.mouse.up()
    moved=read_saved(p)
    assert moved["objects"][0]==base["objects"][0],"gesture moved the wrong object"
    assert any(a["x"]!=b["x"] or a["z"]!=b["z"] for a,b in zip(q["objects"][1]["keys"],moved["objects"][1]["keys"]))
    # True download and reload persistence.
    with p.expect_download() as e:p.locator("#saveScene").click()
    dl=e.value
    assert json.loads(Path(dl.path()).read_text(encoding="utf8"))==moved
    p.reload(wait_until="domcontentloaded");p.wait_for_function("window.studioRender")
    assert read_saved(p)==moved and p.locator("#sceneTracks .track-row").count()==2
    # Independent QA sampling and deterministic seek, then an overlapping pair rejected.
    render=b.new_page(viewport={"width":1120,"height":760});render.on("pageerror",lambda e:errors.append(str(e)))
    render.goto(URL+"scene.html?render=1",wait_until="domcontentloaded");render.wait_for_function("window.studioRender")
    result=render.evaluate("data=>studioRender.init(data)",base)
    assert not result["result"]["geometry"],result
    first=render.evaluate("studioRender.frame(20)")
    assert first!=render.evaluate("studioRender.frame(53)") and first==render.evaluate("studioRender.frame(20)")
    bad=json.loads(json.dumps(base));bad["duration"]=.25
    for o in bad["objects"]:o.update(asset=lib+"gravel_path_straight.fold.json",keys=[key(0,0,0)])
    bad_result=render.evaluate("data=>studioRender.init(data)",bad)
    assert any(x["code"]=="collision" and len(set(x["objects"]))==2 for x in bad_result["result"]["geometry"]),bad_result
    good=json.loads(json.dumps(bad))
    good["objects"][0]["keys"]=[key(0,-.9,0,20)]
    good["objects"][1]["keys"]=[key(0,.9,0,-20)]
    # Existing export backend uses the actual v2 scene route.
    def finish(project):
        response=p.request.post(URL+"api/export",data=project)
        assert response.status==202,response.text()
        job=response.json()["id"]
        for _ in range(220):
            st=p.request.get(URL+"api/export/"+job).json()
            if st["state"]!="working":return job,st
            time.sleep(.35)
        raise AssertionError("Export timed out")
    _,result=finish(bad);assert result["state"]=="error" and result["result"]["geometry"],result
    job,result=finish(good);assert result["state"]=="ready",result
    video=p.request.get(URL+"api/video/"+job);assert video.ok and b"ftyp" in video.body()[:20] and len(video.body())>1000
    legacy=b.new_page(viewport={"width":1100,"height":800});legacy.on("pageerror",lambda e:errors.append(str(e)))
    legacy.goto(URL,wait_until="domcontentloaded");legacy.wait_for_function("window.studioRender")
    expect(legacy.get_by_role("link",name="Scene editor")).to_be_visible()
    assert len(legacy.evaluate("studioRender.frame(30)"))>10000
    assert not errors,errors
    print("PASS: load 2 instances; duplicate and remove; independent timed transforms and fold; real pointer drag; JSON save/reload; collision gate; valid MP4; v1 entry unchanged.")
    b.close()
