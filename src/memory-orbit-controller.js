'use strict';

// Owns the sole animation clock for the V5 orbit. The rendering module itself stays clock-free.
function createMemoryOrbitController(canvas,media,audio,bands,motion,onFailure,onCaption){
 let orbit=null,pending=false,disposed=false,failed=false,active=false,visible=false,paused=false,dirty=false;
 let t=0,angle=-.087965,hover='',picked=[],raf=0,previous=null,width=0,height=0,ratio=0;
 function canRun(){return orbit&&active&&visible&&!paused&&!motion.matches&&!document.hidden&&!disposed}
 function paint(){
  if(!orbit||!width||!height)return;
  const items=orbit.paint(t,angle,hover,picked,motion.matches);
  if(hover&&dirty)onCaption(items.at(-1).box);
  dirty=false
 }
 function resize(){
  if(!active||!orbit)return;const rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  if(!rect.width||!rect.height)return;
  if(rect.width!==width||rect.height!==height||dpr!==ratio){width=rect.width;height=rect.height;ratio=dpr;orbit.resize(width,height,ratio);dirty=true}
  if(dirty)paint();
 }
 function frame(ms){
  raf=0;if(!canRun())return;
  if(previous===null){previous=ms;raf=requestAnimationFrame(frame);return}
  const dt=Math.max(0,Math.min(.08,(ms-previous)/1000));previous=ms;t+=dt;
  if(!hover)angle=(angle+dt*2*Math.PI/50)%(2*Math.PI);
  paint();raf=requestAnimationFrame(frame);
 }
 function wake(){if(raf)cancelAnimationFrame(raf);raf=0;previous=null;if(canRun())raf=requestAnimationFrame(frame)}
 async function start(){
  if(orbit||pending||failed||disposed||!active)return;pending=true;
  try{
   const images=Object.fromEntries(await Promise.all(Object.entries(media).map(async([name,src])=>{
    const image=new Image();image.src=src;await image.decode();return [name,image];
   })));
   if(disposed)return;
   orbit=createOrbit(canvas,images,audio,bands);
   if(paused||motion.matches){t=3.2;angle=Math.PI/10}dirty=true;resize();wake();
  }catch(error){if(!disposed){failed=true;onFailure()}}
  finally{pending=false}
 }
 function setActive(on,inView=on){
  if(active===on&&visible===inView)return;
  active=on;visible=inView;
  if(!on||!inView){if(hover||picked.length)dirty=true;hover='';picked=[]}
  if(on){if(orbit)resize();else start()}
  wake();
 }
 function setPaused(on){if(paused===on)return;paused=on;wake()}
 function setHover(name){
  if(hover===name)return;
  hover=name;dirty=true;
  if(active&&visible)paint()
 }
 function setPicked(names){picked=names||[];if(active&&visible&&!paused&&motion.matches)paint()}
 function hit(event){const rect=canvas.getBoundingClientRect();return orbit&&active&&width===rect.width&&height===rect.height?orbit.hit(event.clientX-rect.left,event.clientY-rect.top):''}
 function motionChanged(){if(motion.matches){t=3.2;angle=Math.PI/10;dirty=true;if(active)resize()}wake()}
 const observer=new ResizeObserver(resize);observer.observe(canvas);
 motion.addEventListener('change',motionChanged);document.addEventListener('visibilitychange',wake);
 function destroy(){disposed=true;active=false;wake();observer.disconnect();motion.removeEventListener('change',motionChanged);document.removeEventListener('visibilitychange',wake);orbit=null}
 return {setActive,setPaused,setHover,setPicked,hit,destroy};
}
