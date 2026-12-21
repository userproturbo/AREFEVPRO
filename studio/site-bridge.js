'use strict';
(()=>{
 const config=JSON.parse(document.querySelector('#local-studio-config').textContent),navigation=createStudioNavigation(config),author=config.mode==='author';
 const $=selector=>document.querySelector(selector);const make=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node};
 document.body.classList.add('local-studio');
 const anchor=make('div');anchor.id='owner-menu-anchor';const button=make('button','ОА');button.type='button';button.id='owner-menu-button';button.setAttribute('aria-label','Меню владельца');button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','owner-menu-panel');
 const panel=make('div');panel.id='owner-menu-panel';panel.hidden=true;panel.setAttribute('aria-label','Меню владельца');
 const label=make('strong','Олег Арефьев'),subtitle=make('small','Локальный режим'),links=make('div'),status=make('div');status.id='owner-menu-status';status.setAttribute('role','status');panel.append(label,subtitle,links,status);anchor.append(button,panel);$('.controls').insertBefore(anchor,$('#menu'));
 function link(text,href,id){const a=make('a',text);a.href=href;if(id)a.id=id;return a}
 function ordinary(e){return !e.button&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&!e.defaultPrevented}
 let pending=false,flowCleanup=null;
 function close(focus=true){panel.hidden=true;button.setAttribute('aria-expanded','false');if(focus)button.focus({preventScroll:true})}
 function fill(){
  const route=navigation.current(),back=author?(navigation.hasReturn?navigation.returnRoute:route):route;
  links.replaceChildren();const studio=link(author?'В Studio':'Открыть Studio',navigation.studio(back),'owner-studio-link');studio.addEventListener('click',openStudio);links.append(studio);
  if(author){links.append(link('Открыть на сайте',navigation.site(route)));return}
  if(route==='#projects/arefevpro')links.append(link('Редактировать проект',navigation.author(route,'project',route),'owner-project-link'));
  if(route==='#journal'||route.startsWith('#journal/'))links.append(link('Новая запись',navigation.author('#journal','journal',route),'owner-journal-link'));
 }
 function open(){fill();status.textContent='';panel.hidden=false;button.setAttribute('aria-expanded','true');links.querySelector('a')?.focus({preventScroll:true})}
 button.onclick=()=>panel.hidden?open():close();
 document.addEventListener('pointerdown',event=>{if(!panel.hidden&&!anchor.contains(event.target))close()},true);
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){event.preventDefault();event.stopImmediatePropagation();close()}},true);
 window.addEventListener('hashchange',()=>{if(!panel.hidden)fill()});window.addEventListener('popstate',()=>{if(!panel.hidden)fill()});
 async function openStudio(event){
  if(!ordinary(event))return;event.preventDefault();if(pending)return;pending=true;status.textContent='';
  const original=event.currentTarget.href,route=navigation.current();
  try{
   const response=await fetch(config.author+'/__studio-health',{cache:'no-store',signal:AbortSignal.timeout(1100)});if(!response.ok)throw Error('offline');
  }catch{pending=false;status.textContent='Studio недоступна. Проверьте запуск и нажмите «Открыть Studio» ещё раз.';return}
  const animated=!author&&!route&&!navigation.current()&&!document.body.classList.contains('paused')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  close(false);
  if(animated){const destination=navigation.studio('',true);outgoing(destination)}else{pending=false;location.assign(original)}
 }
 function outgoing(destination){
  const main=$('main'),portrait=$('#portrait-canvas'),overlay=make('canvas');overlay.id='studio-flow-out';overlay.setAttribute('aria-hidden','true');let frame=0,timer=0,done=false;
  const opacity=portrait.style.opacity;
  function cleanup(){cancelAnimationFrame(frame);clearTimeout(timer);overlay.remove();portrait.style.opacity=opacity;flowCleanup=null;pending=false}
  function finish(){if(done)return;done=true;cleanup();const skip=document.body.classList.contains('paused')||matchMedia('(prefers-reduced-motion: reduce)').matches;location.assign(skip?navigation.studio(''):destination)}
  flowCleanup=cleanup;
  try{
   const rect=main.getBoundingClientRect(),width=rect.width,height=rect.height;if(!width||!height){finish();return}
   const sample=make('canvas');sample.width=Math.max(80,Math.round(width/5));sample.height=Math.max(80,Math.round(height/5));const sc=sample.getContext('2d',{willReadFrequently:true});sc.drawImage(portrait,0,0,sample.width,sample.height);
   const bitmap=sc.getImageData(0,0,sample.width,sample.height).data,points=[];const step=Math.max(2,Math.round(sample.width/135));
   for(let y=0;y<sample.height;y+=step)for(let x=0;x<sample.width;x+=step){const j=(y*sample.width+x)*4;if(bitmap[j+2]<65||bitmap[j]+bitmap[j+1]+bitmap[j+2]<115)continue;points.push({x:x*width/sample.width,y:y*height/sample.height,color:`rgb(${bitmap[j]},${bitmap[j+1]},${bitmap[j+2]})`,size:.7+Math.random()*1.8,dy:(Math.random()-.5)*height*.33})}
   const ratio=Math.min(2,devicePixelRatio||1);overlay.width=Math.round(width*ratio);overlay.height=Math.round(height*ratio);const ctx=overlay.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);main.append(overlay);let start=null;
   function draw(ms){if(start===null)start=ms;const t=Math.min(1,(ms-start)/300);if(t>=1||document.body.classList.contains('paused')||matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return}const f=t*t*(3-2*t);portrait.style.opacity=String(1-f);ctx.clearRect(0,0,width,height);ctx.globalCompositeOperation='lighter';
    for(const p of points){ctx.globalAlpha=(1-t)*Math.min(1,t*5);ctx.fillStyle=p.color;ctx.fillRect(p.x+(width-p.x+30)*f,p.y+p.dy*f,p.size,p.size)}frame=requestAnimationFrame(draw)
   }
   timer=setTimeout(finish,355);frame=requestAnimationFrame(draw);
  }catch{finish()}
 }
 window.addEventListener('pagehide',()=>flowCleanup?.());window.addEventListener('pageshow',event=>{if(event.persisted){flowCleanup?.();pending=false;fill()}});
 if(author)authorIntegration();
 function authorIntegration(){
  const projectDialog=$('#studio'),journalDialog=$('#memory-editor'),journalForm=$('#memory-new-post');
  function guardBusy(event,dialog){if(dialog.getAttribute('aria-busy')==='true'||dialog.querySelector('button[type="submit"]:disabled')){event.preventDefault()}}
  function editorLinks(dialog,where,route){
   const group=make('div');group.className='studio-editor-links';
   const back=link('В Studio',navigation.studio((navigation.hasReturn?navigation.returnRoute:route)));const published=link('Открыть на сайте',navigation.site(route));
   back.addEventListener('click',e=>guardBusy(e,dialog));published.addEventListener('click',e=>guardBusy(e,dialog));group.append(back,published,make('p','Сохранение локальное. На сайте — опубликованная версия.'));where.prepend(group);
  }
  editorLinks(projectDialog,projectDialog.querySelector('.std-foot'),'#projects/arefevpro');editorLinks(journalDialog,journalForm,'#journal');
  let journalDirty=false;
  function guard(event){if(journalDirty){event.preventDefault();event.returnValue=''}}
  journalForm.addEventListener('input',()=>{journalDirty=true});journalForm.addEventListener('change',()=>{journalDirty=true});journalForm.addEventListener('reset',()=>{journalDirty=false});window.addEventListener('beforeunload',guard);
  // Auto-open intent is valid only for the corresponding route, consumed once before waiting.
  const intent=new URLSearchParams(location.search).get('studioAction');navigation.remove('studioAction');
  const selector=intent==='project'&&location.hash==='#projects/arefevpro'?'#ap-edit':intent==='journal'&&location.hash==='#journal'?'#memory-new':null;
  if(selector){
   const originRoute=location.hash;let observer,timeout;
   const stop=()=>{observer?.disconnect();clearTimeout(timeout)};
   const ready=()=>{if(location.hash!==originRoute){stop();return}const target=$(selector);if(target&&!target.disabled&&!target.closest('[hidden]')){stop();if(!document.querySelector('dialog[open]'))target.click()}};
   observer=new MutationObserver(ready);observer.observe(document.body,{subtree:true,attributes:true,childList:true,attributeFilter:['disabled','hidden']});timeout=setTimeout(stop,15000);window.addEventListener('pagehide',stop,{once:true});ready();
  }
 }
})();
