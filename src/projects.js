'use strict';

// Robot scene and independently scrolling catalog. Legacy DOM hooks are preserved.
function createProjects({audio,bands,motion,openProject,backToCatalog}) {
 const $=selector=>document.querySelector(selector);
 const catalog=$('#projects'),detail=$('#project-detail'),title=$('#projects-title'),canvas=$('#hand-canvas');
 const grid=$('#project-grid'),empty=$('#projects-empty'),filters=Array.from(catalog.querySelectorAll('[data-filter]'));
 const toggle=$('#project-search-toggle'),panel=$('#project-search-panel'),search=$('#project-search');
 const image='data:image/png;base64,'+$('#hand-image').textContent,records=JSON.parse($('#projects-data').textContent);
 const layout=createSectionList(catalog,grid);
 const contentNode=$('#ap-data'),projectContent=JSON.parse(contentNode.textContent);
 const detailedProject=records.find(record=>record.id==='arefevpro');
 Object.assign(detailedProject,{title:projectContent.name,status:projectContent.status,summary:projectContent.summary});
 let category='all',scroll=0,selected=null,rowIndex=0,hand=null,pending=false,active=false,paused=false,failed=false;
 const cards=new Map(),pulse=$('#project-pulse path');
 function impulse(card){
  if(!active||paused||motion.matches||catalog.clientWidth<=850)return;
  const rect=card.getBoundingClientRect(),frame=canvas.getBoundingClientRect(),y=rect.top+rect.height*.5-frame.top,tx=frame.width*.276,ty=frame.height*.29;
  pulse.setAttribute('d',`M0 ${y} C ${tx*.34} ${y} ${tx*.51} ${ty} ${tx} ${ty}`);pulse.classList.remove('flash');pulse.getBoundingClientRect();pulse.classList.add('flash');
 }
 function linkCard(record){
  const link=document.createElement('a');link.className='project-card section-card';link.href='#projects/'+record.id;link.setAttribute('aria-label',record.title);
  const cover=document.createElement('div');cover.className='section-cover';const img=document.createElement('img');img.src=record.cover;img.alt='';cover.append(img);
  const copy=document.createElement('div');copy.className='section-copy';const meta=document.createElement('div');meta.className='section-meta';
  const type=document.createElement('b');type.textContent=record.category==='robots'?'PROроботов':'PROкод';const status=document.createElement('span');status.textContent=record.status;
  const arrow=document.createElementNS('http://www.w3.org/2000/svg','svg');arrow.setAttribute('class','section-arrow');arrow.setAttribute('viewBox','0 0 20 20');arrow.setAttribute('aria-hidden','true');arrow.innerHTML='<path d="M2 18L18 2M2 2H18V18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>';
  type.prepend(sectionGlyph(record.category));meta.append(type,status,arrow);const name=document.createElement('strong');name.className='section-name';name.textContent=record.title;const description=document.createElement('p');description.className='section-description';description.textContent=record.summary||record.description;
  copy.append(meta,name,description,sectionSignals());link.append(cover,copy);
  link.addEventListener('mouseenter',()=>impulse(link));link.addEventListener('focus',()=>{selected=record.id;impulse(link)});
  link.addEventListener('click',event=>{if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();selected=record.id;scroll=layout.getScroll();openProject(record.id)});
  grid.append(link);return link;
 }
 for(const record of records)cards.set(record.id,linkCard(record));
 function renderCards(reset=false){
  const query=search.value.trim().toLocaleLowerCase('ru');let count=0;
  for(const record of records){const show=(category==='all'||record.category===category)&&record.title.toLocaleLowerCase('ru').includes(query);cards.get(record.id).hidden=!show;if(show)count++}
  for(const button of filters)button.setAttribute('aria-pressed',String(button.dataset.filter===category));
  empty.hidden=count!==0;grid.hidden=count===0;$('#project-counter').textContent='Найдено проектов — '+count;if(reset&&active)layout.setScroll(catalog.clientWidth<=850?catalog.querySelector('.projects-content').offsetTop:0);
 }
 function updateDetailedCard(data){
  Object.assign(detailedProject,{title:data.name,status:data.status,summary:data.summary});
  const card=cards.get(detailedProject.id);card.setAttribute('aria-label',data.name);
  card.querySelector('.section-name').textContent=data.name;card.querySelector('.section-meta span').textContent=data.status;card.querySelector('.section-description').textContent=data.summary;
  renderCards();layout.resize();
 }
 const detailedPage=createProjectPage({parent:detail,initialData:projectContent,motion,backToCatalog,onCardChange:updateDetailedCard});
 if(contentNode.dataset.openProject==='true'&&!location.hash)history.replaceState(null,'','#projects/arefevpro');
 function searchOpen(on,focus=true){panel.hidden=!on;toggle.setAttribute('aria-expanded',String(on));layout.resize();if(focus)(on?search:toggle).focus({preventScroll:true})}
 for(const button of filters)button.onclick=()=>{category=button.dataset.filter;renderCards(true)};
 toggle.onclick=()=>{if(panel.hidden)searchOpen(true);else closeSearch()};
 search.oninput=()=>renderCards(true);
 $('#project-search-clear').onclick=()=>{search.value='';renderCards(true);search.focus()};
 $('#project-search-close').onclick=closeSearch;
 $('#project-reset').onclick=()=>{category='all';search.value='';searchOpen(false,false);renderCards(true);filters[0].focus()};
 $('#project-back').onclick=event=>{if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();backToCatalog()};
 renderCards();
 function heroVisible(){const hero=catalog.querySelector('.projects-hero').getBoundingClientRect(),box=catalog.getBoundingClientRect();return active&&hero.bottom>box.top&&hero.top<box.bottom}
 function startHand(){if(hand||pending||failed||!heroVisible())return;pending=true;setTimeout(async()=>{pending=false;if(!heroVisible()||hand||failed)return;try{hand=createAssemblyRobot(canvas,{image,audio,bands,initialPaused:paused});await hand.loaded;if(hand)hand.setActive(heroVisible())}catch(error){failed=true;if(hand)hand.destroy();hand=null;const fallback=$('#hand-fallback');fallback.querySelector('img').src=records.find(item=>item.id==='balancing-robot')?.cover||image;fallback.hidden=false;canvas.hidden=true}},0)}
 function syncHand(){if(hand)hand.setActive(heroVisible());else startHand()}
 const observer=new IntersectionObserver(syncHand,{root:catalog});observer.observe(catalog.querySelector('.projects-hero'));
 function getState(){const shown=[...cards.values()].filter(card=>!card.hidden),index=shown.indexOf(cards.get(selected));if(index>=0)rowIndex=index;return {category,query:search.value,searchOpen:!panel.hidden,scroll:active?layout.getScroll():scroll,selected,rowIndex}}
 function showCatalog(restore=false,state=null){
  if(restore||state){category=state?.category||'all';search.value=state?.query||'';searchOpen(!!state?.searchOpen,false);selected=state?.selected||null;rowIndex=state?.rowIndex||0;scroll=state?.scroll||0;renderCards()}
  detailedPage.hide();detail.hidden=true;catalog.hidden=false;catalog.classList.remove('projects-inactive');active=true;layout.show();
  const chosen=selected&&cards.get(selected),shown=[...cards.values()].filter(c=>!c.hidden),card=chosen&&!chosen.hidden?chosen:shown[Math.min(rowIndex,shown.length-1)];
  layout.setScroll(scroll);syncHand();const focus=(restore||state?.selected)&&card||title;focus.focus({preventScroll:true});if(focus===card&&card!==chosen)card.scrollIntoView({block:'nearest'});
 }
 function hide(){if(active)scroll=layout.getScroll();active=false;layout.hide();if(hand)hand.setActive(false);catalog.classList.add('projects-inactive');catalog.hidden=true;detailedPage.hide();detail.hidden=true}
 function showDetail(id){const record=records.find(project=>project.id===id);if(!record)return false;hide();detail.hidden=false;if(record===detailedProject){detailedPage.show();return true}const heading=$('#project-detail-title');heading.textContent=record.title;$('#project-detail-cover').src=record.cover;$('#project-detail-description').textContent=record.description;detail.scrollTop=0;heading.focus({preventScroll:true});return true}
 function setPaused(on){paused=on;detailedPage.setPaused(on);if(hand)hand.setPaused(on)}
 function closeSearch(){if(!active||panel.hidden)return false;search.value='';searchOpen(false);renderCards(true);return true}
 function destroy(){active=false;detailedPage.destroy();observer.disconnect();layout.destroy();if(hand)hand.destroy();hand=null}
 window.addEventListener('pagehide',event=>{if(!event.persisted)destroy()});hide();
 return {showCatalog,showDetail,hide,setPaused,closeSearch,closeTop:detailedPage.closeTop,getState,has:id=>cards.has(id)};
}
