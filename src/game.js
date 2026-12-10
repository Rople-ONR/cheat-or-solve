(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const QUIZ=window.Quiz;
  const COURSE=window.Course;

  class Game {
    constructor(){
      this.state='loading';this.stage=0;this.questionIndex=0;this.books=0;this.segmentBooks=0;this.distance=0;
      this.solved=Array(QUIZ.totalQuestions).fill(null);this.levelBooks=[0,0,0];this.questionSets=QUIZ.createRun();
      this.used=0;this.clock=0;this.jobs=[];this.gatePassing=false;this.climbBusy=false;this.lastStep=0;this.sound=true;this.keys={};this.drag=null;
      this.invulnerableUntil=0;this.booksLost=0;
      this.aiUses=0;this.aiBooksLost=0;this.pendingAI=false;this.gateRewards=Array(QUIZ.totalQuestions).fill(null);this.failureReason='';
      this.motionReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.resultCounters=null;this.resultPending=false;this.gameOverIris=null;
      this.music=$('background-music');this.music.volume=.3;this.musicStarted=false;
      this.gameOverSound=$('game-over-sound');this.gameOverSound.volume=.8;this.gameOverPlayed=false;
      this.alertSound=$('alert-sound');this.alertSound.volume=.75;this.alertActive=false;
      try{this.sound=localStorage.getItem('cheat-or-solve-sound')!=='off';}catch{}
      this.updateSoundButton();this.bindEvents();
      document.addEventListener('world-ready',()=>this.connect());
      document.addEventListener('runner-ready',()=>this.ready());
      document.addEventListener('detector-ready',()=>this.ready());
      document.addEventListener('book-ready',()=>this.ready());
      document.addEventListener('runner-error',()=>this.loadError());
      const asset=$('runner-asset');asset.addEventListener('progress',e=>{if(e.detail?.total)$('loading-fill').style.width=(20+e.detail.loaded/e.detail.total*65)+'%';});
      this.loadTimeout=setTimeout(()=>{if(this.state==='loading')this.loadError();},45000);
      $('loading-fill').style.width='25%';
      if(window.runnerWorld)this.connect();
    }
    connect(){this.world=window.runnerWorld;$('loading-fill').style.width='85%';if(this.world.modelReady)this.ready();}
    get currentQuestion(){return this.questionSets[this.stage]?.[this.questionIndex];}
    ready(){
      if(!this.world||!this.world.modelReady||!this.world.bookModelReady||!this.world.hazards.modelReady||this.state!=='loading')return;
      clearTimeout(this.loadTimeout);$('loading-fill').style.width='100%';
      this.state='menu';$('menu').hidden=false;
      $('loading').animate([{opacity:1},{opacity:0}],{duration:this.motionReduced?0:350,fill:'forwards'}).finished.then(()=>$('loading').hidden=true);
      this.announce('게임 준비 완료');
    }
    loadError(){if(this.state!=='loading')return;$('loading-label').textContent='게임을 불러오지 못했습니다';$('reload-button').hidden=false;}
    bindEvents(){
      $('reload-button').addEventListener('click',()=>location.reload());
      $('start-button').addEventListener('click',()=>this.start());
      $('pause-button').addEventListener('click',()=>this.pause());
      $('resume-button').addEventListener('click',()=>this.resume());
      $('restart-button').addEventListener('click',()=>this.start());
      $('home-button').addEventListener('click',()=>this.home());
      $('play-again-button').addEventListener('click',()=>this.start());
      $('result-home-button').addEventListener('click',()=>this.home());
      $('ai-button').addEventListener('click',()=>this.answer(null,true));
      $('sound-button').addEventListener('click',()=>{this.sound=!this.sound;this.updateSoundButton();if(this.sound){this.unlockAudio();this.tone(660,.1);}this.syncMusic();try{localStorage.setItem('cheat-or-solve-sound',this.sound?'on':'off');}catch{}});
      window.addEventListener('pointerup',()=>{this.drag=null;});
      window.addEventListener('pointercancel',()=>{this.drag=null;});
      $('game').addEventListener('pointerdown',e=>{
        if(e.target.closest('button')||!['running','finalrun'].includes(this.state))return;
        if(e.pointerType==='mouse')this.world.targetX=this.screenToLane(e.clientX);
        this.drag={x:e.clientX,target:this.world.targetX};
      });
      window.addEventListener('pointermove',e=>{if(!this.drag||!['running','finalrun'].includes(this.state))return;const sensitivity=6/Math.min(window.innerWidth,620);this.world.targetX=Math.max(-2.13,Math.min(2.13,this.drag.target+(e.clientX-this.drag.x)*sensitivity));});
      window.addEventListener('keydown',e=>{
        if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key)&&!e.target.closest('button'))e.preventDefault();
        this.keys[e.key.toLowerCase()]=true;
        if(e.key==='Escape'){if(this.state==='paused')this.resume();else this.pause();}
        if(this.state==='question'&&['1','2','3'].includes(e.key))this.answer(this.currentQuestion.options[Number(e.key)-1]);
        this.trapFocus(e);
      });
      window.addEventListener('keyup',e=>{delete this.keys[e.key.toLowerCase()];});
      window.addEventListener('blur',()=>{this.keys={};this.drag=null;this.pause();});
      document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause();this.syncMusic();});
      $('answer-options').addEventListener('click',e=>{const b=e.target.closest('[data-answer]');if(b)this.answer(Number(b.dataset.answer));});
    }
    screenToLane(x){return Math.max(-2.13,Math.min(2.13,(x/innerWidth-.5)*6));}
    reset(){
      this.clearResultCounters();this.resultPending=false;this.clearGameOverIris();
      this.music.pause();this.music.currentTime=0;
      this.gameOverSound.pause();this.gameOverSound.currentTime=0;this.gameOverPlayed=false;
      this.alertSound.pause();this.alertSound.currentTime=0;this.alertActive=false;
      this.invulnerableUntil=0;this.booksLost=0;
      this.aiUses=0;this.aiBooksLost=0;this.pendingAI=false;this.gateRewards=Array(QUIZ.totalQuestions).fill(null);this.failureReason='';
      $('damage-feedback').classList.remove('show');$('damage-vignette').classList.remove('show');
      this.jobs=[];this.clock=0;this.stage=0;this.questionIndex=0;this.books=0;this.segmentBooks=0;this.distance=0;this.used=0;
      this.solved=Array(QUIZ.totalQuestions).fill(null);this.levelBooks=[0,0,0];this.questionSets=QUIZ.createRun();
      this.climbBusy=false;this.gatePassing=false;this.keys={};this.drag=null;this.world.reset();this.world.ghostStairs.visible=true;
      for(const id of ['menu','hud','modal-layer','pause-panel','question-panel','climb-controls','result','banner','detection-notice','ending-notice'])$(id).hidden=true;
      $('pause-button').disabled=false;
      $('run-progress').hidden=false;$('stage-progress').hidden=false;
      this.updateHUD();
    }
    start(){
      if(!this.world?.modelReady)return;
      this.unlockAudio();this.reset();this.state='transition';this.syncMusic();this.tone(523,.12);$('hud').hidden=false;this.pop($('hud'));
      this.world.startCamera(()=>{
        this.state='ready';this.showBanner('READY?',.85);
        this.after(.9,()=>{this.showBanner('GO!',.6);this.tone(784,.15);});
        this.after(1.5,()=>{this.state='running';this.world.animateCharacter('Running',true);});
      });
    }
    home(){this.reset();this.state='menu';this.syncMusic();$('menu').hidden=false;this.pop($('menu'));$('start-button').focus({preventScroll:true});}
    after(seconds,fn){this.jobs.push({at:this.clock+seconds,fn});}
    showBanner(text,duration=1.15){const id=(this.bannerId||0)+1;this.bannerId=id;$('banner').textContent=text;$('banner').hidden=false;this.pop($('banner'));this.after(duration,()=>{if(this.bannerId===id)$('banner').hidden=true;});this.announce(text);}
    pop(el){if(this.motionReduced)return;el.animate([{opacity:0,scale:'.82'},{opacity:1,scale:'1.04',offset:.75},{opacity:1,scale:'1'}],{duration:360,easing:'cubic-bezier(.2,.75,.3,1)'});}
    updateHUD(){
      $('book-count').textContent=this.books;$('book-counter').setAttribute('aria-label',`보유한 책 ${this.books}권`);
      $('book-meter').setAttribute('aria-valuenow',this.books);
      $('book-meter').setAttribute('aria-valuemax',Math.max(COURSE.requiredBooks,this.books+this.used));
      const cells=$('book-meter').children;
      for(let i=0;i<3;i++){
        const before=this.levelBooks.slice(0,i).reduce((sum,count)=>sum+count,0);
        const booksLeft=Math.max(0,Math.min(this.levelBooks[i],this.books-before));
        cells[i].style.setProperty('--fill',Math.min(100,booksLeft/(COURSE.requiredBooks/COURSE.levels)*100)+'%');cells[i].classList.remove('missing');
      }
      document.querySelectorAll('.stage-dot').forEach((el,i)=>{
        const offset=COURSE.checkpointIndex(i,0),results=this.solved.slice(offset,offset+QUIZ.questionsPerLevel[i]);
        el.className='stage-dot';if(i===this.stage)el.classList.add('current');
        if(results.every(result=>result!==null))el.classList.add(results.every(Boolean)?'done':'cheated');
      });
      $('stage-progress').setAttribute('aria-label',`${Math.min(this.stage+1,3)}구간 / 총 3구간`);
      $('height-value').textContent=(this.used*COURSE.stepHeight).toFixed(1);
      $('run-progress-fill').style.width=Math.min(100,this.distance/COURSE.climbStart*100)+'%';
    }
    changeBooks(amount){
      this.books=Math.max(0,this.books+amount);this.world.setResources(this.books,amount>0);this.updateHUD();
      if(!this.motionReduced)$('book-icon').animate([{transform:'scale(1)'},{transform:amount>0?'scale(1.5) rotate(-12deg)':'scale(.66) rotate(9deg)',offset:.35},{transform:'scale(1.13)',offset:.7},{transform:'scale(1)'}],{duration:450,easing:'ease-out'});
      this.pop($('book-count'));
    }
    pickup(row){
      if(!this.world.collect(row))return;
      this.segmentBooks++;this.levelBooks[this.stage]++;this.changeBooks(1);
      this.tone(700+Math.min(this.segmentBooks,24)*25,.045,.045);
      $('pickup-feedback').textContent='+1';$('pickup-feedback').style.color='#fffdf0';$('pickup-feedback').classList.remove('show');void $('pickup-feedback').offsetWidth;$('pickup-feedback').classList.add('show');
    }
    removeBooks(amount){
      const lost=Math.min(this.books,amount);let remaining=lost;
      // Books are removed from the top of the stack, including this segment first.
      this.segmentBooks=Math.max(0,this.segmentBooks-lost);
      for(let i=this.levelBooks.length-1;i>=0&&remaining>0;i--){const taken=Math.min(this.levelBooks[i],remaining);this.levelBooks[i]-=taken;remaining-=taken;}
      this.changeBooks(-lost);return lost;
    }
    hitObstacle(obstacle){
      if(!['running','finalrun'].includes(this.state)||this.gatePassing||!this.world.hazards.isLive(obstacle)||obstacle.hit||this.clock<this.invulnerableUntil)return false;
      obstacle.hit=true;
      this.playAlert();
      $('damage-vignette').classList.remove('show');void $('damage-vignette').offsetWidth;$('damage-vignette').classList.add('show');
      if(this.books===0){this.failDetection();return true;}
      const returnState=this.state,before=this.books,lost=Math.ceil(before/2);
      this.state='detecting';this.keys={};this.drag=null;$('banner').hidden=true;
      $('detection-detail').textContent=`${before}권 중 ${lost}권 소멸 · 홀수는 반올림`;$('detection-notice').hidden=false;
      this.tone(135,.18,.1);this.announce(`AI 감지. 책 ${before}권 중 ${lost}권이 사라집니다.`);
      this.world.beginBookLoss(lost,()=>{
        this.booksLost+=lost;this.removeBooks(lost);
        $('damage-feedback').textContent=`−${lost}권`;$('damage-feedback').classList.remove('show');void $('damage-feedback').offsetWidth;$('damage-feedback').classList.add('show');
        $('detection-detail').textContent=`${before}권 → ${this.books}권 · ${lost}권 소멸`;
      },()=>{
        $('detection-notice').hidden=true;
        if(this.books===0){this.failDetection();return;}
        this.invulnerableUntil=this.clock+1.25;this.state=returnState;this.world.animateCharacter('Running',true);
      });
      return true;
    }
    failDetection(){
      this.failureReason='AI 감지기에 걸려 보유한 책이 0권이 되었습니다.';
      this.state='ending';this.keys={};this.drag=null;this.jobs=[];$('pause-button').disabled=true;$('banner').hidden=true;
      this.playGameOver();
      $('ending-notice').textContent='책 0권 · AI 감지로 탈락';$('ending-notice').hidden=false;
      this.announce(this.failureReason);
      this.world.detectorDefeat(()=>this.queueResult(false));
    }
    openQuestion(){
      this.state='question';this.world.animateCharacter('Walking',false);this.world.player.rotation.z=0;
      this.world.beginStudy(this.stage,this.questionIndex);
      const q=this.currentQuestion;$('question-panel').style.setProperty('--level',q.color);
      $('question-progress').textContent=`${this.questionIndex+1} / ${QUIZ.questionsPerLevel[this.stage]}`;
      $('question-progress').setAttribute('aria-label',`${this.stage+1}레벨 ${this.questionIndex+1}번째 게이트 / 총 ${QUIZ.questionsPerLevel[this.stage]}게이트`);
      $('question-frame').src='assets/image/'+q.frame;$('correct-badge').src='assets/image/'+q.badge;$('correct-badge').hidden=true;
      $('equation').innerHTML=q.displayExpression+' = <span>?</span>';$('answer-status').textContent='';
      $('answer-options').replaceChildren(...q.options.map(value=>{const b=document.createElement('button');b.className='answer-button';if(String(value).length>3)b.classList.add('long-answer');b.textContent=value;b.dataset.answer=value;b.setAttribute('aria-label',`${value} 선택`);return b;}));
      $('ai-action').hidden=false;$('ai-button').disabled=false;$('ai-button').innerHTML='<span class="ai-sparkle" aria-hidden="true">✦</span>AI로 넘기기';
      $('ai-caption').textContent=`이 구간 책 ${this.segmentBooks}권 소멸 · 다음 구간 감지기 추가`;
      $('modal-layer').hidden=false;$('question-panel').hidden=false;$('pause-panel').hidden=true;
      this.pop($('question-panel'));
      $('banner').hidden=true;this.tone(523,.13);$('answer-options').firstChild.focus({preventScroll:true});this.announce(`${this.stage+1}레벨 ${this.questionIndex+1}번째 문제. ${q.spokenExpression}.`);
    }
    answer(value,ai=false){
      if(this.state!=='question')return;const q=this.currentQuestion;
      if(!ai&&value!==q.answer){
        const b=[...$('answer-options').children].find(el=>Number(el.dataset.answer)===value);
        if(b){b.classList.remove('wrong');void b.offsetWidth;b.classList.add('wrong');}
        $('answer-status').textContent='다시 생각해 보세요';this.tone(185,.14);this.announce('다시 생각해 보세요');return;
      }
      this.state='resolving';this.solved[COURSE.checkpointIndex(this.stage,this.questionIndex)]=!ai;
      [...$('answer-options').children].forEach(b=>{b.disabled=true;b.classList.toggle('selected',Number(b.dataset.answer)===q.answer);b.classList.toggle('dimmed',Number(b.dataset.answer)!==q.answer);});
      $('ai-button').disabled=true;
      if(ai){
        const lost=this.segmentBooks;this.aiBooksLost+=this.removeBooks(lost);this.world.hazards.evaporate(lost);
        this.gateRewards[COURSE.checkpointIndex(this.stage,this.questionIndex)]=0;this.aiUses++;this.pendingAI=true;
        $('ai-button').textContent='AI가 해결하는 중';this.after(.65,()=>{$('equation').innerHTML=q.displayExpression+' = <span>'+q.answer+'</span>';$('answer-status').textContent='';$('ai-action').hidden=true;this.tone(440,.12);});
      }else{
        $('equation').innerHTML=q.displayExpression+' = <span>'+q.answer+'</span>';$('answer-status').textContent='정답!';$('correct-badge').hidden=false;$('ai-action').hidden=true;
        const reward=this.segmentBooks;this.gateRewards[COURSE.checkpointIndex(this.stage,this.questionIndex)]=reward;this.world.burst(this.world.player.position.clone().add(new AFRAME.THREE.Vector3(0,1.5,.3)),'#95f552',24);
        this.tone(659,.13);this.after(.13,()=>this.tone(784,.13));this.after(.26,()=>this.tone(1047,.2));this.announce(`정답. 이 구간에서 모은 책 ${reward}권을 지켰습니다.`);
      }
      this.after(ai?1.1:1.45,()=>{
        this.segmentBooks=0;this.world.setResources(this.books);
        $('modal-layer').hidden=true;$('question-panel').hidden=true;
        this.world.leaveStudy(this.stage,this.questionIndex,()=>{this.gatePassing=true;this.state='running';this.world.targetX=0;});
        $('pause-button').focus({preventScroll:true});
      });
    }
    completeGate(){
      const passed=COURSE.checkpointIndex(this.stage,this.questionIndex);
      this.world.checkpoints[COURSE.checkpointIndex(this.stage,this.questionIndex)].visible=false;
      this.gatePassing=false;this.questionIndex++;
      if(this.questionIndex===QUIZ.questionsPerLevel[this.stage]){
        this.world.openLevelGate(this.stage);
        this.stage++;this.questionIndex=0;
        if(this.stage<COURSE.levels)this.showBanner('LEVEL '+(this.stage+1),1.2);
        else{this.state='finalrun';this.showBanner('최종 도전',1.2);}
      }
      if(this.pendingAI){this.world.hazards.activateFrom(passed+1,this.aiUses);this.pendingAI=false;}
      this.updateHUD();
    }
    pause(){
      if(!['running','finalrun','question','climbing','ready','resolving','detecting'].includes(this.state))return;
      this.previousState=this.state;this.previousFocus=document.activeElement;this.state='paused';this.syncMusic();this.keys={};
      $('question-panel').hidden=true;$('modal-layer').hidden=false;$('pause-panel').hidden=false;$('resume-button').focus({preventScroll:true});
    }
    resume(){
      if(this.state!=='paused')return;this.unlockAudio();this.state=this.previousState;this.syncMusic();$('pause-panel').hidden=true;
      if(['question','resolving'].includes(this.state)&&!this.world.studyLeaving){$('question-panel').hidden=false;this.pop($('question-panel'));}
      else $('modal-layer').hidden=true;
      this.previousFocus?.focus({preventScroll:true});
    }
    startClimbing(){
      this.world.setResources(this.books);this.climbBooks=this.books;
      this.state='climbing';this.distance=COURSE.climbStart;this.world.player.position.set(0,0,-COURSE.climbStart);this.world.x=0;this.world.beginClimb();
      this.climbBusy=false;this.lastStep=this.clock-.12;
      $('climb-controls').hidden=false;$('run-progress').hidden=true;this.pop($('climb-controls'));
      $('pause-button').focus({preventScroll:true});
      this.announce('최종 도전. 보유한 책으로 자동으로 계단을 쌓습니다.');
      if(this.books===0)this.finish();
    }
    climb(){
      if(this.state!=='climbing'||this.climbBusy||this.books<=0||this.used>=COURSE.requiredBooks)return;
      this.climbBusy=true;this.lastStep=this.clock;this.changeBooks(-1);const index=this.used;this.used++;this.updateHUD();this.tone(400+this.used*17,.055,.06);
      this.world.addStep(index,()=>{this.climbBusy=false;if(this.books===0||this.used>=COURSE.requiredBooks){this.finish();}});
    }
    finish(){
      if(this.state!=='climbing')return;this.state='ending';$('climb-controls').hidden=true;$('pause-button').disabled=true;
      const success=this.used>=COURSE.requiredBooks;
      if(!success)this.playGameOver();
      if(!success)this.failureReason=`정상까지 책 ${COURSE.requiredBooks-this.used}권 부족 · ${this.used} / ${COURSE.requiredBooks}계단`;
      $('ending-notice').textContent=success?'정상 도착!':`책 소진! 정상까지 ${COURSE.requiredBooks-this.used}계단 부족`;$('ending-notice').hidden=false;
      if(!success)[...$('book-meter').children].forEach((cell,i)=>{const offset=COURSE.checkpointIndex(i,0);if(this.solved.slice(offset,offset+QUIZ.questionsPerLevel[i]).includes(false))cell.classList.add('missing');});
      this.world.finish(success,this.used,()=>this.queueResult(success));
    }
    queueResult(success){
      if(this.state!=='ending'||this.resultPending)return;
      this.resultPending=true;
      if(!success)this.beginGameOverIris();
      this.after(this.motionReduced?.1:success?.8:1.35,()=>{
        this.resultPending=false;if(this.state==='ending')this.showResult(success);
      });
    }
    clearGameOverIris(){
      this.gameOverIris=null;$('game-over-iris').hidden=true;$('game-over-iris').style.opacity='1';
      $('game-over-iris-opening').setAttribute('r','0');
    }
    beginGameOverIris(){
      this.gameOverIris={elapsed:0,delay:this.motionReduced?0:.08,duration:this.motionReduced?.08:1.05};
      $('hud').hidden=true;$('ending-notice').hidden=true;$('game-over-iris').hidden=false;
      this.updateGameOverIris(0);
    }
    updateGameOverIris(dt){
      const iris=this.gameOverIris;if(!iris)return;
      iris.elapsed+=dt;
      const progress=Math.max(0,Math.min(1,(iris.elapsed-iris.delay)/iris.duration)),eased=progress*progress*(3-2*progress);
      if(this.motionReduced){
        $('game-over-iris-opening').setAttribute('r','0');$('game-over-iris').style.opacity=String(eased);
      }else{
        const {width,height}=$('game').getBoundingClientRect();
        $('game-over-iris').style.opacity='1';
        $('game-over-iris-opening').setAttribute('r',String(Math.hypot(width,height)*.51*(1-eased)));
      }
    }
    showResult(success){
        this.state='result';this.resultPending=false;$('hud').hidden=true;$('pause-button').disabled=false;$('result').hidden=false;
        this.clearGameOverIris();
        if(!success)$('game-over-iris').hidden=false;
        $('ending-notice').hidden=true;$('detection-notice').hidden=true;
        $('result').classList.toggle('game-over',!success);$('result-title').textContent=success?'최종 높이':'GAME OVER';$('result-mark').textContent=success?'⚑':'×';
        this.startResultCounters();
        $('result-reason').textContent=success?'책 계단을 완성해 학교에 도착했습니다.':this.failureReason;
        $('result-mark').style.color=success?'#ffe13f':'#ff718a';
        $('play-again-button').focus({preventScroll:true});this.announce(`${success?'정상 도착':this.failureReason} 최종 높이 ${(this.used*COURSE.stepHeight).toFixed(1)}미터. 직접 해결 ${this.solved.filter(Boolean).length}개. 사용한 책 ${this.used}권.`);
        if(success){this.tone(784,.2);this.after(.2,()=>this.tone(1047,.35));}
    }
    clearResultCounters(){
      this.resultCounters=null;
      for(const id of ['result-height','solved-count','used-count','lost-count'])$(id).classList.remove('counting');
    }
    startResultCounters(){
      this.clearResultCounters();
      const entries=[
        {id:'result-height',target:this.used*COURSE.stepHeight,duration:.9,format:value=>value.toFixed(1)},
        {id:'solved-count',target:this.solved.filter(Boolean).length,duration:.6,format:value=>`${Math.floor(value)} / ${QUIZ.totalQuestions}`},
        {id:'used-count',target:this.used,duration:.75,format:value=>`${Math.floor(value)}권`},
        {id:'lost-count',target:this.booksLost,duration:.65,format:value=>`${Math.floor(value)}권`}
      ];
      let start=.6;
      for(const entry of entries){
        const el=$(entry.id);el.textContent=entry.format(this.motionReduced?entry.target:0);
        entry.start=start;entry.done=false;
        if(entry.target===0)entry.duration=.22;
        start+=entry.duration+.12;
      }
      if(!this.motionReduced)this.resultCounters={elapsed:0,entries};
    }
    updateResultCounters(dt){
      const counters=this.resultCounters;if(!counters)return;
      counters.elapsed+=dt;
      for(const entry of counters.entries){
        if(entry.done||counters.elapsed<entry.start)continue;
        const progress=Math.min(1,(counters.elapsed-entry.start)/entry.duration),eased=1-Math.pow(1-progress,3),el=$(entry.id);
        el.textContent=entry.format(progress>=1?entry.target:entry.target*eased);
        el.classList.toggle('counting',progress<1);
        if(progress>=1){
          entry.done=true;el.animate([{transform:'scale(1)'},{transform:'scale(1.08)',offset:.45},{transform:'scale(1)'}],{duration:240,easing:'ease-out'});
        }
      }
      if(counters.entries.every(entry=>entry.done))this.clearResultCounters();
    }
    update(dt){
      if(this.state==='paused'||this.state==='loading')return;this.clock+=dt;
      this.updateGameOverIris(dt);
      for(let i=this.jobs.length-1;i>=0;i--){if(this.jobs[i].at<=this.clock){const job=this.jobs.splice(i,1)[0];job.fn();}}
      if(this.state==='result'){this.updateResultCounters(dt);return;}
      if(['running','finalrun'].includes(this.state)){
        if(this.keys.arrowleft||this.keys.a)this.world.targetX=Math.max(-2.13,this.world.targetX-dt*4.7);
        if(this.keys.arrowright||this.keys.d)this.world.targetX=Math.min(2.13,this.world.targetX+dt*4.7);
        this.distance+=dt*COURSE.speed;
        if(this.state==='running'){
          const stop=COURSE.gateStops[this.stage][this.questionIndex]+this.stage*COURSE.levelLength;
          if(this.gatePassing){
            if(this.distance>=stop+COURSE.gateClearance)this.completeGate();
          }else{
            this.world.rows.forEach(r=>{if(r.stage===this.stage&&r.gate===this.questionIndex&&!r.collected&&this.distance>r.distance+1.1)r.missed=true;});
            const next=this.world.rows.find(r=>r.stage===this.stage&&r.gate===this.questionIndex&&!r.collected&&!r.missed&&Math.abs(this.distance-r.distance)<=1.1&&Math.abs(this.world.x-r.mesh.position.x)<.72);
            if(next)this.pickup(next);
            if(this.distance>=stop){
              this.distance=stop;
              this.openQuestion();
            }
          }
        }else if(this.distance>=COURSE.climbStart)this.startClimbing();
        if(['running','finalrun'].includes(this.state))this.world.move(dt,this.distance,true);else if(this.state==='question')this.world.move(dt,this.distance,false);
        this.updateHUD();
      }
      if(this.state==='climbing'&&!this.climbBusy&&this.clock-this.lastStep>.115)this.climb();
    }
    trapFocus(e){
      if(e.key!=='Tab'||!['paused','question','resolving'].includes(this.state))return;
      const panel=this.state==='paused'?$('pause-panel'):$('question-panel');
      const buttons=[...panel.querySelectorAll('button:not(:disabled)')].filter(b=>b.offsetParent!==null);if(!buttons.length)return;
      const first=buttons[0],last=buttons[buttons.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
    announce(text){$('live-status').textContent=text;}
    playAlert(){
      this.alertSound.pause();this.alertSound.currentTime=0;this.alertActive=true;this.syncMusic();
    }
    playGameOver(){
      if(this.gameOverPlayed)return;
      this.gameOverPlayed=true;this.gameOverSound.currentTime=0;this.syncMusic();
    }
    syncMusic(){
      const audible=this.sound&&this.musicStarted&&!document.hidden&&this.state!=='paused';
      if(audible&&!this.gameOverPlayed&&this.state!=='loading'){
        if(this.music.paused)this.music.play().catch(()=>{});
      }else this.music.pause();
      if(audible&&this.gameOverPlayed&&!this.gameOverSound.ended){
        if(this.gameOverSound.paused)this.gameOverSound.play().catch(()=>{});
      }else this.gameOverSound.pause();
      if(audible&&this.alertActive&&!this.alertSound.ended){
        if(this.alertSound.paused)this.alertSound.play().catch(()=>{});
      }else this.alertSound.pause();
    }
    unlockAudio(){if(!this.sound)return;this.musicStarted=true;try{this.audio??=new (window.AudioContext||window.webkitAudioContext)();if(this.audio.state==='suspended')this.audio.resume();}catch{}}
    tone(frequency,duration=.1,volume=.075){if(!this.sound||!this.audio)return;try{const osc=this.audio.createOscillator(),gain=this.audio.createGain();osc.type='sine';osc.frequency.setValueAtTime(frequency,this.audio.currentTime);gain.gain.setValueAtTime(volume,this.audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,this.audio.currentTime+duration);osc.connect(gain);gain.connect(this.audio.destination);osc.start();osc.stop(this.audio.currentTime+duration);}catch{}}
    updateSoundButton(){$('sound-button').setAttribute('aria-pressed',String(this.sound));$('sound-button').setAttribute('aria-label',this.sound?'소리 끄기':'소리 켜기');}
  }
  window.game=new Game();
})();
