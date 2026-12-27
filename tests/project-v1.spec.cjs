const {test,expect}=require('./browser.cjs');
const {pathToFileURL}=require('node:url');const path=require('node:path');
const index=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const route=index+'#projects/arefevpro';
test.beforeEach(async({context})=>context.setOffline(true));

test('V1: вход с главной, три пары экранов, увеличение, меню и возврат в каталог',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto(index);
 await expect(page.locator('#portrait-canvas')).toBeVisible();await expect(page.locator('#ap')).toBeHidden();
 await page.goto(index+'#projects');await page.getByRole('button',{name:'PROкод'}).click();
 await page.getByRole('button',{name:'Поиск',exact:true}).click();await page.locator('#project-search').fill('arefevpro');
 const card=page.getByRole('link',{name:'AREFEVPRO',exact:true});await card.scrollIntoViewIfNeeded();const state=await page.locator('#projects').evaluate(el=>({root:el.scrollTop,list:el.querySelector('#project-grid').scrollTop}));
 await card.click();await expect(page).toHaveURL(route);await expect(page.locator('#ap-name')).toBeFocused();
 await expect(page.locator('#ap-edit')).toHaveCount(0);await expect(page.locator('#studio')).toHaveCount(0);
 const screens=await page.locator('#ap-screens').evaluate(node=>JSON.parse(node.textContent));
 const desktop=page.locator('#ap-desktop'),mobile=page.locator('#ap-mobile');
 const screenNames=['Главная','Проекты','Журнал'];
 for(let i=0;i<3;i++){
  await expect(desktop).toHaveAttribute('src',screens[i].desktop);await expect(mobile).toHaveAttribute('src',screens[(i+2)%3].mobile);
  await expect(page.locator('.ap-dial span')).toContainText(screenNames[i]);
  await page.locator('.ap-next').click();
 }
 await expect(desktop).toHaveAttribute('src',screens[0].desktop);await page.locator('.ap-prev').click();await expect(desktop).toHaveAttribute('src',screens[2].desktop);
 for(const [button,source] of [['.ap-laptop',screens[2].desktop],['.ap-phone',screens[1].mobile]]){
  await page.locator(button).click();await expect(page.locator('#ap-zoom')).toBeVisible();await expect(page.locator('#ap-zoom img')).toHaveAttribute('src',source);
  await page.keyboard.press('Escape');await expect(page.locator('#ap-zoom')).toBeHidden();await expect(page.locator(button)).toBeFocused();await expect(page).toHaveURL(route);
 }
 await expect(page.locator('#ap-log > div')).toHaveCount(5);await expect(page.locator('#ap-links a')).toHaveCount(3);
 await page.locator('.ap-tabs [data-go="inside"]').click();await expect(page.locator('.ap-tabs [data-go="inside"]')).toHaveAttribute('aria-current','location');
 await page.locator('#ap-stills button').first().click();await expect(page.locator('#ap-zoom img')).toHaveAttribute('src',screens[0].desktop);await page.locator('#ap-zoom button').click();await expect(page.locator('#ap-stills button').first()).toBeFocused();
 await page.locator('.ap-tabs [data-go="steps"]').click();await expect(page.locator('.ap-tabs [data-go="steps"]')).toHaveAttribute('aria-current','location');
 await page.locator('.ap-tabs [data-go="files"]').click();await expect(page.locator('.ap-tabs [data-go="files"]')).toHaveAttribute('aria-current','location');
 await expect(page.locator('#particle-scrollbar')).toHaveAttribute('aria-controls','project-detail');
 await page.locator('#ap-up').click();await expect.poll(()=>page.locator('#project-detail').evaluate(el=>el.scrollTop)).toBe(0);
 await page.locator('#ap-back').click();await expect(page).toHaveURL(index+'#projects');await expect(card).toBeFocused();await expect(page.locator('#project-search')).toHaveValue('arefevpro');
 expect(await page.locator('#projects').evaluate(el=>({root:el.scrollTop,list:el.querySelector('#project-grid').scrollTop}))).toEqual(state);
 await page.goForward();await expect(page.locator('#ap-name')).toBeFocused();await page.reload();await expect(page.locator('#ap-name')).toBeVisible();await expect.poll(()=>page.locator('#project-detail').evaluate(el=>el.scrollTop)).toBe(0);await page.keyboard.press('Escape');await expect(card).toBeFocused();
});

test('V1: десять ширин и альбомная ориентация, шапка, текст, полоса, устройства',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto(route);
 for(const [width,height] of [[320,568],[390,844],[768,1024],[850,900],[851,900],[1280,720],[1440,900],[1600,900],[1920,1080],[2048,970],[844,390]]){
  await page.setViewportSize({width,height});await expect(page.locator('#ap-name')).toBeVisible();
  const geometry=await page.locator('#project-detail').evaluate(el=>{
   const title=el.querySelector('#ap-name'),bounds=title.getBoundingClientRect(),header=document.querySelector('header').getBoundingClientRect();const visual=el.querySelector('.ap-visual').getBoundingClientRect();return {width:el.clientWidth,scrollWidth:el.scrollWidth,docWidth:document.documentElement.scrollWidth,titleTop:bounds.top,headerBottom:header.bottom,titleWidth:title.scrollWidth,titleClient:title.clientWidth,visualLeft:visual.left,visualRight:visual.right};
  });
  expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.width+1);expect(geometry.docWidth).toBeLessThanOrEqual(width+1);
  expect(geometry.titleTop).toBeGreaterThanOrEqual(geometry.headerBottom-.5);expect(geometry.titleWidth).toBeLessThanOrEqual(geometry.titleClient+1);expect(geometry.visualLeft).toBeGreaterThanOrEqual(0);expect(geometry.visualRight).toBeLessThanOrEqual(width+1);
  await expect(page.locator('#particle-scrollbar')).toHaveAttribute('aria-controls','project-detail');
 }
});

test('V1: часы волны останавливаются на паузе, за пределами экрана и при переходе',async({page})=>{
 await page.addInitScript(()=>{window.projectFrames=0;const set=CanvasRenderingContext2D.prototype.setTransform;CanvasRenderingContext2D.prototype.setTransform=function(...args){if(this.canvas.id==='ap-wave')window.projectFrames++;return set.apply(this,args)}});
 await page.goto(route);const frames=()=>page.evaluate(()=>window.projectFrames);
 await expect.poll(frames).toBeGreaterThan(2);await page.keyboard.press('p');const paused=await frames();await page.waitForTimeout(220);expect(await frames()).toBe(paused);
 await page.keyboard.press('p');await expect.poll(frames).toBeGreaterThan(paused);
 await page.locator('#project-detail').evaluate(el=>el.scrollTop=el.scrollHeight);await page.waitForTimeout(150);const outside=await frames();await page.waitForTimeout(220);expect(await frames()).toBe(outside);
 await page.locator('#ap-up').click();await expect.poll(frames).toBeGreaterThan(outside);
 await page.keyboard.press('Escape');await expect(page).toHaveURL(index+'#projects');await page.waitForTimeout(100);const hidden=await frames();await page.waitForTimeout(220);expect(await frames()).toBe(hidden);
 await page.goto(route);await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(100);const still=await frames();await page.waitForTimeout(220);expect(await frames()).toBe(still);
});
