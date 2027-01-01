// Versioned, browser-independent model. Reservations are derived, never duplicated.
export const roles = new Map(Object.entries({
  controller:'Контроллер', temp:'Температура и влажность', light:'Освещённость',
  input:'Наклон', screen:'Дисплей', led:'Светодиод', relay:'Драйвер / реле',
  motor:'Мотор', button:'Кнопка', motion:'Движение', servo:'Сервопривод',
  buzzer:'Зуммер', gps:'Навигация', power:'Питание', part:'Прочее', tool:'Инструмент'
}));
export const sensors = {
  temp:[['degrees','Температура',-40,80,22,'°C'],['humidity','Влажность',0,100,58,'%']],
  light:[['level','Освещённость',0,100,26,'%'],['threshold','Порог',0,100,35,'%']],
  input:[['angle','Наклон',-90,90,12,'°']]
};
export const modeled = kind => ['controller','temp','light','input','screen','led','relay','motor'].includes(kind);
export const catalog = [
  ['temp','DHT22','Температура и влажность','Датчики'],
  ['controller','ESP32','Плата разработки','Контроллеры'],
  ['screen','OLED','Дисплей 128 × 64','Индикация'],
  ['light','GL5516','Фоторезистор','Датчики'],
  ['led','LED','Светодиод','Индикация'],
  ['input','Наклон','Датчик наклона','Датчики'],
  ['relay','Драйвер','Управление моторами','Управление'],
  ['motor','Мотор','Электродвигатель','Приводы']
];
export const demos = [
  ['Метеостанция',['temp','controller','screen']],
  ['Ночник',['light','controller','led']],
  ['Балансирующий робот',['input','controller','relay','motor','motor']]
];
export const uid = () => crypto.randomUUID();
export const empty = () => ({version:4,items:[],projects:[],current:null});
export const current = data => data.projects.find(p=>p.id===data.current);
export const part = (data,id) => data.items.find(i=>i.id===id);
export const limit = 5 * 1024 * 1024;
export const clamp = (x,min,max) => Math.min(max,Math.max(min,x));
export function requireThat(ok,message){
  if(!ok) throw new Error(message);
}
function text(value,max,required=false){
  requireThat(typeof value==='string' && value.length<=max && (!required || value.trim()) && !value.includes('\0'),'Проверьте текстовые поля и их длину (до '+max+' знаков).');
  return value;
}
function id(value){
  text(value,120,true);
  requireThat(!/[\r\n\t]/.test(value),'Недопустимый ID.');
  return value;
}
function number(n,min,max,integer=false){
  requireThat(Number.isFinite(n) && n>=min && n<=max && (!integer||Number.isSafeInteger(n)),'Недопустимое число. Диапазон от '+min+' до '+max+'.');
  return n;
}
const count=n=>number(n,0,10000000,true);
const coord=n=>number(n,-100000,100000);
function list(items,max){
  requireThat(Array.isArray(items)&&items.length<=max,'Неверный список или превышен лимит '+max+'.');
  return items;
}
function unique(entries){
  const ids=new Set(entries.map(o=>o.id));
  requireThat(ids.size===entries.length,'Обнаружены повторяющиеся ID.');
  return ids;
}
export function normalizeItem(raw,v1=false){
  requireThat(raw&&roles.has(raw.kind),'Неизвестная роль компонента.');
  const item={
    id:id(raw.id),kind:raw.kind,name:text(raw.name,240,true),label:text(raw.label,100,true),
    group:text(raw.group,100,true),unit:text(raw.unit,32,true).trim(),place:text(raw.place,240),
    spec:text(raw.spec,6000),price:raw.price===null?null:number(raw.price,0,1e12),stock:count(raw.stock),
    order:count(raw.order),check:count(raw.check),lots:v1?0:count(raw.lots),auditLots:v1?0:count(raw.auditLots)
  };
  if(/^заказ$/iu.test(item.unit)){
    // An order is a container, never a known number of parts.
    item.lots=count(item.lots+item.order);
    item.auditLots=count(item.auditLots+item.check+item.stock);
    item.unit='уточнить';
    item.order=item.check=item.stock=0;
  }
  requireThat(item.unit!=='уточнить'||!(item.stock||item.order||item.check),'Уточните единицу для известных количеств.');
  if(raw.physical===true)item.physical=true;
  if(raw.supply!=null)item.supply=validateSupply(raw.supply,item);
  return item;
}

export function graph(project){
  const ins=new Map(),outs=new Map(),queue=[],order=[];
  for(const n of project.nodes){ins.set(n.id,[]);outs.set(n.id,[])}
  for(const edge of project.edges){
    requireThat(Array.isArray(edge)&&edge.length===2,'Неверная связь.');
    const [a,b]=edge;
    requireThat(outs.has(a)&&ins.has(b),'Связь указывает на отсутствующий блок.');
    requireThat(a!==b,'Нельзя соединить блок с самим собой.');
    requireThat(!ins.get(b).includes(a),'Эта связь уже существует.');
    ins.get(b).push(a);outs.get(a).push(b);
  }
  const degrees=new Map();
  for(const n of project.nodes){
    const from=ins.get(n.id);
    requireThat(n.source==null||from.includes(n.source),'Выбранный источник не подключён.');
    degrees.set(n.id,from.length);
    if(!from.length)queue.push(n.id);
  }
  for(const next of queue){
    order.push(next);
    for(const to of outs.get(next)){
      degrees.set(to,degrees.get(to)-1);
      if(!degrees.get(to))queue.push(to);
    }
  }
  requireThat(order.length===project.nodes.length,'Циклическая связь. Выберите другой вход.');
  return {ins,outs,order};
}

function normalizeProject(p,items,version){
  const v1=version===1;
  requireThat(p&&typeof p.held==='boolean','Неверный статус резерва.');
  const nodes=list(p.nodes,250).map(n=>{
    requireThat(n&&items.has(n.part),'Блок без складской позиции.');
    const template=items.get(n.part),role=version<4?template.kind:n.role;
    requireThat(roles.has(role),'Неизвестная функция блока.');
    const ref=version<4?(virtual(template)?null:binding(template)):n.binding;
    const physical=ref===null?null:{itemId:id(ref.itemId),componentId:ref.componentId===null?null:id(ref.componentId),qty:number(ref.qty,1,10000000,true)};
    requireThat(!physical||items.has(physical.itemId),'Карточка привязки не найдена.');
    const settings={};
    if(!v1){
      requireThat(n.settings&&typeof n.settings==='object'&&!Array.isArray(n.settings),'Нет параметров блока.');
      for(const [key,,min,max] of sensors[role]||[]){
        if(Object.hasOwn(n.settings,key))settings[key]=number(n.settings[key],min,max);
      }
    }
    return {id:id(n.id),part:n.part,role,binding:physical,x:coord(n.x),y:coord(n.y),settings,source:v1||n.source==null?null:id(n.source)};
  });
  unique(nodes);
  const edges=list(p.edges,1000);
  const view=v1||p.view==null?null:{x:coord(p.view.x),y:coord(p.view.y),zoom:number(p.view.zoom,.001,3)};
  const result={id:id(p.id),name:text(p.name,160,true),note:text(p.note,12000),nodes,edges,held:p.held,view};
  requireThat(!result.held||nodes.length>0,'Нельзя резервировать пустой проект.');
  graph(result);
  return result;
}
export function normalize(data){
  requireThat(data && [1,2,3,4].includes(data.version),'Поддерживаются только файлы Лаборатории версий 1–4.');
  const v1=data.version===1;
  const items=list(data.items,3000).map(i=>normalizeItem(i,v1));
  unique(items);
  const byId=new Map(items.map(i=>[i.id,i]));
  const projects=list(data.projects,250).map(p=>normalizeProject(p,byId,data.version));
  const ids=unique(projects);
  const selected=v1&&!projects.length&&!data.current?null:data.current;
  requireThat(projects.length?ids.has(selected):selected===null,'Текущий проект не найден.');
  const result={version:4,items,projects,current:selected};
  if(data.version===3||data.version===4&&data.inventory){
    result.inventory=validateInventory(data.inventory,items);
  }else requireThat(!data.inventory&&!items.some(i=>i.supply),'Неверная версия описи.');
  for(const p of projects)if(p.held){
    requireThat(p.nodes.every(n=>n.binding&&!supplyOf(result,n).invalid),'Проверьте привязку зарезервированного проекта. Старый резерв сохранён.');
  }
  const held=reserved(result);
  for(const item of items)requireThat((held.get(item.id)||0)<=item.stock,'Недостаточно на складе для резерва «'+item.label+'».');
  requireThat(new TextEncoder().encode(JSON.stringify(result)).length<=limit,'Размер базы превышает 5 МБ.');
  return result;
}
export function parseBackup(value){
  requireThat(typeof value==='string'&&new TextEncoder().encode(value).length<=limit,'Файл больше 5 МБ.');
  let raw;
  try{raw=JSON.parse(value.replace(/^\uFEFF/,''))}catch{throw new Error('Не удалось прочитать JSON. Проверьте файл.')}
  return normalize(raw);
}
// A node's signal role and its physical supply are independent.
export function binding(item,component=null){
  return {itemId:item.id,componentId:component?.componentId??null,qty:1};
}
export function supplyOf(data,n){
  const b=n.binding;
  if(!b)return null;
  const item=part(data,b.itemId);
  const component=b.componentId?item?.supply?.kit.find(r=>r.componentId===b.componentId):null;
  return {item,component,invalid:!item||!!b.componentId&&!component?.qty};
}
export function bind(p,nodes,source){
  requireThat(!p.held,'Сначала снимите резерв.');
  requireThat(nodes.length>0&&nodes.every(n=>p.nodes.includes(n)),'Не выбран блок проекта.');
  for(const n of nodes)n.binding=source?{...source}:null;
}
export function recount(data,item,qty,unit){
  requireThat(count(qty)>=(reserved(data).get(item.id)||0),'Остаток меньше действующего резерва.');
  if(item.unit==='уточнить'){
    unit=text(unit,32,true).trim();
    requireThat(!/^(заказ|уточнить)$/iu.test(unit),'Укажите фактическую единицу учёта.');
    item.unit=unit;
  }
  item.stock=qty;item.physical=true;
  if(item.supply)item.supply.uncounted=false;
}

// Each distinct line needs ceil(request / units per kit) parents. The same
// parents also cover other lines and any direct demand in this project.
function groups(data,p){
  const rows=new Map();
  for(const n of p.nodes){
    const src=supplyOf(data,n);
    if(!src||src.invalid)continue;
    const {item,component}=src;
    if(!rows.has(item.id))rows.set(item.id,{item,need:0,lines:new Map()});
    const row=rows.get(item.id),key=n.binding.componentId;
    if(!row.lines.has(key))row.lines.set(key,{component,nodes:[],qty:0});
    const line=row.lines.get(key);
    line.nodes.push(n);line.qty+=n.binding.qty;
    row.need=Math.max(row.need,Math.ceil(line.qty/(component?.qty||1)));
  }
  return rows;
}
export function demand(data,p){
  return new Map([...groups(data,p)].map(([key,row])=>[key,row.need]));
}
export function reserved(data,except){
  const counts=new Map();
  for(const p of data.projects)if(p.held&&p.id!==except){
    for(const [key,qty] of demand(data,p))counts.set(key,(counts.get(key)||0)+qty);
  }
  return counts;
}
export function bill(data,p){
  const held=reserved(data,p.id);
  return [...groups(data,p).values()].map(({item,need,lines})=>{
    const others=held.get(item.id)||0,available=item.stock-others;
    const short=Math.max(0,need-available),find=Math.max(0,short-item.order);
    return {item,need,others,available,short,find,lines:[...lines.values()].map(l=>{
      const capacity=available*(l.component?.qty||1);
      return {...l,capacity,missing:Math.max(0,l.qty-capacity)};
    })};
  });
}
export function reserveProblem(data,p){
  if(!p.nodes.length)return 'Сначала добавьте компоненты.';
  if(p.nodes.some(n=>supplyOf(data,n)?.invalid))return 'Проверьте привязку к комплекту.';
  if(p.nodes.some(n=>!n.binding))return 'Сначала выберите детали со склада для всех блоков.';
  if(bill(data,p).some(row=>row.short))return 'Недостаточно свободных деталей. В пути и на сверке в резерв не входят.';
  return '';
}
export function reserve(data,p){
  const problem=reserveProblem(data,p);
  requireThat(!problem,problem);p.held=true;
}
export const uncounted=i=>!!i.supply?.uncounted;
export const virtual=i=>!i.supply&&i.physical!==true&&!(i.stock||i.order||i.check||i.lots||i.auditLots||uncounted(i));
export function receive(i,from,amount,unit){
  let line;
  if(from.startsWith('line:')){
    line=i.supply?.orders.find(r=>r.lineKey===from.slice(5));
    requireThat(line&&remaining(line)>0&&(line.qty===null||amount<=remaining(line)),'Такого остатка заказа уже нет.');
    from=line.qty===null?'lots':'order';
  }else if(i.supply&&(from==='order'||from==='lots')){
    const tracked=outstanding(i.supply.orders);
    requireThat(i[from]-tracked[from]>=(from==='lots'?1:amount),'Выберите конкретную поставку.');
  }
  requireThat(['order','check','lots','auditLots','direct'].includes(from),'Неизвестное поступление.');
  requireThat(count(amount)>0,'Введите положительное количество.');
  const lot=from==='lots'||from==='auditLots';
  const debit=lot?1:amount;
  if(from!=='direct')requireThat(i[from]>=debit,'Такого остатка уже нет.');
  if(lot||i.unit==='уточнить'){
    unit=text(unit,32,true).trim();
    requireThat(!/^(заказ|уточнить)$/iu.test(unit),'Укажите фактическую единицу учёта.');
    requireThat(i.unit==='уточнить'||unit===i.unit,'Поступление должно быть в единицах карточки.');
    i.unit=unit;
  }
  i.stock=count(i.stock+amount);
  if(from!=='direct')i[from]-=debit;
  if(line)line.delivered+=amount;
  if(i.supply&&i.stock)i.supply.uncounted=false;
}

export function newProject(name){
  return {id:uid(),name,note:'',nodes:[],edges:[],held:false,view:null};
}
export function copyProject(p,name){
  const copy=structuredClone(p),ids=new Map(copy.nodes.map(n=>[n.id,uid()]));
  for(const n of copy.nodes){n.id=ids.get(n.id);n.source=ids.get(n.source)??null}
  copy.edges=copy.edges.map(edge=>edge.map(k=>ids.get(k)));
  return {...copy,id:uid(),name,held:false};
}
export function addBlock(p,item,x,y){
  requireThat(!p.held,'Сначала снимите резерв.');
  const n={id:uid(),part:item.id,role:item.kind,binding:virtual(item)?null:binding(item),x,y,settings:{},source:null};
  p.nodes.push(n);
  return n;
}
export function disconnect(p,a,b){
  p.edges=p.edges.filter(([x,y])=>x!==a||y!==b);
  const node=p.nodes.find(n=>n.id===b);
  if(node?.source===a)node.source=null;
}
export function removeBlock(p,key){
  requireThat(!p.held,'Сначала снимите резерв.');
  p.nodes=p.nodes.filter(n=>n.id!==key);
  p.edges=p.edges.filter(edge=>!edge.includes(key));
  for(const n of p.nodes)if(n.source===key)n.source=null;
}
export function fromCatalog(data,kind){
  const [,label,spec,group]=catalog.find(c=>c[0]===kind);
  let item=data.items.find(i=>i.kind===kind&&i.label.toLowerCase()===label.toLowerCase());
  if(!item){
    item={id:uid(),kind,label,name:label+' · '+spec,group,spec,unit:'шт.',price:0,stock:0,order:0,check:0,lots:0,auditLots:0,place:''};
    data.items.push(item);
  }
  return item;
}
export function example(data,index){
  const [name,kinds]=demos[index],p=newProject(name);
  for(const [k,kind] of kinds.entries()){
    const item=fromCatalog(data,kind);
    const n=addBlock(p,item,Math.min(k,3)*234,k>=3?(k===3?-100:100):0);
    n.binding=null;
    if(k)p.edges.push([p.nodes[Math.min(k-1,2)].id,n.id]);
  }
  data.projects.push(p);data.current=p.id;
  return p;
}

export function simulate(data,p){
  const {ins,order}=graph(p),signals=new Map(),nodes=new Map(p.nodes.map(n=>[n.id,n]));
  for(const key of order){
    const n=nodes.get(key),kind=n.role,inputs=ins.get(key);
    const source=inputs.length===1?inputs[0]:n.source;
    const incoming=signals.get(source);
    let signal=null;
    if(sensors[kind]){
      const values=sensors[kind].map(([key,,,,initial])=>n.settings[key]??initial);
      signal={type:kind,values,stage:'sensor'};
    }else if(inputs.length>1&&!source){
      signal={ambiguous:true};
    }else if(incoming?.type){
      const {type,values,stage}=incoming;
      if(kind==='controller'&&stage==='sensor')signal={type,values,stage:'control'};
      if(kind==='relay'&&type==='input'&&stage==='control')signal={type,values,stage:'drive'};
      if((kind==='screen'&&type==='temp'&&stage==='control')||
         (kind==='led'&&type==='light'&&stage==='control')||
         (kind==='motor'&&type==='input'&&stage==='drive'))signal={type,values,stage:'output'};
    }
    signals.set(key,signal);
  }
  return signals;
}
export function readout(kind,signal){
  if(!modeled(kind))return 'Только для планирования';
  if(signal?.ambiguous)return 'Выберите источник';
  if(!signal)return 'Нет данных';
  const [a,b]=signal.values;
  if(signal.type==='temp')return a+' °C · '+b+' %';
  if(signal.type==='light')return kind==='light'?a+' %':a<b?'Включён':'Выключен';
  if(kind==='input')return a+'°';
  const drive=Math.round(-a*100/90);
  return (drive>0?'+':'')+drive+' %';
}
export const csvCell=value=>{
  const s=String(value);
  return '"'+(/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
};
export function csv(data,p){
  const rows=[['Проект','Статус','Компонент','Ед.','Место','Нужно','На руках','Занято другими','Доступно','Не хватает','В пути','На сверке','Найти','Заказы без количества','Поставки на сверке','Заметки','ID','Блоки и состав']];
  for(const {item:i,need,others,available,short,find,lines} of bill(data,p)){
    rows.push([p.name,p.held?'Резерв':'Черновик',i.name,i.unit,i.place,need,i.stock,others,available,short,i.order,i.check,find,i.lots,i.auditLots,p.note,i.id,lines.map(l=>(l.component?l.component.name+' × '+l.qty+' · ':'')+l.nodes.map(n=>'№'+(p.nodes.indexOf(n)+1)).join(', ')).join(' / ')]);
  }
  return '\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
}

// Inventory snapshots are independent of project backups. Row numbers are provenance only.
function date(value){
  requireThat(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value,'Проверьте дату описи.');
  return value;
}
function distinct(values){
  const set=new Set(values);
  requireThat(set.size===values.length,'Повтор ключа в описи.');
  return set;
}
function fields(r,names){
  return Object.fromEntries(names.split(' ').map(k=>[k,text(r[k],6000)]));
}
function provenance(r){
  return {row:count(r.row),name:text(r.name,240,true)};
}
function supplyRow(r,type){
  const row={...provenance(r),quantityText:text(r.quantityText,300),
    qty:r.qty===null?null:number(r.qty,1,10000000,true),unit:r.unit===null?null:text(r.unit,32,true).trim()};
  requireThat(row.qty===null||row.unit,'Не указана единица учёта.');
  if(type==='kit')return {...row,parentKey:id(r.parentKey),...fields(r,'spec note')};
  Object.assign(row,{key:id(r.key),amountRUB:r.amountRUB===null?null:number(r.amountRUB,0,1e12),roleHint:text(r.roleHint,100)});
  if(type==='order')return {...row,lineKey:id(r.lineKey),...fields(r,'shop eta status payment')};
  const segments=r.segments==null?null:list(r.segments,200).map(x=>({
    color:text(x.color,120,true),meters:number(x.meters,0,10000000)
  }));
  if(segments?.length)requireThat(row.unit==='м'&&Math.abs(segments.reduce((n,x)=>n+x.meters,0)-row.qty)<1e-8,'Не сходится длина отрезков.');
  return {...row,group:text(r.group,100,true),...fields(r,'received spec source'),segments,
    legacyCandidate:r.legacyCandidate==null?null:id(r.legacyCandidate)};
}
function questions(rows){
  return list(rows,1000).map(r=>({...provenance(r),...fields(r,'category details accounting'),
    relatedKeys:list(r.relatedKeys,200).map(id)}));
}
export function parseInventory(raw){
  requireThat(typeof raw==='string'&&new TextEncoder().encode(raw).length<=limit,'Файл больше 5 МБ.');
  const blocks=[...raw.matchAll(/^\x60{3}json[ \t]*\r?\n([\s\S]*?)^\x60{3}[ \t]*\r?$/gmi)];
  requireThat(blocks.length<=1,'Нужен один блок JSON.');
  let s;
  try{s=JSON.parse((blocks[0]?.[1]??raw).trim())}catch{throw Error('Не удалось прочитать опись JSON или Markdown.')}
  requireThat(s?.format==='arefevpro-inventory-snapshot','Ожидается снимок склада. Для резервной копии выберите «Загрузить опись».');
  const snapshot={asOf:date(s.asOf),source:text(s.source,600,true),
    stock:list(s.stock,3000).map(r=>supplyRow(r,'stock')),
    orders:list(s.orders,3000).map(r=>supplyRow(r,'order')),
    kitR3:list(s.kitR3,1000).map(r=>supplyRow(r,'kit')),review:questions(s.review)};
  const keys=distinct(snapshot.stock.map(r=>r.key));
  distinct(snapshot.orders.map(r=>r.lineKey));
  for(const r of snapshot.kitR3)requireThat(keys.has(r.parentKey),'Комплект для строки состава не найден.');
  const units=new Map();
  for(const r of [...snapshot.stock,...snapshot.orders]){
    keys.add(r.key);
    if(!r.unit)continue;
    requireThat(!units.has(r.key)||units.get(r.key)===r.unit,'Разные единицы для одной позиции.');
    units.set(r.key,r.unit);
  }
  requireThat(keys.size&&snapshot.review.every(r=>r.relatedKeys.every(k=>keys.has(k))),'Пустая опись или неверная ссылка в сверке.');
  return snapshot;
}
export const remaining=r=>r.qty===null?Number(!r.delivered):r.qty-r.delivered;
export function outstanding(lines){
  const result={lots:0,order:0};
  for(const r of lines)result[r.qty===null?'lots':'order']+=remaining(r);
  return result;
}
function validateSupply(s,i){
  const key=id(s.key),stock=s.stock===null?null:supplyRow(s.stock,'stock');
  const orders=list(s.orders,3000).map(r=>({...supplyRow(r,'order'),delivered:count(r.delivered)}));
  const kit=list(s.kit,1000).map(r=>({...supplyRow(r,'kit'),componentId:r.componentId==null?uid():id(r.componentId)}));
  distinct(kit.map(c=>c.componentId));
  requireThat((stock||orders.length)&&(!stock||stock.key===key)&&orders.every(r=>r.key===key&&remaining(r)>=0)&&
    kit.every(r=>stock&&r.parentKey===key),'Нарушена привязка поставок или комплекта.');
  requireThat(typeof s.uncounted==='boolean'&&(!s.uncounted||(stock?.qty===null&&i.stock===0)),'Проверьте фактический остаток.');
  const tracked=outstanding(orders);
  requireThat(i.order>=tracked.order&&i.lots>=tracked.lots,'Поступление оформляется кнопкой «Принять».');
  requireThat([stock,...orders].every(r=>!r?.unit||r.unit===i.unit),'Нельзя изменить единицу импортированной строки.');
  return {key,asOf:date(s.asOf),source:text(s.source,600,true),stock,orders,kit,uncounted:s.uncounted};
}
function validateInventory(inv,items){
  requireThat(inv,'Нет сведений о снимке.');
  const keys=list(inv.keys,6000).map(id),processed=list(inv.processed,6000).map(id),review=questions(inv.review);
  const known=distinct(keys);distinct(processed);
  requireThat(processed.every(k=>known.has(k))&&review.every(r=>r.relatedKeys.every(k=>known.has(k))),'Неизвестный ключ сверки.');
  const supplies=items.map(i=>i.supply).filter(Boolean);
  distinct(supplies.map(s=>s.key));
  distinct(supplies.flatMap(s=>s.orders.map(r=>r.lineKey)));
  return {asOf:date(inv.asOf),source:text(inv.source,600,true),keys,processed,review};
}

const fold=x=>x.toLowerCase().replace(/[^a-zа-яё0-9]+/gu,' ').trim();
const tokens=x=>fold(x).split(' ');
function candidates(data,row){
  const name=fold(row.name);
  return data.items.filter(i=>{
    if(i.supply||i.kind!==row.roleHint&&i.kind!=='part')return false;
    let label=fold(i.label);
    // Exact names or discrete model numbers, never a generic prefix of a variant.
    if(fold(i.name)===name)return true;
    if(row.legacyCandidate===i.id){
      const code=tokens(i.name).find(t=>/[a-z]/.test(t)&&/\d/.test(t)&&t.length>=4&&tokens(name).includes(t));
      if(code)label=code;
    }
    if(!/[a-z]/.test(label)||!/\d/.test(label)||label.length<4||!(' '+name+' ').includes(' '+label+' '))return false;
    const incompatible=tokens(i.name+' '+i.spec).some(t=>/\d/.test(t)&&!tokens(row.name+' '+(row.spec||'')).includes(t));
    if(incompatible)return false;
    const variants=tokens(name.replace(label,'')).filter(t=>/\d/.test(t));
    return !variants.length||variants.every(t=>tokens(i.name+' '+i.spec).includes(t));
  });
}
function reviewCount(snapshot,key){
  const numbers=[];
  for(const r of snapshot.review){
    if(r.relatedKeys.length!==1||r.relatedKeys[0]!==key)continue;
    const match=r.details.match(/возможны\s+ещ[её]\s+(один|два|две|три|четыре|\d+)\s+модул/iu);
    if(match)numbers.push(({один:1,два:2,две:2,три:3,четыре:4})[match[1].toLowerCase()]??Number(match[1]));
  }
  return numbers.length===1?count(numbers[0]):0;
}
// Match a later sheet only on unique component characteristics. The stored
// link itself is a UUID, so a reordered sheet cannot redirect a node.
function reconcileKit(previous,rows){
  const signature=r=>JSON.stringify([fold(r.name),fold(r.spec),r.unit]);
  return rows.map(r=>{
    const matches=previous.filter(old=>signature(old)===signature(r));
    const unique=matches.length===1&&rows.filter(other=>signature(other)===signature(r)).length===1;
    return {...r,componentId:unique?matches[0].componentId:uid()};
  });
}
function assignSupply(i,snapshot,entry){
  const {key,stock,orders}=entry;
  const old=i.supply,lines=orders.map(r=>{
    const prior=old?.orders.find(l=>l.lineKey===r.lineKey);
    return {...r,delivered:prior?.delivered||0};
  });
  const units=[stock,...orders].find(r=>r?.unit)?.unit;
  const unit=units||(!i.stock||stock?'уточнить':i.unit);
  const tracked=outstanding(lines);
  const check=reviewCount(snapshot,key);
  const extra={key,asOf:snapshot.asOf,source:snapshot.source,stock,orders:lines,
    kit:reconcileKit(old?.kit||[],snapshot.kitR3.filter(r=>r.parentKey===key)),uncounted:stock?.qty===null};
  // Stock is an absolute balance. Review questions never create available stock.
  Object.assign(i,{unit,stock:stock?stock.qty??0:i.stock,...tracked,
    check:check||((stock&&orders.length&&i.check===tracked.order)?0:i.check),
    auditLots:stock?0:i.auditLots,supply:extra});
  if(stock){
    i.price=stock.amountRUB;
    i.group=stock.group;
    if(!i.spec)i.spec=stock.spec;
  }
}
export function mergeInventory(original,snapshot,choices=new Map()){
  const data=structuredClone(original),{asOf,source,review}=snapshot;
  const prior=data.inventory;
  requireThat(!prior||prior.asOf<=asOf,'В базе есть более свежая опись.');
  const processed=new Set(prior?.asOf===asOf?prior.processed:[]);
  const groups=new Map(),claimed=new Set(),held=reserved(data);
  const mapped=new Map(),lineOwners=new Map();
  for(const i of data.items)if(i.supply){
    mapped.set(i.supply.key,i);
    for(const l of i.supply.orders)lineOwners.set(l.lineKey,i.supply.key);
  }
  for(const row of [...snapshot.stock,...snapshot.orders]){
    if(!groups.has(row.key))groups.set(row.key,{key:row.key,stock:null,orders:[]});
    const group=groups.get(row.key);
    if(row.lineKey){
      requireThat(!lineOwners.has(row.lineKey)||lineOwners.get(row.lineKey)===row.key,'Заказ уже связан с другой позицией.');
      group.orders.push(row);
    }else group.stock=row;
  }
  const keys=[...groups.keys()];
  if(prior?.asOf===asOf)requireThat(prior.source===source&&prior.keys.length===keys.length&&prior.keys.every(k=>groups.has(k)),'Другая опись за ту же дату. Проверьте источник и дату.');
  const result={added:0,matched:0,skipped:0,issues:[],next:null};
  const matches=new Map(),uses=new Map();
  for(const entry of groups.values()){
    const row=entry.stock||entry.orders[0];
    if(processed.has(row.key)||mapped.has(row.key))continue;
    const options=candidates(data,row);
    matches.set(row.key,options);
    for(const i of options)uses.set(i.id,(uses.get(i.id)||0)+1);
  }
  for(const entry of groups.values()){
    const {key,stock,orders}=entry,row=stock||orders[0];
    if(processed.has(key)){result.skipped++;continue}
    const options=matches.get(key)||[];
    const pick=choices.get(key);
    const ambiguity=options.length>1||options.some(i=>uses.get(i.id)>1);
    if(ambiguity&&!pick)result.issues.push({key,name:row.name,options,reason:'Выберите соответствие'});
    if(ambiguity&&!pick)continue;
    let i=mapped.get(key)||(pick?options.find(o=>o.id===pick):options[0]);
    requireThat(!pick||pick==='new'||i,'Неизвестная карточка.');
    if(i){
      requireThat(!claimed.has(i.id),'Карточка выбрана дважды.');
      const unit=stock?.unit||orders.find(r=>r.unit)?.unit;
      if((held.get(i.id)||0)>(stock?stock.qty??0:i.stock)||
        (unit&&unit!==i.unit&&i.unit!=='уточнить'&&(held.has(i.id)||i.stock&&!stock||i.supply))){
        result.issues.push({key,name:row.name,options:[],reason:'Конфликт единицы или резерва'});continue;
      }
      result.matched++;
    }else{
      i={id:uid(),kind:roles.has(row.roleHint)?row.roleHint:'part',name:row.name,label:row.name.slice(0,100),
        group:stock?.group||'Заказы',place:'',spec:'',stock:0,check:0,auditLots:0,price:null};
      data.items.push(i);result.added++;
    }
    claimed.add(i.id);
    assignSupply(i,snapshot,entry);
    processed.add(key);
  }
  if(result.added||result.matched){
    data.version=4;
    data.inventory={asOf,source,review,keys,processed:[...processed]};
    result.next=normalize(data);
  }
  return result;
}
