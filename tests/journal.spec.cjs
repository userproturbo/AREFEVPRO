const { test, expect } = require('./browser.cjs');
const { pathToFileURL } = require('node:url');
const path=require('node:path');
const index=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const feed=page=>page.locator('.memory-entry:visible');
const pixels=page=>page.locator('#memory-canvas').evaluate(canvas=>canvas.toDataURL());
test.use({timezoneId:'America/Los_Angeles'});
test.beforeEach(async({context})=>context.setOffline(true));
async function openSection(page,isMobile,name){
 if(isMobile)await page.locator('#menu').click();
 await page.getByRole('navigation',{name:'Основное меню'}).getByRole('button',{name,exact:true}).click();
}
async function openJournal(page,isMobile){await openSection(page,isMobile,'Журнал');await expect(page.locator('#memory-title')).toBeVisible()}
async function waitBook(page){await expect.poll(()=>page.locator('#memory-canvas').evaluate(canvas=>canvas.width>300&&canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some((v,i)=>i%4===2&&v>100))).toBe(true)}

// A fresh file context must have nine examples and no local editor or data store.
test('девять примеров, хронология, формат, тема, поиск, календарь и избранное',async({page})=>{
 await page.goto(index+'#journal');await expect(feed(page)).toHaveCount(9);
 await expect(feed(page).first().locator('time')).toHaveAttribute('datetime','2026-12-19');
 await expect(feed(page).first().locator('.memory-date')).toContainText('19 декабря 2026');
 await expect(page.locator('#memory-new')).toHaveCount(0);await expect(page.locator('#memory-editor')).toHaveCount(0);
 expect(await page.evaluate(()=>typeof createLocalMemoryEditor)).toBe('undefined');
 await page.getByRole('button',{name:'Истории',exact:true}).click();await expect(feed(page)).toHaveCount(2);
 await page.getByRole('button',{name:'Поиск',exact:true}).click();const search=page.getByRole('searchbox',{name:'Искать по тексту и рубрикам'});
 await expect(search).toBeFocused();await search.fill(' ПОДЪЁМНИКИ ');await expect(feed(page)).toHaveCount(1);
 await search.fill('');await search.pressSequentially('pmr');await expect(search).toHaveValue('pmr');
 await expect(feed(page)).toHaveCount(0);await expect(page.locator('#song')).toHaveJSProperty('paused',true);await expect(page.locator('body')).not.toHaveClass(/paused/);
 await page.getByRole('button',{name:'Сбросить фильтры'}).click();await expect(feed(page)).toHaveCount(9);
 await page.getByRole('button',{name:'В избранное — Пока спят подъёмники'}).click();await page.getByRole('button',{name:'Избранное',exact:true}).click();await expect(feed(page)).toHaveCount(1);
 await page.reload();await page.getByRole('button',{name:'Избранное',exact:true}).click();await expect(feed(page)).toHaveCount(1);
 await page.getByRole('button',{name:'Избранное',exact:true}).click();await page.getByRole('button',{name:'Фото',exact:true}).click();await expect(feed(page)).toHaveCount(5);
 await page.getByRole('button',{name:'Календарь и темы',exact:true}).click();await expect(page.locator('#memory-archive')).toBeVisible();
 await page.getByRole('combobox',{name:'Тема',exact:true}).selectOption('PROроупджампинг');await page.getByRole('combobox',{name:'Месяц',exact:true}).selectOption('2026-11');await page.getByRole('button',{name:'Показать'}).click();await expect(feed(page)).toHaveCount(1);
 await page.getByRole('button',{name:'Поиск',exact:true}).click();await search.fill('краю');await expect(feed(page)).toHaveCount(1);
 await page.getByRole('button',{name:'Избранное',exact:true}).click();await expect(feed(page)).toHaveCount(0);
 await page.getByRole('button',{name:'Сбросить фильтры'}).click();await page.getByRole('button',{name:'Видео',exact:true}).click();await expect(page.getByText('Видео пока нет',{exact:true})).toBeVisible();
});

test('альбом, чтение, прямые ссылки, история и точный возврат к записи',async({page,isMobile})=>{
 await page.goto(index+'#journal');await page.getByRole('button',{name:'Поиск',exact:true}).click();await page.locator('#memory-search').fill('подъёмники');
 const entry=page.getByRole('link',{name:'Пока спят подъёмники',exact:true});await entry.scrollIntoViewIfNeeded();
 const scroll=await page.locator('#journal').evaluate(el=>el.scrollTop);
 if(isMobile)await entry.tap();else await entry.click();
 await expect(page).toHaveURL(index+'#journal/alps');await expect(page.locator('#memory-reader-title')).toBeFocused();
 await expect(page.locator('.memory-reader-body p').first()).toContainText('Первые лучи');
 await expect(page.locator('.memory-position')).toHaveText('1 / 3');await expect(page.locator('.memory-viewer img')).toHaveAttribute('alt','Лыжник на фоне утренних гор');
 await page.keyboard.press('ArrowRight');await expect(page.locator('.memory-position')).toHaveText('2 / 3');await expect(page.locator('.memory-caption')).toHaveText('Лыжи в первом свете дня');
 await page.keyboard.press('ArrowRight');await expect(page.locator('.memory-position')).toHaveText('3 / 3');await page.getByRole('button',{name:'Следующее фото'}).click();await expect(page.locator('.memory-position')).toHaveText('1 / 3');
 await page.goBack();await expect(entry).toBeFocused();await expect(page.locator('#memory-search')).toHaveValue('подъёмники');expect(await page.locator('#journal').evaluate(el=>el.scrollTop)).toBe(scroll);
 await page.goForward();await expect(page.locator('#memory-reader-title')).toHaveText('Пока спят подъёмники');await page.reload();await expect(page.locator('#memory-reader-title')).toBeVisible();
 await page.getByRole('link',{name:'← К журналу'}).click();await expect(entry).toBeFocused();await expect(feed(page)).toHaveCount(1);
 await page.goto(index);for(const [id,title] of [['pause','Одна секунда тишины'],['bridge','На краю осени'],['train','Место у окна']]){await page.goto(index+'#journal/'+id);await expect(page.locator('#memory-reader-title')).toHaveText(title);await page.getByRole('link',{name:'← К журналу'}).click();await expect(feed(page)).toHaveCount(9)}
 await page.goto(index+'#journal/unknown');await expect(page.getByRole('heading',{name:'Запись не найдена'})).toBeVisible();await page.keyboard.press('Escape');await expect(page).toHaveURL(index+'#journal');await expect(feed(page)).toHaveCount(9);
});

test('ручная пауза до первого входа, вращение орбиты и скрытая вкладка',async({page,isMobile})=>{
 const start=new Date('2026-01-01T00:00:00Z');await page.clock.install({time:start});await page.clock.pauseAt(new Date(start.getTime()+10000));
 await page.goto(index);await expect.poll(()=>page.locator('#portrait-canvas').evaluate(c=>c.width)).toBeGreaterThan(300);
 await page.keyboard.press('p');await openJournal(page,isMobile);await waitBook(page);
 const assembled=await pixels(page);await page.clock.fastForward(1400);expect(await pixels(page)).toBe(assembled);
 await page.keyboard.press('Escape');await openJournal(page,isMobile);expect(await pixels(page)).toBe(assembled);
 await page.keyboard.press('p');await page.clock.fastForward(40);expect(await pixels(page)).toBe(assembled);
 for(let i=0;i<11;i++)await page.clock.fastForward(80);
 const turning=await pixels(page);expect(turning).not.toBe(assembled);await page.keyboard.press('p');expect(await pixels(page)).toBe(turning);
 await page.clock.fastForward(1000);expect(await pixels(page)).toBe(turning);await page.keyboard.press('p');await page.clock.fastForward(40);expect(await pixels(page)).toBe(turning);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
 await page.clock.fastForward(5000);expect(await pixels(page)).toBe(turning);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
 await page.clock.fastForward(40);expect(await pixels(page)).toBe(turning);await page.clock.fastForward(80);expect(await pixels(page)).not.toBe(turning);
});

test('reduced motion: выбор второго и третьего фото с орбиты, возврат к списку',async({page,isMobile})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto(index+'#journal');await waitBook(page);const still=await pixels(page);
 await page.keyboard.press('p');await page.waitForTimeout(300);expect(await pixels(page)).toBe(still);
 // The approved static angle is π/10. Project the centers of the second and fifth orbit tiles.
 async function choose(index){const box=await page.locator('#memory-canvas').boundingBox(),a=Math.PI/10+index*2*Math.PI/10,u=Math.sin(a),f=1/(1-.14*u),z=(u-.14)*f,side=Math.sqrt(1-.14**2)*Math.cos(a)*f,x=427*side,y=182+58*z-.018*x,k=Math.min((box.width<=850?.996:.552)*box.width/1000,box.height/744);const px=box.x+box.width*(box.width<=850?.5:.716)+x*k,py=box.y+box.height*.5+(y-366)*k;if(isMobile)await page.touchscreen.tap(px,py);else await page.mouse.click(px,py)}
 await choose(1);await expect(page.locator('#memory-reader-title')).toHaveText('Пока спят подъёмники');await expect(page.locator('.memory-position')).toHaveText('2 / 3');
 await page.getByRole('link',{name:'← К журналу'}).click();await expect(feed(page)).toHaveCount(9);await choose(4);await expect(page.locator('.memory-position')).toHaveText('3 / 3');
 await page.keyboard.press('Escape');await expect(page.locator('#memory-title')).toBeVisible();await page.keyboard.press('Escape');await openJournal(page,isMobile);await expect(page.locator('#memory-title')).toBeVisible();
});

test('десять быстрых переходов, скрытые Canvas и непрерывный звук',async({page,isMobile})=>{
 await page.addInitScript(()=>{
  window.draws={'portrait-canvas':0,'hand-canvas':0,'memory-canvas':0};window.books=0;
  const original=CanvasRenderingContext2D.prototype.fillRect;
  CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){if(this.canvas.id in window.draws&&w>500&&h>200)window.draws[this.canvas.id]++;return original.call(this,x,y,w,h)};
  const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...args){if(this.id==='memory-canvas')window.books++;return get.apply(this,args)};
 });
 await page.goto(index);await page.locator('#sound').click();await expect.poll(()=>page.locator('#song').evaluate(a=>a.currentTime)).toBeGreaterThan(.1);
 const before=await page.locator('#song').evaluate(a=>a.currentTime);
 for(let i=0;i<10;i++){
  await openJournal(page,isMobile);
  const counts=await page.evaluate(()=>({...window.draws}));await page.waitForTimeout(85);
  const next=await page.evaluate(()=>({...window.draws}));expect(next['portrait-canvas']).toBe(counts['portrait-canvas']);expect(next['hand-canvas']).toBe(counts['hand-canvas']);
  if(i%2===0)await openSection(page,isMobile,'Проекты');else await page.keyboard.press('Escape');
  const frozen=await page.evaluate(()=>window.draws['memory-canvas']);await page.waitForTimeout(80);expect(await page.evaluate(()=>window.draws['memory-canvas'])).toBe(frozen);
 }
 await expect.poll(()=>page.locator('#song').evaluate(a=>a.currentTime)).toBeGreaterThan(before);
 await expect(page.locator('#song')).toHaveJSProperty('paused',false);await expect(page.locator('audio')).toHaveCount(1);expect(await page.evaluate(()=>window.books)).toBe(1);
});

test('адаптивность и прокрутка через орбиту',async({page,isMobile})=>{
 for(const [width,height] of [[320,568],[390,844],[768,1024],[850,900],[851,900],[1366,768],[1600,758],[2048,970]]){
  await page.setViewportSize({width,height});await page.goto(index+'#journal');await waitBook(page);
  const layout=await page.locator('#journal').evaluate(el=>{const list=el.querySelector('#memory-feed'),rect=list.getBoundingClientRect();return {width:el.clientWidth,scrollWidth:el.scrollWidth,hero:el.querySelector('.memory-hero').clientHeight,full:[...list.children].filter(c=>{const r=c.getBoundingClientRect();return r.top>=rect.top-.5&&r.bottom<=rect.bottom+.5}).length}});expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width+1);expect(layout.hero).toBeLessThan(height);
  await expect(page.locator('#memory-canvas')).toHaveCSS('touch-action','pan-y pinch-zoom');
  if(width===1600)expect(layout.full).toBe(3);
  if(width>850){const box=await page.locator('#memory-canvas').boundingBox();await page.locator('#memory-feed').evaluate(el=>el.scrollTop=el.scrollHeight);await expect.poll(()=>page.locator('#memory-feed').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);expect(await page.locator('#memory-canvas').boundingBox()).toEqual(box);expect(await page.locator('#journal').evaluate(el=>el.scrollTop)).toBe(0)}
  if(width<=390){
   if(isMobile){const cdp=await page.context().newCDPSession(page),box=await page.locator('#memory-canvas').boundingBox();const x=Math.round(box.x+box.width*.5),y=Math.round(box.y+box.height*.7);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*18}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
   else await page.locator('#journal').evaluate(el=>el.scrollTop=300);
   await expect.poll(()=>page.locator('#journal').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  }
 }
});

test('отказ localStorage не мешает чтению и избранному в текущем сеансе',async({page})=>{
 await page.addInitScript(()=>{Storage.prototype.getItem=Storage.prototype.setItem=function(){throw new DOMException('Denied','SecurityError')}});
 await page.goto(index+'#journal');await page.getByRole('button',{name:'В избранное — Пока спят подъёмники'}).click();await page.getByRole('button',{name:'Избранное',exact:true}).click();await expect(feed(page)).toHaveCount(1);await page.getByRole('link',{name:'Пока спят подъёмники',exact:true}).click();await expect(page.locator('#memory-reader-title')).toBeVisible();
});

test('орбита: пауза появления, наведение замораживает угол, уход продолжает вращение',async({page,isMobile})=>{
 await page.goto(index);await page.evaluate(()=>{const original=window.createOrbit;window.createOrbit=function(...args){const result=original(...args),paint=result.paint;result.paint=function(t,angle,hover,picked,still){const tiles=paint(t,angle,hover,picked,still);window.orbitState={t,angle,hover,picked,tiles};return tiles};return result}});
 const start=new Date('2026-01-01T00:00:00Z');await page.clock.install({time:start});await page.clock.pauseAt(new Date(start.getTime()+10000));await openJournal(page,isMobile);await waitBook(page);
 for(let i=0;i<6;i++)await page.clock.fastForward(80);
 await page.keyboard.press('p');const early=await pixels(page);await page.clock.fastForward(1600);expect(await pixels(page)).toBe(early);
 await page.keyboard.press('p');await page.clock.fastForward(40);expect(await pixels(page)).toBe(early);
 for(let i=0;i<36;i++)await page.clock.fastForward(80);
 if(!isMobile){
  const point=await page.evaluate(()=>{const box=document.querySelector('#memory-canvas').getBoundingClientRect(),tile=window.orbitState.tiles.find(q=>q.z>.8),k=Math.min(.552*box.width/1000,box.height/744);return {x:box.left+box.width*.716+tile.x*k,y:box.top+box.height*.5+(tile.y-366)*k}});
  await page.mouse.move(point.x,point.y);await page.clock.fastForward(80);const before=await page.evaluate(()=>window.orbitState);expect(before.hover).toBeTruthy();
  for(let i=0;i<16;i++)await page.clock.fastForward(80);const during=await page.evaluate(()=>window.orbitState);expect(during.angle).toBe(before.angle);expect(during.t).toBeGreaterThan(before.t);await expect(page.locator('#memory-tip')).toBeVisible();
  await page.mouse.move(1,1);await page.clock.fastForward(80);const after=await page.evaluate(()=>window.orbitState);expect(after.angle).not.toBe(during.angle);await expect(page.locator('#memory-tip')).toBeHidden();
  expect(after.angle-during.angle).toBeCloseTo((after.t-during.t)*2*Math.PI/50,8);
  await expect(page.locator('.memory-entry.over')).toHaveCount(0);
 }
});

function stillPoint(box,i){
 const k=Math.min((box.width<=850?.996:.552)*box.width/1000,box.height/744);
 const a=Math.PI/10+i*Math.PI/5,u=Math.sin(a),z=(u-.14)/(1-.14*u);
 const x=427*Math.sqrt(1-.14**2)*Math.cos(a)/(1-.14*u);
 return [box.x+box.width*(box.width<=850?.5:.716)+x*k,box.y+box.height/2+(-184+58*z-.018*x)*k];
}

test('подпись на снимке не закрывает клик и следует за карточкой',async({page,isMobile})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto(index+'#journal');await waitBook(page);
 const canvas=page.locator('#memory-canvas'),tip=page.locator('#memory-tip');
 const box=await canvas.boundingBox(),point=i=>stillPoint(box,i);
 if(isMobile){
  await page.touchscreen.tap(...point(2));await expect(tip).toBeHidden();
  await expect(page.locator('#memory-reader-title')).toHaveText('Туман над озером');
  return;
 }
 for(const [i,title,date] of [[2,'Туман над озером','18 ноября 2026'],[0,'На краю осени','2 ноября 2026'],[1,'Пока спят подъёмники','19 декабря 2026']]){
  await page.mouse.move(2,2);
  await page.mouse.move(...point(i));
  await expect(tip.locator('strong')).toHaveText(title);
  await expect(tip.locator('time')).toHaveText(date);
  await expect(tip).toHaveCSS('pointer-events','none');
  await expect(page.locator('.memory-entry.over')).toHaveCount(1);
  const bounds=await tip.boundingBox(),[x,y]=point(i);
  expect(Math.abs(bounds.x+bounds.width/2-x)).toBeLessThan(bounds.width/2);
  expect(Math.abs(bounds.y+bounds.height/2-y)).toBeLessThan(2);
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(box.x+box.width);
  expect(await tip.evaluate(el=>el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth)).toBe(true);
 }
 const date=await tip.locator('time').boundingBox();
 await page.mouse.click(date.x+date.width/2,date.y+date.height/2);
 await expect(tip).toBeHidden();
 await expect(page.locator('#memory-reader-title')).toHaveText('Пока спят подъёмники');
 await expect(page.locator('.memory-position')).toHaveText('2 / 3');
});

test('быстрая смена снимков и открытие в альбомной ориентации',async({page,isMobile})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:844,height:390});
  await page.goto(index+'#journal');
  await waitBook(page);
  const box=await page.locator('#memory-canvas').boundingBox();
  // Use the two outermost visible prints and the central photo without waiting between moves.
  const center=stillPoint(box,2);
  const tip=page.locator('#memory-tip');
  if(isMobile){
    await page.touchscreen.tap(...center);
  }else{
    for(let i=0;i<8;i++){
      await page.mouse.move(...stillPoint(box,i%2?4:0));
      await expect(tip.locator('strong')).toHaveText(i%2?'Пока спят подъёмники':'На краю осени');
      await page.mouse.move(...center);
      await expect(tip.locator('strong')).toHaveText('Туман над озером');
    }
    await page.mouse.move(1,1);
    await expect(tip).toBeHidden();
    await expect(page.locator('.memory-entry.over')).toHaveCount(0);
    await page.mouse.click(...center);
  }
  await expect(page.locator('#memory-reader-title')).toHaveText('Туман над озером');
  await expect(tip).toBeHidden();
});

test('полный оборот: десять снимков, подписи и открытие выбранного кадра альбома',async({page,isMobile})=>{
  test.setTimeout(60000);
  const examples=require('../src/memory-examples.json');
  const start=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(+start+10000));
  await page.goto(index);
  // Observe the real projection without changing its angle, order or hit testing.
  await page.evaluate(()=>{
    const create=window.createOrbit;
    window.createOrbit=(...args)=>{
      const orbit=create(...args),paint=orbit.paint;
      orbit.paint=(t,angle,hover,...rest)=>{
        const tiles=paint(t,angle,hover,...rest);
        window.front={angle,hover,tile:tiles.at(-1)};
        return tiles;
      };
      return orbit;
    };
  });
  await openJournal(page,isMobile);
  await waitBook(page);
  const advance=async ms=>{
    for(;ms>0;ms-=80)await page.clock.fastForward(Math.min(80,ms));
  };
  await advance(2400);
  const seen=new Set(),tip=page.locator('#memory-tip');
  const initial=await page.evaluate(()=>window.front.angle);
  for(let i=0;i<10;i++){
    const {tile,angle}=await page.evaluate(()=>window.front);
    expect((angle-initial+2*Math.PI)%(2*Math.PI)).toBeCloseTo(i*Math.PI/5,6);
    expect(seen.has(tile.name)).toBe(false);
    seen.add(tile.name);
    const record=examples.find(r=>r.files.includes(tile.name+'.webp'));
    const box=await page.locator('#memory-canvas').boundingBox();
    const k=Math.min((box.width<=850?.996:.552)*box.width/1000,box.height/744);
    const x=box.x+box.width*(box.width<=850?.5:.716)+tile.x*k,y=box.y+box.height/2+(tile.y-366)*k;
    if(isMobile){
      await page.touchscreen.tap(x,y);
    }else{
      await page.mouse.move(x,y);
      await expect(tip.locator('strong')).toHaveText(record.title);
      await expect(tip.locator('time')).toHaveAttribute('datetime',record.date);
      await expect(page.locator('.memory-entry.over')).toHaveAttribute('data-id',record.id);
      expect(await page.evaluate(()=>window.front.tile.skew)).toBe(0);
      expect(await tip.evaluate(el=>el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth)).toBe(true);
      const label=await tip.locator(i%2?'time':'strong').boundingBox();
      await page.mouse.click(label.x+label.width/2,label.y+label.height/2);
      await page.mouse.move(1,1);
    }
    await expect(tip).toBeHidden();
    await expect(page.locator('#memory-reader-title')).toHaveText(record.title);
    expect(await page.locator('.memory-viewer img').evaluate((img,name)=>
      img.src===JSON.parse(document.querySelector('#memory-media-data').textContent)[name],tile.name)).toBe(true);
    await page.goBack();
    await expect(page.locator('#journal')).toBeVisible();
    await expect(tip).toBeHidden();
    await page.clock.fastForward(40); // first frame establishes the new time origin
    await advance(5000);
  }
  expect(seen.size).toBe(10);
  expect(await page.evaluate(()=>window.front.angle)).toBeCloseTo(initial,6);
});

for(const height of [900,390]){
  test(`850×900 ↔ 851×${height}: орбита не смещается с первого кадра`,async({page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(index+'#journal');
    await waitBook(page);
    const journal=page.locator('#journal');
    for(let i=0;i<4;i++){
      await page.setViewportSize({width:850,height:900});
      // Let the list restore its mobile scroll position before setting the test offset.
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await journal.evaluate(el=>el.scrollTop=300);
      await expect.poll(()=>journal.evaluate(el=>el.scrollTop)).toBe(300);
      await journal.evaluate(el=>{
        const canvas=el.querySelector('#memory-canvas');
        const position=()=>[el.scrollTop,canvas.getBoundingClientRect().top-el.getBoundingClientRect().top];
        // Capture the transient offset before ResizeObserver can correct it.
        window.orbitResizeFrames=null;
        window.addEventListener('resize',function measure(){
          if(innerWidth!==851)return;
          window.removeEventListener('resize',measure);
          const resize=position();
          requestAnimationFrame(()=>{
            const first=position();
            requestAnimationFrame(()=>{window.orbitResizeFrames={resize,first,settled:position()}});
          });
        });
      });
      await page.setViewportSize({width:851,height});
      await page.waitForFunction(()=>window.orbitResizeFrames!==null);
      expect(await page.evaluate(()=>window.orbitResizeFrames),`851×${height}, повтор ${i+1}`)
        .toEqual({resize:[0,0],first:[0,0],settled:[0,0]});
    }
  });
}
