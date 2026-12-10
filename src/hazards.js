/* Fixed roadside detector heads sweep a visible, matching scan volume. */
(() => {
  'use strict';
  const T=AFRAME.THREE,COURSE=window.Course;
  const SCAN_RANGE={x:.72,z:.85},SEGMENTS=32,FLOOR=.03;
  const MODEL_SCALE=1.5;
  const APERTURE={x:.28*MODEL_SCALE,y:.065*MODEL_SCALE,z:.16*MODEL_SCALE};
  const FORWARD=new T.Vector3(0,0,1),UP=new T.Vector3(0,1,0);

  class HazardField {
    constructor(world){
      this.world=world;this.root=new T.Group();world.root.add(this.root);
      this.items=[];this.debris=[];this.impactTime=0;this.aiUses=0;
      this.fragmentGeometry=new T.BoxGeometry(.095,.035,.13);
      this.rayGeometry=new T.CylinderGeometry(1,1,1,12);
      this.rayMaterial=new T.MeshBasicMaterial({color:'#ff1a08',transparent:true,opacity:.98,blending:T.NormalBlending,depthWrite:false,toneMapped:false});
      this.glowMaterial=new T.MeshBasicMaterial({color:'#ff1600',transparent:true,opacity:.4,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
      this.edgeMaterial=new T.LineBasicMaterial({color:'#ff2412',transparent:true,opacity:.85,blending:T.NormalBlending,depthWrite:false,toneMapped:false});
      this.lensMaterial=new T.MeshBasicMaterial({color:'#ff1608',transparent:true,opacity:.38,side:T.DoubleSide,depthWrite:false,toneMapped:false});
      const stops=COURSE.gateStops.flatMap((level,stage)=>level.map(stop=>stage*COURSE.levelLength+stop));
      for(let section=1;section<=stops.length;section++){
        const start=stops[section-1]+COURSE.gateClearance,end=stops[section]??COURSE.climbStart;
        for(let order=0;order<section;order++)this.addScanner(section,start,end,order);
      }
      const template=document.getElementById('detector-template');
      template.addEventListener('model-loaded',()=>this.setupDetector(),{once:true});
      template.addEventListener('model-error',()=>document.dispatchEvent(new CustomEvent('runner-error')),{once:true});
      if(template.getObject3D('mesh'))this.setupDetector();
      this.reset();
    }
    mesh(geometry,material,parent=this.root){const mesh=new T.Mesh(geometry,material);parent.add(mesh);return mesh;}
    scanMaterial(floor=false){
      return new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.NormalBlending,toneMapped:false,
        uniforms:{uTime:{value:0},uStrength:{value:0},uFloor:{value:floor?1:0}},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
          varying vec2 vUv;uniform float uTime;uniform float uStrength;uniform float uFloor;
          void main(){
            float alpha;float shimmer=.88+.12*sin(uTime*3.);
            if(uFloor>.5){
              float radius=length((vUv-.5)*2.);if(radius>1.)discard;
              float rim=smoothstep(.79,.94,radius)*(1.-smoothstep(.94,1.,radius));
              float line=pow(max(0.,cos(vUv.y*75.-uTime*4.)),18.);
              alpha=(.14+.66*rim+.22*line)*(1.-smoothstep(.97,1.,radius));
            }else{
              float pulse=pow(max(0.,sin(vUv.y*25.-uTime*5.)),14.);
              float ribs=pow(.5+.5*cos(vUv.x*75.4),20.);
              alpha=(.14+.12*pow(1.-vUv.y,2.)+.13*pulse+.065*ribs);
            }
            gl_FragColor=vec4(1.,.025,.005,alpha*shimmer*uStrength);
          }`,
      });
    }
    addScanner(section,start,end,order){
      const distance=start+(end-start)*(order+1)/(section+1),mount=this.mountType(section,order),side=mount==='left'?-1:mount==='right'?1:0;
      const root=new T.Group();root.position.set(side*3.55,0,-distance);root.visible=false;this.root.add(root);
      const height=mount==='overhead'?4.65:2.45;
      const projector=new T.Group();projector.position.y=height;root.add(projector);
      const lens=this.mesh(new T.PlaneGeometry(1,1),this.lensMaterial,projector);lens.position.z=APERTURE.z-.003;lens.scale.set(APERTURE.x*2,APERTURE.y*2,1);
      const geometry=new T.BufferGeometry(),positions=new Float32Array(SEGMENTS*18),uvs=new Float32Array(SEGMENTS*12);
      for(let i=0;i<SEGMENTS;i++)uvs.set([i/SEGMENTS,0,i/SEGMENTS,1,(i+1)/SEGMENTS,1,i/SEGMENTS,0,(i+1)/SEGMENTS,1,(i+1)/SEGMENTS,0],i*12);
      geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
      geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));
      const volume=this.mesh(geometry,this.scanMaterial(),root);volume.frustumCulled=false;volume.renderOrder=1;
      const footprint=this.mesh(new T.CircleGeometry(1,64),this.scanMaterial(true),root);
      footprint.rotation.x=-Math.PI/2;footprint.scale.set(SCAN_RANGE.x,SCAN_RANGE.z,1);footprint.renderOrder=2;
      const ray=this.mesh(this.rayGeometry,this.rayMaterial,root),glow=this.mesh(this.rayGeometry,this.glowMaterial,root);
      const edgeGeometry=new T.BufferGeometry();edgeGeometry.setAttribute('position',new T.BufferAttribute(new Float32Array(24),3).setUsage(T.DynamicDrawUsage));
      const edges=new T.LineSegments(edgeGeometry,this.edgeMaterial);edges.frustumCulled=false;root.add(edges);
      const item={type:'scan',section,start,end,order,distance,mount,side,root,projector,lens,volume,footprint,ray,glow,edges,
        phase:section*1.37+order*2.1,direction:(section+order)%2?1:-1,speed:.62+section*.031+order*.11,
        pattern:(section+order)%3,hit:false,unlocked:false,wake:0,scanX:0,scanZ:-distance,beamOrigin:new T.Vector3(),tip:new T.Vector3(),sourceRadiusX:0,sourceRadiusZ:0};
      this.items.push(item);this.updateScanner(item,0);
    }
    mountType(section,order){return ['left','overhead','right'][(section+order)%3];}
    scannerFace(bounds,size){
      // Yellow label texels place the broad SCANNER face at negative X,
      // with its surface normal pointing along the source model's positive Y.
      return new T.Vector3(bounds.min.x+size.x*.265,bounds.min.y+size.y*.96,bounds.min.z+size.z*.4);
    }
    setupDetector(){
      if(this.modelReady)return;
      const source=document.getElementById('detector-template').getObject3D('mesh');if(!source)return;
      const bounds=new T.Box3().setFromObject(source),size=bounds.getSize(new T.Vector3()),face=this.scannerFace(bounds,size);
      const scale=1.35*MODEL_SCALE/Math.max(size.x,size.y,size.z);
      this.items.forEach(item=>{
        const body=source.clone(true);body.scale.setScalar(scale);body.position.copy(face).multiplyScalar(-scale);
        body.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
        const model=new T.Group();model.rotation.x=Math.PI/2;model.position.z=APERTURE.z-.015;model.add(body);
        item.projector.add(model);item.model=model;
      });
      this.modelReady=true;document.dispatchEvent(new CustomEvent('detector-ready'));
    }
    scanTarget(item,time){
      const angle=time*item.speed*item.direction*(1+Math.max(0,this.aiUses-1)*.1)+item.phase;
      return {x:2.2*Math.sin(angle),z:item.pattern===0?0:item.pattern===1?.95*Math.sin(angle*.73+.4):1.2*Math.cos(angle*.85)};
    }
    updateScanner(item,time){
      const target=this.scanTarget(item,time),end=new T.Vector3(target.x-item.root.position.x,FLOOR,target.z);
      const direction=end.clone().sub(item.projector.position).normalize();
      item.projector.quaternion.setFromUnitVectors(FORWARD,direction);
      const tip=item.tip.set(0,0,APERTURE.z).applyQuaternion(item.projector.quaternion).add(item.projector.position);
      const right=new T.Vector3(APERTURE.x,0,0).applyQuaternion(item.projector.quaternion),up=new T.Vector3(0,APERTURE.y,0).applyQuaternion(item.projector.quaternion);
      item.sourceRadiusX=Math.hypot(right.x,up.x);item.sourceRadiusZ=Math.hypot(right.z,up.z);
      item.beamOrigin.copy(tip).add(item.root.position);item.scanX=target.x;item.scanZ=-item.distance+target.z;
      const positions=item.volume.geometry.attributes.position.array;
      for(let i=0;i<SEGMENTS;i++){
        const a=i/SEGMENTS*Math.PI*2,b=(i+1)/SEGMENTS*Math.PI*2;
        const nearA=tip.clone().addScaledVector(right,Math.cos(a)).addScaledVector(up,Math.sin(a));
        const nearB=tip.clone().addScaledVector(right,Math.cos(b)).addScaledVector(up,Math.sin(b));
        const farA=[end.x+Math.cos(a)*SCAN_RANGE.x,FLOOR,end.z+Math.sin(a)*SCAN_RANGE.z],farB=[end.x+Math.cos(b)*SCAN_RANGE.x,FLOOR,end.z+Math.sin(b)*SCAN_RANGE.z];
        positions.set([nearA.x,nearA.y,nearA.z,...farA,...farB,nearA.x,nearA.y,nearA.z,...farB,nearB.x,nearB.y,nearB.z],i*18);
      }
      item.volume.geometry.attributes.position.needsUpdate=true;
      const line=end.clone().sub(tip),length=line.length();
      for(const [mesh,radius] of [[item.ray,.022],[item.glow,.09]]){
        mesh.position.copy(tip).addScaledVector(line,.5);mesh.quaternion.setFromUnitVectors(UP,line.clone().normalize());mesh.scale.set(radius,length,radius);
      }
      const edges=item.edges.geometry.attributes.position.array;
      for(let i=0;i<4;i++){
        const angle=i*Math.PI/2,origin=tip.clone().addScaledVector(right,Math.cos(angle)).addScaledVector(up,Math.sin(angle));
        edges.set([origin.x,origin.y,origin.z,end.x+Math.cos(angle)*SCAN_RANGE.x,FLOOR,end.z+Math.sin(angle)*SCAN_RANGE.z],i*6);
      }
      item.edges.geometry.attributes.position.needsUpdate=true;item.footprint.position.copy(end);
      const strength=item.wake*(item.hit?.4:1);
      for(const mesh of [item.volume,item.footprint]){mesh.material.uniforms.uTime.value=time;mesh.material.uniforms.uStrength.value=strength;}
      const pulse=1+Math.sin(time*3+item.phase)*.04;item.lens.scale.set(APERTURE.x*2*pulse,APERTURE.y*2*pulse,1);
    }
    activateFrom(section,uses){
      this.aiUses=uses;
      for(const item of this.items)if(item.section>=section&&item.order<uses)item.unlocked=true;
    }
    reset(){
      this.aiUses=0;this.impactTime=0;this.root.visible=false;
      this.items.forEach(item=>{item.hit=false;item.unlocked=false;item.wake=0;item.root.visible=false;this.updateScanner(item,0);});
      this.debris.forEach(part=>this.removeDebris(part));this.debris=[];
      this.world.modelEl.object3D.visible=true;
    }
    isLive(item){return this.modelReady&&this.root.visible&&this.aiUses>0&&this.items.includes(item)&&item.unlocked&&item.root.visible&&item.wake>=1;}
    touches(item,player){
      if(!this.isLive(item))return false;
      // Horizontal slices through the same slanted cone used by the shader mesh.
      // The small margin represents the character's body radius.
      const origin=item.beamOrigin;
      for(const height of [.2,.6,1,1.4,1.8]){
        const y=player.y+height;if(y<FLOOR||y>origin.y)continue;
        const t=(origin.y-y)/(origin.y-FLOOR),x=origin.x+(item.scanX-origin.x)*t,z=origin.z+(item.scanZ-origin.z)*t;
        const dx=(player.x-x)/((1-t)*item.sourceRadiusX+SCAN_RANGE.x*t+.22),dz=(player.z-z)/((1-t)*item.sourceRadiusZ+SCAN_RANGE.z*t+.22);
        if(dx*dx+dz*dz<=1)return true;
      }
      return false;
    }
    fragment(position,velocity,color,kind,life){
      const material=new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}),mesh=this.mesh(this.fragmentGeometry,material);
      mesh.position.copy(position);const size=.65+Math.random()*.85;mesh.scale.setScalar(size);
      this.debris.push({mesh,materials:[material],velocity,age:0,life,kind,size});
    }
    removeDebris(part){this.root.remove(part.mesh);part.materials.forEach(material=>material.dispose());}
    evaporate(amount){
      if(!amount)return;
      const origin=this.world.player.position.clone().add(new T.Vector3(0,1.15,.4));
      for(let i=0;i<Math.min(30,amount*2);i++){
        const point=origin.clone().add(new T.Vector3((Math.random()-.5)*.4,Math.random()*.45,(Math.random()-.5)*.25));
        this.fragment(point,new T.Vector3((Math.random()-.5)*1.5,1.4+Math.random()*1.3,(Math.random()-.5)*1.3),i%2?'#c49aff':'#fffaff','vapor',.65);
      }
    }
    update(dt,time,game){
      const fieldVisible=this.modelReady&&this.aiUses>0&&game&&!['loading','menu','climbing','ending','result'].includes(game.state);
      this.root.visible=Boolean(fieldVisible||this.debris.length);
      for(const item of this.items){
        const show=fieldVisible&&item.unlocked&&game.distance>=item.start&&game.distance<item.end;
        item.root.visible=Boolean(show);if(!show)continue;
        item.wake=Math.min(1,item.wake+dt/.5);this.updateScanner(item,time);
        if(['running','finalrun'].includes(game.state)&&!game.gatePassing&&!item.hit&&this.touches(item,this.world.player.position)){
          if(game.hitObstacle(item))break;
        }
      }
      for(let i=this.debris.length-1;i>=0;i--){
        const part=this.debris[i];part.age+=dt;const t=Math.min(1,part.age/part.life);
        part.velocity.y+=dt*(part.kind==='vapor'?.6:-7.5);part.mesh.position.addScaledVector(part.velocity,dt);
        part.mesh.rotation.x+=dt*5;part.mesh.rotation.z+=dt*3;
        part.materials[0].opacity=1-t;part.mesh.scale.setScalar(part.size*(1-.8*t));
        if(t>=1){this.removeDebris(part);this.debris.splice(i,1);}
      }
      this.impactTime=Math.max(0,this.impactTime-dt);
      if(game){const blinking=game.clock<game.invulnerableUntil&&['running','finalrun'].includes(game.state);this.world.modelEl.object3D.visible=!blinking||Math.floor(game.clock*12)%2===0;}
    }
  }
  window.HazardField=HazardField;
})();
