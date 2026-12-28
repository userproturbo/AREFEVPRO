'use strict';
(()=>{
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const canvas=$('#portrait-canvas'),ctx=canvas.getContext('2d',{alpha:false}),art=new Image(),stage=$('main'),head=$('#portrait-title'),page=$('#page'),links=$('nav'),menu=$('#menu'),sound=$('#sound'),song=$('#song'),bars=$$('.meter i'),msg=$('#msg');
const motion=matchMedia('(prefers-reduced-motion: reduce)'),portrait=matchMedia('(max-aspect-ratio: 11/10)');
let w,h,s,ox,oy,pix,l,r,bottom,mobile,ready=false,paused=false,tab=0,raf=0,prev=0,t=0,age=0,dt=0,focusAt=0,hover=0,px=-500,py=-500,tx=-500,ty=-500,quality=1,fadeBottom=false,portraitDirty=false,meterRaf=0,detailId=null,journal=null;
const {sin,cos,exp,pow,abs,min,max,sqrt,PI,floor}=Math,TAU=PI*2,clamp=x=>min(1,max(0,x)),lerp=(a,b,f)=>a+(b-a)*f;
function smooth(a,b,n){let u=clamp((n-a)/(b-a));return u*u*(3-2*u)}
const brand=$('.brand');
let seed=118;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(a,b)=>a+rnd()*(b-a);
const bands=Uint8Array.from(atob($('#frequency').textContent),c=>c.charCodeAt(0));
let bass=0,mid=0,high=0,attack=0,volume=.72;
song.volume=volume;
function level(){
 let pos=song.currentTime*30,k=min(bands.length-6,3*floor(pos)),f=pos%1;
 const val=i=>song.paused?0:lerp(bands[k+i],bands[k+i+3],f)/255;
 const low=val(0),smoothBy=x=>1-exp(-dt*x);
 attack=max(attack*exp(-dt*5.5),max(0,low-bass));
 bass+=smoothBy(11)*(low-bass);mid+=smoothBy(12)*(val(1)-mid);high+=smoothBy(18)*(val(2)-high);
 if(!song.paused&&!paused&&!motion.matches){
  const vs=[mid,high,bass,mid,high];
  for(let i=0;i<5;i++)bars[i].style.transform='scaleY('+(0.18+.82*clamp(vs[i]*(.89+.28*sin(9*t+i*2))))+')';
 }
}
function status(){
 let on=journal?.backgroundMusicIntent()??!song.paused,label=on?'Выключить звук':'Включить звук';
 sound.setAttribute('aria-label',label);sound.setAttribute('aria-pressed',String(on));sound.querySelector('span').textContent=label;
 if(song.paused) bars.forEach(i=>i.style.transform='');
 wakeMeter();
}
song.onplay=song.onpause=status;
sound.onclick=async()=>{msg.hidden=true;if(journal?.toggleSoundWhileVideo()){status();return}if(!song.paused){song.pause();return}try{await song.play()}catch(e){if(e.name!=='AbortError'){msg.textContent='Не удалось включить звук. Открой файл в браузере.';msg.hidden=false}}};
const layer=(width,height)=>{let c=document.createElement('canvas');c.width=width;c.height=height;return c};
function glow(color){
 const c=layer(96,96),g=c.getContext('2d'),a=g.createRadialGradient(48,48,0,48,48,48);
 for(let [x,v] of [[0,1],[.08,.82],[.24,.34],[.54,.1],[1,0]])a.addColorStop(x,'rgba('+color+','+v+')');
 g.fillStyle=a;g.fillRect(0,0,96,96);return c
}
const blue=glow('19,96,255'),ice=glow('104,208,255'),violet=glow('83,30,255');
function bloom(x,y,d,a=1,col=blue,aspect=1){ctx.globalAlpha=clamp(a);ctx.drawImage(col,x-d*.5,y-d*.5*aspect,d,d*aspect)}
const points=[],codes=[],sparks=[],rings=[];
const face=layer(1672,941),faceCtx=face.getContext('2d',{willReadFrequently:true});
function prepare(){
 const g=faceCtx;
 // Only the portrait portion of the approved artwork is used on stage.
 g.drawImage(art,776,67,896,874,776,67,896,874);
 g.globalCompositeOperation='destination-in';
 function mask(x,y,x1,y1,stops){
  let a=g.createLinearGradient(x,y,x1,y1);
  stops.forEach(([p,o])=>a.addColorStop(p,'rgba(0,0,0,'+o+')'));
  g.fillStyle=a;g.fillRect(0,0,1672,941)
 }
 mask(777,0,838,0,[[0,0],[.45,.54],[.8,1]]);
 mask(0,67,0,110,[[0,0],[.4,.84],[1,1]]);
 mask(1250,350,1580,258,[[0,1],[.33,.99],[.65,.18],[1,0]]);
 g.globalCompositeOperation='destination-over';
 const shoulder=layer(1672,941),sg=shoulder.getContext('2d');
 sg.drawImage(art,515,808,325,133,515,808,325,133);
 sg.globalCompositeOperation='destination-in';
 const a=sg.createLinearGradient(0,808,0,831);a.addColorStop(0,'#0000');a.addColorStop(1,'#000');
 sg.fillStyle=a;sg.fillRect(0,0,1672,941);
 const side=sg.createLinearGradient(515,0,620,0);side.addColorStop(0,'#0000');side.addColorStop(1,'#000');
 sg.fillStyle=side;sg.fillRect(0,0,1672,941);g.drawImage(shoulder,0,0);
 g.globalCompositeOperation='source-over';
 // Keep the digital overlay binary even where the source includes stray glyphs.
 for(const [x,y] of [[1147,561],[1186,666],[1310,272]]){
  g.drawImage(art,x+6,y-9,11,18,x-5,y-9,11,18)
 }
 // The light fragments have individual depths, orbital speeds and settling times.
 const src=g.getImageData(0,0,1672,941).data;
 for(let i=0;i<92000&&points.length<10600;i++){
  const x=range(790,1540),y=range(80,940),j=(floor(x)+floor(y)*1672)*4;
  let lum=src[j+2]*src[j+3]/65025;
  if(lum<.17||lum*lum*.94<rnd())continue;
  const z=105*cos((x-1050)*.006)+range(-48,65);
  points.push({x,y,z,lum,phase:rnd()*TAU,r:range(.64,2),delay:range(0,.82)+.45*(x-790)/750,dx:range(-330,740),dy:range(-425,425),dz:range(-540,320),v:range(1,3.8)})
 }
 for(let i=0;i<136;i++){
  let y=range(192,776),x=range(1060,1625);
  if(x>1350&&y<240)y+=92;
  codes.push({x,y,size:range(9,17),q:rnd(),cycle:range(4.5,10),drift:range(18,75),phase:range(0,10)})
 }
 for(let i=0;i<370;i++)sparks.push({x:rnd(),y:rnd(),q:rnd()*TAU,z:rnd()});
 ready=true;resize();replay()
}
function resize(){
 if(!ready)return;
 if(tab){portraitDirty=portraitDirty||w!==stage.clientWidth||h!==stage.clientHeight;return}
 portraitDirty=false;
 w=stage.clientWidth;h=stage.clientHeight;mobile=portrait.matches;
 pix=min(window.devicePixelRatio||1,2.25,sqrt(3500000/(w*h)));
 canvas.width=Math.round(w*pix);canvas.height=Math.round(h*pix);
 if(mobile){
  const space=min(w*.38,innerHeight*.315);
  s=min((h-space-10)/866,w/620);
  ox=w*.5-1091*s;oy=(h+space-1008*s)*.5;
 }else{
  s=min(max(w/1672,min(w/1570,h/875)),h/791);
  ox=w-1672*s;oy=(h-875*s)*.5-66*s;
  if(h<875*s)oy=-68*s;
 }
 l=-ox/s;r=(w-ox)/s;bottom=(h-oy)/s;fadeBottom=bottom>940;
 draw(0);wake()
}
const nowMotion=()=>!tab&&!paused&&!motion.matches&&!document.hidden;
function replay(){
 if(!ready)return;
 age=motion.matches?6:0;prev=0;
 brand.classList.remove('show');
 void brand.offsetWidth;
 brand.classList.add('show');
 if(!tab)draw(0);else portraitDirty=true;wake()
}
function wake(){if(ready&&!raf&&nowMotion())raf=requestAnimationFrame(loop)}
function loop(ts){
 raf=0;if(!nowMotion())return;
 if(!prev){prev=ts;wake();return}
 const delta=min(.085,(ts-prev)*.001);
 if(delta<.014){wake();return}
 prev=ts;
 if(age>1&&delta>.046)quality=max(.43,quality-.015);
 if(delta>0&&delta<.024)quality=min(1,quality+.004);
 draw(delta);wake()
}
function point(e){
 // The canvas accepts input before the portrait has loaded and established its transform.
 if(!ready||tab||!(s>0))return false;
 const rect=canvas.getBoundingClientRect();
 const x=(e.clientX-rect.x-ox)/s,y=(e.clientY-rect.y-oy)/s;
 if(!Number.isFinite(x)||!Number.isFinite(y))return false;
 tx=x;ty=y;
 if(!focusAt&&hover<.05){px=tx;py=ty}
 focusAt=1;
 return true
}
canvas.addEventListener('pointermove',point);
canvas.addEventListener('pointerleave',()=>focusAt=0);
canvas.addEventListener('pointerdown',e=>{
 if(links.classList.contains('expanded')){expand(false);return}
 if(!point(e))return;
 rings.push({x:tx,y:ty,born:t});if(rings.length>4)rings.shift()
});
canvas.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')focusAt=0});
function dust(){
 ctx.fillStyle='#73baff';
 for(let i=0;i<sparks.length;i++){
  const p=sparks[i],u=p.z;
  let x=lerp(l,r,(p.x+t*.002*(.45+u))%1),y=lerp(-oy/s,bottom,p.y)+9*sin(.21*t+p.q);
  if(x<775&&y<610&&!mobile)ctx.globalAlpha=.07+.13*(.5+.5*sin(p.q+t));
  else ctx.globalAlpha=.1+.45*u*(.5+.5*sin(p.q+t*1.35));
  if(mobile&&y<100)ctx.globalAlpha*=.25;
  ctx.fillRect(x,y,1.3*u+.35,1.3*u+.35);
 }
}
function portraitLight(){
 let a=smooth(.14,2.28,age)*(.965+.032*sin(t*1.045)+.028*mid);
 ctx.globalAlpha=clamp(a);
 ctx.drawImage(face,515,67,1157,874,515,67,1157,874);
 ctx.globalCompositeOperation='lighter';
 if(a>.03){
  bloom(1180,365,820,.036+.034*mid+.023*sin(t*1.045),blue,1.34);
  bloom(1250,800,550,.048+.11*bass,blue,.58)
 }
}
function particles(){
 const assembling=age<3.45,n=(assembling?points.length:3350)*quality;
 ctx.fillStyle='#92d7ff';
 for(let i=0;i<n;i++){
  const p=points[i],v=p.phase+t*p.v;
  let a=assembling?1-smooth(p.delay,p.delay+2,age):0;
  let x=p.x,y=p.y,dx=x-px,dy=y-py,rr=dx*dx+dy*dy;
  let energy=0;
  if(a>.001){
   const dep=p.z+a*p.dz,scale=950/(950-a*dep);
   x=1100+(x-1100+a*(p.dx+80*sin(p.phase+4*a)))*scale;
   y=480+(y-480+a*(p.dy+94*cos(p.phase+3*a)))*scale
  }
  if(hover>.001&&rr<40000){
   energy=hover*(1-rr/40000)**3;
   const move=energy*(.33+.003*(p.z+70))*(.5+.5*abs(cos(p.phase)));
   x+=dx*move;y+=dy*move
  }
  for(const q of rings){
   const d=sqrt((p.x-q.x)**2+(p.y-q.y)**2)+1,u=t-q.born;
   const force=max(0,1-abs(d-u*340)/64)**2*max(0,1-u/1.6);
   x+=22*(p.x-q.x)/d*force;y+=22*(p.y-q.y)/d*force;energy+=force
  }
  let flash=(.5+.5*sin(v))**5;
  if(i>=3350*quality&&assembling&&a<.01)continue;
  let opacity=clamp((.12+.55*high+.72*energy)*flash+.09*p.lum+.66*a)*(i>=3350*quality?smooth(.01,.22,a):1);
  if(opacity<.06)continue;
  const z=p.r*(.64+.62*energy+.4*flash+.33*a);
  ctx.globalAlpha=opacity;ctx.fillRect(x-z/2,y-z/2,z,z);
  if(flash>.86&&i%9===1)bloom(x,y,10+energy*16,opacity*.69,ice)
 }
}
// Original Canvas implementation for AREFEVPRO.
// Motion reference: Luke H. M. Wood, Fusion Glitch, https://codepen.io/lukehmwood/pen/eYZxWXQ
function makeFusion(){
 const film=layer(1,1),pen=film.getContext('2d');
 const paths=design(),solid=[];
 let last=-1,width,height,density,centerX,centerY,scale,ratio;
 // Build connected lattice walks with their own random stream. Every bend is a
 // multiple of 45 degrees. Editing one step displaces all subsequent vertices.
 function design(){
  let seed=976501;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const routes=[];
  for(const [count,unit,color,strength] of [
   [11,1.3,'#65b4ff',.52],[5,2.5,'#14dff3',.31],[5,5,'#509df6',.225],
   [4,10,'#ed4fb5',.16],[5,20,'#7798be',.15],[3,40,'#6acbdf',.14],
   [3,80,'#788fe1',.14],[2,40,'#fa19ef',.34],[2,20,'#158bff',.36],[2,60,'#ff912a',.32]
  ]){
   for(let j=0;j<count;j++){
    const length=540+floor(rand()*845),steps=new Uint8Array(length);
    for(let i=0;i<length;i++)steps[i]=floor(rand()*8);
    const sparks=strength>.3&&unit>=20;
    const edits=[];
    for(let m=0;m<36;m++)edits.push([floor(rand()*length),floor(rand()*8)]);
    routes.push({steps,edits,unit,color,strength,sparks,offset:rand(),order:j,tempo:.77+rand()*.45});
   }
  }
  return routes
 }
 const compass=[1,0,1,1,0,1,-1,1,-1,0,-1,-1,0,-1,1,-1];
 function trace(path,frame){
  const {color,strength,steps,unit,sparks,offset,tempo,edits}=path;
  const d=unit*scale,n=steps.length;
  const shift=floor(frame*tempo/87+offset);
  let x=0,y=0;
  pen.strokeStyle=color;pen.globalAlpha=strength;
  pen.lineWidth=sparks?min(2.2,max(1.25,2*scale)):.29;
  if(sparks){
   const period=(path.order?unit**3*1.16:unit*225)*scale;
   pen.setLineDash([unit**1.5*scale,period]);
   // Run one pulse in each colour through the central field, another along the outer edges.
   const phase=path.order?offset*period:unit*scale*(unit===20?146:unit===40?91:72);
   pen.lineDashOffset=frame*20*scale-phase;
  }else pen.setLineDash(solid);
  const distance=(frame*tempo*8.55/unit)%(2*n);
  const start=sparks?0:max(0,floor(distance-n)),end=sparks?n:min(n,Math.ceil(distance));
  pen.beginPath();
  const next=edits[shift%edits.length],prev=edits[(shift+edits.length-1)%edits.length];
  for(let i=0;i<end;i++){
   const k=2*(i===next[0]?next[1]:i===prev[0]?prev[1]:steps[i]);
   if(i===start)pen.moveTo(x,y);
   x+=compass[k]*d;y+=compass[k+1]*d;
   if(i>=start)pen.lineTo(x,y);
  }
  pen.stroke()
 }
 return function render(){
  const span=mobile?w:min(w*.64,ox+887*s);
  const cx=mobile?w/2:span*.496,cy=mobile?max(36,min(h*.175,(oy+110*s)*.51)):h*.414;
  const frame=floor(age*20+.0001);
  if(w!==width||h!==height||pix!==density||cx!==centerX||cy!==centerY||frame<last){
   width=w;height=h;density=pix;centerX=cx;centerY=cy;
   ratio=min(pix,1.45,sqrt(2350000/(w*h)));
   film.width=Math.round(w*ratio);film.height=Math.round(h*ratio);
   scale=min(1.3,max(.48,min(span/870,h/735)**.74));
   last=-1
  }
  if(frame!==last){
   pen.lineJoin=pen.lineCap='round';
   for(let n=last<0?max(0,frame-4):max(last+1,frame-3);n<=frame;n++){
    pen.setTransform(1,0,0,1,0,0);pen.globalCompositeOperation='destination-out';
    pen.globalAlpha=.30;pen.fillStyle='#000';pen.fillRect(0,0,film.width,film.height);
    pen.globalCompositeOperation='source-over';pen.setTransform(ratio,0,0,ratio,cx*ratio,cy*ratio);
    for(const path of paths)trace(path,n+78)
   }
   last=frame
  }
  ctx.save();ctx.setTransform(pix,0,0,pix,0,0);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=smooth(0,.68,age);
  ctx.drawImage(film,0,0,w,h);
  ctx.restore()
 }
}
const fusionScene=makeFusion();
function digits(){
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#a5d6ff';
 let gain=smooth(.5,2.8,age);
 ctx.font='15px monospace';
 for(const [x,y] of [[1147,561],[1186,666],[1310,272]]){
  ctx.globalAlpha=gain*(.65+.24*cos(x+t*2));ctx.fillText(String(floor(t*.7+x)%2),x,y)
 }
 for(let i=0;i<codes.length;i++){
  let p=codes[i],u=(p.q+t/p.cycle)%1,x=p.x+u*p.drift*.52,y=p.y-p.drift*(u-.5);
  const hoverNear=hover*max(0,1-((x-px)**2+(y-py)**2)/22000);
  x+=(x-px)*hoverNear*.42;y+=(y-py)*hoverNear*.42;
  let f=sin(u*PI)**2;
  ctx.globalAlpha=clamp(f*gain*(.32+.5*p.q+.23*high+.55*hoverNear));
  ctx.font=(floor(p.size)+(mobile?2:0))+'px monospace';
  ctx.fillText((floor(t*(.45+p.q*.52)+p.phase)%2).toString(),x,y);
 }
}
// The ribbons are thin ruled surfaces with a moving spine and a rotating cross-section.
// Coordinates use the original 1672 by 941 design space.
const hair=[
 [1220,165,215,35,0,1.3],[1260,196,300,66,2,.75],[1220,235,365,45,2.4,1.4],
 [1250,278,412,60,1,1.15],[1270,291,467,43,-.6,1.65],
 [1340,405,535,75,1,1],[1345,497,597,49,.8,1.4],[1375,646,681,52,2,1.25]
];
const waves=[
 [0,686,0,0],[180,750,0,0],[470,697,0,0],[898,800,0,0],[1210,708,0,0],[1500,785,0,0],[1690,803,0,0]
];
function waveY(x){
 if(x<=0)return 686+sin(x*.01)*57;
 for(let i=1;i<waves.length;i++){
  const a=waves[i-1],b=waves[i];if(x<=b[0]){
   let u=(x-a[0])/(b[0]-a[0]);
   return lerp(a[1],b[1],(.5-.5*cos(u*PI)))+(i===1?52*u*(1-u)**2:0)
  }
 }
 return 803+sin((x-1690)*.013)*36
}
function displace(x,y){
 let d=0;
 if(hover>.01){
  const u=(x-px)/164,v=(y-py)/124;
  d+=(v*63-12)*hover*max(0,1-u*u-v*v)**2
 }
 for(let q of rings){
  const a=t-q.born,k=sqrt((x-q.x)**2+(y-q.y)**2)+1;
  d+=42*(y-q.y)/k*max(0,1-abs(k-a*340)/105)**2*max(0,1-a/1.6)
 }
 return d
}
function ribbon(id){
 let wave=id===-1,o=hair[id],start=wave?l-5:o[0],end=r+12;
 if(end<=start)return;
 const phase=wave?0:o[4],rate=wave?1.12:o[5],freq=wave?.0103:.0125+id*.00068;
 const fade=smooth(0,1.6,age),uTime=t*rate;
 const m=wave?1:.77+.18*cos(phase+t*.48),gain=fade*m;
 const n=Math.ceil((end-start)/6),gap=(end-start)/n;
 const c=new Float32Array((n+1)*5);
 for(let j=0;j<=n;j++){
  const x=start+j*gap,dist=x-start,f=wave?1:smooth(0,360,dist);
  const a=x*freq-uTime+phase,b=.006*x+uTime*.79+phase;
  let y=wave?waveY(x):lerp(o[1],o[2],min(1,dist/337));
  const power=wave?.24+.76*(1-smooth(500,880,x))+.18*smooth(1260,1590,x):f;
  if(wave)y+=power*((27+24*bass+34*attack)*sin(a)+16*cos(b)+6*sin(2.3*a+.26*t));
  else y+=f*(o[3]*(.85+.22*mid)*sin(a)+21*sin(b)+11*cos(1.38*a+t*.43));
  y+=displace(x,y);
  const ww=wave?1:f;
  c[j*5]=x;c[j*5+1]=y;
  c[j*5+2]=ww*((wave?21:24)*sin(a*.72+phase)+11*cos(b*2.35))*(1+bass*.55);
  c[j*5+3]=ww*(wave?18:22)*cos(1.45*a+phase);
  c[j*5+4]=f
 }
 const theme=(!wave&&[2,4,7].includes(id))?violet:blue;
 function path(offset){
  ctx.beginPath();
  for(let k=0;k<c.length;k+=5){
   const dep=offset*c[k+3],scale=1/(1-dep/610);
   const y=c[k+1]+(offset*c[k+2]+sin(offset*2.86)*c[k+3])*scale;
   ctx.lineTo(c[k],y)
  }
 }
 let grad=ctx.createLinearGradient(start,0,end,0);
 if(wave){
  grad.addColorStop(0,'#2c67ff');grad.addColorStop(.29,'#39adff');grad.addColorStop(.45,'#2c54ff');grad.addColorStop(.55,'#864dff');grad.addColorStop(.74,'#2b8aff');grad.addColorStop(1,'#153aff')
 }else{
  grad.addColorStop(0,'#094dff00');grad.addColorStop(.19,'#185dff6a');grad.addColorStop(.66,theme===violet?'#653bff':'#246fff');grad.addColorStop(1,theme===violet?'#a565ff':'#2746ff')
 }
 ctx.strokeStyle=grad;ctx.lineJoin='round';
 path(0);
 for(const [width,alpha] of [[32,.024],[24,.032],[18,.047],[13,.071],[9,.102],[6,.133],[4,.147],[2.3,.54],[1.14,.91]]){
  ctx.globalAlpha=clamp(alpha*gain*(.88+.34*bass+attack));ctx.lineWidth=width;ctx.stroke()
 }
 if(wave){ctx.lineWidth=.85;ctx.strokeStyle='#c1edff';ctx.globalAlpha=gain*.88;ctx.stroke()}
 ctx.strokeStyle=grad;
 for(let z=0;z<(wave?9:5);z++){
  let offset=sin(z*2.484+.52)*(wave?.56:.7);
  path(offset);
  ctx.lineWidth=.68;ctx.globalAlpha=gain*(wave?.32:.44);ctx.stroke()
 }
 // Project rows of points, increasing density at the folded edges of each surface.
 const rows=wave?13:7,alpha=gain*(.76+high*.38);
 ctx.fillStyle=wave?'#469aff':theme===violet?'#8056ff':'#338dff';
 const stride=quality<.68?2:1;
 for(let i=-rows;i<=rows;i++){
  const z=i/rows,zz=sin(z*2.86),flow=(t*(2+.81*cos(i))+i*3.13)%1;
  const light=(1-.76*abs(z))*alpha;
  for(let j=0;j<n;j+=stride){
   let k=j*5;
   if(c[k+4]<.09)continue;
   let dep=z*c[k+3],scale=610/(610-dep),v=c[k+2]*z+zz*c[k+3];
   let x=c[k]+gap*flow,y=c[k+1]+v*scale+flow*(c[k+6]-c[k+1]);
   let p=.5+.5*cos(j*.177+i*12.98-2*uTime);
   ctx.globalAlpha=clamp(c[k+4]*light*(.28+.57*p));
   let sz=(.68+.98*p)*scale;
   ctx.fillRect(x,y,sz,sz)
  }
 }
 for(let j=0;j<(wave?7:3);j++){
  let u=(t*(wave?.085:.175)*(1+j*.085)+j*.371+phase)%1;
  let a=u*n,k=floor(a)*5,x=start+u*(end-start),y=lerp(c[k+1],c[k+6],a%1);
  let z=sin(PI*u)*gain*(.64+.5*high+.6*attack);
  bloom(x,y,140,z*.59,theme,.47);bloom(x,y,30,z,ice);bloom(x,y,9,z,ice);
  for(let k2=1;k2<=13;k2++){
   let indx=k-5*k2;if(indx<0)break;
   bloom(c[indx],c[indx+1],14,z*(1-k2/14)*.37,theme)
  }
 }
}
function draw(delta){
 dt=delta;t+=delta;age+=delta;level();
 let damp=1-exp(-delta*8);hover+=(focusAt-hover)*damp;px=lerp(px,tx,damp);py=lerp(py,ty,damp);
 while(rings.length&&t-rings[0].born>1.6)rings.shift();
 ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#010614';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.setTransform(pix*s,0,0,pix*s,pix*ox,pix*oy);
 ctx.globalCompositeOperation='lighter';
 bloom(737,611,1750,.091,blue,.92);
 dust();fusionScene();
 ctx.globalCompositeOperation='source-over';portraitLight();
 for(let id=0;id<hair.length;id++)ribbon(id);
 ribbon(-1);
 particles();digits();
 if(hover>.01)bloom(px,py,212,hover*.14,blue);
 if(fadeBottom){
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  let g=ctx.createLinearGradient(0,848+max(0,84-(bottom-940)),0,941);
  g.addColorStop(0,'#01061400');g.addColorStop(1,'#010614');ctx.fillStyle=g;ctx.fillRect(l-1,847,r-l+2,bottom-842)
 }
}
// Menu motion inspired by sunil264787, https://codepen.io/sunil264787/pen/GgJeoOz
// Only the decorative layer changes. The real label retains its width and accessible name.
let decoding=null,decodeTimer=0;
function resetLabel(button=decoding){
 if(!button||button!==decoding)return;
 clearTimeout(decodeTimer);
 button.classList.remove('decoding');
 button.querySelector('.nav-code').remove();
 decoding=null
}
function decodeLabel(button){
 if(!button||!button.textContent||paused||motion.matches||document.hidden)return;
 resetLabel();
 decoding=button;
 const word=button.textContent,code=document.createElement('span');
 code.className='nav-code';
 code.setAttribute('aria-hidden','true');
 button.append(code);button.classList.add('decoding');
 const start=performance.now();
 function change(){
  if(motion.matches||paused||document.hidden){resetLabel(button);return}
  const elapsed=performance.now()-start;
  const fixed=Math.min(word.length,Math.floor(elapsed/150));
  if(fixed===word.length){resetLabel(button);return}
  let tail='';
  for(const char of word.slice(fixed)){
   tail+=char===' '?' ':String.fromCharCode(65+Math.floor(Math.random()*26))
  }
  code.dataset.prefix=word.slice(0,fixed);
  code.dataset.tail=tail;
  decodeTimer=setTimeout(change,30)
 }
 change()
}
$$('nav button').forEach(button=>{
 button.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')decodeLabel(button)});
 button.addEventListener('pointerleave',()=>resetLabel(button));
 button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))decodeLabel(button)});
 button.addEventListener('blur',()=>resetLabel(button))
});
function expand(value){
 menu.setAttribute('aria-expanded',String(value));links.classList.toggle('expanded',value);
 if(value)decodeLabel(links.querySelector('[aria-current]'));else resetLabel()
}
const projects=createProjects({audio:song,bands,motion,openProject:id=>go(1,false,id),backToCatalog});
journal=createJournal({audio:song,bands,motion,openEntry:(id,photo=0)=>go(2,false,id,true,photo),backToJournal,togglePause:()=>{if(!motion.matches)pause(!paused)},onSoundStatus:status});
const about=$('#about');
function currentRoute(){
 const hash=location.hash.slice(1);
 if(hash==='projects'||hash.startsWith('projects/')){
  const id=hash.slice(9);return [1,projects.has(id)?id:null];
 }
 if(hash==='journal'||hash.startsWith('journal/')){
  const id=hash.slice(8);
  try{return [2,id?decodeURIComponent(id):null]}catch{return [2,id]}
 }
 return [hash==='about'?3:0,null];
}
function routeHash(to,id){return to===1?'#projects'+(id?'/'+id:''):to===2?'#journal'+(id?'/'+encodeURIComponent(id):''):to===3?'#about':''}
function backToCatalog(){
 if(history.state?.fromCatalog)history.back();else go(1);
}
function backToJournal(){
 if(history.state?.fromJournal)history.back();else go(2);
}
function go(to,run=false,id=null,updateHistory=true,photo=0){
 const previous=tab,previousId=detailId;
 expand(false);tab=to;detailId=id;prev=0;focusAt=0;
 if(updateHistory){
  const hash=routeHash(to,id);
  if(location.hash!==hash){
   const fromCatalog=previous===1&&!previousId;
   const fromJournal=previous===2&&!previousId;
   const snapshot=fromCatalog?projects.getState():fromJournal?journal.getState():null;
   if(fromCatalog||fromJournal)history.replaceState({...history.state,[fromCatalog?'catalog':'journal']:snapshot},'',location.href);
   const state={fromCatalog:fromCatalog&&to===1&&!!id,catalogReturn:fromCatalog&&to===1&&id?snapshot:null,fromJournal:fromJournal&&to===2&&!!id,journalReturn:fromJournal&&to===2&&id?snapshot:null,journalPhoto:to===2&&id?photo:0};
   if(to===1&&!id&&previous===1&&previousId)state.catalog=history.state?.catalogReturn||null;
   if(to===2&&!id&&previous===2&&previousId)state.journal=history.state?.journalReturn||null;
   history.pushState(state,'',location.href.split('#')[0]+hash);
  }
 }
 const projectsScreen=to===1;
 page.hidden=to!==3;head.hidden=!!to;
 canvas.style.visibility=projectsScreen||to===2?'hidden':'';
 about.hidden=to!==3;
 $$('nav button').forEach((a,i)=>{if(i===to)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 if(!projectsScreen)projects.hide();
 if(to!==2)journal.hide();
 if(projectsScreen){
  if(id)projects.showDetail(id);else projects.showCatalog(previous===1&&!!previousId,history.state?.catalog);
 }else if(to===2){
  if(id)journal.showEntry(id,history.state?.journalPhoto||0);else journal.showFeed(previous===2&&!!previousId,history.state?.journal);
 }else if(to===3){page.scrollTop=0;about.querySelector('h2').focus({preventScroll:true})}
 else{
  if(portraitDirty)resize();
  if(previous)head.focus({preventScroll:true});
  if(run)restart();else wake();
 }
 wakeMeter();
}
function routeChanged(){
 const [to,id]=currentRoute();
 if(to!==tab||id!==detailId)go(to,false,id,false);
 if(to===1&&location.hash!==routeHash(to,id))history.replaceState(null,'',routeHash(to,id));
}
$$('nav button').forEach((b,i)=>b.onclick=()=>go(i,i===0&&tab===0));
brand.onclick=()=>go(0,true);
menu.onclick=()=>expand(!links.classList.contains('expanded'));
for(let a of [about]){
 const b=document.createElement('button');b.className='close';b.setAttribute('aria-label','На главную');b.textContent='×';b.onclick=()=>go(0);a.prepend(b)
}
page.onclick=e=>{if(links.classList.contains('expanded'))expand(false);else if(e.target===page)go(0)};
function wakeMeter(){
 if(tab&&!song.paused&&!paused&&!motion.matches&&!document.hidden&&!meterRaf)meterRaf=requestAnimationFrame(meterTick);
}
function meterTick(){
 meterRaf=0;
 if(!tab||song.paused||paused||motion.matches||document.hidden)return;
 const pos=song.currentTime*30,k=min(bands.length-6,3*floor(pos)),f=pos%1;
 const val=i=>lerp(bands[k+i],bands[k+i+3],f)/255;
 const vs=[val(1),val(2),val(0),val(1),val(2)];
 for(let i=0;i<5;i++)bars[i].style.transform='scaleY('+(0.18+.82*clamp(vs[i]*(.89+.28*sin(9*song.currentTime+i*2))))+')';
 wakeMeter();
}
function pause(on){
 // Keep the last canvas frame. Only reset the timestamp so paused time is never drawn.
 paused=on;prev=0;
 if(on)resetLabel();
 document.body.classList.toggle('paused',on);
 projects.setPaused(on);journal.setPaused(on);
 if(!on){wake();wakeMeter()}
}
function restart(){
 if(paused)pause(false);
 if(!motion.matches)replay()
}
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
 if(e.key==='Escape'){
  if(links.classList.contains('expanded'))expand(false);
  else if(tab===1&&projects.closeTop?.()){e.preventDefault();return}
  else if(tab===1&&projects.closeSearch())return;
  else if(tab===2&&journal.closeTop()){e.preventDefault();return}
  else if(tab===1&&detailId)backToCatalog();
  else if(tab===2&&detailId)backToJournal();
  else if(tab)go(0);
  return;
 }
 if(e.target?.closest?.('input,textarea,select,video,audio,[contenteditable]:not([contenteditable="false"]),dialog[open]'))return;
 if(tab===2&&journal.handleKey(e))return;
 if(e.code==='KeyP'&&!motion.matches)pause(!paused);
 if(e.code==='KeyM')sound.click();
 if(e.code==='KeyR'&&!tab)restart()
});
document.addEventListener('visibilitychange',()=>{
 prev=0;
 if(document.hidden)resetLabel();
 document.body.classList.toggle('background-tab',document.hidden);
 wake();wakeMeter();
});
motion.addEventListener('change',()=>{resetLabel();replay();wakeMeter()});
window.addEventListener('popstate',routeChanged);
window.addEventListener('hashchange',routeChanged);
history.scrollRestoration='manual';
routeChanged();
window.addEventListener('resize',resize);
new ResizeObserver(resize).observe(stage);
art.onload=prepare;
art.src='data:image/png;base64,'+$('#artwork').textContent;
})();
