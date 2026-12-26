'use strict';
const path=require('node:path');
const createDevServer=require('./dev.cjs');
const {configuration,buildStudio}=require('./studio-build.cjs');
const defaultRoot=path.resolve(__dirname,'..');
function listen(server,port){
 return new Promise((resolve,reject)=>{
  const failed=error=>{server.removeListener('listening',started);error.port=port;reject(error)};
  const started=()=>{server.removeListener('error',failed);if(server.initialError)reject(server.initialError);else resolve(server.address().port)};
  server.once('error',failed);server.once('listening',started);server.listen(port,'127.0.0.1');
 });
}
async function startCombined(root=defaultRoot,{sitePort=3004,studioPort=3005,apiProxy=null}={}){
 const local={config:null,apiProxy};
 const site=createDevServer(root,{local}),author=createDevServer(root,{journalEditor:true,local});
 const close=()=>Promise.all([site.shutdown(),author.shutdown()]);
 try{
  const siteBound=await listen(site,sitePort),authorBound=await listen(author,studioPort);
  local.config=configuration(root,{sitePort:siteBound,studioPort:authorBound});
  // Check Studio before announcing both addresses; never write the public reader from the author server.
  buildStudio(root,{config:apiProxy?{...local.config,notesMode:"database"}:local.config,write:false});
  return {site,author,config:local.config,close};
 }catch(error){await close();throw error}
}
module.exports={startCombined};
if(require.main===module){
 function port(flag,fallback){const i=process.argv.indexOf(flag);if(i<0)return fallback;const value=Number(process.argv[i+1]);if(!Number.isInteger(value)||value<1||value>65535)throw Error('Некорректный порт '+flag);return value}
 const sitePort=port('--site-port',3004),studioPort=port('--studio-port',3005);let app,stopping=false;
 async function stop(){stopping=true;await app?.close()}
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
 startCombined(defaultRoot,{sitePort,studioPort}).then(async result=>{
  app=result;if(stopping){await stop();return}
  console.log(`Сайт     ${app.config.site}/`);console.log(`Studio   ${app.config.author}/studio/`);
  console.log(`Проект   ${app.config.author}/#projects/arefevpro`);console.log(`Журнал   ${app.config.author}/#journal`);
  if(studioPort!==3005)console.log('Внимание: другой порт авторского режима использует отдельное хранилище браузера.');
  console.log('Ctrl+C — остановить оба сервера.');
 }).catch(error=>{console.error(error.code==='EADDRINUSE'?`Порт 127.0.0.1:${error.port} уже занят. Чужой процесс оставлен запущенным. Укажите --site-port и --studio-port явно.`:error.message);process.exitCode=1});
}
