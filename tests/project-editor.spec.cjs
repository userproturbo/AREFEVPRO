const {test,expect}=require('./browser.cjs');
const {once}=require('node:events');const path=require('node:path');const fs=require('node:fs');const {pathToFileURL}=require('node:url');const sharp=require('sharp');
const createDevServer=require('../tools/dev.cjs');const root=path.resolve(__dirname,'..');
const source=JSON.parse(fs.readFileSync(path.join(root,'src/project-content.json'),'utf8'));
const offline=path.join(root,'index.html');
const unique='АРЕФЕВ-ТЕСТ-V1 <script>window.projectInjected=true</script> & "кавычки"';
async function withAuthor(page,run){
 const before=fs.readFileSync(offline);const server=createDevServer(root,{journalEditor:true});server.listen(0,'127.0.0.1');await once(server,'listening');
 const url=`http://127.0.0.1:${server.address().port}/`;
 try{await page.goto(url+'#projects/arefevpro');await expect(page.locator('#ap-edit')).toBeEnabled();await run(url);expect(fs.readFileSync(offline).equals(before)).toBe(true)}
 finally{await page.context().close();server.close();server.closeAllConnections();await once(server,'close')}
}
const editor=page=>page.locator('#studio');
async function open(page){await page.locator('#ap-edit').click();await expect(editor(page)).toBeVisible()}
async function tab(page,name){await editor(page).getByRole('button',{name,exact:true}).click()}
async function confirmClick(page,button,accept=true){page.once('dialog',dialog=>accept?dialog.accept():dialog.dismiss());await button.click()}
async function choose(page,button,file){const pending=page.waitForEvent('filechooser');await button.click();await (await pending).setFiles(file)}
async function save(page){await editor(page).getByRole('button',{name:'Сохранить',exact:true}).click();await expect(editor(page)).toBeHidden();await expect(page.locator('#ap-author-status')).toContainText('Сохранено в браузере')}
async function download(page,name){const pending=page.waitForEvent('download');await editor(page).getByRole('button',{name,exact:true}).click();const file=await pending;return fs.readFileSync(await file.path())}
const getField=(page,label)=>editor(page).getByLabel(label,{exact:true});
async function png(color){return sharp({create:{width:23,height:17,channels:3,background:color}}).png().toBuffer()}

test('автор V1: предпросмотр карточки, этапы, ссылки, снимки, сохранение, отмена и повторная загрузка',async({page,isMobile})=>{
 await withAuthor(page,async url=>{
  await open(page);await getField(page,'Название').fill('Локальный проект V1');await getField(page,'Статус').fill('Тестовый статус');await getField(page,'Текст карточки в каталоге').fill('Новая карточка');
  await getField(page,'Обзор · С чего всё началось').fill(unique+'\n\nВторой абзац');await expect(page.locator('#ap-name')).toHaveText('Локальный проект V1');
  if(isMobile){await editor(page).getByRole('button',{name:'Предпросмотр'}).click();await expect(editor(page)).toBeHidden();await expect(page.locator('#ap-name')).toHaveText('Локальный проект V1');await open(page);await expect(getField(page,'Название')).toHaveValue('Локальный проект V1')}
  await tab(page,'Этапы');await editor(page).getByRole('button',{name:'＋ Добавить этап'}).click();const stages=page.locator('[id^="std-stages"]');
  const stage=stages.last();
  const movedStage=stages.nth(source.stages.length-1);
  await stage.getByLabel('Дата или версия').fill('v-test');await stage.getByLabel('Заголовок этапа').fill('Тестовый этап');await stage.getByLabel('Описание этапа').fill('Описание этапа');
  await stage.getByRole('button',{name:'Выше'}).click();await expect(movedStage.getByLabel('Заголовок этапа')).toHaveValue('Тестовый этап');
  await confirmClick(page,movedStage.getByRole('button',{name:'Удалить'}),false);await expect(movedStage.getByLabel('Заголовок этапа')).toHaveValue('Тестовый этап');
  await tab(page,'Материалы');await editor(page).getByRole('button',{name:'＋ Добавить ссылку'}).click();const links=page.locator('[id^="std-links"]');
  const link=links.last();
  const movedLink=links.nth(source.links.length-1);
  await link.getByLabel('Название ссылки').fill('Коммит теста');await link.getByLabel('Адрес ссылки').fill('https://github.com/userproturbo/AREFEVPRO/commit/9308b09');await link.getByRole('button',{name:'Выше'}).click();
  const one=await png('#010203'),two=await png('#445566');
  await choose(page,editor(page).getByRole('button',{name:'＋ Добавить фото или скриншот'}),{name:'first.png',mimeType:'image/png',buffer:one});await expect(page.locator('#std-photos0')).toBeVisible();await page.locator('#std-photos0').getByLabel('Подпись').fill('Первый снимок');
  await choose(page,editor(page).getByRole('button',{name:'＋ Добавить фото или скриншот'}),{name:'second.png',mimeType:'image/png',buffer:two});await expect(page.locator('#std-photos1')).toBeVisible();await page.locator('#std-photos1').getByLabel('Подпись').fill('Второй снимок');await page.locator('#std-photos1').getByRole('button',{name:'Выше'}).click();
  await expect(page.locator('#ap-photos button').first()).toHaveText('Второй снимок');await save(page);
  await page.reload();await expect(page.locator('#ap-name')).toHaveText('Локальный проект V1');await expect(page.locator('#ap-about')).toContainText(unique);expect(await page.evaluate(()=>window.projectInjected)).toBeUndefined();
  await expect(page.locator('#ap-log > div').nth(source.stages.length-1)).toContainText('Тестовый этап');await expect(page.locator('#ap-links a').nth(source.links.length-1)).toHaveText('Коммит теста');await expect(page.locator('#ap-photos button').first()).toHaveText('Второй снимок');
  await open(page);await getField(page,'Название').fill('Отменённая версия');page.once('dialog',dialog=>dialog.dismiss());await page.keyboard.press('Escape');await expect(editor(page)).toBeVisible();await expect(page.locator('#ap-name')).toHaveText('Отменённая версия');
  await confirmClick(page,editor(page).getByRole('button',{name:'Отменить'}));await expect(editor(page)).toBeHidden();await expect(page.locator('#ap-name')).toHaveText('Локальный проект V1');
  await open(page);
  await tab(page,'Этапы');
  await expect(movedStage.getByLabel('Заголовок этапа')).toHaveValue('Тестовый этап');
  await confirmClick(page,movedStage.getByRole('button',{name:'Удалить'}));
  await tab(page,'Материалы');
  await expect(movedLink.getByLabel('Название ссылки')).toHaveValue('Коммит теста');
  await confirmClick(page,movedLink.getByRole('button',{name:'Удалить'}));
  await save(page);
  await page.reload();
  await expect(page.locator('#ap-name')).toHaveText('Локальный проект V1');
  await expect(page.locator('#ap-log h3')).toHaveText(source.stages.map(stage=>stage.title));
  await expect(page.locator('#ap-links a')).toHaveText(source.links.map(link=>link.title));
  await page.locator('#ap-back').click();await page.getByRole('button',{name:'Поиск',exact:true}).click();await page.locator('#project-search').fill('локальный');const card=page.getByRole('link',{name:'Локальный проект V1'});await expect(card).toBeVisible();await expect(card).toContainText('Новая карточка');await expect(card).toContainText('Тестовый статус');
  await card.click();await expect(page).toHaveURL(url+'#projects/arefevpro');
 });
});

test('JSON прототипа, пустые разделы, перенос JSON и автономная читательская копия без локальных данных',async({page,browser},testInfo)=>{
 await withAuthor(page,async url=>{
  // Only test-created journal data in this isolated browser context.
  await page.goto(url+'#journal');await page.getByRole('button',{name:'Новая запись'}).click();await page.locator('#memory-new-post [name="title"]').fill('PRIVATE_JOURNAL_V1_TEST');await page.locator('#memory-new-post [name="text"]').fill('Тестовая локальная запись');await page.getByRole('button',{name:'Сохранить в браузере'}).click();await expect(page.locator('#memory-editor')).toBeHidden();
  await page.goto(url+'#projects/arefevpro');await open(page);await tab(page,'Экспорт');
  page.once('dialog',dialog=>dialog.accept());
  await choose(page,editor(page).getByRole('button',{name:'Загрузить данные (.json)'}),{name:'prototype.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))});
  await expect(getField(page,'Название')).toHaveValue(source.name);
  await tab(page,'Экспорт');const empty={...source,name:'Импорт V1',about:unique+'\n\nАбзац',stages:[],links:[],photos:[]};
  page.once('dialog',dialog=>dialog.accept());await choose(page,editor(page).getByRole('button',{name:'Загрузить данные (.json)'}),{name:'empty.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(empty))});
  await expect(getField(page,'Название')).toHaveValue('Импорт V1');await expect(page.locator('#ap-steps')).toBeHidden();await expect(page.locator('#ap-files')).toBeHidden();await expect(page.locator('.ap-tabs [data-go="steps"]')).toBeHidden();await expect(page.locator('.ap-tabs [data-go="files"]')).toBeHidden();
  await save(page);await page.reload();await expect(page.locator('#ap-name')).toHaveText('Импорт V1');await expect(page.locator('#ap-steps')).toBeHidden();
  await open(page);await tab(page,'Этапы');await editor(page).getByRole('button',{name:'＋ Добавить этап'}).click();await page.locator('#std-stages0').getByLabel('Дата или версия').fill('v-test');await page.locator('#std-stages0').getByLabel('Заголовок этапа').fill('Новый этап');await page.locator('#std-stages0').getByLabel('Описание этапа').fill('Проверка переноса');await expect(page.locator('#ap-steps')).toBeVisible();await expect(page.locator('.ap-tabs [data-go="steps"]')).toBeVisible();
  await tab(page,'Материалы');await editor(page).getByRole('button',{name:'＋ Добавить ссылку'}).click();await page.locator('#std-links0').getByLabel('Название ссылки').fill('Ссылка');await page.locator('#std-links0').getByLabel('Адрес ссылки').fill('https://example.com/project');
  const image=await png('#2387ad');await choose(page,editor(page).getByRole('button',{name:'＋ Добавить фото или скриншот'}),{name:'unique-v1.png',mimeType:'image/png',buffer:image});await expect(page.locator('#std-photos0')).toBeVisible();await expect(page.locator('#ap-files')).toBeVisible();await expect(page.locator('.ap-tabs [data-go="files"]')).toBeVisible();await save(page);
  await open(page);await tab(page,'Этапы');await confirmClick(page,page.locator('#std-stages0').getByRole('button',{name:'Удалить'}));await expect(page.locator('#ap-steps')).toBeHidden();
  await tab(page,'Материалы');await confirmClick(page,page.locator('#std-links0').getByRole('button',{name:'Удалить'}));await confirmClick(page,page.locator('#std-photos0').getByRole('button',{name:'Удалить'}));await expect(page.locator('#ap-files')).toBeHidden();
  await confirmClick(page,editor(page).getByRole('button',{name:'Отменить'}));await expect(page.locator('#ap-steps')).toBeVisible();await expect(page.locator('#ap-files')).toBeVisible();
  await open(page);await tab(page,'Экспорт');const json=await download(page,'Скачать данные (.json)'),data=JSON.parse(json);expect(data.about).toContain(unique);expect(data.photos[0].src).toBe('data:image/png;base64,'+image.toString('base64'));expect(data.stages.map(s=>s.title)).toEqual(['Новый этап']);
  page.once('dialog',dialog=>dialog.accept());const html=await download(page,'Скачать страницу (.html)');const reader=html.toString();expect(reader).not.toContain('PRIVATE_JOURNAL_V1_TEST');expect(reader).not.toContain('id="project-editor-code"');expect(reader).not.toContain('id="memory-editor-code"');expect(reader).not.toContain('indexedDB');expect(reader).not.toContain('new EventSource');expect(reader).toContain(data.photos[0].src);expect(fs.readFileSync(offline,'utf8')).not.toContain('АРЕФЕВ-ТЕСТ-V1');expect(fs.readFileSync(offline,'utf8')).not.toContain(data.photos[0].src);
  const file=testInfo.outputPath('reader.html');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,html);
  const clean=await browser.newContext({viewport:page.viewportSize(),reducedMotion:'reduce'});const imported=await clean.newPage(),errors=[];imported.on('pageerror',error=>errors.push(error.message));imported.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
  try{
   await imported.goto(url+'#projects/arefevpro');await expect(imported.locator('#ap-name')).toHaveText('AREFEVPRO');await open(imported);await tab(imported,'Экспорт');
   imported.once('dialog',dialog=>dialog.accept());await choose(imported,editor(imported).getByRole('button',{name:'Загрузить данные (.json)'}),{name:'export.json',mimeType:'application/json',buffer:json});await expect(getField(imported,'Название')).toHaveValue('Импорт V1');await save(imported);await imported.reload();await expect(imported.locator('#ap-name')).toHaveText('Импорт V1');await open(imported);await tab(imported,'Экспорт');expect(JSON.parse(await download(imported,'Скачать данные (.json)'))).toEqual(data);
   await editor(imported).getByRole('button',{name:'Отменить'}).click();await clean.setOffline(true);await imported.goto(pathToFileURL(file).href);await expect(imported).toHaveURL(/#projects\/arefevpro$/);await expect(imported.locator('#ap-name')).toHaveText('Импорт V1');await expect(imported.locator('#ap-about')).toContainText(unique);await expect(imported.locator('#ap-photos img')).toHaveAttribute('src',data.photos[0].src);await expect(imported.locator('#ap-edit')).toHaveCount(0);await expect(imported.locator('#memory-new')).toHaveCount(0);expect(await imported.evaluate(()=>window.projectInjected)).toBeUndefined();expect(errors).toEqual([]);
  }finally{await clean.close()}
  await editor(page).getByRole('button',{name:'Отменить'}).click();await page.goto(url+'#journal');await expect(page.getByRole('link',{name:'PRIVATE_JOURNAL_V1_TEST'})).toBeVisible();
 });
});

test('повреждённые JSON, небезопасные ссылки и слишком большие изображения отклоняются без потери черновика',async({page},testInfo)=>{
 await withAuthor(page,async()=>{
  await open(page);await getField(page,'Название').fill('Сохранить текущий текст');await tab(page,'Экспорт');
  const importer=editor(page).getByRole('button',{name:'Загрузить данные (.json)'});
  for(const [object,message] of [[{schema:'wrong'},'формата arefevpro-project-1'],[{...source,links:[{title:'Плохая ссылка',url:'javascript:alert(1)'}]},'HTTP- или HTTPS-адрес'],[{...source,photos:[{title:'Повреждённый снимок',src:'data:image/png;base64,'+Buffer.from([137,80,78,71,13,10,26,10]).toString('base64')}]},'декодировать снимок']]){
   await choose(page,importer,{name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(object))});await expect(page.locator('#std-note')).toContainText(message);await expect(page.locator('#ap-name')).toHaveText('Сохранить текущий текст');
  }
  const big=testInfo.outputPath('oversize.json');fs.mkdirSync(path.dirname(big),{recursive:true});const fd=fs.openSync(big,'w');fs.ftruncateSync(fd,80_000_001);fs.closeSync(fd);
  await choose(page,importer,big);await expect(page.locator('#std-note')).toContainText('80 МБ');
  await tab(page,'Материалы');const uploader=editor(page).getByRole('button',{name:'＋ Добавить фото или скриншот'});
  await choose(page,uploader,{name:'large.png',mimeType:'image/png',buffer:Buffer.alloc(3_000_001)});await expect(page.locator('#std-note')).toContainText('3 МБ');
  await choose(page,uploader,{name:'fake.png',mimeType:'image/png',buffer:Buffer.from('not a PNG')});await expect(page.locator('#std-note')).toContainText('формату изображения');
  await expect(page.locator('#std-photos0')).toHaveCount(0);await tab(page,'Страница');await expect(getField(page,'Название')).toHaveValue('Сохранить текущий текст');await confirmClick(page,editor(page).getByRole('button',{name:'Отменить'}));await expect(page.locator('#ap-name')).toHaveText('AREFEVPRO');
 });
});

test('две вкладки: устаревшие правки сохраняются в сеансе и не перезаписывают более свежую запись',async({page})=>{
 await withAuthor(page,async url=>{
  const other=await page.context().newPage(),errors=[];other.on('pageerror',error=>errors.push(error.message));
  try{
   await other.goto(url+'#projects/arefevpro');await open(page);await open(other);await getField(page,'Название').fill('Свежая версия');await getField(other,'Название').fill('Правка второй вкладки');await save(page);
   await editor(other).getByRole('button',{name:'Сохранить',exact:true}).click();await expect(editor(other)).toBeVisible();await expect(other.locator('#std-note')).toContainText('другой вкладке');expect(JSON.parse(await download(other,'Скачать данные (.json)')).name).toBe('Правка второй вкладки');
   await confirmClick(other,editor(other).getByRole('button',{name:'Загрузить сохранённую версию из браузера'}));await expect(getField(other,'Название')).toHaveValue('Свежая версия');await editor(other).getByRole('button',{name:'Отменить'}).click();await other.reload();await expect(other.locator('#ap-name')).toHaveText('Свежая версия');expect(errors).toEqual([]);
  }finally{await other.close()}
 });
});

test('недоступная IndexedDB: введённые правки не теряются, доступен JSON, сообщение об успехе отсутствует',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Denied','SecurityError')}}));
 await withAuthor(page,async()=>{
  await open(page);await getField(page,'Название').fill('Черновик без хранилища');await editor(page).getByRole('button',{name:'Сохранить',exact:true}).click();await expect(editor(page)).toBeVisible();await expect(page.locator('#std-note')).toContainText('не смог сохранить');expect(JSON.parse(await download(page,'Скачать данные (.json)')).name).toBe('Черновик без хранилища');await expect(page.locator('#ap-author-status')).not.toHaveText('Сохранено в браузере');await tab(page,'Страница');await expect(getField(page,'Название')).toHaveValue('Черновик без хранилища');await confirmClick(page,editor(page).getByRole('button',{name:'Отменить'}));await expect(page.locator('#ap-name')).toHaveText('AREFEVPRO');
 });
});

test('ошибка завершения транзакции: сохранённая версия остаётся, новый черновик можно экспортировать',async({page})=>{
 await withAuthor(page,async()=>{
  await open(page);await getField(page,'Название').fill('Сохранённая версия');await save(page);
  await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(this.name==='content')throw new DOMException('Quota test','QuotaExceededError');return original.apply(this,args)}});
  await open(page);await getField(page,'Название').fill('Новая версия при ошибке');await editor(page).getByRole('button',{name:'Сохранить',exact:true}).click();await expect(editor(page)).toBeVisible();await expect(page.locator('#std-note')).toContainText('не смог сохранить');expect(JSON.parse(await download(page,'Скачать данные (.json)')).name).toBe('Новая версия при ошибке');
  await confirmClick(page,editor(page).getByRole('button',{name:'Отменить'}));await expect(page.locator('#ap-name')).toHaveText('Сохранённая версия');await page.reload();await expect(page.locator('#ap-name')).toHaveText('Сохранённая версия');
 });
});

test('панель автора на десяти ширинах и в альбомной ориентации сохраняет поля и видимые кнопки',async({page})=>{
 await withAuthor(page,async()=>{
  await open(page);await getField(page,'Название').fill('Проверка размеров');
  for(const [width,height] of [[320,568],[390,844],[768,1024],[850,900],[851,900],[1280,720],[1440,900],[1600,900],[1920,1080],[2048,970],[844,390]]){
   await page.setViewportSize({width,height});await expect(editor(page)).toBeVisible();
   const geometry=await editor(page).evaluate(el=>{const box=el.getBoundingClientRect(),fields=el.querySelector('#std-fields'),foot=el.querySelector('.std-foot').getBoundingClientRect();return {left:box.left,right:box.right,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,footTop:foot.top,footBottom:foot.bottom,fieldsHeight:fields.clientHeight}});
   expect(geometry.left).toBeGreaterThanOrEqual(0);expect(geometry.right).toBeLessThanOrEqual(width+1);expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth+1);expect(geometry.footTop).toBeGreaterThanOrEqual(0);expect(geometry.footBottom).toBeLessThanOrEqual(height+1);expect(geometry.fieldsHeight).toBeGreaterThan(0);
   await expect(editor(page).getByRole('button',{name:'Сохранить',exact:true})).toBeVisible();await expect(editor(page).getByRole('button',{name:'Отменить',exact:true})).toBeVisible();await expect(getField(page,'Название')).toHaveValue('Проверка размеров');
  }
  await confirmClick(page,editor(page).getByRole('button',{name:'Отменить'}));await expect(page.locator('#ap-name')).toHaveText('AREFEVPRO');
 });
});

test('V1: черновик прежней версии перекрывает только авторский текст и сохраняется при экспорте',async({page})=>{
 await withAuthor(page,async()=>{
  await expect(page.locator('#ap-log h3')).toHaveText(source.stages.map(stage=>stage.title));
  const old={...source,lead:'Синтетический черновик прежней версии',stages:source.stages.slice(0,1)};
  await page.evaluate(async data=>{
   const store=createProjectDraftStore();
   try{await store.write(data,null)}finally{store.close()}
  },old);
  await page.reload();
  await expect(page.locator('#ap-intro')).toHaveText(old.lead);
  await expect(page.locator('#ap-log h3')).toHaveCount(1);
  await open(page);
  await tab(page,'Экспорт');
  expect(JSON.parse(await download(page,'Скачать данные (.json)'))).toEqual(old);
  await page.goto(pathToFileURL(offline).href+'#projects/arefevpro');
  await expect(page.locator('#ap-intro')).toHaveText(source.lead);
  await expect(page.locator('#ap-log h3')).toHaveText(source.stages.map(stage=>stage.title));
 });
});
