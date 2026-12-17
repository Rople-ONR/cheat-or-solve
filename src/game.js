(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const QUIZ=window.Quiz;
  const COURSE=window.Course;
  const SCAN_DURATION=1.7;
  const WRITE_DURATION=.72;

  class Game {
    constructor(){
      this.state='loading';this.stage=0;this.questionIndex=0;this.books=0;this.segmentBooks=0;this.distance=0;
      this.solved=Array(QUIZ.totalQuestions).fill(null);this.levelBooks=[0,0,0];this.questionSets=QUIZ.createRun();
      this.used=0;this.clock=0;this.jobs=[];this.gatePassing=false;this.climbBusy=false;this.lastStep=0;this.sound=true;this.keys={};this.drag=null;
      this.invulnerableUntil=0;this.booksLost=0;
      this.aiUses=0;this.aiBooksLost=0;this.pendingAI=false;this.gateRewards=Array(QUIZ.totalQuestions).fill(null);this.failureReason='';
      this.motionReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.resultCounters=null;this.resultPending=false;this.gameOverIris=null;
      this.resultFireworks=window.ResultFireworks?new window.ResultFireworks($('result-fireworks')):null;
      this.music=$('background-music');this.musicBaseVolume=.16;this.musicDuckUntil=0;this.music.volume=this.musicBaseVolume;this.musicStarted=false;
      this.gameOverSound=$('game-over-sound');this.gameOverSound.volume=.8;this.gameOverPlayed=false;
      this.gameWinSound=$('game-win-sound');this.gameWinSound.volume=.8;this.gameWinPlayed=false;
      this.alertSound=$('alert-sound');this.alertSound.volume=.75;this.alertActive=false;this.alertTimer=null;
      this.alertSound.addEventListener('timeupdate',()=>{if(this.alertSound.currentTime>=1)this.stopAlert();});
      this.alertSound.addEventListener('ended',()=>this.stopAlert());
      this.cameraSound=$('camera-sound');this.cameraSound.volume=.8;this.cameraSoundActive=false;
      this.bookDestroySound=$('book-destroy-sound');this.bookDestroySound.volume=.9;this.bookDestroyActive=false;
      this.stairBreakSound=$('stair-break-sound');this.stairBreakVoices=[];this.stairBreakVoice=0;
      this.endingMessage='';this.endingRevealed=false;this.failureKind='insufficientBooks';this.questionClosed=true;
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
      this.playIntro();/* [추가] 시작 스토리 영상 → 끝나면 원래 메뉴 화면 */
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
      window.addEventListener('pointerup',e=>{
        const drag=this.drag;if(!drag||e.pointerId!==drag.id)return;
        if(!drag.moved&&e.pointerType==='mouse'&&['running','finalrun'].includes(this.state))this.world.targetX=this.screenToPosition(e.clientX);
        this.drag=null;
      });
      window.addEventListener('pointercancel',()=>{this.drag=null;});
      $('game').addEventListener('pointerdown',e=>{
        if(e.target.closest('button')||!['running','finalrun'].includes(this.state)||e.isPrimary===false||(e.pointerType==='mouse'&&e.button!==0))return;
        if(this.drag)return;
        this.drag={id:e.pointerId,x:e.clientX,targetX:this.world.targetX,moved:false};
      });
      window.addEventListener('pointermove',e=>{
        const drag=this.drag;if(!drag||e.pointerId!==drag.id||!['running','finalrun'].includes(this.state))return;
        const dx=e.clientX-drag.x;
        if(Math.abs(dx)>4)drag.moved=true;
        const width=Math.max(1,Math.min(620,$('game').getBoundingClientRect().width));
        this.world.targetX=this.clampPosition(drag.targetX+dx/width*COURSE.lateralLimit*2);
      });
      window.addEventListener('keydown',e=>{
        if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key)&&!e.target.closest('button'))e.preventDefault();
        const key=e.key.toLowerCase();
        this.keys[key]=true;
        if(e.key==='Escape'){if(this.state==='paused')this.resume();else this.pause();}
        if(this.state==='question'&&['1','2','3'].includes(e.key))this.answer(this.currentQuestion.options[Number(e.key)-1]);
        this.trapFocus(e);
      });
      window.addEventListener('keyup',e=>{delete this.keys[e.key.toLowerCase()];});
      window.addEventListener('blur',()=>{this.keys={};this.drag=null;this.pause();});
      document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause();this.syncMusic();});
      $('answer-options').addEventListener('click',e=>{const b=e.target.closest('[data-answer]');if(b)this.answer(Number(b.dataset.answer));});
    }
    clampPosition(x){return Math.max(-COURSE.lateralLimit,Math.min(COURSE.lateralLimit,x));}
    screenToPosition(x){
      const {left=0,width}=$('game').getBoundingClientRect();
      return this.clampPosition(((x-left)/Math.max(1,width)-.5)*COURSE.lateralLimit*2);
    }
    reset(){
      this.resultFireworks?.reset();
      this.clearResultCounters();this.resultPending=false;this.clearGameOverIris();this.hideStoryVideos();/* [추가] */
      this.music.pause();this.music.currentTime=0;
      this.gameOverSound.pause();this.gameOverSound.currentTime=0;this.gameOverPlayed=false;
      this.gameWinSound.pause();this.gameWinSound.currentTime=0;this.gameWinPlayed=false;
      this.stopAlert();this.alertSound.currentTime=0;
      this.cameraSound.pause();this.cameraSound.currentTime=0;this.cameraSoundActive=false;
      this.bookDestroySound.pause();this.bookDestroySound.currentTime=0;this.bookDestroyActive=false;
      this.stairBreakVoices.forEach(voice=>{voice.pause();voice.currentTime=0;});this.stairBreakVoice=0;
      this.musicDuckUntil=0;this.music.volume=this.musicBaseVolume;
      this.endingMessage='';this.endingRevealed=false;this.failureKind='insufficientBooks';this.questionClosed=true;this.studyEntering=false;
      $('question-panel').classList.remove('scanning','is-paused');
      $('ending-message').textContent='';$('ending-message').classList.remove('revealed');
      this.invulnerableUntil=0;this.booksLost=0;
      this.aiUses=0;this.aiBooksLost=0;this.pendingAI=false;this.gateRewards=Array(QUIZ.totalQuestions).fill(null);this.failureReason='';
      $('damage-feedback').classList.remove('show');$('damage-vignette').classList.remove('show');
      this.jobs=[];this.clock=0;this.stage=0;this.questionIndex=0;this.books=0;this.segmentBooks=0;this.distance=0;this.used=0;
      this.solved=Array(QUIZ.totalQuestions).fill(null);this.levelBooks=[0,0,0];this.questionSets=QUIZ.createRun();
      this.climbBusy=false;this.gatePassing=false;this.keys={};this.drag=null;this.world.reset();this.world.ghostStairs.visible=true;
      for(const id of ['menu','hud','modal-layer','pause-panel','question-panel','climb-controls','result','banner','detection-notice','ending-notice','swipe-tutorial'])$(id).hidden=true;
      $('swipe-tutorial').classList.remove('is-paused');
      $('pause-button').disabled=false;
      $('run-progress').hidden=false;$('stage-progress').hidden=false;
      this.updateHUD();
    }
    start(){
      if(!this.world?.modelReady)return;
      this.unlockAudio();this.reset();this.state='transition';this.syncMusic();this.tone(523,.12);$('hud').hidden=false;this.pop($('hud'));
      this.world.startCamera(()=>{
        this.state='ready';this.world.animateCharacter('Walking',false);this.showBanner('READY',.9);this.tone(523,.12);
        this.after(.9,()=>{this.showBanner('GO!',.65);this.tone(784,.15);});
        this.after(1.55,()=>{
          this.state='running';this.world.animateCharacter('Running',true);
          $('swipe-tutorial').hidden=false;this.announce('좌우로 스와이프');
          this.after(3,()=>{$('swipe-tutorial').hidden=true;});
        });
      });
    }
    home(){this.reset();this.state='menu';this.syncMusic();$('menu').hidden=false;this.pop($('menu'));$('start-button').focus({preventScroll:true});}
    after(seconds,fn){this.jobs.push({at:this.clock+seconds,fn});}
    showBanner(text,duration=1.15){
      const id=(this.bannerId||0)+1;this.bannerId=id;const banner=$('banner');
      banner.textContent=text;banner.dataset.kind=/^LEVEL /.test(text)?'level':text==='READY'?'ready':text==='GO!'?'go':'normal';
      if(banner.dataset.kind==='level')banner.style.setProperty('--level-color',COURSE.levelColors[Number(text.slice(6))-1]||COURSE.levelColors[0]);
      banner.classList.remove('banner-play','is-paused');banner.hidden=false;void banner.offsetWidth;banner.classList.add('banner-play');
      if(banner.dataset.kind==='normal')this.pop(banner);
      this.after(duration,()=>{if(this.bannerId===id)banner.hidden=true;});this.announce(text);
    }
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
        el.style.setProperty('--stage-color',COURSE.levelColors[i]);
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
      this.world.absorbPickup(row);
      this.duckMusic(.4);this.tone(700+Math.min(this.segmentBooks,20)*25,.085,.16);
      $('pickup-feedback').textContent='+1';$('pickup-feedback').classList.remove('show');void $('pickup-feedback').offsetWidth;$('pickup-feedback').classList.add('show');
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
      const before=this.books,lost=Math.ceil(before/2);
      $('detection-detail').textContent=`${before}권 → ${before-lost}권`;$('detection-notice').hidden=false;
      if(this.books===0){this.failDetection();return true;}
      const returnState=this.state;
      this.state='detecting';this.keys={};this.drag=null;$('banner').hidden=true;
      this.tone(135,.18,.1);this.announce(`AI 사용 감지됨. ${before}권에서 ${before-lost}권.`);
      this.world.beginBookLoss(lost,()=>{
        this.booksLost+=lost;this.removeBooks(lost);
        $('damage-feedback').textContent=`−${lost}권`;$('damage-feedback').classList.remove('show');void $('damage-feedback').offsetWidth;$('damage-feedback').classList.add('show');
      },()=>{
        if(this.books===0){this.failDetection();return;}
        $('detection-notice').hidden=true;
        this.invulnerableUntil=this.clock+1.25;this.state=returnState;this.world.animateCharacter('Running',true);
      },()=>this.playBookDestroy());
      return true;
    }
    failDetection(){
      this.failureKind='detected';
      this.failureReason='AI 감지기에 걸려 보유한 책이 0권이 되었습니다.';
      this.state='ending';this.keys={};this.drag=null;this.jobs=[];$('pause-button').disabled=true;$('banner').hidden=true;
      $('ending-notice').textContent='책 0권 · AI 감지로 탈락';$('ending-notice').hidden=!$('detection-notice').hidden;
      this.announce(this.failureReason);
      this.world.detectorDefeat(()=>this.queueResult(false),()=>this.playGameOver());
    }
    openQuestion(){
      this.questionClosed=false;
      this.state='question';this.drag=null;this.keys={};this.studyEntering=true;
      const panel=$('question-panel'),q=this.currentQuestion;
      panel.hidden=true;panel.classList.remove('scanning');panel.style.setProperty('--level',q.color);
      $('question-progress').textContent=`${this.questionIndex+1} / ${QUIZ.questionsPerLevel[this.stage]}`;
      $('question-progress').setAttribute('aria-label',`${this.stage+1}레벨 ${this.questionIndex+1}번째 게이트 / 총 ${QUIZ.questionsPerLevel[this.stage]}게이트`);
      $('equation').innerHTML=q.displayExpression+' = <span>?</span>';$('answer-status').textContent='';
      $('answer-options').replaceChildren(...q.options.map(value=>{const b=document.createElement('button');b.className='answer-button';if(String(value).length>3)b.classList.add('long-answer');b.textContent=value;b.dataset.answer=value;b.setAttribute('aria-label',`${value} 선택`);return b;}));
      $('ai-button').disabled=false;
      $('swipe-tutorial').hidden=true;$('banner').hidden=true;
      this.world.beginStudy(this.stage,this.questionIndex,()=>{
        this.studyEntering=false;
        $('modal-layer').hidden=false;panel.hidden=false;$('pause-panel').hidden=true;
        this.playReadingSound();this.tone(523,.13);
        $('answer-options').firstChild.focus({preventScroll:true});
        this.announce(`${this.stage+1}레벨 ${this.questionIndex+1}번째 문제. ${q.spokenExpression}.`);
      });
    }
    answer(value,ai=false){
      if(this.state!=='question'||this.studyEntering)return;
      const options=[...$('answer-options').children];
      const selected=options.find(button=>Number(button.dataset.answer)===value);
      if(!ai&&!this.currentQuestion.options.includes(value))return;
      this.state='resolving';
      options.forEach(button=>{button.disabled=true;button.classList.remove('wrong');});
      $('ai-button').disabled=true;
      $('answer-options').querySelector('.study-write')?.remove();
      if(!ai&&selected){
        selected.append($('study-write-template').content.cloneNode(true));
        $('answer-status').textContent='';
        if(!this.motionReduced){
          this.after(WRITE_DURATION,()=>this.gradeAnswer(value,ai,options,selected));
          return;
        }
      }
      this.gradeAnswer(value,ai,options,selected);
    }
    gradeAnswer(value,ai,options,selected){
      const q=this.currentQuestion,pendingLoss=ai?this.segmentBooks:0;
      if(!ai&&value!==q.answer){
        this.state='question';
        options.forEach(button=>{button.disabled=false;});
        $('ai-button').disabled=false;
        selected?.classList.add('wrong');
        selected?.focus({preventScroll:true});
        $('answer-status').textContent='다시 생각해 보세요';this.tone(185,.14);this.announce('다시 생각해 보세요');
        return;
      }
      this.solved[COURSE.checkpointIndex(this.stage,this.questionIndex)]=!ai;
      const revealAnswer=()=>{
        $('equation').innerHTML=q.displayExpression+' = <span>'+q.answer+'</span>';
        options.forEach(button=>{
          const correct=Number(button.dataset.answer)===q.answer;
          button.classList.toggle('selected',correct);
          button.classList.toggle('dimmed',!correct);
        });
      };
      if(ai){
        this.gateRewards[COURSE.checkpointIndex(this.stage,this.questionIndex)]=0;this.aiUses++;this.pendingAI=true;
        const panel=$('question-panel');
        panel.style.setProperty('--study-scan-duration',SCAN_DURATION+'s');
        panel.classList.add('scanning');
        $('answer-status').textContent='문제지를 스캔하는 중';
        this.after(SCAN_DURATION*.32,()=>{
          this.cameraSound.currentTime=0;this.cameraSoundActive=true;this.syncMusic();
        });
        this.after(SCAN_DURATION*.73,()=>{revealAnswer();$('answer-status').textContent='AI로 건너뛰기';this.tone(440,.12);});
      }else{
        revealAnswer();$('answer-status').textContent='정답!';
        const reward=this.segmentBooks;this.gateRewards[COURSE.checkpointIndex(this.stage,this.questionIndex)]=reward;this.world.burst(this.world.player.position.clone().add(new AFRAME.THREE.Vector3(0,1.5,.3)),'#95f552',24);
        this.tone(659,.13);this.after(.13,()=>this.tone(784,.13));this.after(.26,()=>this.tone(1047,.2));this.announce(`정답. 이 구간에서 모은 책 ${reward}권을 지켰습니다.`);
      }
      this.after(ai?SCAN_DURATION+.05:1.45,()=>{
        if(ai){this.cameraSoundActive=false;this.cameraSound.pause();}
        this.questionClosed=true;
        $('modal-layer').hidden=true;$('question-panel').hidden=true;
        const continueRun=()=>{
          this.segmentBooks=0;this.world.setResources(this.books);this.world.mode='follow';
          this.gatePassing=true;this.state='running';this.world.targetX=0;this.world.animateCharacter('Running',true);
        };
        this.world.leaveStudy(this.stage,this.questionIndex,()=>{
          if(ai&&pendingLoss>0){
            this.after(.12,()=>{
              this.state='detecting';
              this.world.beginBookLoss(pendingLoss,()=>{this.aiBooksLost+=this.removeBooks(pendingLoss);},continueRun,()=>this.playBookDestroy());
            });
          }else continueRun();
        });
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
        if(this.stage<COURSE.levels)this.showBanner('LEVEL '+(this.stage+1),1.6);
        else{this.state='finalrun';this.showBanner('최종 도전',1.2);}
      }
      if(this.pendingAI){this.world.hazards.activateFrom(passed+1,this.aiUses);this.pendingAI=false;}
      this.updateHUD();
    }
    pause(){
      if(!['running','finalrun','question','climbing','ready','resolving','detecting'].includes(this.state))return;
      $('banner').classList.add('is-paused');
      $('question-panel').classList.add('is-paused');
      this.previousState=this.state;this.previousFocus=document.activeElement;this.state='paused';this.syncMusic();this.keys={};this.drag=null;
      $('swipe-tutorial').classList.add('is-paused');
      $('modal-layer').hidden=false;$('pause-panel').hidden=false;$('resume-button').focus({preventScroll:true});
    }
    resume(){
      if(this.state!=='paused')return;this.unlockAudio();this.state=this.previousState;this.syncMusic();$('pause-panel').hidden=true;
      $('banner').classList.remove('is-paused');
      $('question-panel').classList.remove('is-paused');
      $('swipe-tutorial').classList.remove('is-paused');
      if(['question','resolving'].includes(this.state)&&!this.questionClosed&&!this.studyEntering&&!this.world.studyLeaving){$('question-panel').hidden=false;}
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
      const aiDisqualified=this.aiUses>0&&this.used>=COURSE.requiredBooks;
      const success=this.aiUses===0&&this.used>=COURSE.requiredBooks;
      if(success)this.playGameWin();
      if(!success)this.failureKind='insufficientBooks';
      if(!success)this.failureReason=aiDisqualified?'AI를 사용하지 않고 책 50권 이상을 모아야 클리어할 수 있습니다.':`정상까지 책 ${COURSE.requiredBooks-this.used}권 부족 · ${this.used} / ${COURSE.requiredBooks}계단`;
      $('ending-notice').textContent=success?'정상 도달!':aiDisqualified?'AI 미사용 조건을 충족하지 못했어요!':'책이 부족해요!';$('ending-notice').hidden=false;
      if(!success)[...$('book-meter').children].forEach((cell,i)=>{const offset=COURSE.checkpointIndex(i,0);if(this.solved.slice(offset,offset+QUIZ.questionsPerLevel[i]).includes(false))cell.classList.add('missing');});
      this.world.finish(success,this.used,()=>this.queueResult(success),(order,total)=>this.playStairBreak(order,total),()=>this.playGameOver());
    }
    queueResult(success){
      if(this.state!=='ending'||this.resultPending)return;
      this.resultPending=true;
      // [추가] 성공 → 성공 영상 → 결과 / 책 부족 추락 → 추락 영상 → GAME OVER
      if(!this.motionReduced&&(success||this.failureKind==='insufficientBooks')){this.playEndingVideo(success);return;}
      if(!success)this.beginGameOverIris();
      this.after(this.motionReduced?.1:success?.8:1.35,()=>{
        this.resultPending=false;if(this.state==='ending')this.showResult(success);
      });
    }
    // [추가] 스토리 영상 공통 재생. 끝나거나 건너뛰면 done() 한 번만 호출
    playStoryVideo(name,done){
      const wrap=$(`${name}-video`),video=$(`${name}-video-player`),skip=$(`${name}-video-skip`);
      if(!wrap||!video){done();return;}
      let finished=false;
      const next=(completed=false)=>{
        if(finished||video.onended!==onEnded)return;
        finished=true;
        video.onended=video.onerror=null;
        if(skip)skip.onclick=null;
        video.pause();
        done(completed);
      };
      const onEnded=()=>next(true);
      const onInterrupted=()=>next();
      if(name!=='fail')video.muted=!this.sound;
      video.currentTime=0;wrap.hidden=false;void wrap.offsetWidth;wrap.classList.add('visible');
      video.onended=onEnded;video.onerror=onInterrupted;
      if(skip){skip.hidden=false;skip.onclick=onInterrupted;}
      const playing=video.play();
      if(playing?.catch)playing.catch(()=>{if(video.onended!==onEnded)return;video.muted=true;const retry=video.play();if(retry?.catch)retry.catch(()=>{if(video.onended!==onEnded)return;/* [추가] 자동재생이 완전히 막히면 건너뛰지 말고 '눌러서 보기' 표시 */if(name!=='intro'){next();return;}wrap.classList.add('needs-tap');wrap.addEventListener('pointerdown',()=>{wrap.classList.remove('needs-tap');video.muted=!this.sound;const again=video.play();if(again?.catch)again.catch(onInterrupted);},{once:true});});});
    }
    hideStoryVideos(){
      for(const name of ['intro','success','fail']){
        const wrap=$(`${name}-video`),video=$(`${name}-video-player`),skip=$(`${name}-video-skip`);
        if(video){video.pause?.();video.onended=video.onerror=null;}if(skip)skip.onclick=null;
        if(wrap){wrap.classList.remove('visible','holding-frame');wrap.hidden=true;}
      }
    }
    // [추가] 로딩 완료 → 시작 스토리 영상 → 원래 메뉴(로고 + 시작하기)로 이어짐
    playIntro(){
      if(!$('intro-video'))return;
      this.state='intro';$('menu').hidden=true;
      const video=$('intro-video-player');
      // 브라우저가 소리 있는 자동재생을 막으면 음소거로 재생 → 화면을 한 번 누르면 소리 켜짐
      video.addEventListener('pointerdown',()=>{if(this.sound)video.muted=false;},{once:true});
      this.playStoryVideo('intro',()=>{
        this.hideStoryVideos();if(this.state!=='intro')return;
        this.state='menu';$('menu').hidden=false;this.pop($('menu'));$('start-button').focus({preventScroll:true});
      });
    }
    playEndingVideo(success){
      $('hud').hidden=true;$('ending-notice').hidden=true;
      const name=success?'success':'fail';
      this.playStoryVideo(name,holdFrame=>{
        if(this.state!=='ending'){this.hideStoryVideos();return;}
        if(holdFrame){
          $(name+'-video').classList.add('holding-frame');
          $(name+'-video-skip').hidden=true;
        }
        const closeIris=!success&&!holdFrame;
        if(closeIris)this.beginGameOverIris();
        this.after(closeIris?1.35:.3,()=>{
          this.resultPending=false;
          if(!holdFrame)this.hideStoryVideos();
          if(this.state==='ending')this.showResult(success,holdFrame);
        });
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
    showResult(success,overEndingVideo=false){
        const result=$('result');
        result.classList.toggle('over-ending-video',overEndingVideo);
        this.state='result';this.resultPending=false;$('hud').hidden=true;$('pause-button').disabled=false;result.hidden=false;
        this.clearGameOverIris();
        if(!success&&!overEndingVideo)$('game-over-iris').hidden=false;
        this.resultFireworks?.reset();
        if(success&&!this.motionReduced)this.resultFireworks?.start();
        $('ending-notice').hidden=true;$('detection-notice').hidden=true;
        const values={used:this.used,requiredBooks:COURSE.requiredBooks,height:(this.used*COURSE.stepHeight).toFixed(1),multiplier:COURSE.multiplierForBooks(this.used),solved:this.solved.filter(Boolean).length,totalQuestions:QUIZ.totalQuestions,booksLost:this.booksLost,aiBooksLost:this.aiBooksLost,aiUses:this.aiUses,booksDisappeared:this.booksLost+this.aiBooksLost,scannersAdded:this.aiUses,missing:Math.max(0,COURSE.requiredBooks-this.used)};
        const failed=!success,detected=failed&&this.failureKind==='detected';
        const failureReason=detected?'결국 스캐너에 감지되어 탈락했습니다.':'책이 부족해 정상에 도달하지 못하고 계단에서 추락했습니다.';
        const ending=window.Endings?.get(success?'success':this.failureKind,values)||{title:failed?'GAME OVER':'정상 도달!',message:failed?'실제로 대학생 10명 중 8명(79.4%)이 AI를 자주 쓰지만,\n그중 배우고 탐구하기 위해 쓰는 사람은 8.1%뿐입니다.\n\n빠른 답보다 오래 남는 건 나의 실력입니다. 이번엔 직접 풀어 보세요.':'답은 AI도 줄 수 있지만, 실력은 나만 쌓을 수 있습니다.'};
        this.endingMessage=ending.message;this.endingRevealed=false;$('ending-message').textContent='';$('ending-message').dataset.message=ending.message;$('ending-message').classList.remove('revealed');
        $('result').classList.toggle('game-over',failed);$('result-title').textContent=ending.title;$('result-mark').textContent=failed?'×':'⚑';
        $('result').classList.toggle('detection-result',failed);
        $('result').classList.toggle('arrival-result',!failed);
        const failureSummary=detected?`AI로 넘긴 문제 ${values.aiUses}개 · 사라진 책 ${values.booksDisappeared}권 · 늘어난 스캐너 ${values.scannersAdded}개`:`AI로 넘긴 문제 ${values.aiUses}개 · 모은 책 / 필요 책 ${values.used}/${values.requiredBooks}권 · 늘어난 스캐너 ${values.scannersAdded}개`;
        const summary=ending.summary??(failed?failureSummary:`직접 푼 문제 ${values.solved}/${values.totalQuestions}개 · 쌓은 책 ${values.used}권`);
        const counters=[];
        const summaryCards=summary.split('·').map(text=>text.trim()).filter(Boolean).map(text=>{
          const card=document.createElement('span');card.className='result-summary-card';
          const parts=text.match(/^(.*?)\s+(\d+(?:\/\d+|\.\d+)?(?:개|권))$/);
          if(parts){
            const label=document.createElement('span');label.className='result-summary-label';label.textContent=parts[1];
            const value=document.createElement('strong');value.className='result-summary-value';value.textContent=parts[2];
            if(parts[2].includes('/'))value.classList.add('fraction');
            card.replaceChildren(label,value);
            if(!failed){
              const number=parts[2].match(/^(\d+)(\/\d+)?(개|권)$/);
              if(number)counters.push({el:value,target:Number(number[1]),duration:.75,format:n=>`${Math.floor(n)}${number[2]||''}${number[3]}`});
            }
          }else card.textContent=text;
          return card;
        });
        $('result-summary').replaceChildren(...summaryCards);$('result-summary').hidden=!summary;
        $('result-height-block').hidden=true;$('result-stats').hidden=true;
        for(const id of ['result-height','solved-count','used-count','lost-count'])$(id).textContent='';
        if(failed){
          this.clearResultCounters();
          this.revealEndingMessage();
        }else this.startResultCounters(counters);
        const aiDisqualified=failed&&!detected&&this.aiUses>0&&this.used>=COURSE.requiredBooks;
        const reason=aiDisqualified?'AI를 사용하지 않고 책 50권 이상을 모아야 클리어할 수 있습니다.':failed?(ending.reason??failureReason):(ending.reason||'');
        $('result-reason').textContent=reason;$('result-reason').hidden=!reason;
        $('result-mark').style.color=failed?'#ff718a':'#ffe13f';
        $('play-again-button').focus({preventScroll:true});this.announce(`${ending.title}. ${summary}. ${reason}`);
    }
    clearResultCounters(){
      this.resultCounters?.entries.forEach(entry=>entry.el.classList.remove('counting'));
      this.resultCounters=null;
    }
    startResultCounters(entries){
      this.clearResultCounters();
      let start=.85;
      for(const entry of entries){
        const el=entry.el;el.textContent=entry.format(this.motionReduced?entry.target:0);
        entry.start=start;entry.done=false;
        if(entry.target===0)entry.duration=.22;
        start+=entry.duration+.12;
      }
      if(!this.motionReduced&&entries.length)this.resultCounters={elapsed:0,entries};else this.revealEndingMessage();
    }
    revealEndingMessage(){
      if(this.endingRevealed)return;this.endingRevealed=true;
      $('ending-message').textContent=this.endingMessage;$('ending-message').classList.add('revealed');
    }
    updateResultCounters(dt){
      const counters=this.resultCounters;if(!counters)return;
      counters.elapsed+=dt;
      for(const entry of counters.entries){
        if(entry.done||counters.elapsed<entry.start)continue;
        const progress=Math.min(1,(counters.elapsed-entry.start)/entry.duration),eased=1-Math.pow(1-progress,3),el=entry.el;
        el.textContent=entry.format(progress>=1?entry.target:entry.target*eased);
        el.classList.toggle('counting',progress<1);
        if(progress>=1){
          entry.done=true;el.animate([{transform:'scale(1)'},{transform:'scale(1.08)',offset:.45},{transform:'scale(1)'}],{duration:240,easing:'ease-out'});
        }
      }
      if(counters.entries.every(entry=>entry.done)){this.clearResultCounters();this.revealEndingMessage();}
    }
    update(dt){
      if(this.state==='paused'||this.state==='loading')return;this.clock+=dt;
      const musicTarget=this.clock<this.musicDuckUntil?.045:this.musicBaseVolume;
      this.music.volume+=(musicTarget-this.music.volume)*(1-Math.exp(-dt*7));
      this.updateGameOverIris(dt);
      for(let i=this.jobs.length-1;i>=0;i--){if(this.jobs[i].at<=this.clock){const job=this.jobs.splice(i,1)[0];job.fn();}}
      if(this.state==='result'){this.updateResultCounters(dt);this.resultFireworks?.update(dt);return;}
      if(['running','finalrun'].includes(this.state)){
        const direction=Number(Boolean(this.keys.arrowright||this.keys.d))-Number(Boolean(this.keys.arrowleft||this.keys.a));
        if(direction)this.world.targetX=this.clampPosition(this.world.targetX+direction*COURSE.lateralSpeed*dt);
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
    duckMusic(seconds){
      if(!this.sound)return;this.musicDuckUntil=Math.max(this.musicDuckUntil,this.clock+seconds);this.music.volume=.045;
    }
    playReadingSound(){
      if(!this.sound||!this.audio)return;
      this.duckMusic(.75);
      try{
        const duration=.3,now=this.audio.currentTime;
        if(!this.pageBuffer){
          this.pageBuffer=this.audio.createBuffer(1,Math.floor(this.audio.sampleRate*duration),this.audio.sampleRate);
          const data=this.pageBuffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(.7+.3*Math.sin(i/data.length*Math.PI*5));
        }
        const source=this.audio.createBufferSource(),filter=this.audio.createBiquadFilter(),gain=this.audio.createGain();
        source.buffer=this.pageBuffer;filter.type='bandpass';filter.frequency.value=1800;filter.Q.value=.6;
        gain.gain.setValueAtTime(.001,now);gain.gain.linearRampToValueAtTime(.24,now+.035);gain.gain.exponentialRampToValueAtTime(.001,now+duration);
        source.connect(filter);filter.connect(gain);gain.connect(this.audio.destination);source.start(now);source.stop(now+duration);
      }catch{}
    }
    playBookDestroy(){
      this.bookDestroySound.pause();this.bookDestroySound.currentTime=0;this.bookDestroyActive=true;
      this.duckMusic(Math.max(.8,Math.min(3,this.bookDestroySound.duration||1)));this.syncMusic();
    }
    playStairBreak(order,total){
      if(!this.sound||!this.musicStarted||document.hidden)return;
      if(!this.stairBreakVoices.length)this.stairBreakVoices=Array.from({length:6},(_,i)=>i?this.stairBreakSound.cloneNode(true):this.stairBreakSound);
      const voice=this.stairBreakVoices[this.stairBreakVoice++%this.stairBreakVoices.length];
      voice.pause();voice.currentTime=0;voice.volume=.28/Math.sqrt(Math.min(6,1+total*.1));voice.playbackRate=.94+(order%5)*.035;
      this.duckMusic(.4);voice.play().catch(()=>{});
    }
    playAlert(){
      this.stopAlert();
      this.alertSound.pause();this.alertSound.currentTime=0;this.alertActive=true;this.syncMusic();
    }
    stopAlert(){
      clearTimeout(this.alertTimer);this.alertTimer=null;this.alertActive=false;this.alertSound.pause();
      if(this.alertSound.currentTime>1)this.alertSound.currentTime=1;
    }
    playGameOver(){
      if(this.gameOverPlayed||this.gameWinPlayed)return;
      this.gameOverPlayed=true;this.gameOverSound.currentTime=0;this.syncMusic();
    }
    playGameWin(){
      if(this.gameWinPlayed||this.gameOverPlayed)return;
      this.gameWinPlayed=true;this.gameWinSound.currentTime=0;this.syncMusic();
    }
    syncMusic(){
      const audible=this.sound&&this.musicStarted&&!document.hidden&&this.state!=='paused';
      if(!audible)this.stairBreakVoices.forEach(voice=>voice.pause());
      if(audible&&!this.gameOverPlayed&&!this.gameWinPlayed&&this.state!=='loading'){
        if(this.music.paused)this.music.play().catch(()=>{});
      }else this.music.pause();
      if(audible&&this.gameOverPlayed&&!this.gameOverSound.ended){
        if(this.gameOverSound.paused)this.gameOverSound.play().catch(()=>{});
      }else this.gameOverSound.pause();
      if(audible&&this.gameWinPlayed&&!this.gameWinSound.ended){
        if(this.gameWinSound.paused)this.gameWinSound.play().catch(()=>{});
      }else this.gameWinSound.pause();
      clearTimeout(this.alertTimer);this.alertTimer=null;
      if(this.alertActive&&this.alertSound.currentTime>=1)this.stopAlert();
      if(audible&&this.alertActive&&!this.alertSound.ended){
        if(this.alertSound.paused)this.alertSound.play().catch(()=>{});
        this.alertTimer=setTimeout(()=>this.stopAlert(),Math.max(0,1-this.alertSound.currentTime)*1000);
      }else this.alertSound.pause();
      if(audible&&this.cameraSoundActive&&!this.cameraSound.ended){
        if(this.cameraSound.paused)this.cameraSound.play().catch(()=>{});
      }else this.cameraSound.pause();
      if(audible&&this.bookDestroyActive&&!this.bookDestroySound.ended){
        if(this.bookDestroySound.paused)this.bookDestroySound.play().catch(()=>{});
      }else this.bookDestroySound.pause();
    }
    unlockAudio(){if(!this.sound)return;this.musicStarted=true;try{this.audio??=new (window.AudioContext||window.webkitAudioContext)();if(this.audio.state==='suspended')this.audio.resume();}catch{}}
    tone(frequency,duration=.1,volume=.075){if(!this.sound||!this.audio)return;try{const osc=this.audio.createOscillator(),gain=this.audio.createGain();osc.type='sine';osc.frequency.setValueAtTime(frequency,this.audio.currentTime);gain.gain.setValueAtTime(volume,this.audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,this.audio.currentTime+duration);osc.connect(gain);gain.connect(this.audio.destination);osc.start();osc.stop(this.audio.currentTime+duration);}catch{}}
    updateSoundButton(){$('sound-button').setAttribute('aria-pressed',String(this.sound));$('sound-button').setAttribute('aria-label',this.sound?'소리 끄기':'소리 켜기');}
  }
  window.game=new Game();
})();
