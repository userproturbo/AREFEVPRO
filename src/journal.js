'use strict';

// Feed, reader, shared filters and the V5 orbit. Local drafts are injected only in editor mode.
function createJournal({audio,bands,motion,openEntry,backToJournal,togglePause,onSoundStatus}) {
 const root=document.querySelector('#journal'),reader=document.querySelector('#memory-reader');
 const $=selector=>root.querySelector(selector),$$=selector=>Array.from(root.querySelectorAll(selector));
 const hero=$('.memory-hero'),canvas=$('#memory-canvas'),title=$('#memory-title'),search=$('#memory-search'),feed=$('#memory-feed');
 const archive=$('#memory-archive'),topic=$('#memory-topic'),month=$('#memory-month'),date=$('#memory-day'),detail=reader.querySelector('#memory-detail');
 const media=JSON.parse(document.querySelector('#memory-media-data').textContent);
 const examples=JSON.parse(document.querySelector('#memory-data').textContent).map(record=>{const pics=record.files.map(file=>file.replace(/\.webp$/,''));return {...record,pics,files:pics.map(name=>media[name])}});
 const formats=['Все','Истории','Фото','Видео','Мысли'],kinds={Истории:'История',Фото:'Фото',Видео:'Видео',Мысли:'Мысль'};
 const favoriteKey='arefevpro.journal.favorites.v1',defaultFilters=()=>({kind:'Все',saved:false,period:'',tag:'',query:'',searchOpen:false,scroll:0,selected:null,rowIndex:0});
 let records=[...examples],filter=defaultFilters(),marked=new Set(),editor=null;
 let active=false,inView=false,paused=false,currentId=null,current=null,photoIndex=0,generation=0,timer=0,hover='';
 let videoPlaying=false,resumeAudio=false,feedUrls=new Map(),readerUrls=[],readerImagePending=null;
 const normalize=value=>String(value??'').trim().toLocaleLowerCase('ru');
 const fmt=(value,options)=>new Date(value+'T00:00:00Z').toLocaleDateString('ru-RU',{...options,timeZone:'UTC'});
 const day=value=>fmt(value,{day:'numeric',month:'long',year:'numeric'}).replace(' г.','');
 const monthName=value=>fmt(value+'-01',{month:'long',year:'numeric'});
 const layout=createSectionList(root,feed,true);
 const tip=$('#memory-tip');
 function placeCaption({left,top,width,height}){
  Object.assign(tip.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
  tip.hidden=false
 }
 const orbit=createMemoryOrbitController(canvas,media,audio,bands,motion,()=>{$('#memory-scene-failure').hidden=false},placeCaption);
 const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node};
 const bookmark='<svg aria-hidden="true" class="memory-icon" viewBox="0 0 24 24"><path d="M5 21V3H19V21L12 16Z"/></svg>';
 try {const stored=JSON.parse(localStorage.getItem(favoriteKey)||'[]');if(Array.isArray(stored))marked=new Set(stored.filter(id=>typeof id==='string'))}catch{}
 function notify(message){const toast=$('#memory-toast');clearTimeout(timer);toast.textContent=message;toast.hidden=false;timer=setTimeout(()=>toast.hidden=true,4000);if(!reader.hidden){const status=reader.querySelector('#memory-reader-status');if(status)status.textContent=message}}
 function saveMarks(){try{localStorage.setItem(favoriteKey,JSON.stringify([...marked]))}catch{notify('Избранное доступно до закрытия страницы')}}
 function mediaSource(file,urls){if(typeof file==='string')return file;const url=URL.createObjectURL(file);urls.push(url);return url}
 function release(urls){for(const url of urls)URL.revokeObjectURL(url);urls.length=0}
 function feedImage(file,image){if(typeof file==='string'){image.src=file;return}let item=feedUrls.get(file);if(!item){item={url:URL.createObjectURL(file),pending:null};feedUrls.set(file,item)}image.src=item.url;item.pending=image.decode().catch(()=>{})}
 function releaseFeed(){for(const item of feedUrls.values())Promise.resolve(item.pending).then(()=>URL.revokeObjectURL(item.url));feedUrls.clear()}
 function releaseReader(){const urls=readerUrls.splice(0),pending=readerImagePending;readerImagePending=null;if(pending)pending.then(()=>release(urls));else release(urls)}
 function selectRecord(id){return records.find(record=>record.id===id)}
 function owner(name){return examples.find(record=>record.pics.includes(name))}
 function sorted(){return [...records].sort((a,b)=>b.date.localeCompare(a.date)||(b.created||0)-(a.created||0))}
 function matches(record){return (filter.kind==='Все'||record.type===filter.kind)&&(!filter.saved||marked.has(record.id))&&record.date.startsWith(filter.period)&&(!filter.tag||record.tag===filter.tag)&&normalize([record.title,record.text,record.tag,record.short].join(' ')).includes(normalize(filter.query))}
 function entryNode(record){
  const entry=element('article','memory-entry');entry.dataset.id=record.id;
  const card=element('a','memory-card section-card');card.href='#journal/'+encodeURIComponent(record.id);card.dataset.action='open';card.setAttribute('aria-label',record.title);
  const cover=element('div','section-cover'),file=record.files[0];
  if(file&&record.type!=='Видео'){const image=element('img',record.id==='alps'?'mountain':'');image.alt=record.alt?.[0]||record.title;feedImage(file,image);cover.append(image)}
  else if(record.type==='Видео'){
   cover.classList.add('memory-video-cover');
   cover.innerHTML='<svg class="memory-play" aria-hidden="true" viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="#061c4288"/><path d="M19 14L34 24L19 34Z" stroke-linejoin="round"/></svg>';
  }
  else{cover.classList.add('quote');cover.textContent='“';cover.setAttribute('aria-hidden','true')}
  const copy=element('div','section-copy'),meta=element('div','section-meta');const kind=element('b','',kinds[record.type]);kind.prepend(sectionGlyph(record.type));meta.append(kind);const time=element('time','memory-date',day(record.date));time.dateTime=record.date;time.dataset.compact=record.date.slice(2).split('-').reverse().join('.');const span=element('span');span.append(time);meta.append(span);
  const name=element('strong','section-name',record.title),description=element('p','section-description',record.short||record.text);copy.append(meta,name,description,sectionSignals());card.append(cover,copy);
  cover.append(sectionSignals(true));
  const mark=element('button','memory-mark');mark.dataset.action='save';mark.setAttribute('aria-pressed',String(marked.has(record.id)));mark.setAttribute('aria-label',(marked.has(record.id)?'Убрать из избранного':'В избранное')+' — '+record.title);mark.innerHTML=bookmark;entry.append(card,mark);
  const select=()=>{filter.selected=record.id;orbit.setPicked(record.user?[]:record.pics?.slice(0,1)||[])};
  card.addEventListener('focus',select);card.addEventListener('pointerenter',select);card.addEventListener('pointerleave',()=>orbit.setPicked([]));card.addEventListener('blur',()=>orbit.setPicked([]));
  return entry;
 }
 function render(reset=false){
  $('#memory-saved').setAttribute('aria-pressed',String(filter.saved));$('#memory-dates').setAttribute('aria-pressed',String(!!(filter.period||filter.tag)));
  for(const button of $$('#memory-kinds button'))button.setAttribute('aria-pressed',String(button.dataset.kind===filter.kind));
  $('#memory-query').hidden=!filter.searchOpen;layout.resize();$('#memory-find').setAttribute('aria-expanded',String(filter.searchOpen));if(search.value!==filter.query)search.value=filter.query;
  feed.replaceChildren();orbit.setPicked([]);
  const shown=sorted().filter(matches);for(const record of shown)feed.append(entryNode(record));
  feed.hidden=!shown.length;$('#memory-empty').hidden=!!shown.length;$('#memory-empty p').textContent=filter.kind==='Видео'?'Видео пока нет':filter.saved?'Избранных записей не найдено':'Записей не найдено';$('#memory-counter').textContent='Найдено записей — '+shown.length;
  if(reset&&active)layout.setScroll(root.clientWidth<=850?root.querySelector('.memory-content').offsetTop:0);
 }
 function resetFilters(){filter=defaultFilters();render(true)}
 function toggleSearch(on){filter.searchOpen=on;if(!on)filter.query='';render(true);(on?search:$('#memory-find')).focus({preventScroll:true})}
 $('#memory-kinds').append(...formats.map(kind=>{const button=element('button','',kind);button.dataset.kind=kind;button.setAttribute('aria-pressed',String(kind==='Все'));return button}));
 $('#memory-kinds').onclick=event=>{const button=event.target.closest('button[data-kind]');if(button){filter.kind=button.dataset.kind;render(true)}};
 $('#memory-saved').onclick=()=>{filter.saved=!filter.saved;render(true)};$('#memory-find').onclick=()=>toggleSearch(!filter.searchOpen);$('#memory-cancel').onclick=()=>toggleSearch(false);search.oninput=()=>{filter.query=search.value;render(true)};
 $('#memory-empty button').onclick=()=>{resetFilters();$('#memory-kinds button').focus({preventScroll:true})};
 const recordLink=id=>Array.from(feed.querySelectorAll('.memory-entry')).find(el=>el.dataset.id===id)?.querySelector('.memory-card');
 feed.onclick=event=>{
  const target=event.target.closest('button,a');if(!target)return;const entry=target.closest('.memory-entry'),record=entry&&selectRecord(entry.dataset.id);if(!record)return;
  if(target.dataset.action==='open'){
   if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();filter.selected=record.id;filter.scroll=layout.getScroll();openEntry(record.id,0);
  }else if(target.dataset.action==='save'){
   const index=Array.from(feed.children).indexOf(entry),scroll=layout.getScroll();if(marked.has(record.id))marked.delete(record.id);else marked.add(record.id);saveMarks();render();layout.setScroll(scroll);const item=Array.from(feed.children).find(el=>el.dataset.id===record.id)||feed.children[Math.min(index,feed.children.length-1)];(item?.querySelector('.memory-mark')||$('#memory-saved')).focus({preventScroll:true});
  }
 };
 function cleanHover(){hover='';orbit.setHover('');canvas.style.cursor='';tip.hidden=true;$$('.memory-entry.over').forEach(el=>el.classList.remove('over'))}
 function syncActivity(){const visible=active&&inView&&!root.querySelector('dialog[open]');orbit.setActive(active,visible);if(!visible)cleanHover()}
 function refreshVisibility(){const bounds=hero.getBoundingClientRect(),viewport=root.getBoundingClientRect();inView=active&&bounds.bottom>viewport.top&&bounds.top<viewport.bottom;syncActivity()}
 const observer=new IntersectionObserver(refreshVisibility,{root});observer.observe(hero);
 canvas.onpointerleave=canvas.onpointercancel=cleanHover;
 canvas.onpointermove=event=>{
  if(event.pointerType==='touch'||!active)return;
  const name=orbit.hit(event);
  if(name===hover)return;
  const record=owner(name);
  if(!record){cleanHover();return}
  $$('.memory-entry.over').forEach(el=>el.classList.remove('over'));
  hover=name;
  tip.querySelector('strong').textContent=record.title;
  const time=tip.querySelector('time');time.dateTime=record.date;time.textContent=day(record.date);
  orbit.setHover(name);canvas.style.cursor='pointer';
  recordLink(record.id)?.closest('.memory-entry').classList.add('over')
 };
 canvas.onclick=event=>{const name=orbit.hit(event),record=owner(name);if(record){filter.selected=record.id;filter.scroll=layout.getScroll();cleanHover();openEntry(record.id,record.pics.indexOf(name))}};
 function setPaused(on){paused=on;orbit.setPaused(on)}
 function showDialog(dialog){if(!dialog.open){dialog.showModal();dialog.scrollTop=0;syncActivity()}}
 function configureDialog(dialog){dialog.querySelector('.memory-dismiss').onclick=()=>dialog.close();dialog.addEventListener('close',syncActivity);dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close()});dialog.onclick=event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close()}}}
 configureDialog(archive);
 function options(select,values,empty,label){select.replaceChildren(new Option(empty,''),...values.map(value=>new Option(label(value),value)))}
 function calendarDays(selected=''){const values=[...new Set(sorted().map(record=>record.date).filter(value=>value.startsWith(month.value)))];options(date,month.value?values:[],'Все дни',day);date.value=selected;$('#memory-date-label').hidden=!month.value}
 function calendar(){const months=[...new Set(sorted().map(record=>record.date.slice(0,7)))],tags=[...new Set(records.map(record=>record.tag))].sort((a,b)=>a.localeCompare(b,'ru'));options(month,months,'Все месяцы',monthName);options(topic,tags,'Все темы',value=>value);month.value=filter.period.slice(0,7);topic.value=filter.tag;calendarDays(filter.period.length===10?filter.period:'');showDialog(archive)}
 $('#memory-dates').onclick=calendar;month.onchange=()=>calendarDays();$('#memory-clear-date').onclick=()=>{month.value='';topic.value='';calendarDays();filter.period='';filter.tag='';archive.close();render(true);$('#memory-dates').focus()};
 $('#memory-apply-date').onclick=()=>{filter.period=date.value||month.value;filter.tag=topic.value;archive.close();render(true);$('#memory-dates').focus()};
 function getState(){const index=Array.from(feed.children).findIndex(el=>el.dataset.id===filter.selected);if(index>=0)filter.rowIndex=index;return {...filter,scroll:active?layout.getScroll():filter.scroll}}
 function hideFeed(){if(active)filter.scroll=layout.getScroll();active=false;root.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());syncActivity();layout.hide();root.classList.add('memory-inactive');root.hidden=true;if(feedUrls.size){feed.replaceChildren();releaseFeed()}}
 function finishVideo(){if(!videoPlaying)return;videoPlaying=false;const resume=resumeAudio;resumeAudio=false;onSoundStatus();if(resume)audio.play().catch(()=>notify('Для продолжения музыки нажмите «Включить звук»'))}
 function stopReader(){const video=detail.querySelector('video');if(video){video.onplay=video.onpause=video.onended=video.onerror=null;video.pause();video.removeAttribute('src');video.load()}finishVideo();detail.replaceChildren();releaseReader();reader.hidden=true;currentId=null;current=null;generation++}
 function showFeed(restore=false,state=null){
  stopReader();if(restore||state)filter={...defaultFilters(),...state};render();root.hidden=false;root.classList.remove('memory-inactive');active=true;layout.show();layout.setScroll(filter.scroll);refreshVisibility();
  const chosen=filter.selected&&recordLink(filter.selected),entries=Array.from(feed.querySelectorAll('.memory-card')),card=chosen||entries[Math.min(filter.rowIndex||0,entries.length-1)];const focus=(restore||state?.selected)&&card||title;focus.focus({preventScroll:true});if(focus===card&&card!==chosen)card.scrollIntoView({block:'nearest'});
 }
 function displayPhoto(delta){if(!current||!current.files.length)return;photoIndex=(photoIndex+delta+current.files.length)%current.files.length;releaseReader();const img=detail.querySelector('img');img.src=mediaSource(current.files[photoIndex],readerUrls);if(readerUrls.length)readerImagePending=img.decode().catch(()=>{});img.alt=current.alt?.[photoIndex]||current.title;const counter=detail.querySelector('.memory-position');if(counter)counter.textContent=(photoIndex+1)+' / '+current.files.length;const caption=detail.querySelector('.memory-caption');if(caption)caption.textContent=current.alt?.[photoIndex]||''}
 function readerHeading(text){const heading=element('h2','',text);heading.id='memory-reader-title';heading.tabIndex=-1;return heading}
 function showRecord(record,startPhoto){
  current=record;photoIndex=Math.max(0,Math.min(record.files.length-1,Number.isInteger(startPhoto)?startPhoto:0));const photo=record.files.length>0,video=record.type==='Видео',multi=photo&&record.files.length>1;
  if(photo){const viewer=element('div','memory-viewer');if(video){const player=element('video');player.controls=true;player.playsInline=true;player.preload='metadata';player.setAttribute('aria-label',record.title);viewer.append(player)}else{viewer.append(element('img'));if(multi){const prev=element('button','memory-round memory-prev','‹'),next=element('button','memory-round memory-next','›'),position=element('span','memory-position');prev.setAttribute('aria-label','Предыдущее фото');next.setAttribute('aria-label','Следующее фото');position.setAttribute('aria-live','polite');prev.onclick=()=>displayPhoto(-1);next.onclick=()=>displayPhoto(1);viewer.append(prev,next,position)}}detail.append(viewer);if(!video)detail.append(element('p','memory-caption'))}
  const body=element('div','memory-reader-body'),heading=readerHeading(record.title);body.append(element('div','memory-meta',day(record.date)+' · '+record.tag+' · '+kinds[record.type]),heading);
  for(const text of record.text.split(/\n\s*\n/).filter(Boolean))body.append(element('p','',text));body.append(element('p','memory-hint',record.user?'Локальная запись':'Демонстрационная запись · иллюстрации для примера'));
  const status=element('p');status.id='memory-reader-status';status.setAttribute('role','status');body.append(status);detail.append(body);
  if(photo&&!video)displayPhoto(0);
  const player=detail.querySelector('video');if(player){player.src=mediaSource(record.files[0],readerUrls);player.onplay=()=>{if(!videoPlaying){videoPlaying=true;resumeAudio=!audio.paused;if(resumeAudio)audio.pause();onSoundStatus()}};player.onpause=player.onended=finishVideo;player.onerror=()=>{notify('Формат видео не поддерживается браузером');finishVideo()}}
  if(record.user&&editor)editor.renderDelete(body,record);heading.focus({preventScroll:true});
 }
 async function showEntry(id,startPhoto=0){
  hideFeed();stopReader();reader.hidden=false;reader.scrollTop=0;currentId=id;const token=++generation;let record=selectRecord(id);
  if(!record&&editor){const body=element('div','memory-reader-body');body.append(readerHeading('Загрузка записи'));detail.append(body);await editor.ready;if(token!==generation)return;detail.replaceChildren();record=selectRecord(id)}
  if(record)showRecord(record,startPhoto);else{const body=element('div','memory-reader-body'),heading=readerHeading('Запись не найдена');body.append(heading,element('p','','Вернитесь к журналу, чтобы выбрать другую запись.'));detail.append(body);heading.focus({preventScroll:true})}
 }
 reader.querySelector('#memory-back').onclick=event=>{if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();backToJournal()};
 function closeTop(){const dialog=root.querySelector('dialog[open]');if(dialog){dialog.close();return true}if(active&&filter.searchOpen){toggleSearch(false);return true}return false}
 function handleKey(event){if(root.querySelector('dialog[open]'))return false;if(current&&current.type!=='Видео'&&current.files.length>1&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();displayPhoto(event.key==='ArrowLeft'?-1:1);return true}return false}
 function toggleSoundWhileVideo(){if(!videoPlaying)return false;resumeAudio=!resumeAudio;return true}function backgroundMusicIntent(){return videoPlaying?resumeAudio:null}
 function updateLocal(recordsFromStorage){records=[...examples,...recordsFromStorage];if(active)render()}
 if(typeof createLocalMemoryEditor==='function')editor=createLocalMemoryEditor({root,showDialog,configureDialog,notify,updateLocal,afterSave(){resetFilters()},afterDelete(id){marked.delete(id);saveMarks();backToJournal()}});
 function hide(){hideFeed();stopReader()}
 function destroy(){hide();observer.disconnect();layout.destroy();orbit.destroy();releaseFeed();editor?.destroy()}
 window.addEventListener('pagehide',event=>{if(!event.persisted)destroy()});render();hide();
 return {showFeed,showEntry,hide,setPaused,getState,closeTop,handleKey,toggleSoundWhileVideo,backgroundMusicIntent};
}
