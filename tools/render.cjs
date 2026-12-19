const {createCanvas,loadImage}=require('@napi-rs/canvas'),fs=require('fs'),vm=require('vm');
let [W,H,mode]=process.argv.slice(2); W=+W;H=+H;
const mobile=W/H<=1.1,bar=W<=850?58:Math.max(60,W*.0398);
const scene=createCanvas(W,H-bar|0),paper=createCanvas(W,H),g=paper.getContext('2d');
const stub=()=>({style:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},addEventListener(){},setAttribute(){},removeAttribute(){},focus(){},querySelector(){return stub()},prepend(){}});
const el={'canvas':Object.assign(scene,stub()),'main':{clientWidth:W,clientHeight:H-bar|0},'#frequency':{textContent:fs.readFileSync('assets/pulse.bin').toString('base64')},'#artwork':{textContent:''},'#song':{currentTime:0,paused:false},'#sound':stub()};
const $=q=>el[q]??=stub();
const env={document:{querySelector:$,querySelectorAll:s=>s==='.meter i'?Array.from({length:5},stub):[],createElement:q=>q==='canvas'?createCanvas(1,1):stub(),addEventListener(){},body:stub()},innerHeight:H,atob,matchMedia:q=>({matches:q.includes('aspect')&&mobile,addEventListener(){}}),requestAnimationFrame:()=>1,ResizeObserver:class{observe(){}},window:{addEventListener(){}},console,Math,Uint8Array,Float32Array};
async function svg(code,w,h){
 code=code.replace('viewBox=', 'width="'+w+'" height="'+h+'" viewBox=').replaceAll('<use href=', '<use xlink:href=').replace('xmlns=','xmlns:xlink="http://www.w3.org/1999/xlink" xmlns=');
 return loadImage(Buffer.from(code));
}
(async()=>{
const photo=createCanvas(1672,941);photo.getContext('2d').putImageData(new (require('@napi-rs/canvas').ImageData)(new Uint8ClampedArray(await require('sharp')('assets/portrait.png').ensureAlpha().raw().toBuffer()),1672,941),0,0);
env.Image=class{constructor(){return photo}};
const js=fs.readFileSync('src/scene.js','utf8').split('art.onload=')[0]+'prepare();this.frame=(time,delta,audio)=>{age=time-delta;t=time-delta;song.paused=!audio;song.currentTime=time;draw(delta);return [points.length,bass,mid,high]};this.hover=point;this.touch=e=>rings.push({x:e.x,y:e.y,born:t});this.controls={go,sound,menu,pause,replay};})();';
vm.runInNewContext(js,env);
const title=await svg(fs.readFileSync('src/title.svg','utf8'),1520,680);
const logo=await loadImage(fs.readFileSync('assets/AREFEVPRO.svg'));
function render(t,audio){
 let test=env.frame(t,1/30,audio);
 g.imageSmoothingQuality="high";g.fillStyle='#010717';g.fillRect(0,0,W,H);g.drawImage(scene,0,H-scene.height);
 let tw=mobile?Math.min(.84*W,H*.70):W*(W/H<1.5?.43:.4546),th=tw*340/760;
 let x=mobile?(W-tw)/2:W*.0155,y=mobile?bar+(H-bar)*.04:bar+(H-bar)*.415-th/2;
 g.globalAlpha=Math.max(0,Math.min(1,(t-.39)*1.23));g.drawImage(title,x,y,tw,th);g.globalAlpha=1;
 const time=(t%5)/2.4;
 if(time<1){
  let sx=x+tw*(94+time*452)/760,sy=y+th*65/340;const aura=g.createRadialGradient(sx,sy,0,sx,sy,10);aura.addColorStop(0,'white');aura.addColorStop(.21,'#77caff');aura.addColorStop(1,'#1561ff00');g.fillStyle=aura;g.fillRect(sx-11,sy-11,22,22)
 }
 let logoW=Math.max(145,W*.152);g.drawImage(logo,.0415*W,(bar-logoW*.129)*.5,logoW,logoW*.129);
 g.fillStyle='#455167';g.fillRect(W*.024,bar-1,W*.952,1);
 let font=Math.max(15,Math.round(W*.012));g.textBaseline='middle';g.font=font+'px "Liberation Sans"';
 if(W>850){
 let nav=['Главная','Проекты','Журнал','Обо мне'],widths=nav.map(s=>g.measureText(s).width),start=(W-widths.reduce((a,b)=>a+b)-W*.0345*3)/2;
 for(let i=0;i<4;i++){g.fillStyle='#f6f7ff';g.fillText(nav[i],start,bar*.5);if(!i){g.fillStyle='#2455ff';g.fillRect(start,bar*.87,widths[i],3)}start+=widths[i]+W*.0345}
 }else{g.fillStyle='#fff';[25,32].forEach(y=>g.fillRect(W-45,y,25,1.5))}
 let label=audio?'Выключить звук':'Включить звук';g.fillStyle='#f6f7ff';g.font=(font-1)+'px "Liberation Sans"';
 let right=W*.959-g.measureText(label).width;
 if(W>590)g.fillText(label,right,bar*.5);else right=W-60;
 for(let i=0;i<5;i++){g.fillStyle=audio?'#5eaaff':'#316aff';let a=audio?.22+.78*test[i%3+1]:[.4,.62,1,.62,.4][i];g.fillRect(right-W*.011-26+i*5.7,bar*.5-a*13,2,a*26)}
 return test
}
if(mode==='video'){
 for(let i=0;i<360;i++){render(i/30,true);if(!process.stdout.write(paper.data()))await new Promise(r=>process.stdout.once('drain',r))}
}else{
 console.log(render(4,false));fs.writeFileSync(W+'.png',paper.toBuffer('image/png'));
 for(let i=0;i<9;i++)render(6+i/30,true);
 console.log(render(6.31,true));fs.writeFileSync(W+'a.png',paper.toBuffer('image/png'));
}
})().catch(err=>{console.error(err);process.exit(1)});
