const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/endings.js'),'utf8');
const fixed='실제로 대학생 10명 중 8명(79.4%)이 AI를 자주 쓰지만,\n그중 배우고 탐구하기 위해 쓰는 사람은 8.1%뿐입니다.\n\n빠른 답보다 오래 남는 건 나의 실력입니다. 이번엔 직접 풀어 보세요.';
function load(){
  const context={window:{},fetch(){throw Error('Fixed endings must not request a file');}};
  vm.runInNewContext(source,context);return context.window.Endings;
}
test('fixed endings are ready immediately without a JSON file or network request',()=>{
  const endings=load();assert.equal(endings.ready,true);assert.ok(Object.isFrozen(endings));
  assert.equal(fs.existsSync(path.join(__dirname,'../ending-messages.json')),false);
});
test('every failure uses the exact agreed footer with its original line breaks',()=>{
  const endings=load();
  for(const key of ['detected','insufficientBooks','unknown'])for(const aiUses of [0,1,5]){
    assert.equal(endings.get(key,{aiUses,used:28,requiredBooks:50}).message,fixed);
  }
  const edited=endings.get('detected');edited.message='changed';assert.equal(endings.get('detected').message,fixed);
});
test('failure summaries and reasons retain actual statistics while the footer stays fixed',()=>{
  const endings=load(),values={aiUses:2,booksDisappeared:20,scannersAdded:2,used:28,requiredBooks:50};
  const scanner=endings.get('detected',values),stairs=endings.get('insufficientBooks',values);
  assert.equal(scanner.summary,'AI로 넘긴 문제 2개 · 사라진 책 20권 · 늘어난 스캐너 2개');
  assert.equal(stairs.summary,'AI로 넘긴 문제 2개 · 모은 책 / 필요 책 28/50권 · 늘어난 스캐너 2개');
  assert.notEqual(scanner.reason,stairs.reason);assert.equal(scanner.message,stairs.message);
});
test('existing victory wording is preserved and substitutes height and used books',()=>{
  const success=load().get('success',{used:50,height:'7.2',solved:5,totalQuestions:5});
  assert.equal(success.title,'정상 도착!');
  assert.equal(success.message,'스스로 쌓은 지식이 길이 되었습니다.\n책 50권으로 7.2m 정상에 도착했어요!');
  assert.equal(success.summary,'직접 푼 문제 5/5개 · 쌓은 책 50권');
});
