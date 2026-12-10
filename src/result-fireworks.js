(() => {
  'use strict';

  const bursts=[
    {at:.2,x:.12,y:.17,color:'#ffda73'},
    {at:.8,x:.88,y:.22,color:'#8cebd5'},
    {at:1.45,x:.26,y:.09,color:'#ff9fb7'},
    {at:2.05,x:.77,y:.12,color:'#c0acff'},
    {at:2.8,x:.08,y:.3,color:'#8cebd5'},
    {at:3.35,x:.92,y:.27,color:'#ffda73'},
    {at:4,x:.5,y:.07,color:'#ffda73'},
  ];

  class ResultFireworks {
    constructor(canvas){
      this.canvas=canvas;this.ctx=null;this.active=false;
      this.sparks=[];this.rockets=[];this.elapsed=0;this.nextBurst=0;
      this.width=0;this.height=0;
    }
    start(){
      this.reset();
      this.ctx=this.ctx||this.canvas.getContext('2d');
      if(!this.ctx)return;
      this.canvas.hidden=false;this.active=true;this.resize();
    }
    reset(){
      this.active=false;this.sparks.length=0;this.rockets.length=0;
      this.elapsed=0;this.nextBurst=0;this.canvas.hidden=true;
      this.ctx?.clearRect(0,0,this.width,this.height);
    }
    resize(){
      const bounds=this.canvas.getBoundingClientRect();
      const width=Math.max(1,Math.round(bounds.width)),height=Math.max(1,Math.round(bounds.height));
      const ratio=Math.min(window.devicePixelRatio||1,2);
      if(width===this.width&&height===this.height&&ratio===this.ratio)return;
      this.width=width;this.height=height;this.ratio=ratio;
      this.canvas.width=Math.round(width*ratio);this.canvas.height=Math.round(height*ratio);
      this.ctx.setTransform(ratio,0,0,ratio,0,0);
    }
    explode(rocket){
      const radius=Math.min(this.width*.24,this.height*.18,125);
      for(let i=0;i<40;i++){
        const angle=i/40*Math.PI*2+(Math.random()-.5)*.08;
        const speed=radius*(.55+Math.random()*.6);
        this.sparks.push({x:rocket.x,y:rocket.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
          life:1.05+Math.random()*.55,age:0,size:1+Math.random()*.8,color:rocket.color});
      }
    }
    update(dt){
      if(!this.active)return;
      this.elapsed+=dt;this.resize();
      const step=Math.min(dt,.05),ctx=this.ctx;
      while(this.nextBurst<bursts.length&&this.elapsed>=bursts[this.nextBurst].at){
        const burst=bursts[this.nextBurst++],x=burst.x*this.width;
        this.rockets.push({x,y:this.height+8,startX:x+(burst.x<.5?-25:25),targetX:x,
          targetY:(this.width<720?Math.min(burst.y,.13):burst.y)*this.height,age:0,duration:.48,color:burst.color});
      }
      ctx.clearRect(0,0,this.width,this.height);ctx.save();
      ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
      this.rockets=this.rockets.filter(rocket=>{
        rocket.age+=step;
        const p=Math.min(1,rocket.age/rocket.duration),eased=1-(1-p)*(1-p);
        rocket.x=rocket.startX+(rocket.targetX-rocket.startX)*p;
        rocket.y=this.height+8+(rocket.targetY-this.height-8)*eased;
        if(p===1){this.explode(rocket);return false;}
        ctx.globalAlpha=Math.min(1,(1-p)*4);ctx.strokeStyle=rocket.color;ctx.lineWidth=1.6;
        ctx.beginPath();ctx.moveTo(rocket.x,rocket.y+18);ctx.lineTo(rocket.x,rocket.y);ctx.stroke();
        return true;
      });
      this.sparks=this.sparks.filter(spark=>{
        spark.age+=step;if(spark.age>=spark.life)return false;
        const previousX=spark.x,previousY=spark.y,drag=Math.exp(-step*1.1);
        spark.vx*=drag;spark.vy=spark.vy*drag+38*step;
        spark.x+=spark.vx*step;spark.y+=spark.vy*step;
        ctx.globalAlpha=Math.pow(1-spark.age/spark.life,1.35);
        ctx.strokeStyle=spark.color;ctx.fillStyle=spark.color;
        ctx.shadowColor=spark.color;ctx.shadowBlur=7;ctx.lineWidth=spark.size;
        ctx.beginPath();ctx.moveTo(previousX,previousY);ctx.lineTo(spark.x,spark.y);ctx.stroke();
        ctx.beginPath();ctx.arc(spark.x,spark.y,spark.size*.65,0,Math.PI*2);ctx.fill();
        return true;
      });
      ctx.restore();
      if((this.nextBurst===bursts.length&&!this.rockets.length&&!this.sparks.length)||this.elapsed>7)this.reset();
    }
  }
  window.ResultFireworks=ResultFireworks;
})();
