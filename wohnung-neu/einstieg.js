// Der Weg vom Dunkel in die Wohnung: schwarzer Kasten vor der Wohnungstuer, echter Lichtspalt, Staub.
// Alles in Modell-Koordinaten (x Ost, y Nord, z hoch). Wohnungstuer: Scharnier rechts (Ost), geht nach innen auf.
import * as T from 'three';
export const TUER={x0:.2,x1:1.1,y:-.04,h:2.02,w:.895};
const P=(x,y,z)=>new T.Vector3(x,z,-y);

// Sichtbarkeit eines Lichtpunkts S vom Punkt p aus, begrenzt durch Zarge und Tuerblatt im Winkel th.
// Wird fuer Strahl, Boden und Staub benutzt, deshalb passt das Licht immer genau zur Tuerkante.
const GLSL=`
uniform float th, kraft, zeit;
float frei(vec3 p, vec3 S, float w){
  vec3 d=S-p; float k=(${TUER.y.toFixed(3)}-p.y)/d.y; vec3 c=p+d*k;
  float v=smoothstep(${TUER.x0.toFixed(3)}-w,${TUER.x0.toFixed(3)}+w,c.x)*(1.-smoothstep(${TUER.x1.toFixed(3)}-w,${TUER.x1.toFixed(3)}+w,c.x))*(1.-smoothstep(${TUER.h.toFixed(3)}-w*1.5,${TUER.h.toFixed(3)}+w*1.5,c.z))*step(0.,c.z);
  vec2 H=vec2(${TUER.x1.toFixed(3)},${TUER.y.toFixed(3)}), u=vec2(-cos(th),sin(th)), n=vec2(sin(th),cos(th));
  float t=dot(n,H-p.xy)/dot(n,d.xy); if(t>0.&&t<1.){ vec2 q=p.xy+d.xy*t; float r=dot(q-H,u); if(r>0.) v*=smoothstep(${TUER.w.toFixed(3)}-w*.2,${TUER.w.toFixed(3)}+w,r); }
  return v;
}
vec3 licht(vec3 p){ if(p.y>-.05) return vec3(0.); float w=.006+.05*clamp(th,0.,1.);
  vec3 c=frei(p,vec3(.06,.60,1.45),w)*vec3(1.,.66,.34)*1.15;
  c+=frei(p,vec3(-.10,.95,1.95),w)*vec3(1.,.68,.37)*.9;
  c+=frei(p,vec3(-.62,.85,1.15),w*1.6)*vec3(1.,.62,.30)*.8;
  c+=frei(p,vec3(.05,1.6,.55),w*1.6)*vec3(1.,.68,.38)*.45;
  c+=frei(p,vec3(.62,2.0,2.38),w*1.3)*vec3(1.,.74,.46)*.8*clamp(th*2.,0.,1.);
  return c*kraft; }
`;
export function einstieg({handy}){
  const g=new T.Group(), u={th:{value:0},kraft:{value:0},zeit:{value:0},auf:{value:0}}, sw=new T.MeshBasicMaterial({color:0,side:T.DoubleSide,toneMapped:false});
  const X0=-.085,X1=2.1,Y0=-3.4,Y1=-.1,H=2.75, fl=(w,h,x,y,z,rx,ry)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),sw);m.position.copy(P(x,y,z));m.rotation.set(rx,ry,0);g.add(m);};
  // schwarzer Kasten, schluckt alles Licht
  fl(X1-X0,H,(X0+X1)/2,Y0,H/2,0,0); fl(Y1-Y0,H,X0,(Y0+Y1)/2,H/2,0,Math.PI/2); fl(Y1-Y0,H,X1,(Y0+Y1)/2,H/2,0,Math.PI/2); fl(X1-X0,Y1-Y0,(X0+X1)/2,(Y0+Y1)/2,H,Math.PI/2,0);
  // Wand mit Tueroeffnung
  const q=(a,b,c,d)=>{const m=new T.Mesh(new T.PlaneGeometry(b-a,d-c),sw);m.position.copy(P((a+b)/2,Y1-.001,(c+d)/2));g.add(m);}; q(X0,TUER.x0,0,H); q(TUER.x1,X1,0,H); q(TUER.x0,TUER.x1,TUER.h,H);
  // Laibung vor der Tuer bleibt schwarz, bis die Tuer aufgeht
  const lb=new T.MeshBasicMaterial({color:0,side:T.DoubleSide,toneMapped:false,transparent:true}); for(const [w,h,x,z,rx,ry] of [[.041,TUER.h,TUER.x0+.002,TUER.h/2,0,Math.PI/2],[.041,TUER.h,TUER.x1-.002,TUER.h/2,0,Math.PI/2],[.9,.041,.65,TUER.h-.002,Math.PI/2,0]]){ const m=new T.Mesh(new T.PlaneGeometry(w,h),lb); m.position.copy(P(x,-.0815,z)); m.rotation.set(rx,ry,0); m.renderOrder=5; g.add(m); }
  const vs='varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=vec3(q.x,-q.z,q.y);gl_Position=projectionMatrix*viewMatrix*q;}', ende='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  // Boden: fast schwarz, nur der Lichtstreifen zeichnet sich ab
  const boden=new T.Mesh(new T.PlaneGeometry(X1-X0,Y1-Y0),new T.ShaderMaterial({uniforms:u,vertexShader:vs,fragmentShader:GLSL+`varying vec3 w; float h(vec2 a){return fract(sin(dot(a,vec2(12.9,78.2)))*43758.5);} float n(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
   void main(){ float d=length(w.xy-vec2(.25,-.05)); float k=.55+.25*n(w.xy*190.)+.2*n(w.xy*47.); gl_FragColor=vec4(licht(w+vec3(0,0,.002))*k*.24/(.30+d*d*.9),1.);`+ende})); boden.rotation.x=-Math.PI/2; boden.position.copy(P((X0+X1)/2,(Y0+Y1)/2,.0)); g.add(boden);
  // Lichtkegel: echtes Abtasten des Raums entlang des Blickstrahls
  const N=handy?16:30, kegel=new T.Mesh(new T.BoxGeometry(X1-X0,H,Y1-Y0),new T.ShaderMaterial({uniforms:u,side:T.BackSide,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,vertexShader:vs,fragmentShader:GLSL+`varying vec3 w; float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
   void main(){ vec3 o=vec3(cameraPosition.x,-cameraPosition.z,cameraPosition.y), d=w-o; float L=length(d); d/=L; float e=L; if(d.y>0.) e=min(e,(-.06-o.y)/d.y); if(e<=0.) discard; e=min(e,3.6); float s=e/float(${N}), a=ign(gl_FragCoord.xy); vec3 c=vec3(0.);
     for(int i=0;i<${N};i++){ vec3 p=o+d*(float(i)+a)*s; float r=length(p.xy-vec2(.25,-.05)); c+=licht(p)*(.72+.28*sin(p.z*5.+p.x*7.+zeit*.25+sin(p.y*6.-zeit*.18)))/(.30+r*r*1.6); }
     gl_FragColor=vec4(c*s*.052,1.);`+ende})); kegel.position.copy(P((X0+X1)/2,(Y0+Y1)/2,H/2)); kegel.renderOrder=20; g.add(kegel);
  // Staub im Strahl
  const M=handy?170:320, po=new Float32Array(M*3), zu=new Float32Array(M*3); for(let i=0;i<M;i++){ po[i*3]=.05+Math.random()*1.0; po[i*3+1]=-.1-Math.pow(Math.random(),1.4)*1.9; po[i*3+2]=.25+Math.random()*1.85; zu[i*3]=Math.random()*6.3; zu[i*3+1]=.5+Math.random(); zu[i*3+2]=Math.random(); }
  const sg=new T.BufferGeometry(); sg.setAttribute('position',new T.BufferAttribute(po,3)); sg.setAttribute('zu',new T.BufferAttribute(zu,3)); u.px={value:1};
  const staub=new T.Points(sg,new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:GLSL+`uniform float px; attribute vec3 zu; varying vec3 f; void main(){ vec3 p=position; p.x+=.05*sin(zeit*.23*zu.y+zu.x); p.y+=.06*sin(zeit*.19*zu.y+zu.x*2.); p.z+=.07*sin(zeit*.15*zu.y+zu.x*3.)-.02*sin(zeit*.5+zu.x); vec4 q=viewMatrix*vec4(p.x,p.z,-p.y,1.); float d=max(.2,-q.z); f=licht(p)*(.35+.65*pow(.5+.5*sin(zeit*.9*zu.y+zu.x*5.),3.))*smoothstep(.2,.5,-q.z); gl_PointSize=clamp(px*(1.1+1.9*zu.z*zu.z)/d,1.,px*4.); gl_Position=projectionMatrix*q; }`,fragmentShader:`varying vec3 f; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(f*.55*pow(max(0.,1.-r),1.6),1.);`+ende})); staub.frustumCulled=false; staub.renderOrder=21; g.add(staub);
  // heller Streifen hinter dem Spalt, solange die Wohnung noch laedt
  const sm=new T.ShaderMaterial({uniforms:{k:{value:1}},transparent:true,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float k;varying vec2 v;void main(){vec3 c=mix(vec3(.42,.24,.10),vec3(.85,.60,.34),smoothstep(0.,.75,v.y));gl_FragColor=vec4(c,k);'+ende});
  const streif=new T.Mesh(new T.PlaneGeometry(.34,TUER.h),sm); streif.position.copy(P(.06,.062,TUER.h/2)); streif.renderOrder=-1; g.add(streif);
  // Tuerblatt: bis das echte geladen ist, steht hier ein schwarzes
  const tuer=new T.Group(); tuer.position.copy(P(TUER.x1,TUER.y,0)); const ersatz=new T.Mesh(new T.BoxGeometry(TUER.w,TUER.h-.008,.04),sw); ersatz.position.set(-TUER.w/2,TUER.h/2,0); tuer.add(ersatz);
  return {g,u,lb,tuer,ersatz,streif,sm,winkel(a){ u.th.value=a; u.auf.value=Math.sin(Math.min(1.571,Math.max(0,a))); tuer.rotation.y=-a; }};
}
