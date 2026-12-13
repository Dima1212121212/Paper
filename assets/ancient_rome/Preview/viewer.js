for(const asset of window.romanAssets){
  const figure=document.createElement('figure');
  const image=document.createElement('img');
  const label=asset.id.replaceAll('-',' ');
  image.src=asset.sprite;image.alt=label;image.loading='lazy';
  const caption=document.createElement('figcaption'),title=document.createElement('strong');
  title.textContent=label;caption.append(title);
  for(const [name,url] of [['PNG',asset.sprite],['Cutout GLB',asset.model],['Solid GLB',asset.solid_model]]){
    if(!url)continue;
    const link=document.createElement('a');link.textContent=name;link.href=url;link.download='';
    caption.append(link);
  }
  figure.append(image,caption);
  document.querySelector('#'+asset.category+' .grid').append(figure);
}

const canvas=document.querySelector('#stage');
const angles=[
  {yaw:.25,pitch:.30,target:[0,1.43,-.2],scale:5.7},
  {yaw:-.47,pitch:.69,target:[0,1.02,-.16],scale:6.15},
  {yaw:1.23,pitch:.31,target:[0,1.42,-.25],scale:5.35},
];
async function preview(){
  const gl=canvas.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL unavailable');
  const program=gl.createProgram();
  function compile(type,source){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  compile(gl.VERTEX_SHADER,`
    attribute vec3 position, normal;
    attribute vec2 texcoord;
    uniform vec3 cameraRight, cameraUp, cameraToward, target, translation;
    uniform vec2 extent, turn;
    varying vec2 uv;
    varying vec3 n;
    vec3 rotateY(vec3 p){return vec3(turn.x*p.x+turn.y*p.z,p.y,-turn.y*p.x+turn.x*p.z);}
    void main(){
      vec3 p=rotateY(position)+translation-target;
      gl_Position=vec4(dot(p,cameraRight)/extent.x,dot(p,cameraUp)/extent.y,-dot(p,cameraToward)/38.0,1.0);
      n=rotateY(normal);uv=texcoord;
    }
  `);
  compile(gl.FRAGMENT_SHADER,`
    precision mediump float;
    uniform vec3 tint;
    uniform bool textured;
    uniform sampler2D picture;
    varying vec2 uv;
    varying vec3 n;
    void main(){
      if(textured){
        vec4 card=texture2D(picture,uv);
        if(card.a<.42)discard;
        gl_FragColor=vec4(card.rgb,1.0);
      }else{
        float lighting=.68+.31*max(0.0,dot(normalize(n),normalize(vec3(-.58,.88,.38))));
        gl_FragColor=vec4(pow(tint*lighting,vec3(.78)),1.0);
      }
    }
  `);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
  gl.clearColor(.88,.85,.78,1);
  const uniforms=Object.fromEntries(['cameraRight','cameraUp','cameraToward','target','translation','extent','turn','tint','textured','picture'].map(name=>[name,gl.getUniformLocation(program,name)]));
  const attrs=Object.fromEntries(['position','normal','texcoord'].map(name=>[name,gl.getAttribLocation(program,name)]));
  const bytes=Uint8Array.from(atob(window.romanScene),character=>character.charCodeAt(0));
  const view=new DataView(bytes.buffer);
  const length=view.getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+length)));
  function data(index){
    const {byteOffset=0,byteLength}=doc.bufferViews[index];
    return bytes.subarray(28+length+byteOffset,28+length+byteOffset+byteLength);
  }
  const textures=await Promise.all(doc.images.map(async image=>{
    const url=URL.createObjectURL(new Blob([data(image.bufferView)],{type:image.mimeType}));
    const bitmap=new Image();bitmap.src=url;
    try{
      await bitmap.decode();
      const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      return texture;
    }finally{URL.revokeObjectURL(url);}
  }));
  const buffers=new Map();
  function bind(attr,accessor,size){
    if(accessor===undefined){gl.disableVertexAttribArray(attr);gl.vertexAttrib2f(attr,0,0);return;}
    if(!buffers.has(accessor)){
      const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data(doc.accessors[accessor].bufferView),gl.STATIC_DRAW);
      buffers.set(accessor,buffer);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,buffers.get(accessor));
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr,size,gl.FLOAT,false,0,0);
  }
  function draw({yaw,pitch,target,scale}){
    const c=Math.cos(yaw),s=Math.sin(yaw),up=Math.sin(pitch),flat=Math.cos(pitch);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(uniforms.cameraRight,c,0,-s);
    gl.uniform3f(uniforms.cameraUp,-s*up,flat,-c*up);
    gl.uniform3f(uniforms.cameraToward,s*flat,up,c*flat);
    gl.uniform3fv(uniforms.target,target);
    gl.uniform2f(uniforms.extent,scale,scale*canvas.height/canvas.width);
    for(const node of doc.nodes){
      gl.uniform3fv(uniforms.translation,node.translation);
      const [,sy,,cy]=node.rotation;
      gl.uniform2f(uniforms.turn,1-2*sy*sy,2*sy*cy);
      for(const primitive of doc.meshes[node.mesh].primitives){
        const {POSITION,NORMAL,TEXCOORD_0}=primitive.attributes;
        const {baseColorFactor,baseColorTexture}=doc.materials[primitive.material].pbrMetallicRoughness;
        gl.uniform3fv(uniforms.tint,baseColorFactor.slice(0,3));
        gl.uniform1i(uniforms.textured,Boolean(baseColorTexture));
        if(baseColorTexture)gl.bindTexture(gl.TEXTURE_2D,textures[doc.textures[baseColorTexture.index].source]);
        bind(attrs.position,POSITION,3);bind(attrs.normal,NORMAL,3);bind(attrs.texcoord,TEXCOORD_0,2);
        gl.drawArrays(gl.TRIANGLES,0,doc.accessors[POSITION].count);
      }
    }
  }
  draw(angles[0]);
  canvas.dataset.ready='true';
  const buttons=[...document.querySelectorAll('[data-angle]')];
  for(const button of buttons)button.addEventListener('click',()=>{
    for(const option of buttons)option.setAttribute('aria-pressed',String(option===button));
    draw(angles[Number(button.dataset.angle)]);
  });
}
preview().catch(error=>{console.error(error);document.querySelector('#error').hidden=false;});
