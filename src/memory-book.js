'use strict';
// World coordinates are shared by the paper geometry, light and pointer.
function createMemoryBook(canvas,{audio,bands,onChange=()=>{},initialPaused=false,initialActive=true}={}){
 const ctx=canvas.getContext('2d',{alpha:false});let c=ctx;
 const {max,min,sin,cos,abs,PI,floor,sqrt,hypot,exp}=Math,turn=PI*2;
 let seed=1057;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const clamp=n=>max(0,min(1,n)),mix=(a,b,q)=>a+(b-a)*q;
 function ease(a,b,x){const q=clamp((x-a)/(b-a));return q*q*(3-2*q)}
 function glowLayer(rgb){
  const l=document.createElement('canvas');l.width=l.height=128;
  const p=l.getContext('2d'),g=p.createRadialGradient(64,64,0,64,64,64);
  for(const [j,l] of [[0,1],[.06,.82],[.19,.44],[.4,.15],[.66,.044],[1,0]])g.addColorStop(j,'rgba('+rgb+','+l+')');
  p.fillStyle=g;p.fillRect(0,0,128,128);return l
 }
 const blue=glowLayer('14,70,255'),frost=glowLayer('59,171,255'),white=glowLayer('172,239,255'),uv=glowLayer('60,19,255');
 function glow(x,y,d,b=.6,col=blue,s=1){c.globalAlpha=clamp(b);c.drawImage(col,x-d/2,y-d*s/2,d,d*s)}
 function path(pts,col,width=1,opacity=1,fill=false){
  c.globalAlpha=clamp(opacity);c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);
  if(fill){c.closePath();c.fillStyle=col;c.fill()}else{c.lineWidth=width;c.strokeStyle=col;c.stroke()}
 }
 function edge(p,alpha=1,w=1){
  path(p,'#003bff',w*10,.105*alpha);path(p,'#137eff',w*3,.5*alpha);path(p,'#affaff',w,alpha)
 }
 function star(x,y,r,b=1){
  glow(x,y,r*3.1,b,blue);glow(x,y,r*1.1,b,white);glow(x,y,r*4,b*.72,frost,.038);glow(x,y,r*.09,b*.86,white,16)
 }
 function blend(add=true){c.globalCompositeOperation=add?'lighter':'source-over'}
 const stars=Array.from({length:1100},()=>[random()*2050-145,random()*700-55,random(),random()*turn]);
 const specks=Array.from({length:3250},()=>[random(),random(),random()>.5?1:-1,random(),random(),random()*turn]);
 const dust=Array.from({length:670},()=>[random(),random(),random(),random()*turn]);
 let width,height,scale,tx,ty,L,R,Y,clock=0,previous=null,frameId=0,paused=!!initialPaused,active=!!initialActive,disposed=false;
 let dpr=0,dirty=false;
 let strength=0,treble=0,mx=0,my=0,hit=-10,lean=0,tilt=0,open=0,now=0,index=0,start=-3,autoAt=10.4;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const titles=['Горный хребет','Прыжок с моста','Фотоаппарат','Самолёт','Горнолыжник'];
 function resize(force=false){
  const box=canvas.getBoundingClientRect();
  if((!active&&!force)||!box.width||!box.height)return;
  const ratio=min(window.devicePixelRatio||1,2,sqrt(2700000/(box.width*box.height)));
  if(width===box.width&&height===box.height&&dpr===ratio){if(dirty){dirty=false;draw()}return}
  width=box.width;height=box.height;dpr=ratio;
  const mobile=width<710;
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  scale=mobile?min(width/765,height/535):min(width/1600,height/525);
  tx=(mobile?.5:.719)*width;ty=height-522*scale;
  L=-tx/scale;R=(width-tx)/scale;Y=-ty/scale;
  c.setTransform(dpr*scale,0,0,dpr*scale,dpr*tx,dpr*ty);c.lineJoin='round';c.lineCap='round';dirty=false;draw()
 }
 function wave(){
  const len=R-L;
  for(let n=0;n<12;n++){
   const k=n/11,time=now*.95+k*1.32;
   const val=x=>459+26*sin(x*.0066-time)+13*cos(.011*x+time*1.15)+k*27+9*sin(time*2.7+x*.012)+5*cos(k*3+x*.007-now)+strength*5*sin(x*.018+now*2);
   const p=[],g=c.createLinearGradient(L,0,R,0);
   ['#2543ff','#61c5ff','#3b3aff','#168aff','#571aff','#44beff'].forEach((col,i)=>g.addColorStop(i/5,col));
   for(let x=L-6;x<=R+7;x+=6)p.push([x,val(x)]);
   path(p,g,8,.044);path(p,g,2,.17);path(p,g,.85,.58);
   if(n%2===0){
    c.fillStyle=g;
    for(let x=L+(now*31+n)%6;x<R;x+=6){
     const y=val(x),f=sin(x*.018-time*2);
     for(let j=0;j<5;j++){
      c.globalAlpha=.55/(j+1);
      c.fillRect(x,y+(n%4?1:-1)*j*(5+f*3),1.45,1.45)
     }
    }
   }
   const x=L+len*((now*.105+n*.216)%1);glow(x,val(x),120,.7,blue,.36);glow(x,val(x),24,.95,white,.28)
  }
 }
 // Hinged book. The leaf is a ruled surface with a moving bend along its width.
 function project(x,h,z){
  const yaw=-.123+.042*sin(now*.43)+lean*.075,side=x*cos(yaw)-z*sin(yaw),depth=z*cos(yaw)+x*sin(yaw);
  const factor=1430/(1430-depth*.79+h*.12);
  return [side*factor,365+sin(now*.97)*5+(depth*(.34+tilt*.039)-h)*factor]
 }
 function sheet(u,v,side,level=1,flip=0,cover=false){
  const reach=cover?307:292, a=flip*PI, bend=sin(a)*(.79-.78*u+.21*v);
  const angle=a+bend;
  const x=side*reach*u*cos(angle)*(1-.052*sin(a)*sin(u*PI));
  const arch=(12+42*level)*sin(u*PI*.93)+u*(27+6*v);
  const h=arch*(1-.59*sin(a))+(level-1)*32-3*cos(v*PI)+u*reach*sin(angle)*.875;
  return project(x,h,v*(cover?161:151))
 }
 function paper(side,level,flip,cover,alpha,top){
  const P=(u,v)=>sheet(u,v,side,level,flip,cover);
  const row=v=>Array.from({length:43},(_,i)=>P(i/42,v));
  const back=row(-1),front=row(1),outer=[back[42],front[42]],outline=[...back,...front.slice().reverse()];
  const painted=c.createLinearGradient(...front[0],...front[42]);
  [cover?'#001440':'#0440b7','#00165b','#052a78','#001244','#052971'].forEach((col,i)=>painted.addColorStop(i*.25,col));
  blend(false);path(outline,painted,1,(cover||top?.93:.67)*alpha,true);blend();
  edge(front,(top||cover?.93:.49)*alpha,cover?1.9:1);
  edge(outer,.78*alpha,top?1.4:.75);edge(back,(top?.8:.25)*alpha,1.24);
  if(!top){
   const b=front.map(([x,y])=>[x,y+3.1]);
   path(b,'#508dff',.74,.61*alpha);
   return
  }
  // Fine illuminated ribs and tiny written lines follow the arc of the paper.
  for(let j=1;j<29;j++){
   const v=j/15-1;path(row(v),'#579cff',.56,alpha*.29)
  }
  for(let i=1;i<=38;i++){
   const u=i/39;
   path([P(u,-1),P(u,1)],'#4995ff',.53,alpha*(.13+.24*u))
  }
  for(let j=0;j<26;j++){
   const v=-.81+j*.065,x=.102+(j%8===0?.08:0);
   let pos=x;
   for(let i=0;i<6;i++){
    const length=.041+.074*(.5+.5*sin(j*12.6+i*7.33+side*2));
    if(pos+length>.94)break;
    const trail=[P(pos,v),P(pos+length*.5,v),P(pos+length,v)];
    path(trail,'#68bdff',j%8===0?1.66:.96,alpha*(.32+.24*cos(now*1.3+pos*8+j*.27)));
    pos+=length+.023
   }
  }
  edge([P(.96,-.95),P(.96,.95)],.37*alpha);edge(row(.93),.36*alpha);
  for(const v of [-1,1]){const [x,y]=P(1,v);star(x,y,16,alpha*.94)}
 }
 function book(){
  const ap=ease(.03,.91,now),opening=1-open;
  // Fixed right block and the opening cover on its spine.
  if(ap>.001){
   for(const side of [1,-1]){
    const f=side===1?0:opening;
    paper(side,-.4,f,true,ap,false);
    for(let j=0;j<7;j++)paper(side,j/7,f*(1-(1-opening)*.075*j),false,ap,false);
    paper(side,1,f,false,ap,true)
   }
   const spine=project(0,0,151),d=spine[1];
   edge([[spine[0]-19,d+17],[spine[0]-16,d+37],[spine[0],d+44],[spine[0]+16,d+37],[spine[0]+19,d+17]],ap,1.65)
  }
  const elapsed=clock-start,flipping=elapsed>=0&&elapsed<1.66;
  if(flipping){
   for(let k=0;k<3;k++){
    const f=ease(0,1.36,elapsed-k*.14);
    if(f>0&&f<1)paper(1,1,f,false,k===1?.96:.63,k===1)
   }
  }
  const pointer=clamp(1-(clock-hit)*.83);
  for(const [u,w,side,r,b,ph] of specks){
   const f=flipping&&r>.74?ease(0,1.36,elapsed-.14):side===1?0:opening;
   const v=w*2-1;
   let [x,y]=sheet(u,v,flipping&&r>.74?1:side,1,f);
   const fly=(1-ease(0,.82,now-b*.39)),wind=sin(PI*f)*(flipping?max(0,(u-.72)*3.58):0);
   x+=(fly*450+wind*57)*cos(ph+fly*1.8);y+=fly*(sin(ph)*286-90)-wind*188*b;
   if(pointer>0){const dx=x-mx,dy=y-my,k=clamp(1-(dx*dx+dy*dy)/11900)*pointer;x+=dx*k*.88;y+=dy*k*.88}
   const size=.68+1.24*b;
   c.fillStyle=r>.82?'#abf9ff':'#3496ff';c.globalAlpha=(.28+.57*r)*(.72+.28*sin(now*2+ph))*(1-fly*.62);
   c.fillRect(x,y,size,size)
  }
  const gutter=project(0,6,0);
  glow(...gutter,420,.78*ap,blue,.66);glow(...gutter,252,(.68+strength*.38)*ap,frost,.31);
  glow(...gutter,134,.86*ap,white,.17);star(...gutter,46,ap);
  for(let j=0;j<21;j++){
   const k=(j*.315+now*.026)%1;
   const [x,y]=sheet(.08+.86*k,cos(j*5.79)*.86,j%2?1:-1,1,j%2?0:opening);
   c.font='12px monospace';c.fillStyle='#91dcff';c.globalAlpha=.7*ap;c.fillText(String(j%2),x,y)
  }
  for(let j=0;j<17;j++){
   const u=(now*(.08+j*.001)+j*.134)%1;
   const [x,y]=sheet(u,.99,j%2?1:-1,1,j%2?0:opening);
   glow(x,y,45,ap*.58,blue);glow(x,y,12,ap*.75,white)
  }
 }
 // Layered ridgelines. Less distant cuts of the terrain hide older contours.
 let massif=null;
 function peaks(a){
  if(!massif){
   massif=document.createElement('canvas');massif.width=1110;massif.height=552;
   c=massif.getContext('2d');c.scale(2,2);c.translate(277,0);blend();renderPeak(1);c=ctx;
  }
  c.globalAlpha=clamp(a);c.drawImage(massif,-277,0,555,276);
  star(-24,62,20,a*(.77+.22*sin(now*2)));
  for(let n=0;n<128;n++){
   const k=(n/128+now*.022)%1;
   const x=-156+312*k, y=238+10*sin(k*turn*1.5+now+n);
   c.globalAlpha=a*(.31+.3*cos(n*.8+now));c.fillStyle='#98dfff';c.fillRect(x,y,1.4,1.4)
  }
 }
 function renderPeak(a){
  const phase=1.44; // Stable relief on initial load, including an already paused page.
  const mountain=(x,z)=>{
   const l=x+sin(z*4.6)*24+sin(z*8+x*.084)*6;
   const ridge=max(0,163-abs(l+21-z*31)*1.06,110-abs(l-92-z*18)*1.17,96-abs(l+113+z*13)*.97);
   const rock=sin(x*.067+z*7)*9+cos(x*.137+z*13)*4+sin(x*.264-z*9)*3.5+cos(x*.49+z*12)*2+sin(x*.925+z*13)*1.65;
   return 221+z*24-(ridge+rock)*(1-.86*z)-sin(z*PI)*18;
  };
  glow(-12,159,508,a*.58,blue,.72);
  for(let j=0;j<32;j++){
   const z=j/31,pts=[];
   for(let k=0;k<=136;k++){
    const x=(k/136-.5)*(476-z*136)+z*11*sin(k*.24+z*2.7),y=mountain(x,z);
    pts.push([x+(z-.5)*12*sin(phase*.8),y])
   }
   blend(false);path([...pts,[218,255],[-220,255]],'#021233',1,a*.43,true);blend();
   path(pts,'#1c78ff',j===0?3.5:1.55,a*(j===0?.85:.38));
   if(j===0)edge(pts,a,1.2);
   for(let i=1;i<pts.length;i++){
    const [x,y]=pts[i],k=(1-abs(x)/255)**.52;
    c.globalAlpha=clamp(a*k*(.68+.46*sin(i*.88+j*.3+phase*1.7)));
    c.fillStyle=pts[i-1][1]>y?'#9ae6ff':'#427dff';c.fillRect(x,y,2,2);
    if(j%3===0&&i%3===0)glow(x,y,13,a*k*.3,frost)
   }
  }
  for(let i=0;i<3;i++){const pts=[];for(let j=0;j<=96;j++){const f=j*turn/96;pts.push([cos(f)*(148+24*i),238+sin(f)*(9+4*i)])}path(pts,"#50acff",.85,a*.45)}glow(0,244,480,a*.65,blue,.15)
 }
 // Each illustration is drawn in the air as a luminous point trace.
 function sketch(a){
  const trace=(points,w=1.35)=>{
   edge(points,a,w);
   for(let j=1;j<points.length;j++){
    const [x,y]=points[j-1],[u,v]=points[j],n=max(1,floor(hypot(x-u,y-v)/3));
    for(let i=0;i<n;i++){
     c.globalAlpha=a*(.65+.35*cos(now*2+i));c.fillStyle='#98dcff';c.fillRect(mix(x,u,i/n),mix(y,v,i/n),2.1,2.1)
    }
   }
  };
  const ellipse=(x,y,r,s=r)=>trace(Array.from({length:85},(_,i)=>[x+r*cos(i*turn/84),y+s*sin(i*turn/84)]));
  const body=(p,w)=>{
   path(p,'#0651fa',w*1.35,a*.32);path(p,'#3b96fe',w*.96,a*.58);
   for(let j=1;j<p.length;j++){
    const [x,y]=p[j-1],[u,v]=p[j],d=hypot(u-x,v-y);
    for(let i=0;i<d*2;i++){
     const f=i/(d*2),o=w*.47*(.7*sin(i*8.6)+.3*cos(i*4.66));
     c.globalAlpha=a*(.59+.33*sin(i+now));c.fillStyle='#b9eaff';c.fillRect(mix(x,u,f)+o*(v-y)/d,mix(y,v,f)-o*(u-x)/d,1.8,1.8)
    }
   }
   trace(p,w*.11)
  };
  if(index===1){
   trace([[-223,89],[-131,89],[-159,237]]);trace([[-219,104],[-139,104],[-196,145],[-155,177],[-192,218]]);
   trace([[-212,89],[-212,68],[-172,68],[-172,89]]);
   const h=sin(now*1.4)*12;
   trace(Array.from({length:61},(_,i)=>{const u=i/60;return [-133+172*u,mix(89,157+h,u)+88*sin(PI*u)]}));
   c.save();c.translate(40,h+156);c.rotate(-.56+sin(now)*.1);
   body([[-2,1],[17,-3],[45,-4]],21);ellipse(61,-6,9);glow(61,-6,35,a,white);
   body([[40,-8],[27,-40],[21,-67]],8);body([[40,0],[33,30],[21,52]],8);
   body([[4,0],[-33,3],[-66,-1],[-69,5]],10);body([[6,0],[-31,-14],[-59,-29],[-63,-24]],9);
   c.restore()
  }else if(index===2){
   trace([[-124,201],[-124,94],[-111,83],[-50,83],[-34,60],[28,60],[46,83],[108,83],[124,98],[124,199],[113,211],[-113,211],[-124,201]]);
   trace([[-111,82],[-111,69],[-77,69],[-77,82]]);trace([[68,99],[101,99],[101,112],[68,112],[68,99]]);
   for(const r of [59,53,43,38,19])ellipse(0,147,r);
   for(let i=0;i<7;i++){const f=i*turn/7+.24*sin(now);trace([[37*cos(f),147+37*sin(f)],[16*cos(f+1.45),147+16*sin(f+1.45)]])}
   star(-16,126,31,a);star(86,105,24,a*(.5+.5*sin(now*2)))
  }else if(index===3){
   c.save();c.translate(15,159+sin(now)*9);c.rotate(-.27);
   trace([[-145,-4],[-165,-51],[-145,-51],[-103,-10],[-33,-12],[-91,-105],[-66,-105],[37,-13],[130,-10],[151,-5],[162,3],[143,10],[44,12],[-67,93],[-91,93],[-31,12],[-120,9],[-151,26],[-161,25],[-145,-4]]);
   trace([[-145,-4],[125,0],[145,3]]);for(let x=-92;x<131;x+=12)ellipse(x,1,1.45);
   trace([[-50,45],[-7,44]]);trace([[-50,-52],[-7,-51]]);star(156,1,22,a);c.restore();
   for(let k=0;k<3;k++)trace([[-294,229+k*10],[-138,192+k*7]],.72)
  }else{
   trace([[-216,144],[-106,206],[44,231],[211,241]],.96);
   c.save();c.translate(-1,133);c.rotate(.19*sin(now*.82));ellipse(54,-68,14);glow(54,-68,48,a,frost);
   body([[39,-52],[12,-42],[-24,-10]],25);body([[34,-47],[51,-13],[94,-26]],10);
   body([[24,-50],[-17,-36],[-69,-45]],10);
   body([[-22,-11],[19,19],[-6,63],[19,67]],14);body([[-27,-8],[-14,13],[-58,47],[-40,51]],13);
   trace([[-69,-45],[-157,31]]);trace([[94,-26],[64,78]]);
   trace([[-102,53],[97,85],[111,78]],2.5);trace([[-144,22],[22,76],[44,75]],2.5);c.restore()
  }
 }
 function memory(){
  const elapsed=clock-start;
  let k=ease(1.38,2.74,now);
  if(elapsed>=0&&elapsed<2)k*=elapsed<.76?1-ease(0,.56,elapsed):ease(.97,1.97,elapsed);
  if(motion.matches)k=1;
  for(let i=0;i<dust.length;i++){
   const [a,b,r,f]=dust[i],u=(a+now*(.091+.18*r))%1;
   const x=(b-.5)*(102+530*u)+cos(f+u*5+now*.36)*43*u,y=365-u*341;
   const br=sin(PI*u)*(.16+.6*r+treble*.18)*ease(.24,1.2,now);
   c.globalAlpha=clamp(br);c.fillStyle=i%4?'#408bff':'#d0efff';c.fillRect(x,y,1+r,1+r);
   if(i%18===0)glow(x,y,26,br*.8,frost)
  }
  if(!k)return;
  c.save();c.translate(6+lean*14,7*sin(now*.81)+tilt*7+(1-k)*106);c.scale(.66+.34*k,.47+.53*k);
  glow(0,146,555,.31*k,blue,.77);
  if(index===0)peaks(k);else sketch(k);
  c.restore()
 }
 function draw(){
  if(!width)return;
  const fadeIn=ease(0,.6,now);open=ease(.56,1.86,now);
  blend(false);c.globalAlpha=1;c.fillStyle='#010614';c.fillRect(L-2,Y-2,R-L+4,526-Y);blend();
  glow(0,264,1030,.23+.08*strength);glow(235,390,690,.19,uv,.42);
  for(const [x,y,r,p] of stars){
   c.globalAlpha=(.18+.45*sin(now*.79+p)**2)*r*(x<-337?.45:1);c.fillStyle='#8cc5ff';c.fillRect(x,y,r*1.7,r*1.7)
  }
  if(fadeIn)glow(0,421,717,.43*fadeIn,blue,.21);
  memory();book();wave();
  if(clock-hit<.95){const f=(clock-hit)/.95;glow(mx,my,232,.5*(1-f),frost);for(let i=0;i<94;i++){
   const a=turn*i/94,r=f*174;c.fillStyle='#7ed6ff';c.globalAlpha=(1-f)**2;c.fillRect(mx+cos(a)*r,my+sin(a)*r*.58,2,2)
  }}
 }
 function next(){
  if(paused&&!motion.matches)return;
  if(!motion.matches&&clock-start<1.94)return;
  if(!motion.matches&&now<1.95){now=2.74}
  start=clock;autoAt=clock+9.5;
  if(motion.matches){index=(index+1)%titles.length;onChange(titles[index]);draw()}
 }
 function tick(ms){
  frameId=0;if(!running())return;
  if(previous===null){previous=ms;frameId=requestAnimationFrame(tick);return}
  const dt=min((ms-previous)/1000,.08);
  previous=ms;const before=clock;clock+=dt;now+=dt;
  if(clock>=autoAt)next();
  if(before<start+.76&&clock>=start+.76){index=(index+1)%titles.length;onChange(titles[index])}
  const k=1-exp(-dt*5),influence=clamp(1-(clock-hit)*.55);
  lean=mix(lean,mx/365*influence,k);tilt=mix(tilt,(my-255)/240*influence,k);
  const b=audio&&!audio.paused&&bands,slot=b?min(b.length-3,3*floor(audio.currentTime*30)):0;
  strength=mix(strength,b?b[slot]/255:0,k*2);treble=mix(treble,b?b[slot+2]/255:0,k*2);
  draw();frameId=requestAnimationFrame(tick)
 }
 function running(){return active&&!paused&&!document.hidden&&!motion.matches&&!disposed}
 function wake(){if(frameId)cancelAnimationFrame(frameId);previous=null;frameId=running()?requestAnimationFrame(tick):0}
 function reset(){
  start=-3;index=0;clock=0;now=(motion.matches||paused)?3.55:0;autoAt=10.4;hit=-10;lean=tilt=strength=treble=0;
  onChange(titles[index]);if(active||!width){draw();dirty=false}else dirty=true;wake()
 }
 function pointer(e){
  if(!running())return;
  const rect=canvas.getBoundingClientRect();
  const x=(e.clientX-rect.left-tx)/scale,y=(e.clientY-rect.top-ty)/scale;
  if(abs(x)>375)return;
  mx=x;my=y;hit=clock
 }
 const observer=new ResizeObserver(()=>resize());observer.observe(canvas);
 canvas.addEventListener('pointermove',pointer);canvas.addEventListener('pointerdown',pointer);
 document.addEventListener('visibilitychange',wake);motion.addEventListener('change',reset);
 reset();resize(true);
 return {next,restart(){paused=false;reset()},pause(value){paused=value;wake()},active(value){if(active===value)return;active=value;if(active)resize();wake()},get paused(){return paused},get index(){return index},get time(){return clock},
 destroy(){disposed=true;wake();observer.disconnect();canvas.removeEventListener('pointermove',pointer);canvas.removeEventListener('pointerdown',pointer);document.removeEventListener('visibilitychange',wake);motion.removeEventListener('change',reset)}}
}
