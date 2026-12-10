(() => {
  'use strict';
  const gatesPerLevel=Object.freeze([2,2,1]);
  const lanes=Object.freeze([-1.7,0,1.7]);
  const gateStops=Object.freeze([Object.freeze([55,111]),Object.freeze([55,111]),Object.freeze([111])]);
  const booksPerLevel=20,requiredBooks=booksPerLevel*gateStops.length;
  const gatePickups=Object.freeze(gateStops.map(stops=>Object.freeze(stops.map((stop,index)=>{
    const start=(index?stops[index-1]:0)+6,end=stop-4.5,count=booksPerLevel/stops.length;
    return Object.freeze(Array.from({length:count},(_,i)=>start+(end-start)*(i+.5)/count));
  }))));
  window.Course = Object.freeze({
    levels:3,
    levelLength:120,
    lanes,
    laneIndexForX:x=>lanes.reduce((nearest,lane,index)=>Math.abs(x-lane)<Math.abs(x-lanes[nearest])?index:nearest,1),
    booksPerLevel,requiredBooks,
    stepHeight:7.2/requiredBooks,
    stepDepth:17.4/requiredBooks,
    multiplierForBooks:books=>Math.max(0,Math.min(5,Math.floor(books/requiredBooks*5+.5))),
    gatesPerLevel,gateStops,gatePickups,
    checkpointIndex:(stage,gate)=>gatesPerLevel.slice(0,stage).reduce((sum,n)=>sum+n,0)+gate,
    gateOffset:1.5,
    gateClearance:2.5,
    climbStart:374,
    speed:8.7
  });
})();
