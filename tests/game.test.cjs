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
      addEventListener() {}, setAttribute(name,value) {this.attributes[name]=String(value);}, getAttribute(name){return this.attributes[name];}, focus() {}, pause() {this.paused=true;},
      play() {this.paused=false;this.playCount++;return Promise.resolve();},
      animate() {return {finished: Promise.resolve()};},
      replaceChildren(...children) {this.children = children;},
    });
    return elements.get(id);
  };
  const window = {addEventListener() {}};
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
    player: {position: {clone: () => ({add() {return this;}})}, rotation: {}},
    hazards: {isLive: () => true, evaporate() {}},
    beginBookLoss(amount, commit, complete) {world.loss = {amount, commit, complete};},
    detectorDefeat(complete) {world.defeat = complete;},
    collect(row) {if (row.collected) return false; row.collected = true; return true;},
    burst() {}, leaveStudy(stage, question, complete) {complete();},
    checkpoints:Array.from({length:5},()=>({visible:true})),
    openLevelGate(stage) {world.openedStage=stage;},
  };
  game.world = world;game.state = 'running';
  return {game, world, element, context};
}

for (const [books, lost, remaining] of [[10,5,5], [5,3,2], [3,2,1], [2,1,1], [1,1,0], [0,0,0], [217,109,108]]) {
  test(`detector: ${books} books loses ${lost}, leaves ${remaining}`, () => {
    const {game, world} = setup();
    game.books = books;game.levelBooks = [books,0,0];game.segmentBooks = books;
    const obstacle = {};
    assert.equal(game.hitObstacle(obstacle), true);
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

test('pickup awards one book immediately and cannot be collected twice', () => {
  const {game} = setup(), row = {};
  game.pickup(row);game.pickup(row);
  assert.equal(game.books, 1);assert.equal(game.segmentBooks, 1);assert.equal(game.levelBooks[0], 1);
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

test('AI skipping removes only this segment; solving never duplicates collected books', () => {
  const {game, context} = setup();context.AFRAME={THREE:{Vector3:class {}}};
  game.books=17;game.segmentBooks=5;game.levelBooks=[17,0,0];game.state='question';
  game.answer(null,true);
  assert.equal(game.books,12);assert.equal(game.aiBooksLost,5);assert.equal(game.aiUses,1);assert.equal(game.pendingAI,true);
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
  const {game, element} = setup(), sound=element('game-over-sound'), music=element('background-music');
  game.sound=true;game.musicStarted=true;music.paused=false;
  game.failDetection();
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

test('stair failure plays game-over audio; successful result does not', () => {
  const failure=setup();failure.game.sound=true;failure.game.musicStarted=true;failure.game.state='climbing';
  failure.world.finish=()=>{};failure.game.finish();assert.equal(failure.element('game-over-sound').playCount,1);
  const success=setup();success.game.sound=true;success.game.musicStarted=true;success.game.state='climbing';
  success.game.used=success.context.window.Course.requiredBooks;success.world.finish=()=>{};success.game.finish();
  assert.equal(success.element('game-over-sound').playCount,0);assert.equal(success.game.gameOverPlayed,false);
});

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

test('game-over iris closes before the result is revealed', () => {
  const {game,element}=setup();game.motionReduced=false;game.state='ending';element('result').hidden=true;
  game.queueResult(false);game.queueResult(false);
  assert.equal(game.jobs.length,1,'the transition is queued only once');
  const opening=element('game-over-iris-opening'),radius=()=>Number(opening.getAttribute('r'));
  const initial=radius();assert.ok(initial>Math.hypot(1440,900)/2,'initial opening covers the complete viewport');
  game.update(.6);assert.ok(radius()>0&&radius()<initial);assert.equal(game.state,'ending');assert.equal(element('result').hidden,true);
  game.update(.55);assert.equal(radius(),0);assert.equal(game.state,'ending','black frame is held briefly');
  game.update(.21);assert.equal(game.state,'result');assert.equal(element('result').hidden,false);
  assert.equal(radius(),0);assert.equal(element('game-over-iris').hidden,false,'results sit above a fully black background');
});

test('success uses the existing ending hold without an iris and restart clears blackout', () => {
  const {game,element}=setup();game.motionReduced=false;game.reset();game.state='ending';
  game.queueResult(true);assert.equal(game.gameOverIris,null);assert.equal(element('game-over-iris').hidden,true);
  game.update(.79);assert.equal(game.state,'ending');game.update(.02);assert.equal(game.state,'result');
  game.reset();game.state='ending';game.queueResult(false);game.update(.5);assert.notEqual(game.gameOverIris,null);
  game.reset();game.state='menu';game.update(3);
  assert.equal(game.gameOverIris,null);assert.equal(element('game-over-iris').hidden,true);assert.equal(game.state,'menu');
});

test('reduced motion uses a brief black fade instead of a shrinking aperture', () => {
  const {game,element}=setup();game.state='ending';game.queueResult(false);game.update(.04);
  assert.equal(element('game-over-iris-opening').getAttribute('r'),'0');
  assert.ok(Number(element('game-over-iris').style.opacity)>0&&Number(element('game-over-iris').style.opacity)<1);
  game.update(.07);assert.equal(game.state,'result');
});

test('result statistics start at zero and count up one at a time to exact totals', () => {
  const {game,element}=setup();game.motionReduced=false;game.used=20;game.booksLost=7;game.solved=[true,true,false,false,true];
  game.showResult(false);
  assert.equal(element('result-height').textContent,'0.0');assert.equal(element('solved-count').textContent,'0 / 5');
  assert.equal(element('used-count').textContent,'0권');assert.equal(element('lost-count').textContent,'0권');
  const entries=game.resultCounters.entries;
  for(let i=0;i<entries.length;i++){
    const entry=entries[i],time=entry.start+entry.duration*.45;
    game.update(time-game.resultCounters.elapsed);
    const intermediate=parseFloat(element(entry.id).textContent);
    assert.ok(intermediate>0&&intermediate<entry.target,entry.id+' has an intermediate count');
    for(const waiting of entries.slice(i+1))assert.equal(parseFloat(element(waiting.id).textContent),0,'later statistics wait their turn');
    game.update(entry.start+entry.duration+.001-game.resultCounters.elapsed);
    assert.equal(element(entry.id).textContent,entry.format(entry.target));
  }
  assert.equal(game.resultCounters,null);assert.equal(element('result-height').textContent,'2.4');
  assert.equal(element('solved-count').textContent,'3 / 5');assert.equal(element('used-count').textContent,'20권');assert.equal(element('lost-count').textContent,'7권');
  assert.equal(game.used,20);assert.equal(game.booksLost,7,'count-up never changes actual game statistics');
});

test('reduced motion shows final values immediately and restart cancels pending counts', () => {
  const {game,element}=setup();game.used=10;game.booksLost=0;game.showResult(false);
  assert.equal(element('result-height').textContent,'1.2');assert.equal(element('used-count').textContent,'10권');assert.equal(game.resultCounters,null);
  game.motionReduced=false;game.showResult(false);game.update(.8);assert.notEqual(game.resultCounters,null);
  game.reset();assert.equal(game.resultCounters,null);assert.equal(game.resultPending,false);
  game.state='menu';const count=element('result-height').textContent;game.update(10);assert.equal(element('result-height').textContent,count);
  game.state='ending';game.queueResult(false);game.reset();game.state='menu';game.update(10);
  assert.equal(game.state,'menu');assert.equal(element('result').hidden,true,'a previous ending cannot reopen the result after restart');
});
