/* All rendering is owned by A-Frame; THREE is the copy included with A-Frame. */
(() => {
  'use strict';
  const T = AFRAME.THREE;
  const COURSE = window.Course;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;
  const mat = (color, extra = {}) => new T.MeshStandardMaterial({color, roughness:.65, metalness:0, ...extra});

  function roundBox(w, h, d, r = .05) {
    r = Math.min(r, w/2.1, h/2.1, d/2.1);
    const s = new T.Shape(), x=-w/2+r, y=-h/2+r, ww=w-2*r, hh=h-2*r;
    s.moveTo(x,y-r); s.lineTo(x+ww,y-r); s.quadraticCurveTo(x+ww+r,y-r,x+ww+r,y);
    s.lineTo(x+ww+r,y+hh);s.quadraticCurveTo(x+ww+r,y+hh+r,x+ww,y+hh+r);
    s.lineTo(x,y+hh+r);s.quadraticCurveTo(x-r,y+hh+r,x-r,y+hh);
    s.lineTo(x-r,y);s.quadraticCurveTo(x-r,y-r,x,y-r);
    const g=new T.ExtrudeGeometry(s,{depth:d-2*r,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:2,steps:1,curveSegments:3});
    g.translate(0,0,-d/2+r); return g;
  }

  class RunnerWorld {
    constructor(scene) {
      this.scene=scene; this.root=document.querySelector('#world').object3D;
      this.player=document.querySelector('#player').object3D;
      this.modelEl=document.querySelector('#player-model');
      const cameraRig=document.querySelector('#camera');
      this.camera=cameraRig.getObject3D('camera');
      this.studySurface=document.getElementById('study-surface');
      this.scene.addEventListener('rendererresize',()=>{
        if(this.mode==='study')this.frameStudy();
      });
      cameraRig.object3D.position.set(0,0,0);
      this.mode='menu'; this.tweens=[]; this.rows=[]; this.particles=[]; this.clouds=[];
      this.distance=0;this.x=0;this.targetX=0;this.time=0;this.bookMeshes=[];this.lossVisuals=[];this.pickupFlights=[];
      this.stack=new T.Group();this.stack.position.set(0,.815,.45);this.stack.scale.set(.55,.65,.55);this.player.add(this.stack);
      this.trayExtension=this.box(.46,.045,.38,mat('#ffce27'),0,.79,.34,true,this.player);
      this.buildSky();this.buildCity();this.buildTrack();this.buildGoal();this.buildPickups();this.buildShadow();
      const bookTemplate=document.getElementById('book-template');
      bookTemplate.addEventListener('model-loaded',()=>this.setupBooks(),{once:true});
      bookTemplate.addEventListener('model-error',()=>document.dispatchEvent(new CustomEvent('runner-error')),{once:true});
      if(bookTemplate.getObject3D('mesh'))this.setupBooks();
      this.hazards=new window.HazardField(this);
      this.modelEl.addEventListener('model-loaded',()=>this.setupModel(),{once:true});
      this.modelEl.addEventListener('model-error',()=>document.dispatchEvent(new CustomEvent('runner-error')),{once:true});
      if(this.modelEl.getObject3D('mesh'))this.setupModel();
      this.setMenu();
    }
    mesh(geometry,material,x=0,y=0,z=0,parent=this.root) {
      const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;
    }
    box(w,h,d,color,x,y,z,rounded=false,parent=this.root) {
      const m=this.mesh(rounded?roundBox(w,h,d):new T.BoxGeometry(w,h,d),typeof color==='string'?mat(color):color,x,y,z,parent);
      m.receiveShadow=true; return m;
    }
    buildSky() {
      this.sky=this.mesh(new T.SphereGeometry(280,24,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color('#86b9e8')},bottom:{value:new T.Color('#d9effa')}},vertexShader:'varying vec3 vP; void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 top;uniform vec3 bottom;varying vec3 vP;void main(){float h=clamp((normalize(vP).y+.12)*1.6,0.,1.);gl_FragColor=vec4(mix(bottom,top,pow(h,.7)),1.);}'}));
      const cm=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.13,depthWrite:false,fog:false});
      const sphere=new T.SphereGeometry(1,24,14);
      for(let i=0;i<Math.ceil((COURSE.climbStart+80)/17);i++){
        const g=new T.Group();g.position.set((i%2?1:-1)*(18+(i%4)*9),11+(i%5)*3,-i*17+20);
        for(let j=0;j<4;j++){const p=this.mesh(sphere,cm,j*1.9,Math.sin(j*2)*.45,0,g);p.scale.set(2.4,1.05+j*.1,1.3);}
        g.scale.setScalar(.9+(i%3)*.32);g.userData.origin=g.position.x;this.clouds.push(g);this.root.add(g);
      }
    }
    buildCity() {
      let seed=231;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
      const buildings=[],windows=[],ledges=[];
      const palette=['#78a8ed','#85cbb3','#b29cdd','#e99f91','#edc47e','#79bfc9','#d6a4cc','#d8b99a','#9bbb88','#ebc9ad'];
      const cityRows=Math.ceil((COURSE.climbStart+100)/11)+3;
      for(let side of [-1,1])for(let r=0;r<3;r++)for(let i=0;i<cityRows;i++){
        const w=3+rnd()*2.6,d=3.5+rnd()*3,h=10+rnd()*18;
        const x=side*(9+r*8+rnd()*3),z=20-i*11+rnd()*3,y=-17+h/2-r*2;
        buildings.push({x,y,z,w,h,d,c:Math.floor(rnd()*palette.length)});
        ledges.push({x,y:y+h/2+.12,z,w:w+.3,h:.24,d:d+.3,c:0});
        if(i%4===0)ledges.push({x,y:y+h/2+1.0,z,w:.25,h:2,d:.25,c:0});
        const cols=Math.max(2,Math.floor(w/.9)),floors=Math.floor(h/1.3);
        for(let f=1;f<floors;f++)for(let col=0;col<cols;col++){
          if(rnd()<.12)continue;
          windows.push({x:x-w*.38+col*w*.76/(cols-1),y:y-h/2+f*1.3,z:z+d/2+.016,w:w/(cols*1.9),h:.82,d:.028});
          windows.push({x:x-side*(w/2+.016),y:y-h/2+f*1.3,z:z-d*.34+col*d*.68/(cols-1),w:.028,h:.82,d:d/(cols*1.9)});
        }
      }
      const dummy=new T.Object3D(),geo=new T.BoxGeometry(1,1,1);
      const inst=new T.InstancedMesh(geo,mat('#ffffff',{roughness:.9}),buildings.length);
      buildings.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.scale.set(b.w,b.h,b.d);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);inst.setColorAt(i,new T.Color(palette[b.c]));});this.root.add(inst);
      for(const [items,color] of [[windows,'#afd5ff'],[ledges,'#6193dd']]){
        const m=new T.InstancedMesh(geo,mat(color,{roughness:.9}),items.length);
        items.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.scale.set(b.w,b.h,b.d);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});this.root.add(m);
      }
    }
    buildTrack() {
      const length=COURSE.climbStart+9,center=(8-COURSE.climbStart-1)/2;
      this.box(6,.4,length,'#fff8ea',0,-.21,center);
      for(let stage=0;stage<COURSE.levels;stage++){
        const start=stage===0?-8:stage*COURSE.levelLength;
        const end=stage===COURSE.levels-1?COURSE.climbStart+1:(stage+1)*COURSE.levelLength;
        const rail=mat(COURSE.levelColors[stage],{roughness:.42});
        const wall=mat(new T.Color(COURSE.levelColors[stage]).multiplyScalar(.72));
        for(const side of [-1,1]){
          this.box(.16,.23,end-start,rail,side*3.02,.04,-(start+end)/2,true);
          this.box(.26,.7,end-start,wall,side*3.02,-.49,-(start+end)/2);
        }
      }
      this.checkpoints=[];
      for(let stage=0;stage<COURSE.levels;stage++)for(let gate=0;gate<COURSE.gatesPerLevel[stage];gate++){
        const z=-(COURSE.gateStops[stage][gate]+COURSE.gateOffset+stage*COURSE.levelLength), color=COURSE.levelColors[stage];
        const g=new T.Group();g.position.set(0,0,z);this.root.add(g);
        const arrow=new T.Group(),shape=new T.Shape();
        shape.moveTo(-.13,.7);shape.lineTo(.13,.7);shape.lineTo(.13,.26);shape.lineTo(.36,.26);shape.lineTo(0,-.13);shape.lineTo(-.36,.26);shape.lineTo(-.13,.26);shape.closePath();
        const arrowGeo=new T.ExtrudeGeometry(shape,{depth:.055,bevelEnabled:true,bevelThickness:.015,bevelSize:.015,bevelSegments:2,steps:1});
        const outline=this.mesh(arrowGeo,new T.MeshBasicMaterial({color:'#20244e'}),0,0,-.025,arrow);outline.scale.set(1.15,1.12,1);
        this.mesh(arrowGeo,new T.MeshBasicMaterial({color:'#ffdf38'}),0,0,.025,arrow);
        arrow.position.set(0,2.7,0);g.add(arrow);g.userData.arrow=arrow;g.userData.materials=[];
        this.checkpoints.push(g);
        this.box(5.65,.012,.22,color,0,.006,z-1.2);
      }
      const template=document.getElementById('desk-template');
      template.addEventListener('model-loaded',()=>this.setupDesks(),{once:true});
      if(template.getObject3D('mesh'))this.setupDesks();
      this.buildLevelGates();
      // Small inset road markers lead to the final cliff.
      for(let i=0;i<5;i++)this.box(.62,.014,.09,'#e9c84a',0,.01,-COURSE.climbStart+14-i*1.8);
    }
    buildLevelGates(){
      this.levelGates=[];
      const stone=mat('#fff0d7'),brick=mat('#d5a38a'),iron=mat('#263954',{metalness:.45,roughness:.4}),gold=mat('#ffd35a');
      const colors=COURSE.levelColors;
      for(let stage=0;stage<COURSE.levels;stage++){
        const gate=new T.Group(),color=mat(colors[stage]);
        gate.name=`School gate - Level ${stage+1}`;
        gate.position.z=-(stage*COURSE.levelLength+COURSE.gateStops[stage].at(-1)+5);this.root.add(gate);
        for(const side of [-1,1]){
          this.box(.92,.22,1.1,stone,side*3.5,.11,0,true,gate);
          this.box(.68,3.8,.76,stone,side*3.5,2.05,0,true,gate);
          this.box(.98,.22,1.02,color,side*3.5,3.98,0,true,gate);
          for(let row=0;row<9;row++)this.box(.69,.045,.015,brick,side*3.5,.45+row*.39,.389,false,gate);
          this.box(.34,.55,.035,color,side*3.5,2.8,.405,true,gate);
          // Short boundary walls and railings frame the school entrance.
          this.box(1.15,.8,.45,brick,side*4.25,.4,0,true,gate);
          for(let bar=0;bar<5;bar++)this.box(.055,.7,.055,iron,side*(3.85+bar*.2),1.15,0,false,gate);
          this.box(1.15,.065,.08,iron,side*4.25,1.48,0,false,gate);
        }
        this.box(7.7,.7,.85,stone,0,4.35,0,true,gate);
        this.box(7.95,.14,1,color,0,4.75,0,true,gate);
        const roof=new T.Shape();roof.moveTo(-4.15,4.82);roof.lineTo(0,6);roof.lineTo(4.15,4.82);roof.closePath();
        this.mesh(new T.ExtrudeGeometry(roof,{depth:.6,bevelEnabled:false}),color,0,0,-.3,gate);
        const face=this.mesh(new T.CircleGeometry(.34,32),stone,0,5.3,.315,gate);
        this.box(.035,.23,.025,iron,0,5.38,.34,false,gate);this.box(.19,.035,.025,iron,.08,5.3,.34,false,gate);
        const canvas=document.createElement('canvas');canvas.width=768;canvas.height=160;
        const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
        this.mesh(new T.PlaneGeometry(4.3,.66),new T.MeshBasicMaterial({map:texture}),0,4.34,.436,gate);
        const leaves=[];
        for(const side of [-1,1]){
          const leaf=new T.Group();leaf.position.set(side*3.06,0,.1);gate.add(leaf);
          for(let bar=0;bar<10;bar++)this.box(.055,1.7,.075,iron,-side*(.13+bar*.29),1.05,0,false,leaf);
          for(const y of [.42,1.4,1.9])this.box(2.9,.07,.09,iron,-side*1.45,y,0,false,leaf);
          this.box(.12,.22,.12,gold,-side*2.74,1.08,.07,true,leaf);leaves.push({leaf,side});
        }
        gate.userData={stage,leaves,canvas,texture,opened:false};this.levelGates.push(gate);this.paintLevelGate(gate,false);
      }
    }
    paintLevelGate(gate,cleared){
      const {canvas,texture,stage}=gate.userData,ctx=canvas.getContext('2d');
      ctx.fillStyle='#273c59';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.strokeStyle=cleared?'#a9edb4':'#f3d294';ctx.lineWidth=6;ctx.strokeRect(8,8,752,144);
      ctx.fillStyle=cleared?'#a9edb4':'#fff4dc';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 76px sans-serif';
      ctx.fillText(`LEVEL ${stage+1}${cleared?'  ·  CLEAR':''}`,384,84);texture.needsUpdate=true;
    }
    openLevelGate(stage){
      const gate=this.levelGates[stage];if(!gate||gate.userData.opened)return;
      gate.userData.opened=true;this.paintLevelGate(gate,true);
      this.tween(.38,t=>gate.userData.leaves.forEach(({leaf,side})=>leaf.rotation.y=-side*t*Math.PI*.48));
    }
    setupDesks(){
      if(this.desksReady)return;
      const source=document.getElementById('desk-template').getObject3D('mesh');if(!source)return;
      const bounds=new T.Box3().setFromObject(source),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
      const scale=.95/size.x;
      this.checkpoints.forEach(g=>{
        const desk=new T.Group(),body=source.clone(true);body.scale.setScalar(scale);body.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);desk.add(body);desk.rotation.y=Math.PI;
        desk.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();}});
        g.add(desk);g.userData.desk=desk;g.userData.arrow.position.y=size.y*scale+.55;
        // The tabletop of study_desk.glb is at y=0.57 in model coordinates.
        g.userData.deskTop=(.57-bounds.min.y)*scale;
        g.traverse(o=>{if(o.isMesh)for(const material of (Array.isArray(o.material)?o.material:[o.material]))g.userData.materials.push({material,opacity:material.opacity,transparent:material.transparent,depthWrite:material.depthWrite});});
      });
      this.desksReady=true;
    }
    makeStudyPose(){
      this.mixer.stopAllAction();this.action=null;this.animateCharacter('Walking',false);this.action.setEffectiveWeight(1);this.mixer.update(0);
      const bones={};this.model.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig:?/,'')]=o;});
      const original=new Map(Object.values(bones).map(b=>[b,b.quaternion.clone()]));
      const aim=(name,child,direction)=>{
        const bone=bones[name],tip=bones[child];if(!bone||!tip)return;
        this.model.updateMatrixWorld(true);
        const a=bone.getWorldPosition(new T.Vector3()),b=tip.getWorldPosition(new T.Vector3());
        const delta=new T.Quaternion().setFromUnitVectors(b.sub(a).normalize(),new T.Vector3(...direction).normalize());
        const world=bone.getWorldQuaternion(new T.Quaternion()).premultiply(delta);
        bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));
      };
      if(this.spine)this.spine.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.1));
      for(const side of ['Left','Right']){
        aim(side+'UpLeg',side+'Leg',[0,0,-1]);aim(side+'Leg',side+'Foot',[0,-1,0]);aim(side+'Foot',side+'ToeBase',[0,0,-1]);
        aim(side+'Arm',side+'ForeArm',[side==='Left'?-.15:.15,-.55,-1]);aim(side+'ForeArm',side+'Hand',[0,-.08,-1]);
      }
      this.studyPose=Object.values(bones).map(b=>({bone:b,from:original.get(b),to:b.quaternion.clone()}));
      this.studyPose.forEach(p=>p.bone.quaternion.copy(p.from));
    }
    studyView() {
      const {clientWidth:width,clientHeight:height}=document.getElementById('game');
      const aspect=width/Math.max(1,height);
      const deskY=this.studyStation.userData.deskTop??.925;
      const aim=new T.Vector3(0,deskY,this.studyStation.position.z-.17);
      const distance=clamp(.47/(Math.tan(T.MathUtils.degToRad(this.camera.fov/2))*Math.min(aspect,1)),1.1,2.4);
      const eye=aim.clone().add(new T.Vector3(0,distance,0));
      // Point screen-up toward the far edge of the desk in the vertical view.
      const up=new T.Vector3(0,0,-1);
      const rotation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye,aim,up));
      return {width,height,deskY,eye,rotation};
    }
    frameStudy() {
      const {width,height,deskY,eye,rotation}=this.studyView();
      this.camera.position.copy(eye);this.camera.quaternion.copy(rotation);
      this.camera.updateMatrixWorld(true);
      const projection=new T.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
      // Project the desk plane so HTML controls stay in perspective and keep native click and focus behavior.
      const origin=new T.Vector4(-.422,deskY+.006,this.studyStation.position.z-.366,1).applyMatrix4(projection);
      const right=new T.Vector4(.844/800,0,0,0).applyMatrix4(projection);
      const down=new T.Vector4(0,0,.782/760,0).applyMatrix4(projection);
      const column=point=>[(point.x+point.w)*width/2,(point.w-point.y)*height/2,0,point.w];
      const transform=[...column(right),...column(down),0,0,1,0,...column(origin)];
      this.studySurface.style.transform='matrix3d('+transform.map(value=>value/origin.w).join(',')+')';
    }
    beginStudy(stage,gate,complete){
      if(!this.studyPose)this.makeStudyPose();
      this.animateCharacter('Walking',false);this.seated=true;this.seatBlend=0;this.mode='study-entering';
      const station=this.checkpoints[COURSE.checkpointIndex(stage,gate)];
      this.studyStation=station;station.userData.arrow.visible=false;
      this.studyOrigin=new T.Vector3(0,0,-(stage*COURSE.levelLength+COURSE.gateStops[stage][gate]));
      const from=this.player.position.clone(),target=new T.Vector3(0,-.14,station.position.z+.16);
      const cameraFrom=this.camera.position.clone(),rotationFrom=this.camera.quaternion.clone();
      const {eye,rotation}=this.studyView();
      this.tween(.62,t=>{
        this.seatBlend=t;this.player.position.lerpVectors(from,target,t);this.player.rotation.z=0;
        this.camera.position.lerpVectors(cameraFrom,eye,t);this.camera.quaternion.copy(rotationFrom).slerp(rotation,t);
        this.player.visible=t<.72;
      },()=>{
        this.mode='study';this.frameStudy();complete();
      });
    }
    leaveStudy(stage,gate,complete){
      this.studyLeaving=true;this.mode='study-leaving';
      const station=this.checkpoints[COURSE.checkpointIndex(stage,gate)];
      const from=this.player.position.clone(),blend=this.seatBlend;
      const cameraFrom=this.camera.position.clone(),rotationFrom=this.camera.quaternion.clone();
      const eye=this.studyOrigin.clone().add(new T.Vector3(0,5.4,8.8));
      const aim=this.studyOrigin.clone().add(new T.Vector3(0,.9,-7));
      const rotation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye,aim,this.camera.up));
      station.userData.materials.forEach(({material})=>{material.transparent=true;material.depthWrite=false;material.needsUpdate=true;});
      this.tween(.62,t=>{
        this.seatBlend=blend*(1-t);this.player.position.lerpVectors(from,this.studyOrigin,t);
        this.camera.position.lerpVectors(cameraFrom,eye,t);this.camera.quaternion.copy(rotationFrom).slerp(rotation,t);
        this.player.visible=t>.48;
        station.scale.setScalar(1-.18*t);station.position.y=-.12*t;
        station.userData.materials.forEach(({material,opacity})=>{material.opacity=opacity*(1-t);});
      },()=>{
        station.visible=false;this.player.visible=true;this.seated=false;this.studyLeaving=false;this.seatBlend=0;
        this.mode='follow';complete();
      });
    }
    buildGoal() {
      const goalZ=offset=>-COURSE.climbStart-offset;
      this.schoolEl=document.getElementById('school-model');
      this.schoolEl.addEventListener('model-loaded',()=>this.setupSchool(),{once:true});
      if(this.schoolEl.getObject3D('mesh'))this.setupSchool();
      this.stairs=new T.Group();this.ghostStairs=new T.Group();this.root.add(this.stairs,this.ghostStairs);
      this.box(9,7.2,19,'#7095ee',0,3.59,goalZ(27.2));
      this.box(9.3,.25,25,'#fff5e0',0,7.09,goalZ(30.2),true);
      for(let s of [-1,1])this.box(.18,.22,25,'#ffda38',s*4.55,7.29,goalZ(30.2),true);
      for(let row=0;row<2;row++)for(let i=0;i<12;i++)this.box(.75,.014,.55,(row+i)%2?'#fffdf6':'#283052',-4.125+i*.75,7.225,goalZ(20+row*.55));
      for(let s of [-1,1]){
        this.box(.15,3,.15,'#f6dc67',s*3.3,8.7,goalZ(22));
        const flag=this.box(1.05,.65,.055,'#fffdf2',s*3.3+.51,9.73,goalZ(22),true);
        flag.castShadow=true;
      }
      this.box(6,.2,32,'#fff7ea',0,7.09,goalZ(55));
      for(let s of [-1,1])this.box(.15,.2,32,'#ffdc39',s*3,7.23,goalZ(55),true);
      const gold=mat('#ffd237',{metalness:.3,roughness:.35});
      this.goalRing=this.mesh(new T.TorusGeometry(1.5,.16,12,48),gold,0,9,goalZ(28));
      this.goalRing.castShadow=true;
      for(let i=0;i<5;i++){
        const step=COURSE.requiredBooks*(i+.5)/5;
        const z=goalZ(step*COURSE.stepDepth),y=step*COURSE.stepHeight;
        const c=document.createElement('canvas');c.width=192;c.height=96;const ctx=c.getContext('2d');ctx.font='bold 63px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#4564bc';ctx.lineWidth=11;ctx.strokeText('×'+(i+1),96,68);ctx.fillStyle='white';ctx.fillText('×'+(i+1),96,68);
        const s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true}));s.position.set(2.3,y+.5,z);s.scale.set(1.5,.75,1);this.root.add(s);
      }
    }
    setupSchool() {
      if(this.schoolReady)return;
      const model=this.schoolEl.getObject3D('mesh');if(!model)return;
      const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
      const scale=Math.min(7.8/size.x,8.5/size.z,8/size.y);
      this.schoolEl.object3D.scale.setScalar(scale);
      this.schoolEl.object3D.position.set(-center.x*scale,7.215-bounds.min.y*scale,-COURSE.climbStart-36-center.z*scale);
      model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      this.schoolEl.setAttribute('visible',true);this.schoolReady=true;
    }
    buildPickups() {
      for(let stage=0;stage<COURSE.levels;stage++)for(let gate=0;gate<COURSE.gatesPerLevel[stage];gate++)for(let i=0;i<COURSE.gatePickups[stage][gate].length;i++){
        const baseDistance=stage*COURSE.levelLength+COURSE.gatePickups[stage][gate][i];
        const g=new T.Group();g.scale.setScalar(1.2);
        this.root.add(g);
        this.rows.push({baseDistance,distance:baseDistance,stage,gate,slot:i,lane:1,mesh:g,collected:false,missed:false});
      }
      this.scatterPickups();
    }
    setupBooks(){
      if(this.bookModelReady)return;
      const source=document.getElementById('book-template').getObject3D('mesh');if(!source)return;
      const body=source.clone(true);
      const bounds=new T.Box3().setFromObject(body),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
      // Normalize once; clones share the loaded geometry, textures and materials.
      const scale=new T.Vector3(.76/size.x,.14/size.y,.53/size.z);
      body.scale.multiply(scale);body.position.sub(center.multiply(scale));
      body.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
      this.bookTemplate=new T.Group();this.bookTemplate.add(body);
      this.rows.forEach(row=>row.mesh.add(this.makeBook()));
      this.bookModelReady=true;document.dispatchEvent(new CustomEvent('book-ready'));
    }
    floatPickup(row){
      const phase=this.time*1.8+row.floatPhase;
      row.mesh.position.y=.62+Math.sin(phase)*.12;
      row.mesh.rotation.set(Math.sin(phase*.7)*.07,row.spinOffset+this.time*.4,Math.cos(phase*.8)*.05);
    }
    scatterPickups() {
      let segment='',previousLane=1;
      this.rows.forEach(row=>{
        const stops=COURSE.gateStops[row.stage],start=(row.gate?stops[row.gate-1]:0)+6,end=stops[row.gate]-4.5;
        const count=COURSE.gatePickups[row.stage][row.gate].length,spacing=(end-start)/count;
        const key=`${row.stage}:${row.gate}`;if(key!==segment){segment=key;previousLane=1;}
        const choices=COURSE.lanes.map((_,lane)=>lane).filter(lane=>Math.abs(lane-previousLane)<=1);
        row.lane=choices[Math.floor(Math.random()*choices.length)];previousLane=row.lane;
        // One book per slot, with enough distance to reach the next lane.
        row.distance=row.stage*COURSE.levelLength+start+(row.slot+.38+Math.random()*.24)*spacing;
        row.mesh.position.set(COURSE.lanes[row.lane]+(Math.random()-.5)*.24,0,-row.distance);
        row.floatPhase=Math.random()*Math.PI*2;row.spinOffset=Math.random()*Math.PI*2;
        this.floatPickup(row);
        row.mesh.visible=true;row.collected=false;row.missed=false;
      });
    }
    buildShadow() {
      const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');const g=ctx.createRadialGradient(64,64,5,64,64,64);g.addColorStop(0,'rgba(25,36,78,.33)');g.addColorStop(1,'rgba(25,36,78,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
      this.blob=this.mesh(new T.PlaneGeometry(2,1.7),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}),0,.012,0);this.blob.rotation.x=-Math.PI/2;
    }
    setupModel() {
      if(this.modelReady)return;
      const model=this.modelEl.getObject3D('mesh');if(!model)return;
      this.modelReady=true;this.model=model;model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=false;if(o.material){o.material.roughness=.8;o.material.metalness=0;o.material.normalMap=null;o.material.roughnessMap=null;o.material.metalnessMap=null;if(o.material.map){o.material.map.generateMipmaps=false;o.material.map.minFilter=T.LinearFilter;o.material.map.magFilter=T.LinearFilter;o.material.map.anisotropy=4;o.material.map.needsUpdate=true;}o.material.needsUpdate=true;}}});
      this.mixer=new T.AnimationMixer(model);this.actions={};
      // Bind to the same spine bone as the tray already present in the supplied GLB.
      // Object3D.attach preserves the calibrated position and size in the bind pose.
      model.updateMatrixWorld(true);
      model.traverse(o=>{if(o.isBone&&/Spine$/.test(o.name))this.spine=o;});
      if(this.spine){this.spine.attach(this.stack);this.spine.attach(this.trayExtension);}
      const clips=model.animations||[];
      clips.forEach(clip=>this.actions[clip.name]=this.mixer.clipAction(clip));
      model.traverse(o=>{if(o.isBone&&/Hips$/.test(o.name)){this.hips=o;this.hipsOrigin=o.position.clone();}});
      this.animateCharacter('Walking',false);
      document.dispatchEvent(new CustomEvent('runner-ready'));
    }
    animateCharacter(name,moving=true) {
      const a=this.actions?.[name];if(!a)return;
      if(this.action!==a){if(this.action)this.action.fadeOut(.15);a.reset().setEffectiveTimeScale(name==='Running'?1.5:1).fadeIn(.15).play();this.action=a;}
      a.paused=!moving;if(!moving){a.time=.12;this.mixer.update(0);}
    }
    makeBook(large=false,ghost=false) {
      const g=this.bookTemplate.clone(true);
      if(ghost)g.traverse(o=>{if(o.isMesh)o.material=new T.MeshBasicMaterial({color:'#d9eaff',transparent:true,opacity:.28,depthWrite:false,wireframe:true});});
      if(large)g.scale.set(1.8,COURSE.stepHeight/.14,COURSE.stepDepth/.53);
      return g;
    }
    setResources(books,animate=false) {
      while(this.bookMeshes.length>books)this.stack.remove(this.bookMeshes.pop());
      this.stackCapacity=Math.max(this.stackCapacity||0,books);
      const spacing=Math.min(.116,3.8/Math.max(1,this.stackCapacity));
      while(this.bookMeshes.length<books){const b=this.makeBook();this.stack.add(b);this.bookMeshes.push(b);if(animate){b.scale.setScalar(.1);this.tween(.22,t=>{const s=.1+.9*t;b.scale.set(s,s*(b.userData.stackY||1),s);});}}
      this.bookMeshes.forEach((b,i)=>{b.position.set(0,spacing/2+i*spacing,0);b.userData.stackY=spacing/.16;b.scale.y=b.userData.stackY;});
    }
    clearLossVisuals(){
      this.lossVisuals.forEach(({mesh,source,materials})=>{source.visible=true;this.root.remove(mesh);materials.forEach(m=>m.dispose());});
      this.lossVisuals=[];
    }
    beginBookLoss(amount,commit,complete,onFade=()=>{}){
      this.clearPickupFlights();
      this.mode='detecting';this.player.rotation.z=0;
      if(this.action)this.action.paused=true;
      this.stack.updateWorldMatrix(true,true);
      const bounds=new T.Box3().setFromObject(this.stack),focus=amount?bounds.getCenter(new T.Vector3()):this.player.position.clone().add(new T.Vector3(0,1.3,0));
      const height=amount?bounds.getSize(new T.Vector3()).y:1;
      const from=this.camera.position.clone(),rotation=this.camera.quaternion.clone();
      const target=focus.clone().add(new T.Vector3(1.9,Math.max(.75,height*.2),Math.max(3.1,height*1.65)));
      const cameraView=this.camera.clone();cameraView.position.copy(target);cameraView.lookAt(focus);
      const zoom=window.game.motionReduced?.12:.35,fade=window.game.motionReduced?.2:.95;
      this.tween(zoom,t=>{this.camera.position.lerpVectors(from,target,t);this.camera.quaternion.slerpQuaternions(rotation,cameraView.quaternion,t);},()=>{
        if(amount>0)onFade();
        const sources=this.bookMeshes.slice(-amount);
        if(amount)sources.forEach(source=>{
          const mesh=source.clone(true),materials=[];
          mesh.traverse(o=>{if(o.isMesh){
            const fadeMaterial=material=>{const clone=material.clone();clone.transparent=true;clone.depthWrite=false;materials.push(clone);return clone;};
            o.material=Array.isArray(o.material)?o.material.map(fadeMaterial):fadeMaterial(o.material);
          }});
          this.root.add(mesh);source.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);source.visible=false;
          this.lossVisuals.push({mesh,source,materials,origin:mesh.position.clone(),size:mesh.scale.clone()});
        });
        this.tween(fade,t=>{
          this.lossVisuals.forEach((part,i)=>{
            const progress=clamp((t-i/Math.max(1,amount)*.22)/.78,0,1);
            part.mesh.position.copy(part.origin).add(new T.Vector3(Math.sin(i*2)*progress*.12,progress*.38,0));
            part.mesh.scale.copy(part.size).multiplyScalar(1-progress*.3);
            part.materials.forEach(m=>m.opacity=1-progress*progress);
          });
        },()=>{
          this.clearLossVisuals();commit();
          if(window.game.books===0){complete();return;}
          const back=this.camera.position.clone(),backRotation=this.camera.quaternion.clone();
          this.tween(zoom,t=>{this.camera.position.lerpVectors(back,from,t);this.camera.quaternion.slerpQuaternions(backRotation,rotation,t);},()=>{this.mode='follow';complete();});
        });
      });
    }
    collect(row) {
      if(row.collected)return false;
      row.collected=true;
      this.burst(row.mesh.position.clone(), '#fff6ae',9);
      row.mesh.visible=false;
      return true;
    }
    absorbPickup(row){
      if(window.game?.motionReduced)return;
      const target=this.bookMeshes.at(-1);if(!target)return;
      const mesh=row.mesh.clone(true);mesh.visible=true;this.root.add(mesh);target.visible=false;
      this.pickupFlights.push({mesh,target,from:mesh.position.clone(),scale:mesh.scale.clone(),rotation:mesh.rotation.clone(),age:0,duration:.42});
    }
    clearPickupFlights(){
      this.pickupFlights.forEach(({mesh,target})=>{this.root.remove(mesh);target.visible=true;});this.pickupFlights=[];
    }
    updatePickupFlights(dt){
      for(let i=this.pickupFlights.length-1;i>=0;i--){
        const flight=this.pickupFlights[i],{mesh,target}=flight;
        if(!this.bookMeshes.includes(target)){this.root.remove(mesh);this.pickupFlights.splice(i,1);continue;}
        flight.age+=dt;const t=Math.min(1,flight.age/flight.duration),pull=1-Math.pow(1-t,3);
        const destination=target.getWorldPosition(new T.Vector3());this.root.worldToLocal(destination);
        mesh.position.lerpVectors(flight.from,destination,pull);mesh.position.y+=Math.sin(t*Math.PI)*.42;
        mesh.rotation.set(flight.rotation.x+Math.sin(t*Math.PI)*.35,flight.rotation.y+t*Math.PI*2,flight.rotation.z);
        mesh.scale.copy(flight.scale).multiplyScalar(1-.95*t*t);
        if(t>=1){
          this.root.remove(mesh);target.visible=true;this.pickupFlights.splice(i,1);
          this.burst(destination,'#ffe98d',8);
        }
      }
    }
    burst(position,color,count=12) {
      const g=new T.Group(),material=new T.MeshBasicMaterial({color,transparent:true}),geo=new T.BoxGeometry(.07,.07,.07);this.root.add(g);
      const list=[];for(let i=0;i<count;i++){const p=this.mesh(geo,material,position.x,position.y,position.z,g);list.push({mesh:p,v:new T.Vector3((Math.random()-.5)*2,1+Math.random()*2,(Math.random()-.5)*2)});}
      this.particles.push({group:g,list,life:0,material,geo});
    }
    tween(duration,update,complete=()=>{},easing=true) {this.tweens.push({duration,time:0,update,complete,easing});}
    setMenu() {
      this.blob.visible=true;this.player.visible=true;
      this.seated=false;this.studyLeaving=false;this.seatBlend=0;
      this.mode='menu';this.distance=0;this.x=0;this.targetX=0;this.player.position.set(0,0,0);this.player.rotation.set(0,0,0);this.camera.position.set(4.4,3.1,-5.5);this.camera.lookAt(0,1,0);this.blob.position.set(0,.012,0);this.animateCharacter('Walking',false);
    }
    reset() {
      this.tweens.length=0;this.clearPickupFlights();this.clearLossVisuals();this.stairs.clear();
      this.levelGates.forEach(gate=>{gate.userData.opened=false;gate.userData.leaves.forEach(({leaf})=>leaf.rotation.y=0);this.paintLevelGate(gate,false);});
      this.hazards.reset();
      this.ghostStairs.children.forEach(g=>g.traverse(o=>{if(o.isMesh)o.material.dispose();}));this.ghostStairs.clear();
      this.scatterPickups();this.checkpoints.forEach(g=>{g.visible=true;g.userData.arrow.visible=true;g.scale.setScalar(1);g.position.y=0;g.userData.materials.forEach(({material,opacity,transparent,depthWrite})=>{material.opacity=opacity;material.transparent=transparent;material.depthWrite=depthWrite;material.needsUpdate=true;});});
      this.stackCapacity=0;this.setResources(0);this.setMenu();
    }
    startCamera(complete) {
      this.mode='transition';const origin=this.camera.position.clone(),r=Math.hypot(origin.x,origin.z),start=Math.atan2(origin.x,origin.z);
      this.tween(1.65,t=>{
        const theta=start*(1-t),radius=r+(8.8-r)*t;
        this.camera.position.set(Math.sin(theta)*radius,3.1+(5.4-3.1)*t,Math.cos(theta)*radius);
        this.camera.lookAt(0,1,-7*t);
      },()=>{this.mode='follow';complete();});
    }
    stepCamera(dt) {
      const p=this.player.position;
      if(this.mode==='follow'){
        const target=new T.Vector3(p.x*.18,p.y+5.4,p.z+8.8);this.camera.position.lerp(target,1-Math.exp(-dt*9));this.camera.lookAt(p.x*.12,p.y+.9,p.z-7);
      }else if(this.mode==='climb'){
        const target=new T.Vector3(3.8,p.y+3.6,p.z+6.5);this.camera.position.lerp(target,1-Math.exp(-dt*8));this.camera.lookAt(p.x,p.y+1.1,p.z-1.4);
      }
    }
    move(dt,distance,moving) {
      this.targetX=clamp(this.targetX,-COURSE.lateralLimit,COURSE.lateralLimit);
      this.distance=distance;this.x+=(this.targetX-this.x)*(1-Math.exp(-dt*13));
      if(Math.abs(this.targetX-this.x)<.01)this.x=this.targetX;
      this.player.position.set(this.x,0,-distance);
      this.player.rotation.z=clamp((this.targetX-this.x)*-.08,-.14,.14);
      if(moving)this.animateCharacter('Running',true);else this.animateCharacter('Walking',false);
      this.blob.position.set(this.x,.014,-distance);
    }
    beginClimb() {this.mode='climb';this.targetX=0;this.player.rotation.z=0;this.animateCharacter('Walking',false);}
    addStep(index,complete) {
      const p=this.player.position,from=p.clone(),to=new T.Vector3(0,(index+1)*COURSE.stepHeight,-COURSE.climbStart-(index+1)*COURSE.stepDepth);
      const book=this.makeBook(true),size=book.scale.clone();book.position.set(0,to.y-COURSE.stepHeight/2,to.z);this.stairs.add(book);book.scale.multiplyScalar(.12);
      this.tween(.09,t=>book.scale.copy(size).multiplyScalar(.12+.88*t));
      this.animateCharacter('Climb_Stairs',true);
      this.action?.setEffectiveTimeScale(2);
      this.tween(.11,t=>{p.lerpVectors(from,to,t);p.y+=Math.sin(t*Math.PI)*.12;this.blob.position.set(p.x,p.y+.01,p.z);},()=>{complete();});
    }
    finish(success,used,complete,onBreak=()=>{},onFall=()=>{}) {
      if(!success){
        this.animateCharacter('Walking',false);
        this.tween(1,()=>{},()=>this.collapseStairs(complete,onBreak,onFall),false);
        return;
      }
      this.mode='arrival';this.animateCharacter('Running',true);
      const start=this.camera.position.clone(),p=this.player.position.clone(),end=new T.Vector3(0,7.2,-COURSE.climbStart-26);
      this.tween(1.25,t=>{
        this.player.position.lerpVectors(p,end,t);this.blob.position.set(0,7.23,this.player.position.z);
        const target=this.player.position.clone().add(new T.Vector3(3.6,3.2,6));
        this.camera.position.lerpVectors(start,target,Math.min(1,t*3));this.camera.lookAt(this.player.position.clone().add(new T.Vector3(0,1.1,0)));
      },()=>{this.animateCharacter('Walking',false);this.mode='result';complete();},false);
      for(let i=0;i<5;i++)this.tween(.15+i*.18,()=>{},()=>this.burst(new T.Vector3((Math.random()-.5)*5,9,-COURSE.climbStart-24),'#ffe34f',22));
    }
    detectorDefeat(complete,onFall=()=>{}){
      this.mode='falling';this.animateCharacter('Head_Hold_in_Pain',true);this.modelEl.object3D.visible=true;this.blob.visible=false;
      const from=this.player.position.clone(),side=from.x<0?-1:1,edge=side*3.8;
      this.camera.position.set(from.x+side*5,from.y+6.5,from.z+8.5);
      this.camera.lookAt(from.x,from.y+.9,from.z);
      let fallStarted=false;
      this.tween(1.6,t=>{
        const seconds=t*1.6,fall=Math.max(0,seconds-.4),across=clamp(seconds/.4,0,1);
        if(fall>0&&!fallStarted){fallStarted=true;onFall();}
        this.player.position.set(from.x+(edge-from.x)*ease(across),from.y-6.6*fall*fall,from.z-seconds);
        this.player.rotation.z=side*Math.min(.85,seconds*.65);
        const p=this.player.position;this.camera.position.set(p.x+side*5,p.y+6.5,p.z+8.5);this.camera.lookAt(p.x,p.y+.9,p.z);
      },()=>{this.animateCharacter('Head_Hold_in_Pain',false);complete();},false);
    }
    collapseStairs(complete,onBreak=()=>{},onFall=()=>{}) {
      this.mode='falling';this.animateCharacter('Head_Hold_in_Pain',true);this.blob.visible=false;
      const from=this.player.position.clone();
      this.camera.position.set(from.x+4.6,from.y+6.5,from.z+7.4);
      this.camera.lookAt(from.x,from.y+.9,from.z);
      const parts=[...this.stairs.children].reverse().map(book=>({book,origin:book.position.clone(),scale:book.scale.clone(),broken:false}));
      const interval=parts.length>1?Math.min(.14,1.8/(parts.length-1)):0;
      const duration=Math.max(1.65,(parts.length-1)*interval+.7);
      // One shared timeline guarantees top-to-bottom order, even if a frame
      // crosses several break points at once.
      this.tween(duration,t=>{
        parts.forEach((part,order)=>{
          const seconds=t*duration-order*interval;if(seconds<0)return;
          const {book,origin,scale}=part;
          if(!part.broken){
            part.broken=true;this.burst(origin,'#74df32',6);this.burst(origin,'#fff5d9',4);onBreak(order,parts.length);
          }
          book.position.set(origin.x+Math.sin(order*2.4)*seconds*1.8,origin.y-5*seconds*seconds,origin.z+Math.cos(order)*seconds);
          book.rotation.x=seconds*(order%2?2:-2);book.rotation.z=seconds*1.6;
          book.scale.copy(scale).multiplyScalar(Math.max(0,1-seconds*1.65));book.visible=seconds<.7;
        });
      },()=>parts.forEach(({book})=>this.stairs.remove(book)),false);
      let fallStarted=false;
      this.tween(duration,t=>{
        const seconds=Math.max(0,t*duration-.22);
        if(seconds>0&&!fallStarted){fallStarted=true;onFall();}
        this.player.position.set(from.x+seconds*.3,from.y-7.8*seconds*seconds,from.z-Math.min(3,seconds*3));
        this.player.rotation.z=Math.min(.7,seconds*.4);
        const p=this.player.position;this.camera.position.set(p.x+4.6,p.y+6.5,p.z+7.4);this.camera.lookAt(p.x,p.y+.9,p.z);
      },complete,false);
    }
    update(dt) {
      const detecting=window.game?.state==='detecting';
      if(detecting){
        this.updateTweens(dt);return;
      }
      this.time+=dt;
      if(this.mixer){this.mixer.update(dt);if(this.hips){this.hips.position.x=this.hipsOrigin.x;this.hips.position.z=this.hipsOrigin.z;}}
      if(this.seated&&this.studyPose)this.studyPose.forEach(p=>p.bone.quaternion.copy(p.from).slerp(p.to,this.seatBlend));
      if(this.seated)this.blob.position.set(this.player.position.x,.012,this.player.position.z);
      this.updateTweens(dt);
      this.updatePickupFlights(dt);
      this.stepCamera(dt);
      this.hazards.update(dt,this.time,window.game);
      if(window.game?.state==='detecting')return;
      if(this.hazards.impactTime>0)this.camera.position.x+=Math.sin(this.time*65)*.07*this.hazards.impactTime/.35;
      if(this.mode==='menu'){this.player.position.y=Math.sin(this.time*2)*.025;this.camera.lookAt(0,1.0,0);}
      this.clouds.forEach((g,i)=>g.position.x=g.userData.origin+Math.sin(this.time*.04+i)*2.2);
      this.rows.forEach(r=>{
        // Keep the detailed GLB copies near the player in the render set.
        r.mesh.visible=!r.collected&&r.distance-this.distance>-10&&r.distance-this.distance<55;
        if(r.mesh.visible)this.floatPickup(r);
      });
      this.sky.position.z=this.player.position.z;
      this.checkpoints.forEach((g,i)=>{const arrow=g.userData.arrow;if(arrow){arrow.position.y=2.45+Math.sin(this.time*3+i)*.18;arrow.quaternion.copy(this.camera.getWorldQuaternion(new T.Quaternion()));}});
      this.goalRing.rotation.y=Math.sin(this.time)*.1;
      for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.life+=dt;p.material.opacity=Math.max(0,1-p.life/.8);p.list.forEach(o=>{o.mesh.position.addScaledVector(o.v,dt);o.v.y-=dt*4;o.mesh.rotation.x+=dt*3;});if(p.life>.8){this.root.remove(p.group);p.material.dispose();p.geo.dispose();this.particles.splice(i,1);}}
      const sun=document.querySelector('#sun'),light=sun.getObject3D('light');if(light){sun.object3D.position.set(this.player.position.x-8,this.player.position.y+18,this.player.position.z+10);light.target.position.copy(this.player.position);light.target.updateMatrixWorld();}
    }
    updateTweens(dt){
      for(let i=this.tweens.length-1;i>=0;i--){const t=this.tweens[i];t.time+=dt;const v=Math.min(1,t.time/t.duration);t.update(t.easing?ease(v):v);if(v>=1){this.tweens.splice(i,1);t.complete();}}
    }
  }
  AFRAME.registerComponent('game-world',{
    init(){const boot=()=>{this.world=new RunnerWorld(this.el);window.runnerWorld=this.world;document.dispatchEvent(new CustomEvent('world-ready'));};if(this.el.hasLoaded)boot();else this.el.addEventListener('loaded',boot,{once:true});},
    tick(time,delta){if(!this.world)return;const dt=Math.min((delta||0)/1000,.05);if(window.game)window.game.update(dt);if(window.game?.state!=='paused')this.world.update(dt);}
  });
})();
