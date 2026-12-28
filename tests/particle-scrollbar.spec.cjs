const { test, expect } = require('./browser.cjs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test('Поток частиц следует за списком и не перехватывает свайпы', async ({ page, isMobile }) => {
  await page.context().setOffline(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(index + '#journal');
  const rail = page.locator('#particle-scrollbar');
  await expect(rail).toBeVisible();
  const canvas = rail.locator('canvas');
  const pixels = () => canvas.evaluate(el => el.toDataURL());
  const top = await pixels();
  const feed = page.locator(isMobile ? '#journal' : '#memory-feed');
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
  await expect(rail).toBeVisible();
  await page.goto(index + '#');
  await expect(rail).toBeHidden();
});

function scrollTarget(page, isMobile){return page.locator(isMobile?'#journal':'#memory-feed')}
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
  await page.goto(index+'#journal');
  const rail=page.locator('#particle-scrollbar'),feed=scrollTarget(page,isMobile);
  await expect(rail).toBeVisible();
  await feed.evaluate(el=>el.style.scrollSnapType='none');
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
  await page.goto(index+'#journal');const rail=page.locator('#particle-scrollbar'),feed=scrollTarget(page,isMobile);await expect(rail).toBeVisible();
  const current=()=>feed.evaluate(el=>el.scrollTop);
  if(isMobile){
    await expect(rail).toHaveCSS('pointer-events','none');
    const cdp=await page.context().newCDPSession(page),box=await page.locator('#memory-canvas').boundingBox(),x=Math.round(box.x+box.width*.5),y=Math.round(box.y+box.height*.8);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=9;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*18}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect.poll(current).toBeGreaterThan(0);
  }else{
    await expect(rail).toHaveAttribute('role','scrollbar');await expect(rail).toHaveAttribute('aria-controls','memory-feed');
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

test('размеры, фильтрация, чтение и возврат обновляют один индикатор',async({page})=>{
  await page.context().setOffline(true);await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(index+'#journal');const rail=page.locator('#particle-scrollbar');
  for(const [width,height] of [[320,568],[390,844],[768,1024],[850,900],[851,900],[1280,720],[1440,900],[1600,758],[1920,1080],[2048,970],[2560,1440],[844,390]]){
    await page.setViewportSize({width,height});
    for(const [hash,rootId,list] of [['#journal','#journal','#memory-feed'],['#projects','#projects','#project-grid']]){
      await page.goto(index+hash);const root=page.locator(rootId),target=width<=850?root:page.locator(list);
      await checkOverflow(page,root,target);
      expect(await root.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      await expect(rail).toHaveCount(1);
      if(await rail.isVisible()){
        const box=await rail.boundingBox();expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(height+1);
        const column=await page.locator(list).boundingBox();
        expect(box.x+box.width/2).toBeGreaterThan(0);
        expect(box.x+box.width/2).toBeLessThan(column.x);
        const center=width<=850?9:column.x-Math.min(27,column.x/2);
        expect(Math.abs(box.x+box.width/2-center)).toBeLessThan(.1);
        if(width<=850)await expect(rail).toHaveCSS('pointer-events','none');
        else{
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x+box.width).toBeLessThan(column.x);
        }
      }
    }
  }
  await page.setViewportSize({width:1600,height:758});await page.goto(index+'#projects');await expect(rail).toBeVisible();
  await page.getByRole('button',{name:'PROроботов'}).click();await expect(rail).toBeHidden();
  await page.getByRole('button',{name:'Все',exact:true}).click();await expect(rail).toBeVisible();
  await page.getByRole('button',{name:'Поиск',exact:true}).click();await page.locator('#project-search').fill('Robot Fix');await expect(rail).toBeHidden();
  await page.locator('#project-search-clear').click();await expect(rail).toBeVisible();
  await page.goto(index+'#journal');await expect(rail).toBeVisible();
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
