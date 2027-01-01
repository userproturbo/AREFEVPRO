'use strict';
// Millimetre-like model units. X = axle, Y = up, +Z = robot's front.
const AP_RIG = {track:344, radius:218, hub:252, pin:75, mountX:154, mountZ:93, socket:686, headBase:729,
                flight:149, separation:174, home:-30, elevation:.143, span:1460, floor:1118, cx:615, cy:650};
function apPose(time,pointer=0){
 const u=time%14;
 function ramp(a,b){const x=Math.min(1,Math.max(0,(u-a)/(b-a)));return x*x*x*(10+x*(6*x-15))}
 const left=ramp(.36,1.86)-ramp(12.05,13.74),right=ramp(.62,2.1)-ramp(11.86,13.46);
 const head=ramp(1.82,3.38)-ramp(10.63,11.98);
 const live=ramp(3.35,3.68)-ramp(10.28,10.6);
 const angle=AP_RIG.home+61*(ramp(3.87,6.65)-ramp(7.06,10.15))+pointer*live*4;
 const yaw=angle*Math.PI/180;
 const spin=-(angle-AP_RIG.home)*Math.PI/180*AP_RIG.track/AP_RIG.radius;
 return {yaw,spin,left:(1-left)*AP_RIG.separation,right:(1-right)*AP_RIG.separation,
  lift:(1-head)*AP_RIG.flight,live,phase:u};
}
function apProject(x,y,z,pose){
 const {cx,floor,elevation:h}=AP_RIG,c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
 return [cx+c*x+s*z,floor-y*Math.sqrt(1-h*h)+h*(c*z-s*x)];
}
function apMesh(){
 const {cos:C,sin:S,PI:p,hypot}=Math,q=p*2;
 const {track:T,radius:R,hub:U,mountX,mountZ,socket,headBase:B}=AP_RIG;
 // Material rgb is the diffuse tint. The fourth value selects a BRDF in the fragment shader.
 const alu=[.48,.615,.83,1],nickel=[.27,.39,.61,1],steel=[.135,.19,.32,1],
  black=[.035,.056,.097,2],rubber=[.033,.05,.089,3],trim=[.07,.124,.23,2],
  blue=[.06,.48,1,4],bright=[.23,.92,1,4],lens=[.01,.07,.29,5],orange=[.87,.29,.054,6],
  gold=[.81,.51,.19,6],pcb=[.025,.108,.238,0],chip=[.028,.036,.068,0],ink=[.38,.66,.85,0];
 let group=0,n=0,buf=new Float32Array(11*240000);
 function v(x,y,z,i,j,k,m){
  if(n+11>buf.length){let b=new Float32Array(buf.length*2);b.set(buf);buf=b}
  buf[n++]=x;buf[n++]=y;buf[n++]=z;buf[n++]=i;buf[n++]=j;buf[n++]=k;
  buf[n++]=m[0];buf[n++]=m[1];buf[n++]=m[2];buf[n++]=m[3];buf[n++]=group
 }
 function quad(a,b,c,d,m){v(...a,m);v(...b,m);v(...c,m);v(...a,m);v(...c,m);v(...d,m)}
 const unit=(a,b,c)=>{const l=hypot(a,b,c)||1;return [a/l,b/l,c/l]};
 // Bevelled, optionally swept extrusion. The fillets carry their real surface normals.
 function box(x,y,z,w,h,d,m,r=0,sweep=0){
  r=Math.min(w/2,h/2,d/2,r);
  const a=[w/2,h/2,d/2],slope=sweep/h;
  for(let f=0;f<3;f++)for(const side of [-1,1]){
   const j=(f+1)%3,k=(f+2)%3;
   const cuts=b=>{
    if(r>=10){
     const inner=b-r, out=[inner,inner+.32*r,inner+.59*r,inner+.81*r,inner+r];
     return [...out.slice(inner?0:1).reverse().map(v=>-v),...out];
    }
    return !r?[-b,b]:(b===r?[-r,-r*.55,0,r*.55,r]:[-b,-b+r,b-r,b]);};
   const u=cuts(a[j]),l=cuts(a[k]);
   function point(A,L){
    const t=[0,0,0],normal=[0,0,0]; t[f]=side*a[f];t[j]=A;t[k]=L;
    if(r){
     for(let i=0;i<3;i++){const c=Math.max(r-a[i],Math.min(a[i]-r,t[i]));normal[i]=t[i]-c;t[i]=c}
     const len=hypot(...normal);
     for(let i=0;i<3;i++){normal[i]/=len;t[i]+=r*normal[i]}
    }else normal[f]=side;
    return [x+t[0],y+t[1],z+t[2]+slope*t[1],...unit(normal[0],normal[1]-normal[2]*slope,normal[2])]
   }
   for(let i=1;i<u.length;i++)for(let j=1;j<l.length;j++)quad(point(u[i-1],l[j-1]),point(u[i],l[j-1]),point(u[i],l[j]),point(u[i-1],l[j]),m)
  }
 }
 // Turned parts. Each profile is [distance along axis, radius].
 function turn(axis,x,y,z,profile,m,count=48){
  const point=([a,r],h,da,dr)=>{
   const u=r*C(h),b=r*S(h),i=dr*C(h),j=dr*S(h);
   if(axis===0)return [x+a,y+u,z+b,da,i,j];
   if(axis===1)return [x+u,y+a,z+b,i,da,j];
   return [x+u,y+b,z+a,i,j,da]
  };
  for(let i=1;i<profile.length;i++){
   const a=profile[i-1],b=profile[i],len=hypot(b[0]-a[0],b[1]-a[1])||1;
   const dn=(a[1]-b[1])/len,dr=(b[0]-a[0])/len;
   let A=point(a,0,dn,dr),B=point(b,0,dn,dr);
   for(let j=1;j<=count;j++){
    const h=q*j/count,D=point(a,h,dn,dr),E=point(b,h,dn,dr);
    quad(A,B,E,D,m);A=D;B=E;
   }
  }
 }
 function cyl(axis,x,y,z,r,len,m,bevel=0,steps=32,hole=0){
  const d=len/2,e=Math.min(bevel,r-hole,d),pr=[[-d,hole]];
  if(e)pr.push([-d,r-e]);pr.push([-d+e,r],[d-e,r]);if(e)pr.push([d,r-e]);
  pr.push([d,hole]);if(hole)pr.push(pr[0]);
  turn(axis,x,y,z,pr,m,steps)
 }
 function screw(axis,x,y,z,dir,r=7){
  const center=[x,y,z];cyl(axis,...center,r,4,nickel,1.3,12);center[axis]+=2.12;cyl(axis,...center,r*.5,.6,chip,0,6);
 }
 function wire(ctrl,r,m){
  const pnt=t=>ctrl[0].map((x,i)=>x*(1-t)**3+3*ctrl[1][i]*t*(1-t)**2+3*ctrl[2][i]*t*t*(1-t)+ctrl[3][i]*t**3);
  const cross=(a,b)=>unit(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]);
  let old,ref=[0,1,0];
  for(let i=0;i<=24;i++){
   let t=i/24,P=pnt(t),A=pnt(t+.001),B=pnt(t-.001),dir=unit(...A.map((v,k)=>v-B[k]));
   let bin=cross(dir,ref);ref=cross(bin,dir);let row=[];
   for(let j=0;j<=9;j++){
    const n=bin.map((v,k)=>v*C(q*j/9)+ref[k]*S(q*j/9));
    row.push([...P.map((v,k)=>v+r*n[k]),...n]);
    if(old&&j)quad(old[j-1],old[j],row[j],row[j-1],m)
   }
   old=row;
  }
 }
 // Opposed gear motors and their concentric shafts. Motor ends at 232, stub seats in hub.
 for(const d of [-1,1]){
  cyl(0,d*109,R,0,70,196,nickel,6,56);
  for(const [x,r,w,m] of [[15,72,16,steel],[38,72,4,alu],[126,72,7,black],[153,74,37,steel],[181,76,15,nickel],[199,74,19,black],[217,61,24,alu],[228,41,12,steel],[233,29,6,nickel]]){
   cyl(0,d*x,R,0,r,w,m,2,48)
  }
  cyl(0,d*(234+AP_RIG.pin/2),R,0,17,AP_RIG.pin,alu,2,32);
  for(let i=0;i<9;i++)cyl(0,d*268,R+16*C(i*q/9),16*S(i*q/9),2.1,62,steel,0,6);
  for(let i=0;i<6;i++)screw(0,d*230,R+50*C(q*i/6),50*S(q*i/6),d,5);
  box(172*d,293,0,62,56,126,steel,6);
  box(174*d,330,25,82,72,242,nickel,8);
  // A pair of braces on each side supports the upper shelf.
  for(const f of [-1,1]){
   box(204*d,485,f*105,20,293,41,alu,5,-f*72);
   for(const y of [365,485,605])screw(0,216*d,y,f*(105-(y-485)*72/293),d,9);
  }
  box(d*204,621,0,22,44,192,nickel,5);
  box(d*204,357,0,22,45,300,nickel,5);
  for(const z of [-117,117])screw(0,217*d,357,z,d);
 }
 cyl(0,0,R,0,58,26,black,4);
 box(0,349,0,440,29,315,steel,6);
 box(0,357,152,426,55,18,alu,6);
 for(const d of [-1,1])screw(2,187*d,357,163,1,10);
 box(0,634,0,425,24,245,nickel,6);
 box(0,638,0,430,8,248,alu,3);
 box(0,631,123,296,7,3,black);
 for(const x of [-170,170])for(const z of [-57,57])screw(1,x,647,z,1,6);
 for(const d of [-1,1]){
  box(167*d,331,159,55,14,9,steel,2);
  for(const z of [-78,78])screw(0,d*216,621,z,d,6);
  for(let i=0;i<3;i++)box(d*(98+i*17),357,162,9,5,3,steel);
  for(const y of [416,478,548]){
   box(0,y,-96,272,20,46,chip);
   for(let j=0;j<4;j++)box(d*162,y+20,-35+j*21,11,30,12,steel);
  }
  box(136*d,474,-70,15,212,16,steel);
 }
 box(0,356,162,102,18,4,steel,2);
 for(let i=0;i<5;i++)box(15*i-30,356,165,8,5,2,i===2?bright:blue);
 // All four sockets have a barrel and a receiving lip with a physical bore.
 for(const d of [-1,1])for(const f of [-1,1]){
  const x=d*mountX,z=f*mountZ;
  cyl(1,x,652,z,24,14,steel,2,32,10);
  cyl(1,x,669,z,16,34,alu,1,32,10);
  cyl(1,x,socket-4,z,20,8,nickel,1,32,10);
  cyl(1,x,678,z,18,3,black,0,32,10);
 }
 for(const x of [-151,151])for(const z of [-94,94]){
  cyl(1,x,491,z,9,270,nickel,1,16);
  for(let j=0;j<3;j++)cyl(1,x,393+j*84,z,14,19,gold,1,6);
 }
 // PCBs, pin headers, ports, cables and the front status bar.
 for(let j=0;j<3;j++){
  const y=405+84*j;
  box(0,y,0,340,9,227,pcb,1.3);
  box(0,y+1,114,327,2.1,1,ink);
  for(const d of [-1,1]){
   box(d*79,y+14,95,89,18,26,black,2);
   for(let i=0;i<11;i++)box(d*(39+8*i),y+18,108,3,22,3,gold);
  }
  box(0,y+15,63,59,18,60,chip,1);
  for(let i=-5;i<6;i++)box(i*5,y+11,96,2,7,8,alu);
  for(const x of [-124,126]){cyl(1,x,y+23,61,13,39,black,2,16);cyl(1,x,y+43,61,11,2,alu,0,16)}
  box(0,y+30,-49,206,49,64,chip,4);
  for(let i=0;i<9;i++)box(i*14-60,y+28,-14,9,6,12,ink);
 }
 box(0,531,111,270,53,12,pcb,3);
 box(-69,534,121,88,41,17,alu,3);
 for(let i=0;i<5;i++)box(-69,520+7*i,131,75,3,6,steel);
 box(74,533,122,55,34,10,chip);
 for(let i=0;i<9;i++)for(const d of [-1,1])box(50+6*i,533+d*20,122,2,7,6,alu);
 for(let i=0;i<3;i++){
  box(i*17-19,510,121,13,11,7,steel);
  box(i*17-19,510,126,9,7,4,bright);
 }
 for(const d of [-1,1])for(let i=0;i<4;i++){
  const x=d*(112+i*12),z=82-i*16;
  wire([[x,578,z],[x,719,z+180],[d*(227-i*7),679,160],[d*(142+i*7),417,120]],4.6,[orange,gold,black,orange][i]);
 }
 for(let i=0;i<3;i++){
  cyl(2,75+i*12,224,69,6,8,black,1,12);
  wire([[i*9,401,87],[i*9,250,124],[74+i*12,294,95],[75+i*12,224,70]],3.5,[orange,black,gold][i]);}
 // The bottom of each shoulder sits precisely on the corresponding socket.
 group=1;
 for(const d of [-1,1])for(const f of [-1,1]){
  const x=d*mountX,z=f*mountZ;
  cyl(1,x,B-2,z,24,10,black,2);
  cyl(1,x,(B+socket)/2,z,14,B-socket,alu,1);
  cyl(1,x,socket+4,z,18,8,nickel,1);
  cyl(1,x,socket-10,z,9,24,steel,1);
 }
 box(0,B+16,0,391,32,231,black,12);
 box(0,B+95,0,432,168,271,alu,59);
 box(0,B+88,0,417,137,281,nickel,41);
 box(0,B+90,134,340,122,54,steel,26);
 box(0,B+90,140,324,113,51,black,25);
 // Recessed camera and a knurled focusing ring.
 for(const [z,r,len,m] of [[152,66,21,nickel],[161,61,24,black],[175,56,9,steel],[179,51,10,black],[183,46,5,blue],[185,42,5,black],[187,38,5,lens],[190,26,3,blue],[191,23,4,lens],[194,12,3,bright]]){
  cyl(2,0,B+90,z,r,len,m,2,64)
 }
 turn(2,0,B+90,0,[[192,36],[198,31],[202,24],[205,16],[207,10],[208,0]],lens,64);
 cyl(2,0,B+90,208,10,3,bright,1.3,36);
 for(const d of [-1,1]){
  for(const z of [-70,70])for(const y of [55,123])screw(0,d*214,B+y,z,d,10);
  for(const y of [64,115])screw(2,d*171,B+y,136,1,6);
  for(let i=0;i<5;i++)box(d*(92+9*i),B+89,166,4,30-i*3,3,trim);
  box(d*112,B+56,166,32,3,2,blue);
  for(let i=0;i<6;i++)box(d*215,B+87,-33+13*i,3,45,6,steel);
 }
 // Paired wheels share exactly the motor centreline. Hub bores are open at the inboard faces.
 for(const d of [-1,1]){
  group=d===-1?2:3;
  const x=d*T;
  cyl(0,x,R,0,156,132,black,6,64,59);
  cyl(0,d*((U+T+89)/2),R,0,60,T+89-U,nickel,5,48,20);
  cyl(0,d*(U+32),R,0,21,64,chip,0,32,19.5);
  cyl(0,d*(U+69),R,0,22,6,chip);
  cyl(0,d*(U-2),R,0,31,5,steel,1,48,20);
  for(const side of [-1,1]){
   const f=d*side;
   cyl(0,x+f*72,R,0,151,20,steel,3,64,133);
   cyl(0,x+f*85,R,0,142,8,blue,1,72,136);
   cyl(0,x+f*80,R,0,121,7,nickel,2,64,113);
   cyl(0,x+f*81,R,0,75,11,steel,2,48,60);
   for(let i=0;i<8;i++){
    const a=i*q/8;
    cyl(0,x+f*73,R+94*C(a),94*S(a),13,18,black,2,16);
    screw(0,x+f*84,R+94*C(a),94*S(a),f,8);
   }
  }
  for(let i=0;i<12;i++){
   const a=q*i/12;
   cyl(0,x+d*90,R+127*C(a),127*S(a),3.7,4,i===0?bright:nickel,0,8);
  }
  cyl(0,x+d*94,R,0,53,17,steel,3,48);
  cyl(0,x+d*104,R,0,45,9,alu,3,48);
  cyl(0,x+d*110,R,0,19,5,nickel,1,6);
  cyl(0,x+d*113,R,0,12,3,chip,1,6);
  const carcass=[[-92,146],[-92,166],[-89,182],[-79,197],[-65,205],[-43,207],[43,207],[65,205],[79,197],[89,182],[92,166],[92,146],[85,141],[-85,141],[-92,146]];
  turn(0,x,R,0,carcass,rubber,80);
  for(const f of [-1,1]){
   cyl(0,x+f*92,R,0,170,3,trim,1,80,167);
   cyl(0,x+f*92,R,0,155,4,steel,1,80,150);
  }
  // Individually bevelled directional tread blocks that follow the wheel's roll.
  for(let i=0;i<30;i++)for(const f of [-1,1]){
   const a=q*i/30;
   function layer(o,shrink){
    return [[2+shrink,-.091+shrink*.004],[60-shrink,-.031+shrink*.004],[60-shrink,.144-shrink*.004],[2+shrink,.084-shrink*.004]].map(([u,b])=>[x+f*u,R+C(a+b)*o,S(a+b)*o]);
   }
   const A=layer(203,0),D=layer(R-2,0),E=layer(R,2.4);
   function tread(i,h,bevel){
    const j=(i+1)%4,v=bevel?D:A,w=bevel?E:D;
    return h===0?v[i]:h===1?v[j]:h===2?w[j]:w[i]
   }
   for(let j=0;j<4;j++)for(let b=0;b<2;b++){
    const points=[0,1,2,3].map(h=>tread(j,h,b));
    const a=points[0],u=points[1].map((e,l)=>e-a[l]),v=points[3].map((e,l)=>e-a[l]);
    const n=unit(-f*(u[1]*v[2]-u[2]*v[1]),-f*(u[2]*v[0]-u[0]*v[2]),-f*(u[0]*v[1]-u[1]*v[0]));
    quad(...points.map(t=>[...t,...n]),rubber);
   }
   quad(...E.map(t=>[...t,0,(t[1]-R)/R,t[2]/R]),rubber);
  }
 }
 return buf.slice(0,n);
}

const apVertex=`
precision highp float;
attribute vec3 pos,normal;
attribute vec4 tint;
attribute float part;
uniform vec4 motion;
uniform vec4 view;
varying vec3 N,P;
varying vec4 col;
void main(){
 vec3 a=pos,n=normal;
 if(part>1.5){
  float side=part>2.5?1.:-1.;
  float phi=side*motion.z;
  mat2 r=mat2(cos(phi),sin(phi),-sin(phi),cos(phi));
  a.yz=r*(a.yz-vec2(view.w,0.))+vec2(view.w,0.);
  n.yz=r*n.yz;
  a.x+=side*(side>0.?motion.y:motion.x);
 }else if(part>.5){a.y+=motion.w;}
 mat2 y=mat2(cos(view.x),-sin(view.x),sin(view.x),cos(view.x));
 float c=sqrt(1.-view.y*view.y);
 mat2 e=mat2(c,view.y,-view.y,c);
 a.xz=y*a.xz;n.xz=y*n.xz;
 P=a;col=tint;
 a.yz=e*a.yz;n.yz=e*n.yz;
 N=n;
 gl_Position=vec4(a.x/view.z,(a.y-468.)/view.z,-a.z/1100.,1.);
}`;
const apFragment=`
precision highp float;
varying vec3 N,P;
varying vec4 col;
uniform float charge;
float band(float x,float at,float size){
 float t=(x-at)/size;return exp(-t*t);
}
float glint(vec3 r,vec3 dir,float power){
 return pow(max(0.,dot(r,normalize(dir))),power);
}
void main(){
 vec3 n=normalize(N),v=normalize(vec3(-P.x*.00027,(430.-P.y)*.00025,1.));
 vec3 r=reflect(-v,n);
 float fr=pow(1.-abs(n.z),3.);
 float id=col.w;
 vec3 cobalt=vec3(.035,.31,1.),ice=vec3(.41,.78,1.);
 vec3 key=normalize(vec3(-.43,.68,.59));
 float kd=max(dot(n,key),0.);
 float strip=band(r.y,.64,.22)*.86+band(r.y,.35,.042)*.55+band(r.x,-.77,.065)*.97;
 float rim=band(r.x,.81,.065)+band(r.y,-.32,.08)*.42+band(r.y,.025,.038)*.54;
 float hot=glint(r,vec3(-.5,.57,.65),35.)+glint(r,vec3(.8,.33,.2),54.);
 vec3 env=(.055+.16*kd)*ice+strip*vec3(.78,.89,1.)+rim*cobalt
   +band(r.x,.98,.12)*vec3(.1,.38,1.)+glint(r,vec3(-.28,.6,-.7),15.)*vec3(.55,1.15,2.);
 float occlusion=1.-.44*smoothstep(0.,1.,(136.-P.z)/130.)*smoothstep(325.,370.,P.y)*(1.-smoothstep(570.,694.,P.y));
 vec3 color=col.rgb*(.42+.69*kd)+env*.23+fr*cobalt*.65;
 if(id>.5&&id<1.5){
  color=col.rgb*(.34+.50*kd)+env*(.32+col.r*.60)+fr*ice*.87+hot*.85;
  color+=cobalt*.105*(1.+sin(P.y*.012));
 }else if(id>1.5&&id<2.5){
  color=col.rgb*(.49+.63*kd)+env*.295+hot*.32+fr*cobalt*.81;
 }else if(id>2.5&&id<3.5){
  color=col.rgb*(.34+1.18*kd)+vec3(.069,.145,.31)*max(n.y,0.)*max(n.y,0.)
      +env*.105+hot*.13+fr*cobalt*.68;
 }else if(id>3.5&&id<4.5){
  color=col.rgb*(.39+.72*charge)+vec3(.02,.07,.29);
 }else if(id>4.5&&id<5.5){
  color=vec3(.008,.04,.22)+.27*env+hot*ice+fr*ice;
 }else if(id>5.5){
  color=col.rgb*(.53+.47*kd)+strip*vec3(.86,.61,.41)+hot*.58+fr*ice*.5;
 }
 if(id<3.5 || id>5.5){
  color+=vec3(.06,.3,1.)*pow(max(0.,dot(n,normalize(vec3(.74,.37,-.63)))),4.)*.88;
  color+=ice*.47*pow(max(0.,dot(n,normalize(vec3(-.74,.44,-.43)))),8.);
  color*=occlusion;
  float seam=band(P.y,645.,32.)+band(P.y,379.,34.)+band(P.y,723.,19.);
  color*=1.-.19*seam;
  color+=ice*.16*band(r.y,.69,.031);
  if(id>2.5) color*=.81;
  color+=vec3(.07,.38,1.)*pow(1.-abs(n.z),5.)*.46;
 }
 color=pow(max(color,vec3(0.)),vec3(1.135));
 gl_FragColor=vec4(color,1.);
}`;
function apRenderer(){
 const target=document.createElement('canvas');
 const gl=target.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:false});
 if(!gl)return null;
 const program=gl.createProgram();
 function attach(type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 attach(gl.VERTEX_SHADER,apVertex);attach(gl.FRAGMENT_SHADER,apFragment);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const mesh=apMesh(),count=mesh.length/11,buffer=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
 for(const [name,n,k] of [['pos',3,0],['normal',3,3],['tint',4,6],['part',1,10]]){
  const i=gl.getAttribLocation(program,name);
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,k*4);
 }
 const [view,motion,charge]=['view','motion','charge'].map(s=>gl.getUniformLocation(program,s));
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
 return {
  draw(p,size){
   if(gl.isContextLost())return null;
   if(target.width!==size||target.height!==size){target.width=target.height=size;gl.viewport(0,0,size,size)}
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform4f(view,p.yaw,AP_RIG.elevation,AP_RIG.span/2,AP_RIG.radius);
   gl.uniform4f(motion,p.left,p.right,p.spin,p.lift);
   gl.uniform1f(charge,p.live);
   gl.drawArrays(gl.TRIANGLES,0,count);
   return target;
  },
  destroy(){gl.deleteBuffer(buffer);gl.deleteProgram(program)}
 };
}

/* AREFEVPRO — robot assembly. One scene, one animation clock. */
function createAssemblyRobot(canvas,{image,bands,audio,initialPaused=false}) {
const g=canvas.getContext('2d',{alpha:false}),img=new Image();
const {sin,cos,min,max,floor,PI,sqrt,exp,pow}=Math,tau=2*PI;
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

const stars=[],dust=[],ripples=[];
let w,h,scale,ratio,ox,oy,left,right,top,bottom,t=0,dt=0,prev=null,raf=0,paused=initialPaused,ready=false,active=true,disposed=false;
let bass=0,mid=0,high=0,px=-500,py=-500,hit=-10,lean=0;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let compact=false,hasFrame=false,renderer;
function prepare(){
 try{renderer=apRenderer()}catch(err){console.warn('3D preview unavailable',err)}
 for(let j=0;j<620;j++)stars.push([range(-2240,2800),range(-520,1850),rnd(),range(0,tau)]);
 for(let j=0;j<570;j++)dust.push([range(0,tau),range(300,820),rnd(),range(0,tau)]);
}
function size(){
 const rect=canvas.getBoundingClientRect();
 if(!active||!rect.width||!rect.height)return;
 const nextRatio=min(2,window.devicePixelRatio||1,sqrt(2880000/(rect.width*rect.height)));
 if(w===rect.width&&h===rect.height&&ratio===nextRatio){if(ready&&!hasFrame)paint();return}
 w=rect.width;h=rect.height;ratio=nextRatio;
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 compact=w<=850;
 scale=compact?min(w/1460,h/1270):min(w*.559/1530,h/1340);
 ox=w*(compact?.5:.709)-620*scale;
 oy=h*.5-650*scale;
 left=-ox/scale;right=(w-ox)/scale;top=-oy/scale;bottom=(h-oy)/scale;
 if(ready)paint();
}
function music(){
 if(!bands||!audio)return;
 const p=audio.currentTime*30,k=min(bands.length-6,floor(p)*3);
 const f=i=>audio.paused?0:mix(bands[k+i],bands[k+i+3],p%1)/255;
 const z=1-exp(-dt*13);
 bass=mix(bass,f(0),z);mid=mix(mid,f(1),z);high=mix(high,f(2),z);
}
function backdrop(){
 g.globalAlpha=1;g.globalCompositeOperation='source-over';g.fillStyle='#010614';g.fillRect(left-1,top-1,right-left+2,bottom-top+2);
 g.globalCompositeOperation='lighter';
 bloom(635,590,2160,.35+.1*bass,blue,.83);bloom(667,556,1050,.28,cold);
 bloom(1100,700,1400,.14,indigo);bloom(270,990,1230,.17,blue);
 g.fillStyle='#9dd8ff';
 for(const [x,y,z,phase] of stars){
  g.globalAlpha=(.16+.63*z)*(.64+.36*sin(phase+t*z));g.fillRect(x,y+20*sin(t*.2+phase),2.6*z+.5,2.6*z+.5);
 }
 // Dust rises in the cylindrical projection volume.
 for(const [a,r,k,f] of dust){
  const u=(f/tau+t*(.035+k*.035))%1,x=612+cos(a+.12*t)*r,y=1140+sin(a+.12*t)*135-1150*u;
  const light=sin(u*PI)*(.6+.4*sin(4*t+f))*(.16+.75*k);
  g.globalAlpha=light;g.fillStyle=k>.75?'#94dcff':'#3083ff';g.fillRect(x,y,1.3+2*k,1.3+2*k);
  if(k>.87)bloom(x,y,29,.7*light,cold);
 }
}
function ring(x,y,r,aspect,start,end,color,lineWidth,opacity){
 g.beginPath();g.ellipse(x,y,r,r*aspect,0,start,end);g.strokeStyle=color;g.lineWidth=lineWidth;g.globalAlpha=sat(opacity);g.stroke();
}
function platform(){
 const x=615,y=1118;
 bloom(x,y,1700,.72,blue,.26);bloom(x,y,1320,.53,cold,.125);
 for(let j=0;j<7;j++){
  const r=[455,475,501,555,562,652,748][j];
  ring(x,y,r,.188,0,tau,'#328fff',j===3?4:1.75,[.45,.65,.32,.88,.4,.32,.14][j]);
  if(j===3)ring(x,y,r,.188,0,tau,'#2078ff',15,.18);
  const a=t*(j%2?.46:-.38)+j*2;
  for(let i=0;i<3;i++){
   const u=a+i*tau/3;
   ring(x,y,r,.188,u,u+.48,'#70d5ff',j===3?5:2,.93-j*.07);
   const cx=x+cos(u)*r,cy=y+sin(u)*r*.188;
   bloom(cx,cy,95,.65,blue,.32);bloom(cx,cy,20,.96,ice,.48);
  }
 }
 for(let i=0;i<152;i++){
  const a=i/152*tau+t*.04,dx=cos(a),dy=sin(a)*.188,r=i%4?590:622;
  g.globalAlpha=i%4?.4:.9;line(g,[[x+573*dx,y+573*dy],[x+r*dx,y+r*dy]],'#51b8ff',2.2);
 }
}
function stream(){
 const a=max(-2100,left),b=min(right,2580);
 const ink=gradient(g,a,0,b,0,['#04259a00','#164deb','#14aaFF','#148aff','#5825ff','#57ceff']);
 const base=x=>1040-350*ease(-700,1100,x)-205*ease(1060,1560,x);
 for(let j=0;j<16;j++){
  const v=j/15,offset=t*.88+v*2.7;
  const y=x=>base(x)+110*sin(x*.006+offset)+58*sin(x*.012-t*.64+v*1.1)+v*80;
  g.beginPath();g.moveTo(a,y(a));
  for(let x=a+7;x<b+8;x+=7)g.lineTo(x,y(x));
  g.strokeStyle=ink;
  const light=(.54+.32*cos(v*5.2))*(1+bass*.3);
  g.lineWidth=14;g.globalAlpha=light*.11;g.stroke();
  g.lineWidth=1.5;g.globalAlpha=light;g.stroke();
  g.fillStyle=ink;g.globalAlpha=min(1,light*1.45);
  for(let x=a+(t*(27+j)+v*7)%7;x<b;x+=7){const s=1.7+sin(x*.012-t+j);g.fillRect(x,y(x),s,s)}
  const x=a+(b-a)*((t*.098+v*.8)%1);
  bloom(x,y(x),130,.78,blue,.34);bloom(x,y(x),30,.88,ice,.32);
 }
}
function code(x,y,rows,alpha,phase){
 g.save();g.translate(x,y);
 g.font=compact?'500 36px Menlo, Consolas, monospace':'500 25px Menlo, Consolas, monospace';g.textBaseline='middle';
 for(let i=0;i<rows.length;i++){
  let offset=0;const level=.6+.4*pow(max(0,cos(t*1.8-i*.81+phase)),4);
  for(const [word,color] of rows[i]){
   g.globalAlpha=alpha*level;g.fillStyle=color;g.fillText(word,offset,i*36);offset+=g.measureText(word).width;
  }
  if(level>.96){g.globalAlpha=.88;g.fillStyle='#78dfff';g.fillRect(offset+7,i*36-10,3,20)}
 }
 g.restore();
}
const cyan='#5ddaff',white='#b4d6ff',blueInk='#568aff',violet='#a88bff';
const control=[
 [['void ',violet],['loop',cyan],['() {',white]],
 [['  imu',white],['.read',cyan],['();',white]],
 [['  balance',cyan],['();',white]],
 [['}',white]]
];
const drive=[
 [['auto ',violet],['tilt = ',white],['imu.y();',cyan]],
 [['motor',white],['.set',cyan],['(-tilt);',white]]
];
function details(p){
 g.save();g.font='19px monospace';g.fillStyle='#73baff';
 for(let i=0;i<53;i++){
  const a=i*13.77+t*.057,x=613+cos(a)*(470+i%7*34),f=(i*.39+t*.047)%1;
  g.globalAlpha=(.28+.17*sin(a*3))*sin(PI*f);
  g.fillText(String(i%2),x,1086-978*f);
 }
 g.restore();
 if(compact){
  code(34,331,[[['imu',white],['.read();',cyan]]],.95,0);
  code(932,342,[[['balance',cyan],['();',white]]],.98,2);
 }else{
  code(-6,264,control,.97,0);code(944,345,drive,.99,2);
 }
 for(const d of [-1,1]){
  const [x,y]=apProject(d*215,618,0,p),X=d<0?-1:1230;
  g.globalAlpha=.6;line(g,[[x,y],[x+d*92,418],[X,418]],'#498dff',1.45);
  ring(x,y,9,1,0,tau,'#96ccff',2.5,.9);bloom(x,y,46,.8,cold);
  const u=(t*.48+(d+1)*.25)%1;
  bloom(mix(x+d*92,X,u),418,31,.7,ice,.53);
 }
}
function alignment(p){
 const {mountX,mountZ,socket,hub,radius}=AP_RIG;
 g.save();g.setLineDash([6,9]);g.lineDashOffset=-t*36;
 for(const d of [-1,1]){
  if(p.lift>20)for(const f of [-1,1]){
   const y=socket+p.lift-22;
   g.globalAlpha=.76*sat((p.lift-22)/75);
   line(g,[apProject(d*mountX,socket,f*mountZ,p),apProject(d*mountX,y,f*mountZ,p)],'#7adfff',2);
  }
  const shift=d<0?p.left:p.right;
  if(shift>57){
   g.globalAlpha=.68*sat((shift-57)/68);
   line(g,[apProject(309*d,radius,0,p),apProject((hub+shift)*d,radius,0,p)],'#76d6ff',2);
  }
 }
 g.restore();
}
function contact(p,d){
 const shift=d<0?p.left:p.right;
 const [x,y]=apProject(d*(AP_RIG.track+shift),0,0,p);
 g.save();g.translate(x,y);g.rotate(-sin(p.yaw)*.143);
 g.globalCompositeOperation='lighter';
 bloom(0,0,410,.78,blue,.11);bloom(0,1,250,.8,cold,.045);
 g.globalCompositeOperation='source-over';g.scale(1,.125);
 const a=g.createRadialGradient(0,0,0,0,0,118);
 a.addColorStop(0,'#000310');a.addColorStop(.64,'#000319e3');a.addColorStop(1,'#00031900');
 g.globalAlpha=1;g.fillStyle=a;g.fillRect(-120,-120,240,240);g.restore();
}
function lighting(p){
 const {mountX,mountZ,socket,headBase}=AP_RIG;
 const [ex,ey]=apProject(0,headBase+90+p.lift,209,p);
 const live=p.live,flash=exp(-pow((p.phase-3.68)*4,2));
 g.globalCompositeOperation='lighter';
 bloom(ex,ey,516,.28*live+.56*flash,blue);
 bloom(ex,ey,171,.91*live+flash,cold);bloom(ex,ey,62,live,ice);
 bloom(ex,ey,518,.51*live+.46*flash,blue,.044);
 bloom(ex,ey,292,.79*live+.21*flash,ice,.019);
 for(let i=0;i<3;i++){
  const [x,y]=apProject(i*17-19,510,128,p);
  bloom(x,y,112,(.26+.26*sin(t*5-i*1.3)+high)*live,cold);
  bloom(x,y,37,.9*live,ice)
 }
 const [x,y]=apProject(0,356,165,p);
 bloom(x,y,178,live*.76,blue,.16);
 for(const d of [-1,1]){
  const [a,b]=apProject(d*mountX,socket,mountZ,p);
  bloom(a,b,187,.89*exp(-pow((p.phase-3.32)*6,2)),ice,.26);
  const [u,v]=apProject(d*250,218,0,p);
  bloom(u,v,189,.8*exp(-pow((p.phase-(d<0?1.67:1.9))*7,2)),ice,.42);
 }
}
function paint(){
 if(!scale)return;hasFrame=true;
 g.setTransform(ratio*scale,0,0,ratio*scale,ratio*ox,ratio*oy);
 backdrop();stream();platform();
 const {cx,cy,span}=AP_RIG;
 let pose=apPose(t,lean);
 const dim=min(1440,max(512,Math.round(scale*ratio*span*1.22)));
 const model=renderer?.draw(pose,dim);
 if(!model)pose=apPose(3.8);
 details(pose);alignment(pose);
 for(const d of [-1,1])contact(pose,d);
 g.save();g.globalCompositeOperation='source-over';g.globalAlpha=1;
 g.imageSmoothingEnabled=true;
 g.drawImage(model||img,cx-span/2,cy-span/2,span,span);
 lighting(pose);
 g.restore();
 if(!compact){
  g.globalAlpha=1;g.globalCompositeOperation='source-over';
  const x=w*.422/scale+left;
  g.fillStyle=gradient(g,x-450,0,x+200,0,['#010614ee','#010614ca','#01061400']);g.fillRect(left,top,x-left+200,bottom-top);
 }
 g.globalCompositeOperation='lighter';
 for(const ripple of ripples){
  const q=(t-ripple.time)/1.46,energy=(1-q)**3;
  bloom(ripple.x,ripple.y,615,energy*.84,cold);
  ring(ripple.x,ripple.y,2+q*540,1,0,tau,'#59caff',4,energy);
  const [ex,ey]=apProject(0,AP_RIG.headBase+90+pose.lift,209,pose);
  bloom(ex,ey,720,energy*.78,blue,.07);
 }
}
function advance(delta){
 dt=delta;t+=delta;music();
 const k=sat(1-(t-hit)*.58),f=1-exp(-dt*5);
 lean=mix(lean,k*max(-1,min(1,(px-610)/390)),f);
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
 t=reduce.matches||paused?3.8:0;lean=bass=high=mid=0;hit=-10;ripples.length=0;hasFrame=false;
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
 destroy(){disposed=true;wake();renderer?.destroy();ro.disconnect();reduce.removeEventListener('change',reset);
 document.removeEventListener('visibilitychange',wake);canvas.removeEventListener('pointermove',pointer);canvas.removeEventListener('pointerdown',pointer)}
};
}
