import {clamp} from './model.mjs';

// The viewport origin is at the centre, independent of the screen resolution.
export function position(nodes,compact){
  const cols=compact?2:4;
  for(let i=0;;i++){
    const x=(i%cols)*234,y=Math.floor(i/cols)*206;
    if(nodes.every(n=>Math.abs(n.x-x)>=207||Math.abs(n.y-y)>=174))return {x,y};
  }
}
function fit(nodes,w,h){
  if(!nodes.length)return {x:0,y:0,zoom:1};
  const bounds=axis=>{
    const values=nodes.map(n=>n[axis]),min=Math.min(...values),max=Math.max(...values);
    return [(max+min)/2,max-min];
  };
  const [x,width]=bounds('x'),[y,height]=bounds('y');
  return {x,y,zoom:Math.min(1.13,Math.max(1,w-24)/(width+212),Math.max(1,h-32)/(height+168))};
}
const coord=x=>Math.round(clamp(x,-100000,100000));
export function mountBoard(el,project,{save,select}){
  const nodes=structuredClone(project.nodes);
  const world=el.querySelector('.world'),svg=el.querySelector('.wires');
  const blocks=[...el.querySelectorAll('.block')];
  const index=new Map(nodes.map((n,i)=>[n.id,i]));
  const edges=project.edges.map(pair=>pair.map(id=>nodes[index.get(id)]));
  const wires=edges.map(()=>{
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('marker-end','url(#arrow)');
    svg.append(path);
    return path;
  });
  // Panning must not mutate a snapshot that may still be awaiting an IDB write.
  let view,gesture,manual=structuredClone(project.view);
  function paint(){
    const {x,y,zoom}=view;
    world.style.transform=`scale(${zoom}) translate(${-x}px, ${-y}px)`;
    el.style.backgroundPosition=`calc(50% - ${x*zoom}px) calc(50% - ${y*zoom}px)`;
    el.style.backgroundSize= Math.max(12,24*zoom)+'px '+Math.max(12,24*zoom)+'px';
    el.parentElement.querySelector('output').textContent=Math.round(zoom*100)+'%';
  }
  function draw(idx){
    const n=nodes[idx];
    blocks[idx].style.transform=`translate(${n.x}px,${n.y}px)`;
    edges.forEach(([a,b],k)=>{
      if(a!==n&&b!==n)return;
      const x=a.x+88,y=a.y,end=b.x-98;
      const d=Math.max(32,Math.abs(end-x)*.47);
      let path=`M${x} ${y} C${x+d} ${y} ${end-d} ${b.y} ${end} ${b.y}`;
      if(end<x+5){
        const mid=Math.abs(y-b.y)<170?Math.min(y,b.y)-99:(y+b.y)/2;
        path=`M${x} ${y} q22 0 22 ${(mid-y)/2} T${x} ${mid} H${end} q-18 0 -18 ${(b.y-mid)/2} T${end} ${b.y}`;
      }
      wires[k].setAttribute('d',path);
    });
  }
  function resize(){
    view=manual||fit(nodes,el.clientWidth,el.clientHeight);
    paint();
  }
  blocks.forEach((block,i)=>{
    draw(i);
    const handle=block.querySelector('.handle');
    handle.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const n=nodes[i],step=e.shiftKey?30:8;
      n.x=coord(n.x+step*((e.key==='ArrowRight')-(e.key==='ArrowLeft')));
      n.y=coord(n.y+step*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
      draw(i);manual=view;save(i,n,view);
    };
  });
  resize();
  const observer=new ResizeObserver(resize);
  observer.observe(el);
  el.onpointerdown=e=>{
    if(gesture||e.button!==0||e.target.closest('.port, [data-do]'))return;
    const i=blocks.indexOf(e.target.closest('.block'));
    const target=i<0?el:blocks[i].querySelector('.handle');
    target.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,i,start:{...(nodes[i]||view)},x:e.clientX,y:e.clientY};
  };
  el.onpointermove=e=>{
    if(gesture?.id!==e.pointerId)return;
    const g=gesture,dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.moved&&Math.hypot(dx,dy)<4)return;
    g.moved=true;
    const target=nodes[g.i]||view,k=(g.i<0?-1:1)/view.zoom;
    target.x=coord(g.start.x+dx*k);
    target.y=coord(g.start.y+dy*k);
    if(g.i<0)paint();else draw(g.i);
  };
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
    if(gesture?.id!==e.pointerId)return;
    const {i,moved}=gesture;
    gesture=null;
    if(moved){manual=view;save(i,nodes[i],view)}
  };
  el.onclick=e=>{
    const handle=e.target.closest('.handle');
    if(handle)select(Number(handle.dataset.n));
  };
  return {
    zoom(factor){
      manual=factor?{...view,zoom:clamp(view.zoom*factor,.001,3)}:null;
      resize();save(-1,null,manual);
    },
    destroy(){observer.disconnect()}
  };
}
