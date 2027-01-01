const {test,expect}=require('./browser.cjs');
const {startCombined}=require('../tools/dev-all.cjs');
const createDevServer=require('../tools/dev.cjs');
const {buildStudio}=require('../tools/studio-build.cjs');
const path=require('node:path');
const fs=require('node:fs');
const {once}=require('node:events');
const root=path.resolve(__dirname,'..');
const marker='LAB_SYNTHETIC_75541';
const part={id:'a',kind:'temp',label:'T',name:marker,group:'Тест',unit:'шт.',price:37,place:'Бокс 42',spec:'<img src=x>',stock:1,order:2,check:1};
const v1={version:1,items:[part],projects:[{id:'p',name:'Схема',note:'',held:false,nodes:[{id:'b',part:'a',x:10,y:15}],edges:[]}],current:'p'};
let M,app,url;
test.beforeAll(async()=>{
 M=await import('../studio/lab/model.mjs');
 app=await startCombined(root,{sitePort:0,studioPort:0});
 url=app.config.author+'/studio/lab/';
});
test.afterAll(async()=>{await app?.close()});
const by=(p,action)=>p.locator('[data-do="'+action+'"]:visible');
const saved=p=>expect(p.locator('#saved')).toHaveText('Сохранено локально');
async function load(page,raw){
 await page.locator('#file').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(raw)});
}
async function submit(p){await p.locator('dialog footer .primary').click();await expect(p.locator('dialog')).not.toBeVisible();await saved(p)}
async function download(p,button){
 const ready=p.waitForEvent('download');await button.click();
 return fs.readFileSync(await (await ready).path(),'utf8');
}
test('LAB · учёт, независимый резерв, поставки и защищённый CSV',()=>{
 const d=M.normalize(v1),a=M.current(d),i=d.items[0];
 for(let j=0;j<3;j++)M.addBlock(a,i,0,0);
 expect(M.bill(d,a)[0]).toMatchObject({need:4,available:1,short:3,find:1});
 i.check=2;M.receive(i,'check',1);
 expect(i).toMatchObject({stock:2,check:1,price:37});
 expect(()=>M.receive(i,'check',2)).toThrow();
 M.receive(i,'order',1);
 i.kind='servo';i.label='SG90';a.nodes.length=2;
 M.reserve(d,a);M.reserve(d,a);
 const b=M.copyProject(a,'=A1');d.projects.push(b);
 expect(b.held).toBe(false);expect(b.nodes[0].id).not.toBe(a.nodes[0].id);
 expect(M.bill(d,b)[0].available).toBe(1);
 expect(()=>M.reserve(d,b)).toThrow();expect(b.held).toBe(false);
 expect(M.bill(d,a)[0].available).toBe(3);
 expect(()=>M.addBlock(a,i,0,0)).toThrow();
 a.held=false;expect(M.bill(d,b)[0].available).toBe(3);
 b.note='слово;"тест"\nещё';
 expect(M.csv(d,b)).toContain('"слово;""тест""\nещё"');
 expect(M.csv(d,b)).toContain("'=A1");
 const lot=M.normalizeItem({...part,unit:'заказ',stock:0,order:1,check:0},true);
 expect(lot).toMatchObject({order:0,lots:1});
 expect(()=>M.receive(lot,'lots',3,'заказ')).toThrow();
 M.receive(lot,'lots',3,'компл.');
 expect(lot).toMatchObject({stock:3,lots:0,price:37,unit:'компл.'});
 expect(()=>M.receive(lot,'lots',3,'компл.')).toThrow();
});
test('LAB · проверка ссылок, формата, конфликтующих резервов и размеров',()=>{
 for(const bad of [
  d=>d.items.push(part),d=>d.version=9,d=>d.current='нет',d=>d.items[0].stock=-1,
  d=>d.projects[0].nodes[0].x=Infinity,d=>d.projects[0].nodes.push(d.projects[0].nodes[0]),
  d=>d.projects[0].nodes[0].part='нет',d=>d.projects[0].edges.push(['b','b']),
  d=>d.projects[0].edges.push(['b','c']),d=>{d.projects[0].held=true;d.items[0].stock=0}
 ]){
  const copy=structuredClone(v1);bad(copy);expect(()=>M.normalize(copy)).toThrow();
 }
 expect(()=>M.parseBackup('x'.repeat(M.limit+1))).toThrow();
});
test('LAB · источники, порог, две ветки привода, циклы',()=>{
 const d=M.empty(),p=M.example(d,0),[a,b,c]=p.nodes;
 const output=(project,node)=>M.readout(M.part(d,node.part).kind,M.simulate(d,project).get(node.id));
 a.settings.degrees=-9;expect(output(p,c)).toBe('-9 °C · 58 %');
 const second=M.addBlock(p,d.items[0],110,240);
 p.edges.push([second.id,b.id]);expect(output(p,b)).toBe('Выберите источник');
 b.source=second.id;expect(output(p,c)).toBe('22 °C · 58 %');
 M.removeBlock(p,second.id);expect(output(p,c)).toBe('-9 °C · 58 %');
 p.edges.push(p.edges[0]);expect(()=>M.graph(p)).toThrow(/уже/);p.edges.pop();
 p.edges.push([c.id,a.id]);expect(()=>M.graph(p)).toThrow(/Цикл/);p.edges.pop();
 const light=M.example(d,1);
 for(const level of [34,35,36]){
  light.nodes[0].settings.level=level;expect(output(light,light.nodes[2])).toBe(level<35?'Включён':'Выключен');
 }
 const robot=M.example(d,2),[, ,driver,m1,m2]=robot.nodes;
 expect(output(robot,m1)).toBe('-13 %');M.disconnect(robot,driver.id,m1.id);
 expect(output(robot,m1)).toBe('Нет данных');expect(output(robot,m2)).toBe('-13 %');
 expect(M.normalize(d)).toEqual(d);
});
test('LAB · доступ только в совместной Studio, черновик остаётся в исходной вкладке',async({page,request})=>{
 await page.goto(app.config.author+'/studio/');
 await page.locator('#note').fill('черновик');
 if(await page.locator('#hamb').isVisible())await page.locator('#hamb').click();
 const link=page.locator('#links [data-panel=folder] + a:has(+ [data-panel=book])');
 await expect(link).toHaveAttribute('rel','noopener');
 const popup=page.waitForEvent('popup');await link.click();
 const lab=await popup;await expect(lab).toHaveURL(url);
 await expect(lab.locator('.sample')).toHaveCount(3);
 expect(await lab.evaluate(()=>window.opener===null)).toBe(true);
 await expect(page.locator('#note')).toHaveValue('черновик');await lab.close();
 await page.locator('#note').evaluate(el=>el.value='');
 await page.goto(url);await load(page,JSON.stringify(v1));await submit(page);
 await expect(page.locator('aside')).toContainText(marker);
 for(const origin of [app.config.site, ...await Promise.all([true,false].map(async journalEditor=>{
   const server=createDevServer(root,{journalEditor});server.listen(0,'127.0.0.1');await once(server,'listening');
   return server;
 }))]){
  const base=typeof origin==='string'?origin:'http://127.0.0.1:'+origin.address().port;
  try{
   for(const file of ['','app.mjs','lab.css'])expect((await request.get(base+'/studio/lab/'+file)).status()).toBe(404);
  }finally{if(origin.shutdown)await origin.shutdown()}
 }
 expect((await request.get(url+'unknown.js')).status()).toBe(404);
 for(const text of [buildStudio(root,{write:false}),fs.readFileSync(path.join(root,'index.html'),'utf8'),
  await (await request.get(app.config.author+'/__project-reader')).text(),await (await request.get(app.config.site+'/')).text()]){
  expect(text.includes(marker)||text.includes('/studio/lab/')).toBe(false);
 }
});
test('LAB · с чистого поля до ведомости, связи, параметры, перезапуск, резерв',async({page:p,isMobile})=>{
 await p.goto(url);const click=async el=>isMobile?el.tap():el.click();
 await click(by(p,'create'));await p.locator('[name=name]').fill('Прибор');await submit(p);
 for(const kind of ['temp','controller','screen']){
  await click(by(p,'add').first());
  await click(by(p,'virtual'));await click(p.locator('[data-do=catalog][data-id='+kind+']'));
 }
 const connect=async(a,b)=>{await click(by(p,'out').nth(a));await click(by(p,'in').nth(b))};
 await connect(0,1);await connect(1,2);
 await click(by(p,'run'));
 const screen=p.locator('.signal').last();
 await expect(screen).toHaveText('22 °C · 58 %');
 await click(p.locator('.handle').first());
 await p.getByRole('slider',{name:'Температура'}).fill('31');
 await expect(screen).toHaveText('31 °C · 58 %');
 await p.getByRole('slider',{name:'Влажность'}).fill('75');
 await expect(screen).toHaveText('31 °C · 75 %');
 await click(by(p,'cut'));await expect(screen).toHaveText('Нет данных');
 await click(by(p,'undo'));await expect(screen).toHaveText('31 °C · 75 %');
 await p.locator('.handle').first().press('ArrowDown');
 const pos=await p.locator('.block').first().evaluate(n=>n.style.transform);
 await saved(p);await p.reload();
 await expect(by(p,'run')).toHaveText('Запустить');await click(by(p,'run'));await expect(screen).toHaveText('31 °C · 75 %');
 expect(await p.locator('.block').first().evaluate(n=>n.style.transform)).toBe(pos);
 await click(p.locator('[data-id=bill]'));await expect(p.locator('article')).toHaveCount(3);
 await expect(by(p,'reserve')).toBeDisabled();await expect(by(p,'receive')).toHaveCount(0);
 await click(p.locator('[data-id=stock]'));
 await expect(by(p,'toProject')).toHaveCount(0);
 for(let i=0;i<3;i++){
  await click(by(p,'recount').nth(i));await p.locator('[name=count]').fill('1');await submit(p);
 }
 await expect(by(p,'toProject')).toHaveCount(3);
 await click(p.locator('[data-id=bill]'));
 for(const label of ['DHT22','ESP32','OLED']){
  await click(p.locator('article').filter({hasText:'Деталь не выбрана'}).first().locator('[data-do=bind]'));await p.locator('#lookup').fill(label);
  await click(p.locator('.pick-row').first());await submit(p);
 }
 await p.locator('#note').fill('Два "провода"; тест');await click(by(p,'reserve'));await saved(p);
 expect(await download(p,by(p,'csv'))).toContain('Два ""провода""; тест');
 await p.reload();await expect(p.locator('.tag')).toHaveText('В резерве');
 await click(by(p,'add').first());await expect(p.locator('#toast')).toContainText('снимите резерв');
 await click(by(p,'manage'));await click(by(p,'copy'));await submit(p);
 await expect(p.locator('.tag')).toHaveText('Черновик');await expect(p.locator('.wires>path')).toHaveCount(2);
 expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('LAB · перенос v1, поиск, повторный импорт и отказ от замены',async({page:p})=>{
 await p.goto(url);await saved(p);
 await p.evaluate(value=>localStorage.setItem('arefevpro.lab.v1',value),JSON.stringify(v1));
 await p.reload();await expect(p.locator('dialog')).toContainText('Перенести');
 await submit(p);
 expect(await p.evaluate(()=>localStorage.getItem('arefevpro.lab.v1'))).toBe(JSON.stringify(v1));
 await p.locator('[data-id=stock]').click();
 await p.locator('#search').fill('бокс');await expect(p.locator('article')).toHaveCount(1);
 await p.locator('#filter').selectOption('virtual');await expect(p.locator('article')).toHaveCount(0);
 await p.locator('#filter').selectOption('check');await p.getByRole('button',{name:'Карточка',exact:true}).click();
 await expect(p.locator('dialog [name=spec]')).toHaveValue(part.spec);
 await expect(p.locator('dialog img')).toHaveCount(0);
 await p.locator('dialog [name=label]').fill('Переименовано');await submit(p);
 await by(p,'verify').click();await p.locator('[name=from]').selectOption('check');
 await p.locator('[name=amount]').fill('1');await submit(p);
 await by(p,'data').click();
 const backup=await download(p,by(p,'export'));expect(JSON.parse(backup).items[0]).toMatchObject({label:'Переименовано',stock:2,check:0});
 await load(p,'not json');await expect(p.locator('#problem')).toContainText('JSON');
 await load(p,JSON.stringify(v1));await p.keyboard.press('Escape');
 await p.reload();await expect(p.locator('.handle')).toContainText('Переименовано');
 for(const copy of [backup,backup]){await load(p,copy);await submit(p)}
 await by(p,'data').click();expect(JSON.parse(await download(p,by(p,'export')))).toEqual(JSON.parse(backup));
 await p.keyboard.press('Escape');
 await p.goto(app.config.author+'/studio/');
 await p.locator('[data-project=arefevpro]').click();
 await p.locator('#drawer').getByRole('link',{name:'Редактировать',exact:true}).click();
 await p.locator('#studio').getByRole('button',{name:'Экспорт',exact:true}).click();
 p.once('dialog',d=>d.accept());
 const html=await download(p,p.getByRole('button',{name:'Скачать страницу (.html)'}));
 expect(html.includes(marker)||html.includes('/studio/lab/')).toBe(false);
});
test('LAB · устаревшая вкладка не перезаписывает новый резерв',async({page:p,context})=>{
 await p.goto(url);await load(p,JSON.stringify(v1));await submit(p);
 const stale=await context.newPage();await stale.goto(url);await saved(stale);
 for(const page of [p,stale]){
  await page.locator('[data-id=bill]').click();await by(page,'reserve').click();
  if(page===p)await saved(page);
 }
 await expect(stale.locator('#warning')).toContainText('Другая вкладка');
 await expect(stale.locator('#saved')).toHaveText('Только в памяти');
 await stale.locator('#note').fill('Локальная версия');
 const json=JSON.parse(await download(stale,stale.locator('#warning [data-do=export]')));
 expect(json.projects[0].note).toBe('Локальная версия');await stale.close();
 await p.reload();await expect(p.locator('.tag')).toHaveText('В резерве');
 await p.locator('[data-id=bill]').click();await expect(p.locator('#note')).toHaveValue('');
});
test('LAB · сбой после put сохраняет копию в памяти, повторная запись',async({page:p})=>{
 await p.goto(url);await saved(p);
 await p.evaluate(()=>{
  const original=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   const req=original.apply(this,args);req.onsuccess=()=>this.transaction.abort();
   IDBObjectStore.prototype.put=original;return req;
  };
 });
 await by(p,'example').nth(1).click();await expect(p.locator('#warning')).toBeVisible();
 const json=JSON.parse(await download(p,p.locator('#warning [data-do=export]')));
 expect(json.projects[0].name).toBe('Ночник');
 await by(p,'retry').click();await saved(p);await p.reload();
 await by(p,'run').click();await expect(p.locator('.signal').last()).toHaveText('Включён');
 await p.getByRole('slider',{name:'Освещённость'}).fill('35');
 await expect(p.locator('.signal').last()).toHaveText('Выключен');
});

test('LAB · перетаскивание, масштаб, робот, замена и удаление блока',async({page:p})=>{
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.goto(url);await by(p,'example').last().click();await by(p,'run').click();
 const blocks=p.locator('.block'),motors=blocks.locator('.signal');
 await expect(motors.nth(3)).toHaveText('-13 %');await expect(motors.nth(4)).toHaveText('-13 %');
 const drag=async(x,y,dx,dy)=>{
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:5});await p.mouse.up();
 };
 const start=await blocks.first().boundingBox();
 await drag(start.x+start.width/2,start.y+start.height/2,24,16);
 expect((await blocks.first().boundingBox()).x-start.x).toBeCloseTo(24,0);
 await by(p,'undo').click();
 const area=await p.locator('.canvas').boundingBox();
 await drag(area.x+10,area.y+10,8,12);
 const view=p.locator('.world'),before=await view.evaluate(el=>el.style.transform);
 await by(p,'plus').click();expect(await view.evaluate(el=>el.style.transform)).not.toBe(before);
 await by(p,'fit').click();
 await by(p,'select').nth(3).click();await by(p,'cut').click();
 await expect(motors.nth(3)).toHaveText('Нет данных');await expect(motors.nth(4)).toHaveText('-13 %');
 await by(p,'select').nth(4).click();await by(p,'replace').click();await by(p,'virtual').click();
 await p.locator('[data-do=catalog][data-id=led]').click();
 await expect(motors.last()).toHaveText('Нет данных');
 await by(p,'remove').click();await expect(blocks).toHaveCount(4);await expect(p.locator('.wires>path')).toHaveCount(2);
 await p.locator('[data-id=stock]').click();await expect(p.locator('article').filter({hasText:'LED'})).toHaveCount(1);
});
test('LAB · новая позиция, неизвестный объём, резерв, зависимости и освобождение',async({page:p})=>{
 await p.goto(url);await p.locator('[data-id=stock]').click();await by(p,'newItem').click();
 const field=name=>p.locator('dialog [name="'+name+'"]');
 await field('name').fill('Набор для проверки');await field('label').fill('Набор');
 await field('unit').fill('заказ');await field('order').fill('1');await submit(p);
 await by(p,'receive').click();await field('amount').fill('2');await field('unit').fill('компл.');await submit(p);
 await expect(p.locator('article')).toContainText('Свободно 2 из 2 компл.');
 await p.locator('[data-id=desk]').click();await by(p,'create').click();await field('name').fill('Стенд');await submit(p);
 await by(p,'add').first().click();await by(p,'pick').click();
 await expect(p.locator('.signal')).toHaveText('Только для планирования');
 await p.locator('[data-id=bill]').click();await by(p,'reserve').click();await saved(p);
 await p.locator('[data-id=stock]').click();await by(p,'card').first().click();
 await expect(p.locator('dialog')).toContainText('Стенд (в резерве 1)');
 await expect(by(p,'deleteItem')).toHaveCount(0);
 await field('stock').fill('0');await p.locator('footer .primary').click();await expect(p.locator('#problem')).toContainText('резерва');
 await p.keyboard.press('Escape');
 await p.locator('[data-id=desk]').click();await by(p,'manage').click();await by(p,'delete').click();await submit(p);
 await p.locator('[data-id=stock]').click();await expect(p.locator('article')).toContainText('Свободно 2 из 2');
 await by(p,'card').first().click();await by(p,'deleteItem').click();await submit(p);
 await expect(p.locator('article')).toHaveCount(0);
});

function inventorySample(){
 const base={row:1,key:'fixture',name:marker,quantityText:'3 шт.',qty:3,unit:'шт.',roleHint:'temp',amountRUB:null};
 const stock={...base,group:'Детали',received:'вчера',spec:'Новая маркировка',source:'стенд',legacyCandidate:'a'};
 const order={...base,lineKey:'line',shop:'магазин',eta:'завтра*',status:'ждём',payment:'оплачено',amountRUB:11};
 return {format:'arefevpro-inventory-snapshot',asOf:'2025-02-01',source:'Синтетический пример',
  stock:[stock,{...stock,key:'box',name:'Коробка',qty:null,quantityText:'есть',unit:null,roleHint:'other'}],
  orders:[order,{...order,key:'extra',name:'Материал',qty:null,unit:null,quantityText:'?',lineKey:'other'}],
  kitR3:[{row:7,parentKey:'box',name:'Вкладыш',qty:1,quantityText:'один',unit:'лист',spec:'тест',note:'в составе'}],
  review:[{row:2,category:'Проверить',name:'Вопрос',details:'<img src=x>',accounting:'сверить',relatedKeys:['fixture']},
          {row:3,category:'Прочее',name:'Задача',details:'Описание',accounting:'проверить',relatedKeys:[]}]};
}
const parseSample=raw=>M.parseInventory(JSON.stringify(raw));
test('LAB · абсолютные остатки, неизвестные количества, строки заказа и повтор',()=>{
 const original=M.normalize(v1);
 original.items[0].check=3;original.projects[0].held=true;
 const snap=parseSample(inventorySample());
 const {added,matched,next}=M.mergeInventory(original,snap);
 expect([added,matched]).toEqual([2,1]);
 expect(next.projects).toEqual(original.projects);
 const [i,box,extra]=next.items;
 expect(i).toMatchObject({id:'a',stock:3,order:3,check:0,price:null,place:part.place,spec:part.spec});
 expect(M.virtual(box)).toBe(false);expect(M.uncounted(box)).toBe(true);
 expect(box.kind).toBe('part');expect(box.supply.kit).toHaveLength(1);
 expect(M.bill(next,next.projects[0])[0].available).toBe(3);
 expect(extra).toMatchObject({order:0,lots:1});
 M.receive(extra,'line:other',5,'пачка');
 expect(()=>M.receive(extra,'line:other',5,'пачка')).toThrow();
 M.receive(i,'line:line',1);expect(i.stock).toBe(4);expect(i.order).toBe(2);
 expect(()=>M.receive(i,'line:line',3)).toThrow();
 M.receive(i,'line:line',2);expect(i.order).toBe(0);
 i.name='Исправленное имя';
 expect(M.mergeInventory(next,snap)).toMatchObject({skipped:3,next:null});
 expect(M.parseBackup(JSON.stringify(next))).toEqual(next);
 const later={...snap,asOf:'2025-02-03'};
 const updated=M.mergeInventory(next,later).next;
 expect(updated.items[0]).toMatchObject({id:'a',order:0,name:i.name});
 expect(updated.items[2].lots).toBe(0);
});
test('LAB · выбор при совпадениях, конфликт резерва, неверные ссылки и единицы',()=>{
 const d=M.normalize(v1),raw=inventorySample();
 d.items.push({...part,id:'another',lots:0,auditLots:0});
 const plan=M.mergeInventory(d,parseSample(raw));
 expect(plan.issues).toHaveLength(1);expect(plan.added).toBe(2);
 const resolved=M.mergeInventory(plan.next,parseSample(raw),new Map([['fixture','another']]));
 expect(resolved.matched).toBe(1);expect(resolved.next.items[1].stock).toBe(3);
 d.projects[0].held=true;d.items[0].unit='пара';d.items.pop();
 expect(M.mergeInventory(d,parseSample(raw)).issues).toHaveLength(1);
 for(const mutate of [s=>s.orders.push(s.orders[0]),s=>s.orders[0].unit='ящик',s=>s.stock[0].qty=-1,
   s=>s.kitR3[0].parentKey='missing',s=>s.review[0].relatedKeys=['?'],s=>s.orders[0].amountRUB=-1]){
  const broken=inventorySample();mutate(broken);expect(()=>parseSample(broken)).toThrow();
 }
 const separate=M.normalize(v1);separate.items[0].name='Board 12';separate.items[0].label='Board12';
 raw.stock[0].name='Board12-Extended V4';
 expect(M.mergeInventory(separate,parseSample(raw)).matched).toBe(0);
});
test('LAB · обновление через Markdown, автокопия, карточки и сверка, повтор',async({page:p})=>{
 await p.goto(url);await saved(p);await load(p,JSON.stringify(v1));await submit(p);
 const input={name:'source.md',mimeType:'text/markdown',buffer:Buffer.from('Описание\n```json\n'+JSON.stringify(inventorySample())+'\n```\n')};
 await by(p,'data').click();await expect(by(p,'snapshot')).toBeVisible();
 await p.setInputFiles('#snapshot',input);await expect(p.locator('dialog')).toContainText('Новых 2');
 const backup=await download(p,p.locator('dialog footer .primary'));
 expect(JSON.parse(backup)).toEqual(M.normalize(v1));await saved(p);
 await expect(p.locator('article')).toHaveCount(3);
 await p.selectOption('#filter','unknown');await expect(p.locator('article')).toContainText('Есть, количество уточнить');
 await by(p,'card').first().click();await p.locator('dialog summary').first().click();await expect(p.locator('dialog')).toContainText('Вкладыш');
 await p.keyboard.press('Escape');await by(p,'questions').click();await expect(p.locator('dialog .source-row')).toHaveCount(2);
 await expect(p.locator('dialog img')).toHaveCount(0);await p.locator('dialog [data-do=card]').click();
 await expect(p.locator('dialog')).toContainText('завтра*');await expect(p.locator('[name=price]')).toHaveValue('');
 await p.keyboard.press('Escape');await p.reload();await saved(p);
 await p.setInputFiles('#snapshot',input);await expect(p.locator('dialog')).toContainText('Нет изменений для записи');
 await p.keyboard.press('Escape');await by(p,'data').click();const copy=await download(p,by(p,'export'));
 expect(M.parseBackup(copy).projects).toEqual(M.normalize(v1).projects);
});
test('LAB · прерванная запись склада не меняет исходную базу',async({page:p})=>{
 await p.goto(url);await saved(p);await load(p,JSON.stringify(v1));await submit(p);
 await p.setInputFiles('#snapshot',{name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(inventorySample()))});
 await p.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   const req=put.apply(this,args);req.onsuccess=()=>this.transaction.abort();return req;
  };
 });
 await p.locator('dialog footer .primary').click();await expect(p.locator('#problem')).not.toBeEmpty();
 await p.reload();await saved(p);await by(p,'data').click();
 expect(JSON.parse(await download(p,by(p,'export')))).toEqual(M.normalize(v1));
});

test('LAB · изменение из другой вкладки требует новой сводки перед объединением',async({page:p,context})=>{
 await p.goto(url);await saved(p);await load(p,JSON.stringify(v1));await submit(p);
 await p.setInputFiles('#snapshot',{name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(inventorySample()))});
 await expect(p.locator('dialog')).toContainText('Новых 2');
 const other=await context.newPage();await other.goto(url);await saved(other);
 await other.locator('[data-id=bill]').click();await other.locator('#note').fill('Сохранить заметку');
 await saved(other);await other.close();
 await p.locator('dialog footer .primary').click();await expect(p.locator('dialog')).toContainText('Проверьте новую сводку');
 await submit(p);await p.reload();await saved(p);
 await p.locator('[data-id=bill]').click();await expect(p.locator('#note')).toHaveValue('Сохранить заметку');
});

function bench(){
 const workspace=M.empty(),robot=M.example(workspace,2);
 robot.nodes[0].settings.angle=17;
 const sample=inventorySample(),base=sample.stock[0],order=sample.orders[0],component=sample.kitR3[0];
 sample.review=[];
 sample.stock=[
  {...base,key:'sensor',name:'Датчик T-7',qty:1,unit:'модуль',roleHint:'input'},
  {...base,key:'board',name:'Контроллер C-5',qty:5,unit:'плата',roleHint:'controller'},
  {...base,key:'aux',name:'Контроллер D-8',qty:1,unit:'плата',roleHint:'controller',spec:'Для R3'},
  {...base,key:'frame',name:'Шасси R3',qty:1,unit:'комплект',roleHint:'part'}
 ];
 sample.orders=['first','second'].map(lineKey=>({...order,key:'drive',name:'Драйвер U-8',lineKey,qty:2,roleHint:'relay'}));
 sample.kitR3=[{...component,parentKey:'frame',qty:2,name:'Мотор',unit:'шт.',spec:'MX580_01'},
  {...component,parentKey:'frame',qty:1,name:'Ось'}];
 const d=M.mergeInventory(workspace,parseSample(sample)).next;
 const lookup=key=>d.items.find(i=>i.supply?.key===key);
 const sensor=lookup('sensor'),board=lookup('board'),drive=lookup('drive'),frame=lookup('frame');
 sensor.check=2;
 return {d,p:M.current(d),sensor,board,drive,frame,sample};
}
test('LAB-01.2 · общий комплект, третья потребность, конкуренция и перенос ссылок',()=>{
 const {d,p,sensor,board,drive,frame,sample}=bench(),[tilt,cpu,controller,left,right]=p.nodes;
 const [motor,axle]=frame.supply.kit;
 const graph=structuredClone(p.edges),signals=M.simulate(d,p);
 expect(M.bill(d,p)).toEqual([]);expect(M.csv(d,p).split('\r\n')).toHaveLength(2);
 M.bind(p,[tilt],M.binding(sensor));M.bind(p,[cpu],M.binding(board));M.bind(p,[left,right],M.binding(frame,motor));
 expect(()=>M.reserve(d,p)).toThrow(/выберите/);
 M.bind(p,[controller],M.binding(drive));
 expect(M.simulate(d,p)).toEqual(signals);expect(p.edges).toEqual(graph);
 expect(M.bill(d,p).map(r=>r.available)).toEqual([1,5,0,1]);
 expect(()=>M.reserve(d,p)).toThrow(/Недостаточно/);
 M.recount(d,board,5);expect(board.stock).toBe(5);
 M.receive(drive,'line:first',1);
 expect(drive.supply.orders.map(M.remaining)).toEqual([1,2]);
 expect(drive.order).toBe(3);
 const extra=M.addBlock(p,frame,500,500);
 M.bind(p,[extra],M.binding(frame,axle));
 expect(M.demand(d,p).get(frame.id)).toBe(1);
 M.bind(p,[extra],M.binding(frame,motor));
 expect(M.bill(d,p).at(-1).lines[0].missing).toBe(1);
 expect(()=>M.reserve(d,p)).toThrow();
 M.removeBlock(p,extra.id);
 const other=M.newProject('Соседний проект');d.projects.push(other);
 M.addBlock(other,frame,0,0);M.reserve(d,other);
 expect(M.bill(d,p).at(-1).available).toBe(0);
 other.held=false;M.reserve(d,p);M.reserve(d,p);
 expect(M.bill(d,p).at(-1).available).toBe(1);
 expect(M.bill(d,other)[0].available).toBe(0);
 expect(()=>M.bind(p,[left],null)).toThrow();
 const copy=M.copyProject(p,'Ещё один');d.projects.push(copy);
 expect(copy.held).toBe(false);expect(M.bill(d,copy).map(r=>r.available)).toEqual([0,4,0,0]);
 expect(M.parseBackup(JSON.stringify(d))).toEqual(d);
 expect(M.mergeInventory(d,parseSample(sample)).next).toBeNull();
 const next=M.mergeInventory(d,parseSample({...sample,asOf:'2025-02-02',kitR3:sample.kitR3.reverse().map(r=>({...r,row:r.row+10}))})).next;
 expect(next.projects).toEqual(d.projects);
 expect(M.reserved(next).get(frame.id)).toBe(1);
 p.held=false;
 expect(M.bill(d,copy).map(r=>r.available)).toEqual([1,5,1,1]);
 sample.kitR3.push({...sample.kitR3[1]});
 const ambiguous=M.mergeInventory(d,parseSample({...sample,asOf:'2025-02-03'})).next;
 expect(M.reserveProblem(ambiguous,M.current(ambiguous))).toContain('Проверьте привязку');
});
test('LAB-01.2 · поиск, назначение из карточки, две ветки и отмена снятия резерва',async({page:p,isMobile})=>{
 const {d,drive}=bench();M.receive(drive,'line:first',1);
 const tap=async locator=>isMobile?locator.tap():locator.click();
 await p.goto(url);await saved(p);await load(p,JSON.stringify(d));await submit(p);
 await tap(by(p,'run'));await expect(p.locator('.turn')).toHaveCount(2);
 await tap(p.locator('[data-id=stock]'));
 await p.locator('#search').fill('к3');await by(p,'correct').click();
 await expect(p.locator('article h3').first()).toHaveText('Шасси R3');
 await p.locator('#search').fill('MX580_01');await expect(p.locator('article details')).toHaveAttribute('open','');
 await p.locator('#search').fill('C-5');await expect(p.locator('article')).toContainText('5 плат');
 await by(p,'recount').click();await expect(p.locator('#after')).toContainText('Было 5 → станет 5');await submit(p);
 await by(p,'toProject').click();await p.locator('[name=target]').selectOption(M.current(d).nodes[1].id);await submit(p);
 await tap(p.locator('[data-id=desk]'));await expect(p.locator('.block')).toHaveCount(5);
 await by(p,'bind').press('Enter');await p.locator('#lookup').fill('T-7');
 await p.locator('.pick-row input').first().press('Space');await submit(p);
 await by(p,'select').nth(3).click();await tap(by(p,'bind'));
 await p.locator('#lookup').fill('MX580_01');await tap(p.locator('.pick-row').filter({hasText:'Мотор'}).first());
 await p.locator('[name=both]').check();await submit(p);
 await expect(p.locator('.turn')).toHaveCount(2);await expect(p.locator('.wires>path')).toHaveCount(4);
 await tap(p.locator('[data-id=bill]'));await expect(by(p,'reserve')).toBeDisabled();
 await expect(p.locator('.line-summary')).toContainText('2 из 2 · в комплекте R3');
 await p.locator('[data-do=bind][data-id="2"]').click();await p.locator('#lookup').fill('U-8');
 await p.locator('.pick-row').first().click();await submit(p);
 await tap(by(p,'reserve'));await expect(p.locator('dialog')).toContainText('Будет зарезервирован весь комплект R3');await submit(p);
 await p.reload();await expect(p.locator('.tag')).toHaveText('В резерве');
 await by(p,'unbind').click();await p.keyboard.press('Escape');await expect(p.locator('.tag')).toHaveText('В резерве');
 await by(p,'unbind').click();await p.locator('[name=release]').check();
 await p.evaluate(()=>{
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(...args){
     const req=put.apply(this,args);req.onsuccess=()=>this.transaction.abort();return req;
   };
 });
 await p.locator('dialog footer .primary').click();await expect(p.locator('#problem')).not.toBeEmpty();
 await expect(p.locator('.tag')).toHaveText('В резерве');
 await p.reload();await expect(p.locator('.tag')).toHaveText('В резерве');
 await tap(p.locator('[data-id=bill]'));await tap(by(p,'reserve'));await expect(p.locator('.tag')).toHaveText('Черновик');
 expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('LAB-01.2 · резервная копия до миграции, восстановление v2/v3 и независимые источники',async({page:p})=>{
 const {d,frame,drive}=bench();
 const previous=structuredClone(d);previous.version=3;
 for(const n of M.current(previous).nodes){delete n.role;delete n.binding}
 for(const i of previous.items)for(const l of i.supply?.kit||[])delete l.componentId;
 const v2={...previous,version:2,items:previous.items.filter(i=>!i.supply)};
 delete v2.inventory;
 for(const source of [v2,previous]){
  const migrated=M.parseBackup(JSON.stringify(source));
  expect(migrated.version).toBe(4);
  expect(M.current(migrated).nodes.every(n=>n.binding===null)).toBe(true);
  expect(M.simulate(migrated,M.current(migrated))).toEqual(M.simulate(d,M.current(d)));
 }
 await p.goto(url);await saved(p);
 await p.evaluate(async data=>{
   const {openDatabase}=await import('./storage.mjs');
   const db=await openDatabase();
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('workspace','readwrite');
    tx.objectStore('workspace').put({revision:2,data},'state');
    tx.oncomplete=resolve;tx.onabort=reject;
   });
   db.close();
 },previous);
 await p.reload();await saved(p);
 await p.locator('[data-id=stock]').click();await p.locator('#search').fill(drive.label);
 await by(p,'receive').click();await p.locator('[name=from]').selectOption('line:second');
 await p.locator('[name=amount]').fill('1');await submit(p);
 await p.reload();await saved(p);await by(p,'data').click();
 const restored=JSON.parse(await download(p,by(p,'rollback')));
 expect(restored).toEqual(previous);
 const result=M.parseBackup(await download(p,by(p,'export')));
 expect(M.part(result,drive.id).supply.orders.map(M.remaining)).toEqual([2,1]);
 expect(M.part(result,frame.id).supply.kit[0].componentId).toBeTruthy();
 await p.keyboard.press('Escape');
 await load(p,JSON.stringify(restored));await submit(p);await by(p,'data').click();
 expect(M.part(M.parseBackup(await download(p,by(p,'export'))),drive.id).order).toBe(4);
});
test('LAB-01.2 · разные модели одной роли и отвязка без потери сигналов',()=>{
 const {d,p,board,frame}=bench(),[,,,a,b]=p.nodes;
 const prior=M.simulate(d,p);
 M.bind(p,[a],M.binding(frame,frame.supply.kit[0]));
 M.bind(p,[b],M.binding(board));
 expect(M.bill(d,p)).toHaveLength(2);
 expect(M.simulate(d,p)).toEqual(prior);
 M.bind(p,[a],null);
 expect(M.bill(d,p)).toHaveLength(1);
 expect(M.simulate(d,p)).toEqual(prior);
 expect(M.reserved(d).size).toBe(0);
});
