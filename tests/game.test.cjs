const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      hidden: false, disabled: false, textContent: '', dataset: {}, style: {setProperty() {}},
      classList: {add() {}, remove() {}, toggle() {}},
      children: id === 'book-meter' ? Array.from({length: 3}, () => ({style: {setProperty() {}}, classList: {remove() {}, add() {}}})) : [],
      paused: true, ended: false, currentTime: 0, playCount: 0,
      attributes:{},getBoundingClientRect(){return {width:1440,height:900};},
      listeners:{},addEventListener(type,handler) {(this.listeners[type]??=[]).push(handler);}, setAttribute(name,value) {this.attributes[name]=String(value);}, getAttribute(name){return this.attributes[name];}, focus() {}, pause() {this.paused=true;},
      play() {this.paused=false;this.playCount++;return Promise.resolve();},
      cloneNode(){return element(Symbol('audio'));},
      animate() {return {finished: Promise.resolve()};},
      querySelector() {return null;}, replaceChildren(...children) {this.children = children;},
    });
    return elements.get(id);
  };
  const window = {listeners:{},addEventListener(type,handler) {(this.listeners[type]??=[]).push(handler);}};
  const context = {
    window, document: {getElementById: element, addEventListener() {}, querySelectorAll: () => [], createElement: () => element(Symbol())},
    matchMedia: () => ({matches: true}), localStorage: {getItem: () => 'off'},
    setTimeout: () => 0, clearTimeout() {}, Math,
  };
  for (const file of ['course.js', 'questions.js', 'game.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), context);
  }
  const game = window.game;
  const world = {
    setResources() {}, animateCharacter() {}, reset() {}, ghostStairs: {},
    rows:[],x:0,targetX:0,move(){},
    player: {position: {clone: () => ({add() {return this;}})}, rotation: {}},
    hazards: {isLive: () => true, evaporate() {}},
    beginBookLoss(amount, commit, complete,fade) {world.loss = {amount, commit, complete,fade};},
    detectorDefeat(complete,onFall) {world.defeat = complete;world.fall=onFall;},
    collect(row) {if (row.collected) return false; row.collected = true; return true;},
    absorbPickup(row){world.absorbed=row;},
    burst() {}, leaveStudy(stage, question, complete) {complete();},
    checkpoints:Array.from({length:5},()=>({visible:true})),
    openLevelGate(stage) {world.openedStage=stage;},
  };
  game.world = world;game.state = 'running';
  return {game, world, element, context};
}

function dispatch(target,type,properties={}){
  const event={target:{closest:()=>null},preventDefault(){},...properties};
  target.listeners[type]?.forEach(handler=>handler(event));
}

test('held direction keys move continuously, stop on release and respect both edges',()=>{
  const {game,world,context}=setup(),win=context.window;
  game.state='finalrun';
  dispatch(win,'keydown',{key:'ArrowRight'});assert.equal(world.targetX,0);
  game.update(.1);assert.ok(Math.abs(world.targetX-.47)<1e-9);
  dispatch(win,'keydown',{key:'ArrowRight',repeat:true});game.update(.1);assert.ok(Math.abs(world.targetX-.94)<1e-9);
  dispatch(win,'keyup',{key:'ArrowRight'});const stopped=world.targetX;game.update(.2);assert.equal(world.targetX,stopped);
  dispatch(win,'keydown',{key:'d'});game.update(1);assert.equal(world.targetX,2.45);dispatch(win,'keyup',{key:'d'});
  dispatch(win,'keydown',{key:'a'});game.update(2);assert.equal(world.targetX,-2.45);dispatch(win,'keyup',{key:'a'});
  dispatch(win,'keydown',{key:'a'});dispatch(win,'keydown',{key:'d'});game.update(.1);assert.equal(world.targetX,-2.45);dispatch(win,'keyup',{key:'a'});dispatch(win,'keyup',{key:'d'});
  for(const state of ['paused','question','detecting','ending','result','menu','climbing']){
    game.state=state;dispatch(win,'keyup',{key:'d'});dispatch(win,'keydown',{key:'d'});game.update(.01);assert.equal(world.targetX,-2.45);
  }
});

test('one drag moves freely in both directions and ignores other fingers',()=>{
  const {game,world,element,context}=setup(),win=context.window;
  const touch={pointerType:'touch',pointerId:1,clientX:300,clientY:250};
  dispatch(element('game'),'pointerdown',touch);
  dispatch(win,'pointermove',{...touch,clientY:400});assert.equal(world.targetX,0);
  dispatch(win,'pointermove',{...touch,pointerId:2,clientX:400});assert.equal(world.targetX,0);
  dispatch(win,'pointermove',{...touch,clientX:400});const first=world.targetX;assert.ok(first>0&&first<1.7);
  dispatch(win,'pointermove',{...touch,clientX:450});assert.ok(world.targetX>first);
  dispatch(win,'pointermove',{...touch,clientX:0});assert.ok(world.targetX<0,'the same gesture can reverse without lifting');
  dispatch(win,'pointermove',{...touch,clientX:-9999});assert.equal(world.targetX,-2.45);
  dispatch(win,'pointerup',touch);assert.equal(game.drag,null);
  world.targetX=0;dispatch(element('game'),'pointerdown',touch);dispatch(win,'pointermove',{...touch,clientX:200});assert.ok(world.targetX<0);const held=world.targetX;
  dispatch(win,'pointercancel',touch);assert.equal(game.drag,null);
  dispatch(win,'pointermove',{...touch,clientX:0});assert.equal(world.targetX,held);
  dispatch(element('game'),'pointerdown',touch);game.pause();game.resume();
  dispatch(win,'pointermove',{...touch,clientX:0});assert.equal(world.targetX,held,'a gesture cannot survive pause and resume');
});

test('mouse clicks select continuous positions and releasing a drag does not jump',()=>{
  const {world,element,context}=setup(),win=context.window;
  element('game').getBoundingClientRect=()=>({left:200,width:600,height:700});
  const mouse={pointerType:'mouse',pointerId:1,button:0,clientY:300};
  for(const [x,lane] of [[200,-2.45],[500,0],[650,1.225],[800,2.45],[9999,2.45]]){
    dispatch(element('game'),'pointerdown',{...mouse,clientX:x});
    dispatch(win,'pointerup',{...mouse,clientX:x});assert.equal(world.targetX,lane);
  }
  world.targetX=0;dispatch(element('game'),'pointerdown',{...mouse,clientX:500});
  dispatch(win,'pointermove',{...mouse,clientX:300});dispatch(win,'pointerup',{...mouse,clientX:790});
  assert.ok(Math.abs(world.targetX-(-200/600*4.9))<1e-9,'drag release keeps the freely chosen position');
});

for (const [books, lost, remaining] of [[10,5,5], [5,3,2], [3,2,1], [2,1,1], [1,1,0], [0,0,0], [217,109,108]]) {
  test(`detector: ${books} books loses ${lost}, leaves ${remaining}`, () => {
    const {game, world, element} = setup();
    game.books = books;game.levelBooks = [books,0,0];game.segmentBooks = books;
    const obstacle = {};
    assert.equal(game.hitObstacle(obstacle), true);
    assert.equal(element('detection-detail').textContent,`${books}권 → ${remaining}권`);
    assert.equal(element('detection-notice').hidden,false);
    assert.equal(obstacle.hit, true);
    assert.equal(game.hitObstacle(obstacle), false);
    if (books) {
      assert.equal(game.state, 'detecting');
      assert.equal(game.books, books, 'the stack remains until its disappearance completes');
      assert.equal(world.loss.amount, lost);
      world.loss.commit();world.loss.complete();
    }
    assert.equal(game.books, remaining);
    assert.equal(game.booksLost, lost);
    assert.equal(game.segmentBooks, remaining);
    assert.equal(game.levelBooks.reduce((a,b) => a+b,0), remaining);
    assert.equal(game.state, remaining ? 'running' : 'ending');
    if (!remaining) {
      assert.match(game.failureReason, /AI 감지기.*0권/);
      world.defeat();assert.equal(game.state, 'ending');game.update(.11);assert.equal(game.state, 'result');
    } else {
      assert.equal(game.hitObstacle({}), false, 'grace period blocks a second detector');
      game.clock += 1.26;assert.equal(game.hitObstacle({}), true);
    }
  });
}

test('READY then GO appear before running and the three-second swipe tutorial',()=>{
  const {game,world,element}=setup();world.modelReady=true;world.startCamera=complete=>complete();
  game.start();assert.equal(game.state,'ready');assert.equal(element('banner').textContent,'READY');
  game.update(.89);assert.equal(game.distance,0);assert.equal(element('swipe-tutorial').hidden,true);
  game.update(.02);assert.equal(element('banner').textContent,'GO!');assert.equal(game.state,'ready');
  game.update(.65);assert.equal(game.state,'running');assert.equal(element('swipe-tutorial').hidden,false);
  assert.equal(element('live-status').textContent,'좌우로 스와이프');
  game.update(2.99);assert.equal(element('swipe-tutorial').hidden,false);assert.ok(game.distance>0);
  game.update(.02);assert.equal(element('swipe-tutorial').hidden,true);assert.equal(game.state,'running');
});

test('tutorial timer pauses, restarts for a new game and is cleared when returning home',()=>{
  const {game,world,element}=setup();world.modelReady=true;world.startCamera=complete=>complete();
  game.start();game.update(1.56);game.update(1.2);game.pause();const clock=game.clock;game.update(10);assert.equal(game.clock,clock);
  game.resume();game.update(1.79);assert.equal(element('swipe-tutorial').hidden,false);
  game.update(.02);assert.equal(element('swipe-tutorial').hidden,true);assert.equal(game.state,'running');
  game.start();game.update(1.56);assert.equal(element('swipe-tutorial').hidden,false);assert.equal(game.state,'running');
  game.home();game.update(4);assert.equal(element('swipe-tutorial').hidden,true);assert.equal(game.state,'menu');
});

test('pickup awards one book immediately and cannot be collected twice', () => {
  const {game,world} = setup(), row = {};
  game.pickup(row);game.pickup(row);
  assert.equal(game.books, 1);assert.equal(game.segmentBooks, 1);assert.equal(game.levelBooks[0], 1);
  assert.equal(world.absorbed,row);
});

test('detection removes newest books first, preserving correct segment accounting', () => {
  const {game, world} = setup();game.books=15;game.levelBooks=[10,5,0];game.segmentBooks=3;
  game.hitObstacle({});world.loss.commit();world.loss.complete();
  assert.equal(game.books,7);assert.equal(game.segmentBooks,0);
  assert.deepEqual(game.levelBooks,[7,0,0]);
});

test('detectors cannot interrupt questions, climbing, gate clearance or a paused run', () => {
  const {game} = setup();
  for (const state of ['question','climbing','paused','detecting','ending','result']) {
    game.state=state;assert.equal(game.hitObstacle({}),false);
  }
  game.state='running';game.gatePassing=true;assert.equal(game.hitObstacle({}),false);
});

test('pause freezes detection and resume returns to the same cinematic', () => {
  const {game, world} = setup();game.books=5;
  game.hitObstacle({});game.pause();
  assert.equal(game.previousState,'detecting');const clock=game.clock;
  game.update(1);assert.equal(game.clock,clock);
  game.resume();assert.equal(game.state,'detecting');
  world.loss.commit();world.loss.complete();assert.equal(game.books,2);assert.equal(game.state,'running');
});

test('AI books disappear only after every question window has closed; solving does not duplicate books', () => {
  const {game, world, element, context} = setup();context.AFRAME={THREE:{Vector3:class {}}};
  game.books=17;game.segmentBooks=5;game.levelBooks=[17,0,0];game.state='question';
  game.sound=true;game.musicStarted=true;
  const camera=element('camera-sound');
  game.answer(null,true);
  assert.equal(game.books,17);assert.equal(game.aiBooksLost,0);assert.equal(world.loss,undefined);
  assert.equal(camera.playCount,0);
  game.update(.56);assert.equal(camera.playCount,1);assert.equal(camera.paused,false);
  game.update(.54);assert.equal(game.books,17);assert.equal(world.loss,undefined);
  assert.equal(element('answer-status').textContent,'문제지를 스캔하는 중');
  game.update(.66);assert.equal(world.loss,undefined);assert.equal(camera.paused,true);
  game.update(.13);assert.equal(world.loss.amount,5);assert.equal(game.books,17);assert.equal(game.state,'detecting');
  assert.equal(element('question-panel').hidden,true);assert.equal(element('modal-layer').hidden,true);
  world.loss.fade();world.loss.commit();world.loss.complete();
  assert.equal(game.books,12);assert.equal(game.aiBooksLost,5);assert.equal(game.aiUses,1);assert.equal(game.pendingAI,true);
  assert.equal(game.world.mode,'follow');assert.equal(game.state,'running');
  const second=setup();second.context.AFRAME={THREE:{Vector3:class {}}};
  second.game.state='question';second.game.books=8;second.game.segmentBooks=8;
  second.game.answer(second.game.currentQuestion.answer);
  assert.equal(second.game.books,8);assert.equal(second.game.gateRewards[0],8);
});

test('restart clears detection, failures and all loss counters', () => {
  const {game, element} = setup();
  game.booksLost=9;game.aiBooksLost=4;game.failureReason='failed';game.books=5;game.segmentBooks=3;
  game.reset();
  assert.equal(game.books,0);assert.equal(game.segmentBooks,0);assert.equal(game.booksLost,0);assert.equal(game.aiBooksLost,0);
  assert.equal(game.failureReason,'');assert.equal(element('detection-notice').hidden,true);assert.equal(element('ending-notice').hidden,true);
  assert.equal(element('pause-button').disabled,false);
});

test('game over plays the MP3 once and stops the background music', () => {
  const {game, world, element} = setup(), sound=element('game-over-sound'), music=element('background-music');
  game.sound=true;game.musicStarted=true;music.paused=false;
  game.failDetection();
  assert.equal(sound.playCount,0,'no game-over sound before the player starts falling');
  world.fall();
  assert.equal(sound.playCount,1);assert.equal(sound.currentTime,0);assert.equal(music.paused,true);
  game.playGameOver();game.showResult(false);game.syncMusic();
  assert.equal(sound.playCount,1,'result and visibility updates must not restart the effect');
  game.reset();assert.equal(sound.paused,true);assert.equal(sound.currentTime,0);assert.equal(game.gameOverPlayed,false);
  game.state='running';game.syncMusic();assert.equal(music.paused,false);
});

test('game-over MP3 respects mute and pauses when the tab is hidden', () => {
  const {game, element, context} = setup(), sound=element('game-over-sound');
  game.musicStarted=true;game.sound=false;game.playGameOver();assert.equal(sound.playCount,0);
  game.sound=true;game.syncMusic();assert.equal(sound.playCount,1);
  context.document.hidden=true;game.syncMusic();assert.equal(sound.paused,true);
  context.document.hidden=false;sound.currentTime=.5;game.syncMusic();
  assert.equal(sound.paused,false);assert.equal(sound.currentTime,.5,'visibility resumes the effect at its current position');
  sound.ended=true;sound.paused=true;game.syncMusic();assert.equal(sound.playCount,2,'completed effect must not replay');
});

test('stair failure waits for the actual fall to play game-over audio; success stays silent', () => {
  const failure=setup();failure.game.sound=true;failure.game.musicStarted=true;failure.game.state='climbing';
  let onFall;failure.world.finish=(success,used,complete,onBreak,fall)=>{onFall=fall;};
  failure.game.finish();assert.equal(failure.element('game-over-sound').playCount,0);
  onFall();assert.equal(failure.element('game-over-sound').playCount,1);
  onFall();assert.equal(failure.element('game-over-sound').playCount,1);
  const success=setup();success.game.sound=true;success.game.musicStarted=true;success.game.state='climbing';
  success.game.used=success.context.window.Course.requiredBooks;success.world.finish=()=>{};success.game.finish();
  assert.equal(success.element('game-over-sound').playCount,0);assert.equal(success.game.gameOverPlayed,false);
});

test('summit arrival replaces background music with game_win once and reset clears it',()=>{
  const {game,world,element}=setup(),win=element('game-win-sound'),music=element('background-music');
  game.sound=true;game.musicStarted=true;game.state='climbing';game.used=50;music.paused=false;
  world.finish=()=>{};game.finish();
  assert.equal(music.paused,true);assert.equal(win.playCount,1);assert.equal(win.currentTime,0);
  game.playGameWin();game.syncMusic();game.playGameOver();assert.equal(win.playCount,1);assert.equal(game.gameOverPlayed,false);
  win.ended=true;win.paused=true;game.syncMusic();assert.equal(win.playCount,1);assert.equal(music.paused,true,'music stays stopped after victory clip ends');
  game.reset();assert.equal(game.gameWinPlayed,false);assert.equal(win.paused,true);assert.equal(win.currentTime,0);
  game.state='running';game.syncMusic();assert.equal(music.paused,false);
});

test('victory clip respects mute and resumes at its current position after tab hiding',()=>{
  const {game,element,context}=setup(),win=element('game-win-sound');
  game.musicStarted=true;game.sound=false;game.playGameWin();assert.equal(win.playCount,0);
  game.sound=true;game.syncMusic();assert.equal(win.playCount,1);
  win.currentTime=.4;context.document.hidden=true;game.syncMusic();assert.equal(win.paused,true);
  context.document.hidden=false;game.syncMusic();assert.equal(win.paused,false);assert.equal(win.currentTime,.4);
  game.sound=false;game.syncMusic();assert.equal(win.paused,true);
});

for(const [books,aiUses,expected,steps,left] of [[49,0,false,49,0],[50,0,true,50,0],[60,0,true,50,10],[50,1,false,50,0],[60,2,false,50,10]]){
  test(`${books} books with ${aiUses} AI uses: clear=${expected}, ${steps} stairs`,()=>{
    const {game,world,element,context}=setup();let outcome=null,placed=0;
    game.state='climbing';game.books=books;game.aiUses=aiUses;game.levelBooks=[books,0,0];
    world.addStep=(index,complete)=>{assert.equal(index,placed++);complete();};
    world.finish=success=>{outcome=success;};
    for(let i=0;i<65&&game.state==='climbing';i++)game.climb();
    assert.equal(outcome,expected);assert.equal(game.used,steps);assert.equal(placed,steps);assert.equal(game.books,left);
    assert.equal(game.gameWinPlayed,expected);
    if(expected)assert.ok(Math.abs(game.used*context.window.Course.stepHeight-7.2)<1e-9);
    if(aiUses>0){
      assert.ok(game.failureReason.includes('AI를 사용하지 않고'));
      game.showResult(false);assert.ok(element('result-reason').textContent.includes('AI를 사용하지 않고'));
    }
  });
}

test('school gate opens only after the last question in a stage', () => {
  const {game, world} = setup();
  game.completeGate();assert.equal(game.stage,0);assert.equal(world.openedStage,undefined);
  game.completeGate();assert.equal(game.stage,1);assert.equal(world.openedStage,0);
  game.completeGate();assert.equal(game.stage,1);assert.equal(world.openedStage,0);
  game.completeGate();assert.equal(game.stage,2);assert.equal(world.openedStage,1);
  game.completeGate();assert.equal(game.state,'finalrun');assert.equal(world.openedStage,2);
});

test('an accepted detection plays alert once, including when the player has no books', () => {
  for(const books of [0,5]){
    const {game,element}=setup(),alert=element('alert-sound');game.sound=true;game.musicStarted=true;game.books=books;
    const obstacle={};assert.equal(game.hitObstacle(obstacle),true);assert.equal(alert.playCount,1);
    game.hitObstacle(obstacle);game.hitObstacle({});assert.equal(alert.playCount,1,'duplicate hits and cinematics do not repeat the alarm');
  }
});

test('alert respects mute, pauses with the game and resets for a new run', () => {
  const {game,element,context}=setup(),alert=element('alert-sound');game.musicStarted=true;game.books=5;
  game.hitObstacle({});assert.equal(alert.playCount,0);
  game.sound=true;game.syncMusic();assert.equal(alert.playCount,1);
  game.pause();assert.equal(alert.paused,true);alert.currentTime=.3;
  game.resume();assert.equal(alert.paused,false);assert.equal(alert.currentTime,.3);
  context.document.hidden=true;game.syncMusic();assert.equal(alert.paused,true);
  game.reset();assert.equal(alert.currentTime,0);assert.equal(alert.paused,true);assert.equal(game.alertActive,false);
});

test('scanner alert stops after one second and pause resumes only the remaining clip',()=>{
  const {game,element,context}=setup(),alert=element('alert-sound'),timers=[];
  context.setTimeout=(callback,delay)=>{const timer={callback,delay};timers.push(timer);return timer;};
  context.clearTimeout=timer=>{if(timer)timer.cancelled=true;};
  game.sound=true;game.musicStarted=true;game.playAlert();assert.equal(timers.at(-1).delay,1000);
  const first=timers.at(-1);game.pause();assert.equal(first.cancelled,true);
  alert.currentTime=.4;game.resume();assert.equal(timers.at(-1).delay,600);
  timers.at(-1).callback();assert.equal(alert.paused,true);assert.equal(game.alertActive,false);
  const count=alert.playCount;game.syncMusic();assert.equal(alert.playCount,count,'expired alarm cannot restart');
  game.playAlert();const previous=timers.at(-1);game.playAlert();assert.equal(previous.cancelled,true);assert.equal(alert.currentTime,0);
  alert.currentTime=1.1;dispatch(alert,'timeupdate');assert.equal(alert.currentTime,1);assert.equal(alert.paused,true);assert.equal(game.alertActive,false);
  game.playAlert();const pending=timers.at(-1);game.reset();assert.equal(pending.cancelled,true);
});

test('game-over iris closes before the result is revealed', () => {
  const {game,element}=setup();game.motionReduced=false;game.state='ending';element('result').hidden=true;
  game.queueResult(false);game.queueResult(false);
  assert.equal(element('fail-video').hidden,false,'fall ending video plays first');element('fail-video-skip').onclick();
  assert.equal(game.jobs.length,1,'the transition is queued only once');
  const opening=element('game-over-iris-opening'),radius=()=>Number(opening.getAttribute('r'));
  const initial=radius();assert.ok(initial>Math.hypot(1440,900)/2,'initial opening covers the complete viewport');
  game.update(.6);assert.ok(radius()>0&&radius()<initial);assert.equal(game.state,'ending');assert.equal(element('result').hidden,true);
  game.update(.55);assert.equal(radius(),0);assert.equal(game.state,'ending','black frame is held briefly');
  game.update(.21);assert.equal(game.state,'result');assert.equal(element('result').hidden,false);
  assert.equal(radius(),0);assert.equal(element('game-over-iris').hidden,false,'results sit above a fully black background');
});

for(const [name,success] of [['success',true],['fail',false]]){
  test(name+' holds the final video frame behind the result until restart',()=>{
    const {game,element}=setup();game.motionReduced=false;game.reset();game.state='ending';
    const video=element(name+'-video-player'),wrapper=element(name+'-video');
    game.queueResult(success);assert.equal(wrapper.hidden,false);
    video.currentTime=8;video.onended();
    assert.equal(video.paused,true);assert.equal(video.currentTime,8);
    assert.equal(element(name+'-video-skip').hidden,true);
    assert.equal(game.gameOverIris,null);assert.equal(element('game-over-iris').hidden,true);
    game.update(.29);assert.equal(game.state,'ending');
    game.update(.02);assert.equal(game.state,'result');
    assert.equal(wrapper.hidden,false);assert.equal(element('game-over-iris').hidden,true);
    assert.equal(element('result').hidden,false);
    game.reset();assert.equal(wrapper.hidden,true);
  });
}

test('reduced motion uses a brief black fade instead of a shrinking aperture', () => {
  const {game,element}=setup();game.state='ending';game.queueResult(false);game.update(.04);
  assert.equal(element('game-over-iris-opening').getAttribute('r'),'0');
  assert.ok(Number(element('game-over-iris').style.opacity)>0&&Number(element('game-over-iris').style.opacity)<1);
  game.update(.07);assert.equal(game.state,'result');
});

test('result statistics start at zero and count up one at a time to exact totals', () => {
  const {game,element}=setup();game.motionReduced=false;game.used=20;game.booksLost=7;game.solved=[true,true,false,false,true];
  game.showResult(true);
  assert.equal(element('ending-message').textContent,'');assert.equal(game.endingRevealed,false);
  const entries=game.resultCounters.entries;
  assert.equal(entries.length,2);assert.equal(entries[0].el.textContent,'0/5개');assert.equal(entries[1].el.textContent,'0권');
  for(let i=0;i<entries.length;i++){
    const entry=entries[i],time=entry.start+entry.duration*.45;
    game.update(time-game.resultCounters.elapsed);
    const intermediate=parseFloat(entry.el.textContent);
    assert.ok(intermediate>0&&intermediate<entry.target,'visible card has an intermediate count');
    for(const waiting of entries.slice(i+1))assert.equal(parseFloat(waiting.el.textContent),0,'later statistics wait their turn');
    game.update(entry.start+entry.duration+.001-game.resultCounters.elapsed);
    assert.equal(entry.el.textContent,entry.format(entry.target));
  }
  assert.equal(game.resultCounters,null);assert.equal(entries[0].el.textContent,'3/5개');assert.equal(entries[1].el.textContent,'20권');
  assert.equal(game.used,20);assert.equal(game.booksLost,7,'count-up never changes actual game statistics');
  assert.equal(game.endingRevealed,true);assert.equal(element('ending-message').textContent,game.endingMessage);
});

test('pause after AI closes the dialog cannot reopen the question before book loss', () => {
  const {game,world,element}=setup();game.state='question';game.questionClosed=false;game.books=3;game.segmentBooks=3;game.levelBooks=[3,0,0];
  game.answer(null,true);game.update(1.76);assert.equal(element('question-panel').hidden,true);assert.equal(element('modal-layer').hidden,true);
  game.pause();game.resume();assert.equal(element('question-panel').hidden,true);assert.equal(element('modal-layer').hidden,true);
  game.update(.13);world.loss.commit();world.loss.complete();
  assert.equal(game.books,0);assert.equal(game.state,'running','AI leaving no books does not cause a detector defeat');
});

test('book pickup is louder and temporarily lowers background music', () => {
  const {game}=setup();game.sound=true;let volume=0;game.tone=(frequency,duration,gain)=>volume=gain;
  game.pickup({});assert.ok(volume>=.15);assert.equal(game.music.volume,.045);assert.ok(game.music.volume<game.musicBaseVolume);
  game.state='question';game.update(1);assert.ok(game.music.volume>.15&&game.music.volume<=game.musicBaseVolume);
});

test('page reading uses a clear rustling sound and ducks music', () => {
  const {game}=setup();game.sound=true;let peak=0,started=0,created=0;
  const param={setValueAtTime(){},linearRampToValueAtTime(value){peak=value;},exponentialRampToValueAtTime(){}};
  game.audio={currentTime:0,sampleRate:8000,destination:{},
    createBuffer(channels,length){created++;return {getChannelData:()=>new Float32Array(length)};},
    createBufferSource(){return {connect(){},start(){started++;},stop(){}};},
    createBiquadFilter(){return {frequency:{},Q:{},connect(){}};},createGain(){return {gain:param,connect(){}};}
  };
  game.playReadingSound();game.playReadingSound();
  assert.equal(started,2);assert.equal(created,1);assert.ok(peak>=.2);assert.equal(game.music.volume,.045);
});

test('book-destroy MP3 starts at the fade, respects mute and is stopped on restart', () => {
  const {game,world,element}=setup(),sound=element('book-destroy-sound');game.sound=true;game.musicStarted=true;
  game.books=5;game.hitObstacle({});assert.equal(sound.playCount,0);
  world.loss.fade();assert.equal(sound.playCount,1);assert.equal(game.music.volume,.045);
  game.pause();assert.equal(sound.paused,true);game.resume();assert.equal(sound.paused,false);
  game.reset();assert.equal(sound.paused,true);assert.equal(sound.currentTime,0);assert.equal(game.bookDestroyActive,false);
});

test('all game-over screens display the fixed footer from the built-in ending catalog',()=>{
  const {game,element,context}=setup();
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/endings.js'),'utf8'),context);
  const footer=context.window.Endings.get('detected').message;
  for(const [kind,used,aiUses] of [['detected',0,2],['insufficientBooks',28,0],['insufficientBooks',50,1]]){
    game.failureKind=kind;game.used=used;game.aiUses=aiUses;game.showResult(false);
    assert.equal(element('ending-message').textContent,footer);assert.equal(game.endingMessage,footer);
  }
});

test('ending selection passes actual statistics to the catalog and preserves failure details', () => {
  const {game,element,context}=setup();let selection;
  context.window.Endings={get(key,values){selection={key,values};return {title:'내 엔딩',message:'내가 수정한 마지막 문구'};}};
  game.failureKind='detected';game.failureReason='AI 감지로 책 0권';game.used=4;game.booksLost=8;game.showResult(false);
  assert.equal(selection.key,'detected');assert.equal(selection.values.height,'0.6');assert.equal(selection.values.booksLost,8);
  assert.equal(element('result-title').textContent,'내 엔딩');assert.equal(element('ending-message').textContent,'내가 수정한 마지막 문구');
  assert.equal(element('result-reason').textContent,'결국 스캐너에 감지되어 탈락했습니다.');
});

test('stair failure shows its explicit reason and keeps the scanner footer',()=>{
  const {game,element}=setup();game.failureKind='insufficientBooks';game.failureReason='정상까지 책 52권 부족';game.showResult(false);
  assert.equal(element('result-title').textContent,'GAME OVER');
  assert.equal(element('result-reason').hidden,false);assert.equal(element('result-reason').textContent,'책이 부족해 정상에 도달하지 못하고 계단에서 추락했습니다.');
  const footer=element('ending-message').textContent;
  game.failureKind='detected';game.failureReason='AI 감지로 탈락';game.showResult(false);
  assert.equal(element('result-reason').hidden,false);assert.equal(element('result-reason').textContent,'결국 스캐너에 감지되어 탈락했습니다.');
  assert.equal(element('ending-message').textContent,footer);
});

test('both failures use three summary cards while summit success switches to two cards',()=>{
  const {game,element}=setup();game.motionReduced=false;game.failureKind='detected';game.used=12;game.booksLost=7;game.solved=[true,true,false,false,false];
  game.showResult(false);
  assert.equal(element('result-height-block').hidden,true);assert.equal(element('result-stats').hidden,true);assert.equal(game.resultCounters,null);
  for(const id of ['result-height','solved-count','used-count','lost-count'])assert.equal(element(id).textContent,'');
  assert.equal(game.endingRevealed,true);assert.ok(element('ending-message').textContent);
  assert.ok(!element('live-status').textContent.includes('최종 높이'),'spoken result omits the legacy height statistics');
  game.failureKind='insufficientBooks';game.showResult(false);
  assert.equal(element('result-height-block').hidden,true);assert.equal(element('result-stats').hidden,true);assert.equal(game.resultCounters,null);
  assert.equal(element('result-summary').children.length,3);
  game.showResult(true);assert.equal(element('result-summary').hidden,false);assert.equal(element('result-summary').children.length,2);
});

test('scanner summary replaces the three example numbers with actual run totals',()=>{
  const {game,element}=setup();game.failureKind='detected';game.aiUses=2;game.aiBooksLost=12;game.booksLost=8;
  game.showResult(false);
  assert.equal(element('result-title').textContent,'GAME OVER');
  const cards=element('result-summary').children;assert.equal(cards.length,3);
  assert.deepEqual(cards.map(card=>card.children.map(child=>child.textContent)),[['AI로 넘긴 문제','2개'],['사라진 책','20권'],['늘어난 스캐너','2개']]);
  assert.equal(element('result-summary').hidden,false);assert.equal(element('result-reason').textContent,'결국 스캐너에 감지되어 탈락했습니다.');
  assert.equal(element('result-height-block').hidden,true);assert.equal(element('result-stats').hidden,true);assert.equal(game.resultCounters,null);
});

test('each stair crack reuses a bounded voice pool and stops on mute or restart',()=>{
  const {game}=setup();game.sound=true;game.musicStarted=true;
  for(let i=0;i<14;i++)game.playStairBreak(i,14);
  assert.equal(game.stairBreakVoices.length,6);assert.equal(game.stairBreakVoices.reduce((n,v)=>n+v.playCount,0),14);
  assert.ok(game.stairBreakVoices.every(v=>v.volume>0&&v.volume<.3));
  game.sound=false;game.syncMusic();assert.ok(game.stairBreakVoices.every(v=>v.paused));
  game.playStairBreak(15,14);assert.equal(game.stairBreakVoices.reduce((n,v)=>n+v.playCount,0),14);
  game.reset();assert.ok(game.stairBreakVoices.every(v=>v.paused&&v.currentTime===0));
});

test('reduced motion shows final values immediately and restart cancels pending counts', () => {
  const {game,element}=setup();game.used=10;game.booksLost=0;game.showResult(true);
  assert.equal(element('result-summary').children[1].children[1].textContent,'10권');assert.equal(game.resultCounters,null);
  game.motionReduced=false;game.showResult(true);game.update(.8);assert.notEqual(game.resultCounters,null);
  game.reset();assert.equal(game.resultCounters,null);assert.equal(game.resultPending,false);
  game.state='menu';const count=element('result-height').textContent;game.update(10);assert.equal(element('result-height').textContent,count);
  game.state='ending';game.queueResult(false);game.reset();game.state='menu';game.update(10);
  assert.equal(game.state,'menu');assert.equal(element('result').hidden,true,'a previous ending cannot reopen the result after restart');
});

test('stair failure shows collected versus required books and only success says summit reached',()=>{
  const {game,element}=setup();game.used=28;game.solved=[true,true,false,true,false];game.failureKind='insufficientBooks';game.showResult(false);
  assert.equal(element('result-title').textContent,'GAME OVER');
  assert.deepEqual(element('result-summary').children.map(card=>card.children.map(child=>child.textContent)),[['AI로 넘긴 문제','0개'],['모은 책 / 필요 책','28/50권'],['늘어난 스캐너','0개']]);
  assert.ok(element('ending-message').textContent.includes('79.4%'));
  game.used=60;game.solved=[true,true,true,true,true];game.showResult(true);assert.equal(element('result-title').textContent,'정상 도달!');
  assert.deepEqual(element('result-summary').children.map(card=>card.children.map(child=>child.textContent)),[['직접 푼 문제','5/5개'],['쌓은 책','60권']]);
  assert.equal(element('result-reason').hidden,true);
});
