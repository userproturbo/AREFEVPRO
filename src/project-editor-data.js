'use strict';

// The interchange schema is independent of the browser's storage envelope.
const projectDataSchema='arefevpro-project-1';
const projectJSONLimit=80_000_000;
const projectPhotoLimit=3_000_000;
const projectListLimit=100;
const projectFields={name:[60,'Название'],status:[50,'Статус'],summary:[150,'Текст карточки'],lead:[320,'Вступление'],about:[12000,'Обзор'],inside:[12000,'Как устроен']};
function projectText(value,limit,caption){
 if(typeof value!=='string'||!value.trim()||value.length>limit)throw new Error(`Проверьте поле «${caption}». Допустимо до ${limit} символов.`);
 return value;
}
function projectObject(value){return value&&typeof value==='object'&&!Array.isArray(value)}
function projectJSONString(data){
 const json=JSON.stringify(data,null,2);
 if(new Blob([json]).size>projectJSONLimit)throw new Error('Весь JSON с фотографиями должен занимать не более 80 МБ. Уменьшите количество или размер снимков.');
 return json;
}
function projectImageBytes(src){
 if(typeof src!=='string'||src.length>Math.ceil(projectPhotoLimit/3)*4+30)throw new Error('Снимок должен быть PNG, JPEG или WebP до 3 МБ.');
 const comma=src.indexOf(','),header=src.slice(0,comma),encoded=src.slice(comma+1);
 const type=header.match(/^data:image\/(png|jpeg|webp);base64$/)?.[1];
 if(!type||!encoded.length||encoded.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw new Error('Поддерживаются только встроенные PNG, JPEG и WebP.');
 let bytes;try{bytes=atob(encoded)}catch{throw new Error('Некорректное кодирование снимка.')}
 if(!bytes.length||bytes.length>projectPhotoLimit)throw new Error('Размер снимка превышает 3 МБ.');
 const png=bytes.startsWith('\x89PNG\r\n\x1a\n'),jpeg=bytes.startsWith('\xff\xd8\xff'),webp=bytes.startsWith('RIFF')&&bytes.slice(8,12)==='WEBP';
 if(!({png,jpeg,webp})[type])throw new Error('Содержимое файла не соответствует формату изображения.');
 return type;
}
async function validateProjectImage(src){
 projectImageBytes(src);
 const image=new Image();image.src=src;
 try{await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw new Error()}catch{throw new Error('Не удалось декодировать снимок. Проверьте, что файл целый.')}
}
async function validateProjectData(input){
 if(!projectObject(input)||input.schema!==projectDataSchema)throw new Error('Нужен JSON формата arefevpro-project-1.');
 const data={schema:projectDataSchema};
 for(const [key,[limit,caption]] of Object.entries(projectFields))data[key]=projectText(input[key],limit,caption);
 for(const key of ['stages','links','photos'])if(!Array.isArray(input[key])||input[key].length>projectListLimit||!input[key].every(projectObject))throw new Error('В каждом списке должно быть не более 100 корректных записей.');
 data.stages=input.stages.map(stage=>({tag:projectText(stage.tag,100,'Дата или версия'),title:projectText(stage.title,150,'Заголовок этапа'),text:projectText(stage.text,12000,'Описание этапа')}));
 data.links=input.links.map(link=>{
  const title=projectText(link.title,150,'Название ссылки'),url=projectText(link.url,2048,'Адрес ссылки');
  try{const parsed=new URL(url);if(!/^https?:\/\//i.test(url)||!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)throw new Error()}catch{throw new Error('Укажите полный HTTP- или HTTPS-адрес без логина и пароля.')}
  return {title,url};
 });
 data.photos=input.photos.map(photo=>{
  const title=projectText(photo.title,150,'Подпись снимка');
  if(typeof photo.src!=='string'||photo.src.length>Math.ceil(projectPhotoLimit/3)*4+30)throw new Error('Снимок должен быть встроенным PNG, JPEG или WebP до 3 МБ.');
  return {title,src:photo.src};
 });
 const json=projectJSONString(data);
 // Decode sequentially so importing a large album doesn't launch 100 image decoders at once.
 for(const photo of data.photos)await validateProjectImage(photo.src);
 return {data,json};
}
async function readProjectImage(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size||file.size>projectPhotoLimit)throw new Error('Выберите PNG, JPEG или WebP до 3 МБ.');
 const src=await new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reader.onabort=()=>reject(new Error('Не удалось прочитать файл.'));reader.readAsDataURL(file);
 });
 await validateProjectImage(src);return src;
}

// Separate from the journal's IndexedDB. A read/compare/write transaction prevents stale-tab overwrites.
function createProjectDraftStore(){
 const key='arefevpro.studio.project.v1',database='arefevpro-projects-draft-v1';
 let connection=null,opening=null,closed=false;
 function connect(){
  if(closed)return Promise.reject(new Error('Хранилище закрыто.'));
  if(opening)return opening;
  opening=new Promise((resolve,reject)=>{
   const request=indexedDB.open(database,1);let failed=false;
   request.onupgradeneeded=()=>request.result.createObjectStore('content');
   request.onerror=()=>{failed=true;reject(request.error||new Error('Локальное хранилище недоступно.'))};
   request.onblocked=()=>{failed=true;reject(new Error('Локальное хранилище занято.'))};
   request.onsuccess=()=>{
    const db=request.result;if(failed||closed){db.close();reject(new Error('Хранилище недоступно.'));return}
    connection=db;db.onversionchange=()=>{db.close();if(connection===db){connection=null;opening=null}};
    db.onclose=()=>{if(connection===db){connection=null;opening=null}};
    resolve(db);
   };
  }).catch(error=>{opening=null;throw error});return opening;
 }
 function revision(raw){
  if(raw===undefined)return null;
  if(projectObject(raw)&&typeof raw.revision==='string'&&Object.hasOwn(raw,'data'))return raw.revision;
  // The standalone V1 prototype stored raw schema data. Recognize it without discarding it.
  return 'legacy:'+JSON.stringify(raw);
 }
 async function read(){
  const db=await connect();return new Promise((resolve,reject)=>{
   const tx=db.transaction('content','readonly'),request=tx.objectStore('content').get(key);
   tx.oncomplete=()=>{try{const raw=request.result;resolve({revision:revision(raw),data:raw===undefined?null:(projectObject(raw)&&Object.hasOwn(raw,'revision')?raw.data:raw)})}catch(error){reject(error)}};
   tx.onabort=tx.onerror=()=>reject(tx.error||request.error||new Error('Не удалось прочитать черновик.'));
  });
 }
 async function write(data,expected){
  const db=await connect();return new Promise((resolve,reject)=>{
   const tx=db.transaction('content','readwrite'),store=tx.objectStore('content'),request=store.get(key);
   const next=crypto.randomUUID();let conflict=false;
   request.onsuccess=()=>{
    try{
     const current=revision(request.result);
     if(current!==expected&&!(expected===undefined&&current===null)){conflict=true;tx.abort();return}
     store.put({revision:next,data},key);
    }catch{tx.abort()}
   };
   tx.oncomplete=()=>resolve(next);
   tx.onabort=tx.onerror=()=>{
    const error=new Error(conflict?'Черновик уже изменён в другой вкладке. Скачайте свои данные JSON или загрузите сохранённую версию.':'Не удалось сохранить черновик. Проверьте доступ к хранилищу и свободное место.');
    if(conflict)error.code='STALE_DRAFT';reject(error);
   };
  });
 }
 function close(){closed=true;connection?.close();connection=null;opening=null}
 return {read,write,close};
}
