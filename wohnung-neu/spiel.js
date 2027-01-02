// Meine Wohnung: Ablauf aussen -> Haustuer -> Dunkel -> Lichtspalt -> Wohnung. Modell-Koordinaten: x Ost, y Nord, z hoch.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {alltag} from './alltag.js?v=8859820';
import {klang} from './klang.js?v=8859820';
import {einstieg,TUER} from './einstieg.js?v=8859820';
import {nachbild} from './nachbild.js?v=8859820';
// Farbabstimmung wie Handykamera: leichter Weissabgleich, dezente Saettigung, weiche Lichter
// AgX mit etwas mehr Kontrast und Farbe, damit Weiss nicht grau wird und Lampen weich auslaufen
T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`vec3 CustomToneMapping(vec3 c){
  c=AgXToneMapping(c*vec3(1.,1.,1.04)); c=pow(max(c,0.),vec3(1.0/2.2)); c=clamp(c*(1.+.32*(c-.5)*(1.-c)*2.)*1.045-.012,0.,1.); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,1.02),0.); return clamp(pow(c,vec3(2.2)),0.,1.); }`);
const $=i=>document.getElementById(i), touch=matchMedia('(pointer:coarse)').matches, frage=new URLSearchParams(location.search);
// Zwei Stufen: Handy (halbe Lichtkarten, kleinere Texturen) und PC
const handy=frage.get('q')?frage.get('q')==='handy':touch||Math.min(screen.width,screen.height)<700||(navigator.deviceMemory||8)<4;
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
const canvas=$('c'); let ren; const K=klang();
try{ ren=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'}); }
catch(e){ $('los').hidden=true; $('linie').hidden=true; $('info').textContent='Dieser Browser zeigt keine 3D-Grafik. Öffne den Link bitte in Safari oder Chrome.'; throw e; }
ren.setPixelRatio(Math.min(devicePixelRatio,handy?1.6:2)); ren.toneMapping=T.CustomToneMapping; ren.autoClear=false;
const scene=new T.Scene(), hands=new T.Scene();
const cam=new T.PerspectiveCamera(72,1,.03,120), hcam=new T.PerspectiveCamera(58,1,.01,5);
cam.rotation.order='YXZ';
{ // Nachthimmel
  const g=new T.SphereGeometry(100,24,16), m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;float h(vec2 a){return fract(sin(dot(a,vec2(12.9,78.2)))*43758.5);}void main(){float y=normalize(p).y;vec3 c=mix(vec3(.030,.034,.075),vec3(.004,.007,.026),clamp(y*2.2,0.,1.));vec3 d=normalize(p);vec2 g=vec2(atan(d.z,d.x)*160.,d.y*220.),q=floor(g),r=fract(g)-.5;c+=vec3(.9,.95,1.)*step(.9972,h(q))*smoothstep(.20,.04,length(r))*smoothstep(.12,.5,y)*(.12+.5*h(q+7.));c=c*.62+vec3(.040,.022,.013)*exp(-max(y,0.)*9.);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
  scene.add(new T.Mesh(g,m));
}
/* Eingebackenes Licht + Spiegelungen, die zum jeweiligen Raum passen */
function patch(m,k,eigen){
  const q=eigen||R[k]||R.balkon, a=q.r, h=k==='balkon'?6:2.5;
  const u=m.userData.u={bMin:{value:new T.Vector3(a[0],0,-a[3])},bMax:{value:new T.Vector3(a[2],h,-a[1])},bPos:{value:q.c},lampe:{value:P(...q.l)},licht:q.u}; const zw=m.userData.zwei; if(zw){ u.lm2=zw; u.lm2s=m.userData.zs; u.licht2=q.u2; }
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,u);
    s.vertexShader='varying vec3 vWP;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    let maps=T.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/,'');
    maps=maps.replace('irradiance += lightMapIrradiance;',`
      vec3 Lw=normalize(lampe-vWP), nW=inverseTransformDirection(normal,viewMatrix), gW=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
      float rel=(.62+.38*dot(nW,Lw))/max(.3,.62+.38*dot(gW,Lw));
      lightMapIrradiance*=clamp(rel,.35,1.7)*licht;${zw?' lightMapIrradiance+=texture2D(lm2,vLightMapUv).rgb*lm2s*licht2;':''} lmL=dot(lightMapIrradiance,vec3(.33)); irradiance+=lightMapIrradiance;`);
    const env=T.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',`reflectVec=inverseTransformDirection(reflectVec,viewMatrix);
      { vec3 aa=(bMax-vWP)/reflectVec, bb=(bMin-vWP)/reflectVec, mm=max(aa,bb); float t=min(min(mm.x,mm.y),mm.z); reflectVec=normalize(vWP+reflectVec*max(t,.01)-bPos); }`);
    if(tb){ s.vertexShader='varying vec3 vON;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvON=normal;'); maps='float aussenS=smoothstep(.3,.7,vON.z);\n'+maps.replace('vec3 Lw=','lightMapIrradiance=mix(lightMapIrradiance,vec3(1.,.90,.77)*.30*auf*auf,aussenS); vec3 Lw='); }
    s.fragmentShader=(tb?'varying vec3 vON;uniform float auf;\n':'')+'varying vec3 vWP;uniform vec3 bMin,bMax,bPos,lampe;uniform float licht;float lmL=1.;\n'+(zw?'uniform sampler2D lm2;uniform float lm2s,licht2;\n':'')+s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',env).replace('#include <lights_fragment_maps>',maps+'\n#if defined(USE_ENVMAP)\nradiance*=licht*mix(mix(.25,1.,clamp(lmL*1.4,0.,1.)),1.,metalnessFactor);\n#endif\n');
  };
  const tb=eigen&&eigen.tuer; if(tb){ u.auf=eigen.tuer; }
  m.customProgramCacheKey=()=>tb?'tuer':zw?'raum2':'raum';
}
// ---- Laden: erst nur, was man draussen sieht. Die Wohnung kommt ab der ersten Sekunde leise hinterher.
const V='8859820', EXPO=3.7, HEXPO=3, AUSSEN=handy?{x:2731096}:{x:3896756}, h_=handy?'h/':'';
const summe=Object.values(AUSSEN).reduce((a,b)=>a+b,0); let got=0;
async function hol(f,aussen){
  const r=await fetch(f+'?v='+V,aussen?{}:{priority:'low'}); if(!r.ok) throw Error(f); if(!aussen) return r.blob();
  const rd=r.body.getReader(), c=[]; for(;;){const {done,value}=await rd.read(); if(done)break; c.push(value); got+=value.length; balken(Math.min(.94,got/summe*.94));} return new Blob(c);
}
const balken=x=>{ $('linie').firstChild.style.transform=`scaleX(${x})`; $('linie').setAttribute('aria-valuenow',Math.round(x*100)); };
const nochmal=async(f,a)=>{ for(let i=0;;i++) try{ return await hol(f,a); }catch(e){ if(i>3) throw e; await new Promise(r=>setTimeout(r,700*(i+1))); } };
const bildpause=()=>new Promise(r=>requestAnimationFrame(r));
MeshoptDecoder.useWorkers?.(handy?1:3);
const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), glb=async(f,a)=>lader.parseAsync(await (await nochmal(f,a)).arrayBuffer(),'');
const bitmap=b=>createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
const aniso=Math.min(handy?4:8,ren.capabilities.getMaxAnisotropy());
async function lichtTex(f,a){ const x=new T.Texture(await bitmap(await nochmal('licht/'+h_+f+'.webp',a))); x.flipY=false; x.channel=1; x.colorSpace=T.SRGBColorSpace; x.generateMipmaps=false; x.minFilter=T.LinearFilter; x.needsUpdate=true; return x; }
const texe=new Map();
function tex(n,farbe,a){ const k=n+(farbe?'':'#'); if(!texe.has(k)) texe.set(k,(async()=>{ const x=new T.Texture(await bitmap(await nochmal('tex/'+h_+n+'.webp',a))); x.flipY=false; x.wrapS=x.wrapT=T.RepeatWrapping; x.anisotropy=aniso; if(farbe) x.colorSpace=T.SRGBColorSpace; x.needsUpdate=true; if(!a){ await bildpause(); ren.initTexture(x); } return x; })()); return texe.get(k); }
// Materialien eines Raums mit Texturen und Lichtkarte versehen
async function material(g,tab,lm,staerke,k,q,a,lb,stb){
  if(daten.neu?.includes(k)) tab=daten.matn;
  const cl=new Map(), auf=[]; g.traverse(o=>{ if(!o.isMesh)return; let m=cl.get(o.material); if(!m){ m=o.material.clone(); const r=tab[m.name]||{}; m.lightMap=lm; m.lightMapIntensity=Math.PI*staerke; m.side=T.DoubleSide; if(r.c){ m.color.setRGB(...r.c); m.roughness=r.r; m.metalness=r.m; if(r.e){ m.emissive.setRGB(...r.ec); m.emissiveIntensity=r.e; } else m.emissiveIntensity=0; if(r.cut){ m.alphaTest=.45; m.userData.cut=1; } } if(lb) m.userData.zwei={value:lb}, m.userData.zs={value:Math.PI*stb}; if(r.ns!=null) m.normalScale.set(r.ns,r.ns);
      auf.push((async()=>{ const [x,n,rm,e]=await Promise.all([r.map&&tex(r.map,1,a),r.normalMap&&tex(r.normalMap,0,a),r.rm&&tex(r.rm,0,a),r.emissiveMap&&tex(r.emissiveMap,1,a)]); if(x)m.map=x; if(n)m.normalMap=n; if(rm){m.roughnessMap=rm;m.metalnessMap=rm;} if(e)m.emissiveMap=e; })());
      patch(m,k,q); cl.set(o.material,m); } o.material=m; });
  await Promise.all(auf); return [...cl.values()];
}
let cols=[], mirrors=[], arms=[], halos=[], probes={}, saunaDoor, balkonDoor, ready=false, daten=null;
const pos=new T.Vector2(.62,.75); let yaw=0, pitch=-.06, eye=1.64, run=false, t=0, bob=0, reach=0, reachT=0, cur='flur', expo=1, leben=null;
const S={sitz:null,sitT:0,dreh:0,cur:'flur',musik:false}, sitzp=new T.Vector3();
// ---- Aussen: Haus bei Daemmerung
const ausS=new T.Scene(); let modus='aussen', ausT=0, zt=0, blatt, blattM=[]; const ruhig=matchMedia('(prefers-reduced-motion:reduce)').matches;
const START=()=>innerHeight>innerWidth?[[6.2,-17.6,4.6],[-.6,0,6.4]]:[[11,-17,5.2],[-1.5,0,5.0]];
const auge=new T.Vector3(), ziel=new T.Vector3(), weich=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);}, TX=-.26; // Mitte des Tuerfluegels
async function aussenBauen(){
  const d=daten=JSON.parse(await (await nochmal('daten.json',1)).text()); cols=d.cols;
  const [G,...LB]=await Promise.all([glb('haus.glb',1),...['haus','strasse','umfeld'].map(n=>lichtTex(n,1))]);
  const q={r:[-400,-400,400,400],l:[8,-60,70],c:new T.Vector3(0,3,10),u:{value:1}}, ms=[]; G.scene.updateMatrixWorld(true);
  await Promise.all(G.scene.children.slice().map(async n=>{ const i=['haus','strasse','umfeld'].indexOf(n.name); const l=await material(n,d.mh,LB[i],d.hmax[n.name],'x',q,1); for(const m of l){ if(/^(laterne|tuerlicht)/.test(m.name)) m.emissiveIntensity=9; ms.push(m); } ausS.add(n); }));
  const sky=new T.Mesh(new T.SphereGeometry(300,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 p; float h(vec2 a){return fract(sin(dot(a,vec2(12.9,78.2)))*43758.5);} float n(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
   void main(){ vec3 d=normalize(p); float y=max(d.y,0.); vec3 c=mix(vec3(.30,.20,.17),vec3(.12,.15,.25),smoothstep(0.,.16,y)); c=mix(c,vec3(.030,.050,.12),smoothstep(.10,.65,y)); vec2 q=d.xz/(y+.22)*1.6; float w=n(q)*.55+n(q*2.3)*.3+n(q*5.)*.15; c=mix(c,c*1.35+vec3(.05,.035,.035),smoothstep(.48,.78,w)*.75); vec2 g=vec2(atan(d.z,d.x)*170.,d.y*230.),s=floor(g); c+=step(.9980,h(s))*smoothstep(.20,.04,length(fract(g)-.5))*smoothstep(.3,.6,y)*.4; if(d.y<0.){vec3 f=mix(c,vec3(.061,.065,.107),smoothstep(0.,.03,-d.y)); c=mix(f,vec3(.0075,.011,.0095),smoothstep(.03,.45,-d.y));} gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`})); ausS.add(sky);
  ausS.fog=new T.Fog(0x46485c,70,260);
  haustuerBauen(ms); balken(.97);
  const pm=new T.PMREMGenerator(ren), rt=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType}), cc=new T.CubeCamera(.1,400,rt); cc.position.copy(q.c); ausS.add(cc); const tm=ren.toneMapping; ren.toneMapping=T.NoToneMapping; ren.autoClear=true; cc.update(ren,ausS); ren.autoClear=false; ren.toneMapping=tm; ausS.remove(cc); const en=pm.fromCubemap(rt.texture).texture; rt.dispose(); for(const m of ms){m.envMap=en;m.needsUpdate=true;}
  cam.near=.1; cam.far=600; size(); aussenSchritt(0); try{ await ren.compileAsync(ausS,cam); }catch{}
  ren.setAnimationLoop(frame); last=performance.now(); balken(1); $('linie').classList.add('voll'); $('los').disabled=false; requestAnimationFrame(()=>requestAnimationFrame(()=>canvas.classList.add('da')));
}
// Haustuer: blauer Aluminiumfluegel mit Glasfeldern, daneben festes Seitenteil, dahinter nur Dunkel
function haustuerBauen(ms){
  const g=new T.Group(), M=(c,r,m=0,o={})=>{const x=new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,...o});ms.push(x);blattM.push(x);return x;};
  const blau=M(0x16253f,.38,.25), nut=M(0x0a1220,.6), glas=M(0x0b0f17,.06,0,{}), dicht=M(0x08090a,.85), stahl=M(0xb9bcc0,.26,1), tritt=M(0x8e9196,.42,1), weiss=M(0xe9e7e0,.5);
  const rb=(par,w,h,d,x,y,z,m,r=.006)=>{const b=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2.1,h/2.1,d/2.1)),m);b.position.set(x,y,z);par.add(b);return b;};
  const cy=(par,r,l,x,y,z,m,ax='z')=>{const b=new T.Mesh(new T.CylinderGeometry(r,r,l,24),m);b.position.set(x,y,z);if(ax==='z')b.rotation.x=Math.PI/2;if(ax==='x')b.rotation.z=Math.PI/2;par.add(b);return b;};
  const feld=(par,x,y,w,h)=>{ rb(par,w+.05,h+.05,.062,x,y,0,nut,.012); rb(par,w+.016,h+.016,.066,x,y,0,dicht,.004); rb(par,w,h,.068,x,y,0,glas,.004); };
  // beweglicher Fluegel: 1,04 m breit, Scharnier links
  blatt=new T.Group(); blatt.position.copy(P(-.785,.14,0)); rb(blatt,1.035,2.10,.056,.5225,1.24,0,blau,.010); for(const y of[.72,1.24,1.76]) feld(blatt,.46,y,.40,.34);
  rb(blatt,.98,.17,.060,.5225,.30,.001,tritt,.004); cy(blatt,.016,1.25,.945,1.28,.085,stahl,'y'); for(const y of[.78,1.78]) cy(blatt,.010,.06,.945,y,.055,stahl); cy(blatt,.026,.012,.945,1.08-.52,.032,stahl); rb(blatt,.05,.20,.010,.988,1.06,.031,tritt,.004);
  for(const y of[.42,1.24,2.06]) cy(blatt,.011,.11,-.004,y,.035,stahl,'y'); g.add(blatt);
  // festes Seitenteil mit langem Glasfeld, Dichtung, Briefklappen ohne Namen
  const s=new T.Group(); s.position.copy(P(.255,.14,0)); rb(s,.022,2.12,.07,.012,1.24,0,dicht,.003); rb(s,.515,2.10,.056,.282,1.24,0,blau,.010); feld(s,.282,1.60,.33,.96); for(const y of[.50,.66,.82]){ rb(s,.35,.125,.062,.282,y,.002,tritt,.005); rb(s,.30,.030,.066,.282,y+.032,.003,nut,.003); } g.add(s);
  // Oberlicht dunkel, Klingelfeld, Hausnummer
  const ol=new T.Group(); ol.position.copy(P(0,.13,0)); rb(ol,1.56,.33,.02,0,2.54,0,glas,.004); for(const x of[-.26,.26]) rb(ol,.03,.34,.04,x,2.54,.004,blau,.004); g.add(ol);
  const kl=new T.Group(); kl.position.copy(P(.985,-.145,0)); rb(kl,.13,.30,.016,0,1.62,0,tritt,.005); for(let i=0;i<6;i++){ rb(kl,.062,.022,.010,-.018,1.725-i*.036,.007,weiss,.002); cy(kl,.007,.010,.042,1.725-i*.036,.009,stahl); } for(let i=0;i<4;i++) rb(kl,.07,.003,.004,0,1.505-i*.007,.008,nut,.001); g.add(kl);
  { const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d'); x.fillStyle='#1c3f8f';x.fillRect(0,0,128,128);x.strokeStyle='#f2f1ea';x.lineWidth=5;x.strokeRect(7,7,114,114);x.fillStyle='#f2f1ea';x.font='700 96px Figtree,Arial,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('7',64,70); const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace; const m=new T.MeshStandardMaterial({map:t,roughness:.25}); ms.push(m); const b=new T.Mesh(new T.PlaneGeometry(.19,.19),m); b.position.copy(P(-.99,-.152,2.05)); g.add(b); const r=rb(g,.20,.20,.012,-.99,2.05,.144,tritt,.004); }
  // Fussmatte und Schwelle
  rb(g,1.2,.016,.55,-.1,.188,.42,dicht,.006); rb(g,1.58,.025,.12,0,.19,-.12,stahl,.005);
  // tiefes Dunkel dahinter
  const dk=new T.Mesh(new T.BoxGeometry(2.3,2.75,7),new T.MeshBasicMaterial({color:0,side:T.BackSide,fog:false,toneMapped:false})); dk.position.copy(P(0,3.70,1.545)); g.add(dk);
  const hl=new T.HemisphereLight(0x9fb4e6,0x4a3a2a,.38), pl=new T.PointLight(0xffd29a,1.1,3.2,1.8); pl.position.copy(P(.9,-.42,2.05)); g.add(pl); ausS.add(hl,g);
  blattM.forEach(m=>m.userData.f=m.color.clone());
}
// ---- Ablauf. Zeiten in Sekunden
const Z={flug:4.5,tuer:1.0,dunkel:.85,spalt:1.2,auf:1.55,uebernahme:2.45}; let phase='ruhe', haelt=0, hebT=0, tuerZu=-1, von=new T.Vector3(), vonB=new T.Vector3(), yS=0, ein=null, hell=1, ausHell=1, raus_=0;
const YT=-2.15, V1=.95; // Abstand vor der Tuer am Ende des Flugs, Schritttempo
function los(){ if(phase!=='ruhe'||modus!=='aussen')return; $('start').classList.add('weg'); $('skip').hidden=false; lock(); K.wach(); K.strasse(); von.copy(auge); vonB.copy(ziel); zt=0; phase='flug'; if(ruhig){ phase='kurz'; } }
function aussenSchritt(dt){
  ausT+=dt; zt+=dt; const E=HEXPO; let k=1;
  if(phase==='ruhe'){ const z=Math.max(0,ausT-1.2), [s,b]=START(); auge.copy(P(...s)); ziel.copy(P(...b)); if(!ruhig){ auge.x+=Math.sin(z*.16)*.9; auge.y+=Math.sin(z*.11)*.25; } ausHell+=(1-ausHell)*Math.min(1,dt*2.2); k=ausHell; }
  else if(phase==='kurz'){ k=1-weich(zt/.45); if(zt>.5) return insDunkel(); }
  else if(phase==='sprung'){ k=hell*(1-weich(zt/.28)); if(zt>.3) return insDunkel(); }
  else {
    const T1=Z.flug, e=P(TX,YT,1.82), zB=P(TX,4,1.74);
    if(zt<T1){ // weich anfahren, am Ende Schritttempo: kubisch in der Zeit mit vorgegebener Endgeschwindigkeit
      const x=zt/T1, c1=P(5.2,-12.5,3.3), c2=e.clone().add(P(0,-3.4,.10)), L=3*c2.distanceTo(e), v=V1*T1/L, s=(3-v)*x*x+(v-2)*x*x*x, q=1-s;
      auge.set(0,0,0).addScaledVector(von,q*q*q).addScaledVector(c1,3*q*q*s).addScaledVector(c2,3*q*s*s).addScaledVector(e,s*s*s); const b=weich(x*1.12); ziel.copy(vonB).lerp(P(TX,.14,1.72),b); const w=weich((x-.55)/.45); ziel.lerp(zB,w); }
    else { const s=zt-T1, a=Math.max(0,s-.25); auge.copy(P(TX,YT+V1*s+.48*a*a,1.82)); ziel.copy(P(TX,auge.z*-1+6,1.76)); if(phase==='flug'){phase='tuer';K.haustuer();} }
    const o=weich((zt-T1+.05)/1.15); blatt.rotation.y=o*1.72; // nach innen
    const d=weich((zt-T1-.35)/1.0); blattM.forEach(m=>m.color.copy(m.userData.f).multiplyScalar(1-o*.96)); blattM.forEach(m=>m.envMapIntensity=1-o*.97);
    k=1-weich((zt-T1-.72)/.72); hell=k;
    if(zt>T1+.45&&phase==='tuer'){phase='dunkel';K.dumpf(.9);setTimeout(()=>K.dumpferSchritt(.34),380);setTimeout(()=>K.dumpferSchritt(.26),900);}
    if(zt>T1+Z.tuer+Z.dunkel) return insDunkel();
  }
  ren.toneMappingExposure=E*k; cam.position.copy(auge); cam.lookAt(ziel); cam.updateMatrixWorld();
}
// Unsichtbarer Wechsel: das Bild ist hier ganz schwarz
function insDunkel(){
  modus='innen'; phase='spalt'; zt=0; haelt=0; hebT=-9; tuerZu=-1; K.still(1.2); yaw=0; pitch=-.06; pos.set(.62,.75); v.set(0,0); cur='flur'; S.cur='flur'; ein.g.visible=true; ein.streif.visible=true; ein.lb.opacity=1; ein.sm.uniforms.k.value=1; ein.winkel(0); cam.near=.03; cam.far=120; size(); ren.toneMappingExposure=EXPO; expo=EXPO; ausHell=0; blatt.rotation.y=0; blattM.forEach(m=>{m.color.copy(m.userData.f);m.envMapIntensity=1;}); if(mirrors.length) mirrors.forEach(m=>m.visible=false); if(ruhig&&ready){ phase='blende'; ein.g.visible=false; ein.tuer.visible=true; } einSchritt(0);
}
const X_=.66;
function einSchritt(dt){
  zt+=dt; t+=dt; ein.u.zeit.value=t; ein.u.px.value=ren.getPixelRatio()*innerHeight/900; let y, x=X_;
  if(phase==='blende'){ expo=EXPO*weich(zt/1.1); y=.75; x=.62; hebT=zt; if(zt>.2) $('skip').hidden=true; if(zt>1.1) return uebernehmen(); }
  else if(phase==='spalt'){
    const a=weich(zt/1.1), w=Math.max(0,zt-Z.spalt); ein.winkel(.062*a+(w>0?.009*Math.sin(w*1.25)*weich(w/1.5):0)); ein.u.kraft.value=a*(1+.10*Math.sin(w*1.25)*weich(w/1.5)); ein.sm.uniforms.k.value=a; y=-1.86+.13*(1-Math.exp(-zt*.9)); expo=EXPO*1.15;
    $('gleich').classList.toggle('an',zt>12); if(zt>.35) $('skip').hidden=true;
    if(zt>=Z.spalt&&ready){ if(ruhig){ phase='blende'; zt=0; ein.g.visible=false; } else { phase='auf'; zt=0; yS=y; haelt=ein.u.th.value; K.wohnungstuer(); } $('gleich').classList.remove('an'); } }
  else if(phase==='auf'){
    const a=Math.min(1,zt/Z.auf), e=a*a*(3-2*a); ein.winkel(haelt+(1.70-haelt)*e); ein.sm.uniforms.k.value=Math.max(0,1-zt/.35); ein.streif.visible=zt<.35; ein.lb.opacity=1-weich(zt/.8); ein.u.kraft.value=1-.93*weich((zt-.05)/.85);
    const s=Math.min(1,zt/Z.uebernahme), v0=.04, D=.75-yS, h=s*s*(3-2*s), g=s*(1-s)*(1-s); y=yS+D*h+v0*Z.uebernahme*g; x=X_+(.62-X_)*weich(s); ein.g.visible=y<-.07;
    expo=EXPO*(1.15+.40*weich(zt/.8)*(1-weich((zt-.75)/1.6))-.15*weich(zt/2)); hebT=zt-1.25; if(zt>=Z.uebernahme) return uebernehmen(); }
  ren.toneMappingExposure=expo; cam.position.set(x,eye+Math.sin(t*1.5)*.003,-y); cam.rotation.set(-.06,0,0); cam.updateMatrixWorld(); if(ready) haende(dt,0,0);
}
function uebernehmen(){ phase='spiel'; run=true; ein.g.visible=false; tuerZu=0; $('skip').hidden=true; $('hud').classList.add('an'); last=performance.now(); nameT=2.6; if(!gezeigt){ gezeigt=true; hinweis(touch?'Links wischen zum Laufen, rechts zum Umsehen':'WASD laufen, Maus umsehen, E benutzen, F Licht',5.5); } step(1/120); }
let gezeigt=false; const hinweis=(x,s)=>leben?.sag(x,s);
// Wohnungstuer faellt hinter einem ins Schloss
function tuerSchritt(dt){ if(tuerZu<0)return; tuerZu+=dt; const a=Math.max(0,tuerZu-.25)/1.35, e=a>=1?1:a*a*(1.6-.6*a); ein.winkel(1.70*(1-e)); if(a>=1){ tuerZu=-1; K.insSchloss(); } }
function rausgehen(){ if(phase!=='spiel')return; phase='raus'; raus_=0; run=false; K.wohnungstuer(); $('hud').classList.remove('an'); for(const k in keys)keys[k]=0; v.set(0,0); if(document.pointerLockElement)document.exitPointerLock(); }
function rausSchritt(dt){ raus_+=dt; ren.toneMappingExposure=expo*(1-weich(raus_/.5)); if(raus_>.72){ modus='aussen'; phase='ruhe'; ausT=1.2; ausHell=0; K.insSchloss(); K.strasse(); cam.near=.1; cam.far=600; size(); S.musik=false; for(const k of Object.keys(K.laeuft)) K.stopp(k); $('start').classList.remove('weg'); aussenSchritt(0); } }
// ---- Wohnung im Hintergrund laden
const zeiten=[], stopp=n=>zeiten.push([n,Math.round(performance.now())]);
async function innenLaden(){ stopp('los');
  for(const k in R){const [a,b,c,d]=R[k].r; R[k].c=new T.Vector3((a+c)/2,1.35,-(b+d)/2); R[k].u={value:1}; R[k].u2={value:1};}
  R.wohn.c.set(-1.6,1.45,-.95); R.ankleide.c.set(1.7,1.4,-5.15); R.schlaf.c.set(-1.2,1.4,-3.6);
  const pm=new T.PMREMGenerator(ren), leer=(()=>{const s=new T.Scene(),rt=new T.WebGLCubeRenderTarget(KANTE,{type:T.HalfFloatType}); s.background=new T.Color(0); const c=new T.CubeCamera(.1,2,rt); c.update(ren,s); ren.setRenderTarget(null); return pm.fromCubemap(rt.texture).texture;})();
  const armP=glb('arm.glb'), raeume=['flur','ankleide','schlaf','wohn','bad','kueche','balkon','aussen'], meta=daten;
  for(const k of raeume){
    const [G,lm,tu,lb]=await Promise.all([glb('raum/'+(meta.neu?.includes(k)?h_:'')+k+'.glb'),lichtTex(k),k==='flur'?glb('raum/wtuer.glb'):null,meta.zwei?.includes(k)?lichtTex(k+'_b'):null]); await bildpause(); ren.initTexture(lm); if(lb){ await bildpause(); ren.initTexture(lb); }
    const g=G.scene.children[0]; G.scene.updateMatrixWorld(true); g.matrixWorld.decompose(g.position,g.quaternion,g.scale); const mats=await material(g,meta.mat,lm,meta.max[k],k,null,0,lb,meta.max[k+'_b']);
    if(tu){ const d=tu.scene.children[0], i=new T.Group(); tu.scene.updateMatrixWorld(true); mats.push(...await material(d,meta.mat,lm,meta.max[k],k,{...R.flur,tuer:ein.u.auf})); if(meta.tuerNeu) i.position.set(-TUER.x1,0,TUER.y); else { i.scale.x=-1; i.position.set(.2,0,TUER.y); } i.add(d); ein.tuer.remove(ein.ersatz); ein.tuer.add(i); scene.add(ein.tuer); }
    for(const m of mats){ if(/^(birne|lampe|spot|led|ir)/.test(m.name)) m.emissiveIntensity=Math.min(m.emissiveIntensity,7); m.userData.e=m.emissiveIntensity; m.userData.raum=k; m.envMap=leer; m.envMapIntensity=1; }
    (R[k]||{}).mats=mats; scene.add(g); stopp(k); await bildpause(); try{ await ren.compileAsync(g,cam,scene); }catch{}
  }
  // Lichtschein um Lampen
  const cv=document.createElement('canvas'); cv.width=cv.height=128; const cx=cv.getContext('2d'), gr=cx.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba(255,236,205,.5)'); gr.addColorStop(.25,'rgba(255,226,185,.16)'); gr.addColorStop(1,'rgba(255,220,170,0)'); cx.fillStyle=gr; cx.fillRect(0,0,128,128); const gt=new T.CanvasTexture(cv);
  for(const [k,x,y,z,s] of [['ankleide',1.65,5.2,2.1,.6],['ankleide',1.3,4.72,.85,.6]]){const p=new T.Sprite(new T.SpriteMaterial({map:gt,blending:T.AdditiveBlending,depthWrite:false,transparent:true})); p.position.copy(P(x,y,z)); p.scale.setScalar(s); p.userData.k=k; scene.add(p); halos.push(p);}
  // Glas
  const glas=(w,h,o=.10)=>new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({color:0xbfd0cc,roughness:.03,metalness:.0,transparent:true,opacity:o,side:T.DoubleSide,depthWrite:false}));
  saunaDoor=new T.Group(); { const g=glas(.695,1.92); g.position.set(-.3475,1.06,0); saunaDoor.add(g); const st=new T.MeshStandardMaterial({color:0xb9b9bb,roughness:.28,metalness:1}); for(const s of[-1,1]){const b=new T.Mesh(new T.CylinderGeometry(.009,.009,.62,14),st); b.position.set(-.60,1.05,s*.035); saunaDoor.add(b);} for(const y of[.32,1.80]){const b=new T.Mesh(new T.BoxGeometry(.06,.05,.024),st); b.position.set(-.02,y,0); saunaDoor.add(b);} saunaDoor.position.copy(P(3.243,5.812,0)); scene.add(saunaDoor); const f=glas(.155,1.92); f.position.copy(P(2.452,5.82,1.06)); scene.add(f); }
  balkonDoor=new T.Group(); { const fr=new T.MeshStandardMaterial({color:0xd9d9d4,roughness:.35}); const bx=(w,h,x,y)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,.06),fr); b.position.set(x,y,0); balkonDoor.add(b);}; bx(.08,2.06,.04,1.05); bx(.08,2.06,.77,1.05); for(const y of[.10,1.0,2.03]) bx(.66,.09,.405,y); for(const [h,y] of[[.82,.55],[.95,1.52]]){const g=glas(.66,h,.06); g.position.set(.405,y,0); balkonDoor.add(g);} balkonDoor.position.copy(P(4.30,2.425,0)); balkonDoor.userData.a=Math.PI/2; scene.add(balkonDoor); fr.userData.fr=1; }
  for(const k in R) for(const m of R[k].mats) if(m.name==='glasplatte'){m.transparent=true;m.opacity=.34;m.depthWrite=false;}
  scene.traverse(o=>{ if(o.isMesh&&o.material.isMeshStandardMaterial&&!o.material.envMap) o.material.envMap=leer; });
  // Spiegelungen je Raum aufnehmen, eine Wuerfelseite je Bild, damit draussen nichts ruckelt
  const tuerZu_=ein.u.th.value, sicht=ein.g.visible;
  for(const k in R){ const rt=new T.WebGLCubeRenderTarget(KANTE,{type:T.HalfFloatType,generateMipmaps:false}), cc=new T.CubeCamera(.05,80,rt); cc.position.copy(R[k].c); cc.coordinateSystem=ren.coordinateSystem; cc.updateCoordinateSystem(); cc.updateMatrixWorld(true);
    for(let i=0;i<6;i++){ await bildpause(); const tm=ren.toneMapping, a=ein.u.th.value, s=ein.g.visible, e=ren.toneMappingExposure; ein.tuer.rotation.y=0; ein.g.visible=false; ren.toneMapping=T.NoToneMapping; ren.autoClear=true; ren.setRenderTarget(rt,i); ren.render(scene,cc.children[i]); ren.setRenderTarget(null); ren.autoClear=false; ren.toneMapping=tm; ein.winkel(a); ein.g.visible=s; }
    await bildpause(); probes[k]=pm.fromCubemap(rt.texture).texture; rt.dispose(); }
  for(const k in R) for(const m of R[k].mats) m.envMap=probes[k];
  scene.traverse(o=>{ if(o.isMesh&&o.material.isMeshStandardMaterial&&o.material.envMap===leer){ let p=o; while(p&&p!==saunaDoor&&p!==balkonDoor) p=p.parent; o.material.envMap=probes[p===balkonDoor?'kueche':'ankleide']; } });
  // Spiegel
  for(const m of meta.mir){ const g=m.r?new T.CircleGeometry(m.r,48):new T.PlaneGeometry(m.w,m.h), s=touch?512:1024, r=new Reflector(g,{textureWidth:s,textureHeight:m.h&&m.h>1?s*1.5:s,color:0xc6cac8,clipBias:.002}); r.position.copy(P(...m.c)).addScaledVector(P(...m.n),.004); r.lookAt(r.position.clone().add(P(...m.n))); r.userData.k=m.room; scene.add(r); mirrors.push(r); }
  leben=alltag({T,P,R,scene,pos,cam,S,probes,touch,$,label,klang:K,greif:()=>{reachT=.55;},raus:rausgehen});
  const A=await armP;
  // Arme
  const skinN=poren();
  for(const s of[1,-1]){ const g=A.scene.clone(true), h=new T.Group(); g.traverse(o=>{ if(!o.isMesh)return; const n=o.material.name; o.frustumCulled=false; if(n==='haut'){ o.material=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.52,normalMap:skinN,normalScale:new T.Vector2(.35,.35),sheen:.35,sheenColor:new T.Color(.9,.35,.22),sheenRoughness:.55,specularIntensity:.55}); haut(o.material); } else { o.material=o.material.clone(); if(n==='hair'){ o.material.side=T.DoubleSide; o.material.color.set(0x5a3d2b); o.material.transparent=true; o.material.opacity=.42; o.material.depthWrite=false; } } o.material.side=s<0||n!=='haut'?T.DoubleSide:T.FrontSide; });
    h.add(g); h.scale.x=-s; g.position.set(0,-.8216,.1304); g.rotation.y=Math.PI; hands.add(h); arms.push({h,s,m:[]}); g.traverse(o=>{if(o.morphTargetInfluences) arms.at(-1).m.push(o)}); }
  key=new T.DirectionalLight(0xffeedd,1.2); hands.add(key,key.target); fill=new T.HemisphereLight(0xfff2e2,0x9a7348,.35); hands.add(fill);
  stopp('spiegel');
  // Aufwaermen: einmal alles in klein zeichnen, dann ruckelt beim Hereinkommen nichts
  try{ await ren.compileAsync(scene,cam); await ren.compileAsync(hands,hcam); }catch{}
  stopp('compile'); const klein=new T.WebGLRenderTarget(64,64), wc=new T.PerspectiveCamera(100,1,.03,120);
  for(const k of ['flur','flur','ankleide','schlaf','wohn','kueche','bad','balkon']) for(const a of[0,Math.PI/2,Math.PI,-Math.PI/2]){ await bildpause(); wc.position.copy(R[k].c); wc.rotation.set(0,a,0); mirrors.forEach(m=>m.visible=false); wc.updateMatrixWorld(); const s=ein.g.visible; ein.g.visible=false; ren.setRenderTarget(klein); ren.render(scene,wc); ren.setRenderTarget(null); ein.g.visible=s; }
  for(const m of mirrors){ await bildpause(); m.visible=true; wc.position.copy(m.position).add(new T.Vector3(0,0,1).applyQuaternion(m.quaternion)); wc.lookAt(m.position); wc.updateMatrixWorld(); ren.setRenderTarget(klein); ren.render(scene,wc); ren.setRenderTarget(null); m.visible=false; }
  await bildpause(); ren.setRenderTarget(klein); ren.render(hands,hcam); ren.setRenderTarget(null); klein.dispose(); stopp('warm');
  ready=true;
}
const KANTE=+(frage.get('k')||(handy?256:512));
async function boot(){ ein=einstieg({handy}); ein.g.visible=false; scene.add(ein.g,ein.tuer); const a=aussenBauen(); await a; await innenLaden(); }
let key, fill;
// Haut: fleckige Roetung, Adern am Handruecken, Licht scheint an duennen Stellen rot durch
const hautLicht={value:new T.Vector3(0,1,0)}, hautKraft={value:1};
function haut(m){ m.onBeforeCompile=s=>{ s.uniforms.hl=hautLicht; s.uniforms.hk=hautKraft;
  s.vertexShader='varying vec3 vO;varying vec3 vOn;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvO=position*length(modelMatrix[0].xyz);vOn=normal;');
  s.fragmentShader=`varying vec3 vO;varying vec3 vOn;uniform vec3 hl;uniform float hk;
    float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float hn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float ader(vec3 p){vec3 q=vec3(p.x*38.,p.y*20.,p.z*13.)+(hn(p*26.)-.5)*1.7;float a=abs(hn(q)-.5)*2.;return smoothstep(.10,.0,a)*smoothstep(.42,.62,hn(p*17.+4.));}
    `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    { float fl=hn(vO*70.)*.6+hn(vO*190.)*.4, ob=smoothstep(.15,.75,normalize(vOn).y), ad=ader(vO)*ob; diffuseColor.rgb*=mix(vec3(1.05,1.02,1.01),vec3(1.0,.92,.89),smoothstep(.35,.72,fl)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.80,.90,.98),ad*.55); }`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(hn(vO*240.)-.5)*.20,.3,.8);')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{ float e=.0011,a0=ader(vO); vec3 g=vec3(ader(vO+vec3(e,0,0))-a0,ader(vO+vec3(0,e,0))-a0,ader(vO+vec3(0,0,e))-a0); vec3 gn=normalMatrix_*g; float gl=length(gn); normal=normalize(normal-(gl>1e-5?gn/gl:vec3(0.))*min(length(g),1.)*.22*smoothstep(.15,.75,normalize(vOn).y)); }')
    .replace('#include <opaque_fragment>','{ vec3 V=normalize(vViewPosition); float ri=pow(1.-clamp(dot(normal,V),0.,1.),2.6), du=pow(clamp(dot(-normal,hl)*.5+.5,0.,1.),2.)*.35, wr=clamp((dot(normal,hl)+.45)/1.45,0.,1.)-clamp(dot(normal,hl),0.,1.); outgoingLight+=diffuseColor.rgb*vec3(.80,.30,.17)*(ri*.10+du*.07+wr*.10)*hk; }\n#include <opaque_fragment>').replace('void main() {','uniform mat3 normalMatrix_;\nvoid main() {'); s.uniforms.normalMatrix_={value:m.userData.nm=new T.Matrix3()}; }; m.customProgramCacheKey=()=>'haut'; }
function poren(){ const n=256, c=document.createElement('canvas'); c.width=c.height=n; const x=c.getContext('2d'), im=x.createImageData(n,n), h=new Float32Array(n*n);
  const pts=[...Array(420)].map(()=>[Math.random()*n,Math.random()*n]);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){let a=99,b=99;for(const p of pts){let dx=Math.abs(p[0]-i),dy=Math.abs(p[1]-j);dx=Math.min(dx,n-dx);dy=Math.min(dy,n-dy);const d=Math.hypot(dx,dy);if(d<a){b=a;a=d}else if(d<b)b=d;}h[j*n+i]=Math.min(1,(b-a)/3);}
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const g=(a,b)=>h[((b+n)%n)*n+(a+n)%n],k=(j*n+i)*4;im.data[k]=128+(g(i-1,j)-g(i+1,j))*70;im.data[k+1]=128+(g(i,j-1)-g(i,j+1))*70;im.data[k+2]=235;im.data[k+3]=255;}
  x.putImageData(im,0,0); const t=new T.CanvasTexture(c); t.wrapS=t.wrapT=T.RepeatWrapping; t.repeat.set(34,34); return t; }
// ---- Steuerung
const keys={}, mv={x:0,y:0}; let look=null, stick=null;
const TK={KeyW:'w',ArrowUp:'w',KeyS:'s',ArrowDown:'s',KeyA:'a',ArrowLeft:'a',KeyD:'d',ArrowRight:'d'};
addEventListener('keydown',e=>{ if(leben?.offen)return; if(TK[e.code]&&run){keys[TK[e.code]]=1;e.preventDefault();} keys.shift=e.shiftKey; if(!run||e.repeat)return; if(e.code==='KeyE')leben.use(); if(e.code==='KeyQ')leben.use(2); if(e.code==='KeyF')light(); });
addEventListener('keyup',e=>{ if(TK[e.code])keys[TK[e.code]]=0; keys.shift=e.shiftKey; }); addEventListener('blur',()=>{for(const k in keys)keys[k]=0});
const lock=()=>{ if(!touch&&canvas.requestPointerLock) try{const p=canvas.requestPointerLock(); p&&p.catch&&p.catch(()=>{});}catch{} };
const turn=(dx,dy,s)=>{ yaw-=dx*s; pitch=Math.max(-1.35,Math.min(1.35,pitch-dy*s)); };
$('los').onclick=los; $('skip').onclick=()=>{ if(modus==='aussen'&&phase!=='ruhe'&&phase!=='sprung'){ zt=0; phase='sprung'; } };
canvas.addEventListener('pointerdown',e=>{ if(!run)return; try{canvas.setPointerCapture(e.pointerId)}catch{}
  if(e.pointerType!=='mouse'&&e.clientX<innerWidth*.45&&!stick){ stick={id:e.pointerId,x:e.clientX,y:e.clientY}; const s=$('stick'); s.style.display='block'; s.style.left=e.clientX+'px'; s.style.top=e.clientY+'px'; s.firstChild.style.transform=''; }
  else { look={id:e.pointerId,x:e.clientX,y:e.clientY}; if(e.pointerType==='mouse') lock(); } });
canvas.addEventListener('pointermove',e=>{ if(document.pointerLockElement===canvas){ turn(e.movementX,e.movementY,.0021); return; }
  if(stick&&e.pointerId===stick.id){ let x=e.clientX-stick.x,y=e.clientY-stick.y,l=Math.hypot(x,y); if(l>50){x*=50/l;y*=50/l;} mv.x=x/50; mv.y=-y/50; $('stick').firstChild.style.transform=`translate(${x}px,${y}px)`; }
  else if(look&&e.pointerId===look.id){ turn(e.clientX-look.x,e.clientY-look.y,touch?.0052:.0035); look.x=e.clientX; look.y=e.clientY; } });
const up=e=>{ if(stick&&e.pointerId===stick.id){stick=null;mv.x=mv.y=0;$('stick').style.display='none';} if(look&&e.pointerId===look.id)look=null; };
canvas.addEventListener('pointerup',up); canvas.addEventListener('pointercancel',up); addEventListener('contextmenu',e=>e.preventDefault());
$('tun').onclick=()=>leben.use(); $('tun2').onclick=()=>leben.use(2); $('tun3').onclick=()=>leben.use(3); $('licht').onclick=()=>light();
function light(){ const k=cur==='balkon'?'kueche':cur; R[k].an=R[k].an?0:1; reachT=.55; leben.wach(); leben.klick(); label(); }
function label(){ const k=cur==='balkon'?'kueche':cur; $('licht').textContent=R[k].an?'Licht aus':'Licht an'; }
const nearS=()=>pos.distanceTo(new T.Vector2(2.83,5.5))<.5;
let nameT=0;
function room(){ let k=cur; for(const q in R){const [a,b,c,d]=R[q].r; if(pos.x>a-.06&&pos.x<c+.06&&pos.y>b-.06&&pos.y<d+.06){k=q;break;}} if(k!==cur||!$('raum').textContent){cur=k;S.cur=k;$('raum').textContent=R[k].n;nameT=2.6;label();} }
function collide(){ const r=.19; for(let n=0;n<3;n++) for(const [a,b,c,d] of cols){ const x=Math.max(a,Math.min(c,pos.x)),y=Math.max(b,Math.min(d,pos.y)); let dx=pos.x-x,dy=pos.y-y,l=dx*dx+dy*dy; if(l>=r*r)continue; if(l>1e-9){l=Math.sqrt(l);pos.x=x+dx/l*r;pos.y=y+dy/l*r;} else {const m=[pos.x-a,c-pos.x,pos.y-b,d-pos.y],i=m.indexOf(Math.min(...m)); if(i===0)pos.x=a-r;else if(i===1)pos.x=c+r;else if(i===2)pos.y=b-r;else pos.y=d+r;} } }
const v=new T.Vector2(), sway={x:0,y:0,py:0,pp:0}, tmp=new T.Vector3(), cf=new T.Frustum(), cm=new T.Matrix4();
function step(dt){
  t+=dt; let f=(keys.w||0)-(keys.s||0)+mv.y, s=(keys.d||0)-(keys.a||0)+mv.x; const l=Math.hypot(f,s); if(l>1){f/=l;s/=l;}
  const sitz=S.sitz; if(!run||sitz){f=s=0;} const sp=keys.shift?2.9:1.75, tx=(-Math.sin(yaw)*f+Math.cos(yaw)*s)*sp, ty=(Math.cos(yaw)*f+Math.sin(yaw)*s)*sp;
  v.x+=(tx-v.x)*Math.min(1,dt*9); v.y+=(ty-v.y)*Math.min(1,dt*9);
  if(!sitz){ const n=Math.ceil(v.length()*dt/.08)||1; for(let i=0;i<n;i++){pos.x+=v.x*dt/n;pos.y+=v.y*dt/n;collide();} }
  const sv=v.length(); bob+=dt*sv*4.3; room();
  if(!sitz) leben.schritt(bob);
  S.sitT+=((sitz?1:0)-S.sitT)*Math.min(1,dt*3.4); const sitT=S.sitT; if(sitz){ sitzp.set(...sitz.p); if((S.dreh-=dt)>0){ const q=Math.min(1,dt*4.2); yaw+=Math.atan2(Math.sin(sitz.yaw-yaw),Math.cos(sitz.yaw-yaw))*q; pitch+=(sitz.pitch-pitch)*q; } }
  const e=sitT*sitT*(3-2*sitT), hz=eye+Math.sin(bob*2)*.014*Math.min(1,sv);
  cam.position.set(pos.x+(sitzp.x-pos.x)*e, hz+(sitzp.z-hz)*e+Math.sin(t*1.5)*.003, -(pos.y+(sitzp.y-pos.y)*e));
  cam.rotation.set(pitch,yaw,Math.sin(bob)*.0035*Math.min(1,sv)); cam.updateMatrixWorld();
  // Tueren
  const sa=sitz?.id==='sauna'?sitT<.9:nearS()&&!sitz; saunaDoor.rotation.y+=((sa?1.75:0)-saunaDoor.rotation.y)*Math.min(1,dt*5);
  const nb=Math.hypot(pos.x-4.3,pos.y-2.83)<1.25; balkonDoor.rotation.y+=((nb?-.12:Math.PI/2)-balkonDoor.rotation.y)*Math.min(1,dt*3.6);
  // Licht je Raum
  for(const k in R){const q=R[k]; const z=k==='balkon'?R.kueche.an*.75+.25:q.an; if(Math.abs(q.ist-z)>.001){q.ist+=(z-q.ist)*Math.min(1,dt*14); q.u.value=.045+.955*q.ist; for(const m of q.mats) if(!/^(screen|uhr|pcfront|fensterlicht|bild|led2|kinnen|kglas|kfach|kerze)/.test(m.name)) m.emissiveIntensity=m.userData.e*q.ist;}}
  for(const h of halos) h.material.opacity=R[h.userData.k].ist;
  const E=R[cur].e*(1+.9*(1-R[cur].ist))*3.7; expo+=(E-expo)*Math.min(1,dt*2.2); ren.toneMappingExposure=expo;
  leben.tick(dt,t);
  nameT-=dt; $('raum').style.opacity=nameT>0?1:0;
  haende(dt,sv,e);
}
function haende(dt,sv,e){ const sitz=S.sitz;
  // Arme: Gehen, Atmen, Nachziehen beim Umsehen
  sway.x+=((yaw-sway.py)*-1.1-sway.x)*Math.min(1,dt*8); sway.y+=((pitch-sway.pp)*1.1-sway.y)*Math.min(1,dt*8); sway.py=yaw; sway.pp=pitch;
  reachT=Math.max(0,reachT-dt); reach+=((reachT>0?1:0)-reach)*Math.min(1,dt*9);
  hebT+=dt; const heb=(1-weich(hebT/1.25))*.42; const w=Math.min(1,sv/1.7), port=innerHeight>innerWidth;
  for(const a of arms){ const ph=bob+(a.s>0?0:Math.PI), rr=a.s>0?reach:0;
    a.h.position.set(a.s*(port?-.055:.015)+Math.sin(bob)*.006*w+sway.x*.35, -.01+Math.sin(ph)*.020*w+Math.sin(t*1.5)*.0042+Math.sin(t*.71+a.s)*.0016+sway.y*.3-e*(sitz?.arm??.03)+rr*.03-heb, .03+Math.cos(ph)*.045*w-rr*.07);
    a.h.rotation.set(.55-pitch*.10+Math.sin(ph)*.05*w+Math.sin(t*1.5-.5)*.009,sway.x*.5,a.s*.02+Math.sin(bob)*.012*w); for(const m of a.m){ m.morphTargetInfluences[0]=rr+(1-rr)*(.035+.035*Math.sin(t*.9+a.s*1.3)); m.material.userData.nm?.copy(m.normalMatrix); } }
  const q=R[cur], en=probes[cur]; if(hands.environment!==en){hands.environment=en;} hands.environmentIntensity=.62*(.08+.92*q.ist); hands.environmentRotation.set(0,-yaw,0);
  tmp.copy(P(...(sitz?.id==='sauna'?[2.8,5.9,1.8]:q.l))).sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()); key.position.copy(tmp.normalize()); key.intensity=.9*(.04+.96*q.ist); hautLicht.value.copy(key.position); hautKraft.value=.05+.95*q.ist; fill.intensity=.2*(.1+.9*q.ist);
}
function draw(){
  cm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse); cf.setFromProjectionMatrix(cm);
  for(const m of mirrors){ const d=m.position.distanceTo(cam.position), k=m.userData.k; m.visible=(cur===k&&d<4.2)||(cur==='flur'&&d<4.6); }
  if(nach&&stufe>0){ nach.ao=stufe>1; nach.bild(scene,cam,hands,hcam); } else { ren.clear(); ren.render(scene,cam); ren.clearDepth(); ren.render(hands,hcam); }
}
// Stufe 2: alles, 1: ohne Kontaktschatten, 0: direkt. Handy immer direkt.
const nach=handy||frage.get('q')==='einfach'||!ren.extensions.has('EXT_color_buffer_float')?null:nachbild(ren); let stufe=2;
function size(){ const w=innerWidth,h=innerHeight,a=w/h; ren.setSize(w,h,false); cam.aspect=hcam.aspect=a; cam.fov=a<1?80:70; hcam.fov=a<1?84:58; cam.updateProjectionMatrix(); hcam.updateProjectionMatrix(); }
addEventListener('resize',()=>{size();});
let last=0, slow=0, dpr=ren.getPixelRatio();
function frame(n){ const raw=(n-last)/1000, dt=Math.max(0,Math.min(.05,raw||.016)); last=n;
  if(modus==='aussen'){ aussenSchritt(dt); } else if(phase==='spiel'){ step(dt); tuerSchritt(dt); } else if(phase==='raus'){ step(dt); rausSchritt(dt); } else einSchritt(dt);
  if(modus==='aussen'){ ren.clear(); ren.render(ausS,cam); } else draw();
  if(document.visibilityState==='visible'&&raw<.5&&phase==='spiel'){ slow=slow*.96+raw*.04; if(slow>.0205){ if(dpr>(handy?1:.95)){dpr=Math.max(handy?1:.95,dpr*.87);ren.setPixelRatio(dpr);size();} else if(nach&&stufe>0) stufe--; slow=.013; } } }
boot().catch(e=>{ console.error(e); if($('los').disabled){ $('info').textContent='Das Haus konnte nicht laden. Öffne den Link bitte noch einmal.'; } else $('gleich').textContent='Die Wohnung lädt nicht. Öffne den Link bitte noch einmal.'; });
self.__t={zeiten,ein_:()=>hebT,S,ren,cam,scene,ausS,hands,arms,hcam,pos,R,los,leben:()=>leben,get phase(){return phase},get modus(){return modus},get ready(){return ready},get zt(){return zt},ein:()=>ein,schritt(n,dt=1/30){ren.setAnimationLoop(null);for(let i=0;i<n;i++){if(modus==='aussen')aussenSchritt(dt);else if(phase==='spiel'){step(dt);tuerSchritt(dt);}else if(phase==='raus'){step(dt);rausSchritt(dt);}else einSchritt(dt);}},bild(){ren.clear();modus==='aussen'?ren.render(ausS,cam):draw();},drin(){if(modus==='aussen'){ $('start').classList.add('weg'); insDunkel(); } ein.g.visible=false;uebernehmen();tuerZu=-1;hebT=9;ein.winkel(0);expo=EXPO;},set:(x,y,a,p=0)=>{pos.set(x,y);yaw=a;pitch=p;v.set(0,0)},light};
