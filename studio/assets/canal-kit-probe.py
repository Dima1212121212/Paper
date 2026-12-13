from pathlib import Path
import contextlib,threading,io,sys,json,base64,os
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
S=Path(__file__).resolve().parents[1]
class H(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if self.path=='/': b=b'<canvas></canvas>';tp='text/html'
  elif self.path in ['/assets/three.module.js','/assets/canal-kit.mjs']:
   b=(S/self.path[1:]).read_bytes();tp='text/javascript'
  else:self.send_error(404);return
  self.send_response(200);self.send_header('Content-Type',tp);self.end_headers();self.wfile.write(b)
s=ThreadingHTTPServer(('127.0.0.1',0),H)
threading.Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 br=pw.chromium.launch(channel='chrome',headless=True,args=['--use-angle=d3d11'])
 p=br.new_page();p.on('console',lambda msg:print(msg.text[:600]))
 p.goto(f'http://127.0.0.1:{s.server_port}/')
 data=p.evaluate("""async()=>{
 const T=await import('/assets/three.module.js'),{canalTypes,buildCanal}=await import('/assets/canal-kit.mjs');
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-3.9,3.9,2.4,-2.4,.01,50);
 cam.position.set(4,4,10);cam.lookAt(0,0,0);cam.updateMatrixWorld();
 const r=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,preserveDrawingBuffer:true});r.setSize(1482,912);r.toneMapping=T.ACESFilmicToneMapping;
 scene.background=new T.Color('#1e2d3f');scene.add(new T.HemisphereLight('#a5c4ff','#ffdbb0',1.45));
 const key=new T.DirectionalLight('#ffdabe',1.6);key.position.set(5,3,7);scene.add(key);
 const out={};
 for(let [i,k] of [...canalTypes,'steps'].entries()){
   const a=buildCanal(k),b=new T.Box3(),m=new T.Box3();scene.add(a.root);
   let low=Infinity,hi=-Infinity;
   for(let j=0;j<=120;j++){a.pose(j/120);b.setFromObject(a.root,true);m.union(b);
    low=Math.min(low,b.min.y);hi=Math.max(hi,b.min.y);
    if(!isFinite(b.max.y)||b.min.y<-.001||b.max.x>.71||b.min.x<-.71||b.max.z>.575||b.min.z<-.575||b.max.y>(k==='clock'?2.17:1.66))throw Error(k+' '+j+' '+ JSON.stringify(b));
   }out[k]={min:m.min.toArray(),max:m.max.toArray(),ground:[low,hi],triangles:a.mesh.geometry.index.count/3};
   a.pose(i===7?.40:1);
   a.root.quaternion.copy(cam.quaternion);a.root.rotation.x=0;a.root.rotation.y=(i%2?.63:-.45)+cam.rotation.y;a.root.rotation.z=0;
   a.root.position.set(((i%4)-1.5)*1.85,.14-2.27*Math.floor(i/4),0).applyQuaternion(cam.quaternion);
 }
 r.render(scene,cam);return {out,src:r.domElement.toDataURL('image/jpeg',.95).split(',')[1]};
}""")
 print(data['out']);(S/'assets/canal-kit-preview.jpg').write_bytes(base64.b64decode(data['src']));(S/'assets/canal-kit-probe.json').write_text(json.dumps(data['out'],indent=2))
 br.close()
s.shutdown()
