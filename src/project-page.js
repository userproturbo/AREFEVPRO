'use strict';

// The detailed project uses the same scroll container and history as the catalog.
function createProjectPage({parent, initialData, motion, backToCatalog, onCardChange}) {
 const ap=parent.querySelector('#ap'),zoomDialog=parent.querySelector('#ap-zoom');
 const $=selector=>ap.querySelector(selector);
 const screenNode=document.querySelector('#ap-screens');let shots=null;
 const names=['Главная','Проекты','Журнал'],tabs=$('.ap-tabs');
 let data=initialData,slide=0,zoomOrigin=null,editor=null,active=false,paused=false,stillsReady=false;
 function element(tag,text){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node}
 function zoom(url,caption,origin){
  zoomOrigin=origin;
  const image=zoomDialog.querySelector('img');image.src=url;image.alt=caption;
  zoomDialog.querySelector('#ap-zoom-title').textContent=caption;
  zoomDialog.showModal();syncWave();
 }
 zoomDialog.querySelector('button').onclick=()=>zoomDialog.close();
 zoomDialog.addEventListener('click',event=>{if(event.target===zoomDialog)zoomDialog.close()});
 zoomDialog.addEventListener('close',()=>{
  if(active&&zoomOrigin?.isConnected)zoomOrigin.focus({preventScroll:true});
  zoomOrigin=null;syncWave();
 });
 function change(n){
  slide=(n+3)%3;
  $('#ap-desktop').src=shots[slide].desktop;$('#ap-desktop').alt=names[slide]+' · Компьютер';
  const phone=(slide+2)%3;$('#ap-mobile').src=shots[phone].mobile;$('#ap-mobile').alt=names[phone]+' · Телефон';
  $('.ap-dial span').replaceChildren(element('b','0'+(slide+1)+' / 03'),names[slide]);
 }
 $('.ap-prev').onclick=()=>change(slide-1);$('.ap-next').onclick=()=>change(slide+1);
 $('.ap-phone').onclick=event=>zoom(shots[(slide+2)%3].mobile,names[(slide+2)%3]+' · Телефон',event.currentTarget);
 $('.ap-laptop').onclick=event=>zoom(shots[slide].desktop,names[slide]+' · Компьютер',event.currentTarget);
 function imageButton(dest,url,caption){
  const button=element('button'),image=element('img');button.type='button';image.loading='lazy';image.src=url;image.alt='';
  button.append(image,element('span',caption));button.onclick=()=>zoom(url,caption,button);dest.append(button);
  return button;
 }
 function drawPage(){
  const name=$('#ap-name');
  if(data.name==='AREFEVPRO')name.replaceChildren('AREFEV',element('b','PRO'));else name.textContent=data.name;
  name.style.fontSize=data.name.length>11?'clamp(32px,4.7vw,100px)':'';
  $('#ap-status').textContent=data.status;$('#ap-intro').textContent=data.lead;
  $('#ap-about').textContent=data.about;$('#ap-inside-copy').textContent=data.inside;
  onCardChange(data);
 }
 function drawStages(){
  const log=$('#ap-log');log.replaceChildren();
  for(const entry of data.stages){const block=element('div');block.append(element('small',entry.tag),element('h3',entry.title),element('p',entry.text));log.append(block)}
 }
 function drawLinks(){
  const links=$('#ap-links');links.replaceChildren();
  for(const link of data.links){
   // Invalid, as-yet-unfinished inputs can be previewed as text; only safe links are clickable.
   const anchor=element('a',link.title);
   try{const url=new URL(link.url);if(/^https?:\/\//i.test(link.url)&&['http:','https:'].includes(url.protocol)&&!url.username&&!url.password){anchor.href=url.href;anchor.target='_blank';anchor.rel='noopener noreferrer'}}catch{}
   links.append(anchor);
  }
 }
 function drawPhotos(){
  const list=$('#ap-photos');
  while(list.children.length>data.photos.length)list.lastElementChild.remove();
  data.photos.forEach((photo,index)=>{
   const button=list.children[index]||imageButton(list,photo.src,photo.title);
   const image=button.querySelector('img');if(image.getAttribute('src')!==photo.src)image.src=photo.src;
   button.querySelector('span').textContent=photo.title;
   button.onclick=()=>zoom(photo.src,photo.title,button);
  });
 }
 function sectionVisibility(){
  $('#ap-files').hidden=!data.links.length&&!data.photos.length;$('#ap-steps').hidden=!data.stages.length;
  ap.querySelectorAll('[data-go]').forEach(button=>button.hidden=$('#ap-'+button.dataset.go).hidden);
  setCurrent();
 }
 function draw(value,part='all'){
  data=value;
  if(part==='all'||part==='page')drawPage();
  if(part==='all'||part==='stages')drawStages();
  if(part==='all'||part==='links')drawLinks();
  if(part==='all'||part==='photos')drawPhotos();
  sectionVisibility();
 }
 function jump(id,smooth=true){
  const section=id==='top'?null:$('#ap-'+id);if(section?.hidden)return;
  const top=section?section.getBoundingClientRect().top-parent.getBoundingClientRect().top+parent.scrollTop-tabs.offsetHeight+1:0;
  parent.scrollTo({top,behavior:smooth&&!motion.matches?'smooth':'instant'});
  setCurrent();
 }
 ap.querySelectorAll('[data-go]').forEach(button=>button.onclick=()=>jump(button.dataset.go));
 function setCurrent(){
  if(!active)return;
  const buttons=[...tabs.querySelectorAll('button:not([hidden])')];let current=buttons[0];
  const top=parent.getBoundingClientRect().top+tabs.offsetHeight+30;
  for(const button of buttons){if($('#ap-'+button.dataset.go).getBoundingClientRect().top<=top)current=button;button.removeAttribute('aria-current')}
  if(parent.scrollTop+parent.clientHeight>parent.scrollHeight-4)current=buttons.at(-1);
  current?.setAttribute('aria-current','location');
 }
 parent.addEventListener('scroll',setCurrent,{passive:true});$('#ap-up').onclick=()=>jump('top');
 for(const link of [$('#ap-back'),$('#ap-return')])link.onclick=event=>{
  if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();backToCatalog();
 };
 // Rendering is the approved prototype's wave, with a single clock owned by this page.
 const cv=$('#ap-wave'),ctx=cv.getContext('2d');let frame=0,t=0,last=null,hasFrame=false;
 function wave(){
  const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h||!ctx)return;
  const mobile=w<=850,d=Math.min(devicePixelRatio,1.5);
  if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d)}
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);ctx.globalCompositeOperation='lighter';
  const gradient=ctx.createLinearGradient(0,0,w,0);
  gradient.addColorStop(0,'#1c5dff00');gradient.addColorStop(mobile?.08:.31,'#195eff00');gradient.addColorStop(.46,'#367aff');gradient.addColorStop(.54,'#5feaff');gradient.addColorStop(.7,'#1757ff');gradient.addColorStop(1,'#6ca3ff');
  ctx.strokeStyle=gradient;ctx.fillStyle=gradient;
  const at=(u,j)=>h*(mobile?.80:.79)+h*(mobile?.035:.061)*Math.sin(u*11+t+.15*j)+h*(mobile?.025:.054)*Math.sin(u*18-1.3*t-.13*j)+(j-7)*h*.0035-(mobile?0:Math.pow(u,6)*h*.48);
  for(let j=0;j<16;j++){
   ctx.globalAlpha=j===6||j===9?.85:.19;ctx.lineWidth=j===6?1.4:.75;ctx.beginPath();
   for(let n=0;n<=250;n++)ctx.lineTo(n*w/250,at(n/250,j));ctx.stroke();
   ctx.globalAlpha=.72;for(let u=(t*12%4)/w;u<1;u+=4/w)ctx.fillRect(u*w,at(u,j),1,1);
  }
  for(let i=1;i<200;i++){
   const u=(i*.618033+t*.005)%1,y=(Math.sin(i*9.7)+1)/2;
   ctx.globalAlpha=.48+.36*Math.sin(i+t*2);ctx.fillRect(u*w,y*h,i%3?1:2,i%3?1:2);
  }
  ctx.globalAlpha=1;hasFrame=true;
 }
 function visible(){
  if(!active||document.hidden||parent.hidden||!ctx)return false;
  const rect=cv.getBoundingClientRect(),box=parent.getBoundingClientRect();return rect.bottom>box.top&&rect.top<box.bottom;
 }
 function canRun(){return visible()&&!motion.matches&&!paused&&!zoomDialog.open&&!editor?.isOpen()}
 function loop(ms){
  frame=0;if(!canRun())return;
  if(last===null)last=ms;
  if(ms-last>=33){t+=Math.min(.06,(ms-last)/1000)*.46;last=ms;wave()}
  frame=requestAnimationFrame(loop);
 }
 function syncWave(redraw=false){
  if(frame){cancelAnimationFrame(frame);frame=0}last=null;
  if(!visible())return;
  if(redraw||!hasFrame)wave();
  if(canRun())frame=requestAnimationFrame(loop);
 }
 const resize=new ResizeObserver(()=>syncWave(true));resize.observe(cv);
 const intersection=new IntersectionObserver(()=>syncWave(),{root:parent});intersection.observe(cv);
 const visibility=()=>syncWave();document.addEventListener('visibilitychange',visibility);motion.addEventListener('change',visibility);
 function show(){
  active=true;ap.hidden=false;parent.classList.add('ap-open');parent.querySelector('.project-detail-inner').hidden=true;
  parent.setAttribute('aria-labelledby','ap-name');
  if(!stillsReady){shots=JSON.parse(screenNode.textContent);shots.forEach((shot,index)=>imageButton($('#ap-stills'),shot.desktop,names[index]));stillsReady=true}
  change(0);parent.scrollTop=0;$('#ap-name').focus({preventScroll:true});setCurrent();syncWave(true);
 }
 function hide(){
  active=false;editor?.suspend();ap.hidden=true;parent.classList.remove('ap-open');parent.querySelector('.project-detail-inner').hidden=false;
  parent.setAttribute('aria-labelledby','project-detail-title');if(zoomDialog.open)zoomDialog.close();syncWave();
 }
 function closeTop(){
  if(zoomDialog.open){zoomDialog.close();return true}
  return editor?.closeTop()||false;
 }
 function destroy(){
  active=false;syncWave();resize.disconnect();intersection.disconnect();parent.removeEventListener('scroll',setCurrent);
  document.removeEventListener('visibilitychange',visibility);motion.removeEventListener('change',visibility);editor?.destroy();
 }
 draw(data);
 const view={draw,jump,show,hide,closeTop,getData:()=>data,isActive:()=>active,setPaused(on){paused=on;syncWave()},syncWave,destroy};
 if(typeof createProjectEditor==='function')editor=createProjectEditor(view);
 return view;
}
