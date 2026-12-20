'use strict';
/* AREFEVPRO — digital palm. One scene, one animation clock. */
function createDigitalHand(canvas,{image,bands,audio,initialPaused=false}) {
const g=canvas.getContext('2d',{alpha:false}),img=new Image();
const {sin,cos,min,max,hypot,floor,abs,PI,sqrt,exp,pow}=Math,tau=2*PI;
const sat=x=>min(1,max(0,x)),mix=(a,b,k)=>a+(b-a)*k;
function ease(a,b,x){const k=sat((x-a)/(b-a));return k*k*(3-2*k)}
let seed=219;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(a,b)=>a+(b-a)*rnd();
function layer(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function gradient(c,x,y,u,v,colors){
 const a=c.createLinearGradient(x,y,u,v);colors.forEach((s,i)=>a.addColorStop(i/(colors.length-1),s));return a
}
function sprite(rgb){
 const c=layer(128),p=c.getContext('2d'),a=p.createRadialGradient(64,64,0,64,64,64);
 for(const [j,l] of [[0,1],[.06,.88],[.19,.47],[.42,.19],[.71,.045],[1,0]])a.addColorStop(j,'rgba('+rgb+','+l+')');
 p.fillStyle=a;p.fillRect(0,0,128,128);return c
}
const blue=sprite('18,81,255'),cold=sprite('69,182,255'),ice=sprite('165,235,255'),indigo=sprite('58,23,255');
function bloom(x,y,d,a=1,s=blue,aspect=1){
 g.globalAlpha=sat(a);g.drawImage(s,x-d/2,y-d*aspect/2,d,d*aspect)
}
function line(ctx,pts,color,width=1,fill=false){
 ctx.beginPath();ctx.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);
 if(fill){ctx.closePath();ctx.fillStyle=color;ctx.fill()}
 else{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
}
function spot(ctx,x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()}
const particles=[],digits=[],stars=[],dust=[],links=[],ripples=[];
let w,h,scale,ratio,ox,oy,left,right,top,bottom,phone,chipSize,chipX,chipY,t=0,dt=0,prev=null,raf=0,paused=initialPaused,ready=false,active=true,disposed=false;
let bass=0,mid=0,high=0,px=-500,py=-500,hit=-10,lean=0,tilt=0;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const handX=55,handY=32,handScale=1545/1672;
let compact=false,hasFrame=false;
function prepare(){
 const c=layer(img.width,img.height),p=c.getContext('2d',{willReadFrequently:true});p.drawImage(img,0,0);
 const map=p.getImageData(0,0,c.width,c.height).data;
 for(let i=0;i<59000;i++){
  const u=floor(rnd()*c.width),v=floor(range(320,890)),idx=(v*c.width+u)*4,b=map[idx+2];
  if(b<28||rnd()>b/220+.22)continue;
  const x=handX+u*handScale,y=handY+v*handScale,phase=rnd()*tau;
  const dur=range(.9,1.8);
  const a={x,y,phase,d:range(.8,2.6),b:b/255,delay:range(0,.37)+.23*(1-x/1600),dur,
    dx:range(-490,680),dy:range(-610,390),z:rnd()};
  particles.push(a);
  if(digits.length<68 && b>65 && u<1600 && v>380 && v<785 && digits.every(k=>hypot(k.x-x,k.y-y)>60))
    digits.push({...a,s:range(10,21),r:range(.6,1.7)});
 }
 for(let i=0;i<1020;i++)stars.push([range(-650,2250),range(-1350,2100),rnd(),tau*rnd()]);
 for(let i=0;i<425;i++)dust.push({p:rnd(),a:rnd()*tau,r:rnd(),s:range(.32,.83),d:range(.55,2.45)});
}
function size(){
 const rect=canvas.getBoundingClientRect();
 if(!active||!rect.width||!rect.height)return;
 const nextRatio=min(2,window.devicePixelRatio||1,sqrt(2880000/(rect.width*rect.height)));
 if(w===rect.width&&h===rect.height&&ratio===nextRatio){if(ready&&!hasFrame)paint();return}
 w=rect.width;h=rect.height;ratio=nextRatio;
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 compact=w<=850;
 phone=compact?.34:Math.max(0,Math.min(.46,(1.8-w/h)*.64));
 scale=compact?min(w/1460,h/890):min(w*.572/1495,h/(886+110*phone));
 ox=compact?w*.5-755*scale:w*.429;
 oy=h*.5-(451-76*phone)*scale;
 left=-ox/scale;right=(w-ox)/scale;top=-oy/scale;bottom=(h-oy)/scale;
 chipSize=.94+.15*phone;
 if(ready)paint();
}
function music(){
 if(!bands||!audio)return;
 const p=audio.currentTime*30,k=min(bands.length-6,floor(p)*3);
 const f=i=>audio.paused?0:mix(bands[k+i],bands[k+i+3],p%1)/255;
 const z=1-exp(-dt*13);
 bass=mix(bass,f(0),z);mid=mix(mid,f(1),z);high=mix(high,f(2),z);
}
function background(){
 g.globalAlpha=1;g.globalCompositeOperation='source-over';g.fillStyle='#010514';g.fillRect(left-1,top-1,right-left+2,bottom-top+2);
 g.globalCompositeOperation='lighter';
 bloom(800,550,1720,.19,blue,.72);bloom(chipX,chipY,1210,.22+.08*bass);
 bloom(1500,410,1310,.18,indigo);bloom(190,540,900,.09,blue);
 g.fillStyle='#8ccaff';
 for(const [u,v,z,a] of stars){
  const y=v-18*sin(t*.17+a);if(u<left||u>right||y<top||y>bottom)continue;
  g.globalAlpha=(.15+.6*z)*(.64+.36*sin(a+t*z));g.fillRect(u,y,1.9*z+.6,1.9*z+.6)
 }
}
// Layered waves have independently moving crests, luminous filaments and dot rows.
function flow(rear){
 const start=rear?975:left-60,end=right+60,span=end-start;
 const speed=rear?1.12:.84;
 const basis=rear?260:min(bottom-60,824+phone*165);
 const grad=gradient(g,start,0,end,0,rear?['#0041ff00','#167aff','#4098ff','#431bff','#719dff']:['#104cff','#73d8ff','#1c60ff','#4928ff','#4eacff','#1266ff']);
 const length=rear?10:8;
 for(let j=0;j<length;j++){
  const f=j/(length-1),a=t*speed+f*2.7;
  const off=(x)=>rear?
    basis+155-282*(x-start)/span+85*sin(x*.009+a)+f*94+phone*90+58*sin(.022*x-a*.61+f*1.1):
    basis-41+f*60+(bottom-34-basis)*ease(480,-150,x)+59*sin(x*.0049-a*.69+1.3)+30*sin(x*.0098+t*.91-f*2.2)+12*sin(x*.014+t*.98-j*.21);
  const amp=(rear?1.12:1.04)*(1+.19*bass);
  g.lineCap='round';g.beginPath();g.moveTo(start,off(start));
  for(let x=start;x<end;x+=7)g.lineTo(x,off(x));
  g.strokeStyle=grad;
  for(let k=0;k<3;k++){
   g.lineWidth=[20,5,1.1][k];g.globalAlpha=sat([.035,.13,.61][k]*amp);g.stroke()
  }
  g.fillStyle=grad;
  for(let x=start+(t*(27+j)+f*7)%7;x<end;x+=7){
   const y=off(x),z=sin(x*.012-t*1.35+j),d=1.23+.72*z;
   g.globalAlpha=.73*amp;g.fillRect(x,y,d+.3,d+.3);
   if(j%2===0){
    for(let n=1;n<7;n++){
     g.globalAlpha=(7-n)*.061*amp;
     g.fillRect(x,y+n*(5+4*z)*(j%4?1:-1)+sin(x*.104+n+t)*n*.6,1.6,1.6)
    }
   }
  }
  const x=start+span*((t*(.105+j*.006)+f*.79)%1);
  bloom(x,off(x),143,.9,blue,.36);bloom(x,off(x),27,.9,ice,.29);
 }
}
function palm(){
 const assembled=ease(.69,2.02,t),brightness=.89+.06*sin(t*1.34)+bass*.075;
 g.globalCompositeOperation='lighter';
 // The original palm stays rigid. The moving point cloud is sampled from its light field.
 if(assembled>0){
  g.globalAlpha=sat(assembled*brightness);
  g.drawImage(img,handX,handY,img.width*handScale,img.height*handScale);
 }
 const hover=sat(1-(t-hit)*.7),tw=sin(t*.72)*680+860;
 for(let i=0;i<particles.length;i++){
  const a=particles[i],moving=t<a.delay+a.dur;
  if(!moving&&i%5!==0)continue;
  let x=a.x,y=a.y,r=a.d,alpha;
  if(moving){
   const u=sat((t-a.delay)/a.dur),k=pow(1-u,2.7);
   const v=a.phase+2.9*k;
   x+=k*(a.dx+145*sin(v));y+=k*(a.dy+126*cos(v));
   alpha=(.2+.67*u)*(.4+a.b*.6)*min(1,.21+t*3);
   r*=.7+.61*u;
  }else{
   const z=.5+.5*sin(t*(1.9+a.z*2)+a.phase);
   alpha=(.14+.49*z*z+high*.18)*a.b;
   x+=2.9*sin(a.phase+1.1*t);y+=3.1*cos(a.phase+1.27*t);
   if(abs(tw-x)<44)alpha+=.22*(1-abs(tw-x)/44)
  }
  if(hover>0){
   const dx=x-px,dy=y-py,dd=dx*dx+dy*dy;
   if(dd<35000){const k=hover*(1-dd/35000);x+=dx*k*.61;y+=dy*k*.61;alpha+=.7*k;r+=k*1.55}
  }
  g.fillStyle=i%4?'#2383ff':'#a0e9ff';g.globalAlpha=sat(alpha);
  g.fillRect(x,y,r,r);
  if(i%71===0)bloom(x,y,18,alpha*.6,cold);
 }
 const lit=assembled*(.5+.18*sin(t*2.14)+bass*.35);
 bloom(720,580,545,lit*.64,blue,.44);bloom(730,588,224,lit*.57,cold,.22);
 g.fillStyle='#95ceff';g.textAlign='center';
 for(const a of digits){
  const u=t*a.r+a.phase;
  g.globalAlpha=assembled*(.36+.59*pow(sin(u),2));
  g.font=(a.s+phone*10)+'px monospace';
  g.fillText(String(floor(u*.67)%2),a.x+16*sin(u*.4),a.y-17*cos(u*.78))
 }
}
// Orthographic 3D package, with an etched surface texture and individual gull-wing leads.
function silicon(){
 const c=layer(1024),p=c.getContext('2d');p.translate(512,512);p.scale(1024/300,1024/300);
 p.fillStyle=gradient(p,-130,-128,130,128,['#0d4f93','#031438','#052259','#010d28','#135bb9']);p.fillRect(-150,-150,300,300);
 for(let i=0;i<11000;i++){p.fillStyle=i%2?'#67b9ff31':'#a3dfff18';p.fillRect(range(-150,150),range(-150,150),.6,.6)}
 for(const k of [148,144,139,133,54,49,44]){
  p.lineWidth=k===148?2:.85;p.strokeStyle=k===148?'#c3eeff':k===49?'#65f2ff':'#247df0';p.strokeRect(-k,-k,k*2,k*2)
 }
 for(let side=0;side<4;side++){
  for(let j=-7;j<=7;j++){
   const x=j*16,dx=j*6.4,y=-126+rnd()*17;
   const path=[[x,y],[x,y+8],[dx,-62-abs(j)*1.5],[dx,-51]];
   const m=side*PI/2;
   links.push({path:path.map(([u,v])=>[cos(m)*u-sin(m)*v,cos(m)*v+sin(m)*u]),a:rnd()*tau});
   line(p,path,'#0c60ef',3.5);line(p,path,j%3===0?'#abfcff':'#4aa3ff',1.25);
   spot(p,x,y,3,'#309aff');spot(p,x,y,1.45,'#d9fbff');
   line(p,[[x-4,-141],[x-4,y-8]],'#3a73c8',.8);
   p.fillStyle='#82caff';p.fillRect(x-2,-147,4,5);
  }
  for(let j=0;j<7;j++){
   line(p,[[60+j*10,-128],[60+j*10,-115],[36+j*10,-91]],'#69ceff66',.55)
  }
  spot(p,-126,-126,5,'#328bff');spot(p,-126,-126,3,'#010f32');spot(p,-126,-126,1.6,'#a8cdff');
  p.rotate(PI/2)
 }
 p.fillStyle=gradient(p,-42,-37,41,46,['#83ebff','#0958c3','#061c65','#3acaff']);p.fillRect(-41,-41,82,82);
 for(let j=-4;j<=4;j++)for(let k=-4;k<=4;k++){
  p.fillStyle=rnd()>.45?'#9dfbff44':'#00134a4f';p.fillRect(8*j-3.5,8*k-3.5,7,7)
 }
 p.strokeStyle='#c9faff';p.lineWidth=2;p.strokeRect(-41,-41,82,82);
 return c
}
const wafer=silicon();
function cpu(){
 const enter=ease(.65,1.96,t);if(enter===0)return;
 const yaw=.29+.148*t+lean*.27,el=.546+.077*sin(.93*t)+tilt*.115;
 const sn=sin(yaw),cs=cos(yaw),sp=sin(el),cp=cos(el);
 // Local (x,z) in the board plane, y up. Camera faces the front (+z).
 function P(x,z,y){return [x*cs-z*sn,(x*sn+z*cs)*sp-y*cp]}
 g.save();g.translate(chipX,chipY);
 const zoom=chipSize*(.6+.4*enter);g.scale(zoom,zoom);
 g.globalCompositeOperation='lighter';
 bloom(0,0,870,enter*(.58+bass*.24),blue,.62);bloom(0,56,510,.6*enter,blue,.36);
 const sides=[];
 for(let j=0;j<4;j++){
  const m=j*PI/2,c=cos(m),s=sin(m);
  sides.push({j,near:cos(yaw+m),proj:(x,z,y)=>P(c*x-s*z,s*x+c*z,y)})
 }
 sides.sort((a,b)=>a.near-b.near);
 g.globalCompositeOperation='source-over';g.lineJoin='round';
 function pins(side){
  const {proj:F,j}=side;
  const order=sin(yaw+j*PI/2)>0?1:-1;
  for(let n=0;n<16;n++){
   const i=order>0?n:15-n,x=(i-7.5)*18;
   const q=(u,v)=>F(x,u,v),p=[q(148,0),q(168,0),q(173,-5),q(176,-29),q(182,-34),q(192,-34)];
   const a=p[0],b=p[5],metal=gradient(g,...a,...b,['#3866b8','#dfffff','#367ae1','#9ccaff','#061b43','#c2efff']);
   g.globalAlpha=enter;
   line(g,p,'#010a23',11);line(g,p,metal,8);
   line(g,p.map(([u,v])=>[u-2,v-.6]),'#a9e3ff',1.1);
   const v=(j*16+15-i)/64,phase=(v+t*.29)%1,intensity=pow(.5+.5*cos(phase*tau),48);
   if(intensity>.03){
    g.globalCompositeOperation='lighter';g.globalAlpha=enter*intensity;
    line(g,p,'#268eff',6);bloom(...b,43,intensity*enter,cold);bloom(...b,15,enter*intensity,ice);
    g.globalCompositeOperation='source-over'
   }
  }
 }
 for(const s of sides)if(s.near<0)pins(s);
 for(const s of sides)if(s.near>=0){
  const F=s.proj;
  for(const [a,b,z,col] of [[-21,-16,151,'#376ba7'],[-16,-3,154,'#03132d'],[-3,1,155,'#317ad6'],[1,16,154,'#092756'],[16,21,151,'#67acfa']]){
   const poly=[F(-z,z,a),F(z,z,a),F(z,z,b),F(-z,z,b)];
   g.globalAlpha=enter;line(g,poly,gradient(g,...poly[0],...poly[1],[col,'#041336',col]),1,true);
   line(g,[poly[2],poly[3]],'#477dda',.87)
  }
 }
 for(const s of sides)if(s.near>=0)pins(s);
 g.save();g.globalAlpha=enter;
 g.transform(cs,sp*sn,-sn,sp*cs,0,-21*cp);
 g.drawImage(wafer,-150,-150,300,300);
 g.globalCompositeOperation='lighter';
 const sweep=360*sin(t*.97);
 g.fillStyle=gradient(g,sweep-105,-40,sweep+105,40,['#127dff00','#469aff30','#98e4ff6b','#439aff19','#154bff00']);g.fillRect(-150,-150,300,300);
 for(const {path,a} of links){
  const v=(t*.68+a)%1,seg=min(2,floor(v*3)),m=v*3-seg,A=path[seg],B=path[seg+1];
  const u=mix(A[0],B[0],m),y=mix(A[1],B[1],m),k=enter*(.44+.43*sin(t*2+a));
  bloom(u,y,23,k,cold);g.globalAlpha=k;spot(g,u,y,1.55,'#cfffff');
  bloom(...path[0],22,k*.85,blue)
 }
 bloom(0,0,206,enter*(.55+.24*cos(3*t)+bass*.39),cold);bloom(0,0,85,enter*(.52+.4*high),ice);
 g.restore();g.globalCompositeOperation='lighter';
 for(const [x,z] of [[-149,-149],[-149,149],[149,149],[149,-149]]){
  const pt=P(x,z,21);bloom(...pt,61,enter*.8,blue);bloom(...pt,22,enter*.83,ice)
 }
 g.restore()
}
function orbit(front){
 const k=ease(.42,1.92,t);
 if(!k)return;
 for(let j=0;j<2;j++){
  const pos=u=>{
   const dx=cos(u)*(322+j*27),dz=sin(u)*(81+j*8);
   return [chipX+chipSize*dx,chipY+chipSize*(dz+dx*(.18*sin(t*.41)-.19+j*.33))];
  };
  const arc=[];
  for(let i=0;i<=104;i++){
   const u=PI*(i/104+(front?0:1)),[x,y]=pos(u);arc.push([x,y]);
   g.globalAlpha=k*(.45+.37*sin(u*5+2*t+j));g.fillStyle=j?'#3263ff':'#409eff';
   g.fillRect(x,y,1.6,1.6)
  }
  g.globalAlpha=k*(front?.42:.43);line(g,arc,'#197aff',1);
  const a=(t*(1.46-j*.35)+j*3.1)%tau;if((a<PI)!==front)continue;
  for(let n=0;n<23;n++){
   const b=a-n*.016;const [x,y]=pos(b);
   bloom(x,y,n?11:53,k*(1-n/23)*.9,n?cold:blue);
   if(!n){bloom(x,y,17,k,ice);bloom(x,y,90,k*.66,cold,.045)}
  }
 }
}
function energy(){
 const a=ease(.45,1.69,t);if(!a)return;
 for(const p of dust){
  const v=(p.p+t*p.s)%1,ang=p.a+v*1.9+t*.17;
  const r=(.17+p.r)*(150-47*sin(PI*v));
  const x=mix(730,chipX,v)+cos(ang)*r;
  const y=mix(621,chipY+22, v)+sin(ang)*r*.23;
  const br=sin(PI*v)*a;
  g.globalAlpha=sat(br*(.32+.58*p.r+.26*mid));g.fillStyle=p.r>.68?'#99ecff':'#267cff';
  g.fillRect(x,y,p.d,p.d*(1+.9*v));
  if(p.d>2.16)bloom(x,y,19,.51*br,cold)
 }
}
function respond(){
 for(const p of ripples){
  const f=(t-p.time)/1.46;if(f>=1)continue;
  const r=21+f*330;
  bloom(p.x,p.y,370,(1-f)**4*.66,blue);
  for(let i=0;i<120;i++){
   const a=i*2.4+t,v=r*(.87+.13*sin(i*8.14));
   const x=p.x+v*cos(a),y=p.y+v*sin(a)*.59;
   g.globalAlpha=(1-f)**2;g.fillStyle='#9deaff';g.fillRect(x,y,2,2);
   if(i%3===0)bloom(x,y,32,(1-f)**2*.81,blue)
  }
 }
}
function paint(){
 if(!scale)return;
 hasFrame=true;
 g.setTransform(ratio*scale,0,0,ratio*scale,ratio*ox,ratio*oy);
 chipX=712+sin(t*.72)*8+lean*18;
 chipY=213-phone*151+13*sin(t*1.23)+tilt*10+57*(1-ease(.53,1.94,t));
 background();palm();
 if(right>1601){g.globalCompositeOperation='source-over';g.globalAlpha=1;g.fillStyle=gradient(g,1390,0,1600,0,['#01051400','#01051477','#010514']);g.fillRect(1390,top,210,bottom-top);g.fillStyle='#010514';g.fillRect(1599,top,right-1598,bottom-top)}
 g.globalCompositeOperation='lighter';flow(true);energy();orbit(false);cpu();orbit(true);flow(false);respond();
 if(w>850){
  g.globalCompositeOperation='source-over';g.globalAlpha=1;
  g.fillStyle=gradient(g,left,0,85,0,['#010614ee','#010614db','#010614c5','#01061470','#01061400']);g.fillRect(left-1,top-1,86-left,bottom-top+2);
 }
}
function advance(delta){
 dt=delta;t+=delta;music();
 const k=sat(1-(t-hit)*.58),f=1-exp(-dt*5);
 lean=mix(lean,k*max(-1,min(1,(px-720)/390)),f);tilt=mix(tilt,k*max(-1,min(1,(py-320)/395)),f);
 while(ripples.length&&t-ripples[0].time>1.46)ripples.shift();
 paint()
}
function running(){return ready&&active&&!disposed&&!paused&&!reduce.matches&&!document.hidden}
function tick(ms){
 raf=0;if(!running())return;
 if(prev!==null)advance(min(.08,(ms-prev)/1000));prev=ms;
 raf=requestAnimationFrame(tick)
}
function wake(){
 if(raf)cancelAnimationFrame(raf);raf=0;prev=null;
 if(running())raf=requestAnimationFrame(tick)
}
function reset(){
 t=reduce.matches||paused?3.3:0;lean=tilt=bass=high=mid=0;hit=-10;ripples.length=0;hasFrame=false;
 if(ready&&active)paint();wake()
}
function pointer(e){
 if(!running())return;
 const box=canvas.getBoundingClientRect();px=(e.clientX-box.left-ox)/scale;py=(e.clientY-box.top-oy)/scale;hit=t;
 if(e.type==='pointerdown'){if(ripples.length>5)ripples.shift();ripples.push({x:px,y:py,time:t})}
}
const ro=new ResizeObserver(size);ro.observe(canvas);
canvas.addEventListener('pointermove',pointer);canvas.addEventListener('pointerdown',pointer);
document.addEventListener('visibilitychange',wake);reduce.addEventListener('change',reset);
const loaded=new Promise((resolve,reject)=>{
 img.onload=()=>{
  if(disposed){resolve();return}
  try{prepare();ready=true;reset();size();resolve()}catch(error){reject(error)}
 };
 img.onerror=reject;img.src=image;
});
return {loaded,get paused(){return paused},get time(){return t},
 setPaused(on){paused=!!on;wake()},
 setActive(on){if(active===!!on)return;active=!!on;if(active&&ready)size();wake()},
 restart(){paused=false;reset()},
 destroy(){disposed=true;wake();ro.disconnect();reduce.removeEventListener('change',reset);
 document.removeEventListener('visibilitychange',wake);canvas.removeEventListener('pointermove',pointer);canvas.removeEventListener('pointerdown',pointer)}
};
}
