const { test, expect } = require('./browser.cjs');
const { once } = require('node:events');
const fs=require('node:fs');
const path=require('node:path');
const createDevServer=require('../tools/dev.cjs');
const root=path.resolve(__dirname,'..');
const photo=path.join(root,'assets/memory-snow.webp');
const existingVideo=path.join(root,'preview/AREFEVPRO-Preview.mp4');

async function withEditor(page,run){
 const offline=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const server=createDevServer(root,{journalEditor:true});server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const url=`http://127.0.0.1:${server.address().port}/`;
  await page.goto(url+'#journal');await expect(page.getByRole('button',{name:'Новая запись'})).toBeVisible();
  await run(url);
  expect(fs.readFileSync(path.join(root,'index.html'),'utf8')===offline).toBe(true);
 }finally{await page.close();server.close();server.closeAllConnections();await once(server,'close')}
}
async function openForm(page){await page.getByRole('button',{name:'Новая запись'}).click();await expect(page.locator('#memory-editor')).toBeVisible()}
async function save(page,{title,text,media}){
 await openForm(page);await page.locator('#memory-new-post [name="title"]').fill(title);await page.locator('#memory-new-post [name="text"]').fill(text);
 if(media)await page.locator('#memory-new-post [name="media"]').setInputFiles(media);
 await page.getByRole('button',{name:'Сохранить в браузере'}).click();await expect(page.locator('#memory-editor')).toBeHidden();
}

test('локальная запись с фото: валидация, безопасный текст, перезагрузка, отмена и удаление',async({page})=>{
 await withEditor(page,async()=>{
  await openForm(page);await page.locator('#memory-new-post [name="title"]').fill('Локальный <img src=x onerror=alert(1)>');
  await page.locator('#memory-new-post [name="text"]').fill('<script>window.injected=true</script>\n\nТестовая запись');
  await page.locator('#memory-new-post [name="media"]').setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('x')});
  await page.getByRole('button',{name:'Сохранить в браузере'}).click();await expect(page.locator('#memory-editor-error')).toContainText('до 8 фотографий');
  await expect(page.locator('#memory-new-post [name="title"]')).toHaveValue('Локальный <img src=x onerror=alert(1)>');
  await page.locator('#memory-new-post [name="media"]').setInputFiles(Array.from({length:9},(_,i)=>({name:`${i}.png`,mimeType:'image/png',buffer:Buffer.from([1])})));
  await page.getByRole('button',{name:'Сохранить в браузере'}).click();await expect(page.locator('#memory-editor-error')).toContainText('до 8 фотографий');
  await page.locator('#memory-new-post [name="media"]').evaluate(input=>{const transfer=new DataTransfer();transfer.items.add(new File([new Uint8Array(50*1024*1024+1)],'large.png',{type:'image/png'}));input.files=transfer.files});
  await page.getByRole('button',{name:'Сохранить в браузере'}).click();await expect(page.locator('#memory-editor-error')).toContainText('50 МБ');
  await page.locator('#memory-new-post [name="media"]').setInputFiles(photo);await page.getByRole('button',{name:'Сохранить в браузере'}).click();
  await expect(page.locator('#memory-editor')).toBeHidden();await expect(page.locator('.memory-entry:visible')).toHaveCount(10);
  await page.reload();await expect(page.locator('.memory-entry:visible')).toHaveCount(10);
  const link=page.getByRole('link',{name:'Локальный <img src=x onerror=alert(1)>',exact:true});await link.click();
  await expect(page.locator('.memory-viewer img')).toHaveAttribute('src',/^blob:/);await expect(page.locator('.memory-reader-body')).toContainText('<script>window.injected=true</script>');
  expect(await page.evaluate(()=>window.injected)).toBeUndefined();
  await page.reload();await expect(page.locator('#memory-reader-title')).toContainText('Локальный <img');await expect(page.locator('.memory-viewer img')).toHaveAttribute('src',/^blob:/);
  page.once('dialog',dialog=>dialog.dismiss());await page.getByRole('button',{name:'Удалить локальную запись'}).click();await expect(page.locator('#memory-reader-title')).toBeVisible();
  page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Удалить локальную запись'}).click();await expect(page.locator('.memory-entry:visible')).toHaveCount(9);
  await page.reload();await expect(page.locator('.memory-entry:visible')).toHaveCount(9);
 });
});

test('ошибка IndexedDB оставляет содержимое формы и доступ к примерам',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Denied','SecurityError')}}));
 await withEditor(page,async()=>{
  await expect(page.locator('.memory-entry:visible')).toHaveCount(9);await openForm(page);
  const text=page.locator('#memory-new-post [name="text"]');await text.fill('Не потерять текст');await page.locator('#memory-new-post [name="media"]').setInputFiles(photo);
  await page.getByRole('button',{name:'Сохранить в браузере'}).click();await expect(page.locator('#memory-editor-error')).toContainText('Содержимое формы сохранено');await expect(text).toHaveValue('Не потерять текст');
  await expect(page.locator('#memory-new-post [name="media"]')).not.toHaveValue('');
  await page.keyboard.press('Escape');await expect(page.locator('#memory-editor')).toBeHidden();await expect(page.locator('.memory-entry:visible')).toHaveCount(9);
 });
});

test('готовый видеофайл, фоновый звук и освобождение объектного URL',async({page})=>{
 await page.addInitScript(()=>{window.revoked=[];const revoke=URL.revokeObjectURL;URL.revokeObjectURL=function(value){window.revoked.push(value);return revoke.call(URL,value)}});
 await withEditor(page,async()=>{
  await save(page,{title:'Видео для теста',text:'Проверка событий плеера',media:existingVideo});
  await page.locator('#sound').click();await expect.poll(()=>page.locator('#song').evaluate(a=>a.currentTime)).toBeGreaterThan(.1);
  await page.getByRole('link',{name:'Видео для теста',exact:true}).click();const player=page.locator('#memory-reader video');await expect(player).toBeVisible();
  const mediaUrl=await player.getAttribute('src');await expect(player).toHaveJSProperty('paused',true);await expect(page.locator('#song')).toHaveJSProperty('paused',false);
  await player.evaluate(v=>v.play());await expect(page.locator('#song')).toHaveJSProperty('paused',true);
  await player.evaluate(v=>v.pause());await expect(page.locator('#song')).toHaveJSProperty('paused',false);
  await player.evaluate(v=>v.play());await expect(page.locator('#song')).toHaveJSProperty('paused',true);
  await page.locator('#sound').click();await player.evaluate(v=>v.pause());await expect(page.locator('#song')).toHaveJSProperty('paused',true);
  await page.locator('#sound').click();await expect(page.locator('#song')).toHaveJSProperty('paused',false);
  await player.evaluate(v=>v.play());await expect(page.locator('#song')).toHaveJSProperty('paused',true);
  await player.evaluate(v=>{v.currentTime=v.duration-.25});await expect(player).toHaveJSProperty('ended',true,{timeout:10000});await expect(page.locator('#song')).toHaveJSProperty('paused',false);
  await player.evaluate(v=>{v.currentTime=0;return v.play()});await expect(page.locator('#song')).toHaveJSProperty('paused',true);
  await page.getByRole('link',{name:'← К журналу'}).click();await expect(page.locator('#song')).toHaveJSProperty('paused',false);
  expect(await page.evaluate(url=>window.revoked.includes(url),mediaUrl)).toBe(true);
 });
});

test('старые избранные и запись IndexedDB читаются V5 без миграции',async({page})=>{
 await withEditor(page,async()=>{
  await page.evaluate(async()=>{
   localStorage.setItem('arefevpro.journal.favorites.v1',JSON.stringify(['alps','train']));
   const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('arefevpro.journal.local.v1',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>req.result.createObjectStore('posts',{keyPath:'id'})});
   await new Promise((resolve,reject)=>{const tx=db.transaction('posts','readwrite');tx.objectStore('posts').put({id:'local-old-test',date:'2026-12-01',title:'Старая тестовая запись',type:'Мысли',tag:'PROжизнь',text:'Исходный формат локальной записи',files:[],alt:[],user:true,created:1});tx.oncomplete=resolve;tx.onerror=reject});db.close();
  });
  await page.reload();await expect(page.locator('.memory-entry:visible')).toHaveCount(10);await page.getByRole('button',{name:'Избранное',exact:true}).click();await expect(page.locator('.memory-entry:visible')).toHaveCount(2);await page.getByRole('button',{name:'Избранное',exact:true}).click();await page.getByRole('link',{name:'Старая тестовая запись',exact:true}).click();await expect(page.locator('.memory-reader-body')).toContainText('Исходный формат локальной записи');page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Удалить локальную запись'}).click();await expect(page.locator('.memory-entry:visible')).toHaveCount(9);
 });
});
