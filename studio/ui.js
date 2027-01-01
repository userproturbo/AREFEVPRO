(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],el=(tag,value,parent,cls)=>{let n=document.createElement(tag);if(value)n.textContent=value;if(cls)n.className=cls;if(parent)parent.append(n);return n};
const config=JSON.parse($('#studio-config').textContent),navigation=createStudioNavigation(config),catalog=JSON.parse($('#studio-catalog').textContent);
const persistent=config.notesMode==='database',api=persistent?createNotesClient():null;
let permanentCount=null;
const cards=new Map(all('[data-project]').map(card=>[card.dataset.project,card]));
const returned=navigation.returnRoute;$('#site-return').href=navigation.site(returned);
if(returned){
 const titles={'#projects':'К проектам','#journal':'К журналу','#about':'К разделу «Обо мне»'};
 const project=catalog.find(p=>returned==='#projects/'+p.id);
 const section=titles[returned]||(project?'К проекту '+project.title:'К записи журнала');
 const hint=$('#site-return-section');hint.textContent=section;hint.hidden=false;$('#site-return').title='Вернуться на сайт · '+section;
}
let dirty=false,draftDirty=false,protectedSession=false;
function warnLeave(event){event.preventDefault();event.returnValue=''}
function syncGuard(){const needed=dirty||draftDirty;if(needed===protectedSession)return;protectedSession=needed;if(needed)window.addEventListener('beforeunload',warnLeave);else window.removeEventListener('beforeunload',warnLeave)}
function protectSession(){dirty=true;syncGuard()}

const icons={expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',shrink:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
 menu:'M3 5h18M3 12h18M3 19h18',search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 home:'M3 10l9-8 9 8v11h-7v-7h-4v7H3z',mail:'M2 5h20v14H2zM2 6l10 7L22 6',
 sliders:'M3 6h4m4 0h10M3 18h10m4 0h4M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',clip:'M19 11l-8 8a5.3 5.3 0 0 1-7.5-7.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2.3 2.3 0 0 1-3.3-3.3L14 6',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
 right:'M3 12h18M14 5l7 7-7 7',play:'M6 3l14 9-14 9z',pause:'M8 4v16M16 4v16',stop:'M5 5h14v14H5z',drive:'M2 14l3-10h14l3 10v6H2zM2 14h20M6 17h1m3 0h1',up:'M5 19L19 5M6 5h13v13',close:'M5 5l14 14M19 5L5 19',
 inbox:'M2 13l4-9h12l4 9v7H2zM2 13h6l2 3h4l2-3h6',tasks:'M20 12v8H3V4h12M8 11l4 4L22 4',calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 15h1m5 0h1',
 folder:'M2 5h7l3 3h10v12H2z',book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
 stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6',
 spark:'M10 4Q10 13 2 13q8 0 8 9 0-9 8-9-8 0-8-9zM18 2q0 5-4 5 4 0 4 4 0-4 4-4-4 0-4-5z',
 settings:'M9 4l1-2h4l1 2 3 1 2 0 2 4-2 2v2l2 2-2 4-2-1-3 2-1 2h-4l-1-2-3-2-2 1-2-4 2-2v-2L2 9l2-4 2 0zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0'};
const svg=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
const menuItems={home:'Сегодня',inbox:'Входящие',mail:'Почта',tasks:'Задачи',calendar:'Календарь',folder:'Проекты',book:'Журнал',stack:'База знаний',file:'Файлы',spark:'AI-помощник'};
const extraLink=$('#links a');
for(let [k,name] of Object.entries(menuItems)){
 if(k==='book'&&extraLink)$('#links').append(extraLink);
 if(k==='folder'||k==='spark')el('hr','',$('#links'));
 let b=el('button',name,$('#links'),k==='home'?'active':'');b.dataset.panel=k;
 let i=el('i');i.dataset.icon=k;b.prepend(i);
 if(k==='inbox'||k==='mail')el('span','',b,'count').id='count-'+k
}
all('[data-icon]').forEach(i=>{if(icons[i.dataset.icon])i.innerHTML=svg(i.dataset.icon)});
const day=new Date(),h=day.getHours(),stamp=day.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'});
$('#date').textContent=stamp[0].toUpperCase()+stamp.slice(1);
$('#greet').firstChild.textContent=(h<5?'Доброй ночи':h<12?'Доброе утро':h<18?'Добрый день':'Добрый вечер')+', ';
const mq=matchMedia('(max-width:960px)'),drawer=$('#drawer'),inner=$('#inner');
function menu(on){
 document.body.classList.toggle('menu',on);$('.underlay').hidden=!on;$('#rail').inert=mq.matches&&!on;$('main').inert=on;$('#hamb').setAttribute('aria-expanded',on);
 if(on)$('#links button').focus();else if(mq.matches&&$('#rail').contains(document.activeElement))$('#hamb').focus()
}
menu(false);mq.onchange=()=>menu(false);$('#hamb').onclick=()=>menu(true);$('.underlay').onclick=()=>menu(false);
$('#close').onclick=()=>drawer.close();drawer.onclick=e=>{if(e.clientX<drawer.getBoundingClientRect().left)drawer.close()};
let toastT;
function toast(msg){clearTimeout(toastT);$('#toast').textContent=msg;$('#toast').hidden=false;toastT=setTimeout(()=>$('#toast').hidden=true,2900)}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function motionButton(){const p=scene.paused(),b=$('#pause');b.title=p?'Продолжить анимацию':'Остановить анимацию';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(p));b.innerHTML='<i data-icon="'+(p?'play':'pause')+'">'+svg(p?'play':'pause')+'</i>'}
function motion(p){if(!p&&reduced.matches){toast('В системе включено уменьшение движения');return}scene.pause(p);motionButton();syncGraph()}
motionButton();reduced.addEventListener('change',()=>{motionButton();syncGraph()});
$('#pause').onclick=()=>motion(!scene.paused());
let timeline=[];
function mode(s,text){
 scene.set(s);$('#status').textContent=text;$('#mode [data-icon]').innerHTML=svg(s==='idle'?'play':'stop');
 $('#mode').title=s==='idle'?'Показать состояния помощника':'Завершить показ'
}
function stop(){timeline.forEach(clearTimeout);timeline=[];mode('idle','Готов помочь')}
function demo(){
 if(timeline.length)return stop();
 toast('Демонстрация · Микрофон выключен');mode('listen','Демо · Слушаю');
 timeline=[setTimeout(()=>mode('think','Демо · Думаю'),2200),setTimeout(()=>mode('speak','Демо · Отвечаю'),4550),setTimeout(stop,7200)]
}
$('#touch').onclick=$('.mic').onclick=$('#mode').onclick=demo;
const notes=persistent?[]:[{text:'Продумать главную страницу Studio'},{text:'Сравнить варианты корпуса робота'},{text:'Составить план домашнего сервера'}],tasks=[{text:'Проверить редактор проекта',done:true},{text:'Выбрать моторы для робота'},{text:'Сохранить резервную копию'}],
letters=[
 {from:'Магазин электроники',title:'Заказ ESP32-S3 собран',body:'Олег, добрый день! Подготовили к выдаче четыре платы ESP32-S3. При получении сверьте маркировку и количество.',summary:'К выдаче готовы 4 платы. При получении стоит проверить количество и маркировку.',task:'Проверить 4 платы ESP32-S3 при получении',draft:'Добрый день! Спасибо за информацию. Уточните, пожалуйста, до какого числа можно забрать заказ?'},
 {from:'AREFEVPRO · GitHub',title:'Изменения в проекте',body:'В тестовой ветке обновили страницу проекта. Для проверки доступны две версии интерфейса — настольная и мобильная.',summary:'Обновление готово к визуальной проверке на двух экранах.',task:'Проверить страницу проекта на компьютере и телефоне',draft:'Спасибо! Посмотрю обе версии и пришлю замечания.'}
];
function counts(){
 $('#count-inbox').textContent=persistent?(permanentCount===null?'…':permanentCount):notes.length;const n=letters.filter(l=>!l.read).length;$('#count-mail').textContent=n;$('#count-mail').hidden=!n;$('.actions [data-panel=mail]').classList.toggle('with-dot',!!n)
}
counts();
function check(t,parent){
 const l=el('label','',parent,'task'),c=el('input','',l);c.type='checkbox';c.checked=!!t.done;el('span',t.text,l);
 c.onchange=()=>{protectSession();t.done=c.checked;if(parent!==$('#tasks'))refresh()}
}
function refresh(){$('#tasks').replaceChildren();tasks.slice(0,3).forEach(t=>check(t,$('#tasks')))}
refresh();
let values=[8,9,10,9,13,16,15,14,10,13,17,20,16,10,12,10,12,16,14,13,10,13,17,23,20,19,17,21,18];
let tick=0;
function graph(){
 let line=values.map((v,i)=>(i?'L':'M')+(320*i/(values.length-1)).toFixed(2)+' '+(64-v*1.95).toFixed(2)).join('');
 $('#load').textContent=values[values.length-1]+'%';$('#line').setAttribute('d',line);$('#area').setAttribute('d',line+' L320 66 H0 Z')
}
graph();
let graphTimer=0,graphVisible=true;
function syncGraph(){
 if(graphTimer){clearInterval(graphTimer);graphTimer=0}
 if(!scene.paused()&&!document.hidden&&graphVisible)graphTimer=setInterval(()=>{tick++;values.shift();values.push(Math.round(15+5*Math.sin(tick*.69)+2*Math.cos(tick*2.6)+(tick%13===0?8:0)));graph()},2400);
}
const graphObserver=new IntersectionObserver(entries=>{graphVisible=entries[0].isIntersecting;syncGraph()});graphObserver.observe($('.rack'));
document.addEventListener('visibilitychange',syncGraph);window.addEventListener('pagehide',event=>{clearInterval(graphTimer);graphTimer=0;if(!event.persisted)graphObserver.disconnect()});window.addEventListener('pageshow',event=>{if(event.persisted)syncGraph()});syncGraph();
const zoom=$('#zoom');
function magnify(on){
 document.body.classList.toggle('zoom',on);
 zoom.title=on?'Свернуть анимацию':'Развернуть анимацию';
 zoom.setAttribute('aria-label',zoom.title);zoom.innerHTML='<i data-icon="expand">'+svg(on?'shrink':'expand')+'</i>';
 for(let selector of ['.home','.top','.lead'])$(selector).inert=on;
 $('#rail').inert=on||mq.matches;
 if(on)zoom.focus({preventScroll:true})
}
zoom.onclick=()=>magnify(!document.body.classList.contains('zoom'));
const upload=$('#upload'),note=$('#note'),attached=$('#attached'),capture=$('#capture');
const submit=capture.querySelector('button[type=submit]');
let attempt=null,saving=false,saveStatus,attachmentOptions,countRequest=0;
function report(message){if(!persistent)return;saveStatus.textContent=message;saveStatus.hidden=!message}
function refreshDraftGuard(){draftDirty=!!(note.value||upload.files.length||attempt);syncGuard()}
function clearOptions(){if(attachmentOptions){attachmentOptions.replaceChildren();attachmentOptions.hidden=true}}
function clearFile(){upload.value='';attached.replaceChildren();attached.hidden=true;clearOptions();if(persistent)refreshDraftGuard()}
$('#attach').onclick=()=>upload.click();
upload.onchange=()=>{const f=upload.files[0];if(!f)return clearFile();if(persistent)refreshDraftGuard();else protectSession();attached.textContent=f.name;attached.hidden=false;el('button','Убрать',attached).onclick=clearFile;attached.lastChild.type='button';clearOptions()};
note.addEventListener('input',()=>{if(persistent)refreshDraftGuard();else protectSession()});
note.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();capture.requestSubmit()}};
function temporaryNote(){const file=upload.files[0],value=note.value.trim();if(!file&&!value){note.focus();return toast('Введи заметку или выбери файл')}protectSession();notes.unshift({text:value||file.name,file});note.value='';clearFile();counts();toast('Добавлено во «Входящие» до перезагрузки страницы');if(persistent)report('Временная заметка. Исчезнет при обновлении страницы.')}
async function updatePermanentCount(){
 const version=++countRequest;
 try{const result=await api.count();if(version!==countRequest)return;permanentCount=result.total;counts()}
 catch{if(version!==countRequest)return;permanentCount='—';counts();if(!saving&&!attempt)report('База недоступна. Проверьте локальный сервер, затем повторите.')}
}
async function savePermanent(sent){
 if(saving)return;
 attempt=sent;
 saving=true;submit.disabled=true;refreshDraftGuard();clearOptions();report(note.value===sent.text?'Сохранение на локальном сервере…':'Повтор предыдущей записи. Новый текст останется в поле.');
 try{
  await api.create(sent);
  const sameText=note.value===sent.text;
  if(sameText&&!upload.files.length)note.value='';
  attempt=null;
  report(sameText?'Заметка сохранена в базе.':'Предыдущая версия сохранена в базе. Текущий текст остался в поле и ещё не сохранён.');
  toast(sameText?'Заметка сохранена':'Предыдущая версия сохранена');
  void updatePermanentCount();
  if(drawer.open&&$('#heading').textContent==='Входящие')panel('inbox');
 }catch(error){
  // A refusal of a retry does not establish the outcome of an earlier request.
  attempt={...sent,uncertain:sent.uncertain||!error.rejected};
  const hint=note.value!==sent.text&&attempt.uncertain
   ?' Результат предыдущей отправки неизвестен. Нажмите «Сохранить», чтобы выбрать действие.'
   :' Нажмите «Сохранить» для повторной отправки.';
  report(error.message+hint);
 }
 finally{saving=false;submit.disabled=false;refreshDraftGuard()}
}
function saveCurrentText(removeAttachment=false){
 const text=note.value;
 if(!text.trim()||Array.from(text).length>10000){
  report('Введите непустой текст длиной до 10 000 символов Unicode.');note.focus();return
 }
 if(removeAttachment)clearFile();
 const sent=attempt?.text===text?attempt:{text,requestId:crypto.randomUUID(),uncertain:false};
 void savePermanent(sent)
}
function saveOption(label,run){
 const button=el('button',label,attachmentOptions);button.type='button';button.onclick=run;
}
function chooseAttachment(){
 clearOptions();attachmentOptions.hidden=false;
 report('Вложения пока временные. Выберите способ сохранения.');
 saveOption('Оставить временно',temporaryNote);
 saveOption('Убрать вложение и сохранить текст',()=>saveCurrentText(true));
}
function saveNewVersion(){
 if(upload.files.length)chooseAttachment();
 else saveCurrentText();
}
function chooseRetry(sent){
 clearOptions();attachmentOptions.hidden=false;
 report('Предыдущая версия могла уже сохраниться. Можно повторить её отправку или сохранить текущий текст как отдельную заметку.');
 saveOption('Повторить отправку предыдущей версии',()=>void savePermanent(sent));
 saveOption('Сохранить текущий текст отдельной заметкой',()=>{
  if(note.value===sent.text)void savePermanent(sent);
  else saveNewVersion();
 });
}
if(persistent){
 note.maxLength=20000;
 saveStatus=el('p','',capture,'note-persistence-status');saveStatus.id='note-persistence-status';saveStatus.setAttribute('role','status');saveStatus.hidden=true;
 attachmentOptions=el('div','',capture,'note-attachment-options');attachmentOptions.hidden=true;
 $('footer span').textContent='Локальный режим · Заметки в базе, вложения и задачи временные';
 void updatePermanentCount();
}
capture.onsubmit=e=>{
 e.preventDefault();if(!persistent)return temporaryNote();if(saving)return;
 if(attempt?.text===note.value){void savePermanent(attempt);return}
 if(attempt?.uncertain){chooseRetry(attempt);return}
 saveNewVersion();
};
function dock(){if($('#inner .rack')){$('.system').append($('#inner .rack'));$('.system').style.minHeight=''} }
drawer.addEventListener('close',dock);
function open(title){dock();
 menu(false);$('#heading').textContent=title;inner.replaceChildren();if(!drawer.open)drawer.showModal();drawer.scrollTop=0;$('#close').focus()
}
const para=s=>el('p',s,inner),head=s=>el('h3',s,inner),action=(s,fn)=>{let b=el('button',s,inner,'primary');b.onclick=fn;return b};
function block(title,info,fn,parent=inner){
 const n=el(fn?'button':'div','',parent,'block');el('strong',title,n);if(info)el('p',info,n);if(fn)n.onclick=fn;return n
}
function showNote(n){open('Заметка');para(n.text);if(n.file)block(n.file.name,Math.ceil(n.file.size/1024)+' КБ · Только в этом сеансе');action('Ко входящим',()=>panel('inbox'))}
function noteDate(n){return new Date(n.createdAt).toLocaleString('ru-RU')}
function noteTitle(n){
 const text=n.text.trim(),chars=Array.from(text);
 if(chars.length<=100)return text;
 const prefix=chars.slice(0,100).join('');
 const wholeWords=/\s/u.test(chars[100])?prefix:prefix.replace(/\S+$/u,'');
 return (wholeWords.trimEnd()||prefix)+'…'
}
async function showPermanent(id){
 open('Заметка');const box=el('div','',inner);const status=el('p','Загрузка…',box);status.setAttribute('role','status');
 try{const record=await api.get(id);if(!box.isConnected||!drawer.open)return;box.replaceChildren();el('small',noteDate(record)+' · Сохранено в базе',box);el('p',record.text,box);action('Ко входящим',()=>panel('inbox'))}
 catch(error){if(!box.isConnected||!drawer.open)return;status.textContent=error.message;const retry=el('button','Повторить',box,'primary');retry.onclick=()=>showPermanent(id)}
}
function permanentList(box,{query,signal,hasLocalMatches}={}){
 const heading=query===undefined?null:el('h3','Сохранённые заметки',box);
 let cursor=null;const list=el('div','',box),status=el('p','Загрузка…',box),more=el('button','Загрузить ещё',box,'primary');status.setAttribute('role','status');more.hidden=true;
 const active=()=>box.isConnected&&drawer.open&&!signal?.aborted;
 async function load(){
  more.hidden=true;more.disabled=true;status.textContent='Загрузка…';
  const version=query===undefined?++countRequest:null;
  try{
   const result=query===undefined?await api.list(cursor,signal):await api.search(query,cursor,signal);
   if(!active())return;
   if(query===undefined&&version===countRequest){permanentCount=result.total;counts()}
   for(const n of result.items)block(noteTitle(n),noteDate(n)+' · Сохранено в базе',()=>showPermanent(n.id),list);
   cursor=result.nextCursor;
   if(query===undefined){
    status.textContent=result.total?'Сохранено в базе: '+result.total:'Пока нет сохранённых заметок.';
   }else if(result.total){
    status.textContent='Найдено заметок: '+result.total;
   }else{
    heading.remove();
    if(hasLocalMatches)box.remove();
    else status.textContent='Совпадений нет';
   }
   more.textContent='Загрузить ещё';more.hidden=!cursor;
  }catch(error){if(!active())return;status.textContent=error.message;more.textContent='Повторить';more.hidden=false}
  finally{more.disabled=false}
 }
 more.onclick=load;void load();
}
function inbox(){
 if(!persistent){para('Быстрые заметки и черновики. Данные этого макета исчезнут при перезагрузке.');notes.forEach(n=>block(noteTitle(n),n.file?'Вложение · '+n.file.name:'Заметка',()=>showNote(n)));return}
 head('Сохранённые заметки');permanentList(el('div','',inner));head('Временные заметки и вложения');para('Эти элементы исчезнут при обновлении или закрытии страницы.');notes.forEach(n=>block(noteTitle(n),n.file?'Вложение · '+n.file.name:'Временная заметка',()=>showNote(n)));
}
function link(text,href){const a=el('a',text,inner,'primary');a.href=href;return a}
function project(id){
 const entry=catalog.find(p=>p.id===id),card=cards.get(id);if(!entry||!card)return panel('folder');
 open(entry.title);const img=el('img','',inner);img.src=card.querySelector('img').src;img.alt='';
 para(entry.description||entry.summary);el('small',entry.status,inner);
 if(id==='arefevpro')link('Редактировать',navigation.author('#projects/arefevpro','project'));
 link('Открыть на сайте',navigation.site('#projects/'+id));action('Все проекты',()=>panel('folder'));
}
function letter(l){
 open('Письмо · Демо');l.read=true;counts();el('small',l.from,inner);head(l.title);para(l.body);
 const inspect=action('Разобрать с ИИ',()=>{
  inspect.disabled=true;inspect.textContent='Разбираю…';
  setTimeout(()=>{
   if(!inspect.isConnected)return;inspect.remove();block('Кратко · Пример ответа ИИ',l.summary);head('Предлагаемая задача');para(l.task);
   action(l.saved?'Показать задачу':'Создать задачу',()=>{if(!l.saved){protectSession();tasks.unshift({text:l.task});refresh();l.saved=true}panel('tasks')});
   block('Подготовить черновик ответа','Без отправки',()=>draft(l));
  },650)
 });
 block('← Все письма','',()=>panel('mail'))
}
function draft(l){
 open('Черновик ответа');para(l.title);const t=el('textarea','',inner);t.value=l.draft;t.setAttribute('aria-label','Текст ответа');t.rows=6;t.oninput=()=>{l.draft=t.value;protectSession()};
 action('Сохранить во входящие',()=>{if(!t.value.trim())return t.focus();protectSession();l.draft=t.value.trim();notes.unshift({text:'Черновик · '+l.title+'\n'+l.draft});counts();panel('inbox')});para('Только в этом сеансе. Отправка почты отключена.')
}
function field(name){let n=el('input','',inner);n.type='text';n.placeholder=name;n.setAttribute('aria-label',name);n.maxLength=180;return n}
function search(){
 const f=field('Найти в Studio'),box=el('div','',inner);if(persistent)f.maxLength=20000;
 const items=[...catalog.map(p=>[p.title,'Проект',()=>project(p.id)]),...tasks.map(t=>[t.text,'Задача',()=>panel('tasks')]),...notes.map(n=>[n.text,persistent?'Временные входящие':'Входящие',()=>showNote(n),noteTitle(n)]),...letters.map(l=>[l.title+' · '+l.from,'Почта',()=>letter(l)])];
 let request;
 f.oninput=()=>{
  request?.abort();box.replaceChildren();const raw=f.value.trim(),v=raw.toLowerCase();
  for(const [text,type,fn,title=text] of items)if(text.toLowerCase().includes(v))block(title,type,fn,box);
  const hasLocalMatches=box.childElementCount>0;
  if(persistent&&raw){
   request=new AbortController();
   permanentList(el('div','',box),{query:raw,signal:request.signal,hasLocalMatches})
  }else if(!hasLocalMatches)el('p','Совпадений нет',box);
 };f.oninput();f.focus()
}
let taskInput='';
function panel(k){
 if(k==='projects')k='folder';
 if(k==='home'){menu(false);window.scrollTo(0,0);return}
 open(menuItems[k]||({search:'Поиск',services:'Подключения',privacy:'Только я',server:'Домашний сервер',settings:'Настройки'})[k]);
 switch(k){
 case 'search':return search();
 case 'inbox':return inbox();
 case 'folder':catalog.forEach(p=>block(p.title,p.summary||p.description,()=>project(p.id)));break;
 case 'mail':para('Два примера писем. Реальная почта не подключена.');letters.forEach(l=>block(l.title,(l.read?'':'●  ')+l.from,()=>letter(l)));block('Подключения','Права помощника',()=>panel('services'));break;
 case 'calendar':para($('#date').textContent+' · Расписание на сегодня');head('Задачи');tasks.forEach(t=>check(t,inner));block('Подключения','Внешний календарь отключён',()=>panel('services'));break;
 case 'tasks':{
  para('На сегодня · Демо');let f=field('Название задачи');f.value=taskInput;f.oninput=()=>{taskInput=f.value;protectSession()};const save=()=>{if(!f.value.trim())return f.focus();protectSession();tasks.unshift({text:f.value.trim()});taskInput='';refresh();panel('tasks')};
  action('Добавить задачу',save);f.onkeydown=e=>{if(e.key==='Enter')save()};tasks.forEach(t=>check(t,inner));break
 }
 case 'file':para('Вложения из заметок текущего сеанса. Домашнее хранилище не подключено.');notes.filter(n=>n.file).forEach(n=>block(n.file.name,'Открыть заметку',()=>showNote(n)));action('Добавить вложение',()=>{drawer.close();upload.click()});break;
 case 'spark':para('Демонстрация помощника. Ответы подготовлены заранее.');block('Показать анимацию','Слушаю → Думаю → Отвечаю',()=>{drawer.close();window.scrollTo(0,0);stop();demo()});block('Разобрать письмо','Создать задачу или подготовить ответ',()=>letter(letters[0]));block('Что на сегодня?',tasks.filter(t=>!t.done).map(t=>t.text).join(' · ')||'Все задачи выполнены',()=>panel('tasks'));block('Источники данных','Условия доступа',()=>panel('services'));break;
 case 'book':para('Записи журнала хранятся отдельно в браузере. Здесь показан только пример.');link('Открыть журнал',navigation.author('#journal'));link('Новая запись',navigation.author('#journal','journal'));link('Посмотреть на сайте',navigation.site('#journal'));head('Демонстрационная заметка');block('Как начиналась Studio','Сегодня выбрал третий вариант главного экрана. Хочу, чтобы рядом с приветствием был виден мой ИИ-помощник.');block('Перейти во входящие',persistent?'Сохранённые и временные заметки':'Заметки текущего сеанса',()=>panel('inbox'));break;
 case 'stack':para('Пример страницы базы знаний');block('ESP32-S3','Здесь можно собрать распиновку, схемы подключения и заметки о первых экспериментах.');block('Связанный проект','Балансирующий робот',()=>project('balancing-robot'));break;
 case 'server':{
  const c=el('div','',inner,'detail-server');
  $('.system').style.minHeight=$('.system').offsetHeight+'px';c.append($('.rack'));el('small','Демонстрационные показатели',inner);para('Домашний сервер не подключён. Нагрузка смоделирована, резервное копирование отключено.');
  action('Подключения',()=>panel('services'));break
 }
 case 'settings':block('Подключения','Почта, календарь, GitHub и хранилище',()=>panel('services'));block('Приватность','Как работает прототип',()=>panel('privacy'));block('Анимация',scene.paused()?'Включить':'Поставить на паузу',()=>{motion(!scene.paused());panel('settings')});break;
 case 'services':para('Активных подключений нет. Так могут выглядеть первые разрешения для ИИ.');block('Почта','Чтение выбранных писем и подготовка ответов в Studio. Отправляешь ты. Открыть пример →',()=>panel('mail'));block('Календарь','Просмотр расписания. Изменения после подтверждения.',()=>panel('calendar'));block('GitHub','Обзор изменений в выбранных репозиториях без записи.');block('Домашнее хранилище','Поиск только в разрешённых папках.');block('Личная память','По умолчанию закрыта. Доступ к заметкам по выбору владельца.');break;
 case 'privacy':if(persistent){para('Локальные заметки хранятся в PostgreSQL на этом компьютере. Авторизации пока нет; доступ только через локальную Studio.');block('В памяти страницы','Задачи, черновики ответов и вложения временные. Они исчезнут при обновлении или закрытии.');block('Сервисы отключены','Микрофон, реальная почта и ИИ не подключены. Публичный сайт не получает личные заметки.');break}para('Этот прототип работает в открытой вкладке. Здесь нет авторизации. Не вводи конфиденциальные данные.');block('Только в памяти страницы','Заметки, задачи и ссылки на файлы исчезнут при перезагрузке или закрытии.');block('Сервисы отключены','Микрофон, почта, сервер и ИИ имитируются. Данные никуда не отправляются.');break
 }
}
all('[data-panel]').forEach(b=>b.onclick=()=>panel(b.dataset.panel));for(const [id,card] of cards)card.onclick=()=>project(id);
window.addEventListener('keydown',e=>{
 if(document.body.classList.contains('zoom')){if(e.key==='Escape'){magnify(false);return}if(e.ctrlKey||e.metaKey)return}
 if(e.key==='Escape'&&!drawer.open){menu(false);stop()}
 if((e.metaKey||e.ctrlKey)&&e.code==='KeyK'){e.preventDefault();if(!document.body.classList.contains('zoom'))panel('search')}
 if(!drawer.open&&!document.body.classList.contains('menu')&&!e.target?.closest?.('input,textarea,select,[contenteditable]')&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.code==='KeyP'&&!e.repeat)motion(!scene.paused())
});
// A short, non-blocking arrival of particles. The site passes only the one-use flag.
const arrived=new URLSearchParams(location.search).get('portraitFlow')==='1';navigation.remove('portraitFlow');
const fresh=performance.getEntriesByType('navigation')[0]?.type==='navigate';
if(arrived&&fresh&&!reduced.matches&&!scene.paused())arrival();
function arrival(){
 const hero=$('.hero'),canvas=el('canvas','',hero);canvas.id='studio-arrival';canvas.setAttribute('aria-hidden','true');
 let ctx;try{ctx=canvas.getContext('2d')}catch{}if(!ctx){canvas.remove();return}
 const rect=hero.getBoundingClientRect(),target= $('#stage').getBoundingClientRect(),ratio=Math.min(2,devicePixelRatio||1);
 canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
 const x=target.left-rect.left+target.width*.63,y=target.top-rect.top+target.height*.48;let raf=0,start=null;
 const points=Array.from({length:470},()=>({x:-rect.width*.12+Math.random()*rect.width*.22,y:Math.random()*rect.height,r:.45+Math.random()*1.7,a:.35+Math.random()*.55,delay:Math.random()*.22,drift:(Math.random()-.5)*target.height*.66}));
 function cleanup(){cancelAnimationFrame(raf);canvas.remove();window.removeEventListener('pagehide',cleanup);document.removeEventListener('visibilitychange',hidden)}
 function hidden(){if(document.hidden)cleanup()}
 function draw(ms){if(start===null)start=ms;const t=Math.min(1,(ms-start)/470);if(t>=1||reduced.matches||scene.paused()){cleanup();return}ctx.clearRect(0,0,rect.width,rect.height);ctx.globalCompositeOperation='lighter';
  for(const p of points){const f=Math.max(0,Math.min(1,(t-p.delay)/(1-p.delay))),ease=1-(1-f)**2;ctx.globalAlpha=p.a*Math.sin(Math.PI*f);ctx.fillStyle=p.r>1.3?'#a6eeff':'#337bff';ctx.fillRect(p.x+(x-p.x)*ease,p.y+(y+p.drift-p.y)*ease,p.r,p.r)}raf=requestAnimationFrame(draw)
 }
 window.addEventListener('pagehide',cleanup,{once:true});document.addEventListener('visibilitychange',hidden);raf=requestAnimationFrame(draw);
}
})();
