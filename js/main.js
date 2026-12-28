import * as THREE from 'three';

const $ = id => document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
const choice=a=>a[Math.floor(Math.random()*a.length)];
let seed=20261228; const srand=(a=1,b)=>{seed=(seed*1664525+1013904223)>>>0;const v=seed/4294967296;return b===undefined?v*a:a+v*(b-a)};
const schoice=a=>a[Math.floor(srand(a.length))];

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x8fc3e8);
scene.fog=new THREE.Fog(0xa8cbe4,180,760);
const camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.08,1200);
scene.add(camera);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.08;
$('game').appendChild(renderer.domElement);

const hemi=new THREE.HemisphereLight(0xcfe8ff,0x6b6252,1.65); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff2d5,3.2);
sun.castShadow=true; sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-150;sun.shadow.camera.right=150;sun.shadow.camera.top=150;sun.shadow.camera.bottom=-150;
sun.shadow.camera.near=10;sun.shadow.camera.far=420;sun.shadow.bias=-0.0004;
scene.add(sun,sun.target);

function canvasTex(w,h,draw,rx=1,ry=1){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;
}
function noise(ctx,w,h,n,alpha){for(let i=0;i<n;i++){ctx.fillStyle=`rgba(${srand(255)|0},${srand(255)|0},${srand(255)|0},${alpha})`;ctx.fillRect(srand(w),srand(h),srand(1,3),srand(1,3));}}
const asphaltTex=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#34383d';x.fillRect(0,0,w,h);noise(x,w,h,7000,.09);
  x.fillStyle='rgba(255,255,255,.92)';x.fillRect(124,8,8,92);x.fillRect(124,156,8,92);
  x.fillStyle='rgba(255,255,255,.55)';x.fillRect(8,0,4,h);x.fillRect(244,0,4,h);},1,36);
const groundTex=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#8d8a7d';x.fillRect(0,0,w,h);noise(x,w,h,5000,.08);
  x.strokeStyle='rgba(70,70,65,.35)';for(let i=0;i<=4;i++){x.beginPath();x.moveTo(i*64,0);x.lineTo(i*64,h);x.stroke();x.beginPath();x.moveTo(0,i*64);x.lineTo(w,i*64);x.stroke();}},90,90);
const concreteTex=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#a9aaa4';x.fillRect(0,0,w,h);noise(x,w,h,3500,.07);
  x.strokeStyle='rgba(80,82,80,.45)';x.strokeRect(2,2,w-4,h-4);},8,8);
const waterTex=canvasTex(256,256,(x,w,h)=>{const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'#1d6f91');g.addColorStop(.5,'#2f91ad');g.addColorStop(1,'#175d82');x.fillStyle=g;x.fillRect(0,0,w,h);
  x.strokeStyle='rgba(255,255,255,.28)';for(let i=0;i<55;i++){x.beginPath();const y=srand(h);x.moveTo(srand(w),y);x.lineTo(srand(w),y+srand(-4,4));x.stroke();}},3,40);
function buildingTex(base,windowColor){
  return canvasTex(256,512,(x,w,h)=>{x.fillStyle=base;x.fillRect(0,0,w,h);noise(x,w,h,2600,.05);
    for(let fy=18;fy<h-28;fy+=42){for(let fx=16;fx<w-28;fx+=38){
      const lit=srand()<.18;x.fillStyle=lit?'#ffe8a3':windowColor;x.fillRect(fx,fy,25,28);
      const g=x.createLinearGradient(fx,fy,fx+25,fy+28);g.addColorStop(0,'rgba(255,255,255,.42)');g.addColorStop(.45,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(fx,fy,25,28);
      x.strokeStyle='rgba(35,40,45,.55)';x.strokeRect(fx,fy,25,28);
    }}
    x.fillStyle='rgba(0,0,0,.16)';x.fillRect(0,h-18,w,18);});
}
const buildingMats=[
  ['#b8aa98','#33485c'],['#8fa3ad','#263b4d'],['#c7b8a4','#40566b'],['#7f8b94','#22384c'],
  ['#d0c3ae','#4a6074'],['#9b7f72','#2d4257'],['#aeb8ba','#31536e'],['#c9a58c','#3a4f63']
].map(([b,w])=>new THREE.MeshStandardMaterial({map:buildingTex(b,w),roughness:.82,metalness:.04}));
const roofMat=new THREE.MeshStandardMaterial({color:0x555b60,roughness:.95});
const roadMat=new THREE.MeshStandardMaterial({map:asphaltTex,roughness:.96});
const groundMat=new THREE.MeshStandardMaterial({map:groundTex,roughness:1});
const concreteMat=new THREE.MeshStandardMaterial({map:concreteTex,roughness:.95});
const steelMat=new THREE.MeshStandardMaterial({color:0x707982,roughness:.45,metalness:.65});
const darkMat=new THREE.MeshStandardMaterial({color:0x20242a,roughness:.65,metalness:.25});
const glassMat=new THREE.MeshStandardMaterial({color:0x18384e,roughness:.12,metalness:.55});
const whiteMat=new THREE.MeshStandardMaterial({color:0xf4f4ef,roughness:.55});

const WORLD=455, ROADS=[-360,-270,-180,-90,0,90,180,270,360];
const colliders=[], shootables=[];
function box(w,h,d,mat,x=0,y=0,z=0,parent=scene,shadow=true){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);
  m.castShadow=shadow;m.receiveShadow=true;parent.add(m);return m;
}
function cyl(rt,rb,h,mat,x=0,y=0,z=0,parent=scene,seg=14){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat);m.position.set(x,y,z);
  m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}

// Sky clouds
{
  const cloudTex=canvasTex(256,128,(x,w,h)=>{x.clearRect(0,0,w,h);for(let i=0;i<34;i++){const g=x.createRadialGradient(srand(35,220),srand(45,88),2,srand(35,220),srand(45,88),srand(22,58));g.addColorStop(0,'rgba(255,255,255,.82)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,w,h);}});
  const cm=new THREE.SpriteMaterial({map:cloudTex,transparent:true,depthWrite:false,opacity:.9});
  for(let i=0;i<34;i++){const s=new THREE.Sprite(cm);s.position.set(srand(-700,700),srand(150,250),srand(-700,700));s.scale.set(srand(130,280),srand(38,75),1);scene.add(s);}
}

// Ground, roads, river
{
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(1100,1100),groundMat);
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  for(const r of ROADS){
    const v=new THREE.Mesh(new THREE.PlaneGeometry(23,930),roadMat);v.rotation.x=-Math.PI/2;v.position.set(r,.025,0);v.receiveShadow=true;scene.add(v);
    const hz=new THREE.Mesh(new THREE.PlaneGeometry(930,23),roadMat);hz.rotation.x=-Math.PI/2;hz.rotation.z=Math.PI/2;hz.position.set(0,.03,r);hz.receiveShadow=true;scene.add(hz);
  }
  const water=new THREE.Mesh(new THREE.PlaneGeometry(72,960),new THREE.MeshStandardMaterial({map:waterTex,roughness:.18,metalness:.25,transparent:true,opacity:.94}));
  water.rotation.x=-Math.PI/2;water.position.set(292,-.45,0);water.receiveShadow=true;scene.add(water);window.__water=water;
  // canal walls and bridges
  box(3,1.2,960,concreteMat,254,.25,0);box(3,1.2,960,concreteMat,330,.25,0);
  for(const r of ROADS){
    box(82,.55,25,concreteMat,292,.28,r);
    box(82,1,0.7,steelMat,292,1.05,r-12);box(82,1,0.7,steelMat,292,1.05,r+12);
  }
}

// Buildings and fictional signs
const signWords=['たこ焼き','うどん','カラオケ','なにわホテル','商店街','薬局','焼肉','カフェ','本屋','ゲーム','居酒屋','パン屋'];
function signTexture(word,color){
  return canvasTex(256,128,(x,w,h)=>{x.fillStyle=color;x.fillRect(0,0,w,h);x.strokeStyle='#fff';x.lineWidth=7;x.strokeRect(8,8,w-16,h-16);
    x.fillStyle='#fff';x.font='900 48px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(word,w/2,h/2);});
}
const signMats=signWords.map((w,i)=>new THREE.MeshBasicMaterial({map:signTexture(w,['#c62828','#1565c0','#ef6c00','#00897b','#6a1b9a','#ad1457'][i%6])}));
function addBuilding(x,z,w,d,h){
  const mats=[schoice(buildingMats),schoice(buildingMats),roofMat,roofMat,schoice(buildingMats),schoice(buildingMats)];
  const b=box(w,h,d,mats,x,h/2+.18,z);b.userData.kind='building';shootables.push(b);
  colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
  if(srand()<.42){
    const side=srand()<.5?1:-1;
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(17,w*.78),5.2),schoice(signMats));
    sign.position.set(x,srand(5,Math.max(6,h*.55)),z+side*(d/2+.08));if(side<0)sign.rotation.y=Math.PI;scene.add(sign);
  }
  if(h>42&&srand()<.5)box(w*.42,2.2,d*.42,concreteMat,x+srand(-w/5,w/5),h+1.25,z+srand(-d/5,d/5));
  return b;
}
{
  const centers=[];for(let i=0;i<ROADS.length-1;i++)centers.push((ROADS[i]+ROADS[i+1])/2);
  for(const cx of centers)for(const cz of centers){
    if(cx>225&&cx<360)continue; // river blocks
    const plaza=srand()<.07;
    box(66,.36,66,plaza?new THREE.MeshStandardMaterial({color:0x7da05e,roughness:1}):concreteMat,cx,.18,cz,scene,false);
    if(plaza)continue;
    const downtown=Math.hypot(cx,cz)<230;
    const count=downtown?(srand()<.55?2:1):(srand()<.35?4:2);
    if(count===1)addBuilding(cx,cz,srand(34,48),srand(34,48),downtown?srand(45,105):srand(18,48));
    else if(count===2){addBuilding(cx-17,cz,srand(24,30),srand(38,52),downtown?srand(38,92):srand(14,42));addBuilding(cx+17,cz,srand(24,30),srand(38,52),downtown?srand(35,88):srand(14,42));}
    else for(const ox of[-17,17])for(const oz of[-17,17])addBuilding(cx+ox,cz+oz,srand(23,29),srand(23,29),srand(10,34));
  }
  // Bay / park edge to the west and south
  const bay=new THREE.Mesh(new THREE.PlaneGeometry(260,1000),new THREE.MeshStandardMaterial({map:waterTex,roughness:.2,metalness:.2}));
  bay.rotation.x=-Math.PI/2;bay.position.set(-590,-.4,0);scene.add(bay);
  box(18,1,960,concreteMat,-462,.25,0);
}

// Landmarks: fictional tower, castle-like keep, ferris wheel
let ferris;
{
  const tower=new THREE.Group();tower.position.set(-45,0,45);scene.add(tower);
  const red=new THREE.MeshStandardMaterial({color:0xb7372e,roughness:.5,metalness:.35});
  cyl(3.2,7,92,red,0,46,0,tower,10);cyl(8,8,7,whiteMat,0,72,0,tower,18);cyl(.25,1.1,28,steelMat,0,105,0,tower,8);
  colliders.push({minX:-53,maxX:-37,minZ:37,maxZ:53});
  const keep=new THREE.Group();keep.position.set(-315,0,-315);scene.add(keep);
  box(58,10,58,new THREE.MeshStandardMaterial({color:0x6f7d62,roughness:1}),0,5,0,keep);
  box(34,18,30,whiteMat,0,19,0,keep);box(27,15,24,whiteMat,0,35,0,keep);
  const roofMat2=new THREE.MeshStandardMaterial({color:0x245b63,roughness:.65});
  const roof=new THREE.Mesh(new THREE.ConeGeometry(24,11,4),roofMat2);roof.position.y=48;roof.rotation.y=Math.PI/4;roof.castShadow=true;keep.add(roof);
  colliders.push({minX:-346,maxX:-284,minZ:-346,maxZ:-284});
  ferris=new THREE.Group();ferris.position.set(405,38,-255);ferris.rotation.y=Math.PI/2;scene.add(ferris);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(34,1.1,8,48),steelMat);rim.castShadow=true;ferris.add(rim);
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;const spoke=box(.45,66,.45,steelMat,0,0,0,ferris);spoke.rotation.z=a;
    const cab=box(5,5,5,new THREE.MeshStandardMaterial({color:schoice([0xe53935,0x1e88e5,0xfdd835,0x43a047]),roughness:.5}),Math.cos(a)*34,Math.sin(a)*34,0,ferris);}
  cyl(1,1.6,42,steelMat,392,20,-255);cyl(1,1.6,42,steelMat,418,20,-255);
}

// Trees and street lights (instanced)
{
  const spots=[];
  for(const r of ROADS)for(let p=-430;p<=430;p+=36){if(srand()<.72)spots.push([r+14.5,p+srand(-5,5)]);if(srand()<.5)spots.push([p+srand(-5,5),r-14.5]);}
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.34,3.4,7),new THREE.MeshStandardMaterial({color:0x5b4632,roughness:1}),spots.length);
  const leaf=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.25,1),new THREE.MeshStandardMaterial({color:0x3f7d3a,roughness:1,flatShading:true}),spots.length);
  const pole=new THREE.InstancedMesh(new THREE.CylinderGeometry(.11,.15,6.4,7),steelMat,spots.length);
  const lamp=new THREE.InstancedMesh(new THREE.SphereGeometry(.34,10,8),new THREE.MeshBasicMaterial({color:0xfff3b0}),spots.length);
  const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),v=new THREE.Vector3();
  spots.forEach(([x,z],i)=>{const sc=srand(.8,1.35);
    m.compose(v.set(x,1.7*sc,z),q,s.set(sc,sc,sc));trunk.setMatrixAt(i,m);
    m.compose(v.set(x,4.7*sc,z),q,s.set(sc,srand(.85,1.25),sc));leaf.setMatrixAt(i,m);
    m.compose(v.set(x+2.2,3.2,z+1.4),q,s.set(1,1,1));pole.setMatrixAt(i,m);
    m.compose(v.set(x+2.2,6.45,z+1.4),q,s.set(1,1,1));lamp.setMatrixAt(i,m);});
  trunk.castShadow=leaf.castShadow=true;scene.add(trunk,leaf,pole,lamp);
}

// Elevated expressway ring + south ramp
const EXP=330, EXP_H=9;
function expresswayDeck(w,d,x,z,y=EXP_H,rotY=0){
  const deck=box(w,.8,d,concreteMat,x,y-.4,z);deck.rotation.y=rotY;
  const road=new THREE.Mesh(new THREE.PlaneGeometry(w-2,d),roadMat);road.rotation.x=-Math.PI/2;road.rotation.z=rotY;road.position.set(x,y+.03,z);road.receiveShadow=true;scene.add(road);
  return deck;
}
{
  expresswayDeck(678,19,0,-EXP);expresswayDeck(678,19,0,EXP);
  const e1=expresswayDeck(19,678,-EXP,0);const e2=expresswayDeck(19,678,EXP,0);
  for(const side of[-1,1]){
    box(678,1.15,.65,steelMat,0,EXP_H+.55,side*EXP-9.2);box(678,1.15,.65,steelMat,0,EXP_H+.55,side*EXP+9.2);
    box(.65,1.15,678,steelMat,side*EXP-9.2,EXP_H+.55,0);box(.65,1.15,678,steelMat,side*EXP+9.2,EXP_H+.55,0);
  }
  for(let p=-330;p<=330;p+=55){
    cyl(1.5,1.9,EXP_H,concreteMat,p,EXP_H/2,-EXP);cyl(1.5,1.9,EXP_H,concreteMat,p,EXP_H/2,EXP);
    cyl(1.5,1.9,EXP_H,concreteMat,-EXP,EXP_H/2,p);cyl(1.5,1.9,EXP_H,concreteMat,EXP,EXP_H/2,p);
  }
  // Ramp: x 104..126, z 330..448, descending south
  const rampLen=126, ramp=box(20,.8,rampLen,concreteMat,115,EXP_H/2-.3,389);
  ramp.rotation.x=Math.atan2(EXP_H,118);
  const rampRoad=new THREE.Mesh(new THREE.PlaneGeometry(18,rampLen),roadMat);
  rampRoad.rotation.x=-Math.PI/2+Math.atan2(EXP_H,118);rampRoad.position.set(115,EXP_H/2+.18,389);rampRoad.receiveShadow=true;scene.add(rampRoad);
  for(let i=0;i<5;i++){const z=350+i*22;cyl(1.3,1.7,Math.max(1,(448-z)/118*EXP_H),concreteMat,115,Math.max(.5,(448-z)/118*EXP_H/2),z);}
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(22,6),new THREE.MeshBasicMaterial({map:signTexture('高速入口','#1565c0')}));
  sign.position.set(115,8,452);sign.rotation.y=Math.PI;scene.add(sign);
}
function onRamp(x,z){return x>103&&x<127&&z>=326&&z<=450;}
function rampHeight(z){return clamp((448-z)/118,0,1)*EXP_H;}
function onExpressway(x,z){
  const ax=Math.abs(x),az=Math.abs(z);
  return (az>320&&az<340&&ax<340)||(ax>320&&ax<340&&az<340);
}

// Cars
const cars=[];
const carColors=[0xd7dde2,0x263238,0xb71c1c,0x1565c0,0xf9a825,0x2e7d32,0x6a1b9a,0xeceff1,0x455a64,0xef6c00];
function makeCar(x,z,angle,opts={}){
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=angle;scene.add(g);
  const police=!!opts.police;
  const paint=new THREE.MeshStandardMaterial({color:police?0xf5f5f5:(opts.color??choice(carColors)),roughness:.28,metalness:.55});
  const body=box(2.05,.62,4.65,paint,0,.62,0,g);body.userData.kind='car';
  box(1.9,.34,1.15,paint,0,.48,1.95,g);box(1.9,.3,.9,paint,0,.5,-2.05,g);
  const cabin=box(1.78,.68,2.25,glassMat,0,1.18,-.18,g);cabin.userData.kind='car';
  box(1.86,.13,2.35,paint,0,1.56,-.18,g);
  if(police){box(2.08,.34,2.2,darkMat,0,.66,-.1,g);box(1.5,.18,.55,darkMat,0,1.72,-.15,g);}
  const wheelGeo=new THREE.CylinderGeometry(.39,.39,.3,18);
  const wheels=[];
  for(const [wx,wz] of[[-.96,1.48],[.96,1.48],[-.96,-1.48],[.96,-1.48]]){
    const w=new THREE.Mesh(wheelGeo,darkMat);w.rotation.z=Math.PI/2;w.position.set(wx,.39,wz);w.castShadow=true;g.add(w);wheels.push(w);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.32,12),steelMat);hub.rotation.z=Math.PI/2;hub.position.copy(w.position);g.add(hub);
  }
  const lightMat=new THREE.MeshBasicMaterial({color:0xfff6c9}),tailMat=new THREE.MeshBasicMaterial({color:0xd81f26});
  box(.48,.18,.08,lightMat,-.65,.68,2.36,g,false);box(.48,.18,.08,lightMat,.65,.68,2.36,g,false);
  box(.48,.16,.08,tailMat,-.65,.7,-2.36,g,false);box(.48,.16,.08,tailMat,.65,.7,-2.36,g,false);
  let beacon=null;
  if(police){beacon=new THREE.PointLight(0xff2222,0,28);beacon.position.set(0,2.1,0);g.add(beacon);
    box(.62,.2,.42,new THREE.MeshBasicMaterial({color:0xff2222}),-.42,1.9,-.15,g,false);
    box(.62,.2,.42,new THREE.MeshBasicMaterial({color:0x2266ff}),.42,1.9,-.15,g,false);}
  const car={group:g,angle,speed:0,ai:opts.ai!==false,police,wheels,beacon,health:100,axis:opts.axis||'z',dir:opts.dir||1,elevated:false,dead:false,smoke:0};
  body.userData.car=car;cabin.userData.car=car;shootables.push(body,cabin);cars.push(car);return car;
}
function spawnTraffic(){
  for(let i=0;i<34;i++){
    const vertical=Math.random()<.5,road=choice(ROADS),dir=Math.random()<.5?1:-1;
    const lane=dir>0?5.2:-5.2,p=rand(-420,420);
    if(vertical)makeCar(road+lane,p,dir>0?0:Math.PI,{axis:'z',dir});
    else makeCar(p,road-lane,dir>0?Math.PI/2:-Math.PI/2,{axis:'x',dir});
  }
  makeCar(7,18,0,{ai:false,color:0xc62828});
  makeCar(-7,-24,Math.PI,{ai:false,color:0x1565c0});
  makeCar(97,42,0,{ai:false,color:0xf9a825});
}
spawnTraffic();

// Pedestrians
const peds=[];
const skinMats=[0xf0c8a0,0xd9a066,0xb9784f].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.75}));
const clothes=[0x315a8c,0xb03a48,0x3d7a52,0xe0a526,0x6b4c9a,0xd8d8d8,0x2b2f36,0xd97b29].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.9}));
function makePed(x,z){
  const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
  const shirt=choice(clothes),pants=choice(clothes),skin=choice(skinMats);
  const torso=box(.58,.78,.34,shirt,0,1.18,0,g);torso.userData.kind='ped';
  const head=new THREE.Mesh(new THREE.SphereGeometry(.24,18,14),skin);head.position.y=1.82;head.castShadow=true;head.userData.kind='ped';g.add(head);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.255,18,10,0,Math.PI*2,0,Math.PI*.48),new THREE.MeshStandardMaterial({color:choice([0x171717,0x3a281a,0x6b4a2a]),roughness:1}));
  hair.position.y=1.87;g.add(hair);
  const limbs={};
  for(const side of[-1,1]){
    const arm=new THREE.Group();arm.position.set(side*.36,1.48,0);g.add(arm);box(.17,.72,.2,shirt,0,-.32,0,arm);limbs[side<0?'armL':'armR']=arm;
    const leg=new THREE.Group();leg.position.set(side*.16,.82,0);g.add(leg);box(.22,.82,.25,pants,0,-.4,0,leg);box(.24,.12,.38,darkMat,0,-.82,.06,leg);limbs[side<0?'legL':'legR']=leg;
  }
  const ped={group:g,angle:rand(Math.PI*2),speed:rand(1.1,1.9),phase:rand(10),dead:false,flee:0,axis:Math.random()<.5?'x':'z',dir:Math.random()<.5?1:-1,limbs,fall:0};
  torso.userData.ped=ped;head.userData.ped=ped;shootables.push(torso,head);peds.push(ped);return ped;
}
for(let i=0;i<70;i++){
  const road=choice(ROADS),side=Math.random()<.5?-14.5:14.5,p=rand(-430,430);
  if(Math.random()<.5)makePed(road+side,p);else makePed(p,road+side);
}

// Player / game state
const player={
  pos:new THREE.Vector3(0,0,34),yaw:Math.PI,pitch:0,vy:0,onGround:true,elevated:false,
  health:100,wanted:0,money:0,mode:'walk',car:null,ammo:12,reloading:0,lastCrime:-99,busted:0,dead:false
};
let started=false,lastShot=0,recoil=0,bob=0,shake=0;
const keys={};let joy={x:0,y:0,active:false};let gas=false,brake=false;
let messageTimer=0;
function message(text,sec=2.2){$('message').textContent=text;$('message').style.opacity=1;messageTimer=sec;}
function addWanted(n=1){
  player.wanted=clamp(player.wanted+n,0,5);player.lastCrime=performance.now()/1000;
  if(player.wanted>0)message(`手配度 ${'★'.repeat(player.wanted)}`,1.6);
}
function damagePlayer(n,reason){
  if(player.dead)return;player.health-=n;shake=Math.min(1,shake+n/35);
  if(player.health<=0){player.health=0;endGame('倒れた',reason||'街の真ん中で力尽きた。');}
}

// Gun view model
const gun=new THREE.Group();camera.add(gun);gun.position.set(.34,-.34,-.72);gun.rotation.y=-.04;
{
  const gm=new THREE.MeshStandardMaterial({color:0x1d2126,roughness:.35,metalness:.7});
  box(.11,.16,.52,gm,0,0,-.12,gun);box(.09,.08,.34,gm,0,.1,-.24,gun);
  const grip=box(.1,.34,.14,gm,0,-.2,.08,gun);grip.rotation.x=.28;
  cyl(.035,.035,.16,gm,0,.035,-.45,gun,10).rotation.x=Math.PI/2;
  box(.025,.09,.025,gm,0,.18,-.38,gun);
}
const muzzle=new THREE.PointLight(0xffb84d,0,18);muzzle.position.set(.34,-.2,-1.25);camera.add(muzzle);

// Synthesized audio
let audioCtx=null,engineOsc=null,engineGain=null;
function initAudio(){
  if(audioCtx)return;try{audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    engineOsc=audioCtx.createOscillator();engineGain=audioCtx.createGain();engineOsc.type='sawtooth';engineGain.gain.value=0;
    const filter=audioCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;
    engineOsc.connect(filter).connect(engineGain).connect(audioCtx.destination);engineOsc.start();}catch(e){}
}
function beep(freq,dur,type='square',vol=.08,slide=0){
  if(!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=audioCtx.currentTime;
  o.type=type;o.frequency.setValueAtTime(freq,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g).connect(audioCtx.destination);o.start(t);o.stop(t+dur);
}
function noiseBurst(dur=.14,vol=.22,freq=1400){
  if(!audioCtx)return;const len=audioCtx.sampleRate*dur,buf=audioCtx.createBuffer(1,len,audioCtx.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
  const src=audioCtx.createBufferSource(),f=audioCtx.createBiquadFilter(),g=audioCtx.createGain();
  src.buffer=buf;f.type='lowpass';f.frequency.value=freq;g.gain.value=vol;src.connect(f).connect(g).connect(audioCtx.destination);src.start();
}

// Effects
const effects=[];
function tracer(from,to){
  const geo=new THREE.BufferGeometry().setFromPoints([from,to]);
  const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0xffe28a,transparent:true,opacity:.95}));
  scene.add(line);effects.push({obj:line,life:.07});
}
function puff(pos,color=0xcccccc,n=10,speed=2.4){
  for(let i=0;i<n;i++){
    const m=new THREE.Mesh(new THREE.SphereGeometry(rand(.05,.13),7,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.85}));
    m.position.copy(pos);scene.add(m);
    effects.push({obj:m,life:rand(.35,.75),vel:new THREE.Vector3(rand(-speed,speed),rand(.5,speed),rand(-speed,speed))});
  }
}
function killPed(ped,cause){
  if(ped.dead)return;ped.dead=true;ped.fall=0;player.money+=Math.floor(rand(300,1800));
  addWanted(1);message(cause==='car'?'人をひいた！警察が来る':'撃った！警察が来る');
  setTimeout(()=>{ // respawn elsewhere later, keep body visible for a while
    const road=choice(ROADS);ped.group.position.set(road+choice([-14.5,14.5]),0,rand(-420,420));
    ped.group.rotation.set(0,ped.angle,0);ped.dead=false;
  },45000);
}

// Collision / height helpers
function groundHeight(pos,currentY,elevated){
  if(onRamp(pos.x,pos.z)){
    const h=rampHeight(pos.z);
    if(elevated||Math.abs(currentY-h)<3.2)return h;
  }
  if(elevated&&onExpressway(pos.x,pos.z))return EXP_H;
  return 0;
}
function resolveCollisions(pos,radius,elevated){
  pos.x=clamp(pos.x,-WORLD,WORLD);pos.z=clamp(pos.z,-WORLD,WORLD);
  if(elevated){
    if(!(pos.z>320&&pos.x>100&&pos.x<130)){ // ramp opening
      if(Math.abs(pos.z)>=Math.abs(pos.x))pos.z=Math.sign(pos.z||1)*clamp(Math.abs(pos.z),322,338);
      else pos.x=Math.sign(pos.x||1)*clamp(Math.abs(pos.x),322,338);
    }
    return;
  }
  for(const c of colliders){
    const nx=clamp(pos.x,c.minX,c.maxX),nz=clamp(pos.z,c.minZ,c.maxZ);
    const dx=pos.x-nx,dz=pos.z-nz,d2=dx*dx+dz*dz;
    if(d2<radius*radius){
      if(d2>0.0001){const d=Math.sqrt(d2);pos.x=nx+dx/d*radius;pos.z=nz+dz/d*radius;}
      else{
        const left=Math.abs(pos.x-c.minX),right=Math.abs(c.maxX-pos.x),top=Math.abs(pos.z-c.minZ),bot=Math.abs(c.maxZ-pos.z);
        const m=Math.min(left,right,top,bot);
        if(m===left)pos.x=c.minX-radius;else if(m===right)pos.x=c.maxX+radius;else if(m===top)pos.z=c.minZ-radius;else pos.z=c.maxZ+radius;
      }
    }
  }
  // River: only cross on bridges (horizontal roads) or expressway
  if(pos.x>256&&pos.x<328&&!ROADS.some(r=>Math.abs(pos.z-r)<13)){
    pos.x=pos.x<292?256:328;
  }
}
function nearestCar(maxDist=4.5){
  let best=null,bd=maxDist;
  for(const car of cars){if(car.police)continue;const d=car.group.position.distanceTo(player.pos);if(d<bd){bd=d;best=car;}}
  return best;
}
function toggleCar(){
  if(player.dead)return;
  if(player.mode==='drive'&&player.car){
    const car=player.car;player.mode='walk';document.body.classList.remove('driving');
    const side=new THREE.Vector3(Math.cos(car.angle),0,-Math.sin(car.angle));
    player.pos.copy(car.group.position).addScaledVector(side,2.4);player.pos.y=car.group.position.y;
    player.elevated=car.elevated;player.car=null;car.ai=false;car.speed=0;
    $('btnEnter').textContent='乗る';message('車から降りた');beep(220,.08,'square',.05);
    return;
  }
  const car=nearestCar();
  if(!car){message('近くに乗れる車がない');return;}
  if(Math.abs(car.speed)>7){message('速すぎて乗れない。止まっている車へ');return;}
  player.mode='drive';player.car=car;car.ai=false;car.speed=0;document.body.classList.add('driving');
  player.yaw=car.angle+Math.PI;player.pitch=-.03;$('btnEnter').textContent='降りる';
  message('運転中：スティックで曲がる');beep(330,.09,'square',.06);
}
function reload(){
  if(player.mode!=='walk'||player.reloading>0||player.ammo===12)return;
  player.reloading=1.1;message('装填中…',1);beep(180,.12,'square',.05);
}
const raycaster=new THREE.Raycaster();
function shoot(now){
  if(!started||player.dead||player.mode!=='walk')return;
  if(now-lastShot<.19)return;
  if(player.reloading>0){message('装填中');return;}
  if(player.ammo<=0){message('弾がない。装填して');beep(900,.05,'square',.04);reload();return;}
  lastShot=now;player.ammo--;recoil=1;muzzle.intensity=26;noiseBurst(.13,.28,1800);beep(150,.1,'sawtooth',.12,-90);
  const dir=new THREE.Vector3();camera.getWorldDirection(dir);
  dir.x+=rand(-.006,.006);dir.y+=rand(-.006,.006);dir.normalize();
  raycaster.set(camera.position,dir);raycaster.far=260;
  const hits=raycaster.intersectObjects(shootables,false).filter(h=>{
    if(h.object.userData.kind==='ped'&&h.object.userData.ped.dead)return false;
    return h.distance>1.2;
  });
  const end=hits.length?hits[0].point:camera.position.clone().addScaledVector(dir,180);
  tracer(new THREE.Vector3(.25,-.18,-1).applyMatrix4(camera.matrixWorld),end);
  if(hits.length){
    const u=hits[0].object.userData;
    if(u.kind==='ped'){puff(end,0x9e2a2a,9,1.8);killPed(u.ped,'gun');}
    else if(u.kind==='car'){puff(end,0xffd27a,7,2);u.car.health-=18;addWanted(1);noiseBurst(.08,.12,900);
      if(u.car.health<=0&&!u.car.dead){u.car.dead=true;u.car.speed=0;puff(u.car.group.position.clone().add(new THREE.Vector3(0,1,0)),0x333333,28,3);noiseBurst(.5,.35,500);}}
    else puff(end,0xd8d2c4,6,1.4);
  }
  for(const ped of peds)if(!ped.dead&&ped.group.position.distanceTo(player.pos)<42){ped.flee=4;ped.angle=Math.atan2(ped.group.position.x-player.pos.x,ped.group.position.z-player.pos.z);}
  if(player.ammo===0)setTimeout(reload,250);
}
function endGame(title,text){
  if(player.dead)return;player.dead=true;$('endTitle').textContent=title;$('endText').textContent=text;$('end').classList.remove('hidden');
  if(engineGain)engineGain.gain.value=0;
}
function spawnPolice(){
  const wantedCars=cars.filter(c=>c.police&&!c.dead);
  const need=player.wanted===0?0:Math.min(6,player.wanted+1);
  while(wantedCars.length<need){
    const a=rand(Math.PI*2),dist=rand(75,115);
    const x=clamp(player.pos.x+Math.cos(a)*dist,-430,430),z=clamp(player.pos.z+Math.sin(a)*dist,-430,430);
    const road=ROADS.reduce((p,r)=>Math.abs(r-x)<Math.abs(p-x)?r:p,0);
    const car=makeCar(road+5,z,0,{police:true,ai:false});car.speed=8;wantedCars.push(car);
  }
  if(player.wanted===0)for(const c of cars.filter(c=>c.police)){scene.remove(c.group);c.dead=true;}
}

// Input
addEventListener('keydown',e=>{keys[e.code]=true;
  if(e.code==='KeyF')toggleCar();if(e.code==='KeyR')reload();
  if(e.code==='Space'){e.preventDefault();jump();}
});
addEventListener('keyup',e=>keys[e.code]=false);
function jump(){
  if(player.mode==='walk'&&player.onGround&&started){player.vy=5.4;player.onGround=false;}
}
let lookPointer=null,lastLook={x:0,y:0},firing=false;
renderer.domElement.addEventListener('pointerdown',e=>{
  if(!started)return;
  if(e.pointerType==='mouse'&&document.pointerLockElement!==renderer.domElement){renderer.domElement.requestPointerLock?.();}
  lookPointer=e.pointerId;lastLook={x:e.clientX,y:e.clientY};
  if(e.pointerType==='mouse')firing=true;
});
addEventListener('pointermove',e=>{
  if(document.pointerLockElement===renderer.domElement){
    player.yaw-=e.movementX*.0022;player.pitch=clamp(player.pitch-e.movementY*.0022,-1.25,1.25);return;
  }
  if(e.pointerId!==lookPointer)return;
  player.yaw-=(e.clientX-lastLook.x)*.0052;
  player.pitch=clamp(player.pitch-(e.clientY-lastLook.y)*.0045,-1.25,1.25);
  lastLook={x:e.clientX,y:e.clientY};
});
addEventListener('pointerup',e=>{if(e.pointerId===lookPointer)lookPointer=null;if(e.pointerType==='mouse')firing=false;});
addEventListener('pointercancel',()=>{lookPointer=null;firing=false;});
{
  const stick=$('stick'),knob=$('knob');let sid=null;
  const setKnob=(dx,dy)=>{knob.style.transform=`translate(${dx}px,${dy}px)`;};
  stick.addEventListener('pointerdown',e=>{sid=e.pointerId;stick.setPointerCapture(e.pointerId);move(e);});
  stick.addEventListener('pointermove',e=>{if(e.pointerId===sid)move(e);});
  const end=e=>{if(e.pointerId===sid){sid=null;joy.x=joy.y=0;setKnob(0,0);}};
  stick.addEventListener('pointerup',end);stick.addEventListener('pointercancel',end);
  function move(e){const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
    let dx=(e.clientX-cx)/(r.width/2),dy=(e.clientY-cy)/(r.height/2);
    const len=Math.hypot(dx,dy);if(len>1){dx/=len;dy/=len;}
    joy.x=dx;joy.y=dy;setKnob(dx*38,dy*38);}
}
function holdButton(id,on,off){
  const el=$(id);
  el.addEventListener('pointerdown',e=>{e.preventDefault();el.classList.add('on');on();});
  const end=e=>{el.classList.remove('on');off&&off();};
  el.addEventListener('pointerup',end);el.addEventListener('pointerleave',end);el.addEventListener('pointercancel',end);
}
holdButton('btnFire',()=>{firing=true;shoot(performance.now()/1000);},()=>firing=false);
holdButton('btnEnter',()=>toggleCar());
holdButton('btnJump',()=>jump());
holdButton('btnReload',()=>reload());
holdButton('btnGas',()=>gas=true,()=>gas=false);
holdButton('btnBrake',()=>brake=true,()=>brake=false);
$('startBtn').addEventListener('click',()=>{started=true;initAudio();audioCtx?.resume();$('start').style.display='none';message('左スティックで歩く。車に近づいて「乗る」',3.5);});
$('restartBtn').addEventListener('click',()=>location.reload());
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

// Updates
function updatePlayer(dt,now){
  if(player.reloading>0){player.reloading-=dt;if(player.reloading<=0){player.ammo=12;message('装填完了',.8);}}
  if(firing)shoot(now);
  const inputX=joy.x+((keys.KeyD?1:0)-(keys.KeyA?1:0));
  const inputY=joy.y+((keys.KeyS?1:0)-(keys.KeyW?1:0));
  if(player.mode==='walk'){
    const run=keys.ShiftLeft||keys.ShiftRight;
    const speed=run?8.2:5.1;
    const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
    const r=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));
    const move=new THREE.Vector3().addScaledVector(f,-inputY).addScaledVector(r,inputX);
    if(move.lengthSq()>1)move.normalize();
    player.pos.addScaledVector(move,speed*dt);
    bob+=move.length()*dt*(run?11:8);
    const gy=groundHeight(player.pos,player.pos.y,player.elevated);
    if(player.pos.y>gy+.02||!player.onGround){
      player.vy-=18*dt;player.pos.y+=player.vy*dt;
      if(player.pos.y<=gy){player.pos.y=gy;player.vy=0;player.onGround=true;player.elevated=gy>4;}
    }else{player.pos.y=gy;player.onGround=true;player.elevated=gy>4;}
    resolveCollisions(player.pos,.65,player.elevated&&onExpressway(player.pos.x,player.pos.z));
    for(const car of cars){
      const d=car.group.position.distanceTo(player.pos);
      if(d<2.3&&Math.abs(car.group.position.y-player.pos.y)<2){
        const away=player.pos.clone().sub(car.group.position);away.y=0;
        if(away.lengthSq()<.01)away.set(1,0,0);away.normalize();
        player.pos.addScaledVector(away,(2.3-d));
        if(Math.abs(car.speed)>8&&car.police)damagePlayer(9,'警察の車にはねられた。');
      }
    }
    gun.visible=true;
    camera.position.set(player.pos.x,player.pos.y+1.68+Math.sin(bob)*.035,player.pos.z);
  }else if(player.car){
    const car=player.car;
    const throttle=(gas||keys.KeyW?1:0)-(brake||keys.KeyS?1:0)-joy.y*.85;
    const steer=clamp(inputX,-1,1);
    if(!car.dead){
      car.speed+=throttle*(throttle>0?17:22)*dt;
      car.speed-=car.speed*.55*dt;
      if(keys.Space)car.speed-=car.speed*2.2*dt;
      car.speed=clamp(car.speed,-13,42);
      if(Math.abs(car.speed)>.4)car.angle+=steer*dt*clamp(Math.abs(car.speed)/9,.25,1.55)*Math.sign(car.speed);
    }else car.speed=0;
    const dir=new THREE.Vector3(Math.sin(car.angle),0,Math.cos(car.angle));
    car.group.position.addScaledVector(dir,car.speed*dt);
    const gy=groundHeight(car.group.position,car.group.position.y,car.elevated);
    car.group.position.y=lerp(car.group.position.y,gy,1-Math.pow(.001,dt));
    car.elevated=gy>4;
    const before=car.group.position.clone();
    resolveCollisions(car.group.position,1.55,car.elevated&&onExpressway(car.group.position.x,car.group.position.z));
    if(before.distanceTo(car.group.position)>.25&&Math.abs(car.speed)>7){
      damagePlayer(Math.abs(car.speed)*.12,'車が大破した。');puff(car.group.position.clone().add(new THREE.Vector3(0,.8,0)),0xdddddd,14,2.5);
      noiseBurst(.25,.25,650);car.speed*=-.22;car.health-=12;
    }
    car.group.rotation.y=car.angle;
    car.group.rotation.z=lerp(car.group.rotation.z,-steer*clamp(Math.abs(car.speed)/42,0,1)*.055,dt*6);
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/.39;
    player.pos.copy(car.group.position);player.elevated=car.elevated;
    player.yaw=lerp(player.yaw,car.angle+Math.PI,1-Math.pow(.0001,dt));
    // Keep yaw continuous near target
    while(player.yaw-(car.angle+Math.PI)>Math.PI)player.yaw-=Math.PI*2;
    while(player.yaw-(car.angle+Math.PI)<-Math.PI)player.yaw+=Math.PI*2;
    gun.visible=false;
    const eye=car.group.position.clone().addScaledVector(dir,-.25);eye.y+=1.42;
    camera.position.copy(eye);
    if(engineOsc){engineOsc.frequency.value=55+Math.abs(car.speed)*4.2;engineGain.gain.value=.018+Math.abs(car.speed)*.0012;}
  }
  if(player.mode==='walk'&&engineGain)engineGain.gain.value=0;
  recoil=Math.max(0,recoil-dt*7);muzzle.intensity=Math.max(0,muzzle.intensity-dt*260);
  shake=Math.max(0,shake-dt*2.4);
  camera.rotation.order='YXZ';
  camera.rotation.y=player.yaw+rand(-shake,shake)*.025;
  camera.rotation.x=player.pitch+recoil*.035+rand(-shake,shake)*.02;
  camera.rotation.z=rand(-shake,shake)*.012;
  gun.position.set(.34,-.34+Math.sin(bob*.7)*.012,-.72+recoil*.09);
  gun.rotation.x=recoil*.16;
  player.health=clamp(player.health+dt*.65,0,100);
  if(player.wanted>0&&now-player.lastCrime>38){
    player.wanted--;player.lastCrime=now;message(player.wanted?'警察の追跡が弱まった':'手配が解除された');
  }
}
function updateTraffic(dt){
  for(const car of cars){
    if(car===player.car||car.police||car.dead)continue;
    if(!car.ai){car.speed=lerp(car.speed,0,dt*2);continue;}
    let targetSpeed=11;
    const ahead=car.group.position.clone().add(new THREE.Vector3(Math.sin(car.angle),0,Math.cos(car.angle)).multiplyScalar(8));
    for(const ped of peds)if(!ped.dead&&ped.group.position.distanceTo(ahead)<4)targetSpeed=0;
    if(player.mode==='walk'&&player.pos.distanceTo(ahead)<4)targetSpeed=0;
    car.speed=lerp(car.speed,targetSpeed,dt*1.4);
    car.group.position.x+=Math.sin(car.angle)*car.speed*dt;
    car.group.position.z+=Math.cos(car.angle)*car.speed*dt;
    car.turnCd=(car.turnCd||0)-dt;
    const p=car.group.position;
    if(car.turnCd<=0){
      const cross=car.axis==='z'?ROADS.find(r=>Math.abs(p.z-r)<1.4):ROADS.find(r=>Math.abs(p.x-r)<1.4);
      if(cross!==undefined&&Math.random()<.34){
        const oldAxis=car.axis;car.axis=oldAxis==='z'?'x':'z';car.dir=Math.random()<.5?1:-1;car.turnCd=3;
        if(car.axis==='z'){p.x=cross+(car.dir>0?5.2:-5.2);car.angle=car.dir>0?0:Math.PI;}
        else{p.z=cross-(car.dir>0?5.2:-5.2);car.angle=car.dir>0?Math.PI/2:-Math.PI/2;}
      }
    }
    if(Math.abs(p.x)>445||Math.abs(p.z)>445){car.dir*=-1;car.angle+=Math.PI;car.axis=car.axis;p.x=clamp(p.x,-440,440);p.z=clamp(p.z,-440,440);}
    car.group.rotation.y=car.angle;
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/.39;
  }
}
let policeHitCd=0,sirenCd=0;
function updatePolice(dt,now){
  spawnPolice();policeHitCd-=dt;sirenCd-=dt;
  let nearest=999;
  for(const car of cars){
    if(!car.police||car.dead)continue;
    const p=car.group.position,to=player.pos.clone().sub(p);to.y=0;const dist=to.length();nearest=Math.min(nearest,dist);
    const desired=Math.atan2(to.x,to.z);
    let diff=desired-car.angle;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
    car.angle+=clamp(diff,-1.5*dt,1.5*dt);
    const maxSpeed=player.mode==='drive'?39:24;
    car.speed=lerp(car.speed,dist<7?5:maxSpeed,dt*.85);
    p.x+=Math.sin(car.angle)*car.speed*dt;p.z+=Math.cos(car.angle)*car.speed*dt;
    resolveCollisions(p,1.5,false);car.group.rotation.y=car.angle;
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/.39;
    if(car.beacon)car.beacon.intensity=(Math.sin(now*11)>0?22:2);
    if(dist<3.4&&policeHitCd<=0){
      policeHitCd=1.1;noiseBurst(.18,.2,700);shake=Math.min(1,shake+.45);
      if(player.mode==='drive'&&player.car){player.car.speed*=.55;player.car.health-=10;damagePlayer(4,'警察に捕まった。');}
      else damagePlayer(10,'警察に捕まった。');
    }
  }
  const playerSpeed=player.mode==='drive'&&player.car?Math.abs(player.car.speed):(joy.x||joy.y||keys.KeyW?5:0);
  if(player.wanted>0&&nearest<9&&playerSpeed<2.5){
    player.busted+=dt;message(`逃げて！逮捕まで ${(3-player.busted).toFixed(1)}秒`,.25);
    if(player.busted>3)endGame('逮捕された','警察に囲まれて逃げられなかった。');
  }else player.busted=Math.max(0,player.busted-dt*1.5);
  if(player.wanted>0&&nearest<70&&sirenCd<=0){sirenCd=.72;beep(760,.32,'sine',.035,420);}
}
function updatePeds(dt){
  for(const ped of peds){
    const g=ped.group;
    if(ped.dead){ped.fall=Math.min(1,ped.fall+dt*2.4);g.rotation.x=-Math.PI/2*ped.fall;g.position.y=.25*ped.fall;continue;}
    ped.flee=Math.max(0,ped.flee-dt);
    let speed=ped.speed,angle=ped.angle;
    if(ped.flee>0)speed=5.6;
    else{
      // Walk along sidewalks, occasionally turn at crossings
      if(Math.random()<dt*.025){ped.axis=ped.axis==='x'?'z':'x';ped.dir=Math.random()<.5?1:-1;}
      angle=ped.axis==='z'?(ped.dir>0?0:Math.PI):(ped.dir>0?Math.PI/2:-Math.PI/2);
      ped.angle=angle;
    }
    g.position.x+=Math.sin(angle)*speed*dt;g.position.z+=Math.cos(angle)*speed*dt;
    if(Math.abs(g.position.x)>445||Math.abs(g.position.z)>445){ped.dir*=-1;ped.angle+=Math.PI;g.position.x=clamp(g.position.x,-442,442);g.position.z=clamp(g.position.z,-442,442);}
    resolveCollisions(g.position,.55,false);
    g.rotation.y=angle;ped.phase+=dt*speed*2.5;
    const sw=Math.sin(ped.phase)*clamp(speed/4,.35,1)*.75;
    ped.limbs.armL.rotation.x=sw;ped.limbs.armR.rotation.x=-sw;
    ped.limbs.legL.rotation.x=-sw;ped.limbs.legR.rotation.x=sw;
    // Run over by player's car
    if(player.mode==='drive'&&player.car&&Math.abs(player.car.speed)>4.5&&g.position.distanceTo(player.car.group.position)<1.85&&Math.abs(g.position.y-player.car.group.position.y)<2){
      puff(g.position.clone().add(new THREE.Vector3(0,.8,0)),0x9e2a2a,12,2.4);noiseBurst(.2,.24,520);shake=Math.min(1,shake+.35);
      killPed(ped,'car');player.car.speed*=.82;
    }
  }
}
function updateCarCollisions(dt){
  if(player.mode!=='drive'||!player.car)return;
  const pc=player.car;
  for(const car of cars){
    if(car===pc)continue;
    const d=car.group.position.distanceTo(pc.group.position);
    if(d<3.6&&Math.abs(car.group.position.y-pc.group.position.y)<2){
      const away=pc.group.position.clone().sub(car.group.position);away.y=0;
      if(away.lengthSq()<.01)away.set(1,0,0);away.normalize();
      pc.group.position.addScaledVector(away,(3.6-d)*.65);
      car.group.position.addScaledVector(away,-(3.6-d)*.35);
      if(Math.abs(pc.speed)>9){noiseBurst(.22,.26,600);shake=Math.min(1,shake+.5);car.health-=16;pc.health-=12;damagePlayer(3,'車が大破した。');
        if(car.police)addWanted(1);else if(Math.random()<.7)addWanted(1);pc.speed*=.45;}
    }
  }
  if(pc.health<=0&&!pc.dead){pc.dead=true;pc.speed=0;puff(pc.group.position.clone().add(new THREE.Vector3(0,1,0)),0x222222,34,3.4);noiseBurst(.6,.4,420);message('車が壊れた。降りて別の車へ');}
  if(pc.dead&&Math.random()<dt*8)puff(pc.group.position.clone().add(new THREE.Vector3(0,1,0)),0x444444,2,1);
}
function placeName(){
  const {x,z}=player.pos;
  if(player.elevated)return 'なにわ高速';
  if(x>250&&x<335)return '川沿い';
  if(x<-300&&z<-300)return '城公園';
  if(Math.hypot(x,z)<150)return 'ミナミ通り';
  if(z<-220)return 'キタ方面';
  if(z>220)return '南港方面';
  if(x<-220)return '湾岸通り';
  return 'なにわ市街';
}
function drawMinimap(){
  const c=$('minimap'),x=c.getContext('2d'),S=c.width,scale=S/980;
  x.clearRect(0,0,S,S);x.fillStyle='rgba(38,64,48,.88)';x.fillRect(0,0,S,S);
  const px=v=>S/2+v*scale;
  x.strokeStyle='rgba(255,255,255,.5)';x.lineWidth=3;
  for(const r of ROADS){x.beginPath();x.moveTo(px(r),0);x.lineTo(px(r),S);x.stroke();x.beginPath();x.moveTo(0,px(r));x.lineTo(S,px(r));x.stroke();}
  x.fillStyle='rgba(70,160,210,.85)';x.fillRect(px(256),0,72*scale,S);
  x.strokeStyle='#ffd23f';x.lineWidth=4;x.strokeRect(px(-EXP),px(-EXP),EXP*2*scale,EXP*2*scale);
  for(const ped of peds)if(!ped.dead){x.fillStyle='rgba(255,255,255,.75)';x.beginPath();x.arc(px(ped.group.position.x),px(ped.group.position.z),1.6,0,7);x.fill();}
  for(const car of cars){if(car.dead)continue;x.fillStyle=car.police?'#ff3333':'rgba(255,220,120,.9)';
    x.beginPath();x.arc(px(car.group.position.x),px(car.group.position.z),car.police?4:2.4,0,7);x.fill();}
  x.save();x.translate(px(player.pos.x),px(player.pos.z));
  const heading=player.mode==='drive'&&player.car?player.car.angle:Math.atan2(-Math.sin(player.yaw),-Math.cos(player.yaw));
  x.rotate(Math.atan2(Math.sin(heading),-Math.cos(heading))+Math.PI);
  x.fillStyle='#fff';x.strokeStyle='#111';x.beginPath();x.moveTo(0,-8);x.lineTo(5,6);x.lineTo(0,3);x.lineTo(-5,6);x.closePath();x.fill();x.stroke();x.restore();
}
let hudCd=0;
function updateHUD(dt){
  hudCd-=dt;if(hudCd>0)return;hudCd=.12;
  $('stars').textContent='★'.repeat(player.wanted)+'☆'.repeat(5-player.wanted);
  $('stars').style.color=player.wanted?'#ffd23f':'#fff';
  $('health').style.width=player.health+'%';
  $('money').textContent='¥'+player.money.toLocaleString('ja-JP');
  $('place').textContent=placeName();
  $('ammo').textContent=player.mode==='drive'?'運転中':`${player.ammo} / ∞`;
  $('speed').textContent=player.mode==='drive'&&player.car?`${Math.round(Math.abs(player.car.speed)*3.6)} km/h`:'';
  drawMinimap();
}
const clock=new THREE.Clock();
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.05),now=performance.now()/1000;
  if(started&&!player.dead){
    updatePlayer(dt,now);updateTraffic(dt);updatePolice(dt,now);updatePeds(dt);updateCarCollisions(dt);
  }else{
    // Slow menu orbit
    const t=now*.045;camera.position.set(Math.sin(t)*95,42,Math.cos(t)*95+35);camera.lookAt(0,18,0);gun.visible=false;
    updateTraffic(dt);updatePeds(dt);
  }
  if(messageTimer>0){messageTimer-=dt;if(messageTimer<=0)$('message').style.opacity=0;}
  for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;
    if(e.vel){e.obj.position.addScaledVector(e.vel,dt);e.vel.y-=5*dt;}
    if(e.obj.material&&e.obj.material.transparent)e.obj.material.opacity=Math.max(0,e.life*1.6);
    if(e.life<=0){scene.remove(e.obj);effects.splice(i,1);}}
  ferris.rotation.z+=dt*.12;
  if(window.__water)window.__water.material.map.offset.y=(now*.012)%1;
  sun.position.set(player.pos.x+180,260,player.pos.z+110);sun.target.position.copy(player.pos);
  updateHUD(dt);
  renderer.render(scene,camera);
}
player.yaw=0;
camera.position.set(player.pos.x,1.68,player.pos.z);
animate();
