const {test,expect}=require('./browser.cjs');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const {startCombined}=require('../tools/dev-all.cjs');
const root=path.resolve(__dirname,'..');
const project='#projects/arefevpro',journal='#journal';
const marker='STUDIO_PRIVATE_TEST';
const studio=app=>app.config.author+'/studio/';
const author=app=>app.config.author+'/';
const site=app=>app.config.site+'/';
const owner=page=>page.locator('#owner-menu-button');
const drawer=page=>page.locator('#drawer');
async function withCombined(page,run){
 const app=await startCombined(root,{sitePort:0,studioPort:0});
 try{await run(app)}finally{await page.close();await app.close()}
}
async function openPanel(page,name){
 await expect(page.locator('#links [data-panel=home]')).toBeAttached();
 if(await page.locator('#hamb').isVisible())await page.locator('#hamb').click();
 await page.locator('#links [data-panel="'+name+'"]').click();
 await expect(drawer(page)).toBeVisible();
}
async function returnToSite(page){
 await expect(page.locator('#site-return')).toBeAttached();
 if(await page.locator('#hamb').isVisible())await page.locator('#hamb').click();
 await page.locator('#site-return').click();
}
async function dismissLeave(page,link){
 const dialogPromise=page.waitForEvent('dialog');
 page.once('dialog',async dialog=>{await dialog.dismiss()});
 await link.evaluate(a=>a.click());const dialog=await dialogPromise;expect(dialog.type()).toBe('beforeunload');
}

test('совместные маршруты, меню владельца, история и изоляция публичной сборки',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await withCombined(page,async app=>{
  const offline=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const publicHTML=await (await page.request.get(site(app))).text(),reader=await (await page.request.get(author(app)+'__project-reader')).text();
  expect(reader).toBe(offline);expect(offline).not.toContain('local-studio');expect(publicHTML).not.toContain('studio-catalog');expect(publicHTML).not.toContain('project-editor-code');expect(publicHTML).not.toContain('memory-editor-code');
  for(const name of ['studio','studio/','studio/assets/face.png','__project-reader','__studio-health','package.json'])expect((await page.request.get(site(app)+name)).status()).toBe(404);
  expect((await page.request.get(author(app)+'studio')).ok()).toBe(true);
  await page.goto(site(app)+project);await owner(page).focus();await page.keyboard.press('Enter');
  await expect(page.locator('#owner-menu-panel')).toContainText('Олег Арефьев');await expect(page.locator('#owner-project-link')).toBeVisible();
  await page.keyboard.press('Escape');await expect(owner(page)).toBeFocused();await expect(page.locator('#owner-menu-panel')).toBeHidden();
  await owner(page).click();await page.locator('#owner-studio-link').click();await expect(page).toHaveURL(/\/studio\/\?return=%23projects%2Farefevpro$/);
  await expect(page.locator('[data-project]:visible')).toHaveCount(3);await expect(page.locator('#site-return')).toHaveAttribute('href',site(app)+project);
  await page.getByRole('button',{name:'Все проекты',exact:true}).click();await expect(drawer(page)).toContainText('Robot Fix');
  await drawer(page).getByRole('button',{name:/Robot Fix/}).click();await expect(drawer(page).getByRole('link',{name:'Открыть на сайте'})).toHaveAttribute('href',site(app)+'#projects/robot-fix');await expect(drawer(page).getByRole('link',{name:'Редактировать'})).toHaveCount(0);
  await page.locator('#close').click();await returnToSite(page);await expect(page).toHaveURL(site(app)+project);
  await page.goBack();await expect(page).toHaveURL(/\/studio\/\?return=/);await page.goForward();await expect(page).toHaveURL(site(app)+project);
  await page.goto(site(app)+'#projects/robot-fix');await owner(page).click();await expect(page.locator('#owner-project-link')).toHaveCount(0);await page.locator('header .brand').click({position:{x:1,y:1}});await expect(page.locator('#owner-menu-panel')).toBeHidden();
  await page.goto(studio(app)+'?return=https%3A%2F%2Fexample.com');await expect(page.locator('#site-return')).toHaveAttribute('href',site(app));await page.reload();await expect(page.locator('[data-project]:visible')).toHaveCount(3);
 });
});

test('проект Studio: сохранение этапа, предупреждение при уходе, экспорт и возврат',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await withCombined(page,async app=>{
  await page.goto(studio(app));await page.locator('[data-project=arefevpro]').click();await drawer(page).getByRole('link',{name:'Редактировать',exact:true}).click();
  const editor=page.locator('#studio');await expect(editor).toBeVisible();await expect(page).toHaveURL(/\?return=#projects\/arefevpro$/);await expect(editor).toContainText('Сохранение локальное');
  const name=editor.getByLabel('Название',{exact:true});await name.fill(marker);await dismissLeave(page,editor.getByRole('link',{name:'В Studio'}));await expect(name).toHaveValue(marker);
  await editor.getByRole('button',{name:'Этапы',exact:true}).click();await editor.getByRole('button',{name:'＋ Добавить этап'}).click();const stage=editor.locator('[id^="std-stages"]').last();
  await stage.getByLabel('Дата или версия').fill('v-test');await stage.getByLabel('Заголовок этапа').fill(marker+' stage');await stage.getByLabel('Описание этапа').fill('Проверка интеграции');
  await editor.getByRole('button',{name:'Сохранить',exact:true}).click();await expect(editor).toBeHidden();await page.reload();await expect(page.locator('#ap-name')).toHaveText(marker);await expect(page.locator('#ap-log')).toContainText(marker+' stage');await expect(editor).toBeHidden();
  await page.locator('#ap-edit').click();await editor.getByRole('button',{name:'Экспорт',exact:true}).click();
  let downloading=page.waitForEvent('download');await editor.getByRole('button',{name:'Скачать данные (.json)'}).click();let file=await downloading;expect(JSON.parse(fs.readFileSync(await file.path(),'utf8')).name).toBe(marker);
  page.once('dialog',d=>d.accept());downloading=page.waitForEvent('download');await editor.getByRole('button',{name:'Скачать страницу (.html)'}).click();file=await downloading;
  const exported=fs.readFileSync(await file.path(),'utf8');expect(exported).toContain(marker);for(const token of ['local-studio','studio-catalog','indexedDB','new EventSource','memory-editor-code','project-editor-code'])expect(exported).not.toContain(token);
  await editor.getByRole('link',{name:'В Studio'}).click();await expect(page).toHaveURL(studio(app));await returnToSite(page);await expect(page).toHaveURL(site(app));
  await page.goto(site(app)+project);await expect(page.locator('#ap-name')).toHaveText('AREFEVPRO');expect(await (await page.request.get(site(app))).text()).not.toContain(marker);
 });
});

test('журнал Studio: фото, отмена ухода, сохранение, публичная лента и удаление',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await withCombined(page,async app=>{
  await page.goto(site(app)+journal);await owner(page).click();await page.locator('#owner-studio-link').click();await openPanel(page,'book');await expect(drawer(page)).toContainText('Демонстрационная заметка');await drawer(page).getByRole('link',{name:'Новая запись',exact:true}).click();
  const editor=page.locator('#memory-editor'),field=editor.locator('[name=title]');await expect(editor).toBeVisible();await expect(page).toHaveURL(/\?return=%23journal#journal$/);
  await field.fill(marker);await editor.locator('[name=text]').fill('Тестовая запись Studio');await editor.locator('[name=media]').setInputFiles(path.join(root,'assets/memory-snow.webp'));
  await dismissLeave(page,editor.getByRole('link',{name:'В Studio'}));await expect(field).toHaveValue(marker);await expect(editor.locator('[name=media]')).not.toHaveValue('');
  await editor.getByRole('button',{name:'Сохранить в браузере'}).click();await expect(editor).toBeHidden();await page.reload();await expect(page.getByRole('link',{name:marker,exact:true})).toBeVisible();await expect(editor).toBeHidden();
  await owner(page).click();await page.locator('#owner-studio-link').click();await returnToSite(page);await expect(page).toHaveURL(site(app)+journal);await expect(page.getByRole('link',{name:marker,exact:true})).toHaveCount(0);
  await page.goto(author(app)+journal);await page.getByRole('link',{name:marker,exact:true}).click();await expect(page.locator('.memory-viewer img')).toHaveAttribute('src',/^blob:/);page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Удалить локальную запись'}).click();await expect(page.getByRole('link',{name:marker,exact:true})).toHaveCount(0);
 });
});

test('заметки, файлы, задачи, поиск, демопочта и предупреждение о потере сеанса',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await withCombined(page,async app=>{
  const requests=[];page.on('request',req=>requests.push(req.url()));await page.goto(studio(app));await page.locator('#note').fill(marker);await page.locator('#upload').setInputFiles({name:'studio-test.txt',mimeType:'text/plain',buffer:Buffer.from('test')});await page.locator('#note').press('Enter');
  await openPanel(page,'inbox');await drawer(page).getByRole('button',{name:new RegExp(marker)}).click();await expect(drawer(page)).toContainText('studio-test.txt');await page.locator('#close').click();
  await openPanel(page,'tasks');await drawer(page).getByLabel('Название задачи').fill('STUDIO_TASK');await drawer(page).getByRole('button',{name:'Добавить задачу'}).click();await drawer(page).getByLabel('STUDIO_TASK').check();await page.locator('#close').click();
  const prefix='Заметка '.repeat(12).trimEnd();
  const fullText=prefix+' продолжение STUDIO_TAIL';
  await page.locator('#note').fill(fullText);
  await page.locator('#note').press('Enter');
  await page.keyboard.press('Control+k');
  const search=drawer(page).getByLabel('Найти в Studio');
  await search.fill('STUDIO_NO_SUCH_MATCH');
  await expect(drawer(page).getByText('Совпадений нет',{exact:true})).toBeVisible();
  await search.fill('STUDIO_TAIL');
  await expect(drawer(page)).not.toContainText('Совпадений нет');
  await expect(drawer(page).locator('.block strong')).toHaveText(prefix+'…');
  await drawer(page).locator('.block').click();
  await expect(drawer(page)).toContainText(fullText);
  await page.locator('#close').click();
  await page.keyboard.press('Control+k');await drawer(page).getByLabel('Найти в Studio').fill('Robot Fix');await drawer(page).getByRole('button',{name:/Robot Fix/}).click();await expect(drawer(page)).toContainText('Robot Fix');await page.locator('#close').click();
  await openPanel(page,'mail');await drawer(page).getByRole('button',{name:/Заказ ESP32-S3 собран/}).click();await drawer(page).getByRole('button',{name:'Разобрать с ИИ'}).click();await expect(drawer(page)).toContainText('Пример ответа ИИ');await drawer(page).getByRole('button',{name:'Создать задачу'}).click();await expect(drawer(page)).toContainText('Проверить 4 платы');await page.locator('#close').click();
  if(await page.locator('#hamb').isVisible())await page.locator('#hamb').click();await dismissLeave(page,page.locator('#site-return'));await expect(page).toHaveURL(studio(app));expect(requests.every(url=>url.startsWith(app.config.author)||url.startsWith('data:')||url.startsWith('blob:'))).toBe(true);
 });
});

test('переход портрета, одноразовый флаг, пауза и уменьшение движения',async({page})=>{
 await withCombined(page,async app=>{
  await page.addInitScript(()=>{window.flowSeen=false;new MutationObserver(()=>{if(document.querySelector('#studio-arrival'))window.flowSeen=true}).observe(document,{subtree:true,childList:true})});
  await page.goto(site(app));await owner(page).click();await page.locator('#owner-studio-link').click();await expect(page).toHaveURL(studio(app));await expect.poll(()=>page.evaluate(()=>window.flowSeen)).toBe(true);await expect(page.locator('#studio-arrival')).toHaveCount(0);
  await page.reload();expect(await page.evaluate(()=>window.flowSeen)).toBe(false);await page.locator('#touch').click();await expect(page.locator('#status')).toContainText('Слушаю');await expect(page.locator('#status')).toContainText('Думаю',{timeout:5000});await expect(page.locator('#status')).toContainText('Отвечаю',{timeout:5000});
  await page.locator('#pause').click();await expect(page.locator('#pause')).toHaveAttribute('aria-pressed','true');await page.locator('#zoom').click();await expect(page.locator('body')).toHaveClass(/zoom/);await page.keyboard.press('Escape');await expect(page.locator('body')).not.toHaveClass(/zoom/);
  await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#pause').click();await expect(page.locator('#pause')).toHaveAttribute('aria-pressed','true');await returnToSite(page);await expect(page).toHaveURL(site(app));await owner(page).click();await page.locator('#owner-studio-link').click();await expect(page).toHaveURL(studio(app));expect(await page.evaluate(()=>window.flowSeen)).toBe(false);
 });
});

test('запасная отрисовка Studio и остановка кадров при паузе и скрытии',async({page})=>{
 await page.addInitScript(()=>{window.frames=0;window.hideTest=false;Object.defineProperty(document,'hidden',{get:()=>window.hideTest});const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type.startsWith('webgl'))return null;return orig.call(this,type,...args)};const clear=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.id==='wave')window.frames++;return clear.apply(this,args)}});
 await withCombined(page,async app=>{
  await page.goto(studio(app));await expect(page.locator('[data-renderer]')).toHaveAttribute('data-renderer','software');const frames=()=>page.evaluate(()=>window.frames);await expect.poll(frames).toBeGreaterThan(1);
  await page.locator('#pause').click();await page.waitForTimeout(100);const paused=await frames();await page.waitForTimeout(180);expect(await frames()).toBe(paused);
  await page.locator('#pause').click();await expect.poll(frames).toBeGreaterThan(paused);await page.evaluate(()=>{window.hideTest=true;document.dispatchEvent(new Event('visibilitychange'))});const hidden=await frames();await page.waitForTimeout(180);expect(await frames()).toBe(hidden);await page.evaluate(()=>{window.hideTest=false;document.dispatchEvent(new Event('visibilitychange'))});await expect.poll(frames).toBeGreaterThan(hidden);
  await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});await page.reload();await expect(page.locator('[data-renderer]')).toHaveAttribute('data-renderer','static');await openPanel(page,'book');await expect(drawer(page).getByRole('link',{name:'Новая запись'})).toBeVisible();
 });
});

test('адаптивность сайта и Studio на семи ширинах',async({page})=>{
 test.setTimeout(90000);await page.emulateMedia({reducedMotion:'reduce'});
 await withCombined(page,async app=>{
  for(const width of [320,390,768,1024,1280,1440,2048]){
   await page.setViewportSize({width,height:width<960?844:900});await page.goto(site(app));await owner(page).click();await expect(page.locator('#owner-studio-link')).toBeVisible();
   const geometry=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();return {w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,brand:box('.brand').right,controls:box('.controls').left,menuLeft:box('#owner-menu-panel').left,menuRight:box('#owner-menu-panel').right}});
   expect(geometry.scroll,`site ${width}`).toBeLessThanOrEqual(geometry.w+1);expect(geometry.brand,`header ${width}`).toBeLessThanOrEqual(geometry.controls+1);expect(geometry.menuLeft).toBeGreaterThanOrEqual(-1);expect(geometry.menuRight).toBeLessThanOrEqual(geometry.w+1);
   await page.locator('#owner-studio-link').click();await expect(page).toHaveURL(studio(app));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),`Studio ${width}`).toBe(true);await expect(page.locator('#note')).toBeVisible();await openPanel(page,'book');await expect(drawer(page).getByRole('link',{name:'Новая запись'})).toBeVisible();await page.locator('#close').click();
  }
 });
});

test('конфликт порта и корректный перезапуск пары серверов',async({})=>{
 const foreign=http.createServer((_,res)=>res.end('foreign'));foreign.listen(0,'127.0.0.1');await once(foreign,'listening');const occupied=foreign.address().port;
 try{await expect(startCombined(root,{sitePort:0,studioPort:occupied})).rejects.toMatchObject({code:'EADDRINUSE',port:occupied});expect(await (await fetch(`http://127.0.0.1:${occupied}/`)).text()).toBe('foreign')}finally{await new Promise(resolve=>foreign.close(resolve))}
 const first=await startCombined(root,{sitePort:0,studioPort:0}),ports=[first.site.address().port,first.author.address().port];await first.close();
 const proc=spawn(process.execPath,['tools/dev-all.cjs','--site-port',String(ports[0]),'--studio-port',String(ports[1])],{cwd:root,stdio:['ignore','pipe','pipe']});const exited=once(proc,'exit');let output='';proc.stdout.on('data',data=>{output+=data});proc.stderr.on('data',data=>{output+=data});
 try{await expect.poll(()=>output).toContain('Ctrl+C');const stream=await fetch(`http://127.0.0.1:${ports[0]}/__updates`);expect(stream.ok).toBe(true);proc.kill('SIGINT');expect(await exited).toEqual([0,null]);await stream.body.cancel();const next=await startCombined(root,{sitePort:ports[0],studioPort:ports[1]});await next.close()}finally{if(proc.exitCode===null)proc.kill('SIGTERM')}
});

test('недоступная Studio и повторная попытка без перехода при ручной паузе',async({page})=>{
 await page.addInitScript(()=>{const original=window.fetch;window.studioOffline=true;window.fetch=function(url,...args){if(window.studioOffline&&String(url).endsWith('/__studio-health'))return Promise.reject(new TypeError('Test offline'));return original.call(this,url,...args)};window.flowSeen=false;new MutationObserver(()=>{if(document.querySelector('#studio-arrival'))window.flowSeen=true}).observe(document,{subtree:true,childList:true})});
 await withCombined(page,async app=>{
  await page.goto(site(app));await owner(page).click();await page.locator('#owner-studio-link').click();await expect(page.locator('#owner-menu-status')).toContainText('Studio недоступна');await expect(page).toHaveURL(site(app));await page.keyboard.press('Escape');await page.keyboard.press('p');await expect(page.locator('body')).toHaveClass(/paused/);
  await page.evaluate(()=>window.studioOffline=false);await owner(page).click();await page.locator('#owner-studio-link').click();await expect(page).toHaveURL(studio(app));expect(await page.evaluate(()=>window.flowSeen)).toBe(false);
 });
});

test('совместное обновление исходников не стирает открытый черновик',async({page})=>{
 const fixture=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'arefevpro-studio-test-'));
 let app;
 try{
  for(const name of ['src','assets','studio'])fs.cpSync(path.join(root,name),path.join(fixture,name),{recursive:true});
  app=await startCombined(fixture,{sitePort:0,studioPort:0});await page.emulateMedia({reducedMotion:'reduce'});await page.goto(author(app)+'?studioAction=project'+project);
  const editor=page.locator('#studio');await expect(editor).toBeVisible();const field=editor.getByLabel('Название',{exact:true});await field.fill(marker);
  await expect.poll(()=>page.evaluate(()=>updates.readyState)).toBe(1);
  fs.appendFileSync(path.join(fixture,'studio/ui.js'),'\n// isolated Studio update\n');await page.waitForTimeout(300);await expect(page.locator('#studio-reload-note')).toHaveCount(0);await expect(field).toHaveValue(marker);
  fs.appendFileSync(path.join(fixture,'src/scene.js'),'\n// isolated site update\n');await expect(page.locator('#studio-reload-note')).toHaveCount(1);await expect(field).toHaveValue(marker);await expect(editor).toBeVisible();
  await editor.getByRole('button',{name:'Сохранить',exact:true}).click();await expect(editor).toBeHidden();await page.locator('#studio-reload-note button').click();await expect(page.locator('#ap-name')).toHaveText(marker);await expect(page.locator('#studio-reload-note')).toHaveCount(0);
 }finally{await page.close();await app?.close();fs.rmSync(fixture,{recursive:true,force:true})}
});
