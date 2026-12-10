const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

class Position {
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  clone(){return new Position(this.x,this.y,this.z);}
  copy(p){return this.set(p.x,p.y,p.z);}
  multiplyScalar(s){return this.set(this.x*s,this.y*s,this.z*s);}
  lerpVectors(a,b,t){return this.set(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);}
}
const context={window:{Course:{}},AFRAME:{THREE:{Vector3:Position},registerComponent(){}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/course.js'),'utf8'),context);
// Expose the existing class only inside this test's VM, without booting a scene.
const source=fs.readFileSync(path.join(__dirname,'../src/world.js'),'utf8')
  .replace('  AFRAME.registerComponent(', '  window.TestWorld=RunnerWorld;\n  AFRAME.registerComponent(');
vm.runInNewContext(source,context);

test('free movement follows arbitrary positions smoothly and clamps at the road edges',()=>{
  const world=Object.create(context.window.TestWorld.prototype);
  world.player={position:new Position(),rotation:{}};world.blob={position:new Position()};world.animateCharacter=()=>{};world.x=0;
  for(const [requested,lane] of [[1.3,1.3],[100,2.45],[.2,.2],[-100,-2.45]]){
    world.targetX=requested;const before=world.x;
    world.move(1/60,10,true);assert.equal(world.targetX,lane);
    assert.ok(world.x>=Math.min(before,lane)&&world.x<=Math.max(before,lane));
    if(before!==lane)assert.notEqual(world.x,lane,'changing lanes is animated');
    for(let frame=0;frame<60;frame++)world.move(1/60,10,true);
    assert.equal(world.x,lane);assert.equal(world.player.position.x,lane);assert.equal(world.blob.position.x,lane);
  }
});

test('completed stairs stay intact for one second before the collapse scene starts',()=>{
  const world=Object.create(context.window.TestWorld.prototype),tweens=[];
  let collapsed=0,finished=0,breaks=0;
  world.animateCharacter=(name,moving)=>{assert.equal(name,'Walking');assert.equal(moving,false);};
  world.tween=(duration,update,complete,easing)=>tweens.push({duration,update,complete,easing});
  world.collapseStairs=(complete,onBreak)=>{collapsed++;onBreak(0,1);complete();};
  world.finish(false,8,()=>finished++,()=>breaks++);
  assert.equal(collapsed,0);assert.equal(tweens.length,1);assert.equal(tweens[0].duration,1);
  tweens[0].update(.99);assert.equal(collapsed,0);assert.equal(finished,0);
  tweens[0].complete();assert.equal(collapsed,1);assert.equal(finished,1);assert.equal(breaks,1);
});

for(const method of ['collapseStairs','detectorDefeat']){
  test(`${method} carries the camera down with the falling player`,()=>{
    const world=Object.create(context.window.TestWorld.prototype),tweens=[];
    world.player={position:new Position(0,1,-380),rotation:{}};
    world.camera={position:new Position(4,5,-372),lookCalls:0,lookAt(...target){this.lookCalls++;this.target=target;}};
    world.blob={visible:true};world.stairs={children:[]};world.modelEl={object3D:{}};world.animateCharacter=()=>{};
    world.tween=(duration,update,complete)=>tweens.push({duration,update,complete});
    let finished=false,fallEvents=0;
    const onFall=()=>fallEvents++;
    if(method==='collapseStairs')world[method](()=>finished=true,()=>{},onFall);
    else world[method](()=>finished=true,onFall);
    assert.equal(fallEvents,0,'fall callback waits through the initial hold');
    const startY=world.player.position.y,cameraPosition=world.camera.position.clone();
    assert.ok(cameraPosition.y>startY+6);
    const offset={x:cameraPosition.x-world.player.position.x,y:cameraPosition.y-startY,z:cameraPosition.z-world.player.position.z};
    for(let frame=0;frame<=100;frame++){
      [...tweens].reverse().forEach(tween=>tween.update(frame/100));
      if(frame/100*tweens.at(-1).duration<=(method==='collapseStairs'?.22:.4))assert.equal(fallEvents,0);
      const camera=world.camera.position,player=world.player.position;
      for(const axis of ['x','y','z'])assert.ok(Math.abs(camera[axis]-player[axis]-offset[axis])<1e-8,'camera keeps its distance from the player');
      assert.deepEqual(world.camera.target,[player.x,player.y+.9,player.z]);
    }
    assert.ok(world.camera.lookCalls>100);assert.ok(world.player.position.y<startY-5);
    assert.ok(world.camera.position.y<cameraPosition.y-5,'camera falls together with the player');
    if(method==='detectorDefeat')assert.ok(Math.abs(world.player.position.x)>3,'player falls beyond the road edge');
    assert.equal(fallEvents,1,'actual fall triggers the sound callback once');
    tweens.forEach(tween=>tween.complete());assert.equal(finished,true);
  });
}

test('stairs break from the highest to the lowest, with one timed sound per step',()=>{
  const world=Object.create(context.window.TestWorld.prototype),tweens=[],removed=[],sounds=[],bursts=[];
  const books=Array.from({length:5},(_,i)=>({position:new Position(0,i*.12,-374-i*.29),scale:new Position(1,1,1),rotation:{},visible:true}));
  world.player={position:new Position(0,.6,-376),rotation:{}};world.camera={position:new Position(4,5,-368),lookAt(){}};
  world.blob={};world.stairs={children:books,remove:book=>removed.push(book)};world.animateCharacter=()=>{};
  world.burst=(origin,color,count)=>{if(count===6)bursts.push(origin.y);};
  world.tween=(duration,update,complete)=>tweens.push({duration,update,complete});let time=0,finished=false;
  world.collapseStairs(()=>finished=true,(order,total)=>sounds.push({order,total,time}));
  for(let frame=0;frame<=200;frame++){
    time=frame/200*tweens[0].duration;tweens.forEach(tween=>tween.update(frame/200));
  }
  assert.deepEqual(bursts,[.48,.36,.24,.12,0]);assert.deepEqual(sounds.map(s=>s.order),[0,1,2,3,4]);
  assert.ok(sounds.every(s=>s.total===5));assert.ok(sounds.slice(1).every((s,i)=>s.time-sounds[i].time>.13));
  tweens.forEach(tween=>tween.complete());assert.equal(removed.length,5);assert.equal(finished,true);
});

function pickupWorld(){
  const world=Object.create(context.window.TestWorld.prototype),removed=[],bursts=[];
  const destination=new Position(0,1.4,-12),target={visible:true,getWorldPosition:out=>out.copy(destination)};
  const makeMesh=()=>({position:new Position(-1.7,.62,-10),scale:new Position(1.2,1.2,1.2),rotation:new Position(0,.5,0),visible:true,clone:()=>makeMesh()});
  const row={mesh:makeMesh(),collected:false};
  world.bookMeshes=[target];world.pickupFlights=[];
  world.root={add(){},remove:mesh=>removed.push(mesh),worldToLocal:v=>v};world.burst=(position,color,count)=>bursts.push({position:position.clone(),count});
  context.window.game={motionReduced:false};return {world,row,target,destination,removed,bursts};
}

test('collected book curves into the moving stack and shrinks before being absorbed',()=>{
  const {world,row,target,destination,removed,bursts}=pickupWorld();
  assert.equal(world.collect(row),true);assert.equal(world.collect(row),false);world.absorbPickup(row);
  assert.equal(row.mesh.visible,false);assert.equal(target.visible,false);assert.equal(world.pickupFlights.length,1);
  const flying=world.pickupFlights[0].mesh;world.updatePickupFlights(.21);
  assert.ok(flying.position.x>-1.7&&flying.position.x<0);assert.ok(flying.position.y>1);assert.ok(flying.scale.x<1.2);
  destination.set(1.1,2,-14);world.updatePickupFlights(.21);
  assert.ok(Math.abs(flying.position.x-destination.x)<1e-8);assert.ok(Math.abs(flying.position.y-destination.y)<1e-8);
  assert.equal(world.pickupFlights.length,0);assert.equal(target.visible,true);assert.ok(removed.includes(flying));
  assert.equal(bursts.at(-1).count,8);assert.deepEqual(bursts.at(-1).position,destination);
});

test('absorption can be cancelled for a scanner cinematic or restart without leaving hidden books',()=>{
  const {world,row,target,removed}=pickupWorld();world.absorbPickup(row);const flying=world.pickupFlights[0].mesh;
  world.clearPickupFlights();assert.equal(world.pickupFlights.length,0);assert.equal(target.visible,true);assert.ok(removed.includes(flying));
  context.window.game.motionReduced=true;world.absorbPickup(row);assert.equal(world.pickupFlights.length,0);assert.equal(target.visible,true);
  context.window.game.motionReduced=false;world.absorbPickup(row);world.bookMeshes=[];world.updatePickupFlights(.1);assert.equal(world.pickupFlights.length,0);
});
