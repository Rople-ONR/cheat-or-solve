const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/endings.js'),'utf8');
const catalog=JSON.parse(fs.readFileSync(path.join(__dirname,'../ending-messages.json'),'utf8'));

async function load(json,fail=false){
  const requests=[],events=[],warnings=[];
  const context={window:{},console:{warn:(...args)=>warnings.push(args)},
    document:{dispatchEvent:event=>events.push(event.type)},CustomEvent:class {constructor(type){this.type=type;}},
    fetch:async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>{if(fail)throw new SyntaxError('Invalid JSON');return json;}};}
  };
  vm.runInNewContext(source,context);await context.window.Endings.loading;
  return {endings:context.window.Endings,requests,events,warnings};
}

test('editable JSON loads afresh and substitutes the ending statistics',async()=>{
  const {endings,requests,events}=await load(catalog);
  assert.equal(endings.ready,true);assert.equal(endings.error,null);assert.deepEqual(events,['endings-ready']);
  assert.equal(requests[0].url,'ending-messages.json');assert.equal(requests[0].options.cache,'no-store');
  const success=endings.get('success',{used:60,height:'7.2',multiplier:5,solved:5,totalQuestions:5});
  assert.equal(success.title,'×5 도달!');assert.equal(success.summary,'직접 푼 문제 5/5개 · 쌓은 책 60권');
  assert.equal(success.message,'답은 AI도 줄 수 있지만, 실력은 나만 쌓을 수 있습니다.');
  assert.equal(endings.get('insufficientBooks',{missing:12}).message,catalog.insufficientBooks.message);
  assert.ok(!catalog.insufficientBooks.message.includes('{missing}'),'default final wording does not repeat the removed shortfall');
});

test('custom wording is used and missing fields retain usable defaults',async()=>{
  const {endings}=await load({detected:{title:'나만의 엔딩',message:'감지 {booksLost}권 · AI {aiBooksLost}권 · {solved}/{totalQuestions} · {missing}'}});
  const result=endings.get('detected',{booksLost:9,aiBooksLost:5,solved:3,totalQuestions:5,missing:12});
  assert.equal(result.title,'나만의 엔딩');assert.equal(result.message,'감지 9권 · AI 5권 · 3/5 · 12');
  assert.ok(endings.get('success').title);assert.ok(endings.get('insufficientBooks').message);
});

test('invalid JSON cannot prevent the game from becoming ready',async()=>{
  const {endings,warnings,events}=await load(null,true);
  assert.equal(endings.ready,true);assert.ok(endings.error.includes('Invalid JSON'));assert.equal(warnings.length,1);
  assert.deepEqual(events,['endings-ready']);assert.ok(endings.get('detected').message.length>0);
});

test('scanner ending keeps the supplied copy and substitutes only the game totals',async()=>{
  const {endings}=await load(catalog),result=endings.get('detected',{aiUses:2,booksDisappeared:20,scannersAdded:2});
  assert.equal(result.title,'GAME OVER');
  assert.equal(result.summary,'AI로 넘긴 문제 2개 · 사라진 책 20권 · 늘어난 스캐너 2개');
  assert.equal(result.reason,'결국 스캐너에 감지되어 탈락했습니다.');
  assert.equal(result.message,'실제로 대학생 10명 중 8명(79.4%)이 AI를 자주 쓰지만,\n그중 배우고 탐구하기 위해 쓰는 사람은 8.1%뿐입니다.\n\n빠른 답보다 오래 남는 건 나의 실력입니다. 이번엔 직접 풀어 보세요.');
  assert.ok(!result.summary.includes('{'));
});

test('normal endings use the requested milestone title, two totals and final sentence',async()=>{
  const {endings}=await load(catalog);
  for(const kind of ['success','insufficientBooks']){
    const ending=endings.get(kind,{multiplier:5,solved:5,totalQuestions:5,used:28});
    assert.equal(ending.title,'×5 도달!');assert.equal(ending.summary,'직접 푼 문제 5/5개 · 쌓은 책 28권');
    assert.equal(ending.message,'답은 AI도 줄 수 있지만, 실력은 나만 쌓을 수 있습니다.');assert.equal(ending.reason,'');
  }
});
