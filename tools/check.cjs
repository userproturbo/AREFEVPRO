const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),crypto=require('crypto');
const {createCanvas,ImageData}=require('@napi-rs/canvas');
(async()=>{
const source=fs.readFileSync('index.html','utf8');
const embedded=(id)=>source.split('id="'+id+'" type="application/octet-stream">')[1].split('</script>')[0];
assert(Buffer.from(source.split('data:audio/mpeg;base64,')[1].split('"')[0],'base64').equals(fs.readFileSync('assets/cinematic-02.mp3')));
assert.equal(source.includes('@@'),false);
const image=Buffer.from(embedded('artwork'),'base64');
const photo=createCanvas(1672,941);photo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(await require('sharp')(image).ensureAlpha().raw().toBuffer()),1672,941),0,0);
const canvas=createCanvas(1280,660),callbacks={},e={},multi={};
function stub(){let classes=new Set();return {style:{},classList:{add(n){classes.add(n)},remove(n){classes.delete(n)},toggle(n,on){if(on)classes.add(n);else classes.delete(n)},contains(n){return classes.has(n)}},addEventListener(key,cb){callbacks[key]=cb},setAttribute(n,v){this[n]=v},removeAttribute(n){delete this[n]},focus(){},click(){this.onclick()},querySelector(){return stub()},prepend(){}}}
const $=q=>e[q]??=stub();
e['#artwork']={textContent:embedded('artwork')};e['#frequency']={textContent:embedded('frequency')};
e.canvas=Object.assign(canvas,stub(),{getBoundingClientRect:()=>({x:0,y:60})});
e.main={clientWidth:1280,clientHeight:660};
e['h1 svg']={pauseAnimations(){this.paused=true},unpauseAnimations(){this.paused=false}};
const song=e['#song']={paused:true,currentTime:0,async play(){this.paused=false;this.onplay()},pause(){this.paused=true;this.onpause()}};
let tick,resize,mobile={matches:false,addEventListener(){}};
const env={document:{querySelector:$,querySelectorAll:s=>multi[s]??=Array.from({length:s==='use[href="#sq"]'?0:s==='article'?3:s==='nav button'?4:5},stub),createElement:q=>q==='canvas'?createCanvas(1,1):stub(),addEventListener(key,f){callbacks[key]=f},body:stub()},innerHeight:720,atob,matchMedia:q=>q.includes('aspect')?mobile:stub(),requestAnimationFrame:f=>{tick=f;return 1},ResizeObserver:class{observe(){}},window:{addEventListener(key,f){resize=f}},console,Math,Uint8Array,Float32Array,Image:class{constructor(){return photo}}};
vm.runInNewContext(source.split('<script>')[1].split('</script>')[0],env);photo.onload();
const hash=()=>crypto.createHash('sha256').update(canvas.data()).digest('hex');
let state=hash(),t=0;for(let i=0;i<54;i++)tick(t+=75);assert.notEqual(state,hash());
assert(song.paused);await e['#sound'].onclick();assert(!song.paused);assert.equal(e['#sound']['aria-pressed'],'true');song.currentTime=6.37;tick(t+=20);assert(multi['.meter i'][0].style.transform.startsWith('scaleY('));state=hash();
callbacks.pointermove({clientX:802,clientY:360});callbacks.pointerdown({clientX:802,clientY:360});tick(t+=20);assert.notEqual(state,hash());
callbacks.keydown({code:'KeyM'});assert(song.paused);callbacks.keydown({code:'KeyR'});tick(t+=50);
for(let i of [1,2,3]){multi['nav button'][i].onclick();assert.equal(e['#page'].hidden,false);assert.equal(multi.article[i-1].hidden,false);callbacks.keydown({key:'Escape'});assert.equal(e['#page'].hidden,true)}
state=hash();callbacks.keydown({code:'KeyP'});assert.equal(state,hash());assert(e['h1 svg'].paused);
tick(t+=50);assert.equal(state,hash());callbacks.keydown({code:'KeyP'});assert(!e['h1 svg'].paused);
for(let [w,h] of [[390,844],[320,568],[768,1024],[1180,820],[1920,1080],[2560,1080],[844,390]]){
 e.main.clientWidth=w;e.main.clientHeight=h-60;mobile.matches=w/h<=1.1;env.innerHeight=h;resize();tick(t+=50);assert.equal(canvas.width,w);assert.equal(canvas.height,h-60);
}e['#menu'].onclick();assert.equal(e['#menu']['aria-expanded'],'true');multi['nav button'][1].onclick();assert.equal(e['#menu']['aria-expanded'],'false');e['.brand'].onclick();assert.equal(e['#page'].hidden,true);
console.log('PASS: offline artwork + mp3, intro, play/pause events, frequency clock, pointer, touch, menu, keyboard and 7 sizes. DOM & audio mocked; actual canvas and animation JS.');
})().catch(err=>{console.error(err);process.exit(1)});
