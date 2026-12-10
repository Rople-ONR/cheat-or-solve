const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

function setup(width=402,height=874){
  const counts={layout:0,clear:0,particles:0},listeners={};
  const ctx={clearRect(){counts.clear++;},fillRect(){counts.particles++;},setTransform(){},save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){throw Error('expensive particle path returned');}};
  const canvas={hidden:true,getContext:()=>ctx,getBoundingClientRect:()=>{counts.layout++;return {width,height};}};
  const window={devicePixelRatio:3,addEventListener:(event,callback)=>listeners[event]=callback};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/result-fireworks.js'),'utf8'),{window});
  const effect=new window.ResultFireworks(canvas);effect.start();
  return {effect,canvas,ctx,counts,listeners};
}

test('low quality fireworks keep large sparks and bounded canvas resolution',()=>{
  const {effect,canvas}=setup(1440,900);
  assert.equal(canvas.width,960);assert.equal(canvas.height,600);
  effect.explode({x:100,y:100,color:'#fff'});
  assert.equal(effect.sparks.length,16);
  assert.ok(effect.sparks.every(s=>s.size>=6&&s.size<=10.8));
});

test('fireworks cap drawing at 30 FPS without per-frame layout reads or blurred paths',()=>{
  const {effect,counts,ctx}=setup();let peak=0;
  for(let i=0;i<7*60;i++){effect.update(1/60);peak=Math.max(peak,effect.sparks.length);}
  assert.equal(effect.active,false);assert.equal(effect.canvas.hidden,true);
  assert.ok(counts.clear<=7*30+2);assert.ok(counts.particles>0);assert.ok(peak<=64);
  assert.equal(counts.layout,1);assert.equal(ctx.shadowBlur,0);assert.equal(ctx.globalCompositeOperation,'source-over');
});

test('resize is deferred until rendering and reset clears pending drawing time',()=>{
  const {effect,counts,listeners}=setup();listeners.resize();assert.equal(counts.layout,1);
  effect.update(1/30);assert.equal(counts.layout,2);effect.reset();
  assert.equal(effect.frameTime,0);assert.equal(effect.sparks.length,0);assert.equal(effect.rockets.length,0);
});
