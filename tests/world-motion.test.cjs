const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

class Position {
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  clone(){return new Position(this.x,this.y,this.z);}
}
const context={window:{Course:{}},AFRAME:{THREE:{},registerComponent(){}}};
// Expose the existing class only inside this test's VM, without booting a scene.
const source=fs.readFileSync(path.join(__dirname,'../src/world.js'),'utf8')
  .replace('  AFRAME.registerComponent(', '  window.TestWorld=RunnerWorld;\n  AFRAME.registerComponent(');
vm.runInNewContext(source,context);

for(const method of ['collapseStairs','detectorDefeat']){
  test(`${method} holds camera position and view while the player falls`,()=>{
    const world=Object.create(context.window.TestWorld.prototype),tweens=[];
    world.player={position:new Position(0,1,-380),rotation:{}};
    world.camera={position:new Position(4,5,-372),lookCalls:0,lookAt(...target){this.lookCalls++;this.target=target;}};
    world.blob={visible:true};world.stairs={children:[]};world.modelEl={object3D:{}};world.animateCharacter=()=>{};
    world.tween=(duration,update,complete)=>tweens.push({duration,update,complete});
    let finished=false;world[method](()=>finished=true);
    const camera=world.camera.position.clone(),target=[...world.camera.target],startY=world.player.position.y;
    for(let frame=0;frame<=100;frame++){
      tweens[0].update(frame/100);
      assert.deepEqual(world.camera.position,camera);assert.deepEqual(world.camera.target,target);
    }
    assert.equal(world.camera.lookCalls,1);assert.ok(world.player.position.y<startY-5);
    if(method==='detectorDefeat')assert.ok(Math.abs(world.player.position.x)>3,'player falls beyond the road edge');
    tweens[0].complete();assert.equal(finished,true);
  });
}
