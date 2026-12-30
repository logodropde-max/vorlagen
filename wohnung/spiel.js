import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {Reflector} from 'three/addons/objects/Reflector.js';

// Farbabstimmung wie Handykamera: leichter Weissabgleich, dezente Saettigung, weiche Lichter
T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`vec3 CustomToneMapping(vec3 c){
  c*=toneMappingExposure*vec3(1.,1.,1.05); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,.86),0.);
  c=(c*(1.+c/9.))/(1.+c*.72); return clamp(pow(c,vec3(1.03)),0.,1.); }`);
const $=i=>document.getElementById(i), touch=matchMedia('(pointer:coarse)').matches;
if(!touch) $('info').textContent='WASD zum Laufen, Maus zum Umsehen, E zum Benutzen, F für das Licht.';
// Modell-Koordinaten: x Ost, y Nord, z hoch. In three: (x, z, -y)
const P=(x,y,z)=>new T.Vector3(x,z,-y);
// Raeume: Rechteck, Lampe, Name, Belichtung
const R={
  wohn:{r:[-4.75,-1.7,-.12,2.38],l:[-2.45,.3,2.38],n:'Wohnzimmer',e:1},
  schlaf:{r:[-3.97,2.5,-.12,6.2],l:[-2,4.2,2.3],n:'Schlafzimmer',e:1},
  ankleide:{r:[0,4.07,3.35,6.4],l:[1.65,5.2,2.05],n:'Ankleide',e:1},
  flur:{r:[0,0,1.25,3.95],l:[.62,2,2.35],n:'Flur',e:1},
  kueche:{r:[1.37,1.72,4.2,3.92],l:[2.75,2.85,2.4],n:'Küche',e:1.05},
  bad:{r:[1.37,0,3.92,1.6],l:[2.4,.72,2.4],n:'Bad',e:.95},
  balkon:{r:[4.36,1.3,5.75,4.3],l:[4.3,2.83,1.5],n:'Balkon',e:1.1},
};
for(const k in R) Object.assign(R[k],{an:1,ist:1});
const canvas=$('c'), ren=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
ren.setPixelRatio(Math.min(devicePixelRatio,touch?1.75:2)); ren.toneMapping=T.CustomToneMapping; ren.autoClear=false;
const scene=new T.Scene(), hands=new T.Scene();
const cam=new T.PerspectiveCamera(72,1,.03,120), hcam=new T.PerspectiveCamera(58,1,.01,5);
cam.rotation.order='YXZ';
{ // Nachthimmel
  const g=new T.SphereGeometry(100,24,16), m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;float h(vec2 a){return fract(sin(dot(a,vec2(12.9,78.2)))*43758.5);}void main(){float y=normalize(p).y;vec3 c=mix(vec3(.030,.034,.075),vec3(.004,.007,.026),clamp(y*2.2,0.,1.));vec3 d=normalize(p);vec2 q=floor(vec2(atan(d.z,d.x)*160.,d.y*220.));c+=step(.9988,h(q))*step(.12,y)*.25;gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
  scene.add(new T.Mesh(g,m));
}
const store=new Float32Array(8);
/* Eingebackenes Licht + Spiegelungen, die zum jeweiligen Raum passen */
function patch(m,k){
  const q=R[k]||R.balkon, a=q.r, h=k==='balkon'?6:2.5;
  const u=m.userData.u={bMin:{value:new T.Vector3(a[0],0,-a[3])},bMax:{value:new T.Vector3(a[2],h,-a[1])},bPos:{value:q.c},lampe:{value:P(...q.l)},licht:q.u};
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,u);
    s.vertexShader='varying vec3 vWP;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    let maps=T.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/,'');
    maps=maps.replace('irradiance += lightMapIrradiance;',`
      vec3 Lw=normalize(lampe-vWP), nW=inverseTransformDirection(normal,viewMatrix), gW=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
      float rel=(.62+.38*dot(nW,Lw))/max(.3,.62+.38*dot(gW,Lw));
      lightMapIrradiance*=clamp(rel,.35,1.7)*licht; lmL=dot(lightMapIrradiance,vec3(.33)); irradiance+=lightMapIrradiance;`);
    const env=T.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',`reflectVec=inverseTransformDirection(reflectVec,viewMatrix);
      { vec3 aa=(bMax-vWP)/reflectVec, bb=(bMin-vWP)/reflectVec, mm=max(aa,bb); float t=min(min(mm.x,mm.y),mm.z); reflectVec=normalize(vWP+reflectVec*max(t,.01)-bPos); }`);
    s.fragmentShader='varying vec3 vWP;uniform vec3 bMin,bMax,bPos,lampe;uniform float licht;float lmL=1.;\n'+s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',env).replace('#include <lights_fragment_maps>',maps+'\n#if defined(USE_ENVMAP)\nradiance*=licht*mix(mix(.25,1.,clamp(lmL*1.4,0.,1.)),1.,metalnessFactor);\n#endif\n');
  };
  m.customProgramCacheKey=()=>'raum';
}
// ---- Laden mit echtem Fortschritt
const files=['wohnung.json','arm.json','meta.json',...Object.keys(R).map(k=>'licht/'+k+'.jpg'),'licht/aussen.jpg'];
const total=14195589; let got=0;
async function load(f){
  const r=await fetch(f); if(!r.ok) throw Error(f); const rd=r.body.getReader(), c=[];
  for(;;){const {done,value}=await rd.read(); if(done)break; c.push(value); got+=value.length; $('los').textContent='Lädt '+Math.min(99,Math.round(got/total*100))+' %';}
  return new Blob(c);
}
let cols=[], mirrors=[], arms=[], halos=[], probes={}, saunaDoor, balkonDoor, ready=false;
const pos=new T.Vector2(.62,.75); let yaw=0, pitch=-.06, eye=1.64, sit=0, sitT=0, run=false, t=0, bob=0, reach=0, reachT=0, cur='flur', expo=1;
async function boot(){
  const B=Object.fromEntries(await Promise.all(files.map(async f=>[f,await load(f)])));
  const meta=JSON.parse(await B['meta.json'].text()); cols=meta.cols;
  const L=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), glb=async f=>{ const s=atob(JSON.parse(await B[f].text()).glb), u=new Uint8Array(s.length); for(let i=0;i<s.length;i++) u[i]=s.charCodeAt(i); return L.parseAsync(u.buffer,''); };
  const [W,A]=await Promise.all([glb('wohnung.json'),glb('arm.json')]);
  const tex=async k=>{const b=await createImageBitmap(B['licht/'+k+'.jpg']); const x=new T.Texture(b); x.flipY=false; x.channel=1; x.colorSpace=T.SRGBColorSpace; x.generateMipmaps=false; x.minFilter=T.LinearFilter; x.needsUpdate=true; return x;};
  const aniso=Math.min(8,ren.capabilities.getMaxAnisotropy());
  for(const k in R){const [a,b,c,d]=R[k].r; R[k].c=new T.Vector3((a+c)/2,1.35,-(b+d)/2); R[k].u={value:1};}
  R.wohn.c.set(-1.6,1.45,-.95); R.ankleide.c.set(1.7,1.4,-5.15); R.schlaf.c.set(-1.2,1.4,-3.6);
  const by={}; W.scene.updateMatrixWorld(true);
  for(const n of W.scene.children.slice()) by[n.name]=n;
  for(const k in by){
    const x=await tex(k), cl=new Map(), g=by[k];
    g.traverse(o=>{ if(!o.isMesh) return; const s=o.material; let m=cl.get(s);
      if(!m){ m=s.clone(); m.lightMap=x; m.lightMapIntensity=Math.PI*meta.max[k]; m.side=T.DoubleSide; for(const y of [m.map,m.normalMap]) if(y) y.anisotropy=aniso; if(/^(birne|lampe|spot|led|ir)/.test(m.name)) m.emissiveIntensity=Math.min(m.emissiveIntensity,7); m.userData.e=m.emissiveIntensity; m.userData.raum=k; patch(m,k); cl.set(s,m); }
      o.material=m; });
    scene.add(g); (R[k]||{}).mats=[...cl.values()];
  }
  // Lichtschein um Lampen
  const cv=document.createElement('canvas'); cv.width=cv.height=128; const cx=cv.getContext('2d'), gr=cx.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba(255,236,205,.5)'); gr.addColorStop(.25,'rgba(255,226,185,.16)'); gr.addColorStop(1,'rgba(255,220,170,0)'); cx.fillStyle=gr; cx.fillRect(0,0,128,128); const gt=new T.CanvasTexture(cv);
  for(const [k,x,y,z,s] of [['ankleide',1.65,5.2,2.1,.6],['ankleide',1.3,4.72,.85,.6]]){const p=new T.Sprite(new T.SpriteMaterial({map:gt,blending:T.AdditiveBlending,depthWrite:false,transparent:true})); p.position.copy(P(x,y,z)); p.scale.setScalar(s); p.userData.k=k; scene.add(p); halos.push(p);}
  // Glas
  const glas=(w,h,o=.10)=>new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({color:0xbfd0cc,roughness:.03,metalness:.0,transparent:true,opacity:o,side:T.DoubleSide,depthWrite:false}));
  saunaDoor=new T.Group(); { const g=glas(.58,1.70); g.position.set(-.29,1.0,0); saunaDoor.add(g); const st=new T.MeshStandardMaterial({color:0xb9b9bb,roughness:.28,metalness:1}); for(const s of[-1,1]){const b=new T.Mesh(new T.CylinderGeometry(.009,.009,.62,14),st); b.position.set(-.50,1.02,s*.035); saunaDoor.add(b);} for(const y of[.32,1.68]){const b=new T.Mesh(new T.BoxGeometry(.06,.05,.024),st); b.position.set(-.02,y,0); saunaDoor.add(b);} saunaDoor.position.copy(P(3.215,5.512,0)); scene.add(saunaDoor); const f=glas(.16,1.70); f.position.copy(P(2.52,5.52,.98)); scene.add(f); }
  balkonDoor=new T.Group(); { const fr=new T.MeshStandardMaterial({color:0xd9d9d4,roughness:.35}); const bx=(w,h,x,y)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,.06),fr); b.position.set(x,y,0); balkonDoor.add(b);}; bx(.08,2.06,.04,1.05); bx(.08,2.06,.77,1.05); for(const y of[.10,1.0,2.03]) bx(.66,.09,.405,y); for(const [h,y] of[[.82,.55],[.95,1.52]]){const g=glas(.66,h,.16); g.position.set(.405,y,0); balkonDoor.add(g);} balkonDoor.position.copy(P(4.30,2.425,0)); balkonDoor.userData.a=Math.PI/2; scene.add(balkonDoor); fr.userData.fr=1; }
  // Umgebungs-Spiegelungen je Raum aufnehmen
  const pm=new T.PMREMGenerator(ren);
  for(const k in R){ const rt=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType,generateMipmaps:false}), cc=new T.CubeCamera(.05,80,rt); cc.position.copy(R[k].c); scene.add(cc); const tm=ren.toneMapping; ren.toneMapping=T.NoToneMapping; ren.autoClear=true; cc.update(ren,scene); ren.autoClear=false; ren.toneMapping=tm; scene.remove(cc); probes[k]=pm.fromCubemap(rt.texture).texture; rt.dispose(); }
  for(const k in R) for(const m of R[k].mats){m.envMap=probes[k]; m.envMapIntensity=1; m.needsUpdate=true;}
  scene.traverse(o=>{ if(o.isMesh&&o.material.isMeshStandardMaterial&&!o.material.envMap){ let p=o; while(p&&p!==saunaDoor&&p!==balkonDoor) p=p.parent; o.material.envMap=probes[p===balkonDoor?'kueche':'ankleide']; } });
  // Spiegel
  for(const m of meta.mir){ const g=m.r?new T.CircleGeometry(m.r,48):new T.PlaneGeometry(m.w,m.h), s=touch?512:1024, r=new Reflector(g,{textureWidth:s,textureHeight:m.h&&m.h>1?s*1.5:s,color:0xc6cac8,clipBias:.002}); r.position.copy(P(...m.c)).addScaledVector(P(...m.n),.004); r.lookAt(r.position.clone().add(P(...m.n))); r.userData.k=m.room; scene.add(r); mirrors.push(r); }
  // Arme
  const skinN=poren();
  for(const s of[1,-1]){ const g=A.scene.clone(true), h=new T.Group(); g.traverse(o=>{ if(!o.isMesh)return; const n=o.material.name; o.frustumCulled=false; if(n==='haut'){ o.material=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.52,normalMap:skinN,normalScale:new T.Vector2(.35,.35),sheen:.35,sheenColor:new T.Color(.9,.35,.22),sheenRoughness:.55,specularIntensity:.55}); } else { o.material=o.material.clone(); if(n==='hair') o.material.side=T.DoubleSide; } o.material.side=s<0||n!=='haut'?T.DoubleSide:T.FrontSide; });
    h.add(g); h.scale.x=-s; g.position.set(0,-.8216,.1304); g.rotation.y=Math.PI; hands.add(h); arms.push({h,s,m:[]}); g.traverse(o=>{if(o.morphTargetInfluences) arms.at(-1).m.push(o)}); }
  key=new T.DirectionalLight(0xffeedd,1.2); hands.add(key,key.target); fill=new T.HemisphereLight(0xfff2e2,0x9a7348,.35); hands.add(fill);
  size(); frame(0); ready=true; $('los').disabled=false; $('los').textContent='Loslaufen'; 
}
let key, fill;
function poren(){ const n=256, c=document.createElement('canvas'); c.width=c.height=n; const x=c.getContext('2d'), im=x.createImageData(n,n), h=new Float32Array(n*n);
  const pts=[...Array(420)].map(()=>[Math.random()*n,Math.random()*n]);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){let a=99,b=99;for(const p of pts){let dx=Math.abs(p[0]-i),dy=Math.abs(p[1]-j);dx=Math.min(dx,n-dx);dy=Math.min(dy,n-dy);const d=Math.hypot(dx,dy);if(d<a){b=a;a=d}else if(d<b)b=d;}h[j*n+i]=Math.min(1,(b-a)/3);}
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const g=(a,b)=>h[((b+n)%n)*n+(a+n)%n],k=(j*n+i)*4;im.data[k]=128+(g(i-1,j)-g(i+1,j))*70;im.data[k+1]=128+(g(i,j-1)-g(i,j+1))*70;im.data[k+2]=235;im.data[k+3]=255;}
  x.putImageData(im,0,0); const t=new T.CanvasTexture(c); t.wrapS=t.wrapT=T.RepeatWrapping; t.repeat.set(34,34); return t; }
// ---- Steuerung
const keys={}, mv={x:0,y:0}; let look=null, stick=null;
const TK={KeyW:'w',ArrowUp:'w',KeyS:'s',ArrowDown:'s',KeyA:'a',ArrowLeft:'a',KeyD:'d',ArrowRight:'d'};
addEventListener('keydown',e=>{ if(TK[e.code]&&run){keys[TK[e.code]]=1;e.preventDefault();} keys.shift=e.shiftKey; if(!run||e.repeat)return; if(e.code==='KeyE')use(); if(e.code==='KeyF')light(); });
addEventListener('keyup',e=>{ if(TK[e.code])keys[TK[e.code]]=0; keys.shift=e.shiftKey; }); addEventListener('blur',()=>{for(const k in keys)keys[k]=0});
const lock=()=>{ if(!touch&&canvas.requestPointerLock) try{const p=canvas.requestPointerLock(); p&&p.catch&&p.catch(()=>{});}catch{} };
const turn=(dx,dy,s)=>{ yaw-=dx*s; pitch=Math.max(-1.35,Math.min(1.35,pitch-dy*s)); };
$('los').onclick=()=>{ run=true; $('start').classList.add('weg'); $('hud').classList.add('an'); lock(); };
canvas.addEventListener('pointerdown',e=>{ if(!run)return; try{canvas.setPointerCapture(e.pointerId)}catch{}
  if(e.pointerType!=='mouse'&&e.clientX<innerWidth*.45&&!stick){ stick={id:e.pointerId,x:e.clientX,y:e.clientY}; const s=$('stick'); s.style.display='block'; s.style.left=e.clientX+'px'; s.style.top=e.clientY+'px'; s.firstChild.style.transform=''; }
  else { look={id:e.pointerId,x:e.clientX,y:e.clientY}; if(e.pointerType==='mouse') lock(); } });
canvas.addEventListener('pointermove',e=>{ if(document.pointerLockElement===canvas){ turn(e.movementX,e.movementY,.0021); return; }
  if(stick&&e.pointerId===stick.id){ let x=e.clientX-stick.x,y=e.clientY-stick.y,l=Math.hypot(x,y); if(l>50){x*=50/l;y*=50/l;} mv.x=x/50; mv.y=-y/50; $('stick').firstChild.style.transform=`translate(${x}px,${y}px)`; }
  else if(look&&e.pointerId===look.id){ turn(e.clientX-look.x,e.clientY-look.y,touch?.0052:.0035); look.x=e.clientX; look.y=e.clientY; } });
const up=e=>{ if(stick&&e.pointerId===stick.id){stick=null;mv.x=mv.y=0;$('stick').style.display='none';} if(look&&e.pointerId===look.id)look=null; };
canvas.addEventListener('pointerup',up); canvas.addEventListener('pointercancel',up); addEventListener('contextmenu',e=>e.preventDefault());
$('tun').onclick=()=>use(); $('licht').onclick=()=>light();
function light(){ const k=cur==='balkon'?'kueche':cur; R[k].an=R[k].an?0:1; reachT=.55; label(); }
function label(){ const k=cur==='balkon'?'kueche':cur; $('licht').textContent=R[k].an?'Licht aus':'Licht an'; }
const nearS=()=>pos.distanceTo(new T.Vector2(2.83,5.2))<.62;
function use(){ if(sit){sit=0;pos.set(2.75,5.18);} else if(nearS()){sit=1;} reachT=.55; }
let nameT=0;
function room(){ let k=cur; for(const q in R){const [a,b,c,d]=R[q].r; if(pos.x>a-.06&&pos.x<c+.06&&pos.y>b-.06&&pos.y<d+.06){k=q;break;}} if(k!==cur||!$('raum').textContent){cur=k;$('raum').textContent=R[k].n;nameT=2.6;label();} }
function collide(){ const r=.19; for(let n=0;n<3;n++) for(const [a,b,c,d] of cols){ const x=Math.max(a,Math.min(c,pos.x)),y=Math.max(b,Math.min(d,pos.y)); let dx=pos.x-x,dy=pos.y-y,l=dx*dx+dy*dy; if(l>=r*r)continue; if(l>1e-9){l=Math.sqrt(l);pos.x=x+dx/l*r;pos.y=y+dy/l*r;} else {const m=[pos.x-a,c-pos.x,pos.y-b,d-pos.y],i=m.indexOf(Math.min(...m)); if(i===0)pos.x=a-r;else if(i===1)pos.x=c+r;else if(i===2)pos.y=b-r;else pos.y=d+r;} } }
const v=new T.Vector2(), sway={x:0,y:0,py:0,pp:0}, tmp=new T.Vector3(), cf=new T.Frustum(), cm=new T.Matrix4();
function step(dt){
  t+=dt; let f=(keys.w||0)-(keys.s||0)+mv.y, s=(keys.d||0)-(keys.a||0)+mv.x; const l=Math.hypot(f,s); if(l>1){f/=l;s/=l;}
  if(!run||sit){f=s=0;} const sp=keys.shift?2.9:1.75, tx=(-Math.sin(yaw)*f+Math.cos(yaw)*s)*sp, ty=(Math.cos(yaw)*f+Math.sin(yaw)*s)*sp;
  v.x+=(tx-v.x)*Math.min(1,dt*9); v.y+=(ty-v.y)*Math.min(1,dt*9);
  if(!sit){ const n=Math.ceil(v.length()*dt/.08)||1; for(let i=0;i<n;i++){pos.x+=v.x*dt/n;pos.y+=v.y*dt/n;collide();} }
  const sv=v.length(); bob+=dt*sv*4.3; room();
  sitT+=((sit?1:0)-sitT)*Math.min(1,dt*3.2); if(sit) yaw+=(Math.atan2(Math.sin(Math.PI-yaw),Math.cos(Math.PI-yaw)))*Math.min(1,dt*2.5)*(look||document.pointerLockElement?0:1);
  const e=sitT*sitT*(3-2*sitT);
  cam.position.set(pos.x+(2.83-pos.x)*e, eye+(1.18-eye)*e+Math.sin(bob*2)*.014*Math.min(1,sv)*(1-e)+Math.sin(t*1.5)*.003, -(pos.y+(6.02-pos.y)*e));
  cam.rotation.set(pitch,yaw,Math.sin(bob)*.0035*Math.min(1,sv)); cam.updateMatrixWorld();
  // Tueren
  const o=sit||nearS()&&reach>.02?1:(sitT>.04&&sitT<.96?1:0); const sa=(sit&&sitT>.9)?0:o; saunaDoor.rotation.y+=((sa?1.75:0)-saunaDoor.rotation.y)*Math.min(1,dt*5);
  const nb=Math.hypot(pos.x-4.3,pos.y-2.83)<1.25; balkonDoor.rotation.y+=((nb?-.12:Math.PI/2)-balkonDoor.rotation.y)*Math.min(1,dt*3.6);
  // Licht je Raum
  for(const k in R){const q=R[k]; const z=k==='balkon'?R.kueche.an*.75+.25:q.an; if(Math.abs(q.ist-z)>.001){q.ist+=(z-q.ist)*Math.min(1,dt*14); q.u.value=.045+.955*q.ist; for(const m of q.mats) if(!/^(screen|uhr|pcfront|fensterlicht)/.test(m.name)) m.emissiveIntensity=m.userData.e*q.ist;}}
  for(const h of halos) h.material.opacity=R[h.userData.k].ist;
  const E=R[cur].e*(1+.9*(1-R[cur].ist))*3.7; expo+=(E-expo)*Math.min(1,dt*2.2); ren.toneMappingExposure=expo;
  const tun=sit?'Aufstehen':nearS()?'In die Sauna setzen':''; const b=$('tun'); if(b.dataset.t!==tun){b.dataset.t=tun;b.hidden=!tun;b.textContent=tun+(touch||!tun?'':' (E)');}
  nameT-=dt; $('raum').style.opacity=nameT>0?1:0;
  // Arme: Gehen, Atmen, Nachziehen beim Umsehen
  sway.x+=((yaw-sway.py)*-1.1-sway.x)*Math.min(1,dt*8); sway.y+=((pitch-sway.pp)*1.1-sway.y)*Math.min(1,dt*8); sway.py=yaw; sway.pp=pitch;
  reachT=Math.max(0,reachT-dt); reach+=((reachT>0?1:0)-reach)*Math.min(1,dt*9);
  const w=Math.min(1,sv/1.7), port=innerHeight>innerWidth;
  for(const a of arms){ const ph=bob+(a.s>0?0:Math.PI), rr=a.s>0?reach:0;
    a.h.position.set(a.s*(port?-.055:.015)+Math.sin(bob)*.006*w+sway.x*.35, -.01+Math.sin(ph)*.020*w+Math.sin(t*1.5+a.s)*.0035+sway.y*.3-sitT*.05+rr*.03, .03+Math.cos(ph)*.045*w-rr*.07);
    a.h.rotation.set(.55-pitch*.10+Math.sin(ph)*.05*w,sway.x*.5,a.s*.02+Math.sin(bob)*.012*w); for(const m of a.m) m.morphTargetInfluences[0]=rr; }
  const q=R[cur], en=probes[cur]; if(hands.environment!==en){hands.environment=en;} hands.environmentIntensity=.62*(.08+.92*q.ist); hands.environmentRotation.set(0,-yaw,0);
  tmp.copy(P(...(cur==='ankleide'&&sit?[2.8,5.9,1.8]:q.l))).sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()); key.position.copy(tmp.normalize()); key.intensity=.9*(.04+.96*q.ist); fill.intensity=.2*(.1+.9*q.ist);
}
function draw(){
  cm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse); cf.setFromProjectionMatrix(cm);
  for(const m of mirrors){ const d=m.position.distanceTo(cam.position), k=m.userData.k; m.visible=(cur===k&&d<4.2)||(cur==='flur'&&d<4.6); }
  ren.clear(); ren.render(scene,cam); ren.clearDepth(); ren.render(hands,hcam);
}
function size(){ const w=innerWidth,h=innerHeight,a=w/h; ren.setSize(w,h,false); cam.aspect=hcam.aspect=a; cam.fov=a<1?80:70; hcam.fov=a<1?84:58; cam.updateProjectionMatrix(); hcam.updateProjectionMatrix(); }
addEventListener('resize',size);
let last=0, slow=0, dpr=ren.getPixelRatio();
function frame(n){ const raw=(n-last)/1000, dt=Math.min(.05,raw||.016); last=n; step(dt); draw();
  if(run&&document.visibilityState==='visible'&&raw<.5){ slow=slow*.96+raw*.04; if(slow>.030&&dpr>.9){dpr=Math.max(.9,dpr*.85);ren.setPixelRatio(dpr);size();slow=.016;} } }
boot().then(()=>ren.setAnimationLoop(frame)).catch(e=>{console.error(e);$('los').textContent='Konnte nicht laden, bitte neu öffnen';});
self.__t={arms,hands,ren,hcam,pos,R,set:(x,y,a,p=0)=>{pos.set(x,y);yaw=a;pitch=p;v.set(0,0)},use,light};
