const { test, expect } = require('./browser.cjs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const sharp = require('sharp');
const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const ids = ['robot-fix','balancing-robot','ropescan','arefevpro'];
const titles = ['Robot Fix','Балансирующий робот','RopeScan','AREFEVPRO'];

async function openCatalog(page, isMobile) {
 if(isMobile)await page.locator('#menu').click();
 await page.getByRole('button',{name:'Проекты',exact:true}).click();
 await expect(page.locator('#projects-title')).toBeVisible();
}
const cards = page => page.locator('.project-card:visible');
const pixels = (page,id) => page.locator(id).evaluate(canvas => canvas.toDataURL());
async function imageDifference(first,second){
 const decode=uri=>sharp(Buffer.from(uri.split(',')[1],'base64')).removeAlpha().raw().toBuffer();
 const [a,b]=await Promise.all([decode(first),decode(second)]);
 expect(a.length).toBe(b.length);
 let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);
 return sum/a.length;
}
async function waitRobot(page) {
 await expect.poll(()=>page.locator('#hand-canvas').evaluate(canvas=>{
  const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  for(let i=2;i<data.length;i+=40)if(data[i]>100)return true;
  return false;
 }),{timeout:10000}).toBe(true);
}

test.beforeEach(async({context})=>context.setOffline(true));

test('каталог: комбинированные фильтры, поиск, ввод и сброс',async({page})=>{
 await page.goto(index+'#projects');
 await expect(cards(page)).toHaveCount(4);
 const robots=page.getByRole('button',{name:'PROроботов'}),code=page.getByRole('button',{name:'PROкод'});
 await robots.click();await expect(cards(page)).toHaveCount(2);
 await code.click();await expect(cards(page)).toHaveCount(2);
 await page.getByRole('button',{name:'Все',exact:true}).click();
 await page.getByRole('button',{name:'Поиск',exact:true}).click();
 const search=page.getByRole('searchbox',{name:'Поиск по названию'});
 await expect(search).toBeFocused();
 await search.fill(' FIX ');await expect(cards(page)).toHaveCount(1);
 await expect(cards(page).first()).toHaveText(/Robot Fix/);
 await search.fill('робот');await expect(cards(page)).toHaveCount(1);
 await expect(cards(page).first()).toHaveText(/Балансирующий робот/);
 await search.fill('FIX');await code.click();await expect(cards(page)).toHaveCount(0);
 await expect(page.getByText('Проекты не найдены')).toBeVisible();
 await page.getByRole('button',{name:'Сбросить фильтры'}).click();await expect(cards(page)).toHaveCount(4);
 await page.getByRole('button',{name:'Поиск',exact:true}).click();await search.focus();await search.pressSequentially('pmr');await expect(search).toHaveValue('pmr');
 await expect(page.locator('#song')).toHaveJSProperty('paused',true);
 await expect(page.locator('body')).not.toHaveClass(/paused/);
 await page.getByRole('button',{name:'Очистить поиск'}).click();await expect(cards(page)).toHaveCount(4);
 await page.keyboard.press('Escape');await expect(search).toBeHidden();
 await page.keyboard.press('Escape');await expect(page.locator('#portrait-canvas')).toBeVisible();
});

test('повторное нажатие на поиск очищает запрос и сохраняет категорию',async({page})=>{
 await page.goto(index+'#projects');
 const robots=page.getByRole('button',{name:'PROроботов'});
 const toggle=page.getByRole('button',{name:'Поиск',exact:true});
 const search=page.getByRole('searchbox',{name:'Поиск по названию'});
 await robots.click();
 await toggle.click();
 await search.fill('fix');
 await expect(cards(page)).toHaveCount(1);
 await toggle.click();
 await expect(toggle).toHaveAttribute('aria-expanded','false');
 await expect(toggle).toBeFocused();
 await expect(robots).toHaveAttribute('aria-pressed','true');
 await expect(cards(page)).toHaveCount(2);
 await toggle.click();
 await expect(search).toHaveValue('');
});

test('все карточки, клавиатура, прямые ссылки, история и сохранение каталога',async({page,isMobile})=>{
 await page.goto(index+'#projects');
 for(let i=0;i<ids.length;i++){
  const card=page.getByRole('link',{name:titles[i],exact:true});
  await card.focus();await page.keyboard.press('Enter');
  await expect(page).toHaveURL(index+'#projects/'+ids[i]);
  await expect(page.getByRole('heading',{name:titles[i],exact:true})).toBeFocused();
  if(ids[i]==='arefevpro'){
   await expect(page.locator('#ap-desktop')).toBeVisible();await expect(page.locator('#ap-intro')).not.toBeEmpty();await page.locator('#ap-back').click();
  }else{
   await expect(page.locator('#project-detail-cover')).toBeVisible();await expect(page.locator('#project-detail-description')).not.toBeEmpty();await page.getByRole('link',{name:'← Все проекты'}).click();
  }
  await expect(page).toHaveURL(index+'#projects');
  await expect(card).toBeFocused();
 }
 await page.getByRole('button',{name:'PROкод'}).click();
 await page.getByRole('button',{name:'Поиск',exact:true}).click();
 await page.locator('#project-search').fill('rope');
 const card=page.getByRole('link',{name:'RopeScan',exact:true});
 await card.scrollIntoViewIfNeeded();const scroll=await page.locator('#projects').evaluate(el=>el.scrollTop);
 if(isMobile)await card.tap();else await card.click();
 await page.goBack();await expect(card).toBeFocused();
 await expect(cards(page)).toHaveCount(1);await expect(page.locator('#project-search')).toHaveValue('rope');
 expect(await page.locator('#projects').evaluate(el=>el.scrollTop)).toBe(scroll);
 await page.goForward();await expect(page.getByRole('heading',{name:'RopeScan'})).toBeFocused();
 await page.reload();await expect(page.getByRole('heading',{name:'RopeScan'})).toBeVisible();
 await page.getByRole('link',{name:'← Все проекты'}).click();await expect(cards(page)).toHaveCount(1);
 await expect(card).toBeFocused();
 await page.goto(index);await page.goto(index+'#projects/robot-fix');
 await page.getByRole('link',{name:'← Все проекты'}).click();await expect(cards(page)).toHaveCount(4);
 for(const id of ids){await page.goto(index+'#projects/'+id);await expect(page.locator('#project-detail')).toBeVisible()}
 await page.goto(index+'#projects/unknown');await expect(page).toHaveURL(index+'#projects');await expect(cards(page)).toHaveCount(4);
});

test('общая пауза, неподвижный первый вход, скрытые сцены, звук и десять переходов',async({page,isMobile})=>{
 await page.addInitScript(()=>{
  window.drawCounts={'portrait-canvas':0,'hand-canvas':0};
  const original=CanvasRenderingContext2D.prototype.setTransform;
  CanvasRenderingContext2D.prototype.setTransform=function(...args){if(this.canvas.id in window.drawCounts)window.drawCounts[this.canvas.id]++;return original.apply(this,args)};
  window.sceneImageLoads=0;const setter=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{...setter,set(value){if(value.startsWith('data:image/png;base64,')&&(value==='data:image/png;base64,'+document.getElementById('hand-image')?.textContent||value==='data:image/png;base64,'+document.getElementById('artwork')?.textContent))window.sceneImageLoads++;setter.set.call(this,value)}});
 });
 await page.goto(index);await expect.poll(()=>page.locator('#portrait-canvas').evaluate(c=>c.width)).toBeGreaterThan(300);
 await page.keyboard.press('p');const portrait=await pixels(page,'#portrait-canvas');
 await openCatalog(page,isMobile);await waitRobot(page);
 const frozen=await pixels(page,'#hand-canvas');await page.waitForTimeout(300);expect(await pixels(page,'#hand-canvas')).toBe(frozen);
 await page.keyboard.press('Escape');expect(await pixels(page,'#portrait-canvas')).toBe(portrait);
 await openCatalog(page,isMobile);expect(await pixels(page,'#hand-canvas')).toBe(frozen);
 await page.keyboard.press('p');await expect.poll(()=>pixels(page,'#hand-canvas')).not.toBe(frozen);
 await page.keyboard.press('p');const stopped=await pixels(page,'#hand-canvas');await page.waitForTimeout(250);expect(await pixels(page,'#hand-canvas')).toBe(stopped);
 await page.keyboard.press('Escape');await page.keyboard.press('p');
 await page.locator('#sound').click();await expect.poll(()=>page.locator('#song').evaluate(a=>a.currentTime)).toBeGreaterThan(.1);
 const start=await page.locator('#song').evaluate(a=>a.currentTime);
 for(let i=0;i<10;i++){
  await openCatalog(page,isMobile);
  const before=await page.evaluate(()=>({...window.drawCounts}));
  await page.waitForTimeout(100);
  const during=await page.evaluate(()=>({...window.drawCounts}));expect(during['portrait-canvas']).toBe(before['portrait-canvas']);
  await page.keyboard.press('Escape');
  const left=await page.evaluate(()=>window.drawCounts['hand-canvas']);await page.waitForTimeout(100);
  expect(await page.evaluate(()=>window.drawCounts['hand-canvas'])).toBe(left);
 }
 await expect(page.locator('audio')).toHaveCount(1);
 expect(await page.evaluate(()=>window.sceneImageLoads)).toBe(2);
 await expect.poll(()=>page.locator('#song').evaluate(a=>a.currentTime)).toBeGreaterThan(start);
 await openCatalog(page,isMobile);const meter=()=>page.locator('.meter i').evaluateAll(nodes=>nodes.map(i=>i.style.transform));
 const first=await meter();await expect.poll(meter).not.toEqual(first);
 await page.keyboard.press('m');await expect(page.locator('#song')).toHaveJSProperty('paused',true);
});

test('контролируемый кадр робота, P, R и логотип',async({page,isMobile})=>{
 await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
 await page.goto(index+'#projects');await waitRobot(page);
 await page.clock.pauseAt(new Date('2026-01-01T00:00:05Z'));
 const frame=await pixels(page,'#hand-canvas');
 await page.keyboard.press('p');expect(await pixels(page,'#hand-canvas')).toBe(frame);
 await page.clock.fastForward(1200);expect(await pixels(page,'#hand-canvas')).toBe(frame);
 await page.keyboard.press('r');expect(await pixels(page,'#hand-canvas')).toBe(frame);
 await page.keyboard.press('p');await page.clock.fastForward(40);expect(await pixels(page,'#hand-canvas')).toBe(frame);
 await page.clock.fastForward(80);expect(await pixels(page,'#hand-canvas')).not.toBe(frame);
 await page.keyboard.press('p');await page.locator('.brand').click();await expect(page.locator('#portrait-canvas')).toBeVisible();
 await expect(page.locator('body')).not.toHaveClass(/paused/);
});

test('reduced motion, быстрые переходы до загрузки и прямой вход',async({page,isMobile})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto(index);
 await openCatalog(page,isMobile);await page.keyboard.press('Escape');await openCatalog(page,isMobile);
 await waitRobot(page);const still=await pixels(page,'#hand-canvas');
 await page.keyboard.press('p');await page.keyboard.press('r');await page.waitForTimeout(300);expect(await pixels(page,'#hand-canvas')).toBe(still);
 await page.keyboard.press('Escape');await openCatalog(page,isMobile);expect(await pixels(page,'#hand-canvas')).toBe(still);
 await page.emulateMedia({reducedMotion:'no-preference'});await expect.poll(()=>pixels(page,'#hand-canvas')).not.toBe(still);
 await page.keyboard.press('Escape');await page.emulateMedia({reducedMotion:'reduce'});
 await openCatalog(page,isMobile);
 // Independent rasterizations in Chromium can differ by a small fraction of one RGB level.
 await expect.poll(async()=>imageDifference(still,await pixels(page,'#hand-canvas'))).toBeLessThan(.05);
 const restored=await pixels(page,'#hand-canvas');await page.waitForTimeout(300);
 expect((await pixels(page,'#hand-canvas'))===restored).toBe(true);
});

test('V2: целые строки, независимая прокрутка и мобильный свайп',async({page,isMobile})=>{
 for(const [width,height] of [[320,568],[390,844],[768,1024],[850,900],[851,900],[1366,768],[1600,758],[2048,970]]){
  await page.setViewportSize({width,height});await page.goto(index+'#projects');await waitRobot(page);
  // The robot's existing frame can be ready before ResizeObserver applies the new list geometry.
  await expect.poll(()=>page.locator('#projects').evaluate(el=>{
   const expected=sectionGeometry(el.clientWidth,el.clientHeight);
   return ['left','row','view'].every(key=>Math.abs(parseFloat(el.style.getPropertyValue('--section-'+key))-expected[key])<.001);
  })).toBe(true);
  const layout=await page.locator('#projects').evaluate(el=>{const list=el.querySelector('#project-grid'),rect=list.getBoundingClientRect();return {width:el.clientWidth,scrollWidth:el.scrollWidth,hero:el.querySelector('.projects-hero').getBoundingClientRect().height,overflow:list.scrollHeight>list.clientHeight+1,full:[...list.children].filter(c=>{const r=c.getBoundingClientRect();return r.top>=rect.top-.5&&r.bottom<=rect.bottom+.5}).length}});
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width+1);expect(layout.hero).toBeLessThan(height);
  if(width===1600||width===2048)expect(layout.full).toBe(3);
  if(width>850){const before=await page.locator('#hand-canvas').boundingBox();if(layout.overflow){await page.locator('#project-grid').evaluate(el=>el.scrollTop=el.scrollHeight);await expect.poll(()=>page.locator('#project-grid').evaluate(el=>el.scrollTop)).toBeGreaterThan(0)}else{expect(layout.full).toBe(4);await expect(page.locator('.section-track,.section-thumb')).toHaveCount(0)}expect(await page.locator('#hand-canvas').boundingBox()).toEqual(before);expect(await page.locator('#projects').evaluate(el=>el.scrollTop)).toBe(0)}
  if(width<=390){if(isMobile){const cdp=await page.context().newCDPSession(page),box=await page.locator('#hand-canvas').boundingBox(),x=Math.round(box.x+box.width*.5),y=Math.round(box.y+box.height*.8);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*18}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}else await page.locator('#projects').evaluate(el=>el.scrollTop=300);await expect.poll(()=>page.locator('#projects').evaluate(el=>el.scrollTop)).toBeGreaterThan(0)}
 }
});

test('задержка загрузки робота, уход, реакция на касание и скрытая вкладка',async({page,isMobile})=>{
 await page.addInitScript(()=>{
  const descriptor=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{...descriptor,set(value){
   if(value==='data:image/png;base64,'+document.getElementById('hand-image')?.textContent)setTimeout(()=>descriptor.set.call(this,value),400);
   else descriptor.set.call(this,value);
  }});
 });
 await page.goto(index);await openCatalog(page,isMobile);await page.keyboard.press('Escape');
 await page.waitForTimeout(500);await openCatalog(page,isMobile);await waitRobot(page);
 await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
 await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
 for(let i=0;i<30;i++)await page.clock.fastForward(80);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
 const still=await pixels(page,'#hand-canvas');await page.clock.fastForward(5000);expect(await pixels(page,'#hand-canvas')).toBe(still);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
 await page.clock.fastForward(40);expect(await pixels(page,'#hand-canvas')).toBe(still);
 const box=await page.locator('#hand-canvas').boundingBox();
 const x=box.x+box.width*.64,y=box.y+box.height*.65;
 if(isMobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
 await page.clock.fastForward(80);expect(await pixels(page,'#hand-canvas')).not.toBe(still);
});

test('при ошибке загрузки робота каталог остаётся доступен',async({page})=>{
 await page.addInitScript(()=>{
  const descriptor=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{...descriptor,set(value){
   if(value==='data:image/png;base64,'+document.getElementById('hand-image')?.textContent)queueMicrotask(()=>this.dispatchEvent(new Event('error')));
   else descriptor.set.call(this,value);
  }});
 });
 await page.goto(index+'#projects');await expect(page.locator('#hand-fallback')).toBeVisible();
 await expect(cards(page)).toHaveCount(4);await page.getByRole('link',{name:'Robot Fix',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Robot Fix'})).toBeVisible();
});

test('импульс от указателя или касания отличается от обычного кадра робота',async({page,isMobile})=>{
 const start=new Date('2026-01-01T00:00:00Z');
 await page.clock.install({time:start});await page.clock.pauseAt(new Date(start.getTime()+10000));
 async function sample(press){
  if(press)await page.reload();else await page.goto(index+'#projects');
  await page.clock.fastForward(40);await waitRobot(page);
  for(let i=0;i<43;i++)await page.clock.fastForward(80);
  const before=await pixels(page,'#hand-canvas');
  if(press){
   const box=await page.locator('#hand-canvas').boundingBox();
   const x=box.x+box.width*.64,y=box.y+box.height*.65;
   if(isMobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  }
  for(let i=0;i<3;i++)await page.clock.fastForward(80);
  return {before,after:await pixels(page,'#hand-canvas')};
 }
 const control=await sample(false),reaction=await sample(true);
 const baselineDifference=await imageDifference(reaction.before,control.before);
 expect(baselineDifference).toBeLessThan(.05);
 expect(await imageDifference(reaction.after,control.after)).toBeGreaterThan(Math.max(.05,baselineDifference*4));
});

test('3D-робот: WebGL собирает модель, поворачивает её и вращает колёса',async({page})=>{
 const start=new Date('2026-01-01T00:00:00Z');
 await page.clock.install({time:start});await page.clock.pauseAt(new Date(+start+10000));
 await page.addInitScript(()=>{
  const draw=WebGLRenderingContext.prototype.drawArrays;
  WebGLRenderingContext.prototype.drawArrays=function(...args){
   draw.apply(this,args);
   if(args[0]===this.TRIANGLES)window.robotGL=this;
  };
 });
 await page.goto(index+'#projects');await page.clock.fastForward(40);await waitRobot(page);
 // Read linked shader uniforms, since the 2D background moves even without WebGL.
 const pose=()=>page.evaluate(()=>{
  const gl=window.robotGL;
  if(!gl)throw Error('Нет отрисовки модели WebGL');
  const program=gl.getParameter(gl.CURRENT_PROGRAM);
  const read=name=>gl.getUniform(program,gl.getUniformLocation(program,name));
  const [left,right,spin,lift]=read('motion');
  return {left,right,spin,lift,yaw:read('view')[0]*180/Math.PI,error:gl.getError(),lost:gl.isContextLost()};
 });
 const first=await pose();
 expect(first).toMatchObject({left:174,right:174,lift:149,error:0,lost:false});
 expect(first.spin).toBeCloseTo(0);
 expect(first.yaw).toBeCloseTo(-30);
 for(let i=0;i<86;i++)await page.clock.fastForward(80);
 const turned=await pose();
 expect(turned).toMatchObject({left:0,right:0,lift:0,error:0,lost:false});
 expect(turned.yaw).toBeCloseTo(31);
 expect(turned.spin).toBeCloseTo(-61*Math.PI/180*344/218);
});

test('без WebGL видна собранная модель из встроенного PNG',async({page})=>{
 await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext,draw=CanvasRenderingContext2D.prototype.drawImage;
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   return type.startsWith('webgl')?null:get.call(this,type,...args);
  };
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
   draw.call(this,image,...args);
   if(this.canvas.id==='hand-canvas'&&image instanceof HTMLImageElement){
    window.robotPNG=image.naturalWidth>0&&image.src==='data:image/png;base64,'+document.getElementById('hand-image').textContent;
   }
  };
 });
 await page.goto(index+'#projects');await waitRobot(page);
 expect(await page.evaluate(()=>window.robotPNG)).toBe(true);
 await expect(cards(page)).toHaveCount(4);
});
