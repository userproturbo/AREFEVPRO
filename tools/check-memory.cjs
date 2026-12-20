// Exercise the actual V5 projection in Canvas and compare it with a draw without the rear arc.
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),script=fs.readFileSync(path.join(root,'src/memory-orbit.js'),'utf8');
const geometry=Function(fs.readFileSync(path.join(root,'src/section-list.js'),'utf8')+';return sectionGeometry')();
(async()=>{
 const imgs={};for(const name of ['portrait','jump','ski','lake','sunset','turn','train','tent','flight','snow','moscow'])imgs[name]=await loadImage(path.join(root,'assets','memory-'+name+'.webp'));
 function make(source){const cv=createCanvas(1,1);const o=Function('document',source+';return createOrbit')({createElement:()=>createCanvas(1,1)})(cv,imgs);return {cv,o}}
 const a=make(script),b=make(script.replace('trail(false);for(const q of items)if(q.z<0)tile(q);',''));
 assert.equal(a.o.order.length,10);
 for(const [w,h] of [[1600,694],[390,294]]){
  const k=Math.min((w<=850?.996:.552)*w/1000,h/744),ox=w*(w<=850?.5:.716),oy=h/2-366*k;
  a.o.resize(w,h);b.o.resize(w,h);const hidden=new Set(),crossed=new Set(),visible=new Set();
  for(let i=0;i<60;i++){
   const angle=Math.PI*i/30,t=3+i*50/60,tiles=a.o.paint(t,angle);
   for(const q of tiles){
    assert(q.y+q.h/2+Math.abs(q.skew*q.w/2)<317);assert(Math.abs(q.x)+q.w/2<495);
    if(q.z<0&&Math.abs(q.x)<73){assert.notEqual(a.o.hit(ox+q.x*k,oy+q.y*k),q.name);hidden.add(q.name)}
    if(q.z>.99&&Math.abs(q.x)<1){for(const eye of [-66,66])assert(Math.abs(eye-q.x)<q.w/2&&Math.abs(235-q.y-(eye-q.x)*q.skew)<q.h/2);crossed.add(q.name)}
    if(q.z>.6){assert.equal(a.o.hit(ox+q.x*k,oy+q.y*k),q.name);visible.add(q.name)}
   }
   if(i%3===0){b.o.paint(t,angle);for(const [x,y,ww,hh] of [[-128,84,252,239],[-177,175,353,128],[-156,430,312,158]]){const read=obj=>Buffer.from(obj.cv.getContext('2d').getImageData(ox+x*k,oy+y*k,ww*k,hh*k).data);assert(read(a).equals(read(b)),'rear leaking through head or neck '+i)}}
  }
  assert.equal(hidden.size,10);assert.equal(crossed.size,10);assert.equal(visible.size,10);console.log('PASS',w,'60 poses; 10/10 photos cross both eyes, hidden photos excluded from hits; 20 pixel comparisons against render with no rear arc');
 }
 for(const [w,h] of [[320,568],[390,844],[768,1024],[850,900],[851,900],[1366,768],[1600,758],[2048,970]])for(const memory of [false,true]){const L=geometry(w,h-(w<851?58:Math.max(60,w*.0398)),memory);if(!L.phone)assert(L.view<=L.usable+.01);if(w===1600)assert.equal(L.n,3)}
 console.log('PASS split layouts at eight widths, three complete rows at 1600×758');
})().catch(error=>{console.error(error);process.exit(1)});
