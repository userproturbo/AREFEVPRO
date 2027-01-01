'use strict';
const fs=require('node:fs');
const path=require('node:path');
const defaultRoot=path.resolve(__dirname,'..');
const read=(root,name)=>fs.readFileSync(path.join(root,name),'utf8');
const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
function publicCatalog(root){
 const content=JSON.parse(read(root,'src/project-content.json'));
 return JSON.parse(read(root,'src/projects-data.json')).map(project=>project.id==='arefevpro'?{...project,title:content.name,status:content.status,summary:content.summary,description:content.lead}:project);
}
function configuration(root,{sitePort=3004,studioPort=3005}={}){
 const catalog=publicCatalog(root),entries=JSON.parse(read(root,'src/memory-examples.json'));
 return {site:`http://127.0.0.1:${sitePort}`,author:`http://127.0.0.1:${studioPort}`,routes:['','#projects','#journal','#about',...catalog.map(p=>'#projects/'+p.id),...entries.map(p=>'#journal/'+p.id)]};
}
function buildStudio(root=defaultRoot,{config=configuration(root),write=true,withLab=false}={}){
 const readFile=name=>read(root,name);
 const coverOrder=['arefevpro','balancing-robot','ropescan'];
 const catalog=publicCatalog(root);
 const ordered=[...coverOrder.map(id=>catalog.find(p=>p.id===id)).filter(Boolean),...catalog.filter(p=>!coverOrder.includes(p.id))];
 const cards=ordered.map((p,i)=>`<button data-project="${escape(p.id)}"${i>=3?' hidden':''}><img src="data:image/webp;base64,${fs.readFileSync(path.join(root,'assets',p.cover)).toString('base64')}" alt=""><strong>${escape(p.title)}</strong></button>`).join('\n   ');
 const extraLink=withLab&&!write ? '<a href="/studio/lab/" target="_blank" rel="noopener"><i data-icon="flask"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 3h8m-6 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8m-6 3h.1m3 1h.1"/></svg></i>Лаборатория</a>' : '';
 const tags={extraLink,styles:readFile('studio/styles.css'),face:'data:image/png;base64,'+fs.readFileSync(path.join(root,'studio/assets/face.png')).toString('base64'),cards,config:json(config),catalog:json(ordered.map(({id,title,status,summary,description})=>({id,title,status,summary,description}))),site:escape(config.site+'/'),navigation:readFile('studio/navigation.js'),scene:readFile('studio/scene.js'),notes:config.notesMode==='database'?readFile('studio/notes-client.js'):'',ui:readFile('studio/ui.js')};
 const html=readFile('studio/base.html').replace(/@@(\w+)@@/g,(_,key)=>{if(!Object.hasOwn(tags,key))throw Error('Unknown Studio template tag: '+key);return tags[key]});
 if(write){const output=path.join(root,'dist','studio');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'index.html'),html)}
 return html;
}
module.exports={buildStudio,configuration};
if(require.main===module)buildStudio();
