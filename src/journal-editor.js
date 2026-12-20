'use strict';

// Included only in the explicitly enabled loopback editor response.
function createLocalMemoryEditor({root,showDialog,configureDialog,notify,updateLocal,afterSave,afterDelete}) {
 const editor=root.querySelector('#memory-editor'),form=root.querySelector('#memory-new-post');
 const error=root.querySelector('#memory-editor-error'),newButton=root.querySelector('#memory-new');
 const maxBytes=50*1024*1024;
 const imageTypes=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif','image/heic','image/heif','image/bmp','image/tiff']);
 const videoTypes=new Set(['video/mp4','video/webm','video/quicktime','video/ogg','video/mpeg','video/x-m4v']);
 const databaseName='arefevpro.journal.local.v1';
 let dbPromise=null,connection=null,records=[],destroyed=false;
 function connect(){
  if(dbPromise)return dbPromise;
  dbPromise=new Promise((resolve,reject)=>{
   const request=indexedDB.open(databaseName,1);
   request.onupgradeneeded=()=>request.result.createObjectStore('posts',{keyPath:'id'});
   request.onsuccess=()=>{connection=request.result;if(destroyed){connection.close();reject(new Error('Closed'));return}connection.onversionchange=()=>{connection.close();connection=null;dbPromise=null};resolve(connection)};
   request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('Хранилище занято'));
  }).catch(reason=>{dbPromise=null;throw reason});return dbPromise;
 }
 async function transaction(mode,action,value){
  const db=await connect();return new Promise((resolve,reject)=>{
   const tx=db.transaction('posts',mode),store=tx.objectStore('posts');
   const request=action==='getAll'?store.getAll():action==='put'?store.put(value):store.delete(value);
   tx.oncomplete=()=>resolve(request.result);tx.onerror=tx.onabort=()=>reject(tx.error||request.error);
  });
 }
 function validateFiles(files){
  const video=files.some(file=>videoTypes.has(file.type));
  const valid=files.length<=8&&(!video||files.length===1)&&files.every(file=>imageTypes.has(file.type)||videoTypes.has(file.type))&&files.every(file=>file.size>0)&&files.reduce((sum,file)=>sum+file.size,0)<=maxBytes;
  return {valid,video};
 }
 function localRecord(record){
  return record&&record.user===true&&typeof record.id==='string'&&record.id.startsWith('local-')&&/^\d{4}-\d{2}-\d{2}$/.test(record.date)&&typeof record.title==='string'&&typeof record.text==='string'&&typeof record.tag==='string'&&['Истории','Фото','Видео','Мысли'].includes(record.type)&&Array.isArray(record.files)&&record.files.every(file=>file instanceof Blob)&&validateFiles(record.files).valid;
 }
 function refresh(){updateLocal(records)}
 const ready=transaction('readonly','getAll').then(list=>{if(!destroyed){records=list.filter(localRecord);refresh()}}).catch(()=>{if(!destroyed){error.textContent='Браузер ограничил доступ к локальному хранилищу. Демонстрационные записи остаются доступны.';notify(error.textContent)}});
 configureDialog(editor);
 newButton.onclick=()=>{
  if(!form.elements.date.value){const date=new Date();form.elements.date.value=new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)}
  showDialog(editor);
 };
 form.onsubmit=async event=>{
  event.preventDefault();const title=form.elements.title.value.trim(),text=form.elements.text.value.trim(),files=Array.from(form.elements.media.files),{valid,video}=validateFiles(files);
  if(!text&&!title&&!files.length){error.textContent='Добавьте фото, видео или текст.';return}
  if(!valid){error.textContent='Выберите до 8 фотографий или один видеофайл поддерживаемого типа, всего до 50 МБ.';return}
  const type=video?'Видео':files.length&&text.length<220?'Фото':text.length>=220?'Истории':'Мысли';
  const entry={id:'local-'+crypto.randomUUID(),date:form.elements.date.value,title:title||({Фото:'Фотографии',Мысли:'Заметка',Истории:'История',Видео:'Видео'})[type],type,text,tag:form.elements.tag.value.trim()||'PROжизнь',files,alt:files.map(file=>file.name),user:true,created:Date.now()};
  const submit=form.querySelector('button[type="submit"]');submit.disabled=true;error.textContent='';
  try {await ready;await transaction('readwrite','put',entry);records.push(entry);refresh();form.reset();editor.close();afterSave();notify('Запись сохранена в браузере')}
  catch {error.textContent='Не удалось сохранить запись. Проверьте доступ к хранилищу и свободное место. Содержимое формы сохранено.'}
  finally {submit.disabled=false}
 };
 function renderDelete(container,record){
  if(!records.some(item=>item.id===record.id&&item.user))return;
  const button=document.createElement('button');button.className='memory-erase';button.textContent='Удалить локальную запись';container.append(button);
  button.onclick=async()=>{
   if(!confirm('Удалить эту локальную запись из браузера?'))return;
   button.disabled=true;
   try {await transaction('readwrite','delete',record.id);records=records.filter(item=>item.id!==record.id);refresh();afterDelete(record.id);notify('Локальная запись удалена')}
   catch {notify('Не удалось удалить запись');button.disabled=false}
  };
 }
 function destroy(){destroyed=true;connection?.close()}
 return {ready,renderDelete,destroy};
}
