import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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
let pixelRatioCap=Math.min(devicePixelRatio||1,1.5);
renderer.setPixelRatio(pixelRatioCap);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
$('game').appendChild(renderer.domElement);

const hemi=new THREE.HemisphereLight(0xcfe8ff,0x6b6252,1.65); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff2d5,3.2);
sun.castShadow=true; sun.shadow.mapSize.set(1536,1536);
sun.shadow.camera.left=-118;sun.shadow.camera.right=118;sun.shadow.camera.top=118;sun.shadow.camera.bottom=-118;
sun.shadow.camera.near=10;sun.shadow.camera.far=420;sun.shadow.bias=-0.00035;sun.shadow.normalBias=.035;sun.shadow.radius=3;
scene.add(sun,sun.target);
{ // Image-based light for paint/glass/metal reflections (procedural room, no photo assets)
  const pmrem=new THREE.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;
  pmrem.dispose();
}

function canvasTex(w,h,draw,rx=1,ry=1){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;
}
function noise(ctx,w,h,n,alpha){for(let i=0;i<n;i++){ctx.fillStyle=`rgba(${srand(255)|0},${srand(255)|0},${srand(255)|0},${alpha})`;ctx.fillRect(srand(w),srand(h),srand(1,3),srand(1,3));}}
const asphaltTex=canvasTex(512,512,(x,w,h)=>{x.fillStyle='#303439';x.fillRect(0,0,w,h);noise(x,w,h,22000,.11);
  for(let i=0;i<34;i++){x.fillStyle=`rgba(${18+srand(35)|0},${20+srand(35)|0},${22+srand(35)|0},${srand(.08,.24)})`;x.beginPath();x.ellipse(srand(w),srand(h),srand(18,95),srand(8,42),srand(3),0,7);x.fill();}
  x.strokeStyle='rgba(12,13,15,.5)';x.lineWidth=2;for(let i=0;i<16;i++){x.beginPath();let px=srand(w),py=srand(h);x.moveTo(px,py);for(let j=0;j<5;j++){px+=srand(-38,38);py+=srand(12,52);x.lineTo(px,py);}x.stroke();}
  x.fillStyle='rgba(245,246,240,.94)';x.fillRect(248,14,16,178);x.fillRect(248,318,16,178);
  x.fillStyle='rgba(245,246,240,.68)';x.fillRect(14,0,7,h);x.fillRect(491,0,7,h);
  x.fillStyle='rgba(255,205,70,.5)';x.fillRect(72,0,5,h);x.fillRect(435,0,5,h);},1,36);
const groundTex=canvasTex(512,512,(x,w,h)=>{x.fillStyle='#8f8b7e';x.fillRect(0,0,w,h);noise(x,w,h,16000,.09);
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){x.fillStyle=`rgba(${115+srand(45)|0},${112+srand(42)|0},${98+srand(35)|0},.28)`;x.fillRect(i*64+2,j*64+2,60,60);}
  x.strokeStyle='rgba(62,63,58,.55)';x.lineWidth=3;for(let i=0;i<=8;i++){x.beginPath();x.moveTo(i*64,0);x.lineTo(i*64,h);x.stroke();x.beginPath();x.moveTo(0,i*64);x.lineTo(w,i*64);x.stroke();}
  x.fillStyle='rgba(55,58,55,.35)';for(let i=0;i<28;i++)x.fillRect(srand(w),srand(h),srand(8,55),srand(2,7));},90,90);
const concreteTex=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#a9aaa4';x.fillRect(0,0,w,h);noise(x,w,h,3500,.07);
  x.strokeStyle='rgba(80,82,80,.45)';x.strokeRect(2,2,w-4,h-4);},8,8);
const waterTex=canvasTex(256,256,(x,w,h)=>{const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'#1d6f91');g.addColorStop(.5,'#2f91ad');g.addColorStop(1,'#175d82');x.fillStyle=g;x.fillRect(0,0,w,h);
  x.strokeStyle='rgba(255,255,255,.28)';for(let i=0;i<55;i++){x.beginPath();const y=srand(h);x.moveTo(srand(w),y);x.lineTo(srand(w),y+srand(-4,4));x.stroke();}},3,40);
function buildingTex(base,windowColor){
  return canvasTex(512,1024,(x,w,h)=>{
    const bg=x.createLinearGradient(0,0,w,h);bg.addColorStop(0,base);bg.addColorStop(.55,base);bg.addColorStop(1,'#6f6a61');x.fillStyle=bg;x.fillRect(0,0,w,h);noise(x,w,h,12000,.055);
    x.strokeStyle='rgba(70,68,62,.34)';x.lineWidth=2;for(let y=0;y<h;y+=64){x.beginPath();x.moveTo(0,y);x.lineTo(w,y);x.stroke();}
    for(let x0=0;x0<w;x0+=86){x.beginPath();x.moveTo(x0,0);x.lineTo(x0,h);x.stroke();}
    for(let fy=34;fy<h-150;fy+=76){for(let fx=30;fx<w-62;fx+=78){
      x.fillStyle='rgba(35,38,42,.72)';x.fillRect(fx-5,fy-5,62,58);
      const lit=srand()<.22;const g=x.createLinearGradient(fx,fy,fx+52,fy+48);
      if(lit){g.addColorStop(0,'#fff0b4');g.addColorStop(1,'#c98f3d');}else{g.addColorStop(0,'#9fc6dc');g.addColorStop(.28,windowColor);g.addColorStop(1,'#101e2c');}
      x.fillStyle=g;x.fillRect(fx,fy,52,48);
      if(srand()<.48){x.fillStyle=srand()<.5?'rgba(238,232,216,.72)':'rgba(205,216,224,.58)';const cw=srand(10,25);x.fillRect(fx+(srand()<.5?0:52-cw),fy,cw,48);}
      if(srand()<.3){x.fillStyle='rgba(20,28,36,.35)';for(let by=fy+5;by<fy+45;by+=7)x.fillRect(fx+3,by,46,2);}
      x.fillStyle='rgba(255,255,255,.34)';x.beginPath();x.moveTo(fx+5,fy+48);x.lineTo(fx+29,fy);x.lineTo(fx+43,fy);x.lineTo(fx+19,fy+48);x.fill();
      x.strokeStyle='rgba(225,232,235,.5)';x.strokeRect(fx,fy,52,48);x.beginPath();x.moveTo(fx+26,fy);x.lineTo(fx+26,fy+48);x.stroke();
      if(srand()<.42){x.fillStyle='rgba(52,56,60,.82)';x.fillRect(fx-7,fy+52,66,9);x.strokeStyle='rgba(20,22,25,.65)';for(let bx=fx-4;bx<fx+58;bx+=9){x.beginPath();x.moveTo(bx,fy+52);x.lineTo(bx,fy+66);x.stroke();}}
      if(srand()<.3){x.fillStyle='#c8cbc8';x.fillRect(fx+34,fy+54,22,18);x.strokeStyle='#777';x.strokeRect(fx+34,fy+54,22,18);}
    }}
    // ground-floor glass, shutters and grime
    x.fillStyle='rgba(24,38,50,.92)';x.fillRect(18,h-132,w-36,104);
    for(let fx=30;fx<w-70;fx+=82){const g=x.createLinearGradient(fx,h-132,fx+66,h-28);g.addColorStop(0,'rgba(190,225,242,.72)');g.addColorStop(.35,'rgba(45,78,99,.9)');g.addColorStop(1,'rgba(12,24,34,.96)');x.fillStyle=g;x.fillRect(fx,h-124,66,88);x.strokeStyle='rgba(230,235,238,.55)';x.strokeRect(fx,h-124,66,88);}
    for(let i=0;i<26;i++){const sx=srand(w);const sg=x.createLinearGradient(sx,0,sx,h);sg.addColorStop(0,'rgba(45,48,45,0)');sg.addColorStop(1,`rgba(45,48,45,${srand(.08,.28)})`);x.fillStyle=sg;x.fillRect(sx,srand(h*.35),srand(3,13),h);}
    x.fillStyle='rgba(255,255,255,.16)';x.fillRect(0,0,w,10);x.fillStyle='rgba(0,0,0,.24)';x.fillRect(0,h-14,w,14);
    const grime=x.createLinearGradient(0,h-180,0,h);grime.addColorStop(0,'rgba(0,0,0,0)');grime.addColorStop(1,'rgba(0,0,0,.42)');x.fillStyle=grime;x.fillRect(0,h-180,w,180);
  });
}
const buildingMats=[
  ['#b8aa98','#33485c'],['#8fa3ad','#263b4d'],['#c7b8a4','#40566b'],['#7f8b94','#22384c'],
  ['#d0c3ae','#4a6074'],['#9b7f72','#2d4257'],['#aeb8ba','#31536e'],['#c9a58c','#3a4f63']
].map(([b,w])=>{const t=buildingTex(b,w);return new THREE.MeshStandardMaterial({map:t,bumpMap:t,bumpScale:.22,emissive:0xffdf9e,emissiveMap:t,emissiveIntensity:0,roughness:.72,metalness:.06,envMapIntensity:.38});});
const roofMat=new THREE.MeshStandardMaterial({color:0x555b60,roughness:.95});
const roadMat=new THREE.MeshStandardMaterial({map:asphaltTex,bumpMap:asphaltTex,bumpScale:.1,roughness:.86,metalness:.03,envMapIntensity:.55});
const groundMat=new THREE.MeshStandardMaterial({map:groundTex,bumpMap:groundTex,bumpScale:.06,roughness:.98,envMapIntensity:.18});
const concreteMat=new THREE.MeshStandardMaterial({map:concreteTex,roughness:.95});
const steelMat=new THREE.MeshStandardMaterial({color:0x707982,roughness:.45,metalness:.65});
const darkMat=new THREE.MeshStandardMaterial({color:0x20242a,roughness:.65,metalness:.25});
const glassMat=new THREE.MeshPhysicalMaterial({color:0x18384e,roughness:.06,metalness:.18,clearcoat:.9,clearcoatRoughness:.06,envMapIntensity:1.35});
const whiteMat=new THREE.MeshStandardMaterial({color:0xf4f4ef,roughness:.55});

const WORLD=455, ROADS=[-360,-270,-180,-90,0,90,180,270,360];
const colliders=[], shootables=[];
const geoCache=new Map();
function cachedGeo(key,make){let g=geoCache.get(key);if(!g){g=make();geoCache.set(key,g);}return g;}
function box(w,h,d,mat,x=0,y=0,z=0,parent=scene,shadow=true){
  const m=new THREE.Mesh(cachedGeo(`b${w},${h},${d}`,()=>new THREE.BoxGeometry(w,h,d)),mat);m.position.set(x,y,z);
  m.castShadow=shadow;m.receiveShadow=true;parent.add(m);return m;
}
function cyl(rt,rb,h,mat,x=0,y=0,z=0,parent=scene,seg=14){
  const m=new THREE.Mesh(cachedGeo(`c${rt},${rb},${h},${seg}`,()=>new THREE.CylinderGeometry(rt,rb,h,seg)),mat);m.position.set(x,y,z);
  m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}

function capsule(r,len,mat,x=0,y=0,z=0,parent=scene){
  const m=new THREE.Mesh(cachedGeo(`cap${r},${len}`,()=>new THREE.CapsuleGeometry(r,len,4,10)),mat);
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
// Gradient sky dome (procedural, no external photo assets)
const skyUniforms={top:{value:new THREE.Color(0x4f8fc7)},mid:{value:new THREE.Color(0xa9cfe8)},bot:{value:new THREE.Color(0xe8e2cf)}};
{
  const sky=new THREE.Mesh(new THREE.SphereGeometry(980,24,14),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:skyUniforms,
    vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform vec3 top;uniform vec3 mid;uniform vec3 bot;varying vec3 vP;void main(){float h=normalize(vP).y;vec3 c=h>.18?mix(mid,top,smoothstep(.18,.72,h)):mix(bot,mid,smoothstep(-.08,.18,h));gl_FragColor=vec4(c,1.);}'}));
  scene.add(sky);
}
// Sky clouds
{
  const cloudTex=canvasTex(256,128,(x,w,h)=>{x.clearRect(0,0,w,h);for(let i=0;i<34;i++){const g=x.createRadialGradient(srand(35,220),srand(45,88),2,srand(35,220),srand(45,88),srand(22,58));g.addColorStop(0,'rgba(255,255,255,.82)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,w,h);}});
  const cm=new THREE.SpriteMaterial({map:cloudTex,transparent:true,depthWrite:false,opacity:.9});window.__cloudMat=cm;
  for(let i=0;i<34;i++){const s=new THREE.Sprite(cm);s.position.set(srand(-700,700),srand(150,250),srand(-700,700));s.scale.set(srand(130,280),srand(38,75),1);scene.add(s);}
}

const sunSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:canvasTex(128,128,(x,w,h)=>{const g=x.createRadialGradient(64,64,2,64,64,64);g.addColorStop(0,'rgba(255,255,240,1)');g.addColorStop(.18,'rgba(255,236,170,.95)');g.addColorStop(.45,'rgba(255,205,110,.32)');g.addColorStop(1,'rgba(255,190,90,0)');x.fillStyle=g;x.fillRect(0,0,w,h);}),transparent:true,depthWrite:false,fog:false}));
sunSprite.scale.set(190,190,1);scene.add(sunSprite);
const starMat=new THREE.PointsMaterial({color:0xffffff,size:1.7,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
{const n=700,pos=new Float32Array(n*3);for(let i=0;i<n;i++){const a=srand(Math.PI*2),e=srand(.08,1.35),r=900;pos[i*3]=Math.cos(a)*Math.cos(e)*r;pos[i*3+1]=Math.sin(e)*r;pos[i*3+2]=Math.sin(a)*Math.cos(e)*r;}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));const stars=new THREE.Points(g,starMat);stars.frustumCulled=false;scene.add(stars);}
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
    x.fillStyle='#fff';x.font=`900 ${word.length>5?34:word.length>4?42:52}px sans-serif`;x.textAlign='center';x.textBaseline='middle';x.fillText(word,w/2,h/2);});
}
const signMats=signWords.map((w,i)=>new THREE.MeshBasicMaterial({map:signTexture(w,['#c62828','#1565c0','#ef6c00','#00897b','#6a1b9a','#ad1457'][i%6])}));
function addBuilding(x,z,w,d,h){
  const mats=[schoice(buildingMats),schoice(buildingMats),roofMat,roofMat,schoice(buildingMats),schoice(buildingMats)];
  const b=box(w,h,d,mats,x,h/2+.18,z);b.userData.kind='building';shootables.push(b);
  box(w+.7,.55,d+.7,concreteMat,x,h+.42,z,scene,false);
  if(h<58){const side=srand()<.5?1:-1;box(Math.min(7,w*.4),.22,2.2,darkMat,x,3.25,z+side*(d/2+1.05),scene,false);
    const door=new THREE.Mesh(new THREE.PlaneGeometry(2.6,3.1),glassMat);door.position.set(x,1.72,z+side*(d/2+.07));if(side<0)door.rotation.y=Math.PI;scene.add(door);}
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


// Street detail: sidewalks, crosswalks, stop lines, storefronts, props, signals
const trafficSignals=[];let signalLampMesh=null,signalLampData=[];
function signalPhase(now=performance.now()/1000){
  const t=now%20;
  if(t<7.5)return {ns:'green',ew:'red'};
  if(t<9)return {ns:'yellow',ew:'red'};
  if(t<10)return {ns:'red',ew:'red'};
  if(t<17.5)return {ns:'red',ew:'green'};
  if(t<19)return {ns:'red',ew:'yellow'};
  return {ns:'red',ew:'red'};
}
{
  const sidewalkMat=new THREE.MeshStandardMaterial({map:groundTex,color:0xcfc9b8,roughness:.96});
  const blockCenters=[];for(let i=0;i<ROADS.length-1;i++)blockCenters.push((ROADS[i]+ROADS[i+1])/2);
  for(const r of ROADS)for(const c of blockCenters){
    box(5.4,.14,66,sidewalkMat,r-14.2,.07,c,scene,false);box(5.4,.14,66,sidewalkMat,r+14.2,.07,c,scene,false);
    box(66,.14,5.4,sidewalkMat,c,.075,r-14.2,scene,false);box(66,.14,5.4,sidewalkMat,c,.075,r+14.2,scene,false);
  }
  // Crosswalk stripes + stop lines (single instanced draw)
  const stripeGeo=new THREE.PlaneGeometry(1,1);
  const stripeMat=new THREE.MeshBasicMaterial({color:0xf5f6f0,transparent:true,opacity:.88});
  const transforms=[];
  for(const x of ROADS)for(const z of ROADS){
    for(let i=-2;i<=2;i++){
      transforms.push([x+i*3.6,.055,z-9.6,2.1,4.6,0]);transforms.push([x+i*3.6,.055,z+9.6,2.1,4.6,0]);
      transforms.push([x-9.6,.056,z+i*3.6,4.6,2.1,0]);transforms.push([x+9.6,.056,z+i*3.6,4.6,2.1,0]);
    }
    transforms.push([x+5.2,.057,z-13.4,9,.75,0]);transforms.push([x-5.2,.057,z+13.4,9,.75,0]);
    transforms.push([x-13.4,.058,z-5.2,.75,9,0]);transforms.push([x+13.4,.058,z+5.2,.75,9,0]);
  }
  const stripes=new THREE.InstancedMesh(stripeGeo,stripeMat,transforms.length);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,0)),v=new THREE.Vector3(),sc=new THREE.Vector3();
  transforms.forEach((t,i)=>{m4.compose(v.set(t[0],t[1],t[2]),q,sc.set(t[3],t[4],1));stripes.setMatrixAt(i,m4);});
  stripes.receiveShadow=true;scene.add(stripes);

  // Storefront glass, awnings and vertical signs along the central streets
  const awningMats=[0xb7372e,0x176b87,0xd98a25,0x2e7d52,0x68418f].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.72}));
  for(const side of[-1,1])for(let z=-405;z<=405;z+=45){
    if(ROADS.some(r=>Math.abs(z-r)<18)||srand()<.22)continue;
    const x=side*20.7;
    const glass=new THREE.Mesh(new THREE.PlaneGeometry(17,5.6),glassMat);
    glass.position.set(x,3,z);glass.rotation.y=side<0?Math.PI/2:-Math.PI/2;scene.add(glass);
    const awn=box(2.4,.18,18,schoice(awningMats),side*19.4,6.05,z);awn.rotation.z=side*.18;
    if(srand()<.72){
      const sign=new THREE.Mesh(new THREE.PlaneGeometry(11,3.4),schoice(signMats));
      sign.position.set(side*20.55,8,z);sign.rotation.y=side<0?Math.PI/2:-Math.PI/2;scene.add(sign);
    }
  }
  // Vending machines, benches, cones, utility poles
  const vendMats=[0xc62828,0x1565c0,0xef6c00].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.42,metalness:.25,emissive:c,emissiveIntensity:.08}));
  for(let i=0;i<54;i++){
    const road=schoice(ROADS),side=srand()<.5?-16.8:16.8,pos=srand(-430,430);
    if(srand()<.55){const vm=box(1.15,1.95,.75,schoice(vendMats),road+side,.98,pos);vm.rotation.y=side<0?Math.PI/2:-Math.PI/2;
      const glow=new THREE.Mesh(new THREE.PlaneGeometry(.82,1.25),new THREE.MeshBasicMaterial({color:0xdff4ff}));glow.position.set(road+side+(side<0?.4:-.4),1.08,pos);glow.rotation.y=side<0?Math.PI/2:-Math.PI/2;scene.add(glow);}
    else{box(2.4,.16,.62,new THREE.MeshStandardMaterial({color:0x7a5a3a,roughness:.9}),road+side,.55,pos);box(2.4,.55,.13,steelMat,road+side,.9,pos-.28);}
  }
  const coneGeo=new THREE.ConeGeometry(.32,.78,12),coneMat=new THREE.MeshStandardMaterial({color:0xe85d18,roughness:.65});
  const cones=new THREE.InstancedMesh(coneGeo,coneMat,90);const cq=new THREE.Quaternion();
  for(let i=0;i<90;i++){const road=schoice(ROADS);m4.compose(v.set(road+srand(-9,9),.39,srand(-440,440)),cq,sc.set(1,1,1));cones.setMatrixAt(i,m4);}
  cones.castShadow=true;scene.add(cones);
  const poleGeo=new THREE.CylinderGeometry(.13,.18,9.5,8);
  const poles=new THREE.InstancedMesh(poleGeo,new THREE.MeshStandardMaterial({color:0x4d4a43,roughness:.9}),120);
  let pi=0;for(const r of ROADS)for(let pos=-420;pos<=420&&pi<120;pos+=70){m4.compose(v.set(r-17.4,4.75,pos),cq,sc.set(1,1,1));poles.setMatrixAt(pi++,m4);}
  poles.count=pi;poles.castShadow=true;scene.add(poles);
  // Curbs / manholes / drains / tactile paving / puddles (instanced)
  const curbTransforms=[],manholeTransforms=[],drainTransforms=[],tactileTransforms=[];
  for(const r of ROADS)for(const c of blockCenters){
    curbTransforms.push([r-11.85,c,0]);curbTransforms.push([r+11.85,c,0]);curbTransforms.push([c,r-11.85,1]);curbTransforms.push([c,r+11.85,1]);
    tactileTransforms.push([r-13.1,c,0]);tactileTransforms.push([r+13.1,c,0]);
  }
  for(const x of ROADS)for(let p=-420;p<=420;p+=60){manholeTransforms.push([x+srand(-6,6),p+srand(-14,14)]);drainTransforms.push([x-10.7,p+22]);drainTransforms.push([x+10.7,p-18]);}
  const curb=new THREE.InstancedMesh(new THREE.BoxGeometry(.42,.24,66),concreteMat,curbTransforms.length);
  curbTransforms.forEach((t,i)=>{const qq=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,t[2]?Math.PI/2:0,0));m4.compose(v.set(t[0],.12,t[1]),qq,sc.set(1,1,1));curb.setMatrixAt(i,m4);});
  curb.receiveShadow=true;scene.add(curb);
  const manholes=new THREE.InstancedMesh(new THREE.CylinderGeometry(.72,.72,.045,18),new THREE.MeshStandardMaterial({color:0x3b4045,roughness:.55,metalness:.55}),manholeTransforms.length);
  manholeTransforms.forEach((t,i)=>{m4.compose(v.set(t[0],.065,t[1]),cq,sc.set(1,1,1));manholes.setMatrixAt(i,m4);});scene.add(manholes);
  const drains=new THREE.InstancedMesh(new THREE.BoxGeometry(.55,.05,1.5),darkMat,drainTransforms.length);
  drainTransforms.forEach((t,i)=>{m4.compose(v.set(t[0],.06,t[1]),cq,sc.set(1,1,1));drains.setMatrixAt(i,m4);});scene.add(drains);
  const tactile=new THREE.InstancedMesh(new THREE.BoxGeometry(.62,.045,66),new THREE.MeshStandardMaterial({color:0xd9b93a,roughness:.9}),tactileTransforms.length);
  tactileTransforms.forEach((t,i)=>{m4.compose(v.set(t[0],.16,t[1]),cq,sc.set(1,1,1));tactile.setMatrixAt(i,m4);});scene.add(tactile);
  window.__puddleMat=new THREE.MeshPhysicalMaterial({color:0x9fc4d8,roughness:.03,metalness:.05,transparent:true,opacity:0,envMapIntensity:1.8,depthWrite:false});
  const puddles=new THREE.InstancedMesh(new THREE.CircleGeometry(1,20),window.__puddleMat,150);
  const pq=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,0));
  for(let i=0;i<150;i++){const road=schoice(ROADS),vert=srand()<.5;m4.compose(v.set(vert?road+srand(-8,8):srand(-440,440),.062,vert?srand(-440,440):road+srand(-8,8)),pq,sc.set(srand(1.2,4.2),srand(.7,2),1));puddles.setMatrixAt(i,m4);}
  scene.add(puddles);
  // Distant skyline silhouettes for air/depth
  for(let i=0;i<72;i++){
    const a=i/72*Math.PI*2+srand(-.03,.03),dist=srand(590,720),h=srand(45,165);
    const b=box(srand(34,76),h,srand(34,76),schoice(buildingMats),Math.cos(a)*dist,h/2,Math.sin(a)*dist,scene,false);
    b.rotation.y=-a;
  }
  // Traffic signals at inner intersections (instanced poles/heads/lamps)
  const signalSpots=[];
  for(const x of ROADS)for(const z of ROADS)if(Math.abs(x)<=270&&Math.abs(z)<=270){
    signalSpots.push({x:x-13.2,z:z-13.2,axis:'ns'});signalSpots.push({x:x+13.2,z:z+13.2,axis:'ew'});
  }
  const sPole=new THREE.InstancedMesh(new THREE.CylinderGeometry(.11,.15,5.8,8),steelMat,signalSpots.length);
  const sHead=new THREE.InstancedMesh(new THREE.BoxGeometry(.48,1.25,.42),darkMat,signalSpots.length);
  signalLampMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(.16,10,8),new THREE.MeshBasicMaterial({color:0xffffff}),signalSpots.length*3);
  signalSpots.forEach((sp,i)=>{
    m4.compose(v.set(sp.x,2.9,sp.z),cq,sc.set(1,1,1));sPole.setMatrixAt(i,m4);
    m4.compose(v.set(sp.x,5.55,sp.z),cq,sc.set(1,1,1));sHead.setMatrixAt(i,m4);
    ['red','yellow','green'].forEach((color,j)=>{
      const idx=i*3+j;m4.compose(v.set(sp.x,5.92-j*.37,sp.z),cq,sc.set(1,1,1));signalLampMesh.setMatrixAt(idx,m4);
      signalLampMesh.setColorAt(idx,new THREE.Color(0x222222));signalLampData.push({axis:sp.axis,color});
    });
  });
  sPole.castShadow=true;scene.add(sPole,sHead,signalLampMesh);
}
let signalVisualCd=0;
function updateSignals(dt,now){
  signalVisualCd-=dt;if(signalVisualCd>0||!signalLampMesh)return;signalVisualCd=.18;
  const phase=signalPhase(now),colors={red:0xff2b25,yellow:0xffc21f,green:0x25e06a};
  signalLampData.forEach((lamp,i)=>{
    const on=phase[lamp.axis]===lamp.color;
    signalLampMesh.setColorAt(i,new THREE.Color(on?colors[lamp.color]:0x1d2124));
  });
  if(signalLampMesh.instanceColor)signalLampMesh.instanceColor.needsUpdate=true;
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
  const paint=new THREE.MeshPhysicalMaterial({color:police?0xf5f5f5:(opts.color??choice(carColors)),roughness:.17,metalness:.28,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.35});
  const body=box(2.05,.62,4.65,paint,0,.62,0,g);body.userData.kind='car';
  box(1.9,.34,1.15,paint,0,.48,1.95,g);box(1.9,.3,.9,paint,0,.5,-2.05,g);
  const cabin=box(1.78,.68,2.25,glassMat,0,1.18,-.18,g);cabin.userData.kind='car';
  box(1.86,.13,2.35,paint,0,1.56,-.18,g);
  // Exterior detail: grille, bumpers, mirrors, handles, plates, door seams
  box(1.55,.3,.1,darkMat,0,.55,2.39,g,false);box(2.08,.24,.22,darkMat,0,.34,2.34,g);box(2.08,.24,.22,darkMat,0,.36,-2.34,g);
  box(.72,.2,.05,whiteMat,0,.48,2.46,g,false);box(.72,.2,.05,whiteMat,0,.52,-2.46,g,false);
  for(const side of[-1,1]){
    box(.12,.22,.42,paint,side*1.08,1.08,.72,g);box(.05,.16,.34,glassMat,side*1.15,1.08,.72,g,false);
    box(.035,.05,.42,steelMat,side*1.04,.82,.18,g,false);box(.035,.05,.42,steelMat,side*1.04,.82,-.92,g,false);
    box(.025,.52,.035,darkMat,side*1.035,.68,.48,g,false);box(.025,.52,.035,darkMat,side*1.035,.68,-.62,g,false);
    box(2.0,.1,.08,steelMat,0,.28,side>0?2.28:-2.28,g,false);
  }
  for(const side of[-1,1]){box(.035,.07,4.25,steelMat,side*1.045,.47,0,g,false);
    for(const wz of[1.48,-1.48]){const arch=new THREE.Mesh(cachedGeo('arch',()=>new THREE.TorusGeometry(.47,.055,7,18,Math.PI)),darkMat);arch.position.set(side*1.03,.42,wz);arch.rotation.y=Math.PI/2;g.add(arch);}}
  box(1.72,.07,.06,steelMat,0,.83,2.4,g,false);
  // Interior visible in first-person / through glass
  const interiorMat=new THREE.MeshStandardMaterial({color:0x2b2e33,roughness:.92});
  box(1.72,.28,.55,interiorMat,0,.98,1.02,g,false);
  for(const side of[-1,1]){box(.58,.16,.58,interiorMat,side*.45,.78,.05,g,false);const back=box(.58,.78,.16,interiorMat,side*.45,1.12,-.28,g,false);back.rotation.x=-.12;}
  const steering=new THREE.Group();steering.position.set(-.45,1.08,.72);steering.rotation.x=-.42;g.add(steering);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.27,.035,8,24),interiorMat);rim.castShadow=false;steering.add(rim);
  box(.5,.055,.045,interiorMat,0,0,0,steering,false);box(.055,.42,.045,interiorMat,0,-.08,0,steering,false);
  if(police){box(2.08,.34,2.2,darkMat,0,.66,-.1,g);box(1.5,.18,.55,darkMat,0,1.72,-.15,g);}
  const wheelGeo=new THREE.CylinderGeometry(.39,.39,.3,18);
  const wheels=[];
  for(const [wx,wz] of[[-.96,1.48],[.96,1.48],[-.96,-1.48],[.96,-1.48]]){
    const w=new THREE.Mesh(wheelGeo,darkMat);w.rotation.z=Math.PI/2;w.position.set(wx,.39,wz);w.castShadow=true;g.add(w);wheels.push(w);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.32,12),steelMat);hub.rotation.z=Math.PI/2;hub.position.copy(w.position);g.add(hub);
    const sidewall=new THREE.Mesh(new THREE.TorusGeometry(.31,.075,8,20),new THREE.MeshStandardMaterial({color:0x111315,roughness:.96}));
    sidewall.rotation.y=Math.PI/2;sidewall.position.copy(w.position);sidewall.position.x+=wx<0?-.13:.13;g.add(sidewall);
  }
  const lightMat=new THREE.MeshBasicMaterial({color:0xfff6c9}),tailMat=new THREE.MeshBasicMaterial({color:0x8f1218});
  box(.48,.18,.08,lightMat,-.65,.68,2.36,g,false);box(.48,.18,.08,lightMat,.65,.68,2.36,g,false);
  box(.48,.16,.08,tailMat,-.65,.7,-2.36,g,false);box(.48,.16,.08,tailMat,.65,.7,-2.36,g,false);
  let beacon=null;
  if(police){beacon=new THREE.PointLight(0xff2222,0,28);beacon.position.set(0,2.1,0);g.add(beacon);
    box(.62,.2,.42,new THREE.MeshBasicMaterial({color:0xff2222}),-.42,1.9,-.15,g,false);
    box(.62,.2,.42,new THREE.MeshBasicMaterial({color:0x2266ff}),.42,1.9,-.15,g,false);}
  const car={group:g,angle,speed:0,ai:opts.ai!==false,police,wheels,beacon,steering,health:100,axis:opts.axis||'z',dir:opts.dir||1,elevated:false,dead:false,smoke:0,slip:0,bounce:rand(10),tailMat,lightMat,steerInput:0,targetAngle:angle,stuck:0,reverseT:0,lastPos:new THREE.Vector3(x,0,z)};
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
const clothes=[0x315a8c,0xb03a48,0x3d7a52,0xe0a526,0x6b4c9a,0xd8d8d8,0x2b2f36,0xd97b29].map((c,i)=>{
  const hex='#'+c.toString(16).padStart(6,'0');
  const tex=canvasTex(128,128,(x,w,h)=>{x.fillStyle=hex;x.fillRect(0,0,w,h);noise(x,w,h,900,.08);
    x.fillStyle='rgba(255,255,255,.22)';if(i%3===0){for(let y=18;y<h;y+=28)x.fillRect(0,y,w,7);}else if(i%3===1){x.fillRect(48,22,32,42);}else{x.beginPath();x.arc(64,58,24,0,7);x.fill();}
    x.fillStyle='rgba(0,0,0,.18)';x.fillRect(0,h-16,w,16);x.fillStyle='rgba(0,0,0,.32)';x.fillRect(61,8,6,112);x.fillRect(18,82,30,24);x.fillRect(80,82,30,24);x.strokeStyle='rgba(255,255,255,.35)';x.strokeRect(18,82,30,24);x.strokeRect(80,82,30,24);x.fillStyle='rgba(0,0,0,.28)';x.fillRect(42,0,44,13);});
  return new THREE.MeshStandardMaterial({map:tex,roughness:.94});
});
const faceMats=[0,1,2,3].map(v=>new THREE.MeshBasicMaterial({transparent:true,map:canvasTex(128,128,(x,w,h)=>{
  x.clearRect(0,0,w,h);x.fillStyle='#201713';
  x.beginPath();x.ellipse(43,55,7,4.5,0,0,7);x.ellipse(85,55,7,4.5,0,0,7);x.fill();
  x.strokeStyle='rgba(45,28,20,.85)';x.lineWidth=5;x.beginPath();x.moveTo(32,42);x.lineTo(54,40+v);x.moveTo(74,40+v);x.lineTo(96,42);x.stroke();
  x.strokeStyle='rgba(150,95,65,.75)';x.lineWidth=4;x.beginPath();x.moveTo(64,58);x.lineTo(59,76);x.lineTo(68,79);x.stroke();
  x.strokeStyle=v%2?'#8b4a42':'#6f3d36';x.lineWidth=5;x.beginPath();x.arc(64,88,17,.15*Math.PI,.85*Math.PI);x.stroke();
})}));
const hairMats=[0x171717,0x3a281a,0x6b4a2a,0x8a6a45].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:1}));
function makePed(x,z){
  const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
  const shirt=choice(clothes),pants=choice(clothes),skin=choice(skinMats);
  const torso=capsule(.31,.48,shirt,0,1.18,0,g);torso.scale.set(1,1,.62);torso.userData.kind='ped';
  cyl(.09,.11,.18,skin,0,1.58,0,g,10);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.24,18,14),skin);head.position.y=1.82;head.castShadow=true;head.userData.kind='ped';g.add(head);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.255,18,10,0,Math.PI*2,0,Math.PI*.52),choice(hairMats));
  hair.position.y=1.88;hair.scale.set(1,choice([.82,1,1.18]),1);g.add(hair);
  const face=new THREE.Mesh(new THREE.PlaneGeometry(.34,.34),choice(faceMats));face.position.set(0,1.81,.228);g.add(face);
  for(const side of[-1,1]){const ear=new THREE.Mesh(cachedGeo('ear',()=>new THREE.SphereGeometry(.055,8,7)),skin);ear.position.set(side*.235,1.82,0);g.add(ear);}
  const nose=new THREE.Mesh(cachedGeo('nose',()=>new THREE.ConeGeometry(.035,.09,8)),skin);nose.position.set(0,1.79,.25);nose.rotation.x=Math.PI/2;g.add(nose);
  if(Math.random()<.3){const bun=new THREE.Mesh(cachedGeo('bun',()=>new THREE.SphereGeometry(.13,10,8)),choice(hairMats));bun.position.set(0,2.02,-.17);g.add(bun);}
  if(Math.random()<.22)box(.34,.62,.1,choice(hairMats),0,1.62,-.22,g);
  if(Math.random()<.24){const hat=cyl(.3,.32,.09,choice(clothes),0,2.03,0,g,16);box(.34,.045,.3,choice(clothes),0,1.99,.3,g);}
  if(Math.random()<.34)box(.34,.46,.16,choice(clothes),choice([-.43,.43]),1.08,-.08,g);
  box(.6,.12,.36,darkMat,0,.76,0,g,false);
  const limbs={};
  for(const side of[-1,1]){
    const arm=new THREE.Group();arm.position.set(side*.36,1.48,0);g.add(arm);capsule(.085,.3,shirt,0,-.2,0,arm);
    const elbow=new THREE.Group();elbow.position.set(0,-.42,0);arm.add(elbow);capsule(.07,.26,skin,0,-.17,0,elbow);box(.14,.17,.16,skin,0,-.4,0,elbow);
    limbs[side<0?'armL':'armR']=arm;limbs[side<0?'elbowL':'elbowR']=elbow;
    const leg=new THREE.Group();leg.position.set(side*.16,.84,0);g.add(leg);capsule(.115,.34,pants,0,-.22,0,leg);
    const knee=new THREE.Group();knee.position.set(0,-.44,0);leg.add(knee);capsule(.09,.3,pants,0,-.19,0,knee);box(.23,.12,.4,darkMat,0,-.42,.07,knee);
    limbs[side<0?'legL':'legR']=leg;limbs[side<0?'kneeL':'kneeR']=knee;
  }
  const ped={group:g,angle:rand(Math.PI*2),speed:rand(1.05,1.95),phase:rand(10),dead:false,flee:0,panic:0,crouch:0,stumble:0,avoidT:0,axis:Math.random()<.5?'x':'z',dir:Math.random()<.5?1:-1,limbs,fall:0,stride:rand(.75,1.2),lean:rand(-.035,.055),scale:rand(.92,1.06)};g.scale.setScalar(ped.scale);
  torso.userData.ped=ped;head.userData.ped=ped;shootables.push(torso,head);peds.push(ped);return ped;
}
for(let i=0;i<56;i++){
  const road=choice(ROADS),side=Math.random()<.5?-14.5:14.5,p=rand(-430,430);
  if(Math.random()<.5)makePed(road+side,p);else makePed(p,road+side);
}

// Player / game state
const player={
  pos:new THREE.Vector3(0,0,34),yaw:0,pitch:-.08,vy:0,onGround:true,elevated:false,
  health:100,armor:35,wanted:0,money:3000,mode:'walk',car:null,ammo:12,reloading:0,lastCrime:-99,busted:0,dead:false,
  view:'third',faceAngle:Math.PI,moveAmount:0,insideShop:-1,escapeTimer:0,seenByPolice:false,vel:new THREE.Vector3(),landDip:0,stamina:100
};
let started=false,lastShot=0,recoil=0,bob=0,shake=0,stepPhase=0,cameraPos=new THREE.Vector3(0,4,46),lookVel={x:0,y:0};
const keys={};let joy={x:0,y:0,active:false};let gas=false,brake=false,runHeld=false,handbrake=false;
let messageTimer=0;
function message(text,sec=2.2){$('message').textContent=text;$('message').style.opacity=1;messageTimer=sec;}
function addWanted(n=1){
  player.wanted=clamp(player.wanted+n,0,5);player.lastCrime=performance.now()/1000;
  if(player.wanted>0)message(`手配度 ${'★'.repeat(player.wanted)}`,1.6);
}
function damagePlayer(n,reason){
  if(player.dead)return;const df=$('damageFlash');if(df){df.style.opacity=Math.min(.55,.18+n/45);setTimeout(()=>df.style.opacity=0,90);}const absorbed=Math.min(player.armor,n*.55);player.armor-=absorbed;player.health-=(n-absorbed);shake=Math.min(1,shake+n/35);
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


// Player avatar (third-person) with face, clothes and walk limbs
const playerAvatar=new THREE.Group();scene.add(playerAvatar);
const avatarLimbs={};
{
  const jacket=new THREE.MeshStandardMaterial({color:0x243b57,roughness:.88});
  const shirt=new THREE.MeshStandardMaterial({color:0xe8e2d4,roughness:.92});
  const pants=new THREE.MeshStandardMaterial({color:0x252a31,roughness:.95});
  const skin=skinMats[0];
  const avTorso=capsule(.32,.5,jacket,0,1.2,0,playerAvatar);avTorso.scale.set(1,1,.64);box(.34,.68,.04,shirt,0,1.2,.2,playerAvatar,false);box(.42,.58,.18,new THREE.MeshStandardMaterial({color:0x374151,roughness:.9}),0,1.22,-.3,playerAvatar);cyl(.09,.11,.18,skin,0,1.6,0,playerAvatar,10);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.245,20,16),skin);head.position.y=1.84;head.castShadow=true;playerAvatar.add(head);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.26,20,11,0,Math.PI*2,0,Math.PI*.5),hairMats[1]);hair.position.y=1.9;playerAvatar.add(hair);
  const face=new THREE.Mesh(new THREE.PlaneGeometry(.35,.35),faceMats[0]);face.position.set(0,1.83,.232);playerAvatar.add(face);
  for(const side of[-1,1]){
    const arm=new THREE.Group();arm.position.set(side*.38,1.52,0);playerAvatar.add(arm);
    capsule(.09,.32,jacket,0,-.21,0,arm);
    const elbow=new THREE.Group();elbow.position.set(0,-.44,0);arm.add(elbow);capsule(.072,.27,jacket,0,-.18,0,elbow);box(.15,.18,.17,skin,0,-.42,0,elbow);
    avatarLimbs[side<0?'armL':'armR']=arm;avatarLimbs[side<0?'elbowL':'elbowR']=elbow;
    const leg=new THREE.Group();leg.position.set(side*.17,.84,0);playerAvatar.add(leg);
    capsule(.12,.35,pants,0,-.23,0,leg);
    const knee=new THREE.Group();knee.position.set(0,-.45,0);leg.add(knee);capsule(.095,.31,pants,0,-.2,0,knee);box(.24,.13,.43,darkMat,0,-.43,.07,knee);
    avatarLimbs[side<0?'legL':'legR']=leg;avatarLimbs[side<0?'kneeL':'kneeR']=knee;
  }
  const handGun=new THREE.Group();handGun.position.set(0,-.5,.12);handGun.rotation.x=Math.PI/2;avatarLimbs.elbowR.add(handGun);
  box(.09,.14,.42,darkMat,0,0,-.08,handGun,false);box(.08,.28,.12,darkMat,0,-.16,.08,handGun,false);
  playerAvatar.traverse(o=>{if(o.isMesh)o.castShadow=true;});
}

// Enterable shops: street entrances + simple interiors away from the city grid
const shops=[
  {name:'なにわコンビニ',x:16.8,z:-38,sign:'コンビニ',color:0x1d7a4f,item:{label:'おにぎりセット',price:500,kind:'heal'}},
  {name:'たこ焼き屋',x:-16.8,z:42,sign:'たこ焼き',color:0xc62828,item:{label:'たこ焼き大盛り',price:700,kind:'heal'}},
  {name:'うどん食堂',x:106.8,z:-42,sign:'うどん',color:0xef6c00,item:{label:'肉うどん定食',price:900,kind:'healArmor'}},
  {name:'薬局・回復',x:-106.8,z:-132,sign:'薬局',color:0x1565c0,item:{label:'救急セット',price:1200,kind:'full'}},
  {name:'スポーツ用品店',x:196.8,z:132,sign:'スポーツ',color:0x00838f,item:{label:'防具ベスト',price:2500,kind:'armor'}},
  {name:'カフェなにわ',x:-196.8,z:-42,sign:'カフェ',color:0x6d4c41,item:{label:'濃いコーヒー',price:600,kind:'stamina'}},
];
shops.forEach((shop,i)=>{
  shop.interior=new THREE.Vector3(700+i*90,0,700);shop.returnPos=new THREE.Vector3(shop.x>0?shop.x-3:shop.x+3,0,shop.z);
  const side=shop.x>0?1:-1;
  const facade=box(1.2,7.2,18,new THREE.MeshStandardMaterial({color:0xd8d0bf,roughness:.85}),shop.x+side*2.2,3.6,shop.z);
  colliders.push({minX:Math.min(shop.x,shop.x+side*3),maxX:Math.max(shop.x,shop.x+side*3),minZ:shop.z-9,maxZ:shop.z+9});
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(13,4.6),glassMat);glass.position.set(shop.x+side*1.55,2.7,shop.z);glass.rotation.y=side>0?-Math.PI/2:Math.PI/2;scene.add(glass);
  const door=new THREE.Mesh(new THREE.PlaneGeometry(3.2,4.4),new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:.72}));
  door.position.set(shop.x+side*1.5,2.2,shop.z);door.rotation.y=side>0?-Math.PI/2:Math.PI/2;scene.add(door);shop.door=door;shop.doorBaseZ=shop.z;shop.doorOpen=0;
  const entryRing=new THREE.Mesh(new THREE.TorusGeometry(1.7,.07,8,28),new THREE.MeshBasicMaterial({color:0x55e58a,transparent:true,opacity:.75}));
  entryRing.rotation.x=Math.PI/2;entryRing.position.set(shop.returnPos.x,.09,shop.z);scene.add(entryRing);shop.entryRing=entryRing;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(13,3.6),new THREE.MeshBasicMaterial({map:signTexture(shop.sign,'#'+shop.color.toString(16).padStart(6,'0'))}));
  sign.position.set(shop.x+side*1.45,6.3,shop.z);sign.rotation.y=side>0?-Math.PI/2:Math.PI/2;scene.add(sign);
  box(3,.18,18,new THREE.MeshStandardMaterial({color:shop.color,roughness:.7}),shop.x+side*.4,5.15,shop.z);
  // Interior room
  const c=shop.interior,floorMat=new THREE.MeshStandardMaterial({map:groundTex,color:0xe4ddca,roughness:.7});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(26,18),floorMat);floor.rotation.x=-Math.PI/2;floor.position.set(c.x,.02,c.z);floor.receiveShadow=true;scene.add(floor);
  const wallMat=new THREE.MeshStandardMaterial({color:0xe9e1cf,roughness:.92});
  box(26,6,.5,wallMat,c.x,3,c.z-9);box(26,6,.5,wallMat,c.x,3,c.z+9);box(.5,6,18,wallMat,c.x-13,3,c.z);box(.5,6,18,wallMat,c.x+13,3,c.z);
  box(26,.35,18,whiteMat,c.x,6.1,c.z,scene,false);
  for(let lx=-9;lx<=9;lx+=6)box(3.6,.12,1.1,new THREE.MeshBasicMaterial({color:0xfff6d8}),c.x+lx,5.88,c.z,scene,false);
  const light=new THREE.PointLight(0xfff1cf,55,34,1.7);light.position.set(c.x,5.2,c.z);scene.add(light);
  // Shelves with colourful goods and a counter
  for(let row=0;row<3;row++)for(let sx=-8;sx<=8;sx+=4){
    box(3.2,2.1,.8,steelMat,c.x+sx,1.05,c.z-4+row*3.4);
    for(let item=0;item<6;item++)box(.38,.55,.32,new THREE.MeshStandardMaterial({color:schoice(carColors),roughness:.65}),c.x+sx-1.25+item*.5,1.35+((item+row)%2)*.62,c.z-4+row*3.4+(row===2?.48:-.48),scene,false);
  }
  box(10,1.15,1.4,new THREE.MeshStandardMaterial({color:shop.color,roughness:.6}),c.x,0.58,c.z+6.4);
  const menu=new THREE.Mesh(new THREE.PlaneGeometry(8,2.4),new THREE.MeshBasicMaterial({map:signTexture(shop.item.label,'#263238')}));menu.position.set(c.x,4.25,c.z+8.68);menu.rotation.y=Math.PI;scene.add(menu);
  for(const px of[-8,8]){const poster=new THREE.Mesh(new THREE.PlaneGeometry(4.6,2.8),new THREE.MeshBasicMaterial({map:signTexture(shop.sign,'#'+shop.color.toString(16).padStart(6,'0'))}));poster.position.set(c.x+px,3.5,c.z-8.68);scene.add(poster);}
  box(5,2.5,.7,glassMat,c.x-9.5,1.25,c.z+7.8,scene,false);
  const clerk=new THREE.Group();clerk.position.set(c.x+2,0,c.z+7.7);clerk.rotation.y=Math.PI;scene.add(clerk);
  box(.58,.8,.34,new THREE.MeshStandardMaterial({color:shop.color,roughness:.9}),0,1.18,0,clerk);
  const ch=new THREE.Mesh(new THREE.SphereGeometry(.24,16,12),skinMats[1]);ch.position.y=1.82;clerk.add(ch);
  const cf=new THREE.Mesh(new THREE.PlaneGeometry(.34,.34),faceMats[1]);cf.position.set(0,1.81,.228);clerk.add(cf);
  const exitMat=new THREE.Mesh(new THREE.PlaneGeometry(4,2),new THREE.MeshBasicMaterial({color:0x2e7d52}));exitMat.rotation.x=-Math.PI/2;exitMat.position.set(c.x,.06,c.z+7.6);scene.add(exitMat);
  shop.counterPos=new THREE.Vector3(c.x,0,c.z+5.2);shop.exitPos=new THREE.Vector3(c.x,0,c.z+7.6);shop.entrancePos=new THREE.Vector3(c.x,0,c.z+5.8);
});

// Missions: sequential objectives with markers and cash rewards
const missionMarker=new THREE.Group();scene.add(missionMarker);
{
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(2.4,2.4,15,24,1,true),new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.24,side:THREE.DoubleSide,depthWrite:false}));
  beam.position.y=7.5;missionMarker.add(beam);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.5,.13,8,36),new THREE.MeshBasicMaterial({color:0xffd23f}));
  ring.rotation.x=Math.PI/2;ring.position.y=.18;missionMarker.add(ring);
}
const missionDefs=[
  {kind:'delivery',title:'荷物を受け取る',target:new THREE.Vector3(90,0,-90),reward:0},
  {kind:'delivery',title:'荷物をミナミへ届ける',target:new THREE.Vector3(-90,0,90),reward:6000},
  {kind:'taxi',title:'タクシー客を迎えに行く（車で）',target:new THREE.Vector3(180,0,0),reward:0,needCar:true},
  {kind:'taxi',title:'客をキタ方面へ送る（車で）',target:new THREE.Vector3(0,0,-270),reward:9000,needCar:true},
  {kind:'shop',title:'店で買い物する',target:new THREE.Vector3(16.8,0,-38),reward:3000,shop:true},
  {kind:'collect',title:'配達バッグを3つ集める',targets:[new THREE.Vector3(90,0,90),new THREE.Vector3(180,0,90),new THREE.Vector3(180,0,180)],reward:8000},
  {kind:'photo',title:'塔の前で写真スポットに立つ',target:new THREE.Vector3(-45,0,18),reward:4500,hold:3},
  {kind:'race',title:'チェックポイントへ急げ（車で）',target:new THREE.Vector3(-270,0,-180),reward:12000,needCar:true,timeLimit:75},
  {kind:'highway',title:'高速道路の入口へ行く',target:new THREE.Vector3(115,0,438),reward:5000},
  {kind:'escape',title:'手配を振り切る',target:new THREE.Vector3(-360,0,360),reward:10000},
];
let missionIndex=0,missionTimer=0,missionCheckpoint=0,missionHold=0,missionHadWanted=false;
function currentMission(){return missionDefs[missionIndex%missionDefs.length];}
function missionTarget(){const m=currentMission();return m.targets?m.targets[Math.min(missionCheckpoint,m.targets.length-1)]:m.target;}
function missionTimeLeft(){const m=currentMission();return m.timeLimit?Math.max(0,m.timeLimit-missionTimer):null;}
function resetMissionState(){missionTimer=0;missionCheckpoint=0;missionHold=0;missionHadWanted=player.wanted>0;}
function completeMission(){
  const m=currentMission();
  if(m.reward){player.money+=m.reward;message(`ミッション完了 ¥${m.reward.toLocaleString('ja-JP')}`,3);beep(880,.16,'sine',.09);setTimeout(()=>beep(1320,.2,'sine',.08),130);}
  else message('次の目的地へ',2);
  missionIndex++;resetMissionState();
}
function failMission(reason){message(reason,3);beep(220,.25,'sawtooth',.07,-80);resetMissionState();}
function updateMission(dt){
  const m=currentMission(),target=missionTarget();missionTimer+=dt;
  missionMarker.position.copy(target);missionMarker.rotation.y+=dt*1.4;
  missionMarker.visible=player.insideShop<0&&m.kind!=='escape';
  if(m.timeLimit&&missionTimer>m.timeLimit){failMission('時間切れ。もう一度挑戦');return;}
  if(player.insideShop>=0)return;
  if(m.kind==='escape'){
    if(player.wanted>0)missionHadWanted=true;
    if(missionHadWanted&&player.wanted===0)completeMission();
    else if(!missionHadWanted&&Math.random()<dt*.35)message('手配度が付いたら、警察を振り切って');
    return;
  }
  const dist=player.pos.distanceTo(target);
  if(dist<4.6){
    if(m.needCar&&player.mode!=='drive'){if(Math.random()<dt*.7)message('車で来て');return;}
    if(m.shop)return; // completes on purchase
    if(m.kind==='photo'){
      const speed=player.mode==='walk'?player.vel.length():99;
      if(speed<1.2){missionHold+=dt;if(Math.random()<dt*2)message(`そのまま… ${Math.ceil(m.hold-missionHold)}`,.7);
        if(missionHold>=m.hold)completeMission();}
      else missionHold=0;
      return;
    }
    if(m.kind==='collect'&&missionCheckpoint<m.targets.length-1){
      missionCheckpoint++;message(`配達バッグ ${missionCheckpoint}/${m.targets.length}`,2);beep(760,.12,'sine',.07);return;
    }
    completeMission();
  }else missionHold=0;
}

// Day/night + weather
const worldState={hour:10.2,weather:'clear',weatherTimer:75,rainAmount:0};
const rainCount=1300,rainGeo=new THREE.BufferGeometry(),rainPos=new Float32Array(rainCount*3);
for(let i=0;i<rainCount;i++){rainPos[i*3]=rand(-55,55);rainPos[i*3+1]=rand(0,48);rainPos[i*3+2]=rand(-55,55);}
rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xcfe6ff,size:.14,transparent:true,opacity:0,depthWrite:false}));
rain.frustumCulled=false;scene.add(rain);
const headlight=new THREE.SpotLight(0xfff2c4,0,85,.48,.55,1.25);scene.add(headlight,headlight.target);
const moon=new THREE.Mesh(new THREE.SphereGeometry(18,18,14),new THREE.MeshBasicMaterial({color:0xf4f1dc,fog:false}));
moon.position.set(-420,330,-620);scene.add(moon);

// Synthesized audio
let audioCtx=null,engineOsc=null,engineGain=null,ambienceGain=null,rainGain=null,skidGain=null;
function initAudio(){
  if(audioCtx)return;try{audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    engineOsc=audioCtx.createOscillator();engineGain=audioCtx.createGain();engineOsc.type='sawtooth';engineGain.gain.value=0;
    const filter=audioCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;
    engineOsc.connect(filter).connect(engineGain).connect(audioCtx.destination);engineOsc.start();
    const noiseBuf=audioCtx.createBuffer(1,audioCtx.sampleRate*2,audioCtx.sampleRate),nd=noiseBuf.getChannelData(0);
    for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
    const mkNoise=(freq,type,gain)=>{const src=audioCtx.createBufferSource();src.buffer=noiseBuf;src.loop=true;const f=audioCtx.createBiquadFilter();f.type=type;f.frequency.value=freq;const g=audioCtx.createGain();g.gain.value=gain;src.connect(f).connect(g).connect(audioCtx.destination);src.start();return g;};
    ambienceGain=mkNoise(520,'lowpass',.018);rainGain=mkNoise(2600,'bandpass',0);skidGain=mkNoise(1150,'bandpass',0);
  }catch(e){}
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
  if(effects.length>190)return;
  for(let i=0;i<n;i++){
    const m=new THREE.Mesh(new THREE.SphereGeometry(rand(.05,.13),7,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.85}));
    m.position.copy(pos);scene.add(m);
    effects.push({obj:m,life:rand(.35,.75),vel:new THREE.Vector3(rand(-speed,speed),rand(.5,speed),rand(-speed,speed))});
  }
}
function killPed(ped,cause){
  if(ped.dead)return;ped.dead=true;ped.fall=0;ped.flee=0;ped.panic=0;ped.group.rotation.z=rand(-.25,.25);player.money+=Math.floor(rand(300,1800));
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
    $('btnEnter').textContent='乗る';player.vel.set(0,0,0);message('車から降りた');beep(220,.08,'square',.05);noiseBurst(.07,.07,460);
    return;
  }
  const car=nearestCar();
  if(!car){message('近くに乗れる車がない');return;}
  if(Math.abs(car.speed)>7){message('速すぎて乗れない。止まっている車へ');return;}
  player.mode='drive';player.car=car;player.vel.set(0,0,0);car.ai=false;car.speed=0;noiseBurst(.08,.08,500);document.body.classList.add('driving');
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
  tracer(player.view==='first'?new THREE.Vector3(.25,-.18,-1).applyMatrix4(camera.matrixWorld):player.pos.clone().add(new THREE.Vector3(Math.sin(player.faceAngle)*.7,1.35,Math.cos(player.faceAngle)*.7)),end);
  if(hits.length){
    const u=hits[0].object.userData;
    if(u.kind==='ped'){puff(end,0x9e2a2a,9,1.8);killPed(u.ped,'gun');}
    else if(u.kind==='car'){puff(end,0xffd27a,7,2);u.car.health-=18;addWanted(1);noiseBurst(.08,.12,900);
      if(u.car.health<=0&&!u.car.dead){u.car.dead=true;u.car.speed=0;puff(u.car.group.position.clone().add(new THREE.Vector3(0,1,0)),0x333333,28,3);noiseBurst(.5,.35,500);}}
    else puff(end,0xd8d2c4,6,1.4);
  }
  for(const ped of peds)if(!ped.dead&&ped.group.position.distanceTo(player.pos)<48){
    const d=ped.group.position.distanceTo(player.pos);ped.panic=rand(2.5,5);ped.flee=d<30?rand(3,5.5):0;ped.crouch=d>=30?rand(.8,1.6):0;
    ped.angle=Math.atan2(ped.group.position.x-player.pos.x,ped.group.position.z-player.pos.z)+rand(-.55,.55);
  }
  if(Math.random()<.45)beep(rand(880,1250),.28,'sine',.025,-420);
  if(player.ammo===0)setTimeout(reload,250);
}
function endGame(title,text){
  if(player.dead)return;player.dead=true;$('endTitle').textContent=title;$('endText').textContent=text;$('end').classList.remove('hidden');
  if(engineGain)engineGain.gain.value=0;
}
function spawnPolice(){
  const wantedCars=cars.filter(c=>c.police&&!c.dead);
  const need=player.wanted===0?0:Math.min(8,player.wanted+2);
  while(wantedCars.length<need){
    const a=rand(Math.PI*2),dist=rand(75,115);
    const x=clamp(player.pos.x+Math.cos(a)*dist,-430,430),z=clamp(player.pos.z+Math.sin(a)*dist,-430,430);
    const road=ROADS.reduce((p,r)=>Math.abs(r-x)<Math.abs(p-x)?r:p,0);
    const car=makeCar(road+5,z,0,{police:true,ai:false});car.speed=8;
    if(player.wanted>=3&&wantedCars.length%3===2){car.roadblock=7;car.group.position.set(clamp(player.pos.x+rand(-45,45),-430,430),0,clamp(player.pos.z+rand(-45,45),-430,430));car.angle=rand(Math.PI*2);car.speed=0;}
    wantedCars.push(car);
  }
  if(player.wanted===0)for(const c of cars.filter(c=>c.police)){scene.remove(c.group);c.dead=true;}
}


function toggleView(){
  player.view=player.view==='third'?'first':player.view==='first'?'far':'third';
  document.body.classList.toggle('first',player.view==='first');
  message(player.view==='first'?'一人称視点':player.view==='far'?'三人称（遠）':'三人称視点',1.2);
  beep(520,.06,'sine',.04);
}
function nearestShopEntrance(){
  let best=-1,bd=5.2;
  shops.forEach((shop,i)=>{const d=Math.hypot(player.pos.x-shop.returnPos.x,player.pos.z-shop.returnPos.z);if(d<bd){bd=d;best=i;}});
  return best;
}
function interact(){
  if(!started||player.dead)return;
  if(player.insideShop>=0){
    const shop=shops[player.insideShop];
    if(player.pos.distanceTo(shop.exitPos)<3.4){
      player.insideShop=-1;player.vel.set(0,0,0);player.pos.copy(shop.returnPos);player.yaw=shop.x>0?Math.PI/2:-Math.PI/2;message('店を出た');beep(300,.07,'sine',.05);return;
    }
    if(player.pos.distanceTo(shop.counterPos)<4.4){
      const item=shop.item||{label:'回復アイテム',price:500,kind:'heal'};
      if(player.money<item.price){message(`お金が足りない（¥${item.price.toLocaleString('ja-JP')}必要）`);beep(180,.12,'square',.05);return;}
      player.money-=item.price;
      if(item.kind==='heal')player.health=clamp(player.health+55,0,100);
      else if(item.kind==='healArmor'){player.health=clamp(player.health+70,0,100);player.armor=clamp(player.armor+20,0,100);}
      else if(item.kind==='full'){player.health=100;player.armor=clamp(player.armor+35,0,100);player.ammo=12;}
      else if(item.kind==='armor')player.armor=100;
      else if(item.kind==='stamina'){player.health=clamp(player.health+25,0,100);player.stamina=100;}
      message(`${item.label}を買った（¥${item.price.toLocaleString('ja-JP')}）`,2.4);beep(740,.12,'sine',.07);setTimeout(()=>beep(980,.1,'sine',.05),90);
      if(currentMission().shop)completeMission();
      return;
    }
    message('カウンターで買える。緑のマットで外へ');return;
  }
  const idx=nearestShopEntrance();
  if(idx>=0&&player.mode==='walk'){
    const shop=shops[idx];player.insideShop=idx;player.vel.set(0,0,0);player.pos.copy(shop.entrancePos);player.yaw=0;player.elevated=false;
    message(`${shop.name}：${shop.item.label} ¥${shop.item.price.toLocaleString('ja-JP')}`,3);beep(660,.1,'sine',.06);noiseBurst(.06,.05,900);return;
  }
  const car=nearestCar(6);
  if(car&&player.mode==='walk')message('「乗る」で運転できる');
  else message('黄色いマーカーが次の目的地');
}
function interactLabel(){
  if(player.insideShop>=0){
    const shop=shops[player.insideShop];
    if(player.pos.distanceTo(shop.exitPos)<3.4)return '出る';
    if(player.pos.distanceTo(shop.counterPos)<4.4)return `買う ¥${(shop.item?.price||500).toLocaleString('ja-JP')}`;
    return '調べる';
  }
  return nearestShopEntrance()>=0?'店に入る':'調べる';
}

// Input
addEventListener('keydown',e=>{keys[e.code]=true;
  if(e.code==='KeyF')toggleCar();if(e.code==='KeyR')reload();
  if(e.code==='KeyV')toggleView();if(e.code==='KeyE')interact();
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
  const dx=e.clientX-lastLook.x,dy=e.clientY-lastLook.y;
  player.yaw-=dx*.0056;player.pitch=clamp(player.pitch-dy*.0048,-1.2,1.2);
  lookVel.x=-dx*.0018;lookVel.y=-dy*.0015;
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
holdButton('btnView',()=>toggleView());
holdButton('btnInteract',()=>interact());
holdButton('btnRun',()=>runHeld=true,()=>runHeld=false);
holdButton('btnHand',()=>handbrake=true,()=>handbrake=false);
holdButton('btnGas',()=>gas=true,()=>gas=false);
holdButton('btnBrake',()=>brake=true,()=>brake=false);
$('startBtn').addEventListener('click',()=>{started=true;initAudio();audioCtx?.resume();$('start').style.display='none';message('左スティックで歩く。「視点」で一人称／三人称',3.5);});
$('restartBtn').addEventListener('click',()=>location.reload());
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

// Updates
function angleLerp(a,b,t){let d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return a+d*clamp(t,0,1);}
function cameraCollide(pos,target){
  if(player.insideShop>=0){pos.x=clamp(pos.x,target.x-11,target.x+11);pos.z=clamp(pos.z,target.z-7.5,target.z+7.5);pos.y=clamp(pos.y,.6,5.4);return pos;}
  for(let k=0;k<3;k++)for(const c of colliders){
    if(pos.x>c.minX-.4&&pos.x<c.maxX+.4&&pos.z>c.minZ-.4&&pos.z<c.maxZ+.4&&pos.y<28){
      pos.lerp(target,.38);pos.y+=.7;
    }
  }
  pos.y=Math.max(pos.y,.55);return pos;
}
function updatePlayer(dt,now){
  if(player.reloading>0){player.reloading-=dt;if(player.reloading<=0){player.ammo=12;message('装填完了',.8);}}
  if(firing)shoot(now);
  if(!lookPointer&&document.pointerLockElement!==renderer.domElement){
    player.yaw+=lookVel.x;player.pitch=clamp(player.pitch+lookVel.y,-1.2,1.2);
    lookVel.x*=Math.pow(.001,dt);lookVel.y*=Math.pow(.001,dt);
  }
  const inputX=clamp(joy.x+((keys.KeyD?1:0)-(keys.KeyA?1:0)),-1,1);
  const inputY=clamp(joy.y+((keys.KeyS?1:0)-(keys.KeyW?1:0)),-1,1);
  if(player.mode==='walk'){
    const wantRun=keys.ShiftLeft||keys.ShiftRight||runHeld;
    const run=wantRun&&player.stamina>2;
    player.stamina=clamp(player.stamina+(run&&player.vel.length()>4?-11*dt:8*dt),0,100);
    if(wantRun&&!run&&Math.random()<dt*.8)message('疲れた。少し歩いて回復',1.2);
    const speed=run?8.4:5.0;
    const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
    const r=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));
    const move=new THREE.Vector3().addScaledVector(f,-inputY).addScaledVector(r,inputX);
    if(move.lengthSq()>1)move.normalize();
    const moving=move.length();
    const desiredVel=move.clone().multiplyScalar(speed);
    const accel=moving>.05?(run?7.5:10):12;
    player.vel.lerp(desiredVel,1-Math.exp(-accel*dt));
    if(player.vel.lengthSq()<.002&&moving<.05)player.vel.set(0,0,0);
    player.moveAmount=clamp(player.vel.length()/8.4,0,1);
    player.pos.addScaledVector(player.vel,dt);
    if(player.vel.length()>.35){
      const targetFace=firing?Math.atan2(f.x,f.z):Math.atan2(player.vel.x,player.vel.z);
      player.faceAngle=angleLerp(player.faceAngle,targetFace,1-Math.pow(.00001,dt));
      const prevStep=Math.sin(stepPhase);
      bob+=dt*(4.2+player.vel.length()*1.05);stepPhase=bob;
      if(prevStep>-.15&&Math.sin(stepPhase)<=-.15&&player.onGround){
        noiseBurst(.055,run?.075:.045,520);beep(run?92:78,.045,'sine',.018,-18);
      }
    }else bob=lerp(bob,Math.round(bob/Math.PI)*Math.PI,dt*7);
    const gy=player.insideShop>=0?0:groundHeight(player.pos,player.pos.y,player.elevated);
    if(player.pos.y>gy+.02||!player.onGround){
      player.vy-=18*dt;player.pos.y+=player.vy*dt;
      if(player.pos.y<=gy){player.pos.y=gy;player.landDip=clamp(-player.vy/22,0,.32);player.vy=0;player.onGround=true;player.elevated=gy>4;noiseBurst(.07,.06,420);}
    }else{player.pos.y=gy;player.onGround=true;player.elevated=gy>4;}
    if(player.insideShop>=0){
      const c=shops[player.insideShop].interior;
      player.pos.x=clamp(player.pos.x,c.x-12.1,c.x+12.1);player.pos.z=clamp(player.pos.z,c.z-8.1,c.z+8.1);
      if(Math.abs(player.pos.x-c.x)<5.4&&player.pos.z>c.z+5.35&&player.pos.z<c.z+7.4)player.pos.z=c.z+5.35;
    }else{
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
    }
    // Avatar + walk cycle
    playerAvatar.visible=player.view!=='first';
    playerAvatar.position.set(player.pos.x,player.pos.y+Math.abs(Math.sin(bob))*.055*player.moveAmount,player.pos.z);
    playerAvatar.rotation.y=player.faceAngle;
    playerAvatar.rotation.x=player.moveAmount*(run?.09:.045);
    const swing=Math.sin(bob)*.78*player.moveAmount;
    avatarLimbs.legL.rotation.x=-swing;avatarLimbs.legR.rotation.x=swing;
    avatarLimbs.armL.rotation.x=swing*.82;
    avatarLimbs.armR.rotation.x=firing?-1.32:-swing*.82;
    const kneeBend=Math.max(0,Math.sin(bob-.7))*.85*player.moveAmount,kneeBend2=Math.max(0,Math.sin(bob+Math.PI-.7))*.85*player.moveAmount;
    avatarLimbs.kneeL.rotation.x=kneeBend;avatarLimbs.kneeR.rotation.x=kneeBend2;
    avatarLimbs.elbowL.rotation.x=-.25-Math.max(0,-swing)*.55;avatarLimbs.elbowR.rotation.x=firing?-.08:-.25-Math.max(0,swing)*.55;
    player.landDip=lerp(player.landDip,0,1-Math.exp(-9*dt));playerAvatar.position.y-=player.landDip;
    avatarLimbs.armR.rotation.z=firing?-.12:0;
    gun.visible=player.view==='first';
    if(player.view==='first'){
      camera.position.set(player.pos.x,player.pos.y+1.68+Math.sin(bob*2)*.026*player.moveAmount,player.pos.z);
      cameraPos.copy(camera.position);
    }else{
      const dist=player.view==='far'?9.6:5.7;
      const target=player.pos.clone();target.y+=1.55;
      const shoulder=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw)).multiplyScalar(player.view==='far'?.45:.82);
      const desired=target.clone().add(shoulder).add(new THREE.Vector3(Math.sin(player.yaw)*Math.cos(player.pitch)*dist,1.08-Math.sin(player.pitch)*dist*.72,Math.cos(player.yaw)*Math.cos(player.pitch)*dist));
      cameraCollide(desired,target);
      cameraPos.lerp(desired,1-Math.exp(-11*dt));
      camera.position.copy(cameraPos);
    }
    if(engineGain)engineGain.gain.value=0;
    if(skidGain)skidGain.gain.value=0;
  }else if(player.car){
    const car=player.car;
    const throttle=clamp((gas||keys.KeyW?1:0)-(brake||keys.KeyS?1:0)-joy.y*.9,-1,1);
    car.steerInput=lerp(car.steerInput||0,clamp(inputX,-1,1),1-Math.exp(-9*dt));const steer=car.steerInput;
    const hand=handbrake||keys.Space;
    if(!car.dead){
      const accel=throttle>0?16.5*(1-Math.max(0,car.speed)/58):24;
      car.speed+=throttle*accel*dt;
      car.speed-=car.speed*(hand?.22:.42)*dt;
      if(hand)car.speed-=car.speed*1.15*dt;
      car.speed=clamp(car.speed,-13,46);if(car.tailMat)car.tailMat.color.setHex(brake||keys.KeyS||throttle<-.15?0xff2630:0x8f1218);
      const steerPower=clamp(Math.abs(car.speed)/11,.16,1.18)/(1+Math.abs(car.speed)/58)*(hand?1.55:1);
      if(Math.abs(car.speed)>.35)car.angle+=steer*dt*steerPower*Math.sign(car.speed);
      const targetSlip=hand?-steer*clamp(Math.abs(car.speed)/34,0,1)*.48:-steer*clamp(Math.abs(car.speed)/60,0,.12);
      car.slip=lerp(car.slip||0,targetSlip,1-Math.pow(.001,dt));
    }else{car.speed=0;car.slip=0;}
    const moveAngle=car.angle+(car.slip||0);
    const dir=new THREE.Vector3(Math.sin(moveAngle),0,Math.cos(moveAngle));
    const forward=new THREE.Vector3(Math.sin(car.angle),0,Math.cos(car.angle));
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
    car.bounce=(car.bounce||0)+dt*(2+Math.abs(car.speed)*.55);
    car.group.rotation.y=car.angle;
    car.group.rotation.z=lerp(car.group.rotation.z,-steer*clamp(Math.abs(car.speed)/42,0,1)*.06,dt*6);
    car.group.rotation.x=lerp(car.group.rotation.x,clamp(-throttle*.018,-.03,.03)+Math.sin(car.bounce)*.004*clamp(Math.abs(car.speed)/20,0,1),dt*7);
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/.39;
    if(car.steering)car.steering.rotation.z=lerp(car.steering.rotation.z,-steer*1.9,dt*10);
    player.pos.copy(car.group.position);player.elevated=car.elevated;
    playerAvatar.visible=false;gun.visible=false;
    const behindYaw=car.angle+Math.PI;
    if(!lookPointer&&Math.abs(car.speed)>2)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.01,dt));
    if(player.view==='first'){
      const side=new THREE.Vector3(Math.cos(car.angle),0,-Math.sin(car.angle));
      const eye=car.group.position.clone().addScaledVector(forward,.18).addScaledVector(side,-.45);
      eye.y+=1.34+Math.sin(car.bounce)*.008;camera.position.copy(eye);cameraPos.copy(eye);
      if(!lookPointer)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.00001,dt));
      player.pitch=lerp(player.pitch,-.025,dt*3);
    }else{
      const dist=player.view==='far'?15.5:10.6;
      const target=car.group.position.clone();target.y+=1.35;
      const desired=target.clone().add(new THREE.Vector3(Math.sin(player.yaw)*Math.cos(player.pitch)*dist,2.15-Math.sin(player.pitch)*dist*.55,Math.cos(player.yaw)*Math.cos(player.pitch)*dist));
      cameraCollide(desired,target);
      cameraPos.lerp(desired,1-Math.pow(.0000001,dt));
      camera.position.copy(cameraPos);
    }
    if(engineOsc){engineOsc.frequency.value=52+Math.abs(car.speed)*4.4+Math.max(0,throttle)*16;engineGain.gain.value=.02+Math.abs(car.speed)*.00125;}
    if(skidGain)skidGain.gain.value=(Math.abs(car.slip||0)>.16&&Math.abs(car.speed)>9)?.055:0;
    if(Math.abs(car.slip||0)>.2&&Math.abs(car.speed)>12&&Math.random()<dt*22)puff(car.group.position.clone().add(new THREE.Vector3(rand(-1,1),.25,rand(-1.6,1.6))),0xe8e8e8,1,1.1);
  }
  const targetFov=72+(player.mode==='drive'&&player.car?clamp(Math.abs(player.car.speed)/46,0,1)*10:player.moveAmount*3.2);
  if(Math.abs(camera.fov-targetFov)>.05){camera.fov=lerp(camera.fov,targetFov,dt*4);camera.updateProjectionMatrix();}
  recoil=Math.max(0,recoil-dt*7);muzzle.intensity=Math.max(0,muzzle.intensity-dt*260);
  shake=Math.max(0,shake-dt*2.4);
  camera.rotation.order='YXZ';
  camera.rotation.y=player.yaw+rand(-shake,shake)*.025;
  camera.rotation.x=player.pitch+recoil*.035+rand(-shake,shake)*.02;
  camera.rotation.z=rand(-shake,shake)*.012;
  gun.position.set(.34,-.34+Math.sin(bob*.7)*.012,-.72+recoil*.09);
  gun.rotation.x=recoil*.16;
  player.health=clamp(player.health+dt*.45,0,100);
  if(player.wanted>0){
    if(player.seenByPolice)player.escapeTimer=0;
    else{
      player.escapeTimer+=dt;
      if(player.escapeTimer>13){
        player.wanted--;player.escapeTimer=0;player.lastCrime=now;
        message(player.wanted?'警察をまきつつある':'手配が解除された');
      }
    }
  }
}

function updateTraffic(dt){
  for(const car of cars){
    if(car===player.car||car.police||car.dead)continue;
    if(!car.ai){car.speed=lerp(car.speed,0,dt*2);continue;}
let targetSpeed=11;
    const ahead=car.group.position.clone().add(new THREE.Vector3(Math.sin(car.angle),0,Math.cos(car.angle)).multiplyScalar(8));
    if(car.group.position.distanceToSquared(player.pos)<67600){
      for(const ped of peds)if(!ped.dead&&ped.group.position.distanceToSquared(ahead)<16)targetSpeed=0;
      if(player.mode==='walk'&&player.pos.distanceToSquared(ahead)<16)targetSpeed=0;
      for(const other of cars)if(other!==car&&other.group.position.distanceToSquared(ahead)<21.2)targetSpeed=Math.min(targetSpeed,Math.max(0,Math.abs(other.speed)-1));
    }
    const phase=signalPhase();
    const axisSignal=car.axis==='z'?phase.ns:phase.ew;
    if(axisSignal!=='green'){
      const coord=car.axis==='z'?car.group.position.z:car.group.position.x;
      const next=ROADS.map(r=>(r-coord)*car.dir).filter(d=>d>5&&d<24).sort((a,b)=>a-b)[0];
      if(next!==undefined)targetSpeed=next<10?0:Math.min(targetSpeed,3.2);
    }
    const prevSpeed=car.speed;car.speed=lerp(car.speed,targetSpeed,dt*(targetSpeed<car.speed?2.6:1.25));
    if(car.tailMat)car.tailMat.color.setHex(targetSpeed<prevSpeed-1.5?0xff2630:0x8f1218);
    if(targetSpeed===0&&prevSpeed>3&&car.group.position.distanceTo(player.pos)<42&&Math.random()<dt*.25)beep(choice([392,440]),.22,'square',.025);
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
    car.group.rotation.y=angleLerp(car.group.rotation.y,car.angle,1-Math.exp(-7*dt));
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
    if(car.roadblock>0){car.roadblock-=dt;car.speed=0;if(car.beacon)car.beacon.intensity=(Math.sin(now*11)>0?22:2);continue;}
    const playerVel=player.mode==='drive'&&player.car?new THREE.Vector3(Math.sin(player.car.angle),0,Math.cos(player.car.angle)).multiplyScalar(player.car.speed):player.vel;
    const intercept=player.pos.clone().addScaledVector(playerVel,clamp(dist/55,0,1.15));
    const toI=intercept.sub(p);toI.y=0;
    // steer around a building directly ahead
    const ahead=p.clone().add(new THREE.Vector3(Math.sin(car.angle),0,Math.cos(car.angle)).multiplyScalar(9));
    let avoid=0;for(const c of colliders){if(ahead.x>c.minX-1&&ahead.x<c.maxX+1&&ahead.z>c.minZ-1&&ahead.z<c.maxZ+1){avoid=(p.x<(c.minX+c.maxX)/2?-1:1)*.85;break;}}
    const desired=Math.atan2(toI.x,toI.z)+avoid;
    let diff=desired-car.angle;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
    car.angle+=clamp(diff,-(player.wanted>=4?2.05:1.65)*dt,(player.wanted>=4?2.05:1.65)*dt);
    const moved=p.distanceTo(car.lastPos);car.lastPos.copy(p);
    if(dist>14&&moved<dt*1.2&&Math.abs(car.speed)>5)car.stuck+=dt;else car.stuck=Math.max(0,car.stuck-dt*2);
    if(car.stuck>.8){car.reverseT=.75;car.stuck=0;}
    car.reverseT=Math.max(0,(car.reverseT||0)-dt);
    const maxSpeed=player.mode==='drive'?40:24;
    car.speed=lerp(car.speed,car.reverseT>0?-8:(dist<7?5:maxSpeed),dt*(car.reverseT>0?3:.9));
    if(car.tailMat)car.tailMat.color.setHex(car.reverseT>0||dist<9?0xff2630:0x8f1218);
    p.x+=Math.sin(car.angle)*car.speed*dt;p.z+=Math.cos(car.angle)*car.speed*dt;
    resolveCollisions(p,1.5,false);car.group.rotation.y=angleLerp(car.group.rotation.y,car.angle,1-Math.exp(-8*dt));car.group.rotation.z=lerp(car.group.rotation.z,clamp(-diff,-1,1)*clamp(Math.abs(car.speed)/40,0,1)*.045,dt*5);
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/.39;
    if(car.beacon)car.beacon.intensity=(Math.sin(now*11)>0?22:2);
    if(dist<3.4&&policeHitCd<=0){
      policeHitCd=1.1;noiseBurst(.18,.2,700);shake=Math.min(1,shake+.45);
      if(player.mode==='drive'&&player.car){player.car.speed*=.55;player.car.health-=10;damagePlayer(4,'警察に捕まった。');}
      else damagePlayer(10,'警察に捕まった。');
    }
  }
  player.seenByPolice=player.wanted>0&&nearest<88&&player.insideShop<0;
  const playerSpeed=player.mode==='drive'&&player.car?Math.abs(player.car.speed):(joy.x||joy.y||keys.KeyW?5:0);
  if(player.wanted>0&&nearest<9&&playerSpeed<2.5){
    player.busted+=dt;message(`逃げて！逮捕まで ${(3-player.busted).toFixed(1)}秒`,.25);
    if(player.busted>3)endGame('逮捕された','警察に囲まれて逃げられなかった。');
  }else player.busted=Math.max(0,player.busted-dt*1.5);
  if(player.wanted>0&&nearest<76&&sirenCd<=0){sirenCd=.62;beep(720,.3,'sine',.032,460);setTimeout(()=>beep(1180,.28,'sine',.026,-460),300);}
}
function updatePeds(dt){
  for(const ped of peds){
    const g=ped.group;
    if(ped.dead){ped.fall=Math.min(1,ped.fall+dt*2.4);g.rotation.x=-Math.PI/2*ped.fall;g.position.y=.25*ped.fall;continue;}
    ped.flee=Math.max(0,ped.flee-dt);ped.panic=Math.max(0,(ped.panic||0)-dt);ped.crouch=Math.max(0,(ped.crouch||0)-dt);ped.stumble=Math.max(0,(ped.stumble||0)-dt);
    let speed=ped.speed,angle=ped.angle;
    if(ped.crouch>0)speed=0;
    else if(ped.flee>0)speed=5.9;
    // dodge the player's car / nearby fast traffic
    if(player.mode==='drive'&&player.car&&Math.abs(player.car.speed)>7){
      const d=g.position.distanceTo(player.car.group.position);
      if(d<13&&d>2.2){ped.flee=Math.max(ped.flee,1.4);ped.panic=Math.max(ped.panic,1.6);
        ped.angle=Math.atan2(g.position.x-player.car.group.position.x,g.position.z-player.car.group.position.z)+choice([-1,1])*rand(.5,1.05);angle=ped.angle;}
      else if(d<=2.2&&Math.abs(player.car.speed)<=12&&ped.stumble<=0){ped.stumble=1.1;ped.crouch=.55;}
    }
    else{
      // Walk along sidewalks, occasionally turn at crossings
      if(Math.random()<dt*.025){ped.axis=ped.axis==='x'?'z':'x';ped.dir=Math.random()<.5?1:-1;}
      angle=ped.axis==='z'?(ped.dir>0?0:Math.PI):(ped.dir>0?Math.PI/2:-Math.PI/2);
      ped.angle=angle;
    }
    g.position.x+=Math.sin(angle)*speed*dt;g.position.z+=Math.cos(angle)*speed*dt;
    if(Math.abs(g.position.x)>445||Math.abs(g.position.z)>445){ped.dir*=-1;ped.angle+=Math.PI;g.position.x=clamp(g.position.x,-442,442);g.position.z=clamp(g.position.z,-442,442);}
    if(g.position.distanceToSquared(player.pos)>90000&&ped.flee<=0){continue;}
    resolveCollisions(g.position,.55,false);
    g.rotation.y=angleLerp(g.rotation.y,angle,1-Math.exp(-(ped.flee>0?10:5)*dt));ped.phase+=dt*speed*2.35*(ped.stride||1);
    const sw=Math.sin(ped.phase)*clamp(speed/4,.3,1)*.74*(ped.stride||1);
    const handsUp=ped.panic>0&&ped.crouch>0;
    ped.limbs.armL.rotation.x=handsUp?-2.75:sw;ped.limbs.armR.rotation.x=handsUp?-2.85:-sw;
    ped.limbs.legL.rotation.x=-sw;ped.limbs.legR.rotation.x=sw;
    ped.limbs.kneeL.rotation.x=Math.max(0,Math.sin(ped.phase-.7))*.9*clamp(speed/4,.25,1);
    ped.limbs.kneeR.rotation.x=Math.max(0,Math.sin(ped.phase+Math.PI-.7))*.9*clamp(speed/4,.25,1);
    ped.limbs.elbowL.rotation.x=handsUp?-.35:-.28-Math.max(0,-sw)*.5;
    ped.limbs.elbowR.rotation.x=handsUp?-.45:-.28-Math.max(0,sw)*.5;
    ped.limbs.armL.rotation.z=handsUp?.45:.07;ped.limbs.armR.rotation.z=handsUp?-.45:-.07;
    const crouchY=ped.crouch>0?.34:0;
    g.position.y=Math.abs(Math.sin(ped.phase))*.045*clamp(speed/3,.35,1.4)-crouchY;
    g.rotation.x=(ped.lean||0)+clamp(speed-2,0,4)*.02+(ped.crouch>0?.38:0)+(ped.stumble>0?Math.sin(ped.stumble*9)*.16:0);
    g.rotation.z=ped.stumble>0?Math.sin(ped.stumble*7)*.13:0;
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

let hornCd=8;
function updateEnvironment(dt,now){
  worldState.hour=(worldState.hour+dt/45)%24;
  worldState.weatherTimer-=dt;
  if(worldState.weatherTimer<=0){
    worldState.weatherTimer=rand(80,150);
    const roll=Math.random();worldState.weather=roll<.52?'clear':roll<.8?'cloud':'rain';
    if(started)message(worldState.weather==='rain'?'雨が降ってきた':worldState.weather==='cloud'?'曇ってきた':'晴れてきた',2);
  }
  const rainTarget=worldState.weather==='rain'?1:0;
  worldState.rainAmount=lerp(worldState.rainAmount,rainTarget,dt*.55);
  const sunArc=Math.sin((worldState.hour-6)/12*Math.PI);
  const day=clamp(sunArc*1.7+.18,0,1),dusk=clamp(1-Math.abs(sunArc)*2.6,0,1)*(worldState.hour>5&&worldState.hour<20?1:0);
  const cloud=worldState.weather==='clear'?0:worldState.weather==='cloud'?.55:.85;
  const top=new THREE.Color(0x071426).lerp(new THREE.Color(0x4f8fc7),day).lerp(new THREE.Color(0x71879a),cloud*.55);
  const mid=new THREE.Color(0x16263e).lerp(new THREE.Color(0xa9cfe8),day).lerp(new THREE.Color(0xf2a56b),dusk*.45);
  const bot=new THREE.Color(0x1b2433).lerp(new THREE.Color(0xe8e2cf),day).lerp(new THREE.Color(0xffc38a),dusk*.35);
  skyUniforms.top.value.copy(top);skyUniforms.mid.value.copy(mid);skyUniforms.bot.value.copy(bot);
  scene.background.copy(mid);scene.fog.color.copy(mid);
  scene.fog.near=lerp(90,185,day)*(1-cloud*.28);scene.fog.far=lerp(430,780,day)*(1-cloud*.32);
  hemi.intensity=lerp(.34,1.65,day)*(1-cloud*.28);
  sun.intensity=lerp(.08,3.25,day)*(1-cloud*.62);
  sun.color.set(0xffb36b).lerp(new THREE.Color(0xfff2d5),clamp(day,0,1));
  const sunAngle=(worldState.hour-6)/12*Math.PI;
  sun.position.set(player.pos.x+Math.cos(sunAngle)*260,Math.max(28,Math.sin(sunAngle)*300),player.pos.z+120);
  sun.target.position.copy(player.pos);
  moon.visible=day<.55;moon.position.set(player.pos.x-360,300,player.pos.z-560);
  sunSprite.position.set(player.pos.x+Math.cos(sunAngle)*760,Math.max(35,Math.sin(sunAngle)*620),player.pos.z+330);
  sunSprite.material.opacity=clamp(day+.25,0,1)*(1-cloud*.82);
  starMat.opacity=clamp(.75-day,0,.8)*(1-cloud*.85);
  if(window.__cloudMat)window.__cloudMat.opacity=lerp(.88,.45,cloud);
  if(window.__puddleMat)window.__puddleMat.opacity=worldState.rainAmount*.58;
  const night=clamp(1-day*1.35,0,1);
  headlight.intensity=started?night*(player.mode==='drive'?260:55):0;
  if(player.mode==='drive'&&player.car){const c=player.car.group.position,f=new THREE.Vector3(Math.sin(player.car.angle),0,Math.cos(player.car.angle));
    headlight.position.copy(c).addScaledVector(f,2.2);headlight.position.y+=1.05;
    headlight.target.position.copy(c).addScaledVector(f,42);headlight.target.position.y=.4;
    if(player.car.lightMat)player.car.lightMat.color.setHex(night>.25?0xfff8d8:0xfff6c9);
  }else{headlight.position.copy(camera.position);const d=new THREE.Vector3();camera.getWorldDirection(d);headlight.target.position.copy(camera.position).addScaledVector(d,32);}
  for(const mat of buildingMats)mat.emissiveIntensity=lerp(.34,0,day);
  roadMat.roughness=lerp(.88,.38,worldState.rainAmount);
  roadMat.metalness=lerp(.03,.24,worldState.rainAmount);roadMat.envMapIntensity=lerp(.55,1.45,worldState.rainAmount);
  rain.material.opacity=worldState.rainAmount*.62;rain.visible=worldState.rainAmount>.02;
  if(rain.visible){
    const arr=rainGeo.attributes.position.array;
    for(let i=0;i<rainCount;i++){
      arr[i*3+1]-=dt*34;arr[i*3]+=dt*4;
      if(arr[i*3+1]<0){arr[i*3]=camera.position.x+rand(-58,58);arr[i*3+1]=camera.position.y+rand(22,48);arr[i*3+2]=camera.position.z+rand(-58,58);}
    }
    rainGeo.attributes.position.needsUpdate=true;
  }
  if(ambienceGain)ambienceGain.gain.value=started?.014+day*.008:0;
  if(rainGain)rainGain.gain.value=worldState.rainAmount*.045;
  hornCd-=dt;
  if(started&&worldState.weather==='rain'&&Math.random()<dt*.018){noiseBurst(1.4,.16,180);shake=Math.min(1,shake+.12);}
  if(started&&hornCd<=0){hornCd=rand(7,18);if(cars.some(c=>!c.police&&c.group.position.distanceTo(player.pos)<55))beep(choice([392,440,494]),.32,'square',.022);}
}
function updateShopDoors(dt,now){
  shops.forEach((shop,i)=>{
    const near=player.insideShop<0&&player.pos.distanceTo(shop.returnPos)<6;
    shop.doorOpen=lerp(shop.doorOpen||0,near?1:0,1-Math.exp(-7*dt));
    if(shop.door)shop.door.position.z=shop.doorBaseZ+shop.doorOpen*2.55;
    if(shop.entryRing){shop.entryRing.rotation.z+=dt*1.6;const sc=1+Math.sin(now*3.2+i)*.07;shop.entryRing.scale.set(sc,sc,1);}
  });
}
function placeName(){
  if(player.insideShop>=0)return shops[player.insideShop].name;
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
  const c=$('minimap'),x=c.getContext('2d'),S=c.width,range=390,scale=S/range;
  x.clearRect(0,0,S,S);
  const grad=x.createRadialGradient(S/2,S/2,10,S/2,S/2,S/2);grad.addColorStop(0,'rgba(54,82,62,.96)');grad.addColorStop(1,'rgba(22,38,34,.96)');
  x.fillStyle=grad;x.fillRect(0,0,S,S);
  const px=v=>S/2+(v-player.pos.x)*scale,pz=v=>S/2+(v-player.pos.z)*scale;
  x.fillStyle='rgba(70,160,210,.9)';x.fillRect(px(256),0,72*scale,S);
  x.fillStyle='rgba(70,160,210,.75)';x.fillRect(0,0,Math.max(0,px(-455)),S);
  x.strokeStyle='rgba(255,255,255,.62)';x.lineWidth=5;x.lineCap='round';
  for(const r of ROADS){
    x.beginPath();x.moveTo(px(r),0);x.lineTo(px(r),S);x.stroke();
    x.beginPath();x.moveTo(0,pz(r));x.lineTo(S,pz(r));x.stroke();
  }
  x.strokeStyle='#ffd23f';x.lineWidth=4;x.strokeRect(px(-EXP),pz(-EXP),EXP*2*scale,EXP*2*scale);
  const blip=(wx,wz,color,r=3)=>{const bx=clamp(px(wx),8,S-8),by=clamp(pz(wz),8,S-8);x.fillStyle=color;x.beginPath();x.arc(bx,by,r,0,7);x.fill();x.strokeStyle='rgba(0,0,0,.65)';x.lineWidth=1;x.stroke();};
  for(const shop of shops)blip(shop.returnPos.x,shop.returnPos.z,'#55e58a',4);
  for(const car of cars){if(car.dead)continue;if(car.police)blip(car.group.position.x,car.group.position.z,Math.sin(performance.now()/180)>0?'#ff3333':'#3377ff',4.5);}
  const mt=missionTarget();if(currentMission().kind!=='escape')blip(mt.x,mt.z,'#ffd23f',6);
  x.fillStyle='#fff';x.font='900 13px sans-serif';x.textAlign='center';x.fillText('N',S/2,16);
  x.save();x.translate(S/2,S/2);
  const heading=player.mode==='drive'&&player.car?player.car.angle:player.faceAngle;
  x.rotate(Math.atan2(Math.sin(heading),-Math.cos(heading))+Math.PI);
  x.fillStyle='#fff';x.strokeStyle='#111';x.lineWidth=1.5;x.beginPath();x.moveTo(0,-9);x.lineTo(6,7);x.lineTo(0,3.5);x.lineTo(-6,7);x.closePath();x.fill();x.stroke();x.restore();
}
let hudCd=0;
function updateHUD(dt){
  hudCd-=dt;if(hudCd>0)return;hudCd=.12;
  $('stars').textContent='★'.repeat(player.wanted)+'☆'.repeat(5-player.wanted);
  $('stars').style.color=player.wanted?'#ffd23f':'#fff';
  $('health').style.width=player.health+'%';
  $('armor').style.width=player.armor+'%';
  const hh=Math.floor(worldState.hour),mm=Math.floor((worldState.hour-hh)*60);
  $('clock').textContent=`${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')} ${worldState.weather==='rain'?'雨':worldState.weather==='cloud'?'曇り':'晴れ'}`;
  const mission=currentMission();
  $('objectiveText').textContent=mission.title;
  const timeLeft=missionTimeLeft();
  $('objectiveDist').textContent=player.insideShop>=0?'店の中':mission.kind==='escape'?(player.wanted?'警察の視界を切ろう':'手配度が付いたら逃げ切ろう'):`目的地まで ${Math.round(player.pos.distanceTo(missionTarget()))}m${timeLeft!==null?` ／ 残り${Math.ceil(timeLeft)}秒`:''}${mission.kind==='collect'?` ／ ${missionCheckpoint}/${mission.targets.length}`:''}`;
  $('btnInteract').textContent=interactLabel();
  $('money').textContent='¥'+player.money.toLocaleString('ja-JP');
  $('place').textContent=placeName();
  $('ammo').textContent=player.mode==='drive'?'運転中':`${player.ammo} / ∞`;
  $('speed').textContent=player.mode==='drive'&&player.car?`${Math.round(Math.abs(player.car.speed)*3.6)} km/h`:(player.stamina<96?`スタミナ ${Math.round(player.stamina)}`:'');
  drawMinimap();
}
const clock=new THREE.Clock();let qualityTimer=0,qualityFrames=0,cullTimer=0;
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.05),now=performance.now()/1000;
  if(started&&!player.dead){
    updatePlayer(dt,now);updateTraffic(dt);updatePolice(dt,now);updatePeds(dt);updateCarCollisions(dt);updateMission(dt);
  }else{
    // Slow menu orbit
    const t=now*.045;camera.position.set(Math.sin(t)*95,42,Math.cos(t)*95+35);camera.lookAt(0,18,0);gun.visible=false;playerAvatar.visible=false;
    updateTraffic(dt);updatePeds(dt);
  }
  if(messageTimer>0){messageTimer-=dt;if(messageTimer<=0)$('message').style.opacity=0;}
  for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;
    if(e.vel){e.obj.position.addScaledVector(e.vel,dt);e.vel.y-=5*dt;}
    if(e.obj.material&&e.obj.material.transparent)e.obj.material.opacity=Math.max(0,e.life*1.6);
    if(e.life<=0){scene.remove(e.obj);effects.splice(i,1);}}
  ferris.rotation.z+=dt*.12;updateSignals(dt,now);updateEnvironment(dt,now);updateShopDoors(dt,now);
  qualityTimer+=dt;qualityFrames++;
  if(qualityTimer>2.5){
    const fps=qualityFrames/qualityTimer;qualityTimer=0;qualityFrames=0;
    if(fps<42&&pixelRatioCap>1){pixelRatioCap=Math.max(1,pixelRatioCap-.22);renderer.setPixelRatio(pixelRatioCap);}
    else if(fps>57&&pixelRatioCap<Math.min(devicePixelRatio||1,1.5)){pixelRatioCap=Math.min(Math.min(devicePixelRatio||1,1.5),pixelRatioCap+.14);renderer.setPixelRatio(pixelRatioCap);}
  }
  cullTimer-=dt;
  if(cullTimer<=0){cullTimer=.3;
    for(const ped of peds)ped.group.visible=ped.group.position.distanceToSquared(player.pos)<90000;
    for(const car of cars)car.group.visible=car===player.car||car.police||car.group.position.distanceToSquared(player.pos)<115600;
  }
  if(window.__water)window.__water.material.map.offset.y=(now*.012)%1;
  updateHUD(dt);
  renderer.render(scene,camera);
}
player.yaw=0;playerAvatar.position.copy(player.pos);camera.position.set(player.pos.x,4,player.pos.z+9);cameraPos.copy(camera.position);
animate();
