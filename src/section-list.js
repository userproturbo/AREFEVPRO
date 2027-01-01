'use strict';
// Geometry shared by the two approved split-screen lists. Height is measured below the common header.
function sectionGeometry(w,h,memory=false,extra=0){
 const limit=(a,x,b)=>Math.max(a,Math.min(x,b));
 const phone=w<=850,x=phone?Math.max(14,.05*w):w*.0415;
 const left=phone?w-2*x:Math.round(w*.419-x);
 const top=phone?0:Math.round(limit(12,h*.036,40)),tools=phone?48:limit(42,w*.031,66);
 const below=phone?18:limit(13,w*.0145,32),bottom=phone?20:limit(17,h*.053,62);
 const mast=memory?Math.round(limit(41,left*.102,93)):0;
 const usable=Math.max(1,Math.floor(h-top-mast-tools-below-bottom-extra));
 // Fit whole covers, with the gap measured between their outer edges.
 const spacing=memory ? .27 : .18;
 const preferred=memory ? Math.max(116,left*.32) : Math.max(132,left*.365);
 const minimum=memory ? Math.max(116,left*.229) : Math.max(128,left*.267);
 const capacity=Math.floor((usable/minimum+spacing)/(1+spacing));
 const n=limit(1,capacity,usable>=preferred*(4+3*spacing) ? 4 : 3);
 const row=phone ? preferred : limit(minimum,usable/(n+(n-1)*spacing),preferred);
 const gap=row*spacing;
 // Reserve enough room for a compact date and a separate bookmark on narrow screens.
 const photoWidth=Math.min(left-161,Math.max(left*.47,left-207));
 const image=memory ? Math.min(row*1.7,left*.545,photoWidth) : row;
 const panel=row*(memory ? .91 : .81);
 const title=limit(15,Math.min(left*(memory ? .043 : .046),panel*(memory ? .156 : .18)),36);
 const detail=limit(12,Math.min(left*.03,panel*(memory ? .11 : .122)),24);
 const meta=limit(10.5,Math.min(left*(memory ? .021 : .024),panel*.105),20);
 return {phone,x,left,gap,top,tools,below,bottom,n,row,image,panel,title,detail,meta,
  pad:limit(11,left*.035,29),rad:limit(12,left*.027,22),usable,
  view:Math.min(usable,row*n+(n-1)*gap),mast,
  filter:phone?limit(memory?13:14,w*(memory?.036:.04),memory?18:19):limit(memory?13:15,w*(memory?.0117:.0126),memory?25:27)};
}
function createSectionList(root,list,memory=false){
 let layout=null,active=false,lastScroll=0;
 const container=()=>root.clientWidth<=850 ? root : list;
 const getScroll=()=>container().scrollTop;
 const setScroll=position=>{container().scrollTop=position};
 function resize(){
  if(!active||!root.clientWidth||!root.clientHeight)return;
  const wasMobile=layout?.phone;
  // When rows grow, keep the last cover in view if the user reached the end.
  const atEnd=wasMobile===false && list.scrollTop>0 &&
   list.scrollHeight-list.clientHeight-list.scrollTop<=1;
  const query=root.querySelector('.section-query');const extra=query&&!query.hidden?50:0;
  root.style.setProperty('--section-query-extra',extra+'px');
  layout=sectionGeometry(root.clientWidth,root.clientHeight,memory,extra);
  for(const [key,value] of Object.entries(layout))if(typeof value==='number')root.style.setProperty('--section-'+key,value+'px');
  if(wasMobile!==undefined && wasMobile!==layout.phone)setScroll(lastScroll);
  else if(atEnd)list.scrollTop=list.scrollHeight;
 }
 function scrollChanged(){if(active)lastScroll=getScroll()}
 list.addEventListener('scroll',scrollChanged);
 root.addEventListener('scroll',scrollChanged);
 const observer=new ResizeObserver(resize);
 observer.observe(root);
 return {
  resize,getScroll,setScroll,
  show(){active=true;resize()},
  hide(){if(active)lastScroll=getScroll();active=false},
  destroy(){
   active=false;
   observer.disconnect();
   list.removeEventListener('scroll',scrollChanged);
   root.removeEventListener('scroll',scrollChanged);
  }
 };
}

// Decorative glyphs use the same coordinates on both lists. No user text is parsed as HTML.
function sectionGlyph(kind){
 const paths={
  robots:'M12 2V6M5 6H19Q21 6 21 8V18Q21 20 19 20H5Q3 20 3 18V8Q3 6 5 6ZM1 11V15M23 11V15M8 11V13M16 11V13M10 16H14',
  code:'M7 6L1 12L7 18M17 6L23 12L17 18M14 3L10 21',
  Истории:'M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20',
  Фото:'M3 5H21V20H3ZM3 17L9 11L14 16L17 13L21 17M16 9a1.4 1.4 0 1 1-2.8 0a1.4 1.4 0 1 1 2.8 0',
  Мысли:'M3 6H10V13L6 19H3L6 13H3ZM14 6H21V13L17 19H14L17 13H14Z',
  Видео:'M3 6H16V18H3ZM16 10L22 7V17L16 14Z'
 };
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 path.setAttribute('d',paths[kind]||paths.code);svg.append(path);return svg;
}

// Decorative only. No animation loop, per-frame layout or extra hit targets.
function sectionSignals(photo=false){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');
 svg.setAttribute('class',photo?'card-viewfinder':'card-signal');
 svg.setAttribute('aria-hidden','true');
 svg.setAttribute('focusable','false');
 svg.setAttribute('viewBox',photo?'0 0 220 160':'272 174 340 20');
 svg.setAttribute('preserveAspectRatio','none');
 function add(d,style){
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',d);path.setAttribute('class',style);svg.append(path);
 }
 if(photo){
  add('M12 1H198L219 22V148Q219 159 208 159H22L1 138V12Q1 1 12 1Z','card-sweep');
 }else{
  const path='M276 188H466L473 181H578';
  add(path,'card-trail');add(path,'card-spark');
  for(const x of [583,592,601])add('M'+x+' 184l5 -7h4l-5 7z','card-beacon');
 }
 return svg;
}
