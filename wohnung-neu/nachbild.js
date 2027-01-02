// Nachbearbeitung nur fuer den PC: Kontaktschatten (GTAO), zarter Schein an Lampen, Kantenglaettung, feines Korn
import * as T from 'three';
export function nachbild(ren){
  const H=T.HalfFloatType, rt=(s,d)=>{ const r=new T.WebGLRenderTarget(4,4,{type:H,samples:s,depthBuffer:!!d}); if(d==='t'){ r.depthTexture=new T.DepthTexture(4,4,T.UnsignedIntType); } return r; };
  const bild=rt(4,'t'), hand=rt(4,1), ao=new T.WebGLRenderTarget(4,4,{depthBuffer:false}), ao2=ao.clone(), b=[rt(0),rt(0),rt(0),rt(0)], b2=[rt(0),rt(0),rt(0),rt(0)];
  const sc=new T.Scene(), ca=new T.OrthographicCamera(-1,1,1,-1,0,1), q=new T.Mesh(new T.PlaneGeometry(2,2)); q.frustumCulled=false; sc.add(q);
  const vs='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', M=(f,un)=>new T.ShaderMaterial({vertexShader:vs,fragmentShader:'varying vec2 u;\n'+f,uniforms:un,depthTest:false,depthWrite:false}), U=v=>({value:v});
  const tiefe=`uniform sampler2D tz;uniform mat4 pi;vec3 ort(vec2 p){vec4 a=pi*vec4(p*2.-1.,texture2D(tz,p).r*2.-1.,1.);return a.xyz/a.w;}`;
  // GTAO: je Richtung zwei Horizonte, Normale aus der Tiefe
  const mA=M(tiefe+`uniform vec2 px;uniform float fl;
    vec3 norm(vec2 p,vec3 c){vec3 r=ort(p+vec2(px.x,0.))-c,l=c-ort(p-vec2(px.x,0.)),o=ort(p+vec2(0.,px.y))-c,n=c-ort(p-vec2(0.,px.y));return normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(o.z)<abs(n.z)?o:n));}
    void main(){ if(texture2D(tz,u).r>=1.){gl_FragColor=vec4(1.);return;} vec3 c=ort(u),n=norm(u,c),w=normalize(-c); float R=.32,rp=min(R*fl/-c.z,.16); vec2 g=gl_FragCoord.xy; float j=fract(52.98*fract(dot(g,vec2(.0671,.00584)))),j2=fract(j*7.3+.37),s=0.; float as=px.x/px.y;
      for(int i=0;i<3;i++){ float a=(float(i)+j)*1.0472; vec2 d=vec2(cos(a)*as,sin(a)); vec3 dv=vec3(cos(a),sin(a),0.),ax=normalize(cross(dv,w)),pn=n-ax*dot(n,ax); float ln=length(pn),cg=clamp(dot(pn,w)/max(ln,1e-4),-1.,1.),ga=sign(dot(dv-w*dot(dv,w),pn))*acos(cg); float h[2]; 
        for(int k=0;k<2;k++){ float ch=-1.,si=k==0?-1.:1.; for(int m=0;m<5;m++){ float t=(float(m)+.25+.75*j2)/5.; t*=t; vec3 v=ort(u+d*si*(t*rp+px.y*1.2))-c; float l=length(v); ch=max(ch,mix(-1.,dot(v,w)/max(l,1e-4),clamp(1.6-l/R*1.6,0.,1.))); } h[k]=acos(ch); }
        float h0=ga+max(-h[0]-ga,-1.5708),h1=ga+min(h[1]-ga,1.5708); s+=ln*.25*((cg+2.*h0*sin(ga)-cos(2.*h0-ga))+(cg+2.*h1*sin(ga)-cos(2.*h1-ga))); }
      gl_FragColor=vec4(vec3(clamp(s/3.,0.,1.)),1.); }`,{tz:U(bild.depthTexture),pi:U(new T.Matrix4()),px:U(new T.Vector2()),fl:U(1)});
  const mW=M(`uniform sampler2D t,tz;uniform vec2 px,nf;float z(vec2 p){float d=texture2D(tz,p).r*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-d*(nf.y-nf.x));}
    void main(){float c=z(u),s=0.,w=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 p=u+vec2(float(i),float(j))*px;float k=exp(-abs(z(p)-c)/(c*.025+.004))*exp(-float(i*i+j*j)*.16);s+=texture2D(t,p).r*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`,{t:U(ao.texture),tz:U(bild.depthTexture),px:U(new T.Vector2()),nf:U(new T.Vector2())});
  // Schein: nur was deutlich heller als Weiss ist
  const mS=M(`uniform sampler2D t;uniform float e,k;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec3 a=min(texture2D(t,u+px*vec2(i%2==0?-.5:.5,i<2?-.5:.5)).rgb*(k>0.?e:1.),vec3(40.));float l=max(a.r,max(a.g,a.b));c+=k>0.?a*max(0.,l-k)/max(l,1e-3)/(1.+l*.06):a;}gl_FragColor=vec4(c*.25,1.);}`,{t:U(null),e:U(1),k:U(0),px:U(new T.Vector2())});
  const mB=M(`uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,u).rgb*.227;c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;c+=(texture2D(t,u+d*3.231).rgb+texture2D(t,u-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}`,{t:U(null),d:U(new T.Vector2())});
  const mE=M(`uniform sampler2D t,h,a,b0,b1,b2,b3;uniform float ak,bk,ze,korn,ex;
    void main(){ vec3 c=texture2D(t,u).rgb; float o=texture2D(a,u).r; float l=dot(c,vec3(.33))*ex; o=mix(1.,o,ak*(1.-smoothstep(1.2,4.,l))); c*=mix(vec3(o),pow(vec3(o),vec3(.86,1.,1.06)),.6);
      vec4 hd=texture2D(h,u); c=mix(c,hd.a>0.?hd.rgb/hd.a:c,hd.a);
      c+=(texture2D(b0,u).rgb*.34+texture2D(b1,u).rgb*.30+texture2D(b2,u).rgb*.22+texture2D(b3,u).rgb*.14)*bk/max(ex,.01);
      float vi=dot(u-.5,u-.5); c*=1.-vi*.16; gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      float n=fract(sin(dot(gl_FragCoord.xy+ze,vec2(12.9898,78.233)))*43758.5453)-.5; gl_FragColor.rgb+=n*korn*(1.-.6*dot(gl_FragColor.rgb,vec3(.33))); }`,{t:U(bild.texture),h:U(hand.texture),a:U(ao2.texture),b0:U(b[0].texture),b1:U(b[1].texture),b2:U(b[2].texture),b3:U(b[3].texture),ak:U(.75),bk:U(.5),ze:U(0),korn:U(.014),ex:U(1)}); mE.toneMapped=true;
  const geh=(m,z)=>{ q.material=m; ren.setRenderTarget(z); ren.render(sc,ca); }, g=new T.Vector2(), o={ao:true,schein:true}; let W=0,Hh=0; const alt=new T.Color();
  o.warm=()=>{ W=0; };
  o.bild=(szene,cam,haende,hcam)=>{ ren.getDrawingBufferSize(g); if(g.x!==W||g.y!==Hh){ W=g.x;Hh=g.y; bild.setSize(W,Hh);hand.setSize(W,Hh); const w=Math.ceil(W/2),h=Math.ceil(Hh/2); ao.setSize(w,h);ao2.setSize(w,h); b.forEach((r,i)=>{ const s=4<<i; r.setSize(Math.ceil(W/s),Math.ceil(Hh/s)); b2[i].setSize(Math.ceil(W/s),Math.ceil(Hh/s)); }); }
    const ac=ren.autoClear, e=ren.toneMappingExposure, al=ren.getClearAlpha(); ren.getClearColor(alt); ren.autoClear=false;
    ren.setRenderTarget(bild); ren.clear(); ren.render(szene,cam);
    ren.setClearColor(0,0); ren.setRenderTarget(hand); ren.clear(); if(haende) ren.render(haende,hcam); ren.setClearColor(alt,al);
    if(o.ao){ const p=mA.uniforms; p.pi.value.copy(cam.projectionMatrixInverse); p.px.value.set(2/W,2/Hh); p.fl.value=.5*cam.projectionMatrix.elements[5]; geh(mA,ao); mW.uniforms.px.value.set(2/W,2/Hh); mW.uniforms.nf.value.set(cam.near,cam.far); geh(mW,ao2); }
    if(o.schein){ let src=bild.texture; for(let i=0;i<4;i++){ const s=4<<i; mS.uniforms.t.value=src; mS.uniforms.e.value=e; mS.uniforms.k.value=i?0:3.4; mS.uniforms.px.value.set(2/Math.ceil(W/s),2/Math.ceil(Hh/s)).multiplyScalar(.5); geh(mS,b[i]); mB.uniforms.t.value=b[i].texture; mB.uniforms.d.value.set(s/W,0); geh(mB,b2[i]); mB.uniforms.t.value=b2[i].texture; mB.uniforms.d.value.set(0,s/Hh); geh(mB,b[i]); src=b[i].texture; } }
    const E=mE.uniforms; E.ak.value=o.ao?.75:0; E.bk.value=o.schein?.45:0; E.ex.value=e; E.ze.value=(E.ze.value+7.13)%97; geh(mE,null); ren.autoClear=ac; };
  return o;
}
