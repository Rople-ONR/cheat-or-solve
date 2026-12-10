(() => {
  'use strict';
  const gameOverMessage='실제로 대학생 10명 중 8명(79.4%)이 AI를 자주 쓰지만,\n그중 배우고 탐구하기 위해 쓰는 사람은 8.1%뿐입니다.\n\n빠른 답보다 오래 남는 건 나의 실력입니다. 이번엔 직접 풀어 보세요.';
  const defaults={
    success:{title:'정상 도착!',summary:'직접 푼 문제 {solved}/{totalQuestions}개 · 쌓은 책 {used}권',message:'스스로 쌓은 지식이 길이 되었습니다.\n책 {used}권으로 {height}m 정상에 도착했어요!'},
    detected:{title:'GAME OVER',summary:'AI로 넘긴 문제 {aiUses}개 · 사라진 책 {booksDisappeared}권 · 늘어난 스캐너 {scannersAdded}개',reason:'결국 스캐너에 감지되어 탈락했습니다.',message:gameOverMessage},
    insufficientBooks:{title:'GAME OVER',summary:'AI로 넘긴 문제 {aiUses}개 · 모은 책 / 필요 책 {used}/{requiredBooks}권 · 늘어난 스캐너 {scannersAdded}개',reason:'책이 부족해 정상에 도달하지 못하고 계단에서 추락했습니다.',message:gameOverMessage}
  };
  const format=(text,values)=>text.replace(/\{(\w+)\}/g,(match,key)=>Object.hasOwn(values,key)?String(values[key]):match);
  const endings={
    ready:true,
    get(key,values={}){
      const entry=defaults[key]||defaults.insufficientBooks;
      return Object.fromEntries(['title','summary','reason','message'].map(field=>[field,format(entry[field]||'',values)]));
    }
  };
  window.Endings=Object.freeze(endings);
})();
