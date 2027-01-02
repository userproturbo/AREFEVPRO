const { test, expect } = require('./browser.cjs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const index = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.beforeEach(async({context})=>context.setOffline(true));

for (const section of ['projects', 'journal']) {
  test('Стеклянные карточки — ' + section, async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(index + '#' + section);
    const list = page.locator('#' + section + ' .section-list');
    const card = list.locator('.section-card').first();
    await expect(card).toBeVisible();
    await expect(card.locator('.section-meta b svg')).toHaveAttribute('aria-hidden', 'true');
    await expect(list.locator('.section-arrow')).toHaveCount(0);
    const sizes = isMobile ? [320, 360, 390, 430, 521, 768, 850] : [850, 851, 1251, 1280, 1440, 1600, 1920, 2048, 2560];
    for (const width of sizes) {
      await page.setViewportSize({ width, height: width===1600 ? 758 : isMobile ? 844 : 900 });
      await expect.poll(() => list.evaluate(node => {
        const root = node.closest('.split-list-screen');
        const geometry = sectionGeometry(root.clientWidth, root.clientHeight, root.id==='journal');
        if (Math.abs(parseFloat(root.style.getPropertyValue('--section-row')) - geometry.row) > .01) return false;
        const first = node.querySelector('.section-card');
        const cover = first.querySelector('.section-cover');
        const frame = getComputedStyle(first.querySelector('.section-copy')).backgroundImage;
        const windowArt = getComputedStyle(cover, '::after').backgroundImage;
        const items = [...node.querySelectorAll('.section-card')];
        const journal = root.id === 'journal';
        const fits = items.every((item, index) => {
          const box = item.getBoundingClientRect();
          const title = item.querySelector('.section-name').getBoundingClientRect();
          const image = item.querySelector('.section-cover').getBoundingClientRect();
          const panel = item.querySelector('.section-copy').getBoundingClientRect();
          const protrusion = image.height / panel.height;
          const previous = items[index-1]?.querySelector('.section-cover').getBoundingClientRect();
          if (previous && Math.abs((image.top - previous.bottom) / image.height - .27) > .01) return false;
          if (Math.abs(image.top + image.bottom - panel.top - panel.bottom) > 1 ||
              Math.abs(protrusion - 1 / .91) > .08 ||
              image.left >= panel.left || image.right <= panel.left ||
              image.top < box.top - .5 || image.bottom > box.bottom + .5) return false;
          if (image.width <= image.height ||
              (root.clientWidth >= 1280 && Math.abs(image.width / image.height - 1.7) > .02)) return false;
          if (getComputedStyle(item, '::before').boxShadow === 'none') return false;
          const info = item.querySelector('.section-meta span');
          if (journal) {
            const mark = item.parentNode.querySelector('.memory-mark').getBoundingClientRect();
            const gutter = parseFloat(getComputedStyle(item.querySelector('.section-copy')).paddingRight);
            if (panel.right - mark.right < gutter + 4 || mark.top - panel.top < panel.height * .075 ||
                title.top < mark.bottom - 1 || info.getBoundingClientRect().right > mark.left + 1) return false;
          }
          const description = item.querySelector('.section-description').getBoundingClientRect();
          return image.width > 40 && title.left >= image.right - 1 && title.right <= box.right + 1 &&
            title.top >= info.getBoundingClientRect().bottom - 1 &&
            description.height > 0 && description.bottom <= panel.bottom - panel.height * .095 + 1 &&
            info.clientWidth > 0 && info.scrollWidth <= info.clientWidth + 1;
        });
        return fits && root.scrollWidth <= root.clientWidth + 1 && node.scrollWidth <= node.clientWidth + 1 &&
          [frame, windowArt].every(url => url.includes('data:image/svg+xml;base64,'));
      }), 'Размер окна ' + width).toBe(true);
    }
    if (section==='projects' && !isMobile) {
      await page.setViewportSize({width:1600,height:758});
      await expect.poll(()=>list.evaluate(el=>{
        const area=el.getBoundingClientRect();
        return [...el.children].filter(c=>{
          const r=c.getBoundingClientRect();
          return r.top>=area.top-.5 && r.bottom<=area.bottom+.5;
        }).length;
      })).toBe(3);
    }
    await card.focus();
    await expect(card).toBeFocused();
    if (section === 'journal') {
      const mark = list.locator('.memory-mark').first();
      await mark.click();
      await expect(mark).toHaveAttribute('aria-pressed', 'true');
      await expect(page).toHaveURL(/#journal$/);
      await mark.click();
      await expect(mark).toHaveAttribute('aria-pressed', 'false');
    } else {
      await card.press('Enter');
      await expect(page).toHaveURL(/#projects\/robot-fix$/);
    }
  });
}

for(const section of ['projects','journal']){
  test('Декор движется независимо от обложки и реагирует на паузу — '+section, async ({ page })=>{
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(index+'#'+section);
    const card=page.locator('#'+section+' .section-card').first();
    await card.scrollIntoViewIfNeeded();
    const spark=card.locator('.card-spark');
    await expect(spark).toHaveCSS('animation-name','card-packet');
    await expect(card.locator('.card-signal')).toHaveCSS('pointer-events','none');
    await expect(card.locator('.card-beacon')).toHaveCount(3);
    const cover=card.locator('.section-cover');
    const sweep=cover.locator('.card-sweep');
    await expect(sweep).toHaveCSS('animation-name','card-lens');
    await expect(sweep).toHaveCSS('animation-duration','6s');
    await expect(spark).toHaveCSS('animation-duration','6s');
    const delays=await page.locator('#'+section+' .card-spark').evaluateAll(all=>all.slice(0,3).map(el=>getComputedStyle(el).animationDelay));
    expect(new Set(delays).size).toBe(3);
    const image=cover.locator('img');
    await expect(image).toHaveCSS('transform','none');
    const rect=await image.boundingBox();
    const frame=await cover.boundingBox();
    expect(rect.width/frame.width).toBeGreaterThan(.89);
    const offset=()=>spark.evaluate(el=>getComputedStyle(el).strokeDashoffset);
    const start=await offset();
    await expect.poll(offset).not.toBe(start);
    await page.keyboard.press('p');
    await expect(spark).toHaveCSS('animation-play-state','paused');
    // Chrome commits a pending CSS pause on its next animation frame.
    await spark.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.ready)));
    const stopped=await offset();
    await page.waitForTimeout(140);
    expect(await offset()).toBe(stopped);
    await page.keyboard.press('p');
    await expect(spark).toHaveCSS('animation-play-state','running');
    const hidden=flag=>page.evaluate(value=>{
      Object.defineProperty(document,'hidden',{value,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    },flag);
    await hidden(true);
    const times=()=>page.locator('#'+section+' .section-list').evaluate(async el=>{
      const all=el.getAnimations({subtree:true}).filter(a=>a.animationName?.startsWith('card-'));
      await Promise.all(all.map(a=>a.ready));
      return all.map(a=>[a.playState,a.currentTime]);
    });
    const still=await times();
    expect(still.length).toBeGreaterThan(6);
    expect(still.every(([state])=>state==='paused')).toBe(true);
    await page.waitForTimeout(140);
    expect(await times()).toEqual(still);
    await hidden(false);
    await expect(spark).toHaveCSS('animation-play-state','running');
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(spark).toHaveCSS('animation-name','none');
    await expect(sweep).toHaveCSS('animation-name','none');
  });
}

test('Длинные названия, описания и обложка видео в автономной копии',async ({page},testInfo)=>{
 const fs=require('node:fs');
 const title='Длинный заголовок '+ 'Ш'.repeat(90);
 const detail='Обзор и детали. '.repeat(22);
 // Exercise the real renderers with synthetic data, without opening a local editor.
 const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8').replace(
  /(<script id="(projects|memory)-data" type="application\/json">)(.+?)(<\/script>)/gs,
  (_,open,id,json,end)=>{
   const entries=JSON.parse(json);
   Object.assign(entries[0],{title,[id==='projects'?'summary':'short']:detail});
   if(id==='memory')Object.assign(entries[1],{type:'Видео',files:[]});
   return open+JSON.stringify(entries)+end;
  });
 const file=testInfo.outputPath('long.html');
 fs.writeFileSync(file,html);
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const section of ['projects','journal']){
  await page.goto(pathToFileURL(file).href+'#'+section);
  const card=page.locator('#'+section+' .section-card').first();
  await expect(card).toHaveAttribute('aria-label',title);
  await expect(card.locator('.section-name')).toHaveText(title);
  await expect(card.locator('.section-description')).toHaveText(detail.trim());
  for(const width of [320,390,768,850,851,1280,1440,1600,2048]){
   await page.setViewportSize({width,height:758});
   await expect.poll(()=>card.evaluate(el=>{
    const root=el.closest('.split-list-screen');
    const expected=sectionGeometry(root.clientWidth,root.clientHeight,root.id==='journal');
    if(Math.abs(parseFloat(root.style.getPropertyValue('--section-row'))-expected.row)>.01)return false;
    const name=el.querySelector('.section-name').getBoundingClientRect();
    const cover=el.querySelector('.section-cover').getBoundingClientRect();
    const meta=el.querySelector('.section-meta').getBoundingClientRect();
    const desc=el.querySelector('.section-description').getBoundingClientRect();
    const panel=el.querySelector('.section-copy').getBoundingClientRect();
    return el.scrollWidth<=el.clientWidth+1&&name.left>=cover.right&&name.top>=meta.bottom-1&&
     desc.top>=name.bottom&&desc.height>=parseFloat(getComputedStyle(el.querySelector('.section-description')).lineHeight)-.1&&
     desc.bottom<=panel.bottom-.095*panel.height+1;
   })).toBe(true);
  }
  if(section==='journal'){
   await expect(page.locator('.memory-video-cover .memory-play')).toBeVisible();
   await expect(page.locator('#journal .quote').first()).toBeVisible();
  }
 }
});
