const {test,expect}=require('./browser.cjs');
const {pathToFileURL}=require('node:url');const path=require('node:path');
const index=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const route=index+'#projects/arefevpro';
const source=require('../src/project-content.json');
const fs=require('node:fs');
const names=['Главная','Проекты','Журнал'];
const screens=['home','projects','journal'].map(scene=>{
 const file=device=>path.resolve(__dirname,'../assets/arefevpro-screen-'+scene+'-'+device+'.jpg');
 const url=device=>'data:image/jpeg;base64,'+fs.readFileSync(file(device)).toString('base64');
 return {desktop:url('desktop'),mobile:url('mobile')};
});

async function zoom(page,button,url,caption) {
 await button.click();
 const dialog=page.locator('#ap-zoom');
 await expect(dialog).toBeVisible();
 const image=dialog.locator('img');
 expect(await image.evaluate((img,expected)=>img.src===expected,url)).toBe(true);
 await image.evaluate(img=>img.decode());
 await expect(image).toHaveAttribute('alt',caption);
 await page.keyboard.press('Escape');
 await expect(dialog).toBeHidden();
 await expect(button).toBeFocused();
 await expect(page).toHaveURL(route);
}

test.beforeEach(async({context})=>context.setOffline(true));

test('V1: вход с главной, три пары экранов, увеличение, меню и возврат в каталог',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto(index);
 await expect(page.locator('#portrait-canvas')).toBeVisible();await expect(page.locator('#ap')).toBeHidden();
 await page.goto(index+'#projects');await page.getByRole('button',{name:'PROкод'}).click();
 await page.getByRole('button',{name:'Поиск',exact:true}).click();await page.locator('#project-search').fill('arefevpro');
 const card=page.getByRole('link',{name:'AREFEVPRO',exact:true});await card.scrollIntoViewIfNeeded();const state=await page.locator('#projects').evaluate(el=>({root:el.scrollTop,list:el.querySelector('#project-grid').scrollTop}));
 await expect(card).toContainText(source.summary);
 await card.click();await expect(page).toHaveURL(route);await expect(page.locator('#ap-name')).toBeFocused();
 await expect(page.locator('#ap-edit')).toHaveCount(0);await expect(page.locator('#studio')).toHaveCount(0);
 await expect(page.locator('#ap-intro')).toHaveText(source.lead);
 await expect(page.locator('#ap-about')).toHaveText(source.about);
 await expect(page.locator('#ap-inside-copy')).toHaveText(source.inside);
 expect(source.inside).toMatch(/робот/i);
 expect(source.inside).not.toMatch(/ладон|процессор/i);
 const stages=await page.locator('#ap-log > div').evaluateAll(rows=>rows.map(row=>({
  tag:row.querySelector('small').textContent,title:row.querySelector('h3').textContent,text:row.querySelector('p').textContent,
 })));
 expect(stages).toEqual(source.stages);
 const history=JSON.stringify(stages);
 for(const milestone of ['v0.1.0','v0.2.0','v0.3.0','v0.4.0','Fusion Glitch','HOME-04','LAB-01.2','3D','Glass v2'])
  expect(history).toContain(milestone);
 const links=await page.locator('#ap-links a').evaluateAll(nodes=>nodes.map(a=>({title:a.textContent,url:a.getAttribute('href')})));
 expect(links).toEqual(source.links);
 const desktop=page.locator('#ap-desktop'),mobile=page.locator('#ap-mobile');
 for(const direction of [1,-1]){
  for(let n=0;n<3;n++){
   const i=(3+direction*n)%3,phone=(i+2)%3;
   await expect(desktop).toHaveAttribute('alt',names[i]+' · Компьютер');
   await expect(mobile).toHaveAttribute('alt',names[phone]+' · Телефон');
   expect(await desktop.evaluate((el,url)=>el.src===url,screens[i].desktop)).toBe(true);
   expect(await mobile.evaluate((el,url)=>el.src===url,screens[phone].mobile)).toBe(true);
   await expect(page.locator('.ap-dial span')).toHaveText('0'+(i+1)+' / 03'+names[i]);
   if(direction===1){
    await zoom(page,page.locator('.ap-laptop'),screens[i].desktop,names[i]+' · Компьютер');
    await zoom(page,page.locator('.ap-phone'),screens[phone].mobile,names[phone]+' · Телефон');
   }
   await page.locator(direction===1?'.ap-next':'.ap-prev').click();
  }
 }
 await expect(desktop).toHaveAttribute('alt',names[0]+' · Компьютер');
 await page.locator('.ap-tabs [data-go="inside"]').click();await expect(page.locator('.ap-tabs [data-go="inside"]')).toHaveAttribute('aria-current','location');
 const stills=page.locator('#ap-stills button');
 await expect(stills).toHaveCount(screens.length);
 for(const [i,pair] of screens.entries()){
  const button=stills.nth(i);
  expect(await button.locator('img').evaluate((img,url)=>img.src===url,pair.desktop)).toBe(true);
  await zoom(page,button,pair.desktop,names[i]);
 }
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
 for(const [width,height] of [[320,568],[390,844],[768,1024],[850,900],[851,900],[850,900],[1280,720],[1440,900],[1600,758],[1600,900],[1920,1080],[2048,970],[844,390]]){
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

test('V1: переходы к содержанию и длинная история под закреплёнными вкладками',async({page,isMobile})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto(route);
 const tabs=page.locator('.ap-tabs');
 async function jump(button,id){
  if(isMobile)await button.tap();else await button.click();
  const heading=page.locator('#ap-'+id+' h2');
  await expect(heading).toBeInViewport();
  const rect=await heading.boundingBox(),bar=await tabs.boundingBox();
  expect(rect.y).toBeGreaterThanOrEqual(bar.y+bar.height-1);
 }
 await jump(page.locator('.ap-actions [data-go="overview"]'),'overview');
 await page.locator('#ap-up').click();
 await jump(page.locator('.ap-actions [data-go="steps"]'),'steps');
 await expect(page.locator('#ap-log h3').first()).toBeInViewport();
 await page.locator('#ap-log h3').last().scrollIntoViewIfNeeded();
 await expect(page.locator('#ap-log h3').last()).toBeInViewport();
 await expect(page.locator('#particle-scrollbar')).toBeVisible();
 for(const id of ['overview','inside','steps','files'])await jump(tabs.locator('[data-go="'+id+'"]'),id);
 await page.locator('#ap-return').click();
 await expect(page).toHaveURL(index+'#projects');
});
