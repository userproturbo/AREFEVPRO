(()=>{
'use strict';
const $=s=>document.querySelector(s),face=$('#face'),stage=$('#stage'),wave=$('#wave'),spark=$('#spark');
let solid=$('#solid');
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');let manualPause=false;
const context=(canvas,type,options)=>{try{return canvas.getContext(type,options)}catch{return null}};
const q=context(wave,'2d'),g=context(spark,'2d');
// Keep the original portrait and all interface controls available even if drawing is unavailable.
if(!q||!g||!context(document.createElement('canvas'),'2d')){
 solid.dataset.renderer='static';solid.hidden=spark.hidden=wave.hidden=true;
 const update=()=>document.body.classList.toggle('pause',manualPause||motionPreference.matches);
 window.scene={set(s){document.body.dataset.state=s},pause(on){manualPause=on;update()},paused(){return manualPause||motionPreference.matches}};
 motionPreference.addEventListener('change',update);update();return;
}
const W=1536,H=1024,pi=Math.PI,tau=2*pi,sin=Math.sin,cos=Math.cos,exp=Math.exp,sq=x=>x*x,clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),smooth=x=>(x=clamp(x),x*x*(3-2*x)),blend=(x,y,w)=>x+(y-x)*w;
const make=(w,h)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c};
let seed=373,rand=()=>((seed=seed*16807%2147483647)/2147483647);
let ready=false,visible=true,pause=motionPreference.matches,needsPaint=true,state='idle',clock=0,phase=0,intensity=0,time=0,frame=0,last=0;

const mw=128,mh=96,cols=mw+1,N=cols*(mh+1),uv=new Float32Array(N*2),points=new Float32Array(N*3),verts=[],tri=[];
const lipLine=x=>726-12*smooth((x-1045)/89)+7*smooth((x-1156)/45);
const spot=(x,y)=>exp(-x*x-y*y);
function anatomy(x,y){
 const u=x-865, v=y-468;
 const cut=smooth((x-385)/364)*smooth((1490-x)/186)*smooth((1010-y)/126)*smooth(y/84);
 const skull=Math.sqrt(.14+.86*clamp(1-sq((x-895)/400)-sq((y-420)/531)));
 const cheek=spot((x-966)/127,(y-538)/110),eye1=spot((x-980)/98,(y-390)/60),eye2=spot((x-1181)/64,(y-419)/49);
 const brow=spot((x-968)/135,(y-304)/42)+spot((x-1198)/68,(y-358)/30);
 const nose=spot((x-1170)/56,(y-502)/118)*52+spot((x-1207)/48,(y-557)/40)*62;
 const lip=spot((x-1124)/96,(y-726)/42),corner=spot((x-1042)/48,(y-725)/52);
 const depth=skull*295-83+cheek*39+18*brow-32*eye1-44*eye2+nose+30*lip+66*spot((x-1090)/120,(y-844)/86)-60*smooth((x-1120)/115);
 const jaw=smooth((y-688)/124)*smooth((x-708)/305)*smooth((983-y)/61);
 const part=smooth((x-1040)/75)*smooth((1194-x)/36);
 return {x,y,u,v,cut,depth,brow,corner,cheek,lip,jaw,part}
}
function originalY(j,x){
 const y=j<=68?j*(717/68):721+(j-69)*(H-721)/(mh-69);
 return y+(lipLine(x)-719)*exp(-sq((y-719)/68))
}
for(let j=0;j<=mh;j++)for(let i=0;i<=mw;i++){
 const x=i*12,y=originalY(j,x),k=j*cols+i;verts.push(anatomy(x,y));
 uv[2*k]=x;uv[2*k+1]=y;
 if(i<mw&&j<mh)tri.push(k,k+1,k+cols,k+1,k+cols+1,k+cols)
}
const idx=new Uint16Array(tri);
// Each glint and link stays on its own surface triangle as the head turns.
function bind(x,y){
 const i=clamp(x/12,0,mw-.0001),left=i|0,fu=i-left;
 let j=clamp(Math.floor(y*68/717),0,mh-1);
 const Y=n=>blend(uv[2*(n*cols+left)+1],uv[2*(n*cols+left+1)+1],fu);
 while(j>0&&Y(j)>y)j--;while(j<mh-1&&Y(j+1)<y)j++;
 const fv=clamp((y-Y(j))/(Y(j+1)-Y(j))),k=3*(j*cols+left);
 return fu+fv<=1?{a:k,b:k+3,c:k+cols*3,l:1-fu-fv,m:fu,n:fv}:{a:k+3+cols*3,b:k+3,c:k+cols*3,l:fu+fv-1,m:1-fv,n:1-fu}
}
const pos=(p,k)=>points[p.a+k]*p.l+points[p.b+k]*p.m+points[p.c+k]*p.n;
const eyes=[
 {x:985,y:392,rx:30.3,ry:30.7,left:[-72,2],right:[64,32],upper:[-16,-43,26,-32],lower:[-21,33,22,18],speed:1},
 {x:1185,y:421,rx:19,ry:24,left:[-31,-2],right:[26,-8],upper:[-11,-29,11,-36],lower:[-11,28,11,30],speed:.63}
];
const patches=eyes.map(()=>make(210,116));
function eyeInit(){
 for(const e of eyes){
  e.pupil=make(74,74);
  const c=e.pupil.getContext('2d');c.beginPath();c.ellipse(37,37,e.rx,e.ry,.08,0,tau);c.clip();c.drawImage(face,37-e.x,37-e.y);
  e.p=bind(e.x,e.y)
 }
}
function eyePaint(n,blink,dx,dy,t){
 const e=eyes[n],canvas=patches[n],b=canvas.getContext('2d',{willReadFrequently:true});
 const {x,y,left:L,right:R,upper:U,lower:D}=e;
 b.setTransform(1,0,0,1,0,0);b.drawImage(face,x-105,y-58,210,116,0,0,210,116);
 b.translate(105,58);
 const curve=(a)=>b.bezierCurveTo(...a,...R),reverse=(a)=>b.bezierCurveTo(a[2],a[3],a[0],a[1],...L);
 const V=U.map((v,i)=>blend(v,D[i],blink));
 const ox=dx*e.speed,oy=dy*(n?.82:1);
 b.save();b.beginPath();b.moveTo(...L);curve(U);reverse(D);b.closePath();b.clip();
 // Only replace the area behind a moving iris. Retain the original canthi, lighting and lashes.
 const rad=b.createRadialGradient(0,0,6,0,1,e.rx+6);
 rad.addColorStop(0,'#0c3467');rad.addColorStop(.74,'#0b315d');rad.addColorStop(1,'#0a285000');
 b.fillStyle=rad;b.fillRect(-46,-40,92,80);
 b.save();b.translate(ox,oy);b.scale(Math.sqrt(1-sq(ox/67)),Math.sqrt(1-sq(oy/60)));b.drawImage(e.pupil,-37,-37);b.restore();
 if(blink>.002){
  b.save();b.beginPath();b.moveTo(...L);curve(V);reverse(U);b.clip();
  const grad=b.createLinearGradient(0,-29,0,32);grad.addColorStop(0,'#01081d');grad.addColorStop(.49,'#053165');grad.addColorStop(.95,'#0d4481');
  b.fillStyle=grad;b.fillRect(-85,-46,163,91);
  for(let i=0;i<20;i++)for(let j=0;j<37;j++){
   let l=j*4.4-80+1.6*sin(i*j+1),h=-44+3.9*i+.003*l*l+(n?-.2:.2)*l+sin(j*3.13+i*5.7);
   b.fillStyle='rgba(70,174,255,'+(.34+.22*sin(i*3+j*5.31))+')';b.fillRect(l,h,1.9,1.4)
  }
  b.restore()
 }
 b.restore();
 b.lineCap='round';b.lineWidth=(n?2.5:3.4)+blink*1.6;b.strokeStyle='#010716';
 b.beginPath();b.moveTo(...L);curve(V);b.stroke();
 if(blink>.02){
  b.globalAlpha=blink;
  for(let i=0;i<17;i++){
   const a=n?.5+.48*i/16:.04+.57*i/16,k=1-a;
   const bx=L[0]*k*k*k+3*V[0]*k*k*a+3*V[2]*k*a*a+R[0]*a*a*a;
   const by=L[1]*k*k*k+3*V[1]*k*k*a+3*V[3]*k*a*a+R[1]*a*a*a;
   const del=n?11*a:-10*k;
   b.beginPath();b.moveTo(bx,by);b.quadraticCurveTo(bx+.6*del,by+4,bx+del,by+blink*8);b.lineWidth=1.2;b.stroke()
  }
  b.globalAlpha=1
 }
}

function GPU(gl){
 const program=gl.createProgram();
 function shader(kind,src){const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));gl.attachShader(program,s)}
 shader(gl.VERTEX_SHADER,`attribute vec3 p;attribute vec2 uv; varying vec2 v;
 void main(){v=uv/vec2(1536.,1024.);gl_Position=vec4(p.x/768.-1.,1.-p.y/512.,-p.z/1200.,1.);}`);
 shader(gl.FRAGMENT_SHADER,`precision highp float;varying vec2 v;uniform sampler2D skin;
 void main(){ gl_FragColor=texture2D(skin,v); }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 function add(name,n,arr){let i=gl.getAttribLocation(program,name);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,0,0)}
 add('uv',2,uv);add('p',3,points);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,face);
 for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,a,gl.CLAMP_TO_EDGE);
 for(const a of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,a,gl.LINEAR);
 gl.clearColor(0,0,0,1);
 return function(){
  gl.viewport(0,0,solid.width,solid.height);gl.clear(gl.COLOR_BUFFER_BIT);
  for(let n=0;n<2;n++)gl.texSubImage2D(gl.TEXTURE_2D,0,eyes[n].x-105,eyes[n].y-58,gl.RGBA,gl.UNSIGNED_BYTE,patches[n]);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,points);gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0)
 }
}
// Scan-convert the same triangle mesh in browsers with GPU drawing disabled.
function CPU(){
 const b=solid.getContext('2d',{alpha:false}),c=make(W,H).getContext('2d',{willReadFrequently:true});c.drawImage(face,0,0);
 const tex=new Uint32Array(c.getImageData(0,0,W,H).data.buffer);
 let img,out;
 function triangle(i,j,k,w,h){
  if(points[3*i+1]>points[3*j+1]){let tmp=i;i=j;j=tmp}
  if(points[3*j+1]>points[3*k+1]){let tmp=k;k=j;j=tmp}
  if(points[3*i+1]>points[3*j+1]){let tmp=i;i=j;j=tmp}
  let ax=points[i*3]*w/W,ay=points[i*3+1]*h/H,bx=points[j*3]*w/W,by=points[j*3+1]*h/H,cx=points[k*3]*w/W,cy=points[k*3+1]*h/H;
  let au=uv[i*2],av=uv[i*2+1],bu=uv[j*2],bv=uv[j*2+1],cu=uv[k*2],cv=uv[k*2+1];
  let inv=1/((bx-ax)*(cy-ay)-(cx-ax)*(by-ay));if(!isFinite(inv))return;
  let du=((bu-au)*(cy-ay)-(cu-au)*(by-ay))*inv,dv=((bv-av)*(cy-ay)-(cv-av)*(by-ay))*inv;
  let l=Math.max(0,Math.ceil(ay-.5)),end=Math.min(h,Math.ceil(cy-.5));
  for(let y=l;y<end;y++){
   let yy=y+.5,t=(yy-ay)/(cy-ay),a=ax+t*(cx-ax),bb=yy<by?ax+(yy-ay)*(bx-ax)/(by-ay):bx+(yy-by)*(cx-bx)/(cy-by);
   let from=Math.max(0,Math.ceil(Math.min(a,bb)-.5)),to=Math.min(w,Math.ceil(Math.max(a,bb)-.5));
   let u=au+t*(cu-au)+(from+.5-a)*du-.5,v=av+t*(cv-av)+(from+.5-a)*dv-.5;
   for(let x=from;x<to;x++,u+=du,v+=dv){
    if(u<0||v<0||v>=H-1||u>=W-1){out[y*w+x]=0xff000000;continue}let xx=u|0,yy=v|0,off=xx+yy*W,lx=((u-xx)*256)|0,ly=((v-yy)*256)|0;
    let a=tex[off],b=tex[off+1],c=tex[off+W],d=tex[off+W+1];
    let a1=(((a&0xff00ff)*(256-lx)+(b&0xff00ff)*lx)>>>8)&0xff00ff,b1=(((c&0xff00ff)*(256-lx)+(d&0xff00ff)*lx)>>>8)&0xff00ff;
    let green=((((a&65280)*(256-lx)+(b&65280)*lx)*(256-ly)+((c&65280)*(256-lx)+(d&65280)*lx)*ly)>>>16)&65280;
    out[y*w+x]=0xff000000|green|((((256-ly)*a1+ly*b1)>>>8)&0xff00ff)
   }
  }
 }
 return function(){
  const w=solid.width,h=solid.height;
  if(!img||img.width!==w||img.height!==h){img=b.createImageData(w,h);out=new Uint32Array(img.data.buffer)}
  for(let n=0;n<2;n++){
   const pixels=new Uint32Array(patches[n].getContext('2d').getImageData(0,0,210,116).data.buffer);
   for(let y=0;y<116;y++)tex.set(pixels.subarray(210*y,210*(y+1)),(eyes[n].y-58+y)*W+eyes[n].x-105)
  }
  out.fill(0xff000000);for(let i=0;i<idx.length;i+=3)triangle(idx[i],idx[i+1],idx[i+2],w,h);
  b.putImageData(img,0,0)
 }
}
let paint,gl,yaw=0,pitch=0,roll=0,gx=0,gy=0,attention=0,smile=0,speech=0,tilt=0,lift=0,breath=0,lookX=0,lookY=0,lastMove=-20,blinkAt=2.1,blink=0,nextLook=1.3,subX=0,subY=0,hold=0;
function pose(dt){
 const t=clock,follow=1-smooth((t-lastMove-1.6)/1.8),thinking=state==='think',talk=state==='speak',listen=state==='listen';
 if(t>blinkAt+.27){blinkAt=t+2.6+rand()*3.24;if(rand()<.15)blinkAt=t+.19}
 const since=t-blinkAt;
 blink=smooth(since/.086)*(1-smooth((since-.103)/.158));
 if(t>nextLook){nextLook=t+rand()*1.72+.55;subX=rand()*4.6-2.3;subY=rand()*2.4-1.2}
 let dirX=follow*lookX,dirY=follow*lookY;
 if(thinking){dirX=-.65;dirY=-.62}
 if(talk||listen){dirX*=.35;dirY*=.35}
 const damp=k=>1-exp(-k*dt);
 gx+=damp(20)*(subX+dirX*10-gx);gy+=damp(18)*(subY+dirY*5.4-gy);
 attention+=damp(6)*((listen?1:0)-attention);
 lift+=damp(6)*((thinking?1:0)-lift);
 const beat=talk?.52+.24*sin(phase*18.6)+.21*sin(phase*28.5+1)+.09*sin(phase*42):0;
 speech+=damp(24)*(clamp(beat)-speech);
 smile+=damp(4)*(.05+.046*sin(t*.83)+(listen?.34:talk?.46:0)-smile);
 yaw+=damp(3.2)*(.013*sin(t*.73)+.006*sin(t*1.41)+dirX*.055-yaw);
 pitch+=damp(4.5)*(.008*sin(t*1.2)+dirY*.033+.031*attention*sin(phase*3.1)-pitch);
 roll+=damp(3)*(.008*sin(t*.64)-attention*.024+lift*.018+.008*dirX-roll);
 breath=sin(t*1.51)*2.6;tilt=attention*6+breath;

 const sy=sin(yaw),cy=cos(yaw),sx=sin(pitch),cx=cos(pitch),sz=sin(roll),cz=cos(roll);
 for(let i=0;i<N;i++){
  const p=verts[i],j=i/cols|0;
  let jaw=speech*p.jaw;
  let u=p.u-p.corner*smile*9+p.lip*speech*3-jaw*3;
  let v=p.v-p.brow*(attention*6+lift*9+smile*1.5)-smile*(p.corner*12+p.cheek*4)+jaw*10;
  if(j===68)v-=p.part*speech*3.7;
  if(j===69)v+=p.part*speech*13;
  if(j===70)v+=p.part*speech*8;
  if(j===71)v+=p.part*speech*3;
  let z=p.depth-jaw*6+tilt;
  let X=u*cy+z*sy,Z=z*cy-u*sy,Y=v*cx+Z*sx;Z=Z*cx-v*sx;
  const scale=2200/(2200-Z+p.depth),x=(X*cz-Y*sz)*scale,y=(X*sz+Y*cz)*scale;
  points[i*3]=p.x+(x-p.u)*p.cut;points[i*3+1]=p.y+(y-p.v+breath)*p.cut;
  points[i*3+2]=Z*p.cut
 }
}

function glow(ctx,x,y,r,alpha,shade='51,156,255'){
 let grad=ctx.createRadialGradient(x,y,0,x,y,r);
 grad.addColorStop(0,'rgba(189,248,255,'+alpha+')');grad.addColorStop(.21,'rgba('+shade+','+(alpha*.8)+')');grad.addColorStop(1,'rgba('+shade+',0)');ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r)
}

const stars=[],lipDots=Array.from({length:19},(_,i)=>bind(1042+i*8,lipLine(1042+i*8)));
const rails=[
[[535,42],[609,88],[684,138],[835,165],[914,222],[970,209],[1051,155]],
[[555,114],[609,88],[685,53],[754,85],[853,92],[933,102],[977,89],[1029,59]],
[[565,165],[592,168],[684,138],[764,109],[835,165],[853,92],[888,34]],
[[555,209],[592,168],[634,220],[704,280],[805,303],[845,245],[914,222],[933,102]],
[[592,287],[641,287],[704,280],[769,364],[805,303],[845,245],[835,165],[764,109]],
[[560,344],[640,405],[704,280],[688,206],[684,138],[685,53]],
[[548,409],[640,405],[769,364],[826,462],[881,488],[923,507],[971,500]],
[[615,475],[661,463],[747,466],[826,462],[840,528],[934,592],[992,555]],
[[600,536],[640,405],[661,463],[708,501],[747,466],[769,364],[813,410],[826,462]],
[[546,580],[600,536],[647,537],[735,594],[741,536],[747,466],[826,462],[769,364]],
[[622,664],[735,594],[840,528],[872,602],[934,592],[946,645]],
[[638,748],[622,664],[704,688],[735,594],[870,680],[928,633]],
[[668,779],[704,688],[753,682],[870,680],[896,749],[960,768]],
[[695,806],[765,752],[753,682],[735,594],[741,536],[840,528],[870,680]],
[[707,882],[751,836],[765,752],[870,680],[845,748],[831,803],[834,845]],
[[735,916],[707,882],[695,806],[668,779],[765,752],[831,803],[866,835],[909,828]]
].map((path,i)=>{
 let [x,y]=path[0],Y=y+(y-484)*.21;
 return {path:path.map(p=>bind(...p)),x,y,Y,dist:Math.hypot(x-15,y-Y),sp:.14+.09*rand(),delay:rand(),phase:rand()*8}
});
const dotCanvas=document.createElement('canvas');dotCanvas.width=dotCanvas.height=96;
glow(dotCanvas.getContext('2d'),48,48,48,1,'33,156,255');
function point(x,y,r,alpha=1){g.globalAlpha=Math.min(1,Math.max(0,alpha));g.drawImage(dotCanvas,x-r,y-r,2*r,2*r)}
function trace(t,E){
 const px=.44+gx*.025,py=.28+gy*.024;
 const focus=state==='think',talk=state==='speak',listening=state==='listen';
 g.setTransform(spark.width/1536,0,0,spark.height/1024,0,0);
 g.clearRect(0,0,1536,1024);g.globalCompositeOperation='lighter';
 const sweep=(time*.128%1)*1780-220;
 g.fillStyle='#abf3ff';
 for(const p of stars){
  let x=pos(p.link,0),y=pos(p.link,1);
  let d=x+.23*(y-500)+p.z*.68,dist=Math.abs(sweep-d);
  let u=Math.sin(time*p.s+p.f),ridge=Math.max(0,1-dist/74);
  const a=p.v*(.35+.32*u+ridge*1.6+E*.33),r=p.r*(.64+ridge*1.34+.42*E);
  if(a<.14)continue;
  g.globalAlpha=Math.min(.99,a);g.fillRect(x+u*1.8+(px-.44)*p.z*.18,y+(py-.28)*p.z*.19,r,r)
 }
 g.strokeStyle='#49d0ff';g.font='19px monospace';g.textAlign='center';g.textBaseline='middle';
 for(let i=0;i<rails.length;i++){
  const {path,x,y,Y,delay,sp,phase}=rails[i];
  const progress=(time*sp+delay)%1;
  let u=talk?1-progress:progress;
  let xx=15+(x-15)*u,yy=Y+(y-Y)*u;
  let a=(.7+.3*Math.cos(phase+t))*Math.min(1,u*7)*(.68+.32*E);
  let tail=talk?1:-1;g.lineWidth=1.6;
  for(let k=0;k<8;k++){
   let x1=xx+tail*k*12,y1=yy+tail*k*12*(y-Y)/(x-15);
   g.globalAlpha=a*(1-k/8)*.72;g.beginPath();g.moveTo(x1,y1);g.lineTo(x1+tail*12,y1+tail*12*(y-Y)/(x-15));g.stroke()
  }
  point(xx,yy,18+E*14,a);g.fillStyle='#a1f3ff';g.globalAlpha=a;
  g.fillRect(xx-4,yy-1.6,8,3.2);
  if(i%3!==1){
   for(let j=0;j<5;j++){
    const dx=xx+tail*(26+j*17);if(dx<27||dx>x)continue;
    g.globalAlpha=a*(.98-j*.16);g.fillText((Math.floor(time*2.7+j*3.23+i*13)%2)+'',dx,yy+tail*(26+j*17)*(y-Y)/(x-15)-13)
   }
  }
  let f=(time*(sp+.055)+phase)%1;if(talk)f=1-f;
  const n=path.length-1,loc=f*n,seg=Math.min(n-1,Math.floor(loc)),m=loc-seg;
  const x0=pos(path[seg],0),y0=pos(path[seg],1),x1=pos(path[seg+1],0),y1=pos(path[seg+1],1);
  const cx=x0+(x1-x0)*m,cy=y0+(y1-y0)*m;
  g.lineWidth=1.8+E*.8;g.globalAlpha=.32+.38*E;g.beginPath();g.moveTo(x0,y0);g.lineTo(cx,cy);g.stroke();
  point(cx,cy,20+E*18,.97);g.fillStyle='#dbfaff';g.globalAlpha=.94;g.beginPath();g.arc(cx,cy,2.7+E*1.82,0,tau);g.fill();
  point(x1,y1,44+24*E,(m**3)*.84);
  const front=1-Math.abs(.5-progress)*2;
  if(focus||listening)point(x,y,54,front*.64)
 }
 // Project currents of data in a shallow 3D funnel, converging at the temple.
 for(let i=0;i<196;i++){
  const frac=(i*.618034+time*(.052+.013*(i%4)))%1;
  const u=talk?1-frac:frac,phi=i*2.407+u*.44+.21*Math.sin(t*.52+i%6);
  const r=(.8+(i%7)*.043)*(478-u*165),dy=Math.sin(phi)*r,z=Math.cos(phi)*r;
  const scale=1420/(1420-z);
  const v=(18+u*728),x=v+(v-730)*(scale-1)*.52+z*.17*(px-.44),y=463+dy*scale+z*(py-.28)*.18;
  if(y<34||y>965||x<20)continue;
  const a=Math.sin(pi*u)*(.58+E*.3);
  if(i%7===0)point(x,y,(12+E*10)*scale,a);
  g.globalAlpha=Math.min(.97,scale*a);g.fillStyle=i%3?'#3a8bff':'#8de6ff';
  g.fillRect(x,y,(1.9+E*4)*scale,1.9*scale)
 }
 for(let n=0;n<eyes.length;n++){
  const e=eyes[n],x=pos(e.p,0)+gx*e.speed,y=pos(e.p,1)+gy*(n?.82:1),r=n?20:25,k=n?.78:.99;
  if(blink>.14)continue;
  const beat=.5+.5*Math.sin(t*2.1);
  point(x,y,57+9*beat,.14+.14*beat+E*.3);
  point(x+4+(px-.44)*9,y-12+(py-.28)*7,9+beat*6,.83);
  g.strokeStyle='#75efff';g.lineWidth=1.75+E*1.6;g.globalAlpha=.65+E*.31;
  for(let j=0;j<3;j++){
   let a=time*1.09+tau*j/3;g.beginPath();g.ellipse(x,y,r*k,r,.14,a,a+.77+E*.67);g.stroke()
  }
 }
 if(talk){
  let v=(1+Math.sin(time*5.7))*.5;
  for(let i=0;i<19;i++){let x=i/18;let a=Math.sin(x*pi);let p=lipDots[i];point(pos(p,0),pos(p,1),10+v*a*12,a*(.18+.48*v))}
 }
 g.globalAlpha=1;
}

function runWave(t,E){
 const w=wave.width,h=wave.height,z=w/1200;
 q.clearRect(0,0,w,h);q.globalCompositeOperation='lighter';
 const grad=q.createLinearGradient(0,0,w,0);
 [[0,'#1a5dff'],[.11,'#4590ff'],[.31,'#2558ff'],[.56,'#31ccff'],[.76,'#2c78ff'],[1,'#3339ab']].forEach(([f,c])=>grad.addColorStop(f,c));q.strokeStyle=q.fillStyle=grad;
 const v=(u,j)=>h*(.645+.086*Math.sin(u*17-t*1.12+j*.077)+.075*Math.sin(u*26+t*.82-j*.17)+j*.003-.135*Math.exp(-((u-.70)**2)*50)+.054*Math.sin(u*11+t)+E*(.039+.041*Math.cos(t*9))*Math.sin(31*u+time*2)*Math.sin(u*pi));
 for(let j=0;j<20;j++){
  q.lineWidth=(j===5?1.42:.58)*z;q.globalAlpha=j===5?.96:.175;q.beginPath();
  for(let i=0;i<=280;i++)q.lineTo(w*i/280,v(i/280,j));q.stroke();
  q.globalAlpha=.45;
  for(let i=0;i<170;i++){let u=(i/170+time*.02)%1;q.fillRect(u*w,v(u,j),1.25*z,1.3*z)}
 }
 q.globalAlpha=1;
 for(let i=0;i<7;i++){const u=(time*.093+i*.144)%1;glow(q,w*u,v(u,5),z*(11+E*14),.87)}
}

function staticFallback(){
 ready=false;cancelAnimationFrame(frame);frame=0;face.style.visibility='visible';solid.hidden=spark.hidden=wave.hidden=true;solid.dataset.renderer='static';
}
function render(dt=0){
 if(!ready)return;
 try{pose(dt);for(let i=0;i<2;i++)eyePaint(i,blink,gx,gy,clock,smile);paint();trace(clock,intensity);runWave(clock,intensity);needsPaint=false}catch{staticFallback()}
}
function resize(){
 let d=Math.min(2,window.devicePixelRatio||1);
 for(let el of [solid,spark,wave]){
  const box=el.getBoundingClientRect();
  const scale=el===solid?Math.min(gl?2.55:1.8,(gl?1780:1260)/Math.max(1,box.width)):d;
  const w=Math.max(1,Math.round(box.width*scale)),h=Math.max(1,Math.round(box.height*scale));
  if(el.width!==w||el.height!==h){el.width=w;el.height=h;needsPaint=true}
 }
 if(ready&&visible&&!document.hidden&&needsPaint)render()
}
function canRun(){return ready&&visible&&!pause&&!document.hidden}
function draw(ts){
 frame=0;if(!canRun())return;
 if(ts-last>30){
  const dt=Math.min(.07,(ts-last)*.001);last=ts;clock+=dt;phase+=dt;
  intensity+=((state==='idle'?0:state==='think'?1:state==='listen'?.62:.87)-intensity)*dt*6;time+=dt*(1+intensity*1.45);render(dt)
 }
 if(canRun())frame=requestAnimationFrame(draw)
}
function start(){
 if(frame)cancelAnimationFrame(frame);frame=0;last=performance.now();
 if(ready&&visible&&!document.hidden&&needsPaint)render();
 if(canRun())frame=requestAnimationFrame(draw)
}
function updateMotion(){pause=manualPause||motionPreference.matches;document.body.classList.toggle('pause',pause);start()}
window.scene={set(s){if(s!==state){phase=0;if(s==='think'||s==='idle')blinkAt=clock+.12}state=s;document.body.dataset.state=s},pause(on){manualPause=on;updateMotion()},paused(){return pause}};
motionPreference.addEventListener('change',updateMotion);updateMotion();
const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(stage);resizeObserver.observe(wave);
const intersection=new IntersectionObserver(es=>{visible=es[0].isIntersecting;start()});intersection.observe(stage);
document.addEventListener('visibilitychange',start);
window.addEventListener('pagehide',event=>{cancelAnimationFrame(frame);frame=0;if(!event.persisted){resizeObserver.disconnect();intersection.disconnect();document.removeEventListener('visibilitychange',start);motionPreference.removeEventListener('change',updateMotion)}});
window.addEventListener('pageshow',event=>{if(event.persisted)start()});
window.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||!visible||pause||document.querySelector('dialog[open]'))return;
 const b=stage.getBoundingClientRect();
 lookX=clamp((e.clientX-b.x-b.width*.65)/(b.width*.63),-1,1);lookY=clamp((e.clientY-b.y-b.height*.39)/(b.height*.8),-1,1);lastMove=clock
},{passive:true});
document.documentElement.addEventListener('pointerleave',()=>lastMove=-20);
function load(){
 if(ready||!face.naturalWidth)return;
 try{eyeInit();
 const c=document.createElement('canvas');c.width=768;c.height=512;let k=c.getContext('2d');k.drawImage(face,0,0,768,512);const a=k.getImageData(0,0,768,512).data;
 for(let i=0;i<59000;i++){
  const x=rand()*1536,y=rand()*1024,col=(Math.floor(y/2)*768+Math.floor(x/2))*4,v=(a[col+2]*.75+a[col+1]*.25)/255;
  if(v<.26||rand()>.42)continue;
  const z=Math.sqrt(Math.max(0,1-((x-919)/364)**2-((y-476)/481)**2))*90;
  if((Math.abs(x-985)<69&&Math.abs(y-392)<37)||(Math.abs(x-1185)<34&&Math.abs(y-421)<27))continue;stars.push({link:bind(x,y),x,y,v,z,f:rand()*8,r:1+rand()*2.9,s:rand()*1.7+.45})
 }
 gl=context(solid,'webgl',{alpha:false,antialias:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
 if(gl){
  try{paint=GPU(gl)}catch{
   // A Canvas with an acquired WebGL context cannot also acquire a 2D context.
   const replacement=solid.cloneNode(false);solid.replaceWith(replacement);solid=replacement;gl=null;
  }
 }
 if(!gl){try{paint=CPU()}catch{staticFallback();return}}
 solid.dataset.renderer=gl?'webgl':'software';
 solid.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;start();face.style.visibility='visible';solid.style.visibility='hidden';spark.style.visibility='hidden';solid.dataset.renderer='static'});
 solid.addEventListener('webglcontextrestored',()=>{try{paint=GPU(gl);ready=true;needsPaint=true;solid.style.visibility='visible';spark.style.visibility='visible';solid.dataset.renderer='webgl';resize();if(ready)face.style.visibility='hidden';start()}catch{staticFallback()}});
 ready=true;needsPaint=true;resize();if(ready)face.style.visibility='hidden';start()}catch{staticFallback()}
}
if(face.complete)load();else face.addEventListener('load',load)
})();
