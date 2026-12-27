const {test,expect}=require('./browser.cjs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const index=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const names=['Главная','Проекты','Журнал','Обо мне'];

test.beforeEach(async({page,context})=>{
 await context.setOffline(true);
 await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
 await page.clock.pauseAt(new Date('2026-01-01T00:00:02Z'));
 await page.goto(index);
 await expect(page.locator('#links button')).toHaveCount(4);
});
async function open(page,mobile){
 if(mobile)await page.locator('#menu').tap();
 else await page.locator('#links button').first().hover();
}
const rects=page=>page.locator('#links button').evaluateAll(nodes=>nodes.map(node=>{
 const {x,y,width,height}=node.getBoundingClientRect();return [x,y,width,height]
}));
test('Латинские буквы возвращаются к русскому названию без смещения меню',async({page,isMobile})=>{
 const buttons=page.locator('#links button');
 const code=page.locator('#links .nav-code');
 await open(page,isMobile);
 const before=await rects(page);
 await expect(code).toHaveAttribute('aria-hidden','true');
 await expect(code).toHaveAttribute('data-tail',/^[A-Z]{7}$/);
 await page.clock.fastForward(340);
 await expect(code).toHaveAttribute('data-prefix','Гл');
 await expect(code).toHaveAttribute('data-tail',/^[A-Z]{5}$/);
 for(const [i,name] of names.entries())await expect(buttons.nth(i)).toHaveAccessibleName(name);
 expect(await rects(page)).toEqual(before);
 await page.clock.fastForward(800);
 await expect(code).toHaveCount(0);
 expect(await rects(page)).toEqual(before);
 await expect(buttons).toHaveText(names);
});
test('Быстрый выбор раздела, пробел в названии, отсутствие задержек',async({page,isMobile})=>{
 const buttons=page.locator('#links button'),code=page.locator('#links .nav-code');
 await open(page,isMobile);
 if(!isMobile){
  for(const i of [1,3,2,3]){
   await buttons.nth(i).hover();
   await expect(code).toHaveCount(1);
   await expect(buttons.nth(i).locator('.nav-code')).toHaveCount(1);
  }
  await expect(code).toHaveAttribute('data-tail',/^[A-Z]{3} [A-Z]{3}$/);
  await page.mouse.move(2,2);
  await expect(code).toHaveCount(0);
  await buttons.nth(1).hover();
 }
 if(isMobile)await buttons.nth(1).tap();else await buttons.nth(1).click();
 await expect(page).toHaveURL(/#projects$/);
 await expect(code).toHaveCount(0);
 await expect(buttons.nth(1)).toHaveAttribute('aria-current','page');
 if(isMobile){
  await page.locator('#menu').tap();
  await expect(buttons.nth(1).locator('.nav-code')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(code).toHaveCount(0);
 }
});
test('Пауза и уменьшение движения восстанавливают исходные подписи',async({page,isMobile})=>{
 const code=page.locator('#links .nav-code');
 await open(page,isMobile);
 await expect(code).toHaveCount(1);
 await page.keyboard.press('p');
 await expect(code).toHaveCount(0);
 const reopen=async()=>{
  if(isMobile)await page.locator('#menu').tap();
  else await page.mouse.move(1,1);
  await open(page,isMobile);
 };
 await reopen();
 await expect(code).toHaveCount(0);
 await page.keyboard.press('p');
 await reopen();
 await expect(code).toHaveCount(1);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.clock.fastForward(60);
 await expect(code).toHaveCount(0);
 await reopen();
 await expect(code).toHaveCount(0);
 await expect(page.locator('#links button')).toHaveText(names);
});
test('Фокус с клавиатуры и скрытие вкладки',async({page,isMobile})=>{
 if(isMobile)await page.locator('#menu').tap();
 await page.locator('.brand').focus();
 await page.keyboard.press('Tab');
 await page.keyboard.press('Tab');
 await expect(page.locator('#links button').nth(1)).toBeFocused();
 await expect(page.locator('#links button').nth(1).locator('.nav-code')).toHaveCount(1);
 await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{value:true,configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
 });
 await expect(page.locator('#links .nav-code')).toHaveCount(0);
});

test('Tab сохраняет выделение раздела, Enter открывает выбранный пункт',async({page,isMobile})=>{
  if(isMobile)await page.locator('#menu').tap();
  const items=page.locator('#links button');
  await page.locator('.brand').focus();
  for(const [i,name] of names.entries()){
    await page.keyboard.press('Tab');
    const item=items.nth(i);
    await expect(item).toBeFocused();
    await expect(item).toHaveAccessibleName(name);
    await expect(item.locator('.nav-code')).toHaveCount(1);
    await expect(page.locator('#links .nav-code')).toHaveCount(1);
    await expect(item).toHaveCSS('color',i===0?'rgb(50, 99, 255)':'rgb(100, 156, 255)');
    await expect(items.first()).toHaveCSS('color','rgb(50, 99, 255)');
  }
  await page.clock.fastForward(620);
  await expect(items.last().locator('.nav-code')).toHaveAttribute('data-prefix','Обо ');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#about$/);
  await expect(items.last()).toHaveAttribute('aria-current','page');
  await expect(page.locator('#links .nav-code')).toHaveCount(0);
  if(isMobile)await expect(page.locator('#menu')).toHaveAttribute('aria-expanded','false');
});

test('Разделитель шапки и линии фильтров остаются на месте',async({page,isMobile})=>{
  const line=locator=>locator.evaluate(el=>{
    const css=getComputedStyle(el,'::after');
    return [css.content,css.height,css.backgroundColor];
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  const items=page.locator('#links button');
  for(const [id,i] of [['projects',1],['journal',2]]){
    if(isMobile){
      await page.locator('#menu').tap();
      await items.nth(i).tap();
      await expect(page.locator('#links')).toBeHidden();
    }else await items.nth(i).click();
    await expect(page).toHaveURL(new RegExp('#'+id+'$'));
    expect(await line(page.locator('header'))).toEqual(['""','1px','rgba(165, 189, 216, 0.36)']);
    const filter=page.locator('#'+id+' .section-types button[aria-pressed=true]');
    await expect(filter).toBeVisible();
    expect(await line(filter)).toEqual(['""','3px','rgb(49, 94, 255)']);
  }
  if(isMobile){
    await page.locator('#menu').tap();
    await expect(items.nth(1)).toHaveCSS('color','rgb(246, 248, 255)');
    await expect(items.nth(2)).toHaveCSS('color','rgb(50, 99, 255)');
  }
});

test('Активный раздел остаётся синим без полоски при переходах и возврате',async({page,isMobile})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 const items=page.locator('#links button');
 const active=page.locator('#links [aria-current="page"]');
 async function check(i){
  if(isMobile && !(await items.first().isVisible()))await page.locator('#menu').tap();
  await expect(active).toHaveCount(1);
  await expect(active).toHaveText(names[i]);
  await expect(active).toHaveCSS('color','rgb(50, 99, 255)');
  const after=await items.evaluateAll(nodes=>nodes.map(b=>getComputedStyle(b,'::after').content));
  expect(after).toEqual(['none','none','none','none']);
 }
 await check(0);
 if(!isMobile){
  await items.nth(1).hover();
  await expect(items.nth(1)).toHaveCSS('color','rgb(100, 156, 255)');
  await check(0);
  await page.mouse.move(2,2);
  await expect(items.nth(1)).toHaveCSS('color','rgb(246, 248, 255)');
 }
 for(const i of [1,2,3]){
  if(isMobile)await items.nth(i).tap();else await items.nth(i).click();
  if(!isMobile)await page.mouse.move(2,2);
  await check(i);
 }
 await page.goBack();
 await check(2);
 await page.goForward();
 await check(3);
 for(const [route,i] of [['projects/arefevpro',1],['journal/alps',2],['',0]]){
  await page.goto(index+'#'+route);
  await expect(active).toHaveText(names[i]);
  await check(i);
 }
});
test('Цвет выбранной кнопки сохраняется во время перебора и после него',async({page,isMobile})=>{
 await open(page,isMobile);
 const active=page.locator('#links [aria-current="page"]');
 await expect(active.locator('.nav-code')).toHaveCSS('color','rgb(50, 99, 255)');
 await page.clock.fastForward(1150);
 await expect(active.locator('.nav-code')).toHaveCount(0);
 if(!isMobile)await page.mouse.move(2,2);
 await expect(active).toHaveCSS('color','rgb(50, 99, 255)');
});
