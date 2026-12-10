(() => {
  'use strict';
  const defaults={
    success:{title:'정상 도달!',summary:'직접 푼 문제 {solved}/{totalQuestions}개 · 쌓은 책 {used}권',message:'답은 AI도 줄 수 있지만, 실력은 나만 쌓을 수 있습니다.'},
    detected:{title:'GAME OVER',summary:'AI로 넘긴 문제 {aiUses}개 · 사라진 책 {booksDisappeared}권 · 늘어난 스캐너 {scannersAdded}개',reason:'결국 스캐너에 감지되어 탈락했습니다.',message:'실제로 대학생 10명 중 8명(79.4%)이 AI를 자주 쓰지만,\n그중 배우고 탐구하기 위해 쓰는 사람은 8.1%뿐입니다.\n\n빠른 답보다 오래 남는 건 나의 실력입니다. 이번엔 직접 풀어 보세요.'},
    insufficientBooks:{title:'GAME OVER',summary:'AI로 넘긴 문제 {aiUses}개 · 모은 책 / 필요 책 {used}/{requiredBooks}권 · 늘어난 스캐너 {scannersAdded}개',reason:'책이 부족해 정상에 도달하지 못하고 계단에서 추락했습니다.',message:'실제로 대학생 10명 중 8명(79.4%)이 AI를 자주 쓰지만,\n그중 배우고 탐구하기 위해 쓰는 사람은 8.1%뿐입니다.\n\n빠른 답보다 오래 남는 건 나의 실력입니다. 이번엔 직접 풀어 보세요.'}
  };
  let messages=defaults;
  const format=(text,values)=>text.replace(/\{(\w+)\}/g,(match,key)=>Object.hasOwn(values,key)?String(values[key]):match);
  const endings={
    ready:false,error:null,
    async load(){
      try{
        const response=await fetch('ending-messages.json',{cache:'no-store'});
        if(!response.ok)throw new Error(`Ending messages: HTTP ${response.status}`);
        const json=await response.json(),next={};
        for(const key of Object.keys(defaults)){
          next[key]={};
          for(const field of ['title','summary','reason','message']){
            const value=json?.[key]?.[field];
            const optional=field==='summary'||field==='reason';
            next[key][field]=typeof value==='string'&&(value.trim()||optional)?value:defaults[key][field]||'';
          }
        }
        messages=next;
      }catch(error){endings.error=error.message;console.warn('엔딩 문구를 불러오지 못해 기본 문구를 사용합니다.',error);}
      endings.ready=true;document.dispatchEvent(new CustomEvent('endings-ready'));
    },
    get(key,values={}){
      const entry=messages[key]||messages.insufficientBooks;
      return Object.fromEntries(['title','summary','reason','message'].map(field=>[field,format(entry[field]||'',values)]));
    }
  };
  window.Endings=endings;endings.loading=endings.load();
})();
