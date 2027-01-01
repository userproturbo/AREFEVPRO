const { test, expect } = require('./browser.cjs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test('Поток частиц следует за страницей проекта и не перехватывает свайпы', async ({ page, isMobile }) => {
  await page.context().setOffline(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(index + '#projects/arefevpro');
  const rail = page.locator('#particle-scrollbar');
  await expect(rail).toBeVisible();
  const canvas = rail.locator('canvas');
  const pixels = () => canvas.evaluate(el => el.toDataURL());
  const top = await pixels();
  const feed = page.locator('#project-detail');
  if (isMobile) {
    await expect(rail).toHaveCSS('pointer-events', 'none');
    await feed.evaluate(el => el.scrollTop = el.scrollHeight);
  } else {
    const { x, y, width, height } = await rail.boundingBox();
    await page.mouse.move(x + width / 2, y + 15);
    await page.mouse.down();
    await page.mouse.move(x + width / 2, y + height - 5, { steps: 4 });
    await page.mouse.up();
    await page.mouse.move(5, 5);
  }
  await expect.poll(() => feed.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect.poll(async () => (await pixels()) !== top).toBe(true);
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(rail).toBeHidden();
  await page.emulateMedia({ forcedColors: 'none' });
  await expect(rail).toBeVisible();
  await page.goto(index + '#projects');
  await expect(page.locator('#projects')).toBeVisible();
  await expect(rail).toBeHidden();
  await page.goto(index + '#');
  await expect(rail).toBeHidden();
});

const canvasFrame=page=>page.locator('#particle-scrollbar canvas').evaluate(canvas=>canvas.toDataURL());
const paintCount=page=>page.evaluate(()=>window.particlePaints);

async function checkOverflow(page, root, target){
  await expect(root).toBeVisible();
  await expect.poll(async()=>target.evaluate(el=>{
    const rail=document.querySelector('#particle-scrollbar');
    const overflow=el.clientHeight>0&&el.scrollHeight-el.clientHeight>=2&&!el.closest('[hidden]');
    return rail.hidden===!overflow&&(!overflow||rail.getAttribute('aria-controls')===el.id);
  })).toBe(true);
}

test('след реагирует на смену направления, затухает, останавливается по P и reduced motion',async({page,isMobile})=>{
  await page.context().setOffline(true);
  await page.addInitScript(()=>{
    window.particlePaints=0;
    const clear=CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect=function(...args){
      if(this.canvas.parentElement?.id==='particle-scrollbar')window.particlePaints++;
      return clear.apply(this,args);
    };
  });
  await page.goto(index+'#projects/arefevpro');
  const rail=page.locator('#particle-scrollbar'),feed=page.locator('#project-detail');
  await expect(rail).toBeVisible();
  const move=async fraction=>{
    await feed.evaluate((el,f)=>el.scrollTop=(el.scrollHeight-el.clientHeight)*f,fraction);
    await expect.poll(async()=>Number(await rail.getAttribute('aria-valuenow'))).toBe(Math.round(fraction*100));
  };
  const before=await canvasFrame(page);
  await move(.85);const downward=await canvasFrame(page);
  await move(.28);const upward=await canvasFrame(page);
  expect(downward).not.toBe(before);expect(upward).not.toBe(downward);
  await page.waitForTimeout(1000);
  const settled=await canvasFrame(page),idle=await paintCount(page);
  expect(settled).not.toBe(upward);
  await page.waitForTimeout(220);expect(await paintCount(page)).toBe(idle);
  await move(.72);await page.keyboard.press('p');await expect(page.locator('body')).toHaveClass(/paused/);
  const frozen=await canvasFrame(page);await page.waitForTimeout(220);expect(await canvasFrame(page)).toBe(frozen);
  await move(.16);const pausedPaints=await paintCount(page);await page.waitForTimeout(220);expect(await paintCount(page)).toBe(pausedPaints);
  await page.keyboard.press('p');await move(.7);await expect.poll(()=>paintCount(page)).toBeGreaterThan(pausedPaints);
  await page.emulateMedia({reducedMotion:'reduce'});await move(.1);
  const staticPaints=await paintCount(page);await page.waitForTimeout(250);expect(await paintCount(page)).toBe(staticPaints);
});

test('доступная прокрутка, колесо, направляющая и сенсорное управление',async({page,isMobile})=>{
  await page.context().setOffline(true);await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(index+'#projects/arefevpro');const rail=page.locator('#particle-scrollbar'),feed=page.locator('#project-detail');await expect(rail).toBeVisible();
  const current=()=>feed.evaluate(el=>el.scrollTop);
  if(isMobile){
    await expect(rail).toHaveCSS('pointer-events','none');
    const cdp=await page.context().newCDPSession(page),box=await feed.boundingBox(),x=Math.round(box.x+box.width*.5),y=Math.round(box.y+box.height*.8);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=9;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*18}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect.poll(current).toBeGreaterThan(0);
  }else{
    await expect(rail).toHaveAttribute('role','scrollbar');await expect(rail).toHaveAttribute('aria-controls','project-detail');
    const b=await rail.boundingBox();await page.mouse.click(b.x+b.width/2,b.y+b.height*.92);
    await expect.poll(current).toBeGreaterThan(0);
    await rail.focus();await page.keyboard.press('Home');await expect.poll(current).toBe(0);
    await page.keyboard.press('End');await expect.poll(async()=>Number(await rail.getAttribute('aria-valuenow'))).toBe(100);
    await page.mouse.move(b.x+b.width/2,b.y+b.height*.5);await page.mouse.wheel(0,-600);
    await expect.poll(async()=>Number(await rail.getAttribute('aria-valuenow'))).toBeLessThan(100);
  }
  await page.emulateMedia({forcedColors:'active'});await expect(rail).toBeHidden();
  expect(await feed.evaluate(el=>getComputedStyle(el).scrollbarWidth)).not.toBe('none');
});

async function checkList(page,target){
  const rail=page.locator('#particle-scrollbar');
  await expect(rail).toBeHidden();
  await expect(rail).not.toHaveAttribute('aria-controls',/.+/);
  await expect(rail).toHaveJSProperty('tabIndex',-1);
  await expect(page.locator('.section-track,.section-thumb')).toHaveCount(0);
  await expect(target).toHaveCSS('scrollbar-width','none');
  await expect(target).toHaveCSS('overflow-y','auto');
  expect(await target.evaluate(el=>getComputedStyle(el,'::-webkit-scrollbar').display)).toBe('none');
}

test('размеры, фильтрация, чтение и возврат обновляют один индикатор',async({page})=>{
  await page.context().setOffline(true);await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(index+'#journal');const rail=page.locator('#particle-scrollbar');
  for(const [width,height] of [[320,568],[390,844],[768,1024],[850,900],[851,900],[1280,720],[1440,900],[1600,758],[1920,1080],[2048,970],[2560,1440],[844,390]]){
    await page.setViewportSize({width,height});
    for(const [hash,rootId,list] of [['#journal','#journal','#memory-feed'],['#projects','#projects','#project-grid']]){
      await page.goto(index+hash);const root=page.locator(rootId),target=width<=850?root:page.locator(list);
      await expect(root).toBeVisible();
      await checkList(page,target);
      expect(await root.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    }
  }
  await page.setViewportSize({width:1600,height:758});await page.goto(index+'#projects');await expect(rail).toBeHidden();
  await page.getByRole('button',{name:'PROроботов'}).click();await expect(rail).toBeHidden();
  await page.getByRole('button',{name:'Все',exact:true}).click();await expect(rail).toBeHidden();
  await page.getByRole('button',{name:'Поиск',exact:true}).click();await page.locator('#project-search').fill('Robot Fix');await expect(rail).toBeHidden();
  await page.locator('#project-search-clear').click();await expect(rail).toBeHidden();
  await page.goto(index+'#journal');await expect(rail).toBeHidden();
  const last=page.locator('.memory-card').last();await last.scrollIntoViewIfNeeded();
  const before=await page.locator('#memory-feed').evaluate(el=>el.scrollTop);await last.click();
  await checkOverflow(page,page.locator('#memory-reader'),page.locator('#memory-reader'));
  await page.goBack();await expect(last).toBeFocused();await expect.poll(()=>page.locator('#memory-feed').evaluate(el=>el.scrollTop)).toBe(before);
  await page.setViewportSize({width:390,height:320});
  for(const [hash,id] of [['#projects/robot-fix','#project-detail'],['#journal/alps','#memory-reader'],['#about','#page']]){
    await page.goto(index+hash);const root=page.locator(id);await checkOverflow(page,root,root);
    if(await rail.isVisible()){
      const box=await rail.boundingBox();
      expect(box.x+box.width/2).toBeCloseTo(390-9,1);
    }
  }
  await page.goto(index);await expect(rail).toBeHidden();
});

test('возврат в список освобождает указатель и останавливает частицы',async({page,isMobile})=>{
  await page.addInitScript(()=>{
    window.paints=0;
    const clear=CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect=function(...args){
      if(this.canvas.parentElement?.id==='particle-scrollbar')window.paints++;
      return clear.apply(this,args);
    };
  });
  const rail=page.locator('#particle-scrollbar');
  for(const section of ['projects','journal']){
    await page.goto(index+'#projects/arefevpro');
    await expect(rail).toBeVisible();
    if(!isMobile){
      const box=await rail.boundingBox();
      await page.mouse.move(box.x+box.width/2,box.y+12);
      await page.mouse.down();
      await expect(rail).toHaveClass(/drag/);
    }
    await page.evaluate(id=>{location.hash=id},section);
    await expect(page.locator('#'+section)).toBeVisible();
    await expect(rail).toBeHidden();
    await expect(rail).not.toHaveClass(/drag/);
    if(!isMobile)await page.mouse.up();
    const count=await page.evaluate(()=>window.paints);
    await page.mouse.move(10,340);
    await page.mouse.move(155,475);
    await page.mouse.wheel(0,420);
    await page.waitForTimeout(250);
    expect(await page.evaluate(()=>window.paints)).toBe(count);
  }
});

for(const section of ['projects','journal']){
  test('длинный список, поиск, пустая выдача и возврат — '+section,async({page,isMobile},testInfo)=>{
    const fs=require('node:fs');
    const projects=section==='projects';
    const file=testInfo.outputPath('many.html');
    // Keep these sample rows confined to the test's offline copy.
    const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8').replace(
      /(<script id="(projects|memory)-data" type="application\/json">)(.+?)(<\/script>)/gs,
      (_,open,id,json,end)=>{
        const rows=JSON.parse(json);
        if(id===(projects?'projects':'memory')){
          const template=rows.at(-1);
          for(let i=1;i<=30;i++)rows.push({...template,id:'sample-'+i,title:'Пример '+i});
        }
        return open+JSON.stringify(rows)+end;
      });
    fs.writeFileSync(file,html);
    await page.context().setOffline(true);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(pathToFileURL(file).href+'#'+section);
    const root=page.locator('#'+section);
    const list=root.locator('.section-list');
    const target=isMobile?root:list;
    const current=()=>target.evaluate(el=>el.scrollTop);
    await checkList(page,target);
    await root.getByRole('button',{name:projects?'PROроботов':'Истории',exact:true}).click();
    await checkList(page,target);
    await root.getByRole('button',{name:'Все',exact:true}).click();
    await root.getByRole('button',{name:'Поиск',exact:true}).click();
    const input=root.locator('input[type=search]');
    await input.fill('Неизвестный материал');
    await expect(root.locator('.section-empty')).toBeVisible();
    await checkList(page,target);
    await input.fill('Пример');
    const cards=list.locator('.section-card:visible');
    await expect(cards).toHaveCount(30);
    await checkList(page,target);
    await list.focus();
    await page.keyboard.press('Home');
    await expect.poll(current).toBe(0);
    if(isMobile){
      const cdp=await page.context().newCDPSession(page);
      const start=Math.floor(page.viewportSize().height*.85);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:112,y:start}]});
      for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:112,y:start-i*24}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
      await list.hover();
      // Small trackpad deltas must accumulate, even when each is less than a row.
      await expect(list).toHaveCSS('scroll-snap-type','none');
      for(let tick=0;tick<6;tick++)await page.mouse.wheel(0,12.5);
      await expect.poll(current).toBeGreaterThan(65);
      await page.mouse.wheel(0,410);
    }
    await expect.poll(current).toBeGreaterThan(0);
    await checkList(page,target);
    await list.focus();
    await page.keyboard.press('End');
    await expect.poll(()=>target.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop)).toBeLessThan(1);
    const last=cards.last();
    await expect(last).toBeInViewport({ratio:.99});
    const before=await current();
    const cover=await last.locator('.section-cover').boundingBox();
    // Hit only the protruding upper edge, above the glass panel.
    await page.mouse.click(cover.x+cover.width/2,cover.y+4);
    await expect(page.locator(projects?'#project-detail':'#memory-reader')).toBeVisible();
    await page.goBack();
    await expect(last).toBeFocused();
    await expect.poll(current).toBe(before);
    await checkList(page,target);
  });
}
