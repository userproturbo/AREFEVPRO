'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const { randomUUID, randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const { expect } = require('@playwright/test');
const { root, setup, load, compose, succeeded, verifyBinding, command } = require('./local-env.cjs');
const { startLocal } = require('./dev-local.cjs');
const { backup, restoreCheck } = require('./local-backup.cjs');
const marker = 'STUDIO_TEST_' + randomBytes(8).toString('hex');
const pass = message => console.log('PASS', message);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function ports() {
  const servers = Array.from({ length: 4 }, () => net.createServer());
  try { await Promise.all(servers.map(server => new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); }))); return servers.map(server => server.address().port); }
  finally { await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve)))); }
}
function headers(origin, additional = {}) { return { 'x-arefevpro-request': 'studio', ...(origin ? { Origin: origin, 'Content-Type': 'application/json' } : {}), ...additional }; }
async function call(app, route, body, extraHeaders) {
  const response = await fetch(app.config.author + '/api/v1/' + route, { method: body === undefined ? 'GET' : 'POST', headers: extraHeaders || headers(body === undefined ? null : app.config.author), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json(), headers: response.headers };
}
async function count(app) { const result = await call(app,'notes?limit=1');assert.equal(result.status,200);return result.data.total; }
async function panel(page, key) { if (await page.locator('#hamb').isVisible()) await page.locator('#hamb').tap(); await page.locator(`#links [data-panel=${key}]`).click(); await expect(page.locator('#drawer')).toBeVisible(); }
async function draft(page,value) { await page.locator('#note').fill(value); await page.getByRole('button',{name:'Сохранить во входящие'}).click(); }
async function memory(app, label) {
  const rss = succeeded(command('ps',['-o','rss=','-p',String(app.child.pid)]),'Не удалось измерить память API.');
  const container = succeeded(compose(app.settings,['ps','-q','db']),'Не удалось получить контейнер.');
  const stats = succeeded(command('docker',['stats','--no-stream','--format','{{.MemUsage}}',container]),'Не удалось измерить память PostgreSQL.');
  console.log(`MEMORY ${label}: API ${(Number(rss)/1024).toFixed(1)} MiB, PostgreSQL ${stats}`);
}
async function waitHealth(app, expected) {
  const until=Date.now()+25_000;
  while(Date.now()<until){try{if((await call(app,'ready')).status===expected)return}catch{}await pause(400)}throw Error('Состояние готовности не изменилось.');
}
async function verifyHost(app) {
  const status=await new Promise((resolve,reject)=>{const req=http.get({hostname:'127.0.0.1',port:app.settings.studioPort,path:'/api/v1/notes',headers:{Host:'evil.example','x-arefevpro-request':'studio'}},res=>{res.resume();resolve(res.statusCode)});req.on('error',reject);});assert.equal(status,403);
}
async function verifySearch(page, app, uiValue) {
  const drawer = page.locator('#drawer');
  const search = drawer.getByLabel('Найти в Studio');
  const empty = drawer.getByText('Совпадений нет', { exact: true });
  const cards = drawer.locator('.block strong');
  const endpoint = '**/api/v1/notes/search';
  const missing = marker + ' нет результата';
  let arrived = false;
  const release = Promise.withResolvers();
  await page.route(endpoint, async route => {
    const response = await route.fetch();
    arrived = true;
    await release.promise;
    await route.fulfill({ response });
  }, { times: 1 });
  await page.keyboard.press('Control+k');
  try {
    await search.fill(missing);
    await expect(drawer.getByRole('status')).toHaveText('Загрузка…');
    await expect.poll(() => arrived).toBe(true);
    await expect(empty).toHaveCount(0);
  } finally { release.resolve(); }
  await expect(empty).toHaveCount(1);
  await expect(cards).toHaveCount(0);

  await search.fill(uiValue);
  await expect(cards).toHaveText(uiValue);
  await expect(empty).toHaveCount(0);
  await search.fill(marker + ' временное вложение');
  await expect(cards).toHaveText(marker + ' временное вложение');
  await expect(drawer.getByRole('status')).toHaveCount(0);
  await expect(drawer).not.toContainText('Совпадений');
  await search.fill('ESP32-S3');
  await expect(drawer).toContainText('Найдено заметок: 3');
  await expect(drawer).toContainText('Заказ ESP32-S3 собран');
  await expect(empty).toHaveCount(0);
  pass('Поиск: ожидание, пустая выдача, только БД, только вкладка и оба источника');

  await page.route(endpoint, route => route.fulfill({ status: 503, json: {} }), { times: 1 });
  await search.fill(missing);
  const retry = drawer.getByRole('button', { name: 'Повторить' });
  await expect(retry).toBeVisible();
  await expect(empty).toHaveCount(0);
  await retry.click();
  await expect(empty).toHaveCount(1);
  await search.fill(missing + ' ещё');
  await search.fill(uiValue);
  await expect(cards).toHaveText(uiValue);
  await expect(empty).toHaveCount(0);
  await page.locator('#close').click();
  pass('Ошибка поиска, повтор и смена запроса без ложного пустого результата');

  const prefix = 'Заметка '.repeat(12).trimEnd();
  const full = prefix + ' продолжение\n' + marker + ' хвост';
  assert.equal((await call(app, 'notes', { text: full, requestId: randomUUID() })).status, 201);
  await panel(page, 'inbox');
  await expect(cards.first()).toHaveText(prefix + '…');
  await expect(drawer.getByText('😀'.repeat(100) + '…', { exact: true })).toHaveCount(1);
  await page.locator('#close').click();
  await page.keyboard.press('Control+k');
  await search.fill(marker + ' хвост');
  await expect(cards).toHaveText(prefix + '…');
  await expect(empty).toHaveCount(0);
  await cards.click();
  await expect(drawer.locator('small')).toContainText('Сохранено в базе');
  assert.equal(await drawer.locator('p').textContent(), full);
  await page.locator('#close').click();
  pass('Многоточие, граница слова, длинный Unicode, поиск по окончанию и точный полный текст');
}
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'arefevpro-studio02a-test-'));
  process.env.AREFEVPRO_LOCAL_DIR=dir;
  process.env.AREFEVPRO_COMPOSE_PROJECT='arefevpro-studio-02a-test-'+randomBytes(4).toString('hex');
  const [dbPort,apiPort,sitePort,studioPort]=await ports();
  Object.assign(process.env,{AREFEVPRO_DB_PORT:String(dbPort),AREFEVPRO_API_PORT:String(apiPort),AREFEVPRO_SITE_PORT:String(sitePort),AREFEVPRO_STUDIO_PORT:String(studioPort)});
  setup();const configFile=path.join(dir,'secrets.json'),initial=fs.readFileSync(configFile);setup();assert(fs.readFileSync(configFile).equals(initial));assert.equal(fs.statSync(configFile).mode&0o777,0o600);pass('Первичная конфигурация и повторный запуск без перегенерации секретов');
  const settings=load();let app,browser;
  try{
    const foreign=net.createServer();foreign.listen(sitePort,'127.0.0.1');await once(foreign,'listening');try{await assert.rejects(startLocal(settings),/порт.*занят/i);assert(foreign.listening)}finally{await new Promise(resolve=>foreign.close(resolve))}pass('Занятый порт не останавливает чужой процесс');
    app=await startLocal(settings);assert.equal(await count(app),0);assert.equal((await call(app,'health')).status,200);assert.equal((await call(app,'ready')).status,200);verifyBinding(settings);await memory(app,'idle');pass('Чистая PostgreSQL, миграция, loopback и готовность');
    const role=succeeded(compose(settings,['exec','-T','db','psql','-U','arefevpro_app','-d','arefevpro','-At','-c',"SELECT rolsuper::text || ':' || rolcreatedb::text || ':' || rolcreaterole::text || ':' || has_schema_privilege(current_user,'public','CREATE')::text FROM pg_roles WHERE rolname=current_user"]),'Проверка роли не выполнена.');assert.equal(role,'false:false:false:false');pass('Роль API без прав DDL, superuser и создания БД/ролей');
    const value=`${marker} Заказал четыре платы ESP32-S3\nПривет 🌐 <script>window.studioInjected=true</script> 100%_`;
    const key=randomUUID(), payload={text:value,requestId:key};
    const pair=await Promise.all([call(app,'notes',payload),call(app,'notes',payload)]);assert.deepEqual(pair.map(x=>x.status).sort(),[200,201]);assert.equal(pair[0].data.id,pair[1].data.id);assert.equal(await count(app),1);assert.equal((await call(app,'notes',{text:'Другой текст',requestId:key})).status,409);
    const distinct=await call(app,'notes',{text:value,requestId:randomUUID()});assert.equal(distinct.status,201);assert.notEqual(distinct.data.id,pair[0].data.id);pass('Параллельное сохранение, повтор ключа, конфликт и два намеренных одинаковых текста');
    const invalid=[{text:'   ',requestId:randomUUID()},{text:'😀'.repeat(10001),requestId:randomUUID()},{text:'x',requestId:randomUUID(),ownerId:randomUUID()},{text:'\u0000',requestId:randomUUID()}];for(const body of invalid)assert.equal((await call(app,'notes',body)).status,400);
    const max=await call(app,'notes',{text:'😀'.repeat(10000),requestId:randomUUID()});assert.equal(max.status,201);assert.equal(Array.from(max.data.text).length,10000);
    assert.equal((await call(app,'notes',{text:'a'.repeat(140000),requestId:randomUUID()})).status,413);assert.equal((await call(app,'notes/'+randomUUID())).status,404);pass('Unicode, лимиты тела, пустой ввод, лишние поля и неизвестный ID');
    for(const query of ['ЗАКАЗАЛ','esp32-s3','100%_']){const result=await call(app,'notes/search',{query});assert.equal(result.status,200);assert.equal(result.data.total,2)}
    const first=await call(app,'notes?limit=1');assert(first.data.nextCursor);const next=await call(app,'notes?limit=1&cursor='+encodeURIComponent(first.data.nextCursor));assert.equal(next.status,200);assert.notEqual(first.data.items[0].id,next.data.items[0].id);assert.equal((await call(app,'notes?cursor=invalid')).status,400);pass('Полный поиск, регистронезависимая кириллица, символы %/_ и устойчивый курсор');
    for(const origin of [app.config.site,'null','https://example.com',null])assert.equal((await call(app,'notes',{text:'forbidden',requestId:randomUUID()},headers(origin))).status,403);
    assert.equal((await call(app,'notes',undefined,headers(app.config.site))).status,403);assert.equal((await call(app,'notes',undefined,{})).status,403);assert.equal((await call(app,'notes',undefined,headers(null,{'sec-fetch-site':'cross-site'}))).status,403);await verifyHost(app);
    const wrongType=await fetch(app.config.author+'/api/v1/notes',{method:'POST',headers:{...headers(app.config.author),'Content-Type':'text/plain'},body:'x'});assert.equal(wrongType.status,415);
    assert.equal((await fetch(app.config.site+'/api/v1/notes',{headers:headers(null)})).status,404);assert.equal((await fetch(`http://127.0.0.1:${apiPort}/api/v1/notes`,{headers:headers(null)})).status,403);assert.equal((await call(app,'notes')).headers.get('cache-control'),'no-store');pass('Изоляция публичного сайта, Host, Origin, внутренний API и чтение');
    const publicHtml=await (await fetch(app.config.site)).text(),reader=await(await fetch(app.config.author+'/__project-reader')).text();assert(!publicHtml.includes(marker));assert(!reader.includes(marker));assert.equal(reader,fs.readFileSync(path.join(root,'index.html'),'utf8'));
    browser=await chromium.launch({channel:'chromium'});const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'}),page=await context.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource/.test(message.text()))errors.push(message.text())});
    await page.goto(app.config.author+'/studio/');await expect(page.locator('#count-inbox')).toHaveText('3');await panel(page,'inbox');await expect(page.locator('#drawer')).not.toContainText('Продумать главную страницу Studio');await expect(page.locator('#drawer')).toContainText('Сохранённые заметки');await page.locator('#drawer').getByRole('button',{name:new RegExp(marker+' Заказал')}).first().click();await expect(page.locator('#drawer')).toContainText('<script>window.studioInjected=true</script>');assert.equal(await page.evaluate(()=>window.studioInjected),undefined);await page.locator('#close').click();
    const uiValue = marker + ' потерянный ответ ESP32-S3';
    const revised = marker + ' новая версия после потери ответа';
    const notesEndpoint = '**/api/v1/notes';
    const writes = [];
    const originalCount = await count(app);
    await page.route(notesEndpoint, async route => {
      if (route.request().method() !== 'POST') return route.continue();
      writes.push(route.request().postDataJSON());
      const response = await route.fetch();
      const expectedStatus = writes.length === 2 ? 200 : 201;
      assert.equal(response.status(), expectedStatus);
      if (writes.length === 1) await route.abort();
      else await route.fulfill({ response });
    });
    await draft(page, uiValue);
    const saveStatus = page.locator('#note-persistence-status');
    await expect(saveStatus).toContainText('повторной отправки');
    await expect(page.locator('#note')).toHaveValue(uiValue);
    await draft(page, revised);
    await expect(saveStatus).toContainText('Предыдущая версия могла уже сохраниться');
    assert.equal(writes.length, 1);
    await page.getByRole('button', { name: 'Повторить отправку предыдущей версии' }).click();
    await expect(saveStatus).toContainText('Текущий текст остался в поле и ещё не сохранён');
    await expect(page.locator('#note')).toHaveValue(revised);
    assert.deepEqual(writes[1], writes[0]);
    assert.equal(await count(app), originalCount + 1);
    await page.getByRole('button', { name: 'Сохранить во входящие' }).click();
    await expect(page.locator('#note')).toHaveValue('');
    assert.equal(writes[2].text, revised);
    assert.notEqual(writes[2].requestId, writes[0].requestId);
    await page.unroute(notesEndpoint);
    assert.equal((await call(app, 'notes/search', { query: uiValue })).data.total, 1);
    assert.equal((await call(app, 'notes/search', { query: revised })).data.total, 1);
    assert.equal(await count(app), originalCount + 2);
    pass('Потерянный ответ после commit: выбранный повтор не дублирует запись, новая версия сохраняется своим ключом');
    let release,received;const gate=new Promise(resolve=>release=resolve),arrived=new Promise(resolve=>received=resolve);await page.route('**/api/v1/notes',async route=>{if(route.request().method()!=='POST')return route.continue();const response=await route.fetch();received();await gate;await route.fulfill({response})});await draft(page,marker+' отправленный текст');await arrived;await page.locator('#note').fill(marker+' новый ввод');release();await expect(page.locator('#note-persistence-status')).toContainText('сохранена');await expect(page.locator('#note')).toHaveValue(marker+' новый ввод');await page.locator('#note').fill('');await page.unroute('**/api/v1/notes');pass('Успех очищает только отправленный текст');
    const beforeFile=await count(app);await page.locator('#note').fill(marker+' временное вложение');await page.locator('#upload').setInputFiles({name:'test.txt',mimeType:'text/plain',buffer:Buffer.from('synthetic')});await page.getByRole('button',{name:'Сохранить во входящие'}).click();await page.getByRole('button',{name:'Оставить временно'}).click();assert.equal(await count(app),beforeFile);await panel(page,'inbox');await expect(page.locator('#drawer')).toContainText('Временные заметки и вложения');await expect(page.locator('#drawer')).toContainText('test.txt');await page.locator('#close').click();
    await page.locator('#note').fill(marker+' текст без файла');await page.locator('#upload').setInputFiles({name:'another.txt',mimeType:'text/plain',buffer:Buffer.from('test')});await page.getByRole('button',{name:'Сохранить во входящие'}).click();await page.getByRole('button',{name:'Убрать вложение и сохранить текст'}).click();await expect(page.locator('#note')).toHaveValue('');assert.equal(await count(app),beforeFile+1);pass('Явный выбор при временном вложении');
    await verifySearch(page, app, uiValue);
    // Open the existing project editor, export only the local project; note markers must not appear.
    page.once('dialog',d=>d.accept());await page.goto(app.config.author+'/?studioAction=project#projects/arefevpro');await expect(page.locator('#studio')).toBeVisible();await page.locator('#studio').getByRole('button',{name:'Экспорт',exact:true}).click();page.once('dialog',d=>d.accept());const downloading=page.waitForEvent('download');await page.locator('#studio').getByRole('button',{name:'Скачать страницу (.html)'}).click();const file=await downloading;assert(!fs.readFileSync(await file.path(),'utf8').includes(marker));await context.close();assert.deepEqual(errors,[]);pass('Desktop: безопасный ввод, поиск, временные файлы и автономный экспорт проекта');
    // A DB failure must be visible and save retries must use the same local intention.
    succeeded(compose(settings,['stop','db']),'Не удалось остановить тестовую БД.');await waitHealth(app,503);const brokenContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});const mobile=await brokenContext.newPage();await mobile.goto(app.config.author+'/studio/');const recovered=marker+' восстановление соединения';await draft(mobile,recovered);await expect(mobile.locator('#note-persistence-status')).toContainText('повторной отправки',{timeout:15000});await expect(mobile.locator('#note')).toHaveValue(recovered);
    succeeded(compose(settings,['up','-d','--no-recreate','--wait','--wait-timeout','60','db'],{timeout:90000}),'Не удалось восстановить тестовую БД.');await waitHealth(app,200);await mobile.getByRole('button',{name:'Сохранить во входящие'}).tap();await expect(mobile.locator('#note')).toHaveValue('');assert.equal((await call(app,'notes/search',{query:recovered})).data.total,1);
    await panel(mobile,'inbox');await expect(mobile.locator('#drawer')).toContainText(recovered);await mobile.locator('#close').tap();let warning=false;mobile.on('dialog',d=>{warning=true;void d.accept()});await mobile.goto(app.config.site);assert.equal(warning,false);await brokenContext.close();pass('Mobile: недоступная база, восстановление соединения, сохранение без ложного предупреждения');
    await memory(app,'after requests');const expected=await count(app);const dump=path.join(dir,'test-notes.dump');backup(settings,dump);const restored=restoreCheck(settings,dump,true);assert(restored.identical);assert.equal(restored.count,expected);pass('pg_dump custom и pg_restore в новую отдельную БД; идентичные UUID, даты, ревизии и текст');
    const logs=String(compose(settings,['logs','--no-color','db']).stdout||'');assert(!logs.includes(marker));assert(!logs.includes(uiValue));assert(!fs.readFileSync(path.join(root,'index.html'),'utf8').includes(marker));const tracked=command('git',['grep','-F',marker]);assert.equal(tracked.status,1);pass('Тестовые маркеры не попали в публичные файлы, экспорт, журналы и Git');
    await app.close();app=null;app=await startLocal(settings);assert.equal(await count(app),expected);const fresh=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});const p=await fresh.newPage();await p.goto(app.config.author+'/studio/');await expect(p.locator('#count-inbox')).toHaveText(String(expected));await panel(p,'inbox');await p.locator('#close').tap();await p.locator('.search').tap();await p.getByLabel('Найти в Studio').fill(uiValue);await expect(p.locator('#drawer')).toContainText(uiValue);await fresh.close();pass('Перезапуск API и контейнера с тем же томом, новый профиль видит ровно сохранённые записи');
    await app.close();app=null;const proc=spawn(process.execPath,['tools/dev-local.cjs'],{cwd:root,env:process.env,stdio:['ignore','pipe','pipe']});const exited=once(proc,'exit');let output='';proc.stdout.on('data',d=>output+=d);proc.stderr.on('data',d=>output+=d);try{const until=Date.now()+60000;while(!output.includes('Ctrl+C')&&Date.now()<until&&proc.exitCode===null)await pause(300);assert(output.includes('Ctrl+C'),'CLI launch failed');proc.kill('SIGINT');assert.deepEqual(await exited,[0,null]);assert.equal(succeeded(compose(settings,['ps','-q','--status','running','db']),'Compose unavailable'),'');assert(!output.includes(marker));pass('Штатный SIGINT закрывает API, HTTP и собственный контейнер, том сохранён')}finally{if(proc.exitCode===null&&proc.signalCode===null)proc.kill('SIGTERM')}
    console.log('TEST DATABASE project:',settings.project,'private test directory:',dir,'restored database:',restored.database);console.log('PASS STUDIO-02A database integration');
  }finally{await browser?.close();await app?.close()}
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
