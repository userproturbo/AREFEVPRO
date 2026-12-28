(()=>{
'use strict';
const $=s=>document.querySelector(s),motion=matchMedia('(prefers-reduced-motion: reduce)'),mobile=matchMedia('(max-width:850px)');
const min=Math.min,max=Math.max,clamp=x=>max(0,min(1,x)),rand=i=>{const a=Math.sin(i*77.14+57.2)*7491.147;return a-Math.floor(a)};
const rail=document.createElement('div'),sheet=document.createElement('canvas');
if(!sheet.getContext('2d'))return;
rail.id='particle-scrollbar';rail.hidden=true;rail.append(sheet);document.body.append(rail);
let scrollBox=null,drag=null,range=0,height=0,size=0,pos=0,boost=0,sign=1,last=0,run=0,over=false,revision=0;
function paint(cv,h,lo,sz,act=0,dir=1,hot=false,zoom=1,phase=0,trail=[]){
 const box=cv.getBoundingClientRect(),d=min(2,window.devicePixelRatio||1),w=box.width||64;
 const W=Math.round(w*d),H=Math.round(box.height*d);
 if(!H||!W)return;
 if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
 const g=cv.getContext('2d'),hi=lo+sz,mid=lo+sz/2;
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);g.setTransform(d*zoom,0,0,H/h,Math.round(W/2),0);
 const line=(x,y,X,Y,t,col,blur=0,light='#1876ff')=>{
  g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.lineWidth=t;g.strokeStyle=col;
  g.shadowColor=light;g.shadowBlur=blur*d*zoom;g.stroke();g.shadowBlur=0
 };
 const dot=(x,y,r,col)=>{g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()};
 const flare=(x,y,r,col,alpha,sy=1)=>{
  g.save();g.translate(x,y);g.scale(1,sy);
  const c=g.createRadialGradient(0,0,0,0,0,r);
  c.addColorStop(0,'rgba('+col+','+alpha+')');c.addColorStop(.24,'rgba('+col+','+alpha*.52+')');c.addColorStop(1,'rgba('+col+',0)');
  g.fillStyle=c;g.fillRect(-r,-r,2*r,2*r);g.restore()
 };
 const gradient=(a,b,colors)=>{let c=g.createLinearGradient(0,a,0,b);colors.forEach((v,i)=>c.addColorStop(i/(colors.length-1),v));return c};
 g.lineCap='round';
 const strength=1.42,active=clamp(act),bright=hot ? .13 : 0;
 const widthScale=strength*(1+.18*active+bright);
 const pi=Math.PI;
 // Quiet rail, with a sparse column of light behind the handle.
 line(0,1,0,h-1,1.15,'#183b64');
 for(let i=3;i<h-1;i+=5.5)dot(0,i,.64,'#3e6ba2');
 const palette=['#2b65ff','#398aff','#46cfff','#93efff','#f3ffff'];
 const sparkle=(x,y,r,p,alpha)=>{
  if(alpha<.012)return;
  g.globalAlpha=min(1,alpha);dot(x,y,r,palette[p]);
  if(p===4&&r>.87){g.globalAlpha*=.25;dot(x,y,r*2.15,'#53e4ff')}
 };
 g.globalCompositeOperation='lighter';
 // The arc between consecutive scroll positions persists for only a fraction of a second.
 if(trail.length>1){
  const n=trail.length-1,headroom=min(h*.43,103*strength+16);
  for(let j=0;j<2;j++){
   let edge=j?hi:lo;
   let end=edge;
   for(let i=1;i<=n;i++){
    const y=edge+trail[i];
    end=j?max(y,end):min(y,end);
   }
   const len=min(headroom,Math.abs(end-edge));
   if(len<.15)continue;
   const side=j?1:-1;
   let alive=1;
   for(let i=1;i<=n;i++)if(Math.abs(trail[i])>.5){alive=1-(i-1)/n;break}
   const extent=len*alive,alpha=alive*min(1,len/18);
   const v=edge+side*extent;
   g.globalAlpha=alpha*.58;
   line(0,edge,0,v,1.25,gradient(edge,v,['#bbefff','#277aff','#173bff00']),5,'#168aff');
   const count=178*strength;
   for(let k=0;k<count;k++){
    const u=rand(725+k),f=(rand(k+27)-side*phase*(.0028+.003*u)%1+1)%1,a=f*(2-f),p=rand(980+k);
    const y=edge+side*extent*f;
    const spread=(1.8+10*a)*widthScale;
    const swirl=Math.sin(f*7.7+phase*.06+u*1.6);
    const x=(.35*swirl+(.52-p)*1.8)*spread;
    sparkle(x,y,.23+.77*u,Math.floor(rand(k+228)*4.35),alpha*(1-f)**1.35*(.42+.58*u))
   }
  }
 }
 g.globalAlpha=1;
 const start=lo+3,stop=hi-3,body=max(1,stop-start);
 flare(0,mid,10*widthScale,'13,68,227',.27,body/(15*widthScale));
 line(0,start,0,stop,2.4+bright*3,gradient(start,stop,['#1169df','#154cd9','#285bf9','#125fd7']),5*strength,'#0646ff');
 line(0,start,0,stop,.76,'#58c9ff',2,'#0e99ff');
 // A pair of narrow, counterposed helical streams interweave around the core.
 const revolutions=max(1,Math.round(body/55)),spin=phase*.088;
 for(let j=0;j<2;j++){
  const n=Math.ceil(body*.57);
  for(let i=1;i<n;i++){
   const k=i/n,angle=k*pi*2*revolutions-spin+j*pi;
   const env=Math.sin(pi*k)**.42;
   const x=(3.05+active*1.15)*env*Math.sin(angle)*widthScale;
   const depth=.5+.5*Math.cos(angle);
   sparkle(x,start+body*k,(.39+.32*depth)*min(1,strength+.28),j?2:1,.3+.55*depth)
  }
 }
 const count=Math.floor(min(780,body*1.85*strength));
 for(let i=0;i<count;i++){
  const speed=.4+rand(i+9)*.95;
  const k=(rand(i+772)+phase*speed/body%1+1)%1;
  const env=Math.sin(k*pi)**.48;
  const u=rand(i+790),phaseAtY=k*revolutions*2*pi-spin;
  const x=(Math.sin(phaseAtY+rand(i+9)*2)*.32+(rand(i+709)-.5)*1.55)*(1.2+env*(2+u**3*6))*widthScale;
  const r=rand(i+301);
  const a=(.25+.75*rand(i+11))*(.65+.35*Math.sin(phase*.17+i*17));
  sparkle(x,start+k*body,.28+.69*r,Math.floor(rand(i+204)*4.65),a*(.88+.3*active+bright))
 }
 g.globalAlpha=1;
 for(const [a,f] of [[start,-1],[stop,1]]){
  const e=f===dir?active:0;
  flare(0,a,(10+e*5)*(.6+strength*.4),'7,102,255',.87,1.33);
  flare(0,a,5+2*e,'39,206,255',.81,1.7);
  flare(0,a,11+e*3,'72,175,255',.51,.086);
  dot(0,a,1.45+e*.57,'#edffff')
 }
 g.globalCompositeOperation='source-over'
}
let path=[],phase=0;
const forced=matchMedia('(forced-colors: active)'),listeners=new AbortController();
const options={signal:listeners.signal};
const paused=()=>motion.matches||document.body.classList.contains('paused')||document.hidden;
const scene=()=>['#journal','#projects','#memory-reader','#project-detail','#page'].map($).find(x=>x&&!x.hidden);
function resetFlow(){cancelAnimationFrame(run);run=0;path=[];boost=0;phase=0}
// Sample the last 680 ms by time so the trail also works with sparse wheel events.
function historyLine(now){
 if(path.length<2||paused())return [];
 const life=680;
 while(path.length>1&&path[1].t<now-life)path.shift();
 if(path.length<2)return [];
 let offsets=[0],i=path.length-1;
 for(let j=1;j<=20;j++){
  const t=now-j*life/20;
  while(i>0&&path[i-1].t>=t)i--;
  let v=path[i].v;
  if(i>0){
   const b=path[i],a=path[i-1];
   v=a.v+(b.v-a.v)*clamp((t-a.t)/max(.01,b.t-a.t))
  }
  offsets.push(v-pos)
 }
 return offsets
}
function render(){if(!rail.hidden&&!document.hidden)paint(sheet,height,pos,size,paused()?0:boost,sign,over||!!drag,mobile.matches ? .59 : 1,paused()?0:phase,historyLine(performance.now()))}
function fade(t){
 run=0;if(!scrollBox||rail.hidden||paused())return;
 const dt=max(0,min(60,t-last));boost*=Math.exp(-dt/155);phase+=sign*dt*.145*boost;
 last=t;if(boost<.025)boost=0;render();
 if(boost||path.length>1)run=requestAnimationFrame(fade)
}
function value(){rail.setAttribute('aria-valuenow',String(Math.round(100*clamp(scrollBox.scrollTop/range))))}
function onScroll(){
 if(!scrollBox||!range||rail.hidden)return;
 if(scrollBox.scrollHeight-scrollBox.clientHeight!==range){schedule();return}
 const y=(height-size)*clamp(scrollBox.scrollTop/range),diff=y-pos;
 if(Math.abs(diff)<.01)return;
 pos=y;value();
 if(Math.abs(diff)>.1&&!paused()){
  const now=performance.now();
  if(!path.length||now-path.at(-1).t>42)path.push({t:now-16,v:y-diff});
  path.push({t:now,v:pos});phase+=diff*.26;
  sign=Math.sign(diff);boost=min(1,boost+Math.abs(diff)/32);
  if(!run){last=now;run=requestAnimationFrame(fade)}
 }
 if(!run||paused())render()
}
function cancelDrag(snap=false){
 if(!drag)return;
 const {box,id,old}=drag;drag=null;
 box.style.scrollSnapType=old;rail.classList.remove('drag');
 if(rail.hasPointerCapture(id))rail.releasePointerCapture(id);
 if(snap&&box.classList.contains('section-list')){
  const rows=Array.from(box.children).filter(el=>!el.hidden);
  if(rows.length){const nearest=rows.reduce((a,b)=>Math.abs(a.offsetTop-box.scrollTop)<Math.abs(b.offsetTop-box.scrollTop)?a:b);box.scrollTop=nearest.offsetTop}
 }
 render()
}
function refresh(){
 revision=0;
 const root=scene(),list=root?.querySelector('.section-list');
 const el=root&&(!mobile.matches&&list?list:root),changedBox=scrollBox!==el;
 if(changedBox){cancelDrag();scrollBox?.removeEventListener('scroll',onScroll);scrollBox=el;scrollBox?.addEventListener('scroll',onScroll,{passive:true});over=false;resetFlow()}
 const nextRange=el?el.scrollHeight-el.clientHeight:0,changedRange=nextRange!==range;
 if(changedRange){cancelDrag();resetFlow()}
 range=nextRange;
 if(!el||!el.clientHeight||range<2||el.closest('[hidden]')||forced.matches){
  rail.hidden=true;cancelDrag();resetFlow();return
 }
 const rect=el.getBoundingClientRect(),isList=!!list&&!mobile.matches;
 const inset=isList?0:12;
 const nextHeight=Math.max(1,Math.round(rect.height-inset*2));
 const nextSize=min(nextHeight*.95,max(min(44,nextHeight*.45),nextHeight*el.clientHeight/el.scrollHeight));
 if(nextHeight!==height||nextSize!==size){cancelDrag();resetFlow()}
 const nextPos=(nextHeight-nextSize)*clamp(el.scrollTop/range);
 const changed=rail.hidden||changedBox||changedRange||nextHeight!==height||nextSize!==size||Math.abs(nextPos-pos)>.01||rail.classList.contains('pocket')!==mobile.matches;
 height=nextHeight;size=nextSize;pos=nextPos;
 // Keep the full 30px drag target inside the left gutter, even at 851px.
 const x=isList?rect.left-min(27,rect.left/2):list?rect.left+9:rect.right-(mobile.matches?9:17);
 rail.style.cssText='left:'+(x-15)+'px;top:'+(rect.top+inset)+'px;height:'+height+'px';
 rail.classList.toggle('pocket',mobile.matches);rail.hidden=false;
 rail.setAttribute('aria-controls',el.id);rail.tabIndex=mobile.matches?-1:0;
 if(mobile.matches){if(document.activeElement===rail)rail.blur();rail.setAttribute('aria-hidden','true')}else rail.removeAttribute('aria-hidden');
 value();if(changed)render()
}
function schedule(){if(!document.hidden&&!revision)revision=requestAnimationFrame(refresh)}
const ro=new ResizeObserver(schedule);
document.querySelectorAll('main, .section-list,.section-list-wrap,.section-rail,.memory-reader-inner,.project-detail-inner,#ap,.ap-body,#page,#about,.split-list-screen,.section-toolbar').forEach(e=>ro.observe(e));
const changes=new MutationObserver(records=>{
 // The fallback thumb updates its hidden flag on ordinary scroll events; it does not change geometry.
 if(records.some(record=>!record.target.closest('.section-track')))schedule()
});
changes.observe($('main'),{subtree:true,attributes:true,attributeFilter:['hidden','open'],childList:true});
let wasPaused=paused();
function motionChanged(){
 const nowPaused=paused();if(nowPaused===wasPaused)return;
 wasPaused=nowPaused;resetFlow();render();schedule()
}
const pauseObserver=new MutationObserver(motionChanged);pauseObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
mobile.addEventListener('change',schedule,options);motion.addEventListener('change',motionChanged,options);
window.addEventListener('resize',schedule,options);window.addEventListener('hashchange',schedule,options);
$('#page').addEventListener('animationend',event=>{if(event.target===$('#page'))schedule()},options);
function theme(){
 document.documentElement.toggleAttribute('data-particle-scroll',!forced.matches);
 schedule()
}
forced.addEventListener('change',theme,options);
function dragMove(e){
 if(!drag||drag.id!==e.pointerId)return;
 const t=e.clientY-rail.getBoundingClientRect().top-drag.dy;
 drag.box.scrollTop=clamp(t/(height-size))*range
}
rail.setAttribute('role','scrollbar');rail.setAttribute('aria-label','Прокрутка');rail.setAttribute('aria-orientation','vertical');rail.setAttribute('aria-valuemin','0');rail.setAttribute('aria-valuemax','100');sheet.setAttribute('aria-hidden','true');
rail.onpointerdown=e=>{
 if(e.button||!scrollBox||drag||mobile.matches)return;e.preventDefault();
 const local=e.clientY-rail.getBoundingClientRect().top;
 drag={id:e.pointerId,box:scrollBox,dy:local>=pos&&local<=pos+size?local-pos:size/2,old:scrollBox.style.scrollSnapType};
 rail.setPointerCapture(e.pointerId);rail.classList.add('drag');scrollBox.style.scrollSnapType='none';dragMove(e)
};
rail.onpointermove=dragMove;rail.onpointerup=rail.onpointercancel=rail.onlostpointercapture=()=>cancelDrag(true);
rail.onpointerenter=()=>{over=true;render()};rail.onpointerleave=()=>{over=false;render()};
rail.addEventListener('wheel',e=>{
 if(!scrollBox||e.ctrlKey||!e.deltaY||mobile.matches)return;
 e.preventDefault();const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?scrollBox.clientHeight:1);
 scrollBox.scrollBy({top:dy,behavior:'instant'})
},{passive:false,signal:options.signal});
rail.addEventListener('keydown',e=>{
 if(!scrollBox||mobile.matches||e.ctrlKey||e.altKey||e.metaKey)return;
 const step=scrollBox.classList.contains('section-list')?scrollBox.querySelector(':scope > :not([hidden])')?.getBoundingClientRect().height||40:40;
 const delta={ArrowDown:step,ArrowUp:-step,PageDown:scrollBox.clientHeight,PageUp:-scrollBox.clientHeight,Home:-range,End:range}[e.key];
 if(delta===undefined)return;e.preventDefault();scrollBox.scrollBy({top:delta,behavior:'instant'})
},options);
function visibilityChanged(){if(document.hidden){cancelAnimationFrame(revision);revision=0;cancelDrag();resetFlow()}motionChanged();schedule()}
document.addEventListener('visibilitychange',visibilityChanged,options);
window.addEventListener('pagehide',event=>{
 cancelAnimationFrame(revision);revision=0;cancelDrag();resetFlow();
 if(!event.persisted){ro.disconnect();changes.disconnect();pauseObserver.disconnect();scrollBox?.removeEventListener('scroll',onScroll);listeners.abort()}
},options);
window.addEventListener('pageshow',()=>{motionChanged();schedule()},options);
theme();
})();
