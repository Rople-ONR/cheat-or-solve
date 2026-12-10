const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

// A small math-only adapter lets the actual scan geometry run without WebGL.
class V3 {
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  setScalar(s){return this.set(s,s,s);}
  copy(v){return this.set(v.x,v.y,v.z);}
  clone(){return new V3(this.x,this.y,this.z);}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this;}
  sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this;}
  addScaledVector(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this;}
  length(){return Math.hypot(this.x,this.y,this.z);}
  normalize(){const length=this.length();if(length)this.set(this.x/length,this.y/length,this.z/length);return this;}
  applyQuaternion(q){
    const tx=2*(q.y*this.z-q.z*this.y),ty=2*(q.z*this.x-q.x*this.z),tz=2*(q.x*this.y-q.y*this.x);
    this.x+=q.w*tx+q.y*tz-q.z*ty;this.y+=q.w*ty+q.z*tx-q.x*tz;this.z+=q.w*tz+q.x*ty-q.y*tx;return this;
  }
}
class Q {
  setFromUnitVectors(a,b){
    this.x=a.y*b.z-a.z*b.y;this.y=a.z*b.x-a.x*b.z;this.z=a.x*b.y-a.y*b.x;this.w=1+a.x*b.x+a.y*b.y+a.z*b.z;
    const n=Math.hypot(this.x,this.y,this.z,this.w);for(const key of ['x','y','z','w'])this[key]/=n;return this;
  }
}
const context={window:{Course:{}},AFRAME:{THREE:{Vector3:V3}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/hazards.js'),'utf8'),context);
const Field=context.window.HazardField;
function setup(){
  const field=Object.create(Field.prototype);field.aiUses=1;field.isLive=()=>true;
  const mesh=()=>({position:new V3(),scale:new V3(),quaternion:new Q()});
  const volume={geometry:{attributes:{position:{array:new Float32Array(32*18)}}},material:{uniforms:{uTime:{},uStrength:{}}}};
  const item={root:{position:new V3(-3.55,0,-80)},projector:mesh(),lens:mesh(),volume,footprint:{...mesh(),material:{uniforms:{uTime:{},uStrength:{}}}},
    edges:{geometry:{attributes:{position:{array:new Float32Array(24)}}}},ray:mesh(),glow:mesh(),tip:new V3(),beamOrigin:new V3(),
    distance:80,phase:.8,speed:.7,direction:1,pattern:1,wake:1,hit:false};
  item.projector.position.y=2.45;return {field,item};
}
test('scanner mount stays fixed while its head rotates and its floor target moves',()=>{
  const {field,item}=setup(),mount=item.root.position.clone(),pivot=item.projector.position.clone();
  field.updateScanner(item,0);const first={...item.projector.quaternion},target=item.scanX;
  field.updateScanner(item,1.3);
  assert.deepEqual(item.root.position,mount);assert.deepEqual(item.projector.position,pivot);
  assert.notDeepEqual({...item.projector.quaternion},first);assert.notEqual(item.scanX,target);
  assert.ok(Math.abs(item.scanX)<=2.2);assert.ok(Math.abs(item.scanZ+item.distance)<=1.2);
});
test('visible laser starts across the broad face and terminates at its floor footprint',()=>{
  const {field,item}=setup();field.updateScanner(item,2);
  const vertices=item.volume.geometry.attributes.position.array,end=item.footprint.position;
  const sourceEdge=new V3(vertices[0],vertices[1],vertices[2]).sub(item.tip);
  assert.ok(Math.abs(sourceEdge.length()-.42)<1e-6,'the enlarged source still spans the label face');
  assert.ok(Math.abs(item.beamOrigin.x-item.tip.x-item.root.position.x)<1e-9);
  for(let i=0;i<32;i++){
    const index=i*18+3,dx=(vertices[index]-end.x)/.72,dz=(vertices[index+2]-end.z)/.85;
    assert.ok(Math.abs(vertices[index+1]-.03)<1e-6);assert.ok(Math.abs(dx*dx+dz*dz-1)<1e-5);
  }
});
test('collision follows the slanted scan volume rather than a fixed road rectangle',()=>{
  const {field,item}=setup();field.updateScanner(item,1.2);
  const origin=item.beamOrigin,t=(origin.y-1)/(origin.y-.03);
  const player={x:origin.x+(item.scanX-origin.x)*t,y:0,z:origin.z+(item.scanZ-origin.z)*t};
  assert.equal(field.touches(item,player),true);
  assert.equal(field.touches(item,{...player,z:player.z+3}),false);
  assert.equal(field.touches(item,{...player,y:4}),false);
  field.isLive=()=>false;assert.equal(field.touches(item,player),false);
});
test('opposite sweep directions and distinct patterns do not move in lockstep',()=>{
  const {field,item}=setup(),reverse={...item,direction:-1},arc={...item,pattern:2,speed:.93};
  assert.notEqual(field.scanTarget(item,.5).x,field.scanTarget(reverse,.5).x);
  assert.notEqual(field.scanTarget(item,.5).z,field.scanTarget(arc,.5).z);
});

test('mounts include five overhead, five left and five right detectors',()=>{
  const {field}=setup(),mounts=[];
  for(let section=1;section<=5;section++)for(let order=0;order<section;order++)mounts.push(field.mountType(section,order));
  for(const type of ['left','overhead','right'])assert.equal(mounts.filter(m=>m===type).length,5);
  assert.equal(field.mountType(1,0),'overhead','the first unlocked scanner demonstrates scanning from above');
  assert.equal(new Set([1,2,3,4,5].map(section=>field.mountType(section,0))).size,3,'even one AI use produces all mount types later in the run');
});

test('overhead scan emits downwards from above the track without moving its mount',()=>{
  const {field,item}=setup();item.root.position.x=0;item.projector.position.y=4.65;item.mount='overhead';
  const mount=item.root.position.clone();
  for(const time of [0,.5,1.5,3]){
    field.updateScanner(item,time);
    const normal=new V3(0,0,1).applyQuaternion(item.projector.quaternion);
    assert.ok(normal.y<-.85);assert.ok(item.beamOrigin.y>4.4);
    assert.ok(item.footprint.position.y<item.beamOrigin.y);assert.deepEqual(item.root.position,mount);
    assert.ok(item.ray.scale.x>=.02,'stronger core ray remains clearly visible');
    const origin=item.beamOrigin,t=(origin.y-1)/(origin.y-.03);
    assert.equal(field.touches(item,{x:origin.x+(item.scanX-origin.x)*t,y:0,z:origin.z+(item.scanZ-origin.z)*t}),true);
  }
});

test('emitter calibration selects the yellow SCANNER face of the supplied GLB',()=>{
  const {field}=setup(),data=fs.readFileSync(path.join(__dirname,'../assets/model/detector.glb'));
  const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12))),positions=gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
  const min=new V3(...positions.min),max=new V3(...positions.max),size=max.clone().sub(min),face=field.scannerFace({min,max},size);
  assert.ok(face.x<-.4&&face.x>-.5,'center of the wide negative-X scanner head');
  assert.ok(face.y>.15&&face.y<.18,'printed broad face points towards positive Y');
  assert.ok(face.z>-.07&&face.z<-.03,'emitter stays centered across the printed head');
});
