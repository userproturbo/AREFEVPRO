// SVG paths and component illustrations. Dynamic labels are written as text by the UI.
const paths={
 flask:'M8 3h8m-6 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8m-6 3h.1m3 1h.1',
 box:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 nodes:'M3 4h6v6H3zM15 14h6v6h-6zM9 7h6q3 0 3 3v4M3 17h8m-4-4v8',
 list:'M9 5h12M9 12h12M9 19h12M2 5l1 1 2-2M2 12l1 1 2-2M2 19l1 1 2-2',
 back:'M20 12H4m7-7-7 7 7 7', right:'M4 12h16m-7-7 7 7-7 7',next:'m9 6 6 6-6 6',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',close:'M5 5l14 14M5 19 19 5',down:'m6 9 6 6 6-6',
 data:'M4 6a8 3.5 0 1 0 16 0 8 3.5 0 1 0-16 0v12a8 3.5 0 0 0 16 0V6M4 12a8 3.5 0 0 0 16 0',
 upload:'M4 15v5h16v-5M12 16V3m-6 6 6-6 6 6',download:'M4 15v5h16v-5M12 3v13m-6-6 6 6 6-6',
 play:'M6 3v18l15-9z',stop:'M5 5h14v14H5z',undo:'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v3',
 fit:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M9 9h6v6H9z',
 more:'M5 12h.2M12 12h.2M19 12h.2',edit:'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
 trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
 copy:'M8 8h12v13H8zM15 4V3H4v13h1',link:'M9 15l6-6M7 10l-3 3a5 5 0 0 0 7 7l3-3m3-3 3-3a5 5 0 0 0-7-7l-3 3',
 check:'m4 13 5 5L20 6',sun:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 chip:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 cloud:'M6 18a4 4 0 1 1 0-8 6 6 0 0 1 12 1 3.5 3.5 0 0 1 0 7z',
 robot:'M3 8h18v12H3zM8 12v3m8-3v3M12 4v4M10 4h4M1 12v4m22-4v4',
 bolt:'M14 2 4 14h7l-1 8 10-13h-7z', moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
 pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13M9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 folder:'M2 5h7l3 3h10v12H2z',menu:'M3 5h18M3 12h18M3 19h18'
};
export const icon=k=>'<svg class="icon '+k+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const rect=(x,y,w,h,r,fill,stroke='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
const dot=(x,y,r,fill,stroke='none')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}"/>`;
const line=(d,stroke,w=1)=>`<path d="${d}" stroke="${stroke}" stroke-width="${w}" fill="none"/>`;
const label=(x,y,str,color='#edf7ff',size=6)=>`<text x="${x}" y="${y}" fill="${color}" font-family="monospace" font-size="${size}" font-weight="700" text-anchor="middle">${str}</text>`;
const silver='url(#metal)',gold='url(#gold)',blue='url(#pcb)',dark='#081420';
const screw=(x,y)=>dot(x,y,4,'#0b1428','#b1c8dd')+dot(x,y,2,'#000711');
const legs=(num,width,start=65)=>repeat(num,i=>rect(80+(i-(num-1)/2)*width-2,start,4,91-start,1,gold));
const grad=(id,colors)=>'<linearGradient id="'+id+'" x2=".8" y2="1">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
export const defs='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+
 grad('metal',['#62748e','#f3faff','#b5c5d5','#8191af','#d7ecff'])+grad('gold',['#fff5b4','#e9a43c','#80420c'])+
 grad('pcb',['#3376ff','#1a48b6','#092369'])+grad('ceramic',['#ffffff','#dbe7fd','#9daecc'])+
 grad('glass',['#7b869e','#1a2c46','#010718','#0c2036'])+grad('lens',['#ecffff','#52e5ff','#126ef7','#10378c'])+'</defs></svg>';
function board(){
 const pins=repeat(15,i=>[9,76].map(y=>dot(19+i*8.6,y,3.35,'#0b1826','#435772')+dot(19+i*8.6,y,2.1,gold)+dot(19+i*8.6,y,1,'#904a19')).join(''));
 return rect(6,3,148,82,6,'#0a1422','#677f98')+rect(8,5,144,76,4,'#152439','#364d5d')+
 [12,148].map(x=>screw(x,10)+screw(x,75)).join('')+pins+
 repeat(10,i=>line('M'+(35+i*6)+' 14v8l-9 9v20l8 9v10','#37586b',.65))+
 rect(22,16,68,53,2,'#091117','#7b8f94')+
 line('M24 64V22h8v6h-6v6h6v6h-6v6h6v6h-6v6h6v6h-8','#c79e4d',1.8)+
 rect(36,18,53,49,3,silver)+rect(38,20,49,45,2,'none','#8f9eae')+
 label(62,41,'ESP32','#344255',10)+label(62,50,'WROOM-32','#495673',6)+
 rect(97,28,21,24,2,'#050a11','#586373')+repeat(7,i=>rect(94,30+i*3,3,1,0,silver)+rect(118,30+i*3,3,1,0,silver))+
 [18,60].map(y=>rect(131,y,11,9,1,silver)+dot(136.5,y+4.5,3,'#151826')).join('')+
 repeat(5,i=>rect(96+6*i,17,3,6,0,i%2?silver:'#c59e71'))+rect(137,31,22,23,4,silver)+rect(154,34,4,17,2,'#425366')+
 rect(98,58,16,8,1,'#0a1221')+dot(123,61,2.5,'#00edff')+label(122,70,'PWR','#9ffaff',4);
}
function display(){
 return rect(21,3,118,86,6,blue,'#679aff')+[29,131].map(x=>screw(x,11)+screw(x,81)).join('')+
 repeat(4,i=>dot(64+i*11,9,3,'#161622','#fde99f'))+
 rect(31,16,98,59,3,'#061025','#b2cdff')+rect(35,20,90,51,2,'#011324','#2a4779')+
 line('M35 21h89L35 44Z','#254574')+rect(58,76,44,10,1,'#ac6231')+
 repeat(16,i=>rect(60+i*2.6,76,1,9,0,'#e29848'))+
 '<g class="readings">'+label(80,42,'22 °C','#74efff',15)+label(80,61,'58 %','#6fdcff',14)+'</g>';
}
function image(kind){
 switch(kind){
 case 'controller':return board();
 case 'temp':return legs(4,11)+rect(51,4,58,68,5,'#657caa')+rect(51,1,58,67,5,'url(#ceramic)','#feffff')+
  dot(80,9,4,'#04132f','#b2c5da')+repeat(6,i=>repeat(5,j=>rect(56+j*10,17+i*6,7,3,1,'#415077')))+label(80,62,'DHT22','#52617b',8);
 case 'screen':return display();
 case 'light':return legs(2,20,43)+dot(80,37,32,'#bc6333')+dot(80,34,31,'#f1bf89','#ffedc8')+
  line('M58 14h32q7 0 7 5t-7 5H65q-7 0-7 5t7 5h30q7 0 7 5t-7 5H68q-7 0-7 5t7 5h34','#b54530',5)+dot(58,14,4,silver)+dot(102,54,4,silver);
 case 'led':return legs(2,19,45)+'<g class="bulb"><path d="M56 58V29a24 24 0 1 1 48 0v29Z" fill="url(#lens)" stroke="#bafcff"/>'+
  rect(52,54,56,9,4,'url(#lens)','#9ce6ff')+line('M64 39V24q0-5 9-11','#ffffff',4)+line('M70 55V44h6m14 11V37H78','#9cd9ff',3)+'</g>';
 case 'input':case 'motion':return rect(37,6,86,78,4,'#026369','#36e3dc')+repeat(8,i=>dot(45,15+i*8.5,2.8,'#042334','#ecd889'))+
  rect(67,28,31,31,2,dark,'#ace3eb')+repeat(8,i=>rect(69+i*3.7,24,1.8,5,0,silver)+rect(69+i*3.7,59,1.8,5,0,silver))+
  screw(114,15)+screw(114,75)+label(82,47,'XYZ','#d8ffff',9)+label(80,78,'IMU')+line('M108 54v-20m-5 5 5-5 5 5','#c1effd',2);
 case 'motor':return rect(16,39,42,11,2,silver)+rect(43,15,82,59,11,silver)+rect(107,15,24,59,5,'#14499b')+
  rect(61,23,28,7,3,'#415075')+rect(61,60,28,7,3,'#415075')+rect(126,21,11,47,3,gold)+
  '<g class="spin">'+dot(80,45,15,dark)+line('M80 34v22m-11-11h22','#80edff',4)+'</g>';
 case 'relay':return rect(19,5,122,80,5,'#9b2340','#ffa59c')+rect(52,8,56,46,2,dark)+
  repeat(10,i=>rect(55+i*5,10,2,41,0,silver))+[20,118].map(x=>rect(x,16,22,57,3,blue)+repeat(3,i=>dot(x+11,26+i*18,6,silver)+line('M'+(x+7)+' '+(26+i*18)+'h8','#565a67',2))).join('')+
  repeat(8,i=>dot(53+i*8,76,3,gold))+label(80,65,'DRIVER');
 case 'servo':return rect(39,23,82,58,3,blue)+rect(24,30,112,10,2,'#1847a3')+rect(29,12,101,12,4,silver)+dot(80,18,10,'white')+screw(80,18)+label(80,62,'SERVO','white',11);
 case 'button':case 'buzzer':return legs(2,28)+rect(46,8,68,65,6,silver)+dot(80,40,30,dark)+dot(80,38,23,kind==='button'?'#ff5257':'#24344d')+dot(80,38,6,dark);
 case 'power':return rect(31,21,98,51,6,silver)+rect(31,21,70,51,6,'#126256')+rect(129,33,5,24,2,gold)+label(63,54,'−   +','#ecfff4',20);
 case 'tool':return line('M25 67l44-23','#cbdaed',7)+line('M63 47l56-29','#1a72fb',22)+line('M65 43l50-26','#83dfff',4);
 default:return legs(5,14)+rect(35,8,90,64,5,blue)+screw(44,17)+screw(116,63)+rect(57,21,46,38,3,dark)+repeat(7,i=>rect(60+i*6,16,2,6,0,silver)+rect(60+i*6,59,2,6,0,silver))+label(80,43,kind==='gps'?'GPS':'IC','#8cdcff',12);
 }
}
export const art=kind=>'<svg class="part-art" viewBox="0 0 160 94" aria-hidden="true">'+image(kind)+'</svg>';
export const symbol=kind=>'<symbol id="part-'+kind+'" viewBox="0 0 160 94">'+image(kind)+'</symbol>';
export function illustration(){
 const trace='M50 132h65l40-40h70l70 70h85l42-42h116';
 return '<svg class="circuit" viewBox="0 0 550 270" aria-hidden="true">'+
 repeat(9,i=>'<g transform="translate('+(-10*i)+' '+(i*10-40)+')">'+line(trace,'#245acc',.55)+dot(50,132,2,'#5097ff')+dot(538,120,2,'#4e8dff')+'</g>')+
 '<g class="wire">'+line('M88 115v50l46 46h86l49-49m43-51 63-63h80v72','#60d8ff',2)+'</g>'+
 '<g class="flow">'+line('M88 115v50l46 46h86l49-49m43-51 63-63h80v72','#fff',3)+'</g>'+
 '<g transform="translate(2 18) rotate(-12 80 46) scale(1.1)">'+image('temp')+'</g>'+
 '<g transform="translate(124 55) rotate(-12 130 70) scale(1.72)">'+board()+'</g>'+
 '<g transform="translate(363 125) rotate(-12 90 44) scale(1.15)">'+display()+'</g></svg>';
}
