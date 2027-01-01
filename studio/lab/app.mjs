import * as M from './model.mjs';
import {workspace} from './storage.mjs';
import {defs,icon,art,symbol,illustration} from './art.mjs';
import {mountBoard,position} from './board.mjs';

const $=s=>document.querySelector(s),main=$('main'),modal=$('dialog');
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const btn=(action,text,glyph='',cls='',id='',disabled=false)=>`<button type="button" class="${cls}" data-do="${action}" data-id="${esc(id)}" ${disabled?'disabled':''}>${glyph?icon(glyph):''}${text}</button>`;
const mini=(a,label,g,id='',disabled=false)=>`<button type="button" data-do="${a}" data-id="${esc(id)}" title="${esc(label)}" aria-label="${esc(label)}" ${disabled?'disabled':''}>${icon(g)}</button>`;
const thumbnail=kind=>`<svg class="part-art" viewBox="0 0 160 94" aria-hidden="true"><use href="#part-${kind}"/></svg>`;
const option=(value,text,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(text)}</option>`;
const list=(values,selected)=>values.map(([k,label])=>option(k,label,selected)).join('');
const compact=()=>matchMedia('(max-width: 700px)').matches;
let tab='desk',running=false,selected=0,pending=null,undo=null,board=null,timer;
const db=workspace(({dirty,saving,error})=>{
  $('#saved').textContent=error?'Только в памяти':dirty||saving?'Сохранение…':'Сохранено локально';
  $('#saved').className=error?'bad':dirty||saving?'wait':'ok';
  const warning=$('#warning');
  warning.hidden=!error;
  if(error)warning.innerHTML=`<span>База недоступна для записи. ${esc(error.message)} Изменения, включая резервы, действуют только в этой вкладке.</span>${btn('export','Скачать JSON','download')}${btn('retry','Повторить')}`;
});
const data=()=>db.value,project=()=>M.current(data()),item=id=>M.part(data(),id);
function toast(message){
  clearTimeout(timer);
  $('#toast').textContent=message;
  $('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,3700);
}
function report(error){
  if(modal.open)$('#problem').textContent=error.message;
  else toast(error.message);
}
function dialog(title,content,submit,apply){
  modal.innerHTML=`<div class="row"><h2 id="heading">${title}</h2>${mini('close','Закрыть','close')}</div>
  <form>${content}<div id="problem" role="alert"></div>
  ${submit?`<footer>${btn('close','Отмена')}<button class="primary">${submit}</button></footer>`:''}</form>`;
  const form=modal.querySelector('form');
  form.onsubmit=async e=>{
    e.preventDefault();
    if(!apply||form.inert)return;
    form.inert=true;
    try{await apply(new FormData(form));if(form.isConnected)modal.close()}
    catch(error){report(error)}
    finally{form.inert=false}
  };
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  (form.querySelector('[autofocus],input,select,button')||modal.querySelector('button')).focus({preventScroll:true});
}
function download(content,ext,type,suffix=''){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([content],{type}));
  link.download='AREFEVPRO-Lab-'+new Date().toISOString().slice(0,10)+suffix+'.'+ext;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function preview(raw,legacy=false){
  const next=M.parseBackup(raw);
  dialog(legacy?'Перенести прежнюю базу?':'Заменить данные?',
    `<p>В копии ${next.items.length} позиций, ${next.projects.length} проектов, из них в резерве ${next.projects.filter(p=>p.held).length}. ${legacy?'Исходник останется в браузере.':''}</p>
    <p>Все текущие позиции (${data().items.length}) и проекты (${data().projects.length}) будут заменены вместе с резервами и заметками.</p>
    ${btn('export','Скачать текущую копию','download')}`,'Заменить',async()=>{
      await db.replace(next);query=group='';filter='all';switchProject();toast('Копия загружена');
    });
}
$('#file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    M.requireThat(file.size<=M.limit,'Файл больше 5 МБ.');
    preview(await file.text());
  }catch(error){report(error)}
};
window.addEventListener('beforeunload',e=>{if(db.dirty){e.preventDefault();e.returnValue=true}});
function switchProject(){
  tab='desk';running=false;selected=0;pending=undo=null;render();
}
function editProject(action){
  const p=project(),title={create:'Новый проект',rename:'Переименовать',copy:'Создать копию'}[action];
  const name=action==='create'?'':action==='rename'?p.name:('Копия · '+p.name).slice(0,160);
  dialog(title,`<label>Название проекта<input required maxlength="160" name="name" value="${esc(name)}"></label>`,
    action==='rename'?'Сохранить':'Создать',fields=>{
      db.update(d=>{
        const name=fields.get('name').trim();
        if(action==='rename'){M.current(d).name=name;return}
        const next=action==='create'?M.newProject(name):M.copyProject(p,name);
        d.projects.push(next);d.current=next.id;
      });
      if(action==='rename')render();else switchProject();
    });
}
function examples(){
  return `<div class="examples">${M.demos.map(([name,kinds],idx)=>btn('example',
    `<span><b>${name}</b><small>${['Температура и влажность','Свет по порогу','Управление моторами'][idx]}</small></span>${icon('next')}`,
    ['cloud','moon','robot'][idx],'sample',idx)).join('')}</div>`;
}
function welcome(){
  return `<section class="hero panel grid"><div><div class="kicker">${icon('chip')} Электроника и робототехника</div>
  <h2>Соберите первое<br>устройство</h2><p>Соедините компоненты, проверьте сигналы и узнайте, каких деталей не хватает для сборки.</p>
  <div class="row">${btn('create','Новый проект','plus','primary')}${btn('import','Загрузить опись','upload')}</div></div>${illustration()}</section>
  <h3 class="demo-title">Начать с примера</h3>${examples()}`;
}
function projectBar(p){
  return `<div class="row project">
    <select aria-label="Текущий проект" id="project">${list(data().projects.map(k=>[k.id,k.name]),p.id)}</select>
    ${mini('create','Новый проект','plus')}${mini('manage','Управление проектом','more')}
    <span class="tag ${p.held?'ok':''}">${p.held?'В резерве':'Черновик'}</span>
    <div class="grow"></div>
    ${tab==='desk'?`<div class="row">${mini('undo','Отменить изменение схемы','undo','',!undo)}${btn('add','Компонент','plus')}${btn('run',running?'Остановить':'Запустить',running?'stop':'play','primary','',!p.nodes.length)}</div>`:
    `<div class="row">${btn('csv','Скачать CSV','download')}${btn('reserve',p.held?'Снять резерв':'В резерв','lock','primary','',!p.held&&!!M.reserveProblem(data(),p))}</div>`}
    </div>`;
}
function render(){
  board?.destroy();board=null;
  $('nav').innerHTML=[['desk','Песочница','nodes'],['stock','Комплектующие','box'],['bill','К сборке','list']].map(([key,title,g])=>
    btn('tab',title,g,key===tab?'active':'',key)).join('');
  $('nav .active').setAttribute('aria-current','page');
  const p=project();
  if(tab==='stock'){inventory();return}
  if(!p){main.innerHTML=welcome();return}
  if(tab==='bill'){assembly(p);return}
  sandbox(p);
}

// Only the scheme is undoable. Inventory, assembly notes and reservations live independently.
function snapshot(p){return {nodes:p.nodes,edges:p.edges,view:p.view}}
function change(fn){
  const before=snapshot(project());
  db.update(d=>fn(M.current(d),d));
  undo=before;pending=null;
  if(!project().nodes.length)running=false;
  selected=M.clamp(selected,0,Math.max(0,project().nodes.length-1));
  render();
}
function availability(i,row){
  if(M.uncounted(i))return ['wait','Количество уточнить'];
  if(M.virtual(i))return ['virtual','Виртуально'];
  if(project().held)return ['ok','В резерве'];
  if(row.short)return ['wait',row.available?'Не хватает '+row.short:i.check||i.auditLots?'На сверке':i.order||i.lots?'В пути':'Нет в наличии'];
  return ['ok','В наличии'];
}
function sandbox(p){
  const rows=new Map(M.bill(data(),p).map(row=>[row.item.id,row]));
  const blocks=p.nodes.map((n,k)=>{
    const i=item(n.part),ref=M.supplyOf(data(),n);
    const [cls,status]=!ref?['virtual','Деталь не выбрана']:ref.invalid?['wait','Проверьте привязку']:availability(ref.item,rows.get(ref.item.id));
    const name=ref&&!ref.invalid?sourceTitle(ref):'';
    const title=name?M.roles.get(n.role):i.label;
    const port=(side,name)=>`<button class="port ${side}" data-do="${side}" data-id="${k}" aria-label="${name} ${esc(i.label)} №${k+1}">${icon('next')}</button>`;
    return `<div class="block"><button class="handle" data-n="${k}" aria-label="${esc(i.label)} №${k+1}">
    <b>${esc(title)}</b>${name?`<small class="model" title="${esc(name)}">${esc(name)}</small>`:''}${art(n.role)}<span class="signal"></span><small class="${cls}">${status}</small></button>
    ${port('in','Вход')}${port('out','Выход')}</div>`;
  }).join('');
  main.innerHTML=projectBar(p)+`<div class="workspace">
    <section class="panel stage"><div class="canvas grid" aria-label="Поле схемы"><div class="world">
    <svg class="wires" width="1" height="1" aria-hidden="true"><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#67c9ff"/></marker></defs></svg>
    ${blocks}</div>${blocks?'':`<div class="empty">${icon('nodes')}<h3>Поле пока пустое</h3>${btn('add','Добавить компонент','plus')}</div>`}</div>
    <div class="controls row">${mini('minus','Уменьшить','minus')}<output></output>${mini('plus','Увеличить','plus')}${mini('fit','Показать всё','fit')}<small id="hint"></small></div>
    <div class="safety">${icon('bolt')}Линии показывают передачу данных. Питание и распиновку проверь отдельно</div>
    </section><aside class="panel"></aside></div>`;
  board=mountBoard($('.canvas'),p,{
    select,save(k,n,view){
      try{
        const before=snapshot(project());
        db.update(d=>{
          const p=M.current(d);
          if(n)Object.assign(p.nodes[k],{x:n.x,y:n.y});
          p.view=view;
        });
        if(n){undo=before;$('[data-do="undo"]').disabled=false}
      }catch(error){report(error);render()}
    }
  });
  select(selected);refresh();
}
function refresh(){
  const p=project(),signals=running?M.simulate(data(),p):new Map();
  document.querySelectorAll('.block').forEach((el,k)=>{
    const n=p.nodes[k],kind=n.role,s=signals.get(n.id);
    const text=running||!M.modeled(kind)?M.readout(kind,s):M.roles.get(kind);
    el.querySelector('.signal').textContent=text;
    el.classList.toggle('live',!!s?.values);
    el.classList.toggle('lit',kind==='led'&&text==='Включён');
    el.classList.toggle('turn',kind==='motor'&&!!s?.values?.[0]);
    if(kind==='screen'){
      const lines=s?.values?text.split(' · '):running?['Нет','данных']:['—',''];
      el.querySelectorAll('.readings text').forEach((t,j)=>t.textContent=lines[j]);
    }
  });
  document.querySelectorAll('.wires>path').forEach((wire,k)=>{
    const [a,b]=p.edges[k],n=p.nodes.find(n=>n.id===b);
    wire.classList.toggle('flow',!!signals.get(a)?.type&&(!n.source||n.source===a));
  });
}
function hint(){
  document.querySelectorAll('.port').forEach(port=>port.classList.toggle('armed',port.dataset.do===pending?.side&&+port.dataset.id===pending?.k));
  $('#hint').textContent=pending?'Выберите '+(pending.side==='out'?'вход слева':'выход справа')+' · Esc для отмены':'Соедините выход справа со входом слева';
}
function select(k){
  selected=k;
  const p=project(),n=p.nodes[k],aside=$('aside');
  hint();
  if(!n){aside.innerHTML='<h3>Состав</h3><p>Выберите детали со склада или добавьте виртуальные из каталога.</p>'+btn('examples','Открыть примеры','folder');return}
  document.querySelectorAll('.block').forEach((el,j)=>el.classList.toggle('chosen',j===k));
  const i={...item(n.part),kind:n.role};
  const title=j=>esc(p.nodes[j].binding?M.roles.get(p.nodes[j].role):item(p.nodes[j].part).label)+' №'+(j+1);
  const index=id=>p.nodes.findIndex(b=>b.id===id);
  const inputs=M.graph(p).ins.get(n.id);
  const source=inputs.length>1?`<label>Выберите источник<select id="source">${option('','Выберите источник',n.source)}${inputs.map(id=>option(id,item(p.nodes[index(id)].part).label+' №'+(index(id)+1),n.source)).join('')}</select></label>`:'';
  const settings=(M.sensors[i.kind]||[]).map(([key,label,min,max,initial,unit])=>{
    const v=n.settings[key]??initial;
    return `<label class="slider"><output>${v} ${unit}</output>${label}<input aria-label="${label}" type="range" min="${min}" max="${max}" value="${v}" data-setting="${key}" data-unit="${unit}"></label>`;
  }).join('');
  const edges=p.edges.map(([a,b],j)=>a===n.id||b===n.id?
    `<div class="edge row"><span>${title(index(a))} → ${title(index(b))}</span>${mini('cut','Разорвать связь '+(j+1),'close',j)}</div>`:'').join('');
  aside.innerHTML=`<h3>Состав <small>${p.nodes.length}</small></h3><div class="parts">${p.nodes.map((b,j)=>
    btn('select',`<span>${title(j)}</span>${icon('next')}`,'chip',j===k?'active':'',j)).join('')}</div>
    <hr><div class="row"><b>${esc(i.label)}</b>${mini('edit','Карточка детали','edit',k)}${mini('remove','Убрать блок','trash')}</div>
    <p>${M.modeled(i.kind)?'Модель сигнала · '+M.roles.get(i.kind):'Только для планирования'}</p>
    ${placement(n,k)}${settings}${source}${edges?'<h4>Связи</h4>'+edges:''}
    ${btn('replace','Изменить функцию блока','undo','wide')}`;
  const active=$('.parts .active');
  $('.parts').scrollTop=active.offsetTop-$('.parts').offsetTop-44;
}
function connect(side,k){
  if(!pending||pending.side===side){
    pending=pending?.k===k?null:{side,k};hint();return;
  }
  const [a,b]=side==='in'?[pending.k,k]:[k,pending.k];
  pending=null;hint();
  const previous=selected;
  selected=b;
  try{
    change(p=>{
      p.edges.push([p.nodes[a].id,p.nodes[b].id]);p.nodes[b].source=null;
    });
  }catch(e){selected=previous;throw e}
  if($('#source')){$('#source').focus();toast('Несколько входов. Выберите источник.')}
}

const statuses=[['all','Все состояния'],['stock','На руках'],['unknown','Количество уточнить'],['free','Свободно'],['order','В заказах'],['check','На сверке'],['held','В резерве'],['virtual','Виртуальные']];
let query='',group='',filter='all',replacing=false;
const matches=(i,q)=>[i.name,i.label,i.spec,i.place,i.group,i.supply?JSON.stringify(i.supply):''].join(' ').toLowerCase().includes(q.trim().toLowerCase());
const pendingText=(i,k)=>i[k]+(i[k==='order'?'lots':'auditLots']?' + заказов без количества · '+i[k==='order'?'lots':'auditLots']:'');
function inventory(){
  const groups=[...new Set(data().items.map(i=>i.group))].sort();
  if(!groups.includes(group))group='';
  main.innerHTML=`<div class="row heading"><h2>Комплектующие</h2>${btn('newItem','Новая позиция','plus','primary')}</div>
  ${inventoryInfo()}
  <div class="filters"><input type="search" aria-label="Поиск по описи" placeholder="Название, модель, место…" value="${esc(query)}" id="search">
  <select id="group" aria-label="Категория">${option('','Все категории',group)}${list(groups.map(g=>[g,g]),group)}</select>
  <select id="filter" aria-label="Наличие">${list(statuses,filter)}</select></div><div class="cards"></div>`;
  showInventory();
}
function showInventory(){
  const held=M.reserved(data());
  const cards=data().items.map((i,k)=>({i,k,score:relevance(i,query)})).sort((a,b)=>b.score-a.score).map(({i,k,score})=>{
    const count=held.get(i.id)||0,free=i.stock-count;
    if(!score||group&&i.group!==group||!({all:true,stock:i.stock||M.uncounted(i),unknown:M.uncounted(i),free,order:i.order+i.lots,check:i.check+i.auditLots,held:count,virtual:M.virtual(i)})[filter])return '';
    return `<article class="panel"><div class="row">${thumbnail(i.kind)}<div><small>${esc(i.group)}</small><h3>${esc(i.label)}</h3></div>${mini('card','Изменить '+i.label,'edit',k)}</div>
      <p>${esc(i.name)}${i.supply?.kit.length?' · Состав ('+i.supply.kit.length+')':''}</p><div class="location">${icon('pin')} ${esc(i.place)||'Место не указано'}</div>
      <hr>${balance(i,count)}<small>Резерв ${count}</small>
      ${kitDetails(i,true)}
      <div class="stock-actions">
        ${btn('card','Карточка','next','',k)}
        ${M.virtual(i)?'':btn('toProject','В проект','nodes','',k)}
        ${btn('recount','Учесть имеющиеся','box','',k)}
        ${i.order||i.lots?btn('receive','Принять заказ','download','',k):''}
        ${i.check||i.auditLots?btn('verify','Подтвердить сверку','check','',k):''}
      </div></article>`;
  }).join('');
  $('.cards').innerHTML=cards||noMatches(query);
}
function kitDetails(i,auto=false){
  const kit=i.supply?.kit;
  if(!kit?.length)return '';
  const expand=auto&&query.trim()&&kit.some(k=>(k.name+' '+k.spec).toLowerCase().includes(query.toLowerCase()));
  return `<details ${expand?'open':''}><summary>Состав комплекта · ${kit.length}</summary>
    <small>Части не увеличивают свободный остаток.</small>
    ${kit.map(k=>`<section class="source-row"><b>${esc(k.name)} · ${esc(k.quantityText)}</b><p>${esc(k.spec)}</p><small>${esc(k.note)}</small></section>`).join('')}</details>`;
}
const users=id=>data().projects.filter(p=>p.nodes.some(n=>n.part===id||n.binding?.itemId===id));
function card(i,insert=false){
  const fresh=!i;
  i=i||{id:M.uid(),name:'',label:'',kind:'part',group:'Прочее',unit:'шт.',place:'',spec:'',stock:0,order:0,check:0,price:0,lots:0,auditLots:0};
  const used=users(i.id),held=M.reserved(data()).get(i.id)||0;
  const input=(key,title,max=100,type='text')=>`<label>${title}<input name="${key}" ${['place','price'].includes(key)?'':'required'} ${key==='price'?'placeholder="Неизвестна"':''} type="${type}" maxlength="${max}" ${type==='number'?'min="0" step="'+(key==='price'?'any':'1')+'"':''} value="${esc(i[key]??'')}"></label>`;
  const fields=`${fresh?'':`<div class="row detail">${art(i.kind)}<div><b>${esc(i.label)}</b><small>${esc(i.name)}</small>
    ${balance(i,held)}<small>Резерв ${held} · ${esc(i.place)||'Место не указано'}</small></div></div>
    ${kitDetails(i)}<details><summary>Сведения</summary><small>ID · ${esc(i.id)}</small>${supplyDetails(i,true)}</details>`}
    ${used.length?'<p>В проектах · '+used.map(p=>esc(p.name)+(p.held&&M.demand(data(),p).has(i.id)?' (в резерве '+M.demand(data(),p).get(i.id)+')':'')).join(', ')+'</p>':''}
    ${supplyDetails(i)}
    ${input('name','Полное название',240)}
    <div class="pair">${input('label','Короткое название')}${input('group','Категория')}
    <label>Роль<select name="kind">${list([...M.roles],i.kind)}</select></label>${input('unit','Единица учёта',32)}
    ${[['stock','На руках'],['order','В заказах'],['check','На сверке'],['price','Сумма за строку, ₽'],['lots','Заказы без количества'],['auditLots','Заказы на сверке*']].map(([key,title])=>input(key,title,15,'number')).join('')}</div>
    ${fresh?'':'<small id="recount-preview"></small>'}
    <small>* Заказы на сверке учитываются отдельно от заказов в пути. Для неизвестного количества используйте только поля заказов без количества.</small>
    ${input('place','Место хранения',240)}
    <label>Описание<textarea name="spec" maxlength="6000">${esc(i.spec)}</textarea></label>
    ${fresh?'':used.length?'<small>Удаление доступно после исключения детали из проектов.</small>':btn('deleteItem','Удалить позицию','trash','danger',i.id)}`;
  dialog(fresh?'Свой компонент':'Карточка детали',fields,insert?'Добавить на поле':'Сохранить',fields=>{
    const next={...i,...Object.fromEntries(fields)};
    if(fresh||!M.virtual(i)||Number(next.stock)>0)next.physical=true;
    for(const key of ['stock','check','order','price','lots','auditLots'])next[key]=key==='price'&&next[key]===''?null:Number(next[key]);
    if(M.uncounted(i)&&next.stock)next.supply={...i.supply,uncounted:false};
    M.requireThat(!held||next.unit===i.unit,'Сначала снимите резерв для смены единицы.');
    M.requireThat(next.stock>=held,'Остаток меньше действующего резерва.');
    const clean=M.normalizeItem(next);
    if(insert){put(d=>{d.items.push(clean);return clean});return}
    db.update(d=>{
      if(fresh)d.items.push(clean);else Object.assign(M.part(d,i.id),clean);
    });
    undo=null;render();
  });
  if(!fresh){
    const field=modal.querySelector('[name=stock]');
    field.oninput=()=>$('#recount-preview').textContent='На руках · было '+i.stock+' → станет '+field.value;
  }
}
function receipt(i,audit=false){
  const orders=i.supply?.orders||[],tracked=M.outstanding(orders);
  const options=(audit?[['check','На сверке'],['auditLots','Заказ на сверке']]:[['order','В пути'],['lots','Заказ без количества']])
    .filter(([k])=>i[k]>(tracked[k]||0)).map(([k,t])=>[k,t+' · '+(i[k]-(tracked[k]||0))]);
  for(const r of orders)if(!audit&&M.remaining(r))options.push(['line:'+r.lineKey,r.shop+' · '+r.eta+' · '+(r.qty===null?'Количество уточнить':M.remaining(r)+' '+i.unit)]);
  M.requireThat(options.length,'Нет ожидаемых поступлений.');
  dialog(audit?'Подтвердить сверку':'Принять заказ',`<p>${esc(i.name)} · На руках ${i.stock} ${esc(i.unit)}</p>
    <label>Откуда<select name="from">${list(options)}</select></label>
    <label>Фактическое количество<input type="number" min="1" step="1" name="amount" required></label>
    <label>Единица учёта<input required name="unit" maxlength="32" value="${i.unit==='уточнить'?'':esc(i.unit)}" ${i.unit==='уточнить'?'':'readonly'}></label>
    <p>Для заказа без количества укажите содержимое одной поставки. Сумма за строку сохранится.</p>`,'Принять',async fields=>{
      await db.atomic(d=>M.receive(M.part(d,i.id),fields.get('from'),Number(fields.get('amount')),fields.get('unit')));
      render();
    });
}
function unlocked(){M.requireThat(!project().held,'Сначала снимите резерв во вкладке «К сборке».')}
function put(resolve,template=false){
  change((p,d)=>{
    const i=resolve(d);
    if(replacing){
      unlocked();Object.assign(p.nodes[selected],{part:i.id,role:i.kind,binding:template||M.virtual(i)?null:M.binding(i),settings:{}});
    }else{
      const {x,y}=position(p.nodes,compact());
      const node=M.addBlock(p,i,x,y);if(template)node.binding=null;p.view=null;selected=p.nodes.length-1;
    }
  });
  modal.close();
}
function picker(virtual){
  const draw=q=>{
    const held=M.reserved(data());
    const rows=virtual?M.catalog.map(([kind,label,spec])=>[kind,label,spec,kind]):
      data().items.map((i,k)=>matches(i,q)?[i.kind,i.label,i.name+' · '+(M.uncounted(i)?'Есть, количество уточнить':M.virtual(i)?'Виртуально':'Свободно '+(i.stock-(held.get(i.id)||0))+' '+i.unit),k]:null).filter(Boolean);
    $('#options').innerHTML=rows.map(([kind,label,text,key])=>btn(virtual?'catalog':'pick',
      thumbnail(kind)+'<span><b>'+esc(label)+'</b><small>'+esc(text)+'</small></span>'+icon('plus'),'','choice',key)).join('')||'<p>Нет позиций. Выберите виртуальные детали или создайте свою.</p>';
  };
  dialog(replacing?'Заменить деталь':'Добавить компонент',`<div class="row">
    ${btn('owned','Из описи','box',virtual?'':'active')}${btn('virtual','Виртуальные','chip',virtual?'active':'')}</div>
    ${virtual?'<p>Новые позиции появятся в описи с нулевым остатком.</p>':'<input id="find" type="search" placeholder="Поиск по описи" aria-label="Поиск по описи">'}
    <div id="options"></div>${btn('custom','Свой компонент','plus','wide')}`);
  draw('');if($('#find'))$('#find').oninput=e=>draw(e.target.value);
}
// Inventory and simulation share IDs only through explicit per-project bindings.
function amount(n,unit){
  const forms={'плата':['плата','платы','плат'],'модуль':['модуль','модуля','модулей'],
    'комплект':['комплект','комплекта','комплектов'],'набор':['набор','набора','наборов'],
    'пара':['пара','пары','пар'],'прибор':['прибор','прибора','приборов'],'планка':['планка','планки','планок']};
  const form=n%100>=11&&n%100<=14?2:n%10===1?0:n%10>=2&&n%10<=4?1:2;
  return n+' '+(Object.hasOwn(forms,unit)?forms[unit][form]:unit);
}
function waiting(i){
  return [i.order?amount(i.order,i.unit):'',i.lots?'без количества · '+i.lots:''].filter(Boolean).join(' + ')||'0';
}
function balance(i,held){
  const free=i.stock-held;
  if(M.virtual(i))return '<b class="virtual">Виртуальная модель</b>';
  const labels=[];
  if(i.stock)labels.push(`<b class="ok">Свободно ${free} из ${esc(amount(i.stock,i.unit))}</b>`);
  if(M.uncounted(i))labels.push('<b class="wait">Есть, количество уточнить</b>');
  if(i.order||i.lots)labels.push('<b class="wait">В пути · '+esc(waiting(i))+'</b>');
  if(i.check||i.auditLots)labels.push('<small>На сверке · '+esc(pendingText(i,'check'))+'</small>');
  return labels.join('')||'<b class="wait">Нет в наличии</b>';
}
function kitTitle(i){
  return i.name.match(/\b[A-Za-z]\d+\b/)?.[0]||i.label;
}
function componentRole(line){
  if(/креп[её]ж|кронштейн|держатель|кабель|провод/iu.test(line.name))return 'part';
  return /мотор|двигател|motor/iu.test(line.name)?'motor':'part';
}
function componentName(line){
  const model=line.spec.match(/\b[A-Za-z]+[\w-]*\d[\w-]*/)?.[0];
  return model&&!line.name.includes(model)?model+' · '+line.name:line.name;
}
function sourceTitle(ref){
  return ref.component?componentName(ref.component):ref.item.label;
}
function nodeTitle(p,n){
  return M.roles.get(n.role)+' №'+(p.nodes.indexOf(n)+1);
}
function placement(n,k){
  const ref=M.supplyOf(data(),n);
  const title=ref?.invalid?'Проверьте привязку':ref?sourceTitle(ref):'Деталь не выбрана';
  const fullName=ref&&!ref.invalid&&!ref.component&&ref.item.name!==title?ref.item.name:'';
  return `<div class="binding"><b>${esc(title)}</b>${fullName?`<small>${esc(fullName)}</small>`:''}
    ${!ref?'<small>Можно запустить симуляцию без детали.</small>':ref.component?'<small>В комплекте '+esc(ref.item.label)+'</small>':''}
    <div class="row">${btn('bind',ref?'Заменить':'Выбрать со склада','box','',k)}
    ${ref?btn('unbind','Отвязать','','',k):''}</div></div>`;
}
function relevance(i,q,line=null){
  const query=q.trim().toLowerCase();
  if(!query)return 1;
  const name=[i.name,i.label,line?.name].join(' ').toLowerCase();
  if(name.split(/[^а-яёa-z0-9_]+/iu).includes(query))return 5;
  if(name.includes(query))return 4;
  if(line?.spec.toLowerCase().includes(query))return 3;
  return matches(i,q)?1:0;
}
function layoutSuggestion(q){
  const ru='йцукенгшщзхъфывапролджэячсмитьбю',en="qwertyuiop[]asdfghjkl;'zxcvbnm,.";
  const fixed=[...q.toLowerCase()].map(c=>ru.includes(c)?en[ru.indexOf(c)]:c).join('');
  return fixed!==q.toLowerCase()&&data().items.some(i=>matches(i,fixed))?fixed.toUpperCase():'';
}
function noMatches(q){
  const fix=layoutSuggestion(q);
  return `<div class="no-results"><h3>Совпадений нет</h3>${fix?btn('correct','Искать '+esc(fix),'search','',fix):'<small>Проверьте раскладку клавиатуры и название.</small>'}
    ${btn('resetFilter','Сбросить фильтры','undo')}<small>Создайте карточку кнопкой «Новая позиция».</small></div>`;
}
function releaseNotice(p){
  return p?.held?`<label class="tick"><input name="release" type="checkbox" required>Снять резерв проекта «${esc(p.name)}» перед изменением</label>`:'';
}
async function commitSource(id,fields,mutate,index){
  await db.atomic(d=>{
    const p=d.projects.find(x=>x.id===id);
    M.requireThat(p,'Проект не найден.');
    if(p.held){
      M.requireThat(fields.has('release'),'Подтвердите снятие резерва.');
      p.held=false;
    }
    mutate(p,d);
  });
  undo=pending=null;
  if(index!==undefined)selected=index;
  render();
}
function chooseSource(k){
  const p=project(),n=p.nodes[k],held=M.reserved(data(),p.id);
  const peers=p.nodes.filter(b=>b.role===n.role);
  const options=[];
  for(const i of data().items){
    if(M.virtual(i))continue;
    for(const line of [null,...i.supply?.kit||[]]){
      if(line&&!line.qty)continue;
      const available=i.stock-(held.get(i.id)||0),kind=line?componentRole(line):i.kind;
      const rank=(kind===n.role?10:0)+(available>0?3:i.order||i.lots?1:0);
      options.push({i,line,kind,available,rank});
    }
  }
  dialog('Выбрать со склада',`<p>${esc(p.name)} · ${nodeTitle(p,n)}</p>
    <input id="lookup" type="search" aria-label="Найти деталь" placeholder="Модель, название, комплект или место" autofocus>
    <div class="pick-list"></div>
    ${n.role==='motor'&&peers.length===2?'<label class="tick"><input type="checkbox" name="both">Выбрать для обоих моторов</label>':''}
    ${releaseNotice(p)}
    <small>Выбор не меняет остаток. Проверьте электрическую совместимость отдельно.</small>`,'Подтвердить',async fields=>{
    M.requireThat(fields.has('choice'),'Сначала выберите деталь.');
    const {i,line}=options[Number(fields.get('choice'))];
    await commitSource(p.id,fields,target=>{
      const nodes=fields.has('both')?target.nodes.filter(b=>b.role===n.role):[target.nodes[k]];
      M.bind(target,nodes,M.binding(i,line));
    },k);
  });
  function draw(q){
    const choices=options.map((o,key)=>({...o,key,score:relevance(o.i,q,o.line)}))
      .filter(o=>o.score).sort((a,b)=>b.score-a.score||b.rank-a.rank);
    const fix=layoutSuggestion(q);
    $('.pick-list').innerHTML=choices.map(({i,line,kind,key,available})=>{
      const detail=line?`<small>${esc(line.spec)} · ${esc(i.name)} · ${line.qty} в комплекте</small>`:'';
      const qty=line?available*line.qty:available;
      return `<label class="pick-row"><input type="radio" name="choice" value="${key}">
        ${thumbnail(kind)}<span><b>${esc(line?componentName(line):i.name)}</b>
        ${!line&&i.name!==i.label?'<small>'+esc(i.label)+'</small>':''}${detail}
        <small class="${qty?'ok':'wait'}">Доступно · ${esc(amount(qty,line?.unit||i.unit))} · ${esc(i.place)||'Место не указано'}</small>
        <small>Занято другими · ${held.get(i.id)||0} · В пути · ${esc(waiting(i))} · На сверке · ${esc(pendingText(i,'check'))}</small></span></label>`;
    }).join('')||'<p>Совпадений нет. '+(fix?'Попробуйте '+esc(fix):'Проверьте раскладку или очистите поиск.')+'</p>';
    $('.pick-list').scrollTop=0;
  }
  draw('');$('#lookup').oninput=e=>draw(e.target.value);
}
function detach(k){
  const p=project();
  dialog('Отвязать деталь?',`<p>${nodeTitle(p,p.nodes[k])} продолжит работать в симуляции. Остатки не изменятся.</p>${releaseNotice(p)}`,'Отвязать',
    fields=>commitSource(p.id,fields,target=>M.bind(target,[target.nodes[k]],null),k));
}
function toProject(i){
  const projects=data().projects;
  if(!projects.length){dialog('В проект','<p>Сначала создайте проект.</p>'+btn('create','Новый проект','plus'));return}
  const lines=[null,...(i.supply?.kit||[]).filter(l=>l.qty)];
  dialog('В проект',`<p>${esc(i.name)}</p><label>Проект<select name="destination">${list(projects.map((p,j)=>[p.id,p.name+' · №'+(j+1)]),data().current)}</select></label>
    <label>Деталь<select name="component">${list(lines.map((l,j)=>[j,l?componentName(l):i.name]))}</select></label>
    <div id="target-node"></div>`,'Подтвердить',async fields=>{
      const line=lines[Number(fields.get('component'))],id=fields.get('destination');
      const kind=line?componentRole(line):i.kind;
      await commitSource(id,fields,p=>{
        let node=p.nodes.find(n=>n.id===fields.get('target'));
        if(!node){
          M.requireThat(fields.get('target')==='','Выберите блок.');
          const {x,y}=position(p.nodes,compact());
          node=M.addBlock(p,i,x,y);node.role=kind;p.view=null;
        }
        M.bind(p,[node],M.binding(i,line));
      });
      toast('Деталь добавлена в проект «'+projects.find(p=>p.id===id).name+'»');
    });
  const dest=$('[name=destination]'),component=$('[name=component]');
  function targets(){
    const p=projects.find(p=>p.id===dest.value),line=lines[+component.value],kind=line?componentRole(line):i.kind;
    const nodes=[...p.nodes].sort((a,b)=>Number(b.role===kind)-Number(a.role===kind));
    $('#target-node').innerHTML=`<label>Блок<select name="target">${option('-','Выберите блок')}${nodes.map(n=>option(n.id,nodeTitle(p,n)+' · '+item(n.part).label)).join('')}${option('','Новый блок')}</select></label>
      <small>Новый блок · ${M.modeled(kind)?M.roles.get(kind):'Только для планирования'}. У существующего функция сохранится.</small>${releaseNotice(p)}`;

  }
  dest.onchange=component.onchange=targets;targets();
}
function recount(i){
  dialog('Учесть имеющиеся',`<p>${esc(i.name)} · Сейчас ${esc(amount(i.stock,i.unit))}</p>
    <label>Фактическое количество на руках<input name="count" type="number" min="0" step="1" value="${i.stock}" required></label>
    ${i.unit==='уточнить'?'<label>Единица<input name="unit" maxlength="32" required></label>':''}
    <p id="after"></p><small>Это итоговое количество. Заказы останутся без изменений.</small>`,'Сохранить',async fields=>{
      await db.atomic(d=>M.recount(d,M.part(d,i.id),Number(fields.get('count')),fields.get('unit')));
      render();
    });
  const field=$('[name=count]');
  field.oninput=()=>$('#after').textContent='Было '+i.stock+' → станет '+field.value;
  field.oninput();
}
function toggleReserve(p){
  const apply=async()=>{
    await db.atomic(d=>{
      const target=M.current(d);
      if(p.held)target.held=false;else M.reserve(d,target);
    });
    undo=null;render();
  };
  const kits=M.bill(data(),p).filter(r=>r.lines.some(l=>l.component));
  if(!p.held&&kits.length){
    dialog('Подтвердите резерв',kits.map(({item,need})=>`<p>Будет зарезервирован весь комплект ${esc(kitTitle(item))} · ${need} шт.</p>`).join('')+
      '<small>Компоненты комплекта станут недоступны для других проектов. Остатки не изменятся.</small>','Зарезервировать',apply);
  }else apply().catch(report);
}
function assembly(p){
  const rows=M.bill(data(),p);
  const missing=p.nodes.filter(n=>!n.binding||M.supplyOf(data(),n).invalid);
  const nodeRow=n=>{
    const ref=M.supplyOf(data(),n),k=p.nodes.indexOf(n);
    return `<div class="node-row"><span>${nodeTitle(p,n)}</span>${btn('bind','Выбрать со склада','box','',k)}
      ${ref?mini('unbind','Отвязать','close',k):''}</div>`;
  };
  const cards=rows.map(({item:i,need,others,available,short,find,lines})=>`<article class="panel">
    <div class="row">${thumbnail(i.kind)}<div><h3>${esc(i.label)}</h3><small>${esc(i.name)} · ${esc(i.unit)}</small></div></div>
    <div class="location">${icon('pin')} ${esc(i.place)||'Место не указано'}</div>
    <dl>${[['Нужно',need],['Доступно сейчас',available],['В пути',pendingText(i,'order')],['Не хватает сейчас',short],['На руках',M.uncounted(i)?'Уточнить':i.stock],['Занято другими',others],['На сверке',pendingText(i,'check')],['Осталось найти',find]].map(([key,v])=>`<dt>${key}</dt><dd>${v}</dd>`).join('')}</dl>
    ${short?'<b class="wait">'+(i.order||i.lots?'В пути · '+esc(waiting(i)):'Не хватает сейчас · '+short)+'</b>':'<b class="ok">Достаточно</b>'}
    ${lines.map(l=>`${l.component?`<div class="line-summary"><b>${esc(componentName(l.component))}</b>
      <small>${l.qty} из ${l.capacity} · в комплекте ${esc(kitTitle(i))}</small>
      ${l.missing?'<small class="wait">Не хватает · '+l.missing+' '+esc(l.component.unit)+'</small>':''}</div>`:''}
      ${l.nodes.map(nodeRow).join('')}`).join('')}</article>`).join('');
  const unbound=missing.map(n=>`<article class="panel"><div class="row">${thumbnail(n.role)}
    <div><h3>${esc(item(n.part).label)}</h3><small>${n.binding?'Проверьте привязку':'Деталь не выбрана'}</small></div></div>
    ${nodeRow(n)}</article>`).join('');
  const problem=M.reserveProblem(data(),p);
  main.innerHTML=projectBar(p)+`<section class="panel summary"><h3>Ведомость сборки</h3>
    ${problem?`<p class="wait">${esc(problem)}</p>`:''}
    <small>Наличие не подтверждает совместимость, питание и распиновку.</small>
    <label>Заметки к сборке<textarea id="note" maxlength="12000">${esc(p.note)}</textarea></label></section>
    <div class="cards">${cards}</div>${missing.length?`<h3 class="demo-title">Без привязки · ${missing.length}</h3>
    <p>Симуляцию можно запустить. Эти блоки не входят в список покупок.</p><div class="cards">${unbound}</div>`:''}`;
}

function action(key,id){
  const k=Number(id),p=project();
  switch(key){
  case 'tab':tab=id;pending=null;render();break;
  case 'close':modal.close();break;
  case 'data':
    dialog('Данные',`<p>Данные хранятся только в этом браузере на текущем адресе. Скачайте копию перед очисткой браузера или сменой порта.</p>
      ${btn('snapshot','Обновить склад','box','wide primary')}<small>Опись Markdown или JSON · проекты сохранятся</small>
      ${btn('export','Скачать JSON','download','wide')}${btn('import','Загрузить опись','upload','wide')}
      <small>JSON версий 1–4 · до 5 МБ. Импорт заменяет всю базу.</small>`);
    db.previous().then(previous=>{if(previous&&modal.open&&$('dialog [data-do=export]'))$('dialog form').insertAdjacentHTML('beforeend',btn('rollback','Скачать базу до LAB-01.2','download','wide'))}).catch(()=>{});break;
  case 'export':download(JSON.stringify(data()),'json','application/json');break;
  case 'snapshot':$('#snapshot').click();break;
  case 'questions':showQuestions();break;
  case 'import':$('#file').click();break;
  case 'retry':db.retry().catch(report);break;
  case 'create':case 'rename':case 'copy':editProject(key);break;
  case 'manage':
    dialog('Управление проектом',btn('rename','Переименовать','edit','wide')+btn('copy','Создать копию','copy','wide')+
      btn('examples','Открыть примеры','folder','wide')+btn('delete','Удалить проект','trash','wide danger'));break;
  case 'delete':
    dialog('Удалить проект?',`<p>Будут удалены схема и заметки «${esc(p.name)}». Резерв освободится, позиции останутся на складе.</p>`,'Удалить',()=>{
      db.update(d=>{d.projects=d.projects.filter(x=>x.id!==p.id);d.current=d.projects[0]?.id??null});switchProject();
    });break;
  case 'examples':dialog('Примеры',examples());break;
  case 'example':
    db.update(d=>{
      const next=M.example(d,k);
      if(compact())next.nodes.forEach((n,j)=>Object.assign(n,position(next.nodes.slice(0,j),true)));
    });
    modal.close();switchProject();break;
  case 'select':select(k);break;
  case 'plus':case 'minus':case 'fit':board.zoom({plus:1.2,minus:1/1.2}[key]);break;
  case 'undo':
    if(undo){
      db.update(d=>{
        const now=new Map(M.current(d).nodes.map(n=>[n.id,n]));
        Object.assign(M.current(d),structuredClone(undo));
        for(const n of M.current(d).nodes){
          const live=now.get(n.id);
          if(live?.part===n.part)n.settings=live.settings;
        }
      });
      undo=pending=null;selected=0;if(!project().nodes.length)running=false;render();
    }
    break;
  case 'in':case 'out':connect(key,k);break;
  case 'cut':change(p=>M.disconnect(p,...p.edges[k]));break;
  case 'run':running=!running;render();break;
  case 'remove':change(p=>M.removeBlock(p,p.nodes[selected].id));break;
  case 'add':case 'replace':unlocked();replacing=key==='replace';picker(!data().items.length);break;
  case 'owned':case 'virtual':picker(key==='virtual');break;
  case 'pick':put(d=>d.items[k]);break;
  case 'catalog':put(d=>M.fromCatalog(d,id),true);break;
  case 'custom':card(null,true);break;
  case 'newItem':card();break;
  case 'card':card(data().items[k]);break;
  case 'edit':card(item(p.nodes[k].binding?.itemId||p.nodes[k].part));break;
  case 'deleteItem':
    M.requireThat(!users(id).length,'Позиция уже используется.');
    dialog('Удалить позицию?','<p>«'+esc(item(id).name)+'» будет удалена вместе с остатками и заказами.</p>','Удалить',()=>{
      db.update(d=>{d.items=d.items.filter(i=>i.id!==id)});undo=null;render();
    });break;
  case 'verify':case 'receive':receipt(data().items[k],key==='verify');break;
  case 'csv':download(M.csv(data(),p),'csv','text/csv;charset=utf-8');break;
  case 'reserve':toggleReserve(p);break;
  case 'bind':chooseSource(k);break;
  case 'unbind':detach(k);break;
  case 'toProject':toProject(data().items[k]);break;
  case 'recount':recount(data().items[k]);break;
  case 'correct':case 'resetFilter':
    group='';filter='all';query=key==='correct'?id:'';inventory();$('#search').focus();break;
  case 'rollback':db.previous().then(previous=>{
    if(previous)download(JSON.stringify(previous),'json','application/json','-before-v4');
    else throw Error('Предыдущая версия базы не найдена.');
  }).catch(report);break;
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button[data-do]');
  if(!button||button.disabled)return;
  try{
    action(button.dataset.do,button.dataset.id);
    if(!e.detail&&!button.isConnected&&!modal.open){
      const next=[...document.querySelectorAll('button[data-do]')].find(b=>b.dataset.do===button.dataset.do&&b.dataset.id===button.dataset.id);
      (next||$('nav .active')).focus({preventScroll:true});
    }
  }catch(error){report(error)}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!modal.open&&pending){pending=null;hint()}
});
main.addEventListener('change',({target:t})=>{
  try{
    if(t.id==='project'){db.update(d=>d.current=t.value);switchProject()}
    if(t.id==='group'||t.id==='filter'){group=$('#group').value;filter=$('#filter').value;showInventory()}
    if(t.id==='source')change(p=>p.nodes[selected].source=t.value||null);
  }catch(error){report(error)}
});
main.addEventListener('input',({target:t})=>{
  try{
    if(t.id==='search'){query=t.value;showInventory()}
    if(t.id==='note')db.update(d=>M.current(d).note=t.value);
    if(t.dataset.setting){
      db.update(d=>M.current(d).nodes[selected].settings[t.dataset.setting]=Number(t.value));
      t.parentElement.querySelector('output').textContent=t.value+' '+t.dataset.unit;
      refresh();
    }
  }catch(error){report(error);render()}
});
document.body.insertAdjacentHTML('afterbegin',defs);
// Share the static illustrations across inventory cards. Board instruments keep their own live SVGs.
$('svg defs').insertAdjacentHTML('beforeend',[...M.roles.keys()].map(symbol).join(''));
for(const [el,g] of [['#back','back'],['h1','flask'],['#data','data']])$(el).insertAdjacentHTML('afterbegin',icon(g));
await db.start();
$('#data').disabled=false;
render();
const oldKey='arefevpro.lab.v1';
if(!db.revision){
  try{
    const legacy=localStorage.getItem(oldKey);
    if(legacy&&!localStorage.getItem(oldKey+'.offered')){
      preview(legacy,true);localStorage.setItem(oldKey+'.offered','1');
    }
  }catch(error){toast('Перенос недоступен. '+error.message)}
}

// A snapshot updates inventory only. Replacing the complete workspace remains a separate command.
function money(value){
  return value===null?'цена неизвестна':value.toLocaleString('ru-RU')+' ₽';
}
function inventoryInfo(){
  const inv=data().inventory;
  if(!inv)return '';
  const items=data().items;
  const waiting=items.filter(i=>i.order||i.lots).length;
  return `<div class="stock-info panel"><div><b>Опись · ${esc(inv.asOf)}</b>
    <small>Карточек ${items.length} · На руках ${items.filter(i=>i.stock||M.uncounted(i)).length} · Ожидается ${waiting}</small></div>
    ${btn('questions','Сверка · '+inv.review.length,'list')}</div>`;
}
function question(r,links=false){
  const cards=links?r.relatedKeys.map(key=>{
    const idx=data().items.findIndex(i=>i.supply?.key===key);
    return idx<0?'<small>Карточка не связана</small>':btn('card',esc(data().items[idx].label),'next','wide',idx);
  }).join(''):'';
  return `<section class="source-row"><small>${esc(r.category)}</small><b>${esc(r.name)}</b><p>${esc(r.details)}</p>
    <small>${esc(r.accounting)}</small>${cards}</section>`;
}
function showQuestions(){
  dialog('Сверка склада',data().inventory.review.map(r=>question(r,true)).join('')||'<p>Нет вопросов</p>');
}
function supplyDetails(i,metadata=false){
  const s=i.supply;
  if(!s)return '';
  const r=s.stock;
  const source=`<small>${esc(s.source)} · ${esc(s.asOf)}</small>`;
  const received=r?`<section class="source-row"><small>На дату описи · ${esc(r.received)}</small>
    <b>${esc(r.name)} · ${esc(r.quantityText)}</b>
    <p>${esc(r.spec)}</p>${(r.segments||[]).map(x=>`<small>${esc(x.color)} · ${x.meters} м</small>`).join('')}
    <small>${esc(r.source)} · ${money(r.amountRUB)}</small></section>`:'';
  const lines=s.orders.map(l=>`<section class="source-row"><small class="${M.remaining(l)?'wait':'ok'}">${M.remaining(l)?'Ожидается':'Принято'} · ${esc(l.eta)}</small>
    <b>${esc(l.name)} · ${esc(l.quantityText)}</b><p>${esc(l.shop)} · ${esc(l.payment)} · ${money(l.amountRUB)}</p>
    <small>В описи · ${esc(l.status)}. Принято ${l.delivered} · Остаток ${l.qty===null&&!l.delivered?'неизвестен':M.remaining(l)+' '+esc(i.unit)}</small></section>`).join('');
  if(metadata)return source+received;
  const review=data().inventory.review.filter(r=>r.relatedKeys.includes(s.key)).map(r=>question(r)).join('');
  return (M.uncounted(i)?'<p class="wait">Есть, количество уточнить. Укажите единицу и фактический остаток перед резервом.</p>':'')+lines+review;
}
function totals(rows){
  const known=rows.filter(r=>r.amountRUB!==null);
  const sum=known.reduce((n,r)=>n+Math.round(r.amountRUB*100),0)/100;
  return `${rows.length} строк · без количества ${rows.filter(r=>r.qty===null).length}<small>Известные суммы · ${money(sum)} по ${known.length} строкам</small>`;
}
async function previewInventory(snapshot,message=''){
  if(await db.refresh()){
    switchProject();
    message='Другая вкладка обновила базу. Проверьте новую сводку.';
  }
  const base=data(),plan=M.mergeInventory(base,snapshot);
  const issues=plan.issues.map((issue,j)=>`<label>${esc(issue.name)} · ${issue.reason}
    ${issue.options.length?`<select name="match${j}">${option('','Пропустить')}
      ${issue.options.map((o,k)=>option(String(k),o.name+' · '+o.unit+' · '+o.place+' · '+o.id)).join('')}
      ${option('new','Создать отдельно')}</select>`:''}</label>`).join('');
  const canApply=plan.next||plan.issues.some(r=>r.options.length);
  const summary=`<p>${esc(snapshot.asOf)} · ${esc(snapshot.source)}</p>
    ${message?`<p class="wait">${esc(message)}</p>`:''}
    <section class="source-row">В наличии · ${totals(snapshot.stock)}</section>
    <section class="source-row">Ожидается · ${totals(snapshot.orders)}</section>
    <p>В комплекте ${snapshot.kitR3.length} строк · Вопросов ${snapshot.review.length}</p>
    <b>Новых ${plan.added} · Совпадений ${plan.matched} · Пропущено ${plan.skipped} · Конфликтов ${plan.issues.length}</b>${issues}
    <p>${canApply?'Перед записью браузер скачает копию базы. Остатки будут обновлены по описи. Проекты и резервы сохранятся.':'Нет изменений для записи.'}</p>`;
  dialog('Обновить склад',summary,canApply?'Применить':null,async fields=>{
    const choices=new Map();
    plan.issues.forEach((issue,j)=>{
      const pick=fields.get('match'+j);
      if(pick)choices.set(issue.key,pick==='new'?'new':issue.options[Number(pick)].id);
    });
    if(base!==data()||await db.refresh()){
      switchProject();return previewInventory(snapshot,'Данные изменились. Проверьте новую сводку.');
    }
    const result=M.mergeInventory(base,snapshot,choices);
    if(!result.next)return;
    const backup=JSON.stringify(base);
    M.parseBackup(backup);
    download(backup,'json','application/json','-before-'+Date.now());
    try{await db.replace(result.next)}catch(error){
      if(await db.refresh()){switchProject();return previewInventory(snapshot,'Другая вкладка изменила базу. Проверьте новую сводку.')}
      throw error;
    }
    query=group='';filter='all';pending=undo=null;tab='stock';render();
    toast('Склад обновлён. Добавлено '+result.added+', сопоставлено '+result.matched+'.');
  });
}
$('#snapshot').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try{
    M.requireThat(file.size<=M.limit,'Файл больше 5 МБ.');
    await previewInventory(M.parseInventory(await file.text()));
  }catch(error){report(error)}
};
