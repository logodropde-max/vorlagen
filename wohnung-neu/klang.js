// Alle Geraeusche werden erzeugt, keine Tondateien.
export function klang(){
  let ac,aus,rauschen; const laeuft={};
  function ton(){ if(ac) return ac; const A=self.AudioContext||self.webkitAudioContext; if(!A) return null; ac=new A(); aus=ac.createGain(); aus.gain.value=.5; aus.connect(ac.destination); rauschen=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate); const d=rauschen.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; return ac; }
  const wach=()=>{const a=ton(); a&&a.state==='suspended'&&a.resume().catch(()=>{});};
  function stoss(f,d,v,typ='lowpass'){ if(!ton())return; const s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain(),n=ac.currentTime; s.buffer=rauschen; b.type=typ; b.frequency.value=f; g.gain.setValueAtTime(v,n); g.gain.exponentialRampToValueAtTime(.0001,n+d); s.connect(b).connect(g).connect(aus); s.start(n,Math.random()); s.stop(n+d); }
  const klick=()=>{stoss(2600,.035,.5,'highpass');stoss(500,.05,.35);};
  function dauer(k,f,v,typ='lowpass'){ if(!ton()||laeuft[k])return; const s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain(); s.buffer=rauschen; s.loop=true; b.type=typ; b.frequency.value=f; g.gain.value=0; g.gain.linearRampToValueAtTime(v,ac.currentTime+.25); s.connect(b).connect(g).connect(aus); s.start(); laeuft[k]={stop(){g.gain.linearRampToValueAtTime(0,ac.currentTime+.25);s.stop(ac.currentTime+.3);}}; }
  const stopp=k=>{laeuft[k]?.stop();delete laeuft[k];};
  // Strasse draussen: fernes Rauschen, ab und zu ein Auto; wird beim Hineingehen dumpf
  let str=null;
  function strasse(){ if(!ton()||str)return; const s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain(),l=ac.createOscillator(),lg=ac.createGain(),n=ac.currentTime; s.buffer=rauschen; s.loop=true; s.playbackRate.value=.6; b.type='lowpass'; b.frequency.value=620; g.gain.setValueAtTime(0,n); g.gain.linearRampToValueAtTime(.085,n+1.2); l.frequency.value=.16; lg.gain.value=.03; l.connect(lg).connect(g.gain); s.connect(b).connect(g).connect(aus); s.start(); l.start(); str={s,b,g,l,lg}; }
  function dumpf(d=.9){ if(!str)return; const n=ac.currentTime; str.b.frequency.cancelScheduledValues(n); str.b.frequency.setValueAtTime(str.b.frequency.value,n); str.b.frequency.exponentialRampToValueAtTime(95,n+d); }
  function still(d=1.4){ if(!str)return; const q=str,n=ac.currentTime; str=null; q.lg.gain.linearRampToValueAtTime(0,n+d*.6); q.g.gain.cancelScheduledValues(n); q.g.gain.setValueAtTime(q.g.gain.value,n); q.g.gain.linearRampToValueAtTime(0,n+d); q.s.stop(n+d+.1); q.l.stop(n+d+.1); }
  const spaeter=(f,s)=>setTimeout(f,s*1000);
  function haustuer(){ stoss(1500,.05,.5,'bandpass'); stoss(190,.16,.7); spaeter(()=>stoss(320,.5,.10,'bandpass'),.12); spaeter(()=>stoss(240,.4,.07,'bandpass'),.4); }
  function dumpferSchritt(v=.35){ stoss(150,.13,v); stoss(90,.2,v*.8); }
  function wohnungstuer(){ stoss(2100,.03,.22,'bandpass'); stoss(420,.06,.20); spaeter(()=>stoss(1500,.03,.14,'bandpass'),.09); }
  function insSchloss(){ stoss(260,.12,.34); stoss(1900,.03,.16,'bandpass'); spaeter(()=>stoss(1300,.025,.10,'bandpass'),.07); }
  function summen(){ if(!ton()||laeuft.fliegen)return; const g=ac.createGain(), b=ac.createBiquadFilter(), os=[196,221].map((f,i)=>{const o=ac.createOscillator(),l=ac.createOscillator(),lg=ac.createGain(); o.type='sawtooth';o.frequency.value=f;l.frequency.value=1.3+i*1.9;lg.gain.value=17;l.connect(lg).connect(o.frequency);o.connect(b);o.start();l.start();return[o,l]}).flat(); b.type='bandpass'; b.frequency.value=900; g.gain.value=.07; b.connect(g).connect(aus); laeuft.fliegen={stop(){os.forEach(o=>o.stop())}}; }
  return {ton,wach,stoss,klick,dauer,stopp,laeuft,summen,strasse,dumpf,still,haustuer,dumpferSchritt,wohnungstuer,insSchloss,get ac(){return ac},get aus(){return aus},get rauschen(){return rauschen}};
}
