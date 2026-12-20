'use strict';
// Geometry shared by the two approved split-screen lists. Height is measured below the common header.
function sectionGeometry(w,h,memory=false,extra=0){
 const limit=(a,x,b)=>Math.max(a,Math.min(x,b));
 const phone=w<=850,x=phone?Math.max(14,.05*w):w*.0415;
 const left=phone?w-2*x:Math.round(w*.419-x),gap=phone?14:Math.round(limit(12,w*.0102,24));
 const top=phone?0:Math.round(limit(12,h*.036,40)),tools=phone?48:limit(42,w*.031,66);
 const below=phone?18:limit(13,w*.0145,32),bottom=phone?20:limit(17,h*.053,62);
 const mast=memory?Math.round(limit(41,left*.102,93)):0;
 const usable=Math.max(1,Math.floor(h-top-mast-tools-below-bottom-extra)),minH=limit(130,left*(memory?.247:.268),265);
 const n=limit(1,Math.floor((usable+gap)/(minH+gap)),4);
 const firstScreen=(h-extra-mast-Math.min((memory?.755:.61)*w,memory?480:360)-tools-below-2*gap-12)/3;
 const row=phone?limit(Math.max(memory?118:128,Math.min(left*(memory?.33:.38),200)),firstScreen,Math.max(148,Math.min(left*.445,230))):Math.max(100,Math.min((usable-(n-1)*gap)/n,limit(147,left*.372,305)));
 const image=Math.round(Math.min(left*((w<370||memory)?.37:w<=430?.407:.373),row*1.275));
 return {phone,x,left,gap,top,tools,below,bottom,n,row,image,title:limit(16,left*(memory?.043:.044),34),detail:limit(13,left*.0285,23),meta:limit(11.5,left*.023,19),pad:limit(11,left*.035,29),rad:limit(12,left*.027,22),usable,view:Math.min(usable,row*n+(n-1)*gap),mast,filter:phone?limit(memory?13:14,w*(memory?.036:.04),memory?18:19):limit(memory?13:15,w*(memory?.0117:.0126),memory?25:27)};
}
function createSectionList(root,list,memory=false){
 const track=root.querySelector('.section-track'),thumb=track.querySelector('.section-thumb');
 let layout=null,drag=null,active=false,lastScroll=0;
 const mobile=()=>root.clientWidth<=850;
 const getScroll=()=>mobile()?root.scrollTop:list.scrollTop;
 const setScroll=position=>{if(mobile())root.scrollTop=position;else list.scrollTop=position;updateTrack()};
 function updateTrack(){
  const h=list.clientHeight,max=list.scrollHeight-h;
  track.hidden=!active||!layout||layout.phone||max<2||!h;
  if(track.hidden)return;
  const ratio=h/list.scrollHeight;
  thumb.style.height=ratio*h+'px';thumb.style.transform='translateY('+Math.max(0,list.scrollTop*ratio)+'px)';
 }
 function resize(){
  if(!active||!root.clientWidth||!root.clientHeight)return;
  const wasMobile=layout?.phone,scroll=wasMobile!==undefined&&wasMobile!==mobile()?lastScroll:getScroll();
  const query=root.querySelector('.section-query');const extra=query&&!query.hidden?50:0;
  root.style.setProperty('--section-query-extra',extra+'px');
  layout=sectionGeometry(root.clientWidth,root.clientHeight,memory,extra);
  for(const [key,value] of Object.entries(layout))if(typeof value==='number')root.style.setProperty('--section-'+key,value+'px');
  if(wasMobile!==undefined&&wasMobile!==layout.phone)setScroll(scroll);
  updateTrack();
 }
 function scrollChanged(){if(active){lastScroll=getScroll();updateTrack()}}
 function dragTo(event){const rect=track.getBoundingClientRect();list.scrollTop=(event.clientY-rect.top-drag)*list.scrollHeight/rect.height}
 track.addEventListener('pointerdown',event=>{track.setPointerCapture(event.pointerId);list.style.scrollSnapType='none';const rect=thumb.getBoundingClientRect();drag=event.target===thumb?event.clientY-rect.top:rect.height/2;dragTo(event)});
 track.addEventListener('pointermove',event=>{if(drag!==null)dragTo(event)});
 track.addEventListener('lostpointercapture',()=>{drag=null;list.style.scrollSnapType='';const rows=Array.from(list.children).filter(el=>!el.hidden);if(rows.length){const nearest=rows.reduce((a,b)=>Math.abs(a.offsetTop-list.scrollTop)<Math.abs(b.offsetTop-list.scrollTop)?a:b);list.scrollTop=nearest.offsetTop}updateTrack()});
 list.addEventListener('scroll',scrollChanged);root.addEventListener('scroll',scrollChanged);
 const observer=new ResizeObserver(resize);observer.observe(root);
 const listObserver=new ResizeObserver(updateTrack);listObserver.observe(list);
 return {resize,updateTrack,getScroll,setScroll,show(){active=true;resize()},hide(){if(active)lastScroll=getScroll();active=false;updateTrack()},destroy(){active=false;observer.disconnect();listObserver.disconnect();list.removeEventListener('scroll',scrollChanged);root.removeEventListener('scroll',scrollChanged)}};
}
