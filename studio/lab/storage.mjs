import {empty,normalize} from './model.mjs';

export const dbName='arefevpro.studio.lab';
export function openDatabase(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(dbName,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('workspace');
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('Закройте старые вкладки Лаборатории.'));
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>db.close();
      resolve(db);
    };
  });
}

// Read, compare and replace a single snapshot under the same IDB write lock.
function transact(db,next,expected){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('workspace',next?'readwrite':'readonly');
    const store=tx.objectStore('workspace');
    let record,error;
    tx.oncomplete=()=>resolve(record);
    tx.onabort=()=>reject(error||tx.error||new Error('Транзакция отменена.'));
    const get=store.get('state');
    get.onsuccess=()=>{
      try{
        record=get.result??{revision:0,data:empty()};
        if(!Number.isSafeInteger(record.revision)||record.revision<0||record.revision>=Number.MAX_SAFE_INTEGER)throw Error('Повреждена ревизия.');
        if(next){
          if(expected!==record.revision)throw Error('Другая вкладка сохранила изменения. Скачайте свою копию и обновите страницу.');
          // Keep the original, unconverted workspace in the same transaction.
          if(get.result&&get.result.data.version<4)store.add(get.result.data,'before-v4');
          record={revision:expected+1,data:normalize(next)};
          store.put(record,'state');
        }else record.data=normalize(record.data);
      }catch(e){error=e;tx.abort()}
    };
  });
}
export const read=db=>transact(db);
export const write=(db,data,revision)=>transact(db,data,revision);

export function workspace(notify){
  let db,revision=0,data=empty(),dirty=false,saving=false,error=null,importing=false,pending;
  const status=()=>notify({dirty,saving:saving||importing,error,revision});
  async function load(){
    db=await openDatabase();
    const record=await read(db);
    revision=record.revision;
    data=record.data;
  }
  async function flush(){
    if(saving||importing||!dirty)return;
    saving=true;
    try{
      while(dirty){
        const snapshot=data;
        const result=await write(db,snapshot,revision);
        revision=result.revision;
        dirty=snapshot!==data;
      }
    }catch(e){error=e}
    finally{saving=false;status()}
  }
  return {
    get value(){return data},
    get revision(){return revision},
    get dirty(){return dirty||importing},
    async start(){
      try{await load()}catch(e){error=e;db=null}
      status();
    },
    update(mutator){
      if(importing)throw Error('Дождитесь завершения импорта.');
      const next=structuredClone(data);
      mutator(next);
      data=normalize(next);dirty=true;status();
      if(!error&&!saving)pending=flush();
    },
    async retry(){
      if(!db)throw Error('Нет доступа к базе. Скачайте JSON и откройте страницу заново.');
      error=null;
      await (pending=flush());
    },
    async previous(){
      return new Promise((resolve,reject)=>{
        const get=db.transaction('workspace').objectStore('workspace').get('before-v4');
        get.onsuccess=()=>resolve(get.result);
        get.onerror=()=>reject(get.error);
      });
    },
    // Reservation changes become visible only after a successful IDB commit.
    async atomic(mutator){
      const base=data;
      if(saving)await pending;
      if(base!==data||dirty||error||importing)throw Error('Сначала сохраните изменения и повторите действие.');
      const next=structuredClone(data);
      mutator(next);
      normalize(next);
      try{await this.replace(next)}
      catch(e){error=e;status();throw e}
    },
    async refresh(){
      if(!db||dirty||saving||importing||error)throw Error('Перед обновлением сохраните текущую версию.');
      const record=await read(db);
      if(dirty||saving||importing||error)throw Error('Данные меняются. Откройте сводку заново.');
      if(record.revision===revision)return false;
      revision=record.revision;
      data=record.data;
      status();
      return true;
    },
    async replace(next){
      if(dirty||saving||importing||error)throw Error('Перед заменой сохраните текущую версию.');
      importing=true;status();
      try{
        const result=await write(db,next,revision);
        revision=result.revision;
        data=result.data;
      }finally{importing=false;status()}
    }
  };
}
