'use strict';

// This module is included only in the explicitly enabled loopback author mode.
function createProjectEditor(view){
 const win=document.querySelector('#studio'),zone=win.querySelector('#std-fields'),nav=[...win.querySelectorAll('.std-tabs button')];
 const $=selector=>win.querySelector(selector),noteNode=$('#std-note'),statusNode=document.querySelector('#ap-author-status');
 const store=createProjectDraftStore(),base=structuredClone(view.getData());
 let saved=structuredClone(base),draft=null,revision,tab=0,dirty=false,busy=false,loadError='',conflict=false,disposed=false,statusTimer=0;
 function element(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node}
 function action(text,fn,dest=zone,className='std-action'){
  const button=element('button',text,className);button.type='button';button.onclick=fn;dest.append(button);return button;
 }
 const edit=action('Редактировать',open,document.querySelector('#author-tools'),'');edit.id='ap-edit';edit.disabled=true;
 edit.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5 4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z"/></svg>');
 function note(message,warn=false){noteNode.textContent=message;noteNode.classList.toggle('warn',warn)}
 function notify(message){clearTimeout(statusTimer);statusNode.textContent=message;statusTimer=setTimeout(()=>statusNode.textContent='',4500)}
 function status(){
  if(conflict){note('Черновик изменён в другой вкладке. Скачайте свои данные JSON или загрузите сохранённую версию.',true);return}
  note(loadError||(dirty?'Есть несохранённые изменения':revision?'Сохранено в браузере · Резервная копия во вкладке «Экспорт»':'Черновик хранится в браузере на этом устройстве'),!!loadError);
 }
 function unload(event){event.preventDefault();event.returnValue=''}
 function setDirty(on){
  if(dirty===on)return;dirty=on;
  if(on)window.addEventListener('beforeunload',unload);else window.removeEventListener('beforeunload',unload);
 }
 function setBusy(on){
  busy=on;win.setAttribute('aria-busy',String(on));zone.inert=on;
  for(const button of [...nav,$('#std-apply'),$('#std-cancel'),$('#std-close'),$('#std-preview')])button.disabled=on;
 }
 async function readSaved(){
  try{
   const record=await store.read();
   const value=record.revision===null?structuredClone(base):(await validateProjectData(record.data)).data;
   if(disposed)return false;
   saved=value;revision=record.revision;loadError='';conflict=false;return true;
  }catch{
   if(disposed)return false;
   loadError='Не удалось прочитать локальный черновик. Введённые здесь изменения можно скачать в JSON. Существующие данные не изменены.';
   return false;
  }
 }
 const ready=readSaved().then(ok=>{if(disposed)return;if(ok)view.draw(saved);edit.disabled=false;if(!ok)notify('Локальный черновик недоступен');});
 async function open(){
  if(busy||win.open||disposed)return;
  edit.disabled=true;await ready;
  if(!draft){await readSaved();if(disposed)return;draft=structuredClone(saved);view.draw(draft);tab=0;setDirty(false)}
  edit.disabled=false;if(!view.isActive())return;win.showModal();panel(tab);status();view.syncWave();
 }
 function isOpen(){return win.open}
 function closeDialog(){if(win.open)win.close();view.syncWave()}
 function cancel(){
  if(busy)return false;
  if(dirty&&!confirm('Отменить все правки с момента последнего сохранения?'))return false;
  draft=null;setDirty(false);conflict=false;view.draw(saved);closeDialog();return true;
 }
 function closeTop(){if(!win.open)return false;cancel();return true}
 function preview(){if(busy)return;closeDialog();notify('Предпросмотр · Редактировать для продолжения')}
 $('#std-close').onclick=$('#std-cancel').onclick=cancel;
 $('#std-preview').onclick=preview;
 win.addEventListener('cancel',event=>{event.preventDefault();cancel()});
 win.addEventListener('close',()=>view.syncWave());
 function changed(part){setDirty(true);view.draw(draft,part);status()}
 function field(dest,obj,key,label,limit,lines=1,part='page'){
  const wrapper=element('label',label),input=element(lines===1?'input':'textarea');
  if(lines>1)input.rows=lines;input.value=obj[key];input.maxLength=limit;
  input.oninput=()=>{obj[key]=input.value;changed(part)};
  wrapper.append(input);dest.append(wrapper);return input;
 }
 function head(title,copy){zone.append(element('h3',title),element('p',copy))}
 function highlight(key,index){
  const group=zone.querySelector('#std-'+key+index);group.scrollIntoView({block:'start'});group.querySelector('input').focus({preventScroll:true});
 }
 function list(key,caption){
  const entries=draft[key];
  entries.forEach((value,index)=>{
   const group=element('div',undefined,'std-group'),row=element('div',undefined,'std-head'),tools=element('div');
   row.append(element('b',caption+' '+(index+1)),tools);group.id='std-'+key+index;group.append(row);zone.append(group);
   for(const [delta,text,label] of [[-1,'↑','Выше'],[1,'↓','Ниже']]){
    const button=action(text,()=>{
     [entries[index],entries[index+delta]]=[entries[index+delta],entries[index]];changed(key);panel(tab);highlight(key,index+delta);
    },tools,'');button.setAttribute('aria-label',label);button.disabled=!entries[index+delta];
   }
   action('Удалить',()=>{
    if(!confirm('Удалить «'+(value.title||caption)+'» из черновика?'))return;
    const y=zone.scrollTop;entries.splice(index,1);changed(key);panel(tab);zone.scrollTop=y;
    (zone.querySelector('#std-'+key+Math.min(index,entries.length-1)+' input')||zone.querySelector('button'))?.focus({preventScroll:true});
   },tools,'');
   if(key==='stages'){
    field(group,value,'tag','Дата или версия',100,1,key);
    field(group,value,'title','Заголовок этапа',150,1,key);
    field(group,value,'text','Описание этапа',12000,4,key);
   }else if(key==='links'){
    field(group,value,'title','Название ссылки',150,1,key);field(group,value,'url','Адрес ссылки',2048,1,key);
   }else{
    const image=element('img');image.loading='lazy';image.src=value.src;image.alt='';group.append(image);field(group,value,'title','Подпись',150,1,key);
   }
  });
 }
 function insert(key,value){
  if(draft[key].length>=projectListLimit){note('В этом списке уже 100 элементов.',true);return}
  if(key==='photos'){
   try{projectJSONString({...draft,photos:[...draft.photos,value]})}catch(error){note(error.message,true);return}
  }
  draft[key].push(value);changed(key);panel(tab);highlight(key,draft[key].length-1);
 }
 function choose(accept,read){
  const input=element('input');input.type='file';input.accept=accept;
  input.onchange=async()=>{
   const file=input.files[0];if(!file||!win.open||busy)return;
   setBusy(true);try{await read(file)}catch(error){note(error.message,true)}finally{setBusy(false)}
  };
  input.click();
 }
 function download(name,content,type){
  const url=URL.createObjectURL(new Blob([content],{type})),link=element('a');
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 }
 function encodeData(data){return JSON.stringify(data).replace(/</g,'\\u003c')}
 async function exportCopy(asPage){
  if(busy)return;setBusy(true);
  try{
   const {data,json}=await validateProjectData(draft);
   if(!asPage){download('AREFEVPRO-Content.json',json,'application/json');note('Копия данных со снимками скачивается.');return}
   if(!confirm('В HTML войдут текущие тексты, ссылки и все вложенные снимки. Получатель сможет их увидеть. Скачать копию для просмотра?'))return;
   const response=await fetch('/__project-reader',{cache:'no-store'});if(!response.ok)throw new Error('Не удалось получить публичную сборку. Проверьте локальный сервер.');
   const template=await response.text(),marker=/<script id="ap-data" type="application\/json">[\s\S]*?<\/script>/;
   if(!marker.test(template)||template.includes('id="project-editor-code"')||template.includes('id="memory-editor-code"'))throw new Error('Не удалось подготовить безопасную читательскую копию.');
   const html=template.replace(marker,()=>'<script id="ap-data" type="application/json" data-open-project="true">'+encodeData(data)+'<'+'/script>');
   download('AREFEVPRO-Reader.html',html,'text/html;charset=utf-8');note('HTML для просмотра без редакторов скачивается.');
  }catch(error){note(error.message,true)}finally{setBusy(false)}
 }
 async function importData(file){
  if(file.size>projectJSONLimit)throw new Error('JSON больше 80 МБ.');
  let value;try{value=JSON.parse(await file.text())}catch{throw new Error('Не удалось прочитать JSON. Проверьте файл.')}
  const {data}=await validateProjectData(value);
  if(!confirm('Заменить содержимое текущего черновика данными из файла? Сохранённая версия изменится только после сохранения.'))return;
  draft=data;changed('all');panel(0);note('Данные загружены в предпросмотр. Нажмите «Сохранить» для подтверждения.');
 }
 async function reloadSaved(){
  if(busy)return;
  if(dirty&&!confirm('Заменить текущие несохранённые правки последней сохранённой версией?'))return;
  setBusy(true);try{
   if(await readSaved()){draft=structuredClone(saved);setDirty(false);view.draw(draft);panel(0);status()}else status();
  }finally{setBusy(false)}
 }
 function panel(index){
  tab=index;nav.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));zone.replaceChildren();zone.scrollTop=0;
  if(tab===0){
   for(const [key,label,rows] of [['name','Название',1],['status','Статус',1],['summary','Текст карточки в каталоге',3],['lead','Вступление на странице',4],['about','Обзор · С чего всё началось',7],['inside','Как устроен · Три экрана сайта',7]])field(zone,draft,key,label,projectFields[key][0],rows);
  }else if(tab===1){
   head('Ход проекта','Добавляйте этапы по мере работы. Порядок можно изменить стрелками.');
   action('＋ Добавить этап',()=>insert('stages',{tag:'',title:'',text:''})).id='std-add';list('stages','Этап');
  }else if(tab===2){
   head('Материалы','Добавляйте ссылки на репозитории, видео и документы. Снимки сохраняются внутри файла.');
   action('＋ Добавить ссылку',()=>insert('links',{title:'',url:''}));
   action('＋ Добавить фото или скриншот',()=>choose('image/png,image/jpeg,image/webp',async file=>{
    const src=await readProjectImage(file);insert('photos',{title:file.name.replace(/\.[^.]+$/,'').slice(0,150)||'Снимок',src});
   }));list('photos','Снимок');list('links','Ссылка');
  }else{
   head('Копия для редактирования','Скачайте JSON с текстами, ссылками и снимками. Эту копию можно загрузить здесь на другом компьютере или передать Codex.');
   action('Скачать данные (.json)',()=>exportCopy(false));
   action('Загрузить данные (.json)',()=>choose('.json,application/json',importData));
   if(conflict||loadError)action('Загрузить сохранённую версию из браузера',reloadSaved);
   zone.append(element('div',undefined,'std-group'));
   head('Копия для просмотра','Скачайте весь сайт с текущими правками без редакторов. В копию войдут все добавленные снимки и ссылки. Проверьте их перед отправкой.');
   action('Скачать страницу (.html)',()=>exportCopy(true));
   zone.append(element('p','Интернет нужен только для перехода по внешним ссылкам. Изменения не отправляются на GitHub автоматически.'));
  }
 }
 nav.forEach((button,index)=>button.onclick=()=>{if(!busy){panel(index);status()}});
 $('#std-apply').onclick=async()=>{
  if(busy)return;setBusy(true);
  try{
   const {data}=await validateProjectData(draft);
   // Only a completed transaction can replace the saved version.
   try{revision=await store.write(data,revision)}catch(error){
    conflict=error.code==='STALE_DRAFT';loadError=conflict?'':'Браузер не смог сохранить изменения. Скачайте JSON перед закрытием.';
    panel(3);note(conflict?error.message:loadError,true);return;
   }
   saved=data;draft=null;setDirty(false);conflict=false;loadError='';view.draw(saved);closeDialog();notify('Сохранено в браузере');
   if(view.isActive())view.jump(tab===1&&saved.stages.length?'steps':tab===2&&(saved.links.length||saved.photos.length)?'files':'top',false);
  }catch(error){note(error.message,true)}finally{setBusy(false)}
 };
 function suspend(){
  if(!win.open)return;
  if(dirty&&!busy&&confirm('Отменить несохранённые правки при уходе со страницы проекта? Отмена оставит их в текущем сеансе.')){draft=null;setDirty(false);conflict=false;view.draw(saved)}
  closeDialog();
 }
 function destroy(){disposed=true;clearTimeout(statusTimer);window.removeEventListener('beforeunload',unload);store.close()}
 return {isOpen,closeTop,suspend,destroy};
}
