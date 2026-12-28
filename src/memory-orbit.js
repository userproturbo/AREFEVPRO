function createOrbit(canvas,images,song,bands){
 const c=canvas.getContext('2d',{alpha:false}),{sin,cos,PI,abs,min,max,exp,round}=Math,tau=PI*2;
 let seed=127;
 const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const points=Array.from({length:2350},()=>[rnd()*2-1,rnd()*2-1,rnd(),rnd()*tau]);
 const order=['jump','ski','lake','sunset','turn','train','tent','flight','snow','moscow'];
 const sat=x=>min(1,max(0,x)),ease=x=>sat(x)**2*(3-2*sat(x));
 // Prepare projected light once. The reader and the feed retain the original sources.
 const ramp=[[1,6,24],[3,15,51],[6,33,90],[12,56,143],[30,93,196],[70,139,243],[133,191,255],[210,235,255]];
 function material(img){
  const sheet=document.createElement('canvas'),nx=sheet.width=384,ny=sheet.height=252;
  const g=sheet.getContext('2d',{willReadFrequently:true});
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,s=max(nx/iw,ny/ih);
  g.drawImage(img,(nx-iw*s)*.5,(ny-ih*s)*.5,iw*s,ih*s);
  const frame=g.getImageData(0,0,nx,ny),buf=frame.data;
  const lum=new Uint8Array(nx*ny),bin=new Uint32Array(256);
  for(let i=0;i<lum.length;i++){
   const j=i*4;
   lum[i]=round(.27*buf[j]+.57*buf[j+1]+.16*buf[j+2]);bin[lum[i]]++;
  }
  let lo=0,hi=255,n=0;
  while(n<.015*lum.length&&lo<90)n+=bin[lo++];
  n=0;while(n<.012*lum.length&&hi>95)n+=bin[hi--];
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const i=y*nx+x,j=i*4;
   const edge=abs(lum[i]-lum[i+(x<nx-2?2:0)])+abs(lum[i]-lum[i+(y<ny-2?2*nx:0)]);
   const val=sat((lum[i]-lo)/max(85,hi-lo));
   const u=min(.995,.015+.83*val**.86+min(.19,edge*.0018))*(ramp.length-1);
   const v=Math.floor(u),f=u-v;
   for(let b=0;b<3;b++)buf[j+b]=round(ramp[v][b]*(1-f)+ramp[v+1][b]*f);
   const rim=min(x,y,nx-1-x,ny-1-y);
   buf[j+3]=round(255*(.45+.55*ease(rim/18)));
  }
  g.putImageData(frame,0,0);
  // A faint raster follows the plane of the image, so it remains aligned during rotation.
  g.fillStyle='#061843';g.globalAlpha=.095;for(let i=1;i<ny;i+=6)g.fillRect(0,i,nx,1.3);
  g.fillStyle='#a5d7ff';g.globalAlpha=.22;
  for(let y=2;y<ny;y+=6)for(let x=2;x<nx;x+=6)g.fillRect(x+2*rnd(),y+2*rnd(),1.65,1.65);
  return sheet
 }
 const textures=Object.fromEntries(order.map(name=>[name,material(images[name])]));
 const motes=order.map(()=>Array.from({length:104},(_,j)=>({
  side:j%4,offset:j<9?((j<4?-.31:j<8?.31:0)+(rnd()-.5)*.11):rnd()-.5,phase:rnd()*tau,depth:rnd(),rate:.43+rnd()*.6,bit:rnd()<.5?0:1
 })));
 let W,H,k,ox,oy,pix,x0,x1,last=[],pulse=0;
 function resize(w,h,dpr=1){
  W=w;H=h;pix=min(2,dpr,Math.sqrt(3000000/(W*H)));
  canvas.width=round(w*pix);canvas.height=round(h*pix);
  const mobile=w<=850;
  k=min((mobile?.996:.552)*w/1000,h/744);
  ox=w*(mobile?.5:.716);oy=h*.5-366*k;x0=-ox/k;x1=(w-ox)/k;
 }
 function wash(x,y,w,h,ink,a){
  c.save();c.translate(x,y);c.scale(w,h);c.globalAlpha=sat(a);
  const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,ink);g.addColorStop(.46,ink+'5a');g.addColorStop(1,ink+'00');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 // Head outline in the portrait's own coordinate system, shared by drawing and picking.
 const outline=[[18,-56,45],[34,-106,79],[53,-144,113],[77,-163,139],
  [101,-175,158],[129,-190,172],[155,-202,185],[185,-215,193],
  [208,-222,197],[237,-231,213],[262,-236,221],[290,-240,234],
  [317,-236,236],[360,-232,218],[412,-218,202]];
 function behindHead(x,y){
  for(let i=1;i<outline.length;i++){
   const [y0,l0,r0]=outline[i-1],[y1,l1,r1]=outline[i];
   if(y<y0||y>y1)continue;
   const f=(y-y0)/(y1-y0);
   return x>=l0+(l1-l0)*f&&x<=r0+(r1-r0)*f;
  }
  return false
 }
 // Perspective projection of one level ring, with the front at eye height.
 const perspective=.14, turn=Math.asin(perspective);
 function position(a){
  const u=sin(a),f=1/(1-perspective*u);
  const z=(u-perspective)*f,side=Math.sqrt(1-perspective**2)*cos(a)*f;
  const x=427*side,y=182+58*z-.018*x;
  return {x,y,z,side}
 }
 function paint(t,angle,hover='',picked='',still=false){
  c.setTransform(pix,0,0,pix,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.fillStyle='#010614';c.fillRect(0,0,W,H);
  c.translate(ox,oy);c.scale(k,k);
  pulse=song&&!song.paused?bands[Math.floor(song.currentTime*30)*3]/255||0:0;
  let show=ease(t/1.26),visible=ease((t-.52)/1.07);
  c.globalCompositeOperation='lighter';
  wash(0,331,544,500,'#103eae',.19);wash(177,196,355,329,'#2625c7',.055);
  c.fillStyle='#739cff';
  for(let i=0;i<720;i++){
   let [u,v,r,p]=points[i],x=u*650,y=v*510+330;
   c.globalAlpha=(.07+r*.54)*(.6+.4*sin(p+t*r));c.fillRect(x,y+sin(p+t*.19)*11,1.3*r+.3,1.3*r+.3)
  }
  const items=order.map((name,i)=>{
    const a=angle+i*tau/order.length,pt=position(a);
    const {x,y,z,side}=pt,hot=name===hover||(Array.isArray(picked)?picked.includes(name):picked===name);
    const size=1.16*(144+z*30)*(hot?1.08:1)*(name===hover?1:.78+.22*visible);
    // Foreshorten each print toward its tangent and allow a sliver of light at each turn.
    const facing=Math.sqrt(z*z+.042*side*side);
    const w=size*facing,h=size*.655;
    const skew=-.018-(58/427)*side*z/(facing*facing);
    return {name,index:i,x,y,z,w,h,skew,hot,opacity:visible*(z<0?.735+.34*z:.735+.09*z)}
  }).sort((a,b)=>a.z-b.z);
  // Lift only the visible print selected by hit(). Use the same bounds for
  // painting, caption placement and clicks, including edge-on photos.
  if(hover){
   const i=items.findIndex(q=>q.name===hover);
   if(i>=0){
    const q=items.splice(i,1)[0],margin=4;
    const leftEdge=W>850 ? .419*W+8 : margin;
    // Include the old slanted corners so a pointer near the edge stays on the photo.
    const span=max(218,(q.h+abs(q.skew)*q.w)/.655);
    const width=min(W-leftEdge-margin,(H-2*margin)/.655,max(156,span*k));
    const height=width*.655;
    const left=max(leftEdge,min(W-width-margin,ox+q.x*k-width/2));
    const top=max(margin,min(H-height-margin,oy+q.y*k-height/2));
    items.push({...q,x:(left+width/2-ox)/k,y:(top+height/2-oy)/k,w:width/k,h:height/k,
     z:1,skew:0,opacity:1,box:{left,top,width,height}});
   }
  }
  // Suppress light from the orbit itself where it would pass across the irises.
  const orbitLight=x=>.025+.975*ease((abs(x)-95)/204);
  function trail(front){
   let start=front?turn:PI-turn,span=front?PI-2*turn:PI+2*turn;
   c.save();c.globalCompositeOperation='lighter';
   for(let j=0;j<4;j++){
    c.beginPath();
    for(let i=0;i<=184;i++){
     let a=start+i*span/184,{x,y}=position(a);
     c.lineTo(x,y+(j?j*4*sin(a*3-t*.49+j*.36):0))
    }
    c.lineWidth=[1.55,1,.75,.9][j];
    const ink=['#609dff','#397fff','#5542f9','#81d6ff'][j];
    if(front){
     const shade=c.createLinearGradient(-310,0,310,0);
     for(const [offset,alpha] of [[0,'ff'],[.2,'52'],[.34,'04'],[.66,'04'],[.8,'52'],[1,'ff']])shade.addColorStop(offset,ink+alpha);
     c.strokeStyle=shade
    }else c.strokeStyle=ink;
    c.globalAlpha=(j?.26:.67)*visible*(front?1:.52);c.stroke()
   }
   for(let j=0;j<450;j++){
    const [u,v,r,p]=points[j],a=start+(p+t*.055)%span,{x,y}=position(a);
    c.globalAlpha=visible*r*(front?.94*orbitLight(x):.48);
    c.fillStyle=r>.83?'#c5efff':'#396bff';
    c.fillRect(x+u*6,y+v*(6+10*sin(p+t*.45)),r*2.15,r*2.15);
    if(j%65===0)wash(x,y,16,16,'#226cff',visible*.8*(front?orbitLight(x):1))
   }
   c.restore()
  }
  const glyphs=[];
  function tile(q){
   const {x,y,w,h,skew,hot,name,opacity,index,z}=q;
   if(opacity<.003)return;
   const depth=.78+z*.2,half=w*.5,hh=h*.5;
   const across=z>0&&!q.box?1-ease((abs(x)-96)/205):0;
   const inkAlpha=q.box ? .98 : opacity*(1-.55*across)*(hot?1.06:1);
   const edgeAlpha=opacity*(1-.46*across);
   c.save();c.translate(x,y);c.transform(1,skew,0,1,0,0);
   c.globalCompositeOperation='source-over';c.globalAlpha=opacity*(.33-.3*across);
   c.shadowColor='transparent';c.shadowBlur=0;
   c.beginPath();c.roundRect(-half,-hh,w,h,4);c.fillStyle='#02153c';c.fill();c.shadowBlur=0;
   c.save();c.clip();c.globalAlpha=inkAlpha;
   c.drawImage(textures[name],-half,-hh,w,h);
   // Each picture receives a travelling highlight on its own phase of the scene clock.
   const scan=((t*.154+index*.382)%1)*2.65-.67;
   if(scan<1.38){
    c.globalCompositeOperation='lighter';c.globalAlpha=inkAlpha*(hot?.39:.27)*(1-.68*across);
    const sx=(scan-.5)*w,b=w*.26;
    const beam=c.createLinearGradient(sx-b,-h*.075,sx+b,h*.075);
    beam.addColorStop(0,'#1c63ff00');beam.addColorStop(.4,'#175abbaa');beam.addColorStop(.52,'#9bd9ff');
    beam.addColorStop(.565,'#328bdaaf');beam.addColorStop(1,'#0b57f100');
    c.fillStyle=beam;c.fillRect(-half,-hh,w,h);
   }
   c.restore();
   c.globalCompositeOperation='lighter';c.globalAlpha=edgeAlpha*(hot?1:.91);
   c.strokeStyle=hot?'#87cbff':'#4a91ff';c.lineWidth=hot?1.5:1;c.stroke();
   // Bright corner fragments fade into a moving field of code.
   c.strokeStyle='#89ccff';c.lineWidth=1.1;c.lineCap='round';
   for(let j=0;j<4;j++){
    const sx=j%2?1:-1,sy=j>1?1:-1;
    const a=sin(index*1.73+j*1.94+t*1.22)*.5+.5;
    c.globalAlpha=edgeAlpha*(.24+.52*a);
    c.beginPath();c.moveTo(sx*(half-7-a*19),sy*hh);c.lineTo(sx*(half-3),sy*hh);
    c.quadraticCurveTo(sx*half,sy*hh,sx*half,sy*(hh-3));c.lineTo(sx*half,sy*(hh-5-a*9));c.stroke();
    if(a>.39)wash(sx*(half-2),sy*(hh-1),22,15,'#489cff',edgeAlpha*a*.9);
   }
   c.textAlign='center';c.textBaseline='middle';
   const small=W<=850;
   for(let j=0;j<motes[index].length;j++){
    const m=motes[index][j],{side,phase,offset,rate}=m;
    const a=t*rate+phase,v=sin(a)*.5+.5;
    const digit=j<(small?6:9);
    const distance=depth*(digit?(small?18:13)+14*m.depth+4*sin(a):1+m.depth**3*26+2*sin(a));
    const dx=side<2?offset*w+sin(a)*6:(side===2?-1:1)*(half+distance);
    const dy=side<2?(side===0?-1:1)*(hh+distance):offset*h+4*cos(a);
    const screenX=x+dx,screenY=y+dy+dx*skew;
    if(z<0&&behindHead(screenX,screenY))continue;
    if(abs(screenX)>489||abs(screenX)<153&&screenY>161&&screenY<327)continue;
    if(digit){
     if(abs(screenX)<135&&screenY<471&&screenY>335)continue;
     const spacing=small?23:15;
     if(glyphs.some(p=>abs(p.x-screenX)<spacing&&abs(p.y-screenY)<spacing))continue;
     glyphs.push({x:screenX,y:screenY});
     const phaseV=.5+.5*sin(a*1.4);
     c.globalAlpha=opacity*(.29+.61*phaseV)*(hot?1:.89);
     c.fillStyle=j%3?'#7fbaff':'#c5e1ff';
     c.font=round((small?20:13)*depth+(j%3)*1.25)+'px monospace';
     const bit=(m.bit+Math.floor((a*1.4+PI/2)/tau))%2;
     c.fillText(String(bit),dx,dy);
    }else{
     const d=depth*(j%11===0?2.45:1.28);
     c.globalAlpha=sat(opacity*(.12+v*.78)*(1-.62*m.depth));
     c.fillStyle=j%4?'#358cff':'#d7f0ff';c.fillRect(dx,dy,d,d);
    }
   }
   c.restore()
  }
  c.save();
  // Mask the rear arc with the head's silhouette.
  c.beginPath();c.rect(-580,-120,1160,1040);
  c.moveTo(outline[0][1],outline[0][0]);
  for(const [y,l] of outline)c.lineTo(l,y);
  for(let i=outline.length-1;i>=0;i--)c.lineTo(outline[i][2],outline[i][0]);
  c.closePath();c.clip('evenodd');
  trail(false);for(const q of items)if(q.z<0)tile(q);
  c.restore();
  c.globalCompositeOperation='lighter';
  c.globalAlpha=show*.95;c.drawImage(images.portrait,-340,7,680,680);
  for(let i=0;i<points.length;i++){
    const [u,v,r,p]=points[i],d=1-show,ang=p+t*.36;
    const x=u*(183+v*30)+sin(ang)*(14+r*14+d*345),y=300+v*255+cos(ang)*(5+d*232);
    if(abs(x)<125&&y>191&&y<278)continue;
    const a=(.13+.59*r)*(.55+.45*sin(t*1.8+p))*(abs(x)<140?.37:1);
    c.globalAlpha=sat(a+d*.43);c.fillStyle=r>.8?'#d4f4ff':'#2a8bff';c.fillRect(x,y,1+r*1.3,1+r*1.3);
    if(i%73===0){c.globalAlpha=show*.58;c.font='12px monospace';c.fillText(i%2?'0':'1',x*1.22,y-6)}
  }
  // The lower wave shares the portrait's palette and follows the original musical spectrum.
  let startX=max(-1690,x0-6),endX=x1+12;
  for(let j=0;j<12;j++){
    const wave=x=>645+27*sin(.009*x-t*.64+j*.11)+17*sin(x*.016+t*.47+j*.21)+j*2+10*pulse*sin(x*.02-t);
    c.beginPath();
    for(let x=startX;x<endX;x+=4)c.lineTo(x,wave(x));
    c.globalAlpha=(j===1?.93:.22)*(.77+pulse*.22);c.strokeStyle=j<4?'#399aff':j<8?'#394eff':'#5e46ff';c.lineWidth=j===1?2:1;c.stroke();
    if(j===1){c.globalAlpha=.12;c.lineWidth=9;c.stroke()}
    c.fillStyle=j%3?'#1f66ff':'#94efff';
    for(let x=startX;x<endX;x+=6){c.globalAlpha=.3+.21*sin(x*.02+t+j);c.fillRect(x,wave(x)+7*j*sin(.004*x+t)*.55,1.75,1.75)}
  }
  trail(true);for(let q of items)if(q.z>=0)tile(q);
  if(W>850){c.globalAlpha=1;c.globalCompositeOperation='source-over';let fade=c.createLinearGradient(-750,0,-445,0);fade.addColorStop(0,'#010614ee');fade.addColorStop(1,'#01061400');c.fillStyle=fade;c.fillRect(x0-10,-oy/k-2,-440-x0,H/k+5)}
  last=items;
  return items
 }
 function hit(px,py){
   const x=(px-ox)/k,y=(py-oy)/k;
   for(let i=last.length-1;i>=0;i--){
    const q=last[i],dx=x-q.x,dy=y-q.y-dx*q.skew;
    if(q.opacity<.24||abs(dx)>q.w/2||abs(dy)>q.h/2)continue;
    // The projected rounded rectangle is the same local contour used by roundRect in tile().
    const radius=min(4,q.w/2,q.h/2),cx=max(0,abs(dx)-(q.w/2-radius)),cy=max(0,abs(dy)-(q.h/2-radius));
    if(cx*cx+cy*cy>radius*radius)continue;
    if(q.z<0&&behindHead(x,y))continue;
    return q.name
   }
   return ''
 }
 return {resize,paint,hit,order}
}
