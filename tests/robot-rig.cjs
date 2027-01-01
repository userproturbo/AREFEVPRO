'use strict';
// Run with node tests/robot-rig.cjs. Probe the cylinders used by the actual mesh.
const fs=require('node:fs'),assert=require('node:assert/strict');
const js=fs.readFileSync('src/robot.js','utf8');
const parts=[];
const {apPose,apProject,apMesh,AP_RIG:r}=new Function('parts',js.replace(
 /function cyl\([^)]*\)\{/,'$& parts.push({group,axis,x,y,z,r,len,hole});'
)+';return {apPose,apProject,apMesh,AP_RIG}')(parts);
const mesh=apMesh();
assert(mesh.length>0&&mesh.length%33===0&&mesh.every(Number.isFinite));
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const pins=parts.filter(c=>c.group===1&&c.axis===1&&c.r===9&&c.len===24);
assert.equal(pins.length,4);
assert.equal(new Set(pins.map(p=>[p.x,p.z].join())).size,4);
for(const p of pins){
 const socket=parts.find(c=>c.group===0&&c.axis===1&&c.x===p.x&&c.z===p.z&&c.hole>p.r&&c.y+c.len/2===r.socket);
 assert(socket);
 const collar=parts.find(c=>c.group===1&&c.axis===1&&c.x===p.x&&c.z===p.z&&c.r>socket.hole&&c.y-c.len/2===r.socket);
 assert(collar&&p.y-p.len/2<r.socket);
}
for(const side of [-1,1]){
 const shaft=parts.find(c=>c.axis===0&&c.group===0&&c.len===r.pin&&side*c.x>0);
 const hub=parts.find(c=>c.axis===0&&c.group===(side<0?2:3)&&c.hole===19.5);
 assert(shaft&&hub&&shaft.r<hub.hole);
 near(shaft.y,hub.y);near(shaft.z,hub.z);near(hub.y,r.radius);near(hub.z,0);
 const tip=side*shaft.x+shaft.len/2,opening=side*hub.x-hub.len/2;
 assert(tip>opening&&tip<opening+hub.len&&tip<opening+r.separation);
}
assert.deepEqual(apPose(0),apPose(14));
let min=Infinity,max=-Infinity;
for(let i=0;i<=1680;i++){
 const p=apPose(i/120),yaw=p.yaw;
 min=Math.min(min,yaw);max=Math.max(max,yaw);
 if(Math.abs(yaw-apPose(0).yaw)>1e-6){
  near(p.lift,0);near(p.left,0);near(p.right,0);
  for(const d of [-1,1])near(d*p.spin*r.radius,-d*(yaw-apPose(0).yaw)*r.track);
 }
 const l=apProject(-r.track-p.left,0,0,p),h=apProject(r.track+p.right,0,0,p);
 if(p.left===p.right){near((l[0]+h[0])/2,r.cx);near((l[1]+h[1])/2,r.floor)}
}
near((max-min)*180/Math.PI,61);
console.log('OK: 4 pins, 2 hub axes, 1681 poses, fixed pivot, 61° yaw, 14s loop.');
