const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),crypto=require('crypto');
const {createCanvas,ImageData}=require('@napi-rs/canvas');
(async()=>{
const source=fs.readFileSync('index.html','utf8');
const scene=fs.readFileSync('src/scene.js','utf8').trim();
assert(source.includes(scene));
assert.doesNotMatch(scene,/ЦИФРОВАЯ|ЦИФРОВОЙ|function\s+(?:glyph|title)\s*\(|const\s+letters\s*=|\b(?:memoryField|binaryScene)\b/i);
const embedded=(id)=>source.split('id="'+id+'" type="application/octet-stream">')[1].split('</script>')[0];
assert(Buffer.from(source.split('data:audio/mpeg;base64,')[1].split('"')[0],'base64').equals(fs.readFileSync('assets/cinematic-02.mp3')));
assert.equal(source.includes('@@'),false);
assert.equal(source.split('data:audio/mpeg;base64,').length,2);
assert(!source.includes('id="memory-editor-code"'));
assert(!source.includes('arefevpro.journal.local.v1'));
assert(!source.includes('id="memory-new-post"'));
assert(!source.includes('function createMemoryBook'));
assert(!source.includes('id="memory-turn"'));
assert.equal(source.split('id="frequency"').length,2);
assert(Buffer.from(embedded('frequency'),'base64').equals(fs.readFileSync('assets/pulse.bin')));
assert(Buffer.from(embedded('hand-image'),'base64').equals(fs.readFileSync('assets/hand.png')));
const image=Buffer.from(embedded('artwork'),'base64');
const photo=createCanvas(1672,941);photo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(await require('sharp')(image).ensureAlpha().raw().toBuffer()),1672,941),0,0);
const canvas=createCanvas(1280,660),callbacks={},e={},multi={};
function stub(){let classes=new Set();return {style:{},classList:{add(n){classes.add(n)},remove(n){classes.delete(n)},toggle(n,on){if(on)classes.add(n);else classes.delete(n)},contains(n){return classes.has(n)}},addEventListener(key,cb){callbacks[key]=cb},setAttribute(n,v){this[n]=v},removeAttribute(n){delete this[n]},focus(){},click(){this.onclick()},querySelector(){return stub()},prepend(){}}}
const $=q=>e[q]??=stub();
e['#artwork']={textContent:embedded('artwork')};e['#frequency']={textContent:embedded('frequency')};
e['#portrait-canvas']=Object.assign(canvas,stub(),{getBoundingClientRect:()=>({x:0,y:60})});
e.main={clientWidth:1280,clientHeight:660};
const song=e['#song']={paused:true,currentTime:0,async play(){this.paused=false;this.onplay()},pause(){this.paused=true;this.onpause()}};
let location={hash:'',href:'file:///index.html'};
const history={pushState(state,title,url){this.state=state;location.href=url;location.hash=url.includes('#')?'#'+url.split('#')[1]:''},replaceState(state,title,url){this.pushState(state,title,url)}};
const projects={showCatalog(){$('#projects').hidden=false},showDetail(){},hide(){$('#projects').hidden=true},setPaused(){},getState(){return {}},closeSearch(){return false},has(){return false}};
const journal={showFeed(){$('#journal').hidden=false},showEntry(){},hide(){$('#journal').hidden=true},setPaused(){},getState(){return {}},closeTop(){return false},handleKey(){return false},toggleSoundWhileVideo(){return false},backgroundMusicIntent(){return null}};
let tick,resize,mobile={matches:false,addEventListener(){}};
const env={document:{querySelector:$,querySelectorAll:s=>multi[s]??=Array.from({length:s==='article'?3:s==='nav button'?4:5},stub),createElement:q=>q==='canvas'?createCanvas(1,1):stub(),addEventListener(key,f){callbacks[key]=f},body:stub()},innerHeight:720,atob,matchMedia:q=>q.includes('aspect')?mobile:stub(),requestAnimationFrame:f=>{tick=f;return 1},ResizeObserver:class{observe(){}},window:{addEventListener(key,f){if(key==='resize')resize=f}},location,history,createProjects:()=>projects,createJournal:()=>journal,console,Math,Uint8Array,Float32Array,Image:class{constructor(){return photo}}};
vm.runInNewContext(source.split('<script>')[1].split('</script>')[0],env);photo.onload();
const hash=()=>crypto.createHash('sha256').update(canvas.data()).digest('hex');
let state=hash(),t=0;for(let i=0;i<54;i++)tick(t+=75);assert.notEqual(state,hash());
assert(song.paused);await e['#sound'].onclick();assert(!song.paused);assert.equal(e['#sound']['aria-pressed'],'true');song.currentTime=6.37;tick(t+=20);assert(multi['.meter i'][0].style.transform.startsWith('scaleY('));state=hash();
callbacks.pointermove({clientX:802,clientY:360});callbacks.pointerdown({clientX:802,clientY:360});tick(t+=20);assert.notEqual(state,hash());
callbacks.keydown({code:'KeyM'});assert(song.paused);callbacks.keydown({code:'KeyR'});tick(t+=50);
for(let i of [1,2,3]){multi['nav button'][i].onclick();assert.equal(i===1?e['#projects'].hidden:i===2?e['#journal'].hidden:e['#page'].hidden,false);if(i===3)assert.equal(e['#about'].hidden,false);callbacks.keydown({key:'Escape'});assert.equal(e['#page'].hidden,true);assert.equal(e['#projects'].hidden,true);assert.equal(e['#journal'].hidden,true)}
state=hash();callbacks.keydown({code:'KeyP'});assert.equal(state,hash());assert(env.document.body.classList.contains('paused'));
tick(t+=50);assert.equal(state,hash());callbacks.keydown({code:'KeyP'});assert(!env.document.body.classList.contains('paused'));
for(let [w,h] of [[390,844],[320,568],[768,1024],[1180,820],[1920,1080],[2560,1080],[844,390]]){
 e.main.clientWidth=w;e.main.clientHeight=h-60;mobile.matches=w/h<=1.1;env.innerHeight=h;resize();tick(t+=50);assert.equal(canvas.width,w);assert.equal(canvas.height,h-60);
}e['#menu'].onclick();assert.equal(e['#menu']['aria-expanded'],'true');multi['nav button'][1].onclick();assert.equal(e['#menu']['aria-expanded'],'false');e['.brand'].onclick();assert.equal(e['#page'].hidden,true);
console.log('PASS: offline artwork + mp3, intro, play/pause events, frequency clock, pointer, touch, menu, keyboard and 7 sizes. DOM & audio mocked; actual canvas and animation JS.');
})().catch(err=>{console.error(err);process.exit(1)});
