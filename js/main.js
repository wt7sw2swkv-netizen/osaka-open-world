import * as THREE from './three.module.js?v=59';
import { RoomEnvironment } from './RoomEnvironment.js?v=59';

// v59: tell the inline bootstrap the module graph loaded and world
// generation is under way, so its watchdog never mistakes a slow
// iPhone load for a failed one and flips スタート to 再読み込み.
window.__moduleStarted=true;
// v70: earliest possible start fallback. Generation below is one long
// synchronous run; if anything in it throws, this handler (plus the
// bootstrap queue in index.html) still lets a tap hide the panel and
// queue the start instead of leaving a dead button.
window.__startFallback=function(){
  if(window.__gameReady&&typeof window.__startGameFn==='function'){window.__startGameFn();return;}
  window.__startQueued=true;
  var b=document.getElementById('startBtn');if(b)b.textContent='読み込み中…';
};
{const b=document.getElementById('startBtn');if(b){const go=e=>{if(window.__gameReady)return;e.preventDefault();window.__startFallback();};b.addEventListener('pointerdown',go);b.addEventListener('touchstart',go,{passive:false});b.addEventListener('click',go);}}

const $ = id => document.getElementById(id);
function tapButton(id,fn){const el=$(id);if(!el)return;el.type='button';let at=0,pressSeen=false;
  const go=e=>{e.preventDefault();e.stopPropagation();const n=performance.now();if(n-at<380)return;at=n;pressSeen=true;el.classList.add('on');setTimeout(()=>el.classList.remove('on'),160);try{fn();}catch(err){console.warn('[tap]',id,err);}};
  el.addEventListener('pointerdown',go);el.addEventListener('touchstart',go,{passive:false});
  // v72: a click trailing a real press is the same tap, not a second one
  // (it re-entered the station right after 駅を出る). Click only counts
  // when no pointer/touch press preceded it (keyboard / swallowed tap).
  el.addEventListener('click',e=>{if(pressSeen){pressSeen=false;e.preventDefault();e.stopPropagation();return;}go(e);});
  el.addEventListener('contextmenu',e=>e.preventDefault());}
// Button inside a scrollable grid: fire only on a tap (press + release
// without dragging), so swiping to scroll the list does not trigger it.
function scrollTapButton(el,fn){
  let sx=0,sy=0,st=0,down=false,at=0,pointerAt=-1e9;
  const fire=()=>{const n=performance.now();if(n-at<380)return;at=n;try{fn();}catch(err){console.warn('[scrollTap]',err);}};
  el.addEventListener('pointerdown',e=>{down=true;sx=e.clientX;sy=e.clientY;st=performance.now();});
  el.addEventListener('pointerup',e=>{pointerAt=performance.now();if(!down)return;down=false;
    if(Math.hypot(e.clientX-sx,e.clientY-sy)<14&&performance.now()-st<700){e.preventDefault();e.stopPropagation();fire();}});
  el.addEventListener('pointercancel',()=>{down=false;pointerAt=performance.now();});
  el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(performance.now()-pointerAt>700)fire();}); // keyboard / no-pointer fallback
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
const choice=a=>a[Math.floor(Math.random()*a.length)];
let seed=20261228; const srand=(a=1,b)=>{seed=(seed*1664525+1013904223)>>>0;const v=seed/4294967296;return b===undefined?v*a:a+v*(b-a)};
const schoice=a=>a[Math.floor(srand(a.length))];
// Lock the web page itself (scroll / pinch zoom / long-press copy / selection)
// while leaving in-game pointer drag for looking around fully working.
for(const type of ['contextmenu','selectstart','dragstart','gesturestart','gesturechange','gestureend'])
  document.addEventListener(type,e=>e.preventDefault(),{passive:false});
document.addEventListener('touchmove',e=>{if(e.target.closest?.('#menuPanel .menuHelp,#areaGrid,#weaponGrid'))return;e.preventDefault();},{passive:false});
document.addEventListener('touchstart',e=>{if(e.touches.length>1&&!e.target.closest?.('button,#sideButtons,#buttons,#stick,#weaponWheel,#areaPanel,#menuPanel,#mapPanel,#minimap'))e.preventDefault();},{passive:false});
document.addEventListener('dblclick',e=>e.preventDefault(),{passive:false});
addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault();},{passive:false});

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x6f9fc4);
scene.fog=new THREE.Fog(0xaebfca,175,540); // v72 fog ends inside the phone far plane so culling does not pop
// v75: viewport size from visualViewport with guards. In an in-app
// browser innerWidth/innerHeight can be 0 or stale at module load,
// which made camera aspect NaN / the drawing buffer mismatch the CSS
// box (black or stretched-blurry canvas) until a resize happened.
function viewSize(){
  const vv=window.visualViewport;
  const w=Math.round((vv&&vv.width)||innerWidth||document.documentElement.clientWidth||390);
  const h=Math.round((vv&&vv.height)||innerHeight||document.documentElement.clientHeight||844);
  return{w:Math.max(240,w),h:Math.max(320,h)};
}
const _vs0=viewSize(),_phone=_vs0.w<900;
const camera=new THREE.PerspectiveCamera(72,_vs0.w/_vs0.h,.08,_phone?340:620); // v75 far plane inside fog
scene.add(camera);
let renderer;
try{ // v75: MSAA on (jagged edges read as bad quality), no
  // powerPreference hint (some in-app WebViews mishandle it)
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,depth:true,stencil:false,failIfMajorPerformanceCaveat:false});
}catch(e1){
  try{renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,depth:true,stencil:false,failIfMajorPerformanceCaveat:false});}
  catch(e2){const el=document.getElementById('loadError');
    if(el){el.classList.remove('hidden');el.textContent='このブラウザでは3D描画を開始できません（'+String((e2&&e2.message)||e2)+'）。別のブラウザで開いてください。';}
    throw e2;}
}
const pixelRatioMax=Math.min(devicePixelRatio||1,_phone?1.75:1.5);let pixelRatioCap=_phone?1.45:pixelRatioMax;let qualityLevel=_phone?2:0; // v75: start sharper (1.45, up to 1.75); governor drops to .8 floor under load and always recovers
function syncRendererSize(){
  const{w,h}=viewSize();
  camera.aspect=w/h;camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatioCap);
  renderer.setSize(w,h,false); // CSS owns the box (100dvh); buffer matches it exactly
  renderer.domElement.style.width='100%';renderer.domElement.style.height='100%';
}
syncRendererSize();renderer.setClearColor(0x6f9fc4,1);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap; // v72 cheaper shadow filtering
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true; // refreshed every other frame in animateFrame
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.10; // v77 richer contrast, free
$('game').appendChild(renderer.domElement);

const hemi=new THREE.HemisphereLight(0xe6edf0,0x776c5c,1.30); // v73 less flat wash, sun does the modelling
scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff2d5,3.45);
sun.castShadow=innerWidth>=900; sun.shadow.mapSize.set(innerWidth<900?512:1400,innerWidth<900?512:1400); // v71: shadow pass returns automatically at quality<=1
{const sr=innerWidth<900?44:58;sun.shadow.camera.left=-sr;sun.shadow.camera.right=sr;sun.shadow.camera.top=sr;sun.shadow.camera.bottom=-sr;}
sun.shadow.camera.near=10;sun.shadow.camera.far=320;sun.shadow.bias=-0.00012;sun.shadow.normalBias=.03;sun.shadow.radius=2.2; // v69 softer shadow edge, less acne
const fillLight=new THREE.DirectionalLight(0x8fb4d8,0);fillLight.position.set(-120,140,-80);scene.add(fillLight,fillLight.target); // v69 night/dusk fill
scene.add(sun,sun.target);
{ // Image-based light for paint/glass/metal reflections (procedural room, no photo assets)
  const pmrem=new THREE.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;
  pmrem.dispose();
}

function canvasTex(w,h,draw,rx=1,ry=1){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy()); // v75: oblique roads/signs stay readable; culling pays for it
  t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t;
}
// v75: every texture clone is a separate GPU upload (building/road/
// floor clones alone estimated >1.5GB and iOS killed the page).
// Quantize repeat values and share clones through one cache.
const _cloneTexCache=new Map();
function quantRepeat(v){
  const steps=[1,2,3,4,6,8,12,16,24,32,48,64,96];
  let best=steps[0];for(const st of steps)if(Math.abs(Math.log(st/Math.max(1,v)))<Math.abs(Math.log(best/Math.max(1,v))))best=st;
  return best;
}
function clonedTex(base,rx,ry,ox=0){
  rx=quantRepeat(rx);ry=quantRepeat(ry);
  const key=base.uuid+'|'+rx+'|'+ry+'|'+ox;
  if(_cloneTexCache.has(key))return _cloneTexCache.get(key);
  const tex=base.clone();tex.repeat.set(rx,ry);tex.offset.set(ox,0);tex.needsUpdate=true;
  _cloneTexCache.set(key,tex);return tex;
}
// v76: shared plain materials. Thousands of one-off MeshBasic/Standard
// materials (signs, lamps, shop strips, faces) cost program switches and
// memory on iPhone; identical parameters now share one material.
const _basicMatCache=new Map(),_stdMatCache=new Map(),_physMatCache=new Map();
function basicMat(color){if(!_basicMatCache.has(color))_basicMatCache.set(color,new THREE.MeshBasicMaterial({color}));return _basicMatCache.get(color);}
function stdMat(color,rough=.82,metal=0,extra=''){const key=color+'/'+rough+'/'+metal+'/'+extra;
  if(!_stdMatCache.has(key)){const o={color,roughness:rough,metalness:metal};
    if(extra.includes('flat'))o.flatShading=true; if(extra.includes('double'))o.side=THREE.DoubleSide;
    _stdMatCache.set(key,new THREE.MeshStandardMaterial(o));}
  return _stdMatCache.get(key);}
function physMat(color,rough=.3,metal=.1,extra=''){const key=color+'/'+rough+'/'+metal+'/'+extra;
  if(!_physMatCache.has(key)){const o={color,roughness:rough,metalness:metal,clearcoat:.55,clearcoatRoughness:.25,envMapIntensity:.85};
    if(extra.includes('double'))o.side=THREE.DoubleSide;
    _physMatCache.set(key,new THREE.MeshPhysicalMaterial(o));}
  return _physMatCache.get(key);}
function planeGeo(w,h){const qw=Math.round(w*20)/20,qh=Math.round(h*20)/20;
  return cachedGeo('pl'+qw+','+qh,()=>new THREE.PlaneGeometry(qw,qh));}
function noise(ctx,w,h,n,alpha){for(let i=0;i<n;i++){ctx.fillStyle=`rgba(${srand(255)|0},${srand(255)|0},${srand(255)|0},${alpha})`;ctx.fillRect(srand(w),srand(h),srand(1,3),srand(1,3));}}
// v62: one shared 1024 asphalt (aggregate, tar seams, patches, oil) reused
// by every road material; no baked lane markings (they alias/shimmer).
const asphaltTex=canvasTex(640,640,(x,w,h)=>{x.fillStyle='#33373c';x.fillRect(0,0,w,h);
  for(let i=0;i<34;i++){x.fillStyle=`rgba(${20+srand(38)|0},${22+srand(38)|0},${25+srand(38)|0},${srand(.05,.16)})`;x.beginPath();x.ellipse(srand(w),srand(h),srand(40,210),srand(18,95),srand(3),0,7);x.fill();}
  for(let i=0;i<9;i++){x.fillStyle=`rgba(16,17,19,${srand(.10,.24)})`;x.beginPath();x.ellipse(srand(w),srand(h),srand(14,60),srand(8,34),srand(3),0,7);x.fill();} // oil / tyre polish
  for(let i=0;i<26000;i++){const g=38+srand(95)|0;x.fillStyle=`rgba(${g},${g+3},${g+7},${srand(.25,.8)})`;x.fillRect(srand(w),srand(h),srand(1,2.6),srand(1,2.6));} // aggregate stones
  for(let i=0;i<5200;i++){const g=95+srand(85)|0;x.fillStyle=`rgba(${g},${g+4},${g+8},${srand(.18,.5)})`;x.fillRect(srand(w),srand(h),1.3,1.3);} // pale grit catching light
  x.strokeStyle='rgba(10,11,13,.34)';for(let i=0;i<7;i++){x.lineWidth=srand(2.5,5);x.beginPath();let px=srand(w),py=0;x.moveTo(px,py);while(py<h){py+=srand(60,150);px+=srand(-26,26);x.lineTo(px,py);}x.stroke();} // tar seams
  x.strokeStyle='rgba(12,13,15,.20)';x.lineWidth=1.4;for(let i=0;i<12;i++){x.beginPath();let px=srand(w),py=srand(h);x.moveTo(px,py);for(let j=0;j<6;j++){px+=srand(-70,70);py+=srand(20,95);x.lineTo(px,py);}x.stroke();} // cracks
  for(let i=0;i<5;i++){x.fillStyle=`rgba(24,26,29,${srand(.16,.30)})`;const px=srand(w*.8),py=srand(h*.8);x.fillRect(px,py,srand(90,260),srand(70,200));x.strokeStyle='rgba(8,9,10,.4)';x.strokeRect(px,py,90,70);} // repair patches
  },2,80);
const groundTex=canvasTex(640,640,(x,w,h)=>{x.fillStyle='#8f8b7e';x.fillRect(0,0,w,h);
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){const px=i*128,py=j*128;
    x.fillStyle=`rgba(${112+srand(48)|0},${109+srand(45)|0},${95+srand(38)|0},.34)`;x.fillRect(px+3,py+3,122,122);
    x.fillStyle='rgba(255,252,240,.20)';x.fillRect(px+3,py+3,122,4);x.fillRect(px+3,py+3,4,122); // bevel light
    x.fillStyle='rgba(40,42,38,.26)';x.fillRect(px+3,py+121,122,4);x.fillRect(px+121,py+3,4,122);} // bevel shade
  x.strokeStyle='rgba(56,57,52,.46)';x.lineWidth=3;for(let i=0;i<=8;i++){x.beginPath();x.moveTo(i*128,0);x.lineTo(i*128,h);x.stroke();x.beginPath();x.moveTo(0,i*128);x.lineTo(w,i*128);x.stroke();}
  for(let i=0;i<9000;i++){const g=80+srand(90)|0;x.fillStyle=`rgba(${g},${g-2},${g-14},${srand(.15,.45)})`;x.fillRect(srand(w),srand(h),srand(1,2.4),srand(1,2.4));}
  for(let i=0;i<30;i++){x.fillStyle=`rgba(${92+srand(40)|0},${90+srand(36)|0},${78+srand(30)|0},.15)`;x.beginPath();x.ellipse(srand(w),srand(h),srand(60,230),srand(30,120),srand(3),0,7);x.fill();}
  for(let i=0;i<26;i++){x.fillStyle=`rgba(52,66,44,${srand(.10,.26)})`;x.beginPath();x.ellipse(srand(w),srand(h),srand(6,30),srand(4,16),srand(3),0,7);x.fill();} // moss in joints
  x.fillStyle='rgba(55,58,55,.24)';for(let i=0;i<26;i++)x.fillRect(srand(w),srand(h),srand(12,95),srand(2,8));
  x.strokeStyle='rgba(60,61,56,.30)';x.lineWidth=1.6;for(let i=0;i<9;i++){x.beginPath();let px=srand(w),py=srand(h);x.moveTo(px,py);for(let j=0;j<4;j++){px+=srand(-90,90);py+=srand(-40,90);x.lineTo(px,py);}x.stroke();}},90,90);
const concreteTex=canvasTex(512,512,(x,w,h)=>{x.fillStyle='#a9aaa4';x.fillRect(0,0,w,h);
  for(let i=0;i<26;i++){x.fillStyle=`rgba(${130+srand(45)|0},${131+srand(42)|0},${122+srand(36)|0},.18)`;x.beginPath();x.ellipse(srand(w),srand(h),srand(40,170),srand(24,90),srand(3),0,7);x.fill();}
  for(let i=0;i<12000;i++){const g=105+srand(95)|0;x.fillStyle=`rgba(${g},${g+1},${g-4},${srand(.15,.42)})`;x.fillRect(srand(w),srand(h),srand(1,2.2),srand(1,2.2));}
  x.strokeStyle='rgba(78,80,78,.5)';x.lineWidth=3;x.strokeRect(3,3,w-6,h-6);
  x.beginPath();x.moveTo(w/2,0);x.lineTo(w/2,h);x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke(); // formwork panel seams
  for(const px of[w*.25,w*.75])for(const py of[h*.25,h*.75]){x.fillStyle='rgba(70,72,70,.55)';x.beginPath();x.arc(px,py,7,0,7);x.fill();x.fillStyle='rgba(255,255,255,.28)';x.beginPath();x.arc(px-2,py-2,3,0,7);x.fill();} // form-tie holes
  for(let i=0;i<18;i++){const sx=srand(w),sg=x.createLinearGradient(sx,0,sx,h);sg.addColorStop(0,'rgba(66,68,64,0)');sg.addColorStop(1,`rgba(66,68,64,${srand(.10,.30)})`);x.fillStyle=sg;x.fillRect(sx,srand(h*.3),srand(3,12),h);} // rain streaks
  for(let i=0;i<7;i++){x.fillStyle=`rgba(122,84,58,${srand(.10,.24)})`;x.beginPath();x.ellipse(srand(w),srand(h),srand(5,22),srand(10,44),0,0,7);x.fill();} // rust weep
  },8,8);
const waterTex=canvasTex(256,256,(x,w,h)=>{const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'#14506e');g.addColorStop(.5,'#1d6f92');g.addColorStop(1,'#0f4464');x.fillStyle=g;x.fillRect(0,0,w,h);
  for(let i=0;i<90;i++){x.strokeStyle=`rgba(220,245,255,${.14+srand(.3)})`;x.lineWidth=1+srand(1.6);
    x.beginPath();const y=srand(h),sx=srand(w);x.moveTo(sx,y);
    x.quadraticCurveTo(sx+18+srand(30),y-3-srand(5),sx+42+srand(46),y+srand(-3,3));x.stroke();}
  for(let i=0;i<40;i++){x.fillStyle='rgba(255,255,255,.20)';x.fillRect(srand(w),srand(h),2+srand(5),1.4);}},3,40);
function buildingTex(base,windowColor,style='mansion'){
  return canvasTex(320,640,(x,w,h)=>{
    const bg=x.createLinearGradient(0,0,w,h);bg.addColorStop(0,base);bg.addColorStop(.55,base);bg.addColorStop(1,'#6f6a61');x.fillStyle=bg;x.fillRect(0,0,w,h);noise(x,w,h,1800,.008);
    x.strokeStyle='rgba(70,68,62,.34)';x.lineWidth=2;for(let y=0;y<h;y+=64){x.beginPath();x.moveTo(0,y);x.lineTo(w,y);x.stroke();}
    for(let x0=0;x0<w;x0+=86){x.beginPath();x.moveTo(x0,0);x.lineTo(x0,h);x.stroke();}
    if(style==='tile'){x.strokeStyle='rgba(90,105,115,.28)';x.lineWidth=1;for(let y=0;y<h;y+=16){x.beginPath();x.moveTo(0,y);x.lineTo(w,y);x.stroke();}for(let x0=0;x0<w;x0+=32){x.beginPath();x.moveTo(x0,0);x.lineTo(x0,h);x.stroke();}}
    if(style==='brick'){x.strokeStyle='rgba(70,38,28,.42)';for(let y=0;y<h;y+=22){x.beginPath();x.moveTo(0,y);x.lineTo(w,y);x.stroke();for(let x0=(y/22%2)*34;x0<w;x0+=68){x.beginPath();x.moveTo(x0,y);x.lineTo(x0,y+22);x.stroke();}}}
    if(style==='warehouse'){for(let x0=0;x0<w;x0+=18){x.fillStyle=x0%36?'rgba(255,255,255,.13)':'rgba(25,35,45,.20)';x.fillRect(x0,0,9,h);}x.fillStyle='rgba(35,48,58,.55)';x.fillRect(0,70,w,54);}
    if(style==='machiya'){for(let x0=0;x0<w;x0+=42){x.fillStyle='rgba(28,18,12,.55)';x.fillRect(x0,0,7,h);}x.fillStyle='rgba(210,190,160,.20)';for(let y=90;y<h-150;y+=118)x.fillRect(0,y,w,10);}
    if(style==='glass'){const gg=x.createLinearGradient(0,0,w,h);gg.addColorStop(0,'rgba(170,215,240,.55)');gg.addColorStop(.45,'rgba(45,85,115,.25)');gg.addColorStop(1,'rgba(10,25,40,.55)');x.fillStyle=gg;x.fillRect(0,0,w,h);}
    if(style==='danchi'){for(let y=58;y<h-140;y+=76){x.fillStyle='rgba(240,236,224,.88)';x.fillRect(12,y+48,w-24,15);x.strokeStyle='rgba(90,90,84,.65)';for(let x0=18;x0<w-14;x0+=24){x.beginPath();x.moveTo(x0,y+48);x.lineTo(x0,y+63);x.stroke();}}}
    for(let fy=34;fy<h-150;fy+=76){for(let fx=30;fx<w-62;fx+=78){
      x.fillStyle='rgba(35,38,42,.72)';x.fillRect(fx-5,fy-5,62,58);
      const lit=srand()<(style==='warehouse'?.04:.22); if(style==='warehouse'&&srand()<.62)continue;const g=x.createLinearGradient(fx,fy,fx+52,fy+48);
      if(lit){g.addColorStop(0,'#fff0b4');g.addColorStop(1,'#c98f3d');}else{g.addColorStop(0,'#9fc6dc');g.addColorStop(.28,windowColor);g.addColorStop(1,'#101e2c');}
      x.fillStyle=g;x.fillRect(fx,fy,52,48);
      if(srand()<.48){x.fillStyle=srand()<.5?'rgba(238,232,216,.72)':'rgba(205,216,224,.58)';const cw=srand(10,25);x.fillRect(fx+(srand()<.5?0:52-cw),fy,cw,48);}
      if(srand()<.3){x.fillStyle='rgba(20,28,36,.35)';for(let by=fy+5;by<fy+45;by+=7)x.fillRect(fx+3,by,46,2);}
      x.fillStyle='rgba(255,255,255,.34)';x.beginPath();x.moveTo(fx+5,fy+48);x.lineTo(fx+29,fy);x.lineTo(fx+43,fy);x.lineTo(fx+19,fy+48);x.fill();
      x.strokeStyle='rgba(225,232,235,.5)';x.strokeRect(fx,fy,52,48);x.beginPath();x.moveTo(fx+26,fy);x.lineTo(fx+26,fy+48);x.stroke();
      if(srand()<.42){x.fillStyle='rgba(52,56,60,.82)';x.fillRect(fx-7,fy+52,66,9);x.strokeStyle='rgba(20,22,25,.65)';for(let bx=fx-4;bx<fx+58;bx+=9){x.beginPath();x.moveTo(bx,fy+52);x.lineTo(bx,fy+66);x.stroke();}}
      if(srand()<.3){x.fillStyle='#c8cbc8';x.fillRect(fx+34,fy+54,22,18);x.strokeStyle='#777';x.strokeRect(fx+34,fy+54,22,18);}
      if(srand()<.34){const sg=x.createLinearGradient(fx,fy+48,fx,fy+96);sg.addColorStop(0,`rgba(105,74,52,${srand(.14,.30)})`);sg.addColorStop(1,'rgba(105,74,52,0)');x.fillStyle=sg;x.fillRect(fx+srand(4,40),fy+48,srand(3,8),48);} // rust / rain streak under sill
      x.fillStyle='rgba(30,32,34,.30)';x.fillRect(fx-5,fy+48,62,4); // sill shadow
    }}
    // ground-floor glass, shutters and grime
    x.fillStyle='rgba(24,38,50,.92)';x.fillRect(18,h-132,w-36,104);
    for(let fx=30;fx<w-70;fx+=82){const g=x.createLinearGradient(fx,h-132,fx+66,h-28);g.addColorStop(0,'rgba(190,225,242,.72)');g.addColorStop(.35,'rgba(45,78,99,.9)');g.addColorStop(1,'rgba(12,24,34,.96)');x.fillStyle=g;x.fillRect(fx,h-124,66,88);x.strokeStyle='rgba(230,235,238,.55)';x.strokeRect(fx,h-124,66,88);
      if(srand()<.4){x.fillStyle='rgba(150,154,156,.85)';x.fillRect(fx+3,h-121,60,82);x.strokeStyle='rgba(90,94,96,.6)';for(let sy=h-114;sy<h-42;sy+=7){x.beginPath();x.moveTo(fx+3,sy);x.lineTo(fx+63,sy);x.stroke();}} // closed shutter slats
      else{x.fillStyle=`rgba(255,244,214,${srand(.10,.30)})`;x.fillRect(fx+4,h-120,58,26);x.fillStyle='rgba(20,30,40,.35)';for(let px=fx+8;px<fx+58;px+=11)x.fillRect(px,h-86,8,srand(18,42));}} // lit interior + goods silhouettes
    for(let i=0;i<26;i++){const sx=srand(w);const sg=x.createLinearGradient(sx,0,sx,h);sg.addColorStop(0,'rgba(45,48,45,0)');sg.addColorStop(1,`rgba(45,48,45,${srand(.08,.28)})`);x.fillStyle=sg;x.fillRect(sx,srand(h*.35),srand(3,13),h);}
    x.fillStyle='rgba(255,255,255,.16)';x.fillRect(0,0,w,10);x.fillStyle='rgba(0,0,0,.24)';x.fillRect(0,h-14,w,14);
    const grime=x.createLinearGradient(0,h-180,0,h);grime.addColorStop(0,'rgba(0,0,0,0)');grime.addColorStop(1,'rgba(0,0,0,.42)');x.fillStyle=grime;x.fillRect(0,h-180,w,180);
  });
}
const buildingMats=[
  ['#b8aa98','#33485c','mansion'],['#8fa3ad','#263b4d','tile'],['#c7b8a4','#40566b','mansion'],['#7f8b94','#22384c','tile'],
  ['#d0c3ae','#4a6074','mansion'],['#9b7f72','#2d4257','brick'],['#aeb8ba','#31536e','tile'],['#c9a58c','#3a4f63','brick'],
  ['#31566e','#9fc6dc','glass'],['#dfe5e6','#31536e','tile'],['#8a5a48','#2d4257','brick'],['#d8cfb8','#40566b','danchi'],
  ['#93a5ad','#263b4d','warehouse'],['#5d4632','#1d2b38','machiya'],['#a8adb0','#263b4d','tile'],['#e0c8bc','#4a6074','mansion']
].map(([b,w,st])=>{const t=buildingTex(b,w,st);return new THREE.MeshStandardMaterial({map:t,bumpMap:t,bumpScale:.006,emissive:0xffdf9e,emissiveMap:t,emissiveIntensity:0,roughness:st==='glass'?.24:.76,metalness:st==='glass'?.28:.03,envMapIntensity:st==='glass'?1.15:.45});});
const BASE_BUILDING_MATS=buildingMats.length;
const roofMat=stdMat(0x555b60,.95);
const roofMats=[0x555b60,0x4d4a43,0x6b4a3a,0x37474f,0x7a6a58,0x315a6b].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.95}));
const cityStats={buildings:0,rejectedBuildings:0,frontage:0,convenienceFrontage:0,enterableConvenience:0,enterable:0,farBeltBuildings:0};
const parkTreeSpots=[],parkingLineTransforms=[],containerTransforms=[];
const buildingFaceCache=new Map();
function buildingFaceMat(index,width,height){
  const rx=clamp(Math.round(width/25),1,3),ry=clamp(Math.round(height/37),1,3); // v75 few variants: each clone is a GPU texture
  const key=`${index}:${rx}:${ry}`;
  if(buildingFaceCache.has(key))return buildingFaceCache.get(key);
  const base=buildingMats[index];
  if(buildingFaceCache.size>=28)return base; // v77 memory cap (was 36); facade stretches instead of crashing
  const tex=clonedTex(base.map,rx,ry,((index*37+rx*13+ry*7)%10)/10*.6);
  const mat=base.clone();mat.map=tex;mat.bumpMap=tex;mat.emissiveMap=tex;mat.bumpScale=.006;
  buildingFaceCache.set(key,mat);buildingMats.push(mat);return mat;
}
const roadMat=new THREE.MeshStandardMaterial({map:asphaltTex,bumpMap:asphaltTex,bumpScale:.0016,roughness:.985,metalness:.002,envMapIntensity:.13,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const segmentAsphaltTex=asphaltTex.clone();segmentAsphaltTex.repeat.set(10,2);segmentAsphaltTex.needsUpdate=true;
const segmentRoadMat=new THREE.MeshStandardMaterial({map:segmentAsphaltTex,bumpMap:segmentAsphaltTex,bumpScale:.0016,roughness:.985,metalness:.002,envMapIntensity:.13,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const groundMat=new THREE.MeshStandardMaterial({map:groundTex,bumpMap:groundTex,bumpScale:.0045,roughness:.995,envMapIntensity:.08});
const segmentRoadMats=[segmentRoadMat],segmentRoadCache=new Map();
function segmentRoadMaterial(len,width){
  const rx=quantRepeat(len/13),ry=quantRepeat(width/13);
  const key=`${rx}:${ry}`;
  if(segmentRoadCache.has(key))return segmentRoadCache.get(key);
  const tex=clonedTex(segmentAsphaltTex,rx,ry);
  const mat=segmentRoadMat.clone();mat.map=tex;mat.bumpMap=tex;
  segmentRoadCache.set(key,mat);segmentRoadMats.push(mat);return mat;
}
const concreteMat=new THREE.MeshStandardMaterial({map:concreteTex,bumpMap:concreteTex,bumpScale:.0025,roughness:.95,envMapIntensity:.18});
const steelMat=new THREE.MeshStandardMaterial({color:0x707982,roughness:.42,metalness:.68,envMapIntensity:.85});
const darkMat=stdMat(0x20242a,.65,.25);
const chromeMat=new THREE.MeshPhysicalMaterial({color:0xd7dde2,roughness:.12,metalness:.9,clearcoat:.7,envMapIntensity:1.35}); // v70: defined early; the v69 park carousel used it before the old car-section definition (TDZ) and the whole module died before start
const glassMat=new THREE.MeshPhysicalMaterial({color:0x141b20,roughness:.06,metalness:.05,clearcoat:.75,clearcoatRoughness:.12,transparent:true,opacity:.90,envMapIntensity:.95}); // v69 crisper glass reflections
const whiteMat=stdMat(0xf4f4ef,.55);

const WORLD=560, EXP_H=15.4, // v62: wider outer belt; deck well above rail platforms (~8.5m) and bus shelters
 ROADS=[-360,-270,-180,-90,0,90,180,270,360];
// Simplified Osaka geography traced from OpenStreetMap (© OpenStreetMap
// contributors, ODbL): 24 wards, suji (N-S) / toori (E-W) avenues, rivers,
// bay, expressway loop and the Kinki outer arc. No aerial-photo assets.
const OSAKA_NS=[[-360,'湾岸筋'],[-270,'新なにわ筋'],[-180,'あみだ池筋'],[-90,'四つ橋筋'],[0,'御堂筋'],[90,'堺筋'],[180,'松屋町筋'],[270,'谷町筋'],[360,'今里筋']];
const OSAKA_EW=[[-270,'梅田通'],[-180,'土佐堀通'],[-90,'本町通'],[0,'中央大通り'],[90,'長堀通'],[180,'千日前通'],[270,'あべの通'],[360,'住吉通']];
const OSAKA_ROUTES=[
 {name:'国道2号',pts:[[-438,-270],[-270,-270],[-90,-248],[0,-225]]},
 {name:'国道43号',pts:[[-438,-118],[-320,-96],[-210,-70],[-120,-38]]},
 {name:'中央大通り',pts:[[-438,0],[438,0]]},
 {name:'御堂筋',pts:[[0,-330],[0,300]]},
];

// Osaka-like geography (fictionalised): Yodo River north, Yamato River south,
// Osaka Bay west, an eastern canal, inner/outer expressway rings and radial roads.
// Coordinate convention: +x = east, +z = south, -z = north.
const GEO={
  bayX:-388,
  yodo:{min:-414,max:-350,center:-382},
  yamato:{min:371,max:425,center:398},
  canal:{min:278,max:306,center:292},
  // Dotonbori-like entertainment canal through the centre (east-west).
  doton:{minX:-215,maxX:215,minZ:37,maxZ:53,center:45}
};
// Landmarks in Osaka-like relative positions (+x east, +z south):
// twin towers NW (Umeda side), castle+park E/NE, entertainment canal centre,
// observation tower S (Shinsekai side), 300m-class tower SE of it (Abeno side),
// dome W, aquarium+ferris wheel on the bay SW, home in the west residential area.
const BOAT_PIERS=[
 {name:'うみべ桟橋',minX:-410,maxX:-374,minZ:202,maxZ:208},
 {name:'淀川桟橋',minX:-92,maxX:-88,minZ:-386,maxZ:-348},
 {name:'大和川桟橋',minX:88,maxX:92,minZ:370,maxZ:406},
 {name:'どうとん川桟橋',minX:-2,maxX:2,minZ:42,maxZ:56},
 {name:'東部運河桟橋',minX:272,maxX:292,minZ:88,maxZ:92},
];
const isPierAt=(x,z)=>BOAT_PIERS.some(r=>x>=r.minX&&x<=r.maxX&&z>=r.minZ&&z<=r.maxZ);
const LANDMARKS=[
 {id:'twin',name:'きたまちツインタワー',x:-135,z:-225,r:52},
 {id:'castle',name:'なにわ城公園',x:225,z:-135,r:62},
 {id:'doton',name:'どうとん川・繁華街',x:0,z:45,r:34},
 {id:'tower',name:'みなみ展望塔',x:45,z:225,r:44},
 {id:'supertall',name:'そらまちタワー',x:135,z:225,r:48}, // v77 Abeno, SE of the observation tower,
 {id:'dome',name:'にしドーム',x:-225,z:135,r:58},
 {id:'aquarium',name:'うみべ水族館',x:-340,z:212,r:46},
 {id:'ferris',name:'うみべ大観覧車',x:-310,z:238,r:42}, // v77 Tempozan side, east of the aquarium, still Minato,
 {id:'airport',name:'うみべ空港',x:-285,z:302,r:96},
 {id:'moviepark',name:'なにわムービーパーク',x:-315,z:45,r:48}, // v69 Konohana bay side (Sakurajima relative position)
];
const nearLandmark=(x,z,pad=0)=>LANDMARKS.some(l=>Math.hypot(x-l.x,z-l.z)<l.r+pad);
// v76 exterior observation decks: every spot is visible from both.
const DECKS={
  supertall:{id:'supertall',name:'そらまちタワー展望台',x:135,z:225,y:158.5,hx:15.6,hz:15.6,
    spawn:[128,216],elevator:[124,214],cafe:[135,235],
    scopes:[[122,209.4],[148,209.4],[119.4,233],[150.6,233],[135,240.6]]}, // v83 usable telescopes
  tower:{id:'tower',name:'みなみ展望塔展望台',x:45,z:225,y:84.35,r:8.4,
    spawn:[41,220],elevator:[49.6,229.6],cafe:[38,231],
    scopes:[0,1,2,3,4,5].map(i=>[45+Math.cos(i*Math.PI/3)*8.2,225+Math.sin(i*Math.PI/3)*8.2])}, // v83
};
// v68: covered shotengai spans (single source for build + placement guards).
// Spans chosen so the arcade roof never crosses an elevated rail line.
const ARCADES=[
  {name:'てんじん橋筋商店街',vertical:true,road:90,from:-258,to:-192},
  {name:'しんさい橋筋商店街',vertical:true,road:-90,from:66,to:114},
  {name:'せんにち前商店街',vertical:false,road:180,from:18,to:78},
  {name:'ひがし商店街',vertical:true,road:180,from:-12,to:30},
  {name:'あべの商店街',vertical:false,road:270,from:-96,to:-30},
  {name:'にし商店街',vertical:true,road:-180,from:192,to:258},
];
const arcadeSegs=ARCADES.map(a=>a.vertical?[[a.road,a.from],[a.road,a.to]]:[[a.from,a.road],[a.to,a.road]]);
function distToSegment(px,pz,ax,az,bx,bz){
  const dx=bx-ax,dz=bz-az,len2=dx*dx+dz*dz||1;
  const t=clamp(((px-ax)*dx+(pz-az)*dz)/len2,0,1);
  const x=ax+dx*t,z=az+dz*t;
  return {dist:Math.hypot(px-x,pz-z),x,z,t};
}
function nearestOnPolyline(points,x,z,loop=false){
  let best={dist:1e9,x:points[0][0],z:points[0][1],seg:0,t:0};
  const n=loop?points.length:points.length-1;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const r=distToSegment(x,z,a[0],a[1],b[0],b[1]);
    if(r.dist<best.dist)best={...r,seg:i};
  }
  return best;
}
function roundedRectPoints(cx,cz,hx,hz,r,step=18){
  const pts=[],corners=[[cx+hx-r,cz-hz+r,0],[cx+hx-r,cz+hz-r,Math.PI/2],[cx-hx+r,cz+hz-r,Math.PI],[cx-hx+r,cz-hz+r,Math.PI*1.5]];
  // Start at north side and run clockwise (viewed with north up).
  pts.push([cx-hx+r,cz-hz],[cx+hx-r,cz-hz]);
  for(const [ccx,ccz,start] of corners){
    const steps=Math.max(3,Math.round((Math.PI/2*r)/step));
    for(let i=1;i<=steps;i++){
      const a=start-Math.PI/2+(i/steps)*(Math.PI/2);
      pts.push([ccx+Math.cos(a)*r,ccz+Math.sin(a)*r]);
    }
    if(ccx>cx&&ccz<cz)pts.push([cx+hx,cz+hz-r]);
    else if(ccx>cx&&ccz>cz)pts.push([cx-hx+r,cz+hz]);
    else if(ccx<cx&&ccz>cz)pts.push([cx-hx,cz-hz+r]);
  }
  return pts;
}
const RADIAL_ROADS=[
  [[-42,-42],[-332,-332]],   // north-west avenue
  [[54,-54],[332,-302]],     // north-east avenue
  [[66,54],[362,302]],       // south-east avenue
  [[-54,66],[-332,302]],     // south-west avenue
  [[-82,-18],[-392,-18]],    // port avenue to the bay
  [[82,-24],[402,-84]],      // east avenue
  [[-8,82],[-126,392]],      // south avenue
  [[18,-82],[54,-392]]       // north avenue across the Yodo
];
const INNER_EXPRESSWAY=roundedRectPoints(0,0,158,142,48,20);
const OUTER_EXPRESSWAY=roundedRectPoints(0,10,398,348,62,24);
const EXPRESSWAY_RAMPS=[
  {a:[90,142],b:[90,242],name:'環状高速・南入口'}, // v77 along the avenue, clear of tower/supertall plazas,
  {a:[-158,-60],b:[-248,-120],name:'環状高速・北西入口'},
  {a:[28,-142],b:[28,-232],name:'環状高速・北入口'},
  {a:[158,0],b:[248,0],name:'環状高速・東入口'},
  {a:[-158,-30],b:[-248,-30],name:'環状高速・西入口'},
  {a:[158,60],b:[248,120],name:'環状高速・南東入口'},
  {a:[-158,60],b:[-248,84],name:'環状高速・南西入口'},
  {a:[158,-60],b:[248,-84],name:'環状高速・北東入口'},
  {a:[232,358],b:[232,286],name:'近畿外環・南入口'},
  {a:[-398,126],b:[-326,126],name:'湾岸高速・港入口'},
  {a:[398,-126],b:[326,-126],name:'近畿外環・東入口'},
  {a:[0,-338],b:[0,-278],name:'近畿外環・北入口'},
  {a:[372,-248],b:[292,-232],name:'近畿外環・北東入口'},
  {a:[372,268],b:[282,258],name:'近畿外環・南東入口'},
  {a:[-398,180],b:[-318,120],name:'湾岸高速・南西入口'},
  {a:[-372,-248],b:[-292,-184],name:'湾岸高速・北西入口'}
].map(r=>{ // v56: ramps start at the deck edge, not the deck centreline,
  // so the merge wedge does not pull loop traffic down to ramp height
  const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz)||1;
  return {...r,a:[r.a[0]+dx/len*8.5,r.a[1]+dz/len*8.5]};
});
function expresswayInfo(x,z){
  const inner=nearestOnPolyline(INNER_EXPRESSWAY,x,z,true);
  const outer=nearestOnPolyline(OUTER_EXPRESSWAY,x,z,true);
  let ramp=null;
  for(const r of EXPRESSWAY_RAMPS){
    const d=distToSegment(x,z,r.a[0],r.a[1],r.b[0],r.b[1]);
    if(!ramp||d.dist<ramp.dist)ramp={...d,...r,height:(1-d.t)*EXP_H};
  }
  const deck=Math.min(inner.dist,outer.dist);
  return {inner,outer,ramp,deckDist:deck,nearest:inner.dist<outer.dist?inner:outer};
}
function isWaterAt(x,z){
  if(x<GEO.bayX)return true;
  if(z>GEO.yodo.min&&z<GEO.yodo.max)return true;
  if(z>GEO.yamato.min&&z<GEO.yamato.max)return true;
  if(x>GEO.canal.min&&x<GEO.canal.max)return true;
  if(x>GEO.doton.minX&&x<GEO.doton.maxX&&z>GEO.doton.minZ&&z<GEO.doton.maxZ)return true;
  // v78 castle moat ring (bridge strip on the south side stays land)
  {const dx=Math.abs(x-225),dz=z+135;
   if(dx<39&&Math.abs(dz)<37&&!(dx<29&&Math.abs(dz)<27)&&!(dx<5.5&&dz>18))return true;}
  return false;
}
// v76: water a boat may actually float on. The bay rectangle contains
// port land (dome/aquarium/airport/movie-park peninsulas and the
// causeway), so boats used to sail across it.
function boatWaterAt(x,z){
  if(!isWaterAt(x,z))return false;
  if(x<GEO.bayX){
    if(Math.abs(z+18)<15)return false; // port causeway
    for(const l of LANDMARKS)if(Math.hypot(x-l.x,z-l.z)<l.r*.82)return false;
    if(x>-402&&x<-210&&z>252&&z<340)return false; // airport land
    if(x>-392&&x<-330&&z>150&&z<300)return false; // aquarium/ferris quay land
  }
  return true;
}
function boatHullClear(x,z,angle){
  const fx=Math.sin(angle),fz=Math.cos(angle),sx=Math.cos(angle),sz=-Math.sin(angle);
  return [[0,0],[fx*4.6,fz*4.6],[-fx*4.2,-fz*4.2],[sx*1.5,sz*1.5],[-sx*1.5,-sz*1.5],
    [fx*3.4+sx*1.2,fz*3.4+sz*1.2],[fx*3.4-sx*1.2,fz*3.4-sz*1.2]]
    .every(([dx,dz])=>boatWaterAt(x+dx,z+dz));
}
function isBridgeAt(x,z){
  if(ROADS.some(r=>Math.abs(x-r)<12.5)&&(z>GEO.yodo.min-4&&z<GEO.yodo.max+4||z>GEO.yamato.min-4&&z<GEO.yamato.max+4))return true;
  if(ROADS.some(r=>Math.abs(z-r)<12.5)&&x>GEO.canal.min-4&&x<GEO.canal.max+4)return true;
  if(ROADS.some(r=>Math.abs(x-r)<12.5)&&x>GEO.doton.minX-4&&x<GEO.doton.maxX+4&&z>GEO.doton.minZ-4&&z<GEO.doton.maxZ+4)return true;
  if(x<GEO.bayX&&Math.abs(z+18)<13)return true; // port causeway
  for(const road of RADIAL_ROADS)if(nearestOnPolyline(road,x,z).dist<11)return true;
  const exp=expresswayInfo(x,z);
  if(exp.deckDist<11||exp.ramp.dist<11)return true;
  return false;
}

// v84: rail alignments are Catmull-Rom curves through the control
// points (tangent-continuous), not straight segments meeting at sharp
// corners -- the old polyline snapped car/camera heading at every
// vertex (「曲がる時に画面おかしくなる」). Stations stay on the curve.
function smoothRailPoints(points,loop=false){
  const pts=points.filter((q,i)=>i===0||Math.hypot(q[0]-points[i-1][0],q[1]-points[i-1][1])>.01);
  if(loop&&pts.length>1&&Math.hypot(pts[0][0]-pts[pts.length-1][0],pts[0][1]-pts[pts.length-1][1])<.01)pts.pop();
  const get=i=>loop?pts[((i%pts.length)+pts.length)%pts.length]:pts[clamp(i,0,pts.length-1)];
  const out=[],n=loop?pts.length:pts.length-1;
  for(let i=0;i<n;i++){
    const p0=get(i-1),p1=get(i),p2=get(i+1),p3=get(i+2);
    const len=Math.hypot(p2[0]-p1[0],p2[1]-p1[1]);
    const steps=Math.max(2,Math.ceil(len/13));
    for(let j=0;j<steps;j++){
      const t=j/steps,t2=t*t,t3=t2*t;
      out.push([0,1].map(k=>.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3)));
    }
  }
  if(!loop)out.push([...pts[pts.length-1]]);
  return out;
}
// Fictional rail network. Names are invented; colours distinguish the lines.
const RAIL_LINES=[
  {id:'loop',name:'なにわ環状線',color:0xf28c28,css:'#f28c28',type:'elevated',loop:true,y:7.4,
    points:roundedRectPoints(0,0,138,120,40,15),
    stations:[[0,-120,'きたまち'],[126,-108,'ひがしばし'],[138,0,'ひがしまち'],[126,108,'みなみばし'],[0,120,'みなみまち'],[-126,108,'にしばし'],[-138,0,'にしまち'],[-126,-108,'きたばし']]},
  {id:'southeast',name:'南東線',color:0xc62828,css:'#c62828',type:'elevated',y:7.0,
    points:[[90,36],[150,78],[210,126],[270,180],[330,240],[390,306],[438,360]],
    stations:[[90,36,'ひがし口'],[150,78,'あおぞら'],[210,126,'はなぞの'],[270,180,'みどり台'],[330,240,'さくら丘'],[390,306,'ひかり町'],[438,360,'ゆめが丘']]},
  {id:'northwest',name:'北西線',color:0x6d2436,css:'#8a3049',type:'elevated',y:7.0,
    points:[[-36,-90],[-96,-150],[-186,-206],[-216,-282],[-276,-348],[-336,-420]],
    stations:[[-36,-90,'きた口'],[-96,-150,'かぜの丘'],[-186,-206,'つきみ台'],[-216,-282,'ほしまち'],[-276,-348,'かわべ'],[-336,-420,'きたのはら']]},
  {id:'west',name:'西海岸線',color:0x1565c0,css:'#2f7fd0',type:'elevated',y:6.6,
    points:[[-90,18],[-162,12],[-234,6],[-306,0],[-378,-6],[-438,-12]],
    stations:[[-90,18,'にし口'],[-196,9,'うみかぜ'],[-234,6,'しおさい'],[-306,0,'みなとまち'],[-378,-6,'かいがん'],[-438,-12,'ゆうひ島']]},
  {id:'eastwest',name:'東西横断線',color:0x00838f,css:'#00a3ad',type:'elevated',y:7.8,
    points:[[-420,-48],[-300,-48],[-180,-48],[-60,-48],[60,-48],[180,-48],[300,-48],[420,-48]],
    stations:[[-420,-48,'にしの果て'],[-300,-48,'あさひ町'],[-180,-48,'此花'],[-60,-48,'きたまち南'],[60,-48,'ひがしきた'],[180,-48,'あおば'],[300,-48,'かわひがし'],[420,-48,'ひがしの果て']]},
  {id:'subwayNS',name:'南北地下鉄線',color:0x2e9e5b,css:'#35b96a',type:'subway',y:-7.6,
    points:[[24,-420],[24,-300],[24,-180],[24,-60],[24,60],[24,180],[24,300],[24,420]],
    stations:[[24,-420,'きたのはし'],[24,-300,'きたまち北'],[24,-180,'かぜまち'],[24,-60,'まんなか北'],[24,60,'まんなか南'],[24,180,'みなみ通り'],[24,300,'かわみなみ'],[24,420,'みなみのはし']]},
  {id:'subwayEW',name:'東西地下鉄線',color:0x7b4bb7,css:'#9a6bd6',type:'subway',y:-8.4,
    points:[[-420,96],[-300,96],[-180,96],[-60,96],[60,96],[180,96],[300,96],[420,96]],
    stations:[[-420,96,'うみにし'],[-300,96,'にし通り'],[-180,96,'にしまち南'],[-60,96,'まんなか西'],[60,96,'まんなか東'],[180,96,'ひがし通り'],[300,96,'かわひがし南'],[420,96,'ひがしのはし']]},
  {id:'south',name:'南港線',color:0xd9a514,css:'#e0aa16',type:'elevated',y:6.8,
    points:[[-54,90],[-90,162],[-126,234],[-162,306],[-198,378],[-222,438]],
    stations:[[-54,90,'みなみ口'],[-90,162,'しおかぜ'],[-126,234,'はまかぜ'],[-162,306,'みなと南'],[-198,378,'かわみなみ西'],[-222,438,'そらみなと']]}
];
for(const line of RAIL_LINES)line.points=smoothRailPoints(line.points,!!line.loop); // v84
function nearRailCorridor(x,z,pad=24){
  for(const line of RAIL_LINES){
    const limit=line.type==='subway'?Math.min(pad,17):pad;
    if(nearestOnPolyline(line.points,x,z,!!line.loop).dist<limit)return true;
  }
  return false;
}
// Placement guard: a building footprint must never sit in the middle of a
// road / radial avenue / expressway deck or ramp / elevated rail corridor,
// and never over the bay, rivers or canals. Subway lines are underground, so
// buildings may stand above them (station entrances are guarded separately).
function segmentRectDistance(a,b,minX,maxX,minZ,maxZ){
  const inside=p=>p[0]>=minX&&p[0]<=maxX&&p[1]>=minZ&&p[1]<=maxZ;
  if(inside(a)||inside(b))return 0;
  const corners=[[minX,minZ],[maxX,minZ],[maxX,maxZ],[minX,maxZ]];
  let best=1e9;
  for(let i=0;i<4;i++){
    const c=corners[i],d=corners[(i+1)%4];
    // segment-segment distance via endpoint-to-segment distances (0 if crossing
    // is caught because an endpoint of one lies near the other only when they
    // touch; crossing without touching is detected by the orientation test)
    const orient=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));
    if(orient(a,b,c)!==orient(a,b,d)&&orient(c,d,a)!==orient(c,d,b))return 0;
    best=Math.min(best,distToSegment(c[0],c[1],a[0],a[1],b[0],b[1]).dist,
      distToSegment(a[0],a[1],c[0],c[1],d[0],d[1]).dist,
      distToSegment(b[0],b[1],c[0],c[1],d[0],d[1]).dist);
  }
  return best;
}
function footprintClear(x,z,w,d,pad=0){
  const minX=x-w/2-pad,maxX=x+w/2+pad,minZ=z-d/2-pad,maxZ=z+d/2+pad;
  if(minX<-WORLD||maxX>WORLD||minZ<-WORLD||maxZ>WORLD)return false;
  for(const r of ROADS){ // grid roads are 23 wide (half 11.5)
    if(maxX>r-11.5&&minX<r+11.5)return false;
    if(maxZ>r-11.5&&minZ<r+11.5)return false;
  }
  if(maxX>450-11.5&&minX<450+11.5&&maxZ>-462&&minZ<462)return false; // v62 outer ring road (east)
  if(maxZ>-450-11.5&&minZ<-450+11.5&&maxX>-372&&minX<462)return false; // outer ring road (north)
  if(maxZ>450-11.5&&minZ<450+11.5&&maxX>-372&&minX<462)return false; // outer ring road (south)
  if(minX<GEO.bayX)return false; // Osaka Bay
  if(maxZ>GEO.yodo.min&&minZ<GEO.yodo.max)return false; // Yodo River
  if(maxZ>GEO.yamato.min&&minZ<GEO.yamato.max)return false; // Yamato River
  if(maxX>GEO.canal.min&&minX<GEO.canal.max)return false; // eastern canal
  if(maxX>GEO.doton.minX&&minX<GEO.doton.maxX&&maxZ>GEO.doton.minZ&&minZ<GEO.doton.maxZ)return false;
  for(const road of RADIAL_ROADS) // radial avenues are 17 wide
    if(segmentRectDistance(road[0],road[1],minX,maxX,minZ,maxZ)<8.5)return false;
  // v68 exact segment-vs-footprint distances (sample points let deck/rail
  // edges slip between samples and pierce building corners).
  const segClear=(pts,loop,clear)=>{const n=loop?pts.length:pts.length-1;
    for(let i=0;i<n;i++)if(segmentRectDistance(pts[i],pts[(i+1)%pts.length],minX,maxX,minZ,maxZ)<clear)return false;return true;};
  if(!segClear(INNER_EXPRESSWAY,true,10.4))return false;   // deck half-width 9.7 + margin
  if(!segClear(OUTER_EXPRESSWAY,true,10.4))return false;
  for(const ramp of EXPRESSWAY_RAMPS)
    if(segmentRectDistance(ramp.a,ramp.b,minX,maxX,minZ,maxZ)<6.6)return false; // ramp half-width 5.8 + margin
  let railDist=1e9;
  for(const line of RAIL_LINES){
    if(line.type==='subway')continue;
    const n=line.loop?line.points.length:line.points.length-1;
    for(let i=0;i<n;i++)railDist=Math.min(railDist,segmentRectDistance(line.points[i],line.points[(i+1)%line.points.length],minX,maxX,minZ,maxZ));
  }
  if(railDist<6.2)return false; // elevated deck half-width 4.7 + margin
  if(railDist<10.8){ // station platforms reach 8.7 sideways, 28 along the track
    for(const line of RAIL_LINES){if(line.type==='subway')continue;
      for(const [sx,sz] of line.stations){
        const dx=Math.max(minX-sx,0,sx-maxX),dz=Math.max(minZ-sz,0,sz-maxZ);
        if(Math.hypot(dx,dz)<30)return false;
      }}
  }
  for(const [a,b] of arcadeSegs)
    if(segmentRectDistance(a,b,minX,maxX,minZ,maxZ)<16.4)return false; // arcade roof half-width 15.2 + margin
  if(maxX>-392&&minX<-178&&maxZ>258&&minZ<342)return false; // airport apron/runway/terminal
  if(maxX>-348&&minX<-282&&maxZ>12&&minZ<78)return false; // v69 movie park plot
  if(maxX>238&&minX<332&&maxZ>-228&&minZ<-132)return false; // mall + parking
  return true;
}
// v64 prop guard: street props (poles, trees, vending machines, benches,
// cones, crates, shelters, sign poles, pillars...) must never stand in a
// carriageway / intersection / crosswalk / ramp merge / water. Sidewalk
// (11.5..16.9 from a grid-road centreline) and block interiors are fine.
function propClear(x,z,r=0){
  for(const road of ROADS){
    if(Math.abs(x-road)<11.5+r)return false;
    if(Math.abs(z-road)<11.5+r)return false;
  }
  if(Math.abs(x-450)<11.5+r&&z>-462&&z<462)return false; // outer ring road (east)
  if(Math.abs(z+450)<11.5+r&&x>-372&&x<462)return false; // outer ring road (north)
  if(Math.abs(z-450)<11.5+r&&x>-372&&x<462)return false; // outer ring road (south)
  for(const road of RADIAL_ROADS)
    if(nearestOnPolyline(road,x,z).dist<8.5+r)return false;
  for(const route of OSAKA_ROUTES.slice(0,2))
    for(let i=0;i<route.pts.length-1;i++)
      if(distToSegment(x,z,route.pts[i][0],route.pts[i][1],route.pts[i+1][0],route.pts[i+1][1]).dist<10.5+r)return false;
  if(isWaterAt(x,z))return false;
  const exp=expresswayInfo(x,z);
  if(exp.ramp.dist<8.5+r&&exp.ramp.height<4.5)return false; // low ramp = road surface
  for(const [a,b] of arcadeSegs) // v68: no trees/poles/signs through the arcade roof
    if(distToSegment(x,z,a[0],a[1],b[0],b[1]).dist<15.9+r)return false;
  return true;
}
// Bridge pillars may stand at a kerb / median edge (real Osaka does this),
// but never in a traffic lane or an intersection box.
function pillarClear(x,z){
  let inNS=false,inEW=false;
  for(const road of ROADS){
    if(Math.abs(x-road)<7.6||Math.abs(z-road)<7.6)return false; // lane area
    if(Math.abs(x-road)<11.5)inNS=true;
    if(Math.abs(z-road)<11.5)inEW=true;
  }
  if(inNS&&inEW)return false; // intersection box
  if(isWaterAt(x,z))return false;
  return true;
}
const colliders=[], shootables=[];
const nightGlowMats=[];
const _nightGlowCache=new Map();
function nightGlowMat(color,base=.12,peak=1.6){const key=color+'/'+base+'/'+peak;
  if(_nightGlowCache.has(key))return _nightGlowCache.get(key);
  const m=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:base,roughness:.35});
  m.userData.nightBase=base;m.userData.nightPeak=peak;nightGlowMats.push(m);_nightGlowCache.set(key,m);return m;}
const geoCache=new Map();
function cachedGeo(key,make){let g=geoCache.get(key);if(!g){g=make();geoCache.set(key,g);}return g;}
function box(w,h,d,mat,x=0,y=0,z=0,parent=scene,shadow=true){
  w=Math.round(w*50)/50;h=Math.round(h*50)/50;d=Math.round(d*50)/50; // v76 quantised: geometry cache actually hits
  const m=new THREE.Mesh(cachedGeo(`b${w},${h},${d}`,()=>new THREE.BoxGeometry(w,h,d)),mat);m.position.set(x,y,z);
  m.castShadow=shadow;m.receiveShadow=true;parent.add(m);return m;
}
function cyl(rt,rb,h,mat,x=0,y=0,z=0,parent=scene,seg=14){
  rt=Math.round(rt*100)/100;rb=Math.round(rb*100)/100;h=Math.round(h*50)/50;
  const m=new THREE.Mesh(cachedGeo(`c${rt},${rb},${h},${seg}`,()=>new THREE.CylinderGeometry(rt,rb,h,seg)),mat);m.position.set(x,y,z);
  m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}

function capsule(r,len,mat,x=0,y=0,z=0,parent=scene){
  const m=new THREE.Mesh(cachedGeo(`cap${r},${len}`,()=>new THREE.CapsuleGeometry(r,len,4,10)),mat);
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
function markShootable(mesh,kind,extra={}){
  if(!mesh)return mesh;
  mesh.userData.kind=kind;Object.assign(mesh.userData,extra);
  if(!shootables.includes(mesh))shootables.push(mesh);
  return mesh;
}
// Gradient sky dome (procedural, no external photo assets)
const skyUniforms={top:{value:new THREE.Color(0x3f7fbd)},mid:{value:new THREE.Color(0x9db8c8)},bot:{value:new THREE.Color(0xe3ddcb)},sunDir:{value:new THREE.Vector3(.6,.5,.3)},sunGlow:{value:new THREE.Color(0xffd9a0)},glowAmt:{value:.5}}; // v69 sun glow in the sky dome
let skyDome=null,cloudGroup=null,starField=null;
{
  const sky=new THREE.Mesh(new THREE.SphereGeometry(235,24,14),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,uniforms:skyUniforms,
    vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform vec3 top;uniform vec3 mid;uniform vec3 bot;uniform vec3 sunDir;uniform vec3 sunGlow;uniform float glowAmt;varying vec3 vP;void main(){vec3 d=normalize(vP);float h=d.y;vec3 c=h>.18?mix(mid,top,smoothstep(.18,.72,h)):mix(bot,mid,smoothstep(-.08,.18,h));float s=max(dot(d,normalize(sunDir)),0.);c=mix(c,bot,pow(1.-abs(h),6.)*.45);c+=sunGlow*(pow(s,18.)*.38+pow(s,220.)*.95)*glowAmt;gl_FragColor=vec4(c,1.);}'}));
  sky.renderOrder=-10;sky.frustumCulled=false;skyDome=sky;scene.add(sky);
}
// Sky clouds
{
  const cloudTex=canvasTex(256,128,(x,w,h)=>{x.clearRect(0,0,w,h);for(let i=0;i<48;i++){const g=x.createRadialGradient(srand(35,220),srand(45,88),2,srand(35,220),srand(45,88),srand(22,58));g.addColorStop(0,'rgba(255,255,255,.82)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,w,h);}});
  const cm=new THREE.SpriteMaterial({map:cloudTex,transparent:true,depthWrite:false,opacity:.85,fog:false});window.__cloudMat=cm;
  cloudGroup=new THREE.Group();scene.add(cloudGroup);
  for(let i=0;i<30;i++){const s=new THREE.Sprite(cm);const a=srand(Math.PI*2),r=srand(95,205);s.position.set(Math.cos(a)*r,srand(95,175),Math.sin(a)*r);s.scale.set(srand(80,170),srand(24,48),1);cloudGroup.add(s);}
}

const sunSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:canvasTex(128,128,(x,w,h)=>{const g=x.createRadialGradient(64,64,2,64,64,64);g.addColorStop(0,'rgba(255,255,240,1)');g.addColorStop(.18,'rgba(255,236,170,.95)');g.addColorStop(.45,'rgba(255,205,110,.32)');g.addColorStop(1,'rgba(255,190,90,0)');x.fillStyle=g;x.fillRect(0,0,w,h);}),transparent:true,depthWrite:false,fog:false}));
sunSprite.scale.set(95,95,1);scene.add(sunSprite);
// Rainbow that appears opposite the sun while the ground is still wet.
const rainbow=new THREE.Group();const rainbowMats=[];
{
  const cols=[0xff5a4e,0xff9a3d,0xffd23f,0x5fc95e,0x4e9be0,0x7a5fd0];
  cols.forEach((c,i)=>{
    const mat=new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:0,depthWrite:false,fog:false,side:THREE.DoubleSide});
    rainbowMats.push(mat);
    const arc=new THREE.Mesh(new THREE.TorusGeometry(205-i*7,3.4,6,72,Math.PI),mat);
    rainbow.add(arc);
  });
  rainbow.visible=false;scene.add(rainbow);
}
const starMat=new THREE.PointsMaterial({color:0xffffff,size:1.7,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
{const n=700,pos=new Float32Array(n*3);for(let i=0;i<n;i++){const a=srand(Math.PI*2),e=srand(.08,1.35),r=228;pos[i*3]=Math.cos(a)*Math.cos(e)*r;pos[i*3+1]=Math.sin(e)*r;pos[i*3+2]=Math.sin(a)*Math.cos(e)*r;}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));const stars=new THREE.Points(g,starMat);stars.frustumCulled=false;starField=stars;scene.add(stars);}
// Ground, Osaka-like rivers / bay, grid + radial roads and bridges
function segmentStrip(a,b,width,y,mat,parent=scene,thickness=.09){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  if(mat===segmentRoadMat)mat=segmentRoadMaterial(len,width);
  const m=box(len,thickness,width,mat,(a[0]+b[0])/2,y,(a[1]+b[1])/2,parent,false);
  m.rotation.y=-Math.atan2(dz,dx);m.receiveShadow=true;markShootable(m,segmentRoadMats.includes(mat)?'road':'structure');return m;
}
function segmentRail(a,b,offset,y,mat=steelMat,parent=scene){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
  const nx=-dz/len,nz=dx/len;
  return segmentStrip([a[0]+nx*offset,a[1]+nz*offset],[b[0]+nx*offset,b[1]+nz*offset],.32,y,mat,parent,.55);
}
{
  const ground=new THREE.Mesh(planeGeo(1560,1560),groundMat);
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);markShootable(ground,'ground');
  const waterMat=new THREE.MeshPhysicalMaterial({map:waterTex,bumpMap:waterTex,bumpScale:.05,roughness:.06,metalness:.05,clearcoat:.85,clearcoatRoughness:.10,transparent:true,opacity:.97,envMapIntensity:1.3,color:0xbfe2f2}); // v76 clearly water, above ground plane
  window.__waterMat=waterMat;
  const addWater=(w,d,x,z)=>{
    const m=new THREE.Mesh(planeGeo(w,d),waterMat);
    m.rotation.x=-Math.PI/2;m.position.set(x,.055,z);m.receiveShadow=true;scene.add(m);markShootable(m,'water');return m; // v76 was -.42: hidden under the ground plane, rivers looked like land
  };
  // Osaka Bay (west), Yodo River (north), Yamato River (south), eastern canal.
  window.__water=addWater(340,1420,GEO.bayX-170,0);
  addWater(1420,GEO.yodo.max-GEO.yodo.min,0,GEO.yodo.center);
  addWater(1420,GEO.yamato.max-GEO.yamato.min,0,GEO.yamato.center);
  addWater(GEO.canal.max-GEO.canal.min,1420,GEO.canal.center,0);
  addWater(GEO.doton.maxX-GEO.doton.minX,GEO.doton.maxZ-GEO.doton.minZ,0,GEO.doton.center);
  // Levees / banks / quay
  const leveeMat=stdMat(0x7d9a62,1);
  box(1420,.75,7,leveeMat,0,.18,GEO.yodo.min-3,scene,false);
  box(1420,.75,7,leveeMat,0,.18,GEO.yodo.max+3,scene,false);
  box(1420,.75,7,leveeMat,0,.18,GEO.yamato.min-3,scene,false);
  box(1420,.75,7,leveeMat,0,.18,GEO.yamato.max+3,scene,false);
  box(3,1.15,1420,concreteMat,GEO.canal.min-1.5,.22,0,scene,false);
  box(3,1.15,1420,concreteMat,GEO.canal.max+1.5,.22,0,scene,false);
  box(16,1.0,1420,concreteMat,GEO.bayX+7,.22,0,scene,false);
  // Port piers, warehouses and cranes on the bay side
  const warehouseMat=stdMat(0x8b98a0,.82,.18);
  for(const pz of[-270,-90,90,270]){
    box(92,.8,58,concreteMat,GEO.bayX-28,.05,pz,scene,false);
    box(40,10,30,warehouseMat,GEO.bayX-44,5.2,pz,scene,false); // v76 clear of bay expressway
    box(42,1.2,32,darkMat,GEO.bayX-44,10.7,pz,scene,false);
    for(const px of[-18,18]){
      cyl(.45,.6,27,steelMat,GEO.bayX-72+px,13.5,pz-18,scene,8);
      const boom=box(38,.7,.7,steelMat,GEO.bayX-58+px,26.5,pz-18,scene,false);boom.rotation.z=.18;
    }
    colliders.push({minX:GEO.bayX-64,maxX:GEO.bayX-24,minZ:pz-16,maxZ:pz+16});
  }
  // v78: Osaka City is flat - no mountains. The old cone hills (north
  // ones especially) loomed over the Yodo River / Kita ward and blocked
  // the view. Replace with low river floodplain grass + levee paths.
  const floodMat=stdMat(0x86a860,1);
  for(const river of[GEO.yodo,GEO.yamato]){
    for(const side of[-1,1]){
      const edge=side<0?river.min:river.max;
      box(1420,.22,11,floodMat,0,.10,edge+side*5.5,scene,false); // grassy floodplain
      box(1420,.30,2.6,concreteMat,0,.16,edge+side*10.5,scene,false); // levee-top path
    }
  }
  // Grid roads. North-south roads become bridges over the two rivers.
  for(const r of ROADS){
    const v=new THREE.Mesh(planeGeo(23,1210),roadMat);v.rotation.x=-Math.PI/2;v.position.set(r,.06,0);v.receiveShadow=true;scene.add(v);markShootable(v,'road');
    const hz=new THREE.Mesh(planeGeo(1210,23),roadMat);hz.rotation.x=-Math.PI/2;hz.rotation.z=Math.PI/2;hz.position.set(0,.065,r);hz.receiveShadow=true;scene.add(hz);markShootable(hz,'road');
  }
  { // Static lane dashes + edge lines (instanced, world-anchored: no texture flow)
    const dashT=[],edgeT=[];
    for(const r of ROADS){
      for(let p=-546;p<=546;p+=12){
        if(ROADS.some(c=>Math.abs(p-c)<15))continue; // keep intersections clear
        dashT.push([r,p,0]);dashT.push([p,r,1]);dashT.push([r-5.6,p+6,0]);dashT.push([r+5.6,p+6,0]);dashT.push([p+6,r-5.6,1]);dashT.push([p+6,r+5.6,1]);
      }
      edgeT.push([r-10.6,0,0]);edgeT.push([r+10.6,0,0]);edgeT.push([0,r-10.6,1]);edgeT.push([0,r+10.6,1]);
    }
    const dashMat=new THREE.MeshBasicMaterial({color:0xf2f3ec,transparent:true,opacity:.72,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
    const dashes=new THREE.InstancedMesh(planeGeo(.34,4.6),dashMat,dashT.length);
    const edges=new THREE.InstancedMesh(planeGeo(.28,1210),dashMat,edgeT.length);
    const m4=new THREE.Matrix4(),v=new THREE.Vector3(),sc=new THREE.Vector3(1,1,1);
    dashT.forEach((t,i)=>{const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,t[2]?Math.PI/2:0));
      m4.compose(v.set(t[0],.105,t[1]),q,sc);dashes.setMatrixAt(i,m4);});
    edgeT.forEach((t,i)=>{const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,t[2]?Math.PI/2:0));
      m4.compose(v.set(t[0],.10,t[1]),q,sc);edges.setMatrixAt(i,m4);});
    dashes.receiveShadow=true;edges.receiveShadow=true;scene.add(dashes,edges);
  }
  // Radial avenues from the centre toward the bay, hills and river crossings.
  for(const road of RADIAL_ROADS){
    segmentStrip(road[0],road[1],17,.075,segmentRoadMat,scene,.07);
    segmentRail(road[0],road[1],-8.2,.42);segmentRail(road[0],road[1],8.2,.42);
  }
  // v62 outer ring roads: east / north / south belt roads at +-450, giving
  // the widened map real streets to drive (west stays Osaka Bay).
  segmentStrip([450,-450],[450,450],23,.06,segmentRoadMat,scene,.07);
  segmentStrip([-360,-450],[450,-450],23,.065,segmentRoadMat,scene,.07);
  segmentStrip([-360,450],[450,450],23,.065,segmentRoadMat,scene,.07);
  // Bridge decks, parapets and piers
  const bridgeGlow=nightGlowMat(0x38c8ff,.08,2.1),bridgeGlow2=nightGlowMat(0xff5aa8,.06,1.8);
  const bridge=(x,z,w,d)=>{
    box(w,.65,d,concreteMat,x,.18,z,scene,false);
    if(w<d){box(.65,1.0,d,steelMat,x-w/2+.35,.85,z,scene,false);box(.65,1.0,d,steelMat,x+w/2-.35,.85,z,scene,false);
      box(.16,.16,d,bridgeGlow,x-w/2+.35,1.42,z,scene,false);box(.16,.16,d,bridgeGlow2,x+w/2-.35,1.42,z,scene,false);}
    else{box(w,1.0,.65,steelMat,x,.85,z-d/2+.35,scene,false);box(w,1.0,.65,steelMat,x,.85,z+d/2-.35,scene,false);
      box(w,.16,.16,bridgeGlow,x,1.42,z-d/2+.35,scene,false);box(w,.16,.16,bridgeGlow2,x,1.42,z+d/2-.35,scene,false);}
  };
  for(const r of ROADS){
    bridge(r,GEO.yodo.center,25,78);bridge(r,GEO.yamato.center,25,68);
    bridge(GEO.canal.center,r,42,25);
    for(const pz of[GEO.yodo.center-18,GEO.yodo.center+18,GEO.yamato.center-15,GEO.yamato.center+15])
      cyl(1.4,1.8,2.4,concreteMat,r,-.7,pz,scene,10);
  }
  // Port causeway across the bay edge
  bridge(GEO.bayX-28,-18,92,25);
  // Central entertainment canal: stone banks, promenades, arched road bridges.
  for(const bz of[GEO.doton.minZ-2.2,GEO.doton.maxZ+2.2]){
    box(GEO.doton.maxX-GEO.doton.minX+16,1.25,3.4,concreteMat,0,.28,bz,scene,false);
    box(GEO.doton.maxX-GEO.doton.minX+16,.16,5.6,stdMat(0xb9ac93,.95),0,.10,bz+(bz<GEO.doton.center?-4.4:4.4),scene,false);
  }
  for(const bx of[-180,-90,0,90,180]){
    bridge(bx,GEO.doton.center,25,24);
    for(const side of[-1,1]){ // gentle arch + lantern posts on each bridge
      const arch=box(.5,.5,23,steelMat,bx+side*11.8,1.75,GEO.doton.center,scene,false);arch.rotation.x=.0;
      for(const lz of[-8,0,8]){cyl(.07,.09,3.4,steelMat,bx+side*11.6,2.4,GEO.doton.center+lz,scene,7);
        const lamp=new THREE.Mesh(cachedGeo('canalLamp',()=>new THREE.SphereGeometry(.30,10,8)),nightGlowMat(0xffc98a,.25,2.4));
        lamp.position.set(bx+side*11.6,4.25,GEO.doton.center+lz);scene.add(lamp);}
    }
  }
}

// Buildings and fictional signs
const signWords=['たこ焼き','うどん','カラオケ','なにわホテル','商店街','薬局','焼肉','カフェ','本屋','ゲーム','居酒屋','パン屋','お好み焼き','串カツ','喫茶','美容室','雑貨','花屋','文具','弁当','ラーメン','寿司','古着','家電','携帯修理','整体','学習塾','不動産','クリーニング','八百屋','コンビニ','スーパー','ドラッグ','100円均一','ホームセンター','郵便局','銀行','病院','歯科','保育園','駐車場','ガソリン','車修理','工場','倉庫','市場','青果','鮮魚','精肉','惣菜','カレー','焼鳥','立ち飲み','スナック','ホテル','簡易宿所','銭湯','理容','食堂','神社','寺','学校','パチンコ','牛丼','そば','定食','酒屋','米屋','金物','印刷','物流','水産','青果市場','オフィス','ジム','団地','町工場','商店','銭湯・サウナ','本・雑誌','診療所'];

// Fictional ward districts: geography, fast-travel points and streetscape character.
const DISTRICTS=[
 {id:'konohana',name:'此花区',desc:'家とムービーパークのある湾岸',spawn:[-194.5,-222],accent:'#1565c0',height:.62,sign:.34,plaza:.12,mats:[1,3,6,2],pop:66,day:4,rect:[-388,-350,208,320]},
 {id:'kita',name:'北区',desc:'ツインタワーとオフィスのキタ',spawn:[-74.5,-225],accent:'#37474f',height:1.22,sign:.55,plaza:.06,mats:[1,3,6,2],pop:139,day:10,rect:[-180,-350,240,290]},
 {id:'fukushima',name:'福島区',desc:'北区の西、川と商店の街',spawn:[-149.5,-104],accent:'#00897b',height:.78,sign:.48,plaza:.08,mats:[0,2,4,7],pop:77,day:5,rect:[-180,-180,90,240]},
 {id:'chuo',name:'中央区',desc:'川沿い繁華街と看板の中心',spawn:[14.5,0],accent:'#c62828',height:1.18,sign:.78,plaza:.05,mats:[0,2,4,7],pop:105,day:10,rect:[-90,-180,360,240]},
 {id:'nishi',name:'西区',desc:'ドーム西側と堀江風の街',spawn:[-104.5,84],accent:'#ef6c00',height:.85,sign:.62,plaza:.07,mats:[5,7,0,2],pop:106,day:6,rect:[-270,-60,180,210]},
 {id:'minato',name:'港区',desc:'水族館・観覧車・港の湾岸',spawn:[-345.5,165],accent:'#0277bd',height:.48,sign:.22,plaza:.05,mats:[1,3,6,6],pop:79,day:5,rect:[-455,150,185,150]},
 {id:'taisho',name:'大正区',desc:'川に囲まれた下町と屋台',spawn:[-135,132],accent:'#6d4c41',height:.62,sign:.58,plaza:.08,mats:[5,7,0,2],pop:63,day:3,rect:[-180,90,90,150]},
 {id:'naniwa',name:'浪速区',desc:'展望塔と下町飲食店街',spawn:[44.5,180],accent:'#ad1457',height:.68,sign:.72,plaza:.06,mats:[2,4,5,7],pop:83,day:9,rect:[-30,60,120,180]},
 {id:'tennoji',name:'天王寺区',desc:'寺町と駅前の街',spawn:[104.5,132],accent:'#6a1b9a',height:.82,sign:.52,plaza:.10,mats:[2,4,5,7],pop:86,day:8,rect:[60,60,150,90]},
 {id:'abeno',name:'阿倍野区',desc:'超高層と商店の下町',spawn:[134.5,270],accent:'#4527a0',height:.88,sign:.55,plaza:.10,mats:[2,4,5,7],pop:111,day:7,rect:[-60,150,270,165]},
 {id:'joto',name:'城東区',desc:'城公園の東、駅前ビルと住宅',spawn:[269.5,-135],accent:'#00897b',height:.78,sign:.42,plaza:.12,mats:[0,1,4,6],pop:166,day:4,rect:[255,-350,45,290]},
 {id:'ikuno',name:'生野区',desc:'東の商店と住宅の街',spawn:[224.5,132],accent:'#558b2f',height:.60,sign:.50,plaza:.10,mats:[4,2,7,5],pop:129,day:4,rect:[210,-60,160,300]},
 {id:'yodogawa',name:'淀川区',desc:'大河の北岸・住宅と公園',spawn:[-104.5,-405],accent:'#2e7d32',height:.58,sign:.30,plaza:.18,mats:[0,2,4,6],pop:182,day:3,rect:[-455,-455,455,105]},
 {id:'higashiyodogawa',name:'東淀川区',desc:'大河の北東・住宅街',spawn:[134.5,-405],accent:'#43a047',height:.58,sign:.30,plaza:.16,mats:[0,2,4,6],pop:172,day:3,rect:[0,-455,455,105]},
 {id:'suminoe',name:'住之江区',desc:'南港と緑地の湾岸',spawn:[-194.5,330],accent:'#0277bd',height:.55,sign:.28,plaza:.14,mats:[1,3,6,6],pop:121,day:3,rect:[-270,240,210,215]},
 {id:'sumiyoshi',name:'住吉区',desc:'団地と下町・住吉の南',spawn:[44.5,405],accent:'#558b2f',height:.60,sign:.38,plaza:.15,danchi:.72,mats:[4,2,7,5],pop:154,day:3,rect:[-60,315,270,140]},
 {id:'higashisumiyoshi',name:'東住吉区',desc:'団地の多い南東の住宅街',spawn:[224.5,270],accent:'#7cb342',height:.60,sign:.40,plaza:.12,danchi:.78,mats:[4,2,7,5],pop:130,day:2,rect:[180,150,135,305]},
 {id:'miyakojima',name:'都島区',desc:'北区の東・川沿いの住宅街',spawn:[104.5,-225],accent:'#00838f',height:.68,sign:.42,plaza:.12,mats:[0,2,4,6],pop:105,day:3,rect:[60,-350,120,170]},
 {id:'nishiyodogawa',name:'西淀川区',desc:'淀川北岸の西・国道2号/43号',spawn:[-284.5,-405],accent:'#2e7d32',height:.55,sign:.34,plaza:.14,mats:[0,2,4,6],pop:96,day:2,rect:[-455,-455,275,105]},
 {id:'higashinari',name:'東成区',desc:'中央区の東・商店と住宅',spawn:[194.5,0],accent:'#ef6c00',height:.62,sign:.52,plaza:.08,mats:[2,4,5,7],pop:83,day:4,rect:[150,-60,105,210]},
 {id:'asahi',name:'旭区',desc:'城東区の北・住宅街',spawn:[194.5,-270],accent:'#43a047',height:.56,sign:.34,plaza:.14,mats:[0,2,4,6],pop:91,day:2,rect:[180,-350,120,170]},
 {id:'nishinari',name:'西成区',desc:'あいりん地区・簡易宿所と下町',spawn:[-45,190],accent:'#8d6e63',height:.46,sign:.72,plaza:.04,airin:.85,mats:[5,7,0,2],pop:106,day:6,rect:[-120,150,120,165]},
 {id:'tsurumi',name:'鶴見区',desc:'東の緑地と住宅街',spawn:[374.5,-135],accent:'#26a69a',height:.54,sign:.32,plaza:.20,mats:[0,2,4,6],pop:111,day:2,rect:[300,-350,155,290]},
 {id:'hirano',name:'平野区',desc:'団地の多い東南の住宅街',spawn:[374.5,270],accent:'#7cb342',height:.58,sign:.38,plaza:.14,danchi:.82,mats:[4,2,7,5],pop:197,day:3,rect:[300,60,155,395]},
];
const DISTRICT_BY_ID=Object.fromEntries(DISTRICTS.map(d=>[d.id,d]));
// Ward streetscape profiles (Osaka map character): downtown office/entertainment,
// commercial shotengai, residential, danchi, port/industrial, green/castle side.
const DISTRICT_PROFILES={
 downtown:{mats:[8,1,14,6,9],ground:0xb9b2a4,shopRate:.96,convRate:.16,treeRate:.34,heightMul:1.12,pool:['オフィス','カラオケ','居酒屋','ラーメン','薬局','カフェ','焼肉','寿司','ゲーム','ホテル','立ち飲み','スナック','銀行','家電','携帯修理','本・雑誌','ジム']},
 commercial:{mats:[0,2,5,7,13,15],ground:0xc0b49c,shopRate:.92,convRate:.15,treeRate:.40,heightMul:.92,pool:['商店街','たこ焼き','お好み焼き','串カツ','居酒屋','ラーメン','うどん','薬局','パチンコ','焼鳥','食堂','酒屋','古着','美容室','銭湯・サウナ']},
 residential:{mats:[0,2,4,9,15,1],ground:0xbdb49e,shopRate:.62,convRate:.13,treeRate:.72,heightMul:.78,pool:['商店','スーパー','薬局','パン屋','弁当','美容室','クリーニング','八百屋','精肉','鮮魚','惣菜','郵便局','歯科','保育園','理容','米屋','学校','診療所']},
 danchi:{mats:[11,11,4,9,15],ground:0xb5b394,shopRate:.52,convRate:.16,treeRate:.78,heightMul:.82,pool:['団地','商店街','スーパー','ドラッグ','弁当','パン屋','郵便局','病院','美容室','クリーニング','惣菜','100円均一','学習塾','保育園']},
 port:{mats:[12,12,3,6,1],ground:0xa9ada6,shopRate:.56,convRate:.10,treeRate:.30,heightMul:.62,pool:['町工場','倉庫','工場','食堂','弁当','車修理','ガソリン','市場','鮮魚','ホームセンター','物流','水産','金物','青果市場']},
 green:{mats:[0,4,9,2,15],ground:0xaeb894,shopRate:.60,convRate:.12,treeRate:.92,heightMul:.80,pool:['神社','寺','学校','カフェ','パン屋','雑貨','本屋','花屋','薬局','弁当','喫茶','文具','商店']},
 lodging:{mats:[13,5,7,0,2],ground:0xb3a58e,shopRate:.94,convRate:.14,treeRate:.26,heightMul:.70,pool:['簡易宿所','ホテル','食堂','居酒屋','立ち飲み','銭湯・サウナ','弁当','酒屋','カラオケ','スナック','薬局','商店街']},
};
function profileNameForDistrict(d){
  if(['kita','chuo'].includes(d.id))return 'downtown';
  if(['fukushima','nishi','naniwa','tennoji','abeno','higashinari','ikuno','taisho'].includes(d.id))return 'commercial';
  if(d.id==='nishinari')return 'lodging';
  if(['minato','suminoe'].includes(d.id))return 'port';
  if(d.danchi)return 'danchi';
  if(['joto','tsurumi','miyakojima'].includes(d.id))return 'green';
  return 'residential';
}
for(const d of DISTRICTS){
  d.profileName=profileNameForDistrict(d);
  d.profile=DISTRICT_PROFILES[d.profileName];
  d.mats=d.profile.mats;
}
const profileGroundMats={};
function profileGroundMat(district){
  const key=district.profileName;
  if(!profileGroundMats[key])profileGroundMats[key]=new THREE.MeshStandardMaterial({map:groundTex,color:district.profile.ground,roughness:.97,envMapIntensity:.08});
  return profileGroundMats[key];
}
function districtAt(x,z){
  // 24-ward layout following real Osaka (simplified from OpenStreetMap):
  // Nishiyodogawa/Yodogawa/Higashiyodogawa north of the Yodo; Konohana west;
  // Kita (twin towers) NW, castle in eastern Chuo, dome in southern Nishi,
  // observation tower in southern Naniwa (Shinsekai side), supertall in
  // Abeno SE of it, aquarium/ferris in Minato, movie park in Konohana.
  const D=DISTRICT_BY_ID;
  if(z<-350)return x<-180?D.nishiyodogawa:x<90?D.yodogawa:D.higashiyodogawa;
  if(z>371)return x<-60?D.suminoe:x<210?D.sumiyoshi:x<315?D.higashisumiyoshi:D.hirano;
  if(z<-180){
    if(x<-180)return D.konohana; if(x<60)return D.kita;
    if(x<180)return D.miyakojima; if(x<300)return D.asahi; return D.tsurumi;
  }
  if(z<-60){
    if(x<-180)return D.konohana; if(x<-90)return D.fukushima;
    if(x<30)return D.kita; if(x<255)return D.chuo; // castle park is Chuo
    if(x<300)return D.joto; return D.tsurumi;
  }
  if(z<60){
    if(x<-270)return D.konohana; if(x<-90)return D.nishi;
    if(x<150)return D.chuo; if(x<255)return D.higashinari;
    return x<330?D.ikuno:D.hirano;
  }
  if(z<150){
    if(x<-270)return D.konohana; if(x<-180)return D.nishi; // dome block
    if(x<-90)return z<105?D.nishi:D.taisho;
    if(x<60)return D.naniwa; if(x<180)return D.tennoji;
    return x<315?D.ikuno:D.hirano;
  }
  if(z<240){
    if(x<-270)return D.minato; if(x<-120)return D.taisho;
    if(x<0)return D.nishinari; if(x<90)return D.naniwa; // Shinsekai strip
    if(x<210)return D.abeno; // supertall / Tennoji station front, Abeno side
    return x<315?D.higashisumiyoshi:D.hirano;
  }
  if(z<300){
    if(x<-270)return D.minato; if(x<-60)return D.suminoe;
    if(x<180)return D.abeno;
    return x<315?D.higashisumiyoshi:D.hirano;
  }
  if(x<-60)return D.suminoe; if(x<210)return D.sumiyoshi;
  return x<315?D.higashisumiyoshi:D.hirano;
}
const _signTexCache=new Map();
function signTexture(word,color){
  // v75: cache by word+color. This was called per sign instance
  // (stations, trains, taxis, shops...), creating ~1,900 textures.
  const key=word+'|'+color;
  if(_signTexCache.has(key))return _signTexCache.get(key);
  const tex=canvasTex(176,88,(x,w,h)=>{x.fillStyle=color;x.fillRect(0,0,w,h);x.strokeStyle='#fff';x.lineWidth=5;x.strokeRect(5,5,w-10,h-10); // v77 sign tex slightly smaller
    x.fillStyle='#fff';x.font=`900 ${word.length>5?25:word.length>4?31:38}px sans-serif`;x.textAlign='center';x.textBaseline='middle';x.fillText(word,w/2,h/2);});
  _signTexCache.set(key,tex);return tex;
}
const _signMatCache=new Map();
function signMatFor(word,color,opts=''){const key=word+'|'+color+'|'+opts;
  if(!_signMatCache.has(key)){const o={map:signTexture(word,color)};
    if(opts.includes('double'))o.side=THREE.DoubleSide;
    if(opts.includes('raw'))o.toneMapped=false;
    if(opts.includes('alpha'))o.transparent=true;
    _signMatCache.set(key,new THREE.MeshBasicMaterial(o));}
  return _signMatCache.get(key);}
const signMats=signWords.map((w,i)=>new THREE.MeshBasicMaterial({map:signTexture(w,['#c62828','#1565c0','#ef6c00','#00897b','#6a1b9a','#ad1457'][i%6]),toneMapped:false}));
const signMatByWord=Object.fromEntries(signWords.map((w,i)=>[w,signMats[i]]));

// Ward name boards at each fast-travel point make the current area readable in-world.
for(const district of DISTRICTS){
  const [sx,sz]=district.spawn;
  // Board stands on the block corner, never over the carriageway.
  const nearRoad=v=>ROADS.reduce((a,r)=>Math.abs(v-r)<Math.abs(v-a)?r:a,ROADS[0]);
  const bx=sx+(Math.abs(sx-nearRoad(sx))<16?(sx>=nearRoad(sx)?16.5:-16.5):3.2);
  const bz=sz+(Math.abs(sz-nearRoad(sz))<16?(sz>=nearRoad(sz)?16.5:-16.5):2.6);
  if(!propClear(bx,bz,.6))continue; // v64
  cyl(.09,.11,4.6,steelMat,bx,2.3,bz,scene,8);
  const board=new THREE.Mesh(planeGeo(4.6,1.5),signMatFor(district.name,district.accent,'double raw'));
  board.position.set(bx,3.9,bz);board.rotation.y=.35;scene.add(board);
}
// Fictional detention frontage used after an arrest.
{
  const sign=new THREE.Mesh(planeGeo(6.5,1.8),signMatFor('まんなか留置所','#17365d','double'));
  sign.position.set(20.4,4.6,-24);sign.rotation.y=-Math.PI/2;scene.add(sign);
  cyl(.11,.14,4.8,steelMat,20.4,2.4,-28.2,scene,8);cyl(.11,.14,4.8,steelMat,20.4,2.4,-19.8,scene,8);
  box(1.2,3.2,10.5,stdMat(0xd8d2c2,.88),21.2,1.6,-24,scene,false);
  const door=new THREE.Mesh(planeGeo(2.4,2.7),glassMat);door.position.set(20.55,1.45,-24);door.rotation.y=-Math.PI/2;scene.add(door);
}
function addBuilding(x,z,w,d,h,style=null,lite=false){
  w=Math.round(w);d=Math.round(d);h=Math.max(5,Math.round(h)); // quantised sizes reuse cached geometry
  if(!footprintClear(x,z,w,d)){cityStats.rejectedBuildings++;return null;}
  cityStats.buildings++;
  const bi=()=>style&&style.mats?style.mats[Math.floor(srand(style.mats.length))]:Math.floor(srand(BASE_BUILDING_MATS));
  const roof=schoice(roofMats);
  const mats=[buildingFaceMat(bi(),d,h),buildingFaceMat(bi(),d,h),roof,roof,buildingFaceMat(bi(),w,h),buildingFaceMat(bi(),w,h)];
  const b=box(w,h,d,mats,x,h/2+.18,z);b.userData.kind='building';shootables.push(b);
  box(w+.7,.55,d+.7,concreteMat,x,h+.42,z,scene,false);
  if(h<58&&lite!==2){const side=srand()<.5?1:-1;box(Math.min(7,w*.4),.22,2.2,darkMat,x,3.25,z+side*(d/2+1.05),scene,false);
    const door=new THREE.Mesh(planeGeo(2.6,3.1),glassMat);door.position.set(x,1.72,z+side*(d/2+.07));if(side<0)door.rotation.y=Math.PI;scene.add(door);}
  colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
  if(srand()<((style?style.sign:.42)*(lite===2?.55:1))){
    const side=srand()<.5?1:-1;
    const sign=new THREE.Mesh(planeGeo(Math.min(9,w*.55),2.6),style&&style.profile?signMatByWord[schoice(style.profile.pool)]:schoice(signMats));
    sign.position.set(x,srand(5,Math.max(6,h*.55)),z+side*(d/2+.08));if(side<0)sign.rotation.y=Math.PI;scene.add(sign);
  }
  if(!lite&&h>42&&srand()<.5)box(w*.42,2.2,d*.42,concreteMat,x+srand(-w/5,w/5),h+1.25,z+srand(-d/5,d/5));
  // Rooftop / facade life: AC units, water tank, antenna, balconies, vertical sign.
  if(!lite&&h<70&&srand()<.72){
    const acCount=2+Math.floor(srand(4));
    for(let i=0;i<acCount;i++)box(1.15,.82,.42,steelMat,x+srand(-w/2+2,w/2-2),srand(2.2,Math.max(3,h*.72)),z+(srand()<.5?-1:1)*(d/2+.24),scene,false);
  }
  if(!lite&&h>24&&srand()<.42){const tank=cyl(2.1,2.3,3.4,concreteMat,x+srand(-w/4,w/4),h+2.15,z+srand(-d/4,d/4),scene,14);tank.castShadow=false;}
  if(!lite&&h>30&&srand()<.5){cyl(.05,.09,7,steelMat,x+srand(-w/3,w/3),h+3.8,z+srand(-d/3,d/3),scene,6);box(2.6,.08,.08,steelMat,x,h+6.6,z,scene,false);}
  if(!lite&&h>=14&&h<=46&&srand()<.62){
    const side=srand()<.5?1:-1,floors=Math.min(5,Math.floor(h/6));
    for(let f=0;f<floors;f++)for(let bx=-1;bx<=1;bx++){
      if(srand()<.28)continue;
      box(5.6,.18,1.45,concreteMat,x+bx*(w/3.2),3.6+f*5.4,z+side*(d/2+.78),scene,false);
      box(5.6,.72,.10,steelMat,x+bx*(w/3.2),4.05+f*5.4,z+side*(d/2+1.48),scene,false);
    }
  }
  if(h<58&&lite!==2&&srand()<(lite?.30:.58)){
    const side=srand()<.5?1:-1;
    const vs=new THREE.Mesh(planeGeo(1.3,5.2),schoice(signMats));
    vs.position.set(x+(srand()<.5?-1:1)*(w/2-.8),5.6,z+side*(d/2+.18));if(side<0)vs.rotation.y=Math.PI;scene.add(vs);
    const noren=box(5.8,1.05,.10,schoice([darkMat,whiteMat]),x,3.55,z+side*(d/2+.22),scene,false);
    for(let i=-2;i<=2;i++)box(.08,1.05,.12,whiteMat,x+i*1.15,3.55,z+side*(d/2+.29),scene,false);
  }
  return b;
}
{
  const centers=[];for(let i=0;i<ROADS.length-1;i++)centers.push((ROADS[i]+ROADS[i+1])/2);
  for(const cx of centers)for(const cz of centers){
    if(isWaterAt(cx,cz)||cx<GEO.bayX+24)continue;
    if(nearRailCorridor(cx,cz,31))continue;
    if(RADIAL_ROADS.some(r=>nearestOnPolyline(r,cx,cz).dist<37))continue;
    if(expresswayInfo(cx,cz).deckDist<31)continue;
    if(nearLandmark(cx,cz,6))continue; // reserved landmark plots
    if(Math.abs(cz-GEO.doton.center)<52&&Math.abs(cx)<235)continue; // canal + banks + arcade frontage
    const district=districtAt(cx,cz),prof=district.profile;
    const plaza=srand()<district.plaza*(prof===DISTRICT_PROFILES.downtown?.30:.55); // v65: fewer empty plaza blocks
    if(plaza){
      const kind=prof===DISTRICT_PROFILES.port?'containers':prof===DISTRICT_PROFILES.downtown||prof===DISTRICT_PROFILES.commercial?'parking':srand()<.72?'park':'parking';
      if(kind==='park'){
        box(66,.36,66,new THREE.MeshStandardMaterial({color:district.profileName==='green'?0x6f9a58:0x7da05e,roughness:1}),cx,.18,cz,scene,false);
        box(66,.40,5,concreteMat,cx,.20,cz,scene,false);box(5,.40,66,concreteMat,cx,.20,cz,scene,false);
        for(const ox of[-24,-12,12,24])for(const oz of[-24,-12,12,24])if(srand()<.72)parkTreeSpots.push([cx+ox+srand(-3,3),cz+oz+srand(-3,3),'park']);
        if(['tennoji','sumiyoshi','abeno'].includes(district.id)){ // shrine/temple corner: torii + hall, inside the block
          const red=stdMat(0xb7372e,.6);
          for(const ox of[-3.4,3.4])cyl(.32,.38,6.4,red,cx+ox,3.2,cz+18,scene,10);
          box(10.5,.65,.65,red,cx,6.55,cz+18,scene,false);box(8.6,.5,.5,red,cx,5.15,cz+18,scene,false);
          addBuilding(cx,cz-14,20,14,7,district,true);
        }else if(district.danchi||district.profileName==='residential'){ // playground
          box(7,.35,2.2,stdMat(0xe85d18,.6),cx-14,.9,cz-14,scene,false).rotation.z=.32;
          for(const ox of[-3,3])cyl(.09,.11,3.4,steelMat,cx+14+ox,1.7,cz-14,scene,7);
          box(7.4,.18,.18,steelMat,cx+14,3.35,cz-14,scene,false);
          box(1.1,.12,.55,darkMat,cx+12.6,1.15,cz-14,scene,false);box(1.1,.12,.55,darkMat,cx+15.4,1.15,cz-14,scene,false);
        }
      }else if(kind==='containers'){
        box(66,.36,66,stdMat(0x8d9296,.96),cx,.18,cz,scene,false);
        for(let i=0;i<9;i++){
          const px=cx-22+(i%3)*22,pz=cz-20+Math.floor(i/3)*20,stack=1+Math.floor(srand(3));
          if(!footprintClear(px,pz,17,7))continue;
          for(let lvl=0;lvl<stack;lvl++)containerTransforms.push({x:px,y:1.45+lvl*2.9,z:pz,color:schoice([0xc62828,0x1565c0,0x2e7d32,0xef6c00,0x455a64,0x00838f])});
          colliders.push({minX:px-8.5,maxX:px+8.5,minZ:pz-3.5,maxZ:pz+3.5});
        }
      }else{ // parking lot
        box(66,.36,66,stdMat(0x3d4248,.97),cx,.18,cz,scene,false);
        for(let i=-3;i<=3;i++){parkingLineTransforms.push([cx+i*9,cz-18,0]);parkingLineTransforms.push([cx+i*9,cz+18,0]);}
      }
      continue;
    }
    box(66,.36,66,profileGroundMat(district),cx,.18,cz,scene,false);
    const hh=v=>Math.max(7,v*district.height*prof.heightMul);
    if(district.danchi&&srand()<district.danchi){ // slab danchi: long blocks, balconies, gaps
      for(const oz of[-19,0,19])addBuilding(cx,cz+oz,54,15,srand(28,44),district,true);
      continue;
    }
    if(district.airin&&srand()<district.airin){ // Airin: dense low-rise lodging blocks
      for(const ox of[-17,17])for(const oz of[-17,17])addBuilding(cx+ox,cz+oz,srand(22,28),srand(22,28),srand(8,17),district,true);
      continue;
    }
    if(district.profileName==='port'&&srand()<.62){ // wide low warehouses / factories
      addBuilding(cx,cz-17,srand(42,56),26,srand(10,19),district,true);
      addBuilding(cx,cz+17,srand(42,56),26,srand(10,19),district,true);
      continue;
    }
    // Dense quadrant blocks everywhere (lite detail keeps draw calls in check):
    // downtown tall, commercial mid-rise, residential/green lower with gaps.
    const fourProb=district.profileName==='downtown'||district.profileName==='commercial'||district.profileName==='lodging'?.98:district.profileName==='residential'||district.profileName==='green'?.94:.88; // v65
    if(srand()<fourProb){
      for(const ox of[-17,17])for(const oz of[-17,17]){
        if((district.profileName==='residential'||district.profileName==='green')&&srand()<.05)continue; // v65: rare garden gap
        const hBase=district.profileName==='downtown'?srand(34,92):district.profileName==='commercial'?srand(18,52):district.profileName==='lodging'?srand(10,26):srand(10,34);
        addBuilding(cx+ox,cz+oz,srand(23,29),srand(23,29),hh(hBase),district,true);
      }
    }else{
      addBuilding(cx-17,cz,srand(24,30),srand(38,52),hh(srand(16,58)),district,true);
      addBuilding(cx+17,cz,srand(24,30),srand(38,52),hh(srand(16,58)),district,true);
    }
  }
}

// v62 outer belt: new blocks beyond the old edge (centres +-405) so the
// widened map is lived-in, not empty. Same guards as the core city:
// water / rail corridor / radial / expressway / landmark plots are skipped,
// footprintClear keeps buildings off every road including the ring roads.
{
  const outer=[-405,405],core=[];for(let i=0;i<ROADS.length-1;i++)core.push((ROADS[i]+ROADS[i+1])/2);
  // v65: far belt beyond the ring roads (centres +-495) fills the widened
  // map edge; west is bay and the river rows are skipped by the water guard.
  const far=[-495,495],spots=[],seenSpot=new Set();
  const addSpot=(cx,cz)=>{const k=cx+','+cz;if(!seenSpot.has(k)){seenSpot.add(k);spots.push([cx,cz]);}};
  for(const cx of outer)for(const cz of[...core,...outer])addSpot(cx,cz);
  for(const cz of outer)for(const cx of core)addSpot(cx,cz);
  for(const cx of far)for(const cz of[...core,...outer,...far])addSpot(cx,cz);
  for(const cz of far)for(const cx of[...core,...outer])addSpot(cx,cz);
  // v65: second far row (+-540). The Yodo north bank (Nishiyodogawa /
  // Yodogawa / Higashiyodogawa) previously had almost no blocks: the
  // +-405 row sits in the river and was skipped by the water guard.
  const far2=[-540,540];
  for(const cx of far2)for(const cz of[...core,...outer,...far])addSpot(cx,cz);
  for(const cz of far2)for(const cx of[...core,...outer,...far])addSpot(cx,cz);
  for(const [cx,cz] of spots){
    if(isWaterAt(cx,cz)||cx<GEO.bayX+24)continue;
    if(nearRailCorridor(cx,cz,31))continue;
    if(RADIAL_ROADS.some(r=>nearestOnPolyline(r,cx,cz).dist<37))continue;
    if(expresswayInfo(cx,cz).deckDist<31)continue;
    if(nearLandmark(cx,cz,6))continue;
    const district=districtAt(cx,cz);
    const isFar=Math.abs(cx)>450||Math.abs(cz)>450;
    const roll=srand();
    if(roll<(isFar?.10:.16)){ // park with trees (instanced later via parkTreeSpots)
      box(66,.36,66,stdMat(0x7da05e,1),cx,.18,cz,scene,false);
      box(66,.40,5,concreteMat,cx,.20,cz,scene,false);box(5,.40,66,concreteMat,cx,.20,cz,scene,false);
      for(const ox of[-24,-12,12,24])for(const oz of[-24,-12,12,24])if(srand()<.72)parkTreeSpots.push([cx+ox+srand(-3,3),cz+oz+srand(-3,3),'park']);
    }else if(roll<(isFar?.16:.24)){ // parking
      box(66,.36,66,stdMat(0x3d4248,.97),cx,.18,cz,scene,false);
      for(let i=-3;i<=3;i++){parkingLineTransforms.push([cx+i*9,cz-18,0]);parkingLineTransforms.push([cx+i*9,cz+18,0]);}
    }else{
      box(66,.36,66,profileGroundMat(district),cx,.18,cz,scene,false);
      const oxs=cx>520?[-22,6]:cx<-520?[-6,22]:[-17,17];
      const ozs=cz>520?[-22,6]:cz<-520?[-6,22]:[-17,17];
      const north3=cz<-350; // Nishiyodogawa / Yodogawa / Higashiyodogawa
      for(const ox of oxs)for(const oz of ozs){
        if(srand()<(isFar?.04:.06))continue; // v65: outer/far belt filled in
        const before=cityStats.buildings;
        if(north3&&srand()<.28){ // machi-koba: low wide workshop / warehouse
          addBuilding(cx+ox,cz+oz,srand(28,34),srand(18,23),srand(8,13),
            {...district,mats:[12,12,3,6],sign:.30},isFar?2:true);
        }else if(north3&&srand()<.45){ // taller mansion blocks along the river side
          addBuilding(cx+ox,cz+oz,srand(23,29),srand(21,27),Math.max(14,srand(22,46)*district.height),district,isFar?2:true);
        }else{
          addBuilding(cx+ox,cz+oz,srand(22,28),srand(22,28),Math.max(7,srand(10,34)*district.height),district,isFar?2:true);
        }
        if(isFar&&cityStats.buildings>before)cityStats.farBeltBuildings++;
        if(north3&&cityStats.buildings>before)cityStats.northBuildings=(cityStats.northBuildings||0)+1;
      }
    }
  }
}

// v65: Yodo north-bank strip (between the river edge and the north ring
// road): a continuous row of mansions / workshops / shops so the three
// north wards read as built-up from the bridges. footprintClear keeps
// every slab off the river, ring road, rail and radial avenues.
{
  for(const cx of[-315,-225,-135,-45,45,135,225,315,405])for(const ox of[-16,16]){
    const x=cx+ox,district=districtAt(x,-428),before=cityStats.buildings;
    if(srand()<.22)addBuilding(x,-428,28,14,srand(8,12),{...district,mats:[12,3,6],sign:.34},true); // workshop
    else addBuilding(x,-428,srand(24,28),14,Math.max(11,srand(16,38)*district.height),district,true); // mansion
    if(cityStats.buildings>before)cityStats.northBuildings=(cityStats.northBuildings||0)+1;
  }
}

// Instanced plaza props collected during block generation (2 draw calls).
{
  if(parkingLineTransforms.length){
    const lines=new THREE.InstancedMesh(new THREE.BoxGeometry(.28,.05,13),whiteMat,parkingLineTransforms.length);
    const m4=new THREE.Matrix4();
    parkingLineTransforms.forEach((t,i)=>{m4.makeTranslation(t[0],.40,t[1]);lines.setMatrixAt(i,m4);});
    lines.receiveShadow=true;scene.add(lines);
  }
  if(containerTransforms.length){
    const boxes=new THREE.InstancedMesh(new THREE.BoxGeometry(17,2.85,7),new THREE.MeshStandardMaterial({roughness:.62,metalness:.28}),containerTransforms.length);
    const m4=new THREE.Matrix4(),col=new THREE.Color();
    containerTransforms.forEach((t,i)=>{m4.makeTranslation(t.x,t.y,t.z);boxes.setMatrixAt(i,m4);boxes.setColorAt(i,col.setHex(t.color));});
    if(boxes.instanceColor)boxes.instanceColor.needsUpdate=true;
    boxes.castShadow=true;boxes.receiveShadow=true;scene.add(boxes);
  }
}

// Landmarks: fictional names, shapes/positions echoing real Osaka geography.
// NW twin towers, E castle+park, centre canal arcade, S observation tower,
// SE 300m-class tower, W dome, bay aquarium + ferris wheel.
let ferris;
// v69: fictional movie theme park on the Konohana bay side (Sakurajima
// relative position: bay to the west, west-coast rail to the north, home /
// dome to the east, aquarium / ferris / airport to the south). Fictional
// name, no real logos or characters.
const PARK={x:-315,z:45,gate:new THREE.Vector3(-286,0,45),points:[],floats:[],flags:[],staff:[],soundT:2,bgmStep:0};
let parkRide=null;
{
  const L=id=>LANDMARKS.find(l=>l.id===id);
  const sign=(word,color,w,h,x,y,z,ry=0)=>{w=Math.min(w,14);h=Math.min(h,3); // v61 sign cap
    const m=new THREE.Mesh(planeGeo(w,h),signMatFor(word,color,'double raw'));
    m.position.set(x,y,z);m.rotation.y=ry;scene.add(m);markShootable(m,'structure');return m;
  };
  const collide=(x,z,hx,hz)=>colliders.push({minX:x-hx,maxX:x+hx,minZ:z-hz,maxZ:z+hz});
  const glassTowerMat=new THREE.MeshPhysicalMaterial({color:0x2b4d63,roughness:.16,metalness:.25,clearcoat:.6,envMapIntensity:1.1});
  const stoneMat=stdMat(0x8d8a80,.95);
  const parkMat=stdMat(0x6f9a58,1);
  const leafMat=stdMat(0x3f7d3a,1,0,'flat');
  const trunkMat=stdMat(0x5b4632,1);
  const tree=(x,z,sc=1)=>{if(!propClear(x,z,.8))return; // v64: never in a carriageway
    cyl(.20*sc,.32*sc,3.2*sc,trunkMat,x,1.6*sc,z,scene,7);
    const c=new THREE.Mesh(cachedGeo('lmLeaf',()=>new THREE.IcosahedronGeometry(2.2,1)),leafMat);
    c.position.set(x,4.6*sc,z);c.scale.set(sc,sc*.92,sc);c.castShadow=true;scene.add(c);};

  // --- NW: twin towers joined by a sky garden (Umeda side) ---
  {const {x,z}=L('twin');
   box(86,.4,72,concreteMat,x,.2,z,scene,false);
   for(const dx of[-19,19]){
     const t=box(26,112,26,glassTowerMat,x+dx,56,z);markShootable(t,'building');
     box(27.5,3,27.5,steelMat,x+dx,113.5,z,scene,false);
     for(let f=0;f<14;f++)box(26.4,.35,26.4,nightGlowMat(0x9fd4ff,.05,1.1),x+dx,6+f*7.8,z,scene,false);
     collide(x+dx,z,13.5,13.5);
   }
   const deck=box(64,4.5,30,glassTowerMat,x,108,z);markShootable(deck,'building'); // sky garden deck
   box(66,1.2,32,steelMat,x,111,z,scene,false);
   const ring=new THREE.Mesh(new THREE.TorusGeometry(15,1.0,8,40),nightGlowMat(0x38c8ff,.10,2.4));
   ring.rotation.x=Math.PI/2;ring.position.set(x,112.6,z);scene.add(ring);
   for(const dx of[-19,19]){const esc=cyl(.8,.8,34,steelMat,x+dx*.45,88,z+16,scene,8);esc.rotation.z=dx<0?-.62:.62;} // diagonal escalators
   sign('きたまちツインタワー','#174f6b',34,6,x,10,z+15.5);
   for(let i=-3;i<=3;i++)tree(x+i*12,z+30,.9);
  }
  // --- E/NE: castle keep in a park with moat, stone walls, cherry trees ---
  {const {x,z}=L('castle');
   // v78: proper keep -- trapezoidal ishigaki stone base with a stone
   // texture, white plaster tiers with window rows, dark tiled hip roofs
   // with eaves/ridge/gables and golden shachi, corner turrets, a real
   // moat ring (swimmable) and a bridge. Shared textures/materials only.
   box(84,.4,84,parkMat,x,.2,z,scene,false); // park inside the block
   const moatMat=new THREE.MeshPhysicalMaterial({color:0x2e6f92,roughness:.12,metalness:.05,clearcoat:.6,envMapIntensity:1.0});
   for(const [mw,md,mx,mz] of [[78,10,0,-32],[78,10,0,32],[10,54,-34,0],[10,54,34,0]]){
     const moat=box(mw,.35,md,moatMat,x+mx,.16,z+mz,scene,false);moat.receiveShadow=true;}
   const stoneTex=canvasTex(256,256,(c,w,h)=>{
     c.fillStyle='#7d7a72';c.fillRect(0,0,w,h);
     for(let row=0;row<6;row++)for(let col=0;col<4;col++){
       const px=col*64+(row%2)*32-32,py=row*43;
       const g=c.createLinearGradient(px,py,px+62,py+41);
       g.addColorStop(0,'#9a968c');g.addColorStop(.55,'#83807a');g.addColorStop(1,'#66635c');
       c.fillStyle=g;c.fillRect(px+2,py+2,60,39);
       c.strokeStyle='rgba(40,38,34,.55)';c.lineWidth=3;c.stroke();
       c.fillStyle='rgba(255,255,255,.10)';c.fillRect(px+6,py+5,52,7);}
   },3,1);
   const ishigakiMat=new THREE.MeshStandardMaterial({map:stoneTex,bumpMap:stoneTex,bumpScale:.06,roughness:.96});
   const wallTex=canvasTex(256,128,(c,w,h)=>{
     c.fillStyle='#f2ecdd';c.fillRect(0,0,w,h);
     c.fillStyle='rgba(120,105,80,.18)';for(let i=0;i<26;i++)c.fillRect((i*47)%w,(i*29)%h,34,3);
     for(let i=0;i<5;i++){const px=18+i*50;
       c.fillStyle='#2b2118';c.fillRect(px,34,30,52);
       c.fillStyle='#4a5a63';c.fillRect(px+3,37,24,46);
       c.fillStyle='rgba(210,230,240,.55)';c.beginPath();c.moveTo(px+5,83);c.lineTo(px+17,37);c.lineTo(px+24,37);c.lineTo(px+12,83);c.fill();
       c.strokeStyle='#5b4632';c.lineWidth=3;c.strokeRect(px,34,30,52);
       c.beginPath();c.moveTo(px+15,34);c.lineTo(px+15,86);c.moveTo(px,60);c.lineTo(px+30,60);c.stroke();}
     c.fillStyle='#3a2f24';c.fillRect(0,104,w,10); // dark timber band
   },2,1);
   const castleWallMat=new THREE.MeshStandardMaterial({map:wallTex,bumpMap:wallTex,bumpScale:.015,roughness:.82});
   const roofTex=canvasTex(256,128,(c,w,h)=>{
     c.fillStyle='#1f4d52';c.fillRect(0,0,w,h);
     for(let col=0;col<16;col++){const px=col*16;
       const g=c.createLinearGradient(px,0,px+16,0);
       g.addColorStop(0,'#173a3f');g.addColorStop(.5,'#2c646b');g.addColorStop(1,'#14333a');
       c.fillStyle=g;c.fillRect(px,0,15,h);}
     c.fillStyle='rgba(0,0,0,.28)';for(let row=0;row<4;row++)c.fillRect(0,row*32+28,w,4);
   },4,1);
   const castleRoofMat=new THREE.MeshStandardMaterial({map:roofTex,bumpMap:roofTex,bumpScale:.03,roughness:.55,metalness:.08});
   const goldMat=nightGlowMat(0xd9a514,.18,1.6);
   // trapezoidal stone base (4-sided tapered cylinder, squashed in z)
   const base=new THREE.Mesh(new THREE.CylinderGeometry(27,34,8.5,4,1),ishigakiMat);
   base.position.set(x,4.25,z);base.rotation.y=Math.PI/4;base.scale.set(1.06,1,.92);
   base.castShadow=true;base.receiveShadow=true;scene.add(base);markShootable(base,'structure');
   box(52,1.1,45,ishigakiMat,x,8.9,z,scene,false); // stone cap / bailey floor
   for(const [tx,tz] of [[-23,-19],[23,-19],[-23,19],[23,19]]){ // corner turrets
     const tur=box(7.5,7,7.5,castleWallMat,x+tx,12.6,z+tz);markShootable(tur,'building');
     const tr=new THREE.Mesh(new THREE.ConeGeometry(6.4,3.4,4),castleRoofMat);
     tr.position.set(x+tx,17.8,z+tz);tr.rotation.y=Math.PI/4;tr.castShadow=true;scene.add(tr);
     const sh=box(.7,1.7,.4,goldMat,x+tx,20.1,z+tz,scene,false);sh.rotation.z=.35;}
   const keep=new THREE.Group();keep.position.set(x,9.4,z);scene.add(keep);
   let w=34,y=0;
   for(let tier=0;tier<5;tier++){
     const h=8.6-tier*.9,d=w*.84;
     const b=box(w,h,d,castleWallMat,0,y+h/2,0,keep);markShootable(b,'building');
     box(w+.7,.55,d+.7,stdMat(0x3a2f24,.8),0,y+h-.1,0,keep,false); // timber eave band
     // hip roof: wide eaves slab + 4-sided pyramid + ridge + gables
     const eave=box(w*1.24,.5,d*1.28,castleRoofMat,0,y+h+.35,0,keep,false);
     eave.rotation.x=0;
     const roof=new THREE.Mesh(new THREE.ConeGeometry(w*.80,4.6-tier*.35,4),castleRoofMat);
     roof.position.y=y+h+2.6-tier*.18;roof.rotation.y=Math.PI/4;roof.scale.z=.84;
     roof.castShadow=true;keep.add(roof);markShootable(roof,'structure');
     box(w*.42,.55,.8,castleRoofMat,0,y+h+4.75-tier*.35,0,keep,false); // ridge beam
     for(const gx of[-1,1]){ // golden shachihoko on the ridge ends
       const g=new THREE.Group();g.position.set(gx*w*.24,y+h+5.0-tier*.35,0);keep.add(g);
       const bodyS=box(.65,1.9,.5,goldMat,0,.8,0,g,false);bodyS.rotation.z=gx*-.42;
       const tailS=box(.5,1.3,.42,goldMat,gx*.55,1.85,0,g,false);tailS.rotation.z=gx*-1.05;}
     for(const gz of[-1,1]){ // gable triangles front/back
       const gab=new THREE.Mesh(new THREE.ConeGeometry(w*.20,2.6,4),castleWallMat);
       gab.position.set(0,y+h+1.5,gz*d*.40);gab.rotation.y=Math.PI/4;gab.scale.z=.35;keep.add(gab);}
     y+=h+2.9;w*=.80;
   }
   cyl(.16,.28,6.5,goldMat,0,y+2.6,0,keep,8);
   const orb=new THREE.Mesh(cachedGeo('castleOrb',()=>new THREE.SphereGeometry(.85,14,10)),goldMat);
   orb.position.y=y+6.1;keep.add(orb);
   // gate + bridge over the south moat
   box(9,6.5,2.2,castleWallMat,x,3.4,z+27.5,scene,false);
   const gateRoof=new THREE.Mesh(new THREE.ConeGeometry(7.6,2.8,4),castleRoofMat);
   gateRoof.position.set(x,8.1,z+27.5);gateRoof.rotation.y=Math.PI/4;gateRoof.scale.z=.42;scene.add(gateRoof);
   box(4.6,4.4,.5,stdMat(0x2b2118,.9),x,2.4,z+28.8,scene,false); // gate doors
   const bridge=box(8,.55,17,stdMat(0x8a6a45,.85),x,.55,z+33,scene,false);bridge.receiveShadow=true;
   for(const side of[-1,1])box(.28,1.0,17,stdMat(0x9e2a2a,.7),x+side*3.8,1.25,z+33,scene,false); // vermilion rails
   for(let i=0;i<26;i++){const a=i/26*Math.PI*2;tree(x+Math.cos(a)*47,z+Math.sin(a)*46,srand(.85,1.3));}
   for(let i=0;i<14;i++)tree(x+srand(-47,47),z+(srand()<.5?-1:1)*srand(40,50),srand(.8,1.2));
   collide(x,z,29,27);
   sign('なにわ城公園','#2e5b3a',26,5.5,x,6,z+55);
   box(10,.3,14,concreteMat,x,.35,z+47,scene,false); // approach path to the bridge
  }
  // --- Centre: canal-side arcade frontage (Dotonbori-like), both banks ---
  {
    const words=['たこ焼き','かに料理','串カツ','ラーメン','お好み焼き','寿司','カラオケ','居酒屋','うどん','焼肉','カフェ','薬局'];
    let wi=0;
    for(const side of[-1,1])for(let x=-198;x<=198;x+=24){
      if(ROADS.some(r=>Math.abs(x-r)<17))continue; // bridge crossings stay open
      const z=GEO.doton.center+side*19.5,h=srand(13,26);
      const b=addBuilding(x,z,21,15,h,districtAt(x,z));
      const faceZ=z-side*7.7;
      const s=new THREE.Mesh(planeGeo(8.5,2.4),signMats[wi%signMats.length]);
      s.position.set(x,7.5,faceZ);if(side>0)s.rotation.y=Math.PI;scene.add(s);
      const vs=new THREE.Mesh(planeGeo(1.4,5.4),signMats[(wi+7)%signMats.length]);
      vs.position.set(x+8.6,6.4,faceZ);if(side>0)vs.rotation.y=Math.PI;scene.add(vs);
      // giant food sign / lantern row over the promenade
      if(wi%3===0){const crab=new THREE.Mesh(cachedGeo('foodSign',()=>new THREE.SphereGeometry(2.0,12,9)),nightGlowMat(0xd84315,.22,1.9));
        crab.position.set(x,12.5,faceZ-side*1.2);crab.scale.set(1.25,.8,.55);scene.add(crab);}
      for(let lx=-8;lx<=8;lx+=5.3){const lan=new THREE.Mesh(cachedGeo('canalLantern',()=>new THREE.SphereGeometry(.42,10,8)),nightGlowMat(0xffb36b,.28,2.2));
        lan.position.set(x+lx,4.6,GEO.doton.center+side*10.6);lan.scale.y=1.25;scene.add(lan);}
      wi++;
    }
    sign('どうとん川','#8a1f2d',24,5.5,0,9,GEO.doton.minZ-9);
  }
  // --- S: observation tower over a downtown shopping street (Shinsekai side) ---
  {const {x,z}=L('tower');
   box(76,.4,76,concreteMat,x,.2,z,scene,false);
   const red=stdMat(0xb7372e,.5,.35);
   for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4; // lattice legs
     const leg=cyl(.55,.8,34,red,x+Math.cos(a)*7.5,17,z+Math.sin(a)*7.5,scene,8);
     leg.rotation.z=Math.cos(a)*.20;leg.rotation.x=-Math.sin(a)*.20;}
   const shaft=cyl(2.6,4.6,58,red,x,58,z,scene,10);markShootable(shaft,'building');
   const deck=cyl(8.6,8.6,7,whiteMat,x,80,z,scene,18);markShootable(deck,'building');
   cyl(.22,1.0,26,steelMat,x,96,z,scene,8);
   for(const [ry,rc] of [[30,0xff3860],[52,0xffd23f],[80,0x38c8ff],[96,0x9a6bff]]){
     const ring=new THREE.Mesh(new THREE.TorusGeometry(ry===80?9.0:4.4,.30,8,36),nightGlowMat(rc,.10,2.4));
     ring.rotation.x=Math.PI/2;ring.position.set(x,ry,z);scene.add(ring);}
   collide(x,z,9,9);
   sign('みなみ展望塔','#8a1f2d',24,5.5,x,7,z+13);
   // low-rise downtown: eateries with awnings around the tower
   for(let i=0;i<10;i++){const a=i/10*Math.PI*2;if(Math.abs(Math.sin(a))<.25)continue;
     addBuilding(x+Math.cos(a)*30,z+Math.sin(a)*30,srand(15,20),srand(13,18),srand(8,15),districtAt(x,z));}
  }
  // --- SE: 300m-class supertall with observation deck (Abeno side) ---
  {const {x,z}=L('supertall');
   box(80,.4,70,concreteMat,x,.2,z,scene,false);
   const podium=box(56,16,44,glassTowerMat,x,8,z);markShootable(podium,'building');collide(x,z,28.5,22.5);
   const shaft=box(30,132,30,glassTowerMat,x,82,z);markShootable(shaft,'building');
   for(let f=0;f<16;f++)box(30.5,.4,30.5,nightGlowMat(0xbfe3ff,.05,1.2),x,22+f*8,z,scene,false);
   const deck=box(36,9,36,new THREE.MeshPhysicalMaterial({color:0x9fc4d8,roughness:.1,metalness:.2,clearcoat:.7,envMapIntensity:1.3}),x,152,z);
   markShootable(deck,'building');
   box(38,1.6,38,steelMat,x,157.2,z,scene,false);
   const beacon=new THREE.Mesh(cachedGeo('beacon',()=>new THREE.SphereGeometry(1.1,10,8)),nightGlowMat(0xff2b25,.3,3));
   beacon.position.set(x,159,z);scene.add(beacon);
   sign('そらまちタワー','#174f6b',30,6,x,11,z+23);
   for(let i=-3;i<=3;i++)tree(x+i*11,z+30,.9);
  }
  // --- W: domed stadium ---
  {const {x,z}=L('dome');
   box(88,.4,88,concreteMat,x,.2,z,scene,false); // v68 plaza inside the block (was over roads)
   const wall=cyl(31,32.5,17,stdMat(0xd8d2c2,.8),x,8.5,z,scene,28);
   markShootable(wall,'building');
   const dome=new THREE.Mesh(new THREE.SphereGeometry(31,28,14,0,Math.PI*2,0,Math.PI/2),
     new THREE.MeshPhysicalMaterial({color:0xe8ecec,roughness:.35,metalness:.15,clearcoat:.4,envMapIntensity:.9}));
   dome.position.set(x,17,z);dome.scale.y=.62;dome.castShadow=true;scene.add(dome);markShootable(dome,'building');
   const crown=new THREE.Mesh(new THREE.TorusGeometry(9,1.1,8,32),nightGlowMat(0x38c8ff,.10,2.2));
   crown.rotation.x=Math.PI/2;crown.position.set(x,39.5,z);scene.add(crown);
   for(let i=0;i<12;i++){const a=i/12*Math.PI*2;box(1.2,17,1.2,steelMat,x+Math.cos(a)*32.2,8.5,z+Math.sin(a)*32.2,scene,false);}
   collide(x,z,32,32);
   sign('にしドーム','#315a8c',28,6,x,10,z+34);
   // v83 obvious south entrance: gate doors, canopy, path to the entry ring
   box(13,.35,15,concreteMat,x,.38,z+38,scene,false);
   box(11,5.6,.7,stdMat(0x315a8c,.6),x,2.8,z+32.4,scene,false);
   for(const dx of[-3.4,0,3.4]){const gd=box(2.9,4.6,.35,glassMat,x+dx,2.35,z+32.85,scene,false);gd.castShadow=false;}
   box(14,.55,4.6,steelMat,x,6.15,z+34.2,scene,false);
   for(const dx of[-6.4,6.4])cyl(.16,.2,6.2,steelMat,x+dx,3.1,z+36.2,scene,8);
   sign('にしドーム 入口','#ffffff',13,2.4,x,7.6,z+34.6);
   for(const dx of[-4.6,4.6])box(.5,.14,13,nightGlowMat(0xffd23f,.25,1.8),x+dx,.62,z+39,scene,false);
   for(let i=0;i<10;i++){const a=i/10*Math.PI*2;const tx=x+Math.cos(a)*38,tz=z+Math.sin(a)*38;if(footprintClear(tx,tz,5,5))tree(tx,tz,.95);}
  }
  // --- Bay SW: aquarium + ferris wheel + harbour promenade ---
  {const a=L('aquarium'),f=L('ferris');
   box(84,.4,84,concreteMat,-332,.2,222,scene,false); // harbour plaza (v68: off the roads)
   const body=box(44,24,52,new THREE.MeshPhysicalMaterial({color:0x1d5f7a,roughness:.22,metalness:.2,clearcoat:.55,envMapIntensity:1.0}),a.x,12,a.z);
   markShootable(body,'building');collide(a.x,a.z,22.5,26.5);
   const wave=new THREE.Mesh(new THREE.CylinderGeometry(23,23,46,20,1,false,0,Math.PI),
     new THREE.MeshPhysicalMaterial({color:0x2e86a8,roughness:.18,metalness:.2,clearcoat:.6,envMapIntensity:1.1}));
   wave.rotation.z=Math.PI/2;wave.rotation.y=Math.PI/2;wave.position.set(a.x,24,a.z);wave.castShadow=true;scene.add(wave);
   for(let i=0;i<5;i++)box(.5,18,44,nightGlowMat(0x7fd0ff,.07,1.4),a.x-18+i*9,12,a.z,scene,false);
   sign('うみべ水族館','#0d4d66',30,6.5,a.x+23.5,13,a.z,Math.PI/2);
   // ferris wheel facing the bay/city
   ferris=new THREE.Group();ferris.position.set(f.x,38,f.z);ferris.rotation.y=Math.PI/2;scene.add(ferris);
   const rim=new THREE.Mesh(new THREE.TorusGeometry(34,1.1,8,48),nightGlowMat(0xff5aa8,.08,2.2));rim.castShadow=true;ferris.add(rim);
   const rim2=new THREE.Mesh(new THREE.TorusGeometry(27,.55,8,44),nightGlowMat(0x38c8ff,.08,2.0));ferris.add(rim2);
   for(let i=0;i<12;i++){const ang=i/12*Math.PI*2;const spoke=box(.45,66,.45,steelMat,0,0,0,ferris);spoke.rotation.z=ang;
     box(5,5,5,new THREE.MeshStandardMaterial({color:schoice([0xe53935,0x1e88e5,0xfdd835,0x43a047]),roughness:.5}),Math.cos(ang)*34,Math.sin(ang)*34,0,ferris);}
   for(const dz of[-13,13]){const leg=cyl(1,1.7,44,steelMat,f.x,20,f.z+dz);leg.rotation.x=dz<0?.30:-.30;}
   collide(f.x,f.z,6,16);
   sign('うみべ大観覧車','#8a2d5b',26,5.5,f.x+10,8,f.z,Math.PI/2);
   for(let i=0;i<8;i++)tree(-300,196+i*13,.9);
   for(let i=0;i<6;i++)box(2.6,.16,.7,trunkMat,-306,.55,205+i*14,scene,false); // promenade benches
  }

  // --- v69: movie theme park (Konohana bay side, fictional name) ---
  // v70: isolated in try/catch - a park build failure must never
  // stop the module (and therefore the start button) again.
  try{
    const px=PARK.x,pz=PARK.z;
    const slabMat=stdMat(0xd8cfb8,.95);
    const pathMat=stdMat(0xb8543f,.92);
    const lawnMat=stdMat(0x6f9a58,1);
    box(66,.12,66,slabMat,px,.06,pz,scene,false); // park ground inside the block (roads stay clear)
    box(62,.05,7,pathMat,px,.14,pz,scene,false); // main street (parade route)
    box(7,.05,60,pathMat,-306,.14,pz,scene,false);
    box(30,.05,22,lawnMat,-330,.13,26,scene,false);
    box(30,.05,20,lawnMat,-330,.13,64,scene,false);
    // perimeter fence with an east gate opening (z 41..49)
    const fenceMat=stdMat(0x8a2d5b,.6,.3);
    const fence=(x,z,w,d)=>{box(w,1.15,d,fenceMat,x,.62,z,scene,false);collide(x,z,w/2,d/2);};
    fence(px,12.6,66,.35);fence(px,77.4,66,.35);fence(-347.4,pz,.35,66);
    fence(-282.6,26.5,.35,28);fence(-282.6,63.5,.35,28);
    // entrance gate: twin pylons, arch sign, ticket booths, flags
    for(const gz of[40.6,49.4]){
      const pyl=box(2.2,10.5,2.2,stdMat(0xf2e3c2,.8),-283.5,5.25,gz);
      markShootable(pyl,'building');collide(-283.5,gz,1.2,1.2);
      const orb=new THREE.Mesh(cachedGeo('gateOrb',()=>new THREE.SphereGeometry(1.05,16,12)),nightGlowMat(0xffd23f,.25,2.2));
      orb.position.set(-283.5,11.4,gz);scene.add(orb);
      box(2.6,2.9,2.6,stdMat(0x315a8c,.7),-286.5,1.45,gz+(gz<pz?-3.4:3.4),scene,false);
      collide(-286.5,gz+(gz<pz?-3.4:3.4),1.4,1.4);
    }
    box(1.4,1.6,11.4,stdMat(0x8a2d5b,.55),-283.5,9.6,pz,scene,false);
    sign('なにわムービーパーク','#8a2d5b',14,2.6,-282.7,9.6,pz,Math.PI/2);
    sign('なにわムービーパーク','#8a2d5b',14,2.6,-284.3,9.6,pz,-Math.PI/2);
    for(let i=0;i<7;i++){ // bunting flags over the gate (sway in updatePark)
      const flag=box(.06,1.15,1.5,new THREE.MeshStandardMaterial({color:[0xe53935,0xfdd835,0x1e88e5,0x43a047,0xfb8c00,0x8e24aa,0x00acc1][i],roughness:.85,side:THREE.DoubleSide}),-283.5,8.2,41.4+i*1.2,scene,false);
      PARK.flags.push({obj:flag,seed:i*1.3});
    }
    // rotating globe monument (generic round monument, not a copy)
    const globeBase=cyl(3.4,4.0,1.1,concreteMat,-297,.55,pz,scene,20);markShootable(globeBase,'structure');
    collide(-297,pz,3.6,3.6);
    const globeTex=canvasTex(512,256,(x,w,h)=>{x.fillStyle='#1d5f8a';x.fillRect(0,0,w,h);
      x.fillStyle='#3f9a5a';for(let i=0;i<26;i++){x.beginPath();x.ellipse(srand(w),srand(h*.15,h*.85),srand(14,52),srand(8,30),srand(3),0,7);x.fill();}
      x.fillStyle='rgba(255,255,255,.85)';x.fillRect(0,0,w,12);x.fillRect(0,h-14,w,14);});
    const globe=new THREE.Mesh(new THREE.SphereGeometry(3.6,28,20),
      new THREE.MeshPhysicalMaterial({map:globeTex,roughness:.32,clearcoat:.6,envMapIntensity:.8}));
    globe.position.set(-297,5.1,pz);globe.rotation.z=.41;globe.castShadow=true;scene.add(globe);markShootable(globe,'structure');
    PARK.globe=globe;
    const globeRing=new THREE.Mesh(new THREE.TorusGeometry(4.5,.14,8,44),nightGlowMat(0x38c8ff,.15,2.0));
    globeRing.position.copy(globe.position);globeRing.rotation.x=Math.PI/2.4;scene.add(globeRing);PARK.globeRing=globeRing;
    // roller coaster (NW): closed loop track, supports, moving train
    {
      const cx=-332,cz=26,pts=[];
      for(let i=0;i<28;i++){const a=i/28*Math.PI*2;
        pts.push(new THREE.Vector3(cx+Math.cos(a)*13.5,4.2+(Math.sin(a*2+1.2)*.5+.5)*9.5,cz+Math.sin(a)*8.5));}
      const curve=new THREE.CatmullRomCurve3(pts,true);
      PARK.coasterCurve=curve;
      const railMat=new THREE.MeshStandardMaterial({color:0xc62828,roughness:.35,metalness:.55,envMapIntensity:.8});
      const track=new THREE.Mesh(new THREE.TubeGeometry(curve,140,.17,6,true),railMat);
      track.castShadow=true;scene.add(track);markShootable(track,'structure');
      const track2=new THREE.Mesh(new THREE.TubeGeometry(curve,140,.10,5,true),steelMat);
      track2.position.y=-.42;scene.add(track2);
      for(let i=0;i<28;i+=2){const pt=curve.getPointAt(i/28);
        cyl(.16,.22,pt.y,steelMat,pt.x,pt.y/2,pt.z,scene,7);}
      for(let i=0;i<36;i++){const pt=curve.getPointAt(i/36),tan=curve.getTangentAt(i/36);
        const tie=box(1.15,.09,.34,darkMat,pt.x,pt.y-.24,pt.z,scene,false);
        tie.rotation.y=Math.atan2(tan.x,tan.z);}
      collide(cx,cz,12.5,7.5);
      PARK.coasterTrain=[];
      for(let i=0;i<4;i++){
        const carG=new THREE.Group();scene.add(carG);
        box(1.15,.55,1.7,new THREE.MeshStandardMaterial({color:[0xfdd835,0xe53935,0x1e88e5,0x43a047][i],roughness:.4}),0,.32,0,carG);
        box(1.0,.5,.16,darkMat,0,.78,-.72,carG,false);
        PARK.coasterTrain.push(carG);
      }
      box(7,.5,4.5,concreteMat,-315.5,.25,26,scene,false); // station platform
      sign('スカイコースター','#c62828',10,2.0,-314.5,4.6,26,Math.PI/2);
      for(const sz of[23.6,28.4])cyl(.12,.14,4.6,steelMat,-314.5,2.3,sz,scene,7);
    }
    // ferris wheel (SW), smaller than the harbour wheel
    {
      const fx=-334,fz=64;
      const spin=new THREE.Group();spin.position.set(fx,10,fz);spin.rotation.y=Math.PI/2;scene.add(spin);
      const wheel=new THREE.Group();spin.add(wheel);PARK.parkWheel=wheel;
      const rim=new THREE.Mesh(new THREE.TorusGeometry(8.6,.32,8,40),nightGlowMat(0xff8ac2,.12,2.0));
      rim.castShadow=true;wheel.add(rim);
      for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
        const spoke=box(.22,16.8,.22,steelMat,0,0,0,wheel,false);spoke.rotation.z=a;
        const gond=box(1.7,1.9,1.7,new THREE.MeshStandardMaterial({color:[0xe53935,0xfdd835,0x1e88e5,0x43a047][i%4],roughness:.5}),
          Math.cos(a)*8.6,Math.sin(a)*8.6,0,wheel);
        gond.userData.parkGondola=true;}
      for(const dz of[-3.4,3.4]){const leg=cyl(.3,.45,11.5,steelMat,fx,5.2,fz+dz,scene,8);leg.rotation.x=dz<0?.30:-.30;}
      collide(fx,fz,2.2,4.2);
      sign('パーク観覧車','#8a2d5b',9,1.9,-324.5,4.2,64,Math.PI/2);
      for(const sz of[61.8,66.2])cyl(.12,.14,4.2,steelMat,-324.5,2.1,sz,scene,7);
    }
    // carousel (S centre)
    {
      const cx=-316,cz=63;
      cyl(6.6,6.9,.5,concreteMat,cx,.25,cz,scene,24);
      const spinG=new THREE.Group();spinG.position.set(cx,.5,cz);scene.add(spinG);PARK.carousel=spinG;
      cyl(.5,.7,5.6,stdMat(0x8a2d5b,.5),0,2.8,0,spinG,12);
      const roofC=new THREE.Mesh(new THREE.ConeGeometry(7.4,2.6,20),stdMat(0xc62828,.6));
      roofC.position.y=6.9;roofC.castShadow=true;spinG.add(roofC);
      const trim=new THREE.Mesh(new THREE.TorusGeometry(6.9,.22,8,36),nightGlowMat(0xffd23f,.2,2.0));
      trim.rotation.x=Math.PI/2;trim.position.y=5.75;spinG.add(trim);
      for(let i=0;i<8;i++){const a=i/8*Math.PI*2,hx=Math.cos(a)*4.9,hz=Math.sin(a)*4.9;
        cyl(.06,.06,4.6,chromeMat,hx,2.8,hz,spinG,6);
        const horse=box(.55,.62,1.25,new THREE.MeshStandardMaterial({color:[0xf4f1e8,0x8a5a3a,0x59636b,0xd8a7bf][i%4],roughness:.6}),hx,1.35+(i%2)*.35,hz,spinG);
        horse.rotation.y=-a;
        box(.34,.4,.5,darkMat,hx+Math.sin(a)*.72,1.72+(i%2)*.35,hz+Math.cos(a)*.72,spinG,false);}
      collide(cx,cz,3.2,3.2);
      sign('メリーゴーラウンド','#6a1b9a',11,2.0,-308.5,4.4,63,Math.PI/2);
      for(const sz of[60.8,65.2])cyl(.12,.14,4.4,steelMat,-308.5,2.2,sz,scene,7);
    }
    // water ride (SE): pool, channel ring, moving boat, splash hill
    {
      const cx=-296,cz=64;
      const pool=cyl(1,1,.55,new THREE.MeshPhysicalMaterial({color:0x2e86a8,roughness:.12,clearcoat:.6,envMapIntensity:1.0}),cx,.28,cz,scene,28);
      pool.scale.set(10.5,1,7.6);markShootable(pool,'water');
      const rimW=new THREE.Mesh(new THREE.TorusGeometry(1,.16,8,40),concreteMat);
      rimW.rotation.x=Math.PI/2;rimW.position.set(cx,.58,cz);rimW.scale.set(10.5,7.6,1);scene.add(rimW);
      const hill=box(5.5,4.6,4.2,stdMat(0x7a6a58,.95),cx-8.6,2.3,cz,scene);
      markShootable(hill,'structure');collide(cx-8.6,cz,2.9,2.3);
      const chute=box(7.5,.28,2.2,steelMat,cx-4.6,2.9,cz,scene,false);chute.rotation.z=.52;
      const boatG=new THREE.Group();scene.add(boatG);PARK.waterBoat=boatG;
      box(1.7,.6,3.1,stdMat(0xfb8c00,.5),0,.35,0,boatG);
      box(1.35,.55,2.2,darkMat,0,.72,-.15,boatG,false);
      sign('スプラッシュライド','#0d4d66',11,2.0,cx,4.6,55.6,0);
      for(const sx of[cx-4.4,cx+4.4])cyl(.12,.14,4.6,steelMat,sx,2.3,55.6,scene,7);
    }
    // shops / restaurant (NE), real-size signs
    const shopDefs=[
      {x:-294,z:21,w:20,d:11,h:8.5,c:0xf2e3c2,word:'ムービーグッズ',col:'#8a2d5b'},
      {x:-294,z:34,w:20,d:10,h:7.5,c:0xd8e6ee,word:'パークレストラン',col:'#0d4d66'}];
    for(const sd of shopDefs){
      const b=box(sd.w,sd.h,sd.d,new THREE.MeshStandardMaterial({color:sd.c,roughness:.85}),sd.x,sd.h/2,sd.z);
      markShootable(b,'building');collide(sd.x,sd.z,sd.w/2,sd.d/2);
      box(sd.w+.8,.5,sd.d+.8,stdMat(0x8a2d5b,.6),sd.x,sd.h+.25,sd.z,scene,false);
      for(let wx=-7.5;wx<=7.5;wx+=3.75)box(2.9,3.4,.14,glassMat,sd.x+wx,2.3,sd.z+sd.d/2+.08,scene,false);
      box(sd.w*.8,.18,2.4,stdMat(0xc62828,.8),sd.x,4.35,sd.z+sd.d/2+1.15,scene,false).rotation.x=.18;
      sign(sd.word,sd.col,12,2.4,sd.x,6.3,sd.z+sd.d/2+.16,0);
    }
    // parade floats on the main street (animated in updatePark)
    for(let i=0;i<2;i++){
      const fg=new THREE.Group();scene.add(fg);
      box(4.6,1.1,2.6,new THREE.MeshStandardMaterial({color:i?0x1e88e5:0xe53935,roughness:.5}),0,1.0,0,fg);
      box(3.6,1.5,2.0,stdMat(0xfdd835,.55),-.2,2.25,0,fg);
      const star=new THREE.Mesh(cachedGeo('paradeStar',()=>new THREE.OctahedronGeometry(1.05)),
        nightGlowMat(i?0x38c8ff:0xffd23f,.3,2.2));
      star.position.set(-.2,4.15,0);fg.add(star);
      for(const wx of[-1.7,1.7])for(const wz of[-1.25,1.25]){
        const wh=new THREE.Mesh(cachedGeo('floatWheel',()=>new THREE.CylinderGeometry(.5,.5,.3,14)),darkMat);
        wh.rotation.x=Math.PI/2;wh.position.set(wx,.5,wz);fg.add(wh);}
      PARK.floats.push({g:fg,star,phase:i*Math.PI});
    }
    // lamps + trees inside the park
    for(const [lx,lz] of [[-288,38],[-288,52],[-306,38],[-306,52],[-324,38],[-324,52],[-340,45],[-310,18],[-310,72]]){
      cyl(.09,.12,4.4,steelMat,lx,2.2,lz,scene,7);
      const lamp=new THREE.Mesh(cachedGeo('parkLamp',()=>new THREE.SphereGeometry(.34,10,8)),nightGlowMat(0xffc98a,.3,2.4));
      lamp.position.set(lx,4.6,lz);scene.add(lamp);
    }
    for(const [tx,tz] of [[-344,16],[-320,16],[-344,74],[-322,74],[-306,74],[-306,16],[-340,36],[-340,54]])
      tree(tx,tz,1.05);
    PARK.points=[
      {kind:'coaster',label:'コースターに乗る',pos:new THREE.Vector3(-312.5,0,26),r:4.6,dur:20,msg:'スカイコースター発車！'},
      {kind:'wheel',label:'観覧車に乗る',pos:new THREE.Vector3(-323.5,0,64),r:4.6,dur:24,msg:'パーク観覧車に乗った。湾と街が見える'},
      {kind:'carousel',label:'メリーゴーラウンドに乗る',pos:new THREE.Vector3(-307.5,0,63),r:4.2,dur:16,msg:'メリーゴーラウンド、ゆっくり回るよ'},
      {kind:'water',label:'水上ライドに乗る',pos:new THREE.Vector3(-296,0,54.5),r:4.6,dur:18,msg:'スプラッシュライド発車！濡れるかも'},
      {kind:'shop',label:'グッズを買う ¥900',pos:new THREE.Vector3(-294,0,28.6),r:4.2,price:900,heal:25,msg:'ムービーグッズを買った。スタミナ回復'},
      {kind:'food',label:'食事する ¥1,200',pos:new THREE.Vector3(-294,0,40.6),r:4.2,price:1200,heal:55,msg:'パークレストランで食事した。体力回復'},
      {kind:'gate',label:'なにわムービーパーク',pos:new THREE.Vector3(-280.5,0,45),r:5.2,msg:'なにわムービーパーク：ゲートから入れる。乗り場で「調べる」で乗車、区移動からも来れる'}
    ];
  }catch(e){console.warn('[park]',e);window.__parkError=String((e&&e.message)||e);}

  // --- v76: landmark exterior detail + real observation decks ---
  // The supertall (そらまちタワー) and observation tower (みなみ展望塔)
  // decks are real exterior platforms: from them every spot (castle, twin
  // towers, dome, aquarium, ferris wheel, movie park, canal) is in view.
  // Far landmark meshes are marked farKeep so cell culling never hides
  // them from a deck, and fog/camera far extend while up high.
  const redPaintMat=stdMat(0xb7372e,.5,.35);
  const benchAt=(x,z,ry=0)=>{const b=box(2.6,.14,.7,stdMat(0x8a5a34,.75),x,.55,z,scene,false);b.rotation.y=ry;
    const bk=box(2.6,.6,.12,stdMat(0x8a5a34,.75),x-Math.sin(ry)*.32,.92,z-Math.cos(ry)*.32,scene,false);bk.rotation.y=ry;};
  const planterAt=(x,z)=>{box(1.6,.7,1.6,concreteMat,x,.35,z,scene,false);
    const bush=new THREE.Mesh(cachedGeo('lmLeaf',()=>new THREE.IcosahedronGeometry(2.2,1)),leafMat);
    bush.position.set(x,1.15,z);bush.scale.set(.42,.34,.42);scene.add(bush);};
  const lampAt=(x,z,h=4.6)=>{cyl(.08,.11,h,steelMat,x,h/2,z,scene,7);
    const lamp=new THREE.Mesh(cachedGeo('parkLamp',()=>new THREE.SphereGeometry(.34,10,8)),nightGlowMat(0xffc98a,.3,2.4));
    lamp.position.set(x,h+.2,z);scene.add(lamp);};
  {const {x,z}=L('twin'); // plaza fountain, planters, mullions, canopy
    cyl(5.2,5.6,.7,concreteMat,x,.35,z+26,scene,22);
    const water=cyl(4.7,4.7,.18,stdMat(0x3d8ab5,.18,.1),x,.72,z+26,scene,22);water.castShadow=false;
    for(let i=0;i<7;i++){const a=i/7*Math.PI*2;
      const jet=new THREE.Mesh(cachedGeo('fountainJet',()=>new THREE.ConeGeometry(.16,2.4,7)),stdMat(0xbfe6f5,.2));
      jet.position.set(x+Math.cos(a)*2.6,1.9,z+26+Math.sin(a)*2.6);jet.rotation.z=Math.cos(a)*.5;jet.rotation.x=-Math.sin(a)*.5;scene.add(jet);}
    for(const dx of[-19,19])for(let i=-2;i<=2;i++)
      box(.28,104,.28,steelMat,x+dx+i*5.2,54,z+13.15,scene,false);
    box(30,.5,7,glassTowerMat,x,6.4,z+16.5,scene,false); // entrance canopy
    for(const px of[-30,-15,15,30]){planterAt(x+px,z+24);benchAt(x+px,z+31,Math.PI);lampAt(x+px,z+18);}
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2; // sky-garden planting ring
      const bush=new THREE.Mesh(cachedGeo('lmLeaf',()=>new THREE.IcosahedronGeometry(2.2,1)),leafMat);
      bush.position.set(x+Math.cos(a)*24,111.6,z+Math.sin(a)*11);bush.scale.set(.55,.4,.55);scene.add(bush);}
  }
  {const {x,z}=L('castle'); // cherry trees, lanterns, banners, bridge rails
    const cherryMat=stdMat(0xe8a7bf,.95);
    for(let i=0;i<16;i++){const a=i/16*Math.PI*2,tx=x+Math.cos(a)*44,tz=z+Math.sin(a)*43;
      if(!propClear(tx,tz,.8))continue;
      cyl(.18,.28,3.0,trunkMat,tx,1.5,tz,scene,7);
      const c=new THREE.Mesh(cachedGeo('lmLeaf',()=>new THREE.IcosahedronGeometry(2.2,1)),cherryMat);
      c.position.set(tx,4.3,tz);c.scale.set(1.05,.85,1.05);c.castShadow=true;scene.add(c);}
    for(let i=0;i<6;i++){lampAt(x-6,z+24+i*6,3.8);lampAt(x+6,z+24+i*6,3.8);}
    for(const side of[-1,1])box(.16,.9,26,steelMat,x+side*4.6,.8,z+40,scene,false);
    for(let i=0;i<5;i++){const b=new THREE.Mesh(planeGeo(1.5,4.6),signMatFor(['なにわ城','桜','天守','堀','石垣'][i],'#2e5b3a','double'));
      b.position.set(x-16+i*8,4.6,z+34);scene.add(b);}
  }
  { // canal: lantern strings, boat, awnings, reflections
    for(let bx=-150;bx<=150;bx+=50){
      for(let i=0;i<=8;i++){const t=i/8,lx=bx-18+t*36,ly=7.6-Math.sin(t*Math.PI)*1.5;
        const lan=new THREE.Mesh(cachedGeo('canalLantern',()=>new THREE.SphereGeometry(.42,10,8)),nightGlowMat(0xffb36b,.3,2.2));
        lan.position.set(lx,ly,GEO.doton.center);lan.scale.y=1.25;scene.add(lan);}
    }
    const boat=new THREE.Group();boat.position.set(-60,.32,GEO.doton.center);scene.add(boat);
    box(11,.8,3.2,stdMat(0x6d5238,.8),0,.4,0,boat);
    box(7.5,1.5,2.6,stdMat(0xf4f1e8,.85),-.5,1.5,0,boat,false);
    box(8.2,.22,3.0,stdMat(0x8a1f2d,.7),-.5,2.4,0,boat,false);
    for(let i=0;i<5;i++){const lan=new THREE.Mesh(cachedGeo('canalLantern',()=>new THREE.SphereGeometry(.34,10,8)),nightGlowMat(0xffb36b,.35,2.2));
      lan.position.set(-4+i*2,2.0,1.55);boat.add(lan);}
    for(let i=0;i<14;i++){const x=-182+i*28;
      if(ROADS.some(r=>Math.abs(x-r)<17))continue;
      for(const side of[-1,1]){
        const aw=box(13,.16,2.6,stdMat([0xb7372e,0x176b87,0xd98a25,0x2e7d52][i%4],.85),
          x,4.3,GEO.doton.center+side*11.6,scene,false);aw.rotation.x=side*.22;
        for(let n=0;n<4;n++)box(2.4,1.15,.08,stdMat(0x8a1f2d,.92),x-4.5+n*3,3.5,GEO.doton.center+side*10.9,scene,false);
      }
    }
  }
  {const {x,z}=L('tower'); // lattice braces, deck glass, eatery ring
    for(let lvl=0;lvl<4;lvl++){const y=8+lvl*8,r=8.6-lvl*1.5;
      for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;
        const brace=box(.20,10.5,.20,redPaintMat,x+Math.cos(a)*r,y+4,z+Math.sin(a)*r,scene,false);
        brace.rotation.z=Math.cos(a)*.42;brace.rotation.x=-Math.sin(a)*.42;}
      const ringB=new THREE.Mesh(new THREE.TorusGeometry(r,.14,6,4),redPaintMat);
      ringB.rotation.x=Math.PI/2;ringB.rotation.z=Math.PI/4;ringB.position.set(x,y,z);scene.add(ringB);}
    const deckGlass=cyl(8.75,8.75,4.6,glassTowerMat,x,80.6,z,scene,22);deckGlass.castShadow=false;
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;
      if(Math.abs(Math.sin(a))<.22)continue;
      const sx=x+Math.cos(a)*24,sz=z+Math.sin(a)*24;
      if(!propClear(sx,sz,1.2))continue;
      const aw=box(6,.16,2.2,stdMat([0xb7372e,0xd98a25,0x2e7d52,0x176b87][i%4],.85),sx,3.6,sz,scene,false);
      aw.rotation.y=-a+Math.PI/2;
      lampAt(x+Math.cos(a)*17,z+Math.sin(a)*17,3.9);
    }
  }
  {const {x,z}=L('supertall'); // podium storefronts, fins, plaza, deck band
    box(57,4.6,.4,glassTowerMat,x,2.6,z+22.2,scene,false);
    box(34,.5,6,steelMat,x,5.6,z+24.5,scene,false);
    for(let i=-3;i<=3;i++)box(.34,118,.34,steelMat,x+i*4.4,82,z+15.2,scene,false);
    box(36.6,5.4,36.6,glassTowerMat,x,152,z,scene,false);
    cyl(4.6,5.0,.7,concreteMat,x,.35,z+31,scene,20);
    const water=cyl(4.1,4.1,.18,stdMat(0x3d8ab5,.18,.1),x,.72,z+31,scene,20);water.castShadow=false;
    for(const px of[-26,-13,13,26]){planterAt(x+px,z+29);benchAt(x+px,z+35,Math.PI);lampAt(x+px,z+24);}
    sign('そらまちタワー 展望台','#4527a0',13,2.2,x,8.2,z+22.6);
  }
  {const {x,z}=L('dome'); // roof ribs, gates, banners, floodlights
    for(let i=0;i<8;i++){const a=i/8*Math.PI;
      const rib=new THREE.Mesh(new THREE.TorusGeometry(31.4,.30,6,28,Math.PI),steelMat);
      rib.position.set(x,17,z);rib.rotation.y=a;rib.scale.y=.62;scene.add(rib);}
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;
      const fl=box(2.2,1.0,.4,basicMat(0xfff6d8),x+Math.cos(a)*29,26.5,z+Math.sin(a)*29,scene,false);
      fl.rotation.y=-a+Math.PI/2;
      const ban=new THREE.Mesh(planeGeo(2.0,5.2),signMatFor(['にしドーム','野球','応援','試合'][i%4],'#315a8c','double'));
      ban.position.set(x+Math.cos(a)*34.5,6.4,z+Math.sin(a)*34.5);ban.rotation.y=-a+Math.PI/2;scene.add(ban);
      if(i%3===0)planterAt(x+Math.cos(a)*40,z+Math.sin(a)*40);
    }
    sign('にしドーム 入口','#315a8c',13,2.2,x,6.8,z+34.5);
  }
  {const a=L('aquarium'),f=L('ferris'); // canopy, wave ribs, promenade, queue
    box(20,.5,7,glassTowerMat,a.x+24,6.2,a.z,scene,false);
    for(let i=0;i<6;i++){const rib=new THREE.Mesh(new THREE.TorusGeometry(23.4,.26,6,24,Math.PI),steelMat);
      rib.position.set(a.x,24,a.z-20+i*8);rib.rotation.y=Math.PI/2;scene.add(rib);}
    for(let i=0;i<7;i++){lampAt(-302,190+i*13,4.4);if(i%2===0)benchAt(-305,196+i*13,Math.PI/2);}
    for(const dz of[-16,16]){box(4.5,3.2,4.5,stdMat(0x315a8c,.7),a.x+27,1.6,a.z+dz,scene,false);
      sign('チケット','#0d4d66',5,1.2,a.x+29.4,3.9,a.z+dz,Math.PI/2);}
    box(16,.5,12,concreteMat,f.x,.25,f.z+16,scene,false); // boarding platform
    for(let i=0;i<5;i++){cyl(.06,.06,1.0,steelMat,f.x-7+i*3.5,.8,f.z+21,scene,6);}
    box(14.5,.08,.08,steelMat,f.x,1.28,f.z+21,scene,false);
    const hub=new THREE.Mesh(cachedGeo('ferrisHub',()=>new THREE.SphereGeometry(2.2,14,10)),nightGlowMat(0xffd23f,.25,2.2));
    hub.position.set(f.x,38,f.z);scene.add(hub);
    for(const dz of[-13,13]){const brace=cyl(.28,.28,30,steelMat,f.x,16,f.z+dz*.55,scene,8);brace.rotation.x=dz<0?.62:-.62;}
  }
  { // movie park: queue rails, banners, planters, lamp strings, posters
    for(const [qx,qz] of [[-312,26],[-323,64],[-307,63],[-296,55]]){
      for(let i=0;i<4;i++)cyl(.055,.055,1.0,steelMat,qx+3.4,.5,qz-3+i*2,scene,6);
      box(.08,.08,6.4,steelMat,qx+3.4,.98,qz,scene,false);
      planterAt(qx+5.4,qz+3.6);
    }
    for(let i=0;i<8;i++){const ban=new THREE.Mesh(planeGeo(1.7,3.4),
      signMatFor(['映画','冒険','夢','星','海','空','祭','光'][i],'#8a2d5b','double'));
      ban.position.set(-338+i*7.4,5.6,36.5);scene.add(ban);
      lampAt(-338+i*7.4,53.5,4.2);}
    for(let i=0;i<6;i++){const post=new THREE.Mesh(planeGeo(2.2,3.1),
      signMatFor(['新作映画','パレード','グッズ','レストラン','コースター','観覧車'][i],'#315a8c','double'));
      post.position.set(-303+i*3.6,2.6,27.2);scene.add(post);}
  }
  // Exterior observation decks (walkable, railed).
  {
    const s=L('supertall'),t=L('tower');
    // supertall roof deck
    box(34,.45,34,stdMat(0xd8d2c2,.8),s.x,158.25,s.z,scene,false);
    for(const side of[-1,1]){
      const rail=box(34,1.15,.14,glassTowerMat,s.x,159.05,s.z+side*16.8,scene,false);rail.castShadow=false;
      const rail2=box(.14,1.15,34,glassTowerMat,s.x+side*16.8,159.05,s.z,scene,false);rail2.castShadow=false;
      box(34,.12,.2,steelMat,s.x,159.68,s.z+side*16.8,scene,false);
      box(.2,.12,34,steelMat,s.x+side*16.8,159.68,s.z,scene,false);
    }
    box(7,3.4,7,stdMat(0xe8e2d4,.7),s.x-11,160.1,s.z-11,scene,false); // elevator hut
    sign('エレベーター','#4527a0',6,1.1,s.x-11,161.2,s.z-7.4);
    for(const [bx,bz,ry] of [[-13,-15.6,Math.PI],[13,-15.6,Math.PI],[-15.6,8,Math.PI/2],[15.6,8,-Math.PI/2],[0,15.6,0]]){
      cyl(.09,.13,1.25,steelMat,s.x+bx,159.1,s.z+bz,scene,8);
      const scope=cyl(.20,.24,.85,stdMat(0x37474f,.4,.6),s.x+bx,159.85,s.z+bz,scene,10);
      scope.rotation.x=Math.PI/2.4;scope.rotation.y=ry;
    }
    for(const [tx,tz] of [[8,10],[-4,12],[12,-4]]){
      cyl(.75,.75,.08,whiteMat,s.x+tx,159.25,s.z+tz,scene,14);
      cyl(.07,.07,.75,steelMat,s.x+tx,158.85,s.z+tz,scene,8);
      box(.55,.08,.55,stdMat(0x6d4c41,.8),s.x+tx-1.1,158.95,s.z+tz,scene,false);
      box(.55,.08,.55,stdMat(0x6d4c41,.8),s.x+tx+1.1,158.95,s.z+tz,scene,false);
    }
    sign('そらまちタワー 展望台・地上300m','#4527a0',14,2.0,s.x,161.6,s.z-16.6);
    // observation tower deck ring
    const deckDisc=cyl(9.6,9.6,.45,stdMat(0xd8d2c2,.8),t.x,84.1,t.z,scene,26);deckDisc.castShadow=false;
    const railRing=new THREE.Mesh(new THREE.TorusGeometry(9.35,.09,6,40),steelMat);
    railRing.rotation.x=Math.PI/2;railRing.position.set(t.x,85.35,t.z);scene.add(railRing);
    const railGlass=cyl(9.35,9.35,1.05,glassTowerMat,t.x,84.85,t.z,scene,26);railGlass.castShadow=false;
    box(4.6,3.0,4.6,stdMat(0xe8e2d4,.7),t.x+4.6,85.8,t.z+4.6,scene,false);
    sign('エレベーター','#8a1f2d',4.4,.95,t.x+4.6,86.6,t.z+2.25,Math.PI);
    for(let i=0;i<6;i++){const a=i/6*Math.PI*2,bx=Math.cos(a)*8.2,bz=Math.sin(a)*8.2;
      cyl(.09,.13,1.2,steelMat,t.x+bx,84.9,t.z+bz,scene,8);
      const scope=cyl(.19,.23,.8,stdMat(0x37474f,.4,.6),t.x+bx,85.65,t.z+bz,scene,10);
      scope.rotation.z=Math.cos(a)*.7;scope.rotation.x=-Math.sin(a)*.7;}
    sign('みなみ展望塔 展望台','#8a1f2d',11,1.7,t.x,87.6,t.z-9.2);
  }
  // --- Street realism infill: low houses near home (west) + utility wires ---
  {
    const houseMats=[0xe8e0cc,0xdccbb4,0xcfd8dc,0xe6d3c3].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.92}));
    const roofMats=[0x4d4a43,0x5d4a3a,0x37474f].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.9}));
    let placed=0;
    for(let gx=-315;gx<=-105&&placed<46;gx+=21)for(let gz=-315;gz<=-135&&placed<46;gz+=21){
      if(ROADS.some(r=>Math.abs(gx-r)<17||Math.abs(gz-r)<17))continue;
      if(nearLandmark(gx,gz,4)||Math.hypot(gx+208,gz+222)<34)continue;
      if(nearRailCorridor(gx,gz,16)||expresswayInfo(gx,gz).deckDist<20)continue;
      if(!footprintClear(gx,gz,15,14))continue;
      if(srand()<.45)continue;
      const h=srand(5.5,8.5),w=srand(11,15),d=srand(10,14);
      const b=box(w,h,d,schoice(houseMats),gx,h/2,gz);markShootable(b,'building');
      const roof=new THREE.Mesh(new THREE.ConeGeometry(Math.max(w,d)*.72,3.2,4),schoice(roofMats));
      roof.position.set(gx,h+1.6,gz);roof.rotation.y=Math.PI/4;roof.scale.set(w/Math.max(w,d),1,d/Math.max(w,d));roof.castShadow=true;scene.add(roof);
      box(2.2,2.4,.16,glassMat,gx-w/4,1.5,gz+d/2+.08,scene,false);
      box(1.1,2.2,.16,darkMat,gx+w/4,1.3,gz+d/2+.08,scene,false);
      collide(gx,gz,w/2,d/2);placed++;
    }
    // Overhead utility wires along main streets (single LineSegments draw).
    const pts=[];
    for(const r of[-270,-180,-90,0,90,180,270])for(let p=-430;p<430;p+=43){
      if(isWaterAt(r-17.4,p+21))continue;
      for(const dy of[0,-.9]){pts.push(r-17.4,9.3+dy,p, r-17.4,8.55+dy,p+21.5, r-17.4,8.55+dy,p+21.5, r-17.4,9.3+dy,p+43);}
    }
    const wg=new THREE.BufferGeometry();
    wg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pts),3));
    const wires=new THREE.LineSegments(wg,new THREE.LineBasicMaterial({color:0x22262b,transparent:true,opacity:.55}));
    wires.frustumCulled=false;scene.add(wires);
  }
}

// Trees and street lights (instanced)
{
  const spots=[...parkTreeSpots];
  for(const r of ROADS)for(let p=-430;p<=430;p+=36){
    const a=[r+14.5,p+srand(-5,5)],b=[p+srand(-5,5),r-14.5];
    if(srand()<districtAt(a[0],a[1]).profile.treeRate&&!isWaterAt(a[0],a[1])&&!nearRailCorridor(a[0],a[1],10)&&!nearLandmark(a[0],a[1],-8))spots.push(a);
    if(srand()<districtAt(b[0],b[1]).profile.treeRate*.75&&!isWaterAt(b[0],b[1])&&!nearRailCorridor(b[0],b[1],10)&&!nearLandmark(b[0],b[1],-8))spots.push(b);
  }
  // v64: drop any tree/lamp spot that lands in a cross road / intersection
  for(let i=spots.length-1;i>=0;i--){
    const [x,z]=spots[i];
    if(!propClear(x,z,.9)||!propClear(x+2.2,z+1.4,.5))spots.splice(i,1);
  }
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.34,3.4,7),stdMat(0x5b4632,1),spots.length);
  const leaf=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.25,1),stdMat(0x3f7d3a,1,0,'flat'),spots.length);
  const pole=new THREE.InstancedMesh(new THREE.CylinderGeometry(.11,.15,6.4,7),steelMat,spots.length);
  const lamp=new THREE.InstancedMesh(new THREE.SphereGeometry(.34,10,8),nightGlowMat(0xffe9a8,.25,2.6),spots.length);
  const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),v=new THREE.Vector3();
  spots.forEach(([x,z],i)=>{const sc=srand(.8,1.35);
    m.compose(v.set(x,1.7*sc,z),q,s.set(sc,sc,sc));trunk.setMatrixAt(i,m);
    m.compose(v.set(x,4.7*sc,z),q,s.set(sc,srand(.85,1.25),sc));leaf.setMatrixAt(i,m);
    m.compose(v.set(x+2.2,3.2,z+1.4),q,s.set(1,1,1));pole.setMatrixAt(i,m);
    m.compose(v.set(x+2.2,6.45,z+1.4),q,s.set(1,1,1));lamp.setMatrixAt(i,m);});
  {const c=new THREE.Color();spots.forEach((spot,i)=>{
     const d=districtAt(spot[0],spot[1]);
     if((d.id==='joto'||spot[2]==='park'&&d.profileName==='green')&&srand()<.38)c.setHSL(.95,srand(.38,.55),srand(.62,.74)); // cherry pink near castle/green wards
     else if(d.profileName==='downtown')c.setHSL(.22+srand(-.02,.02),srand(.42,.58),srand(.30,.42)); // ginkgo yellow-green
     else if(d.profileName==='port')c.setHSL(.34,srand(.30,.44),srand(.20,.30));
     else c.setHSL(.29+srand(-.035,.035),srand(.38,.58),srand(.24,.38));
     leaf.setColorAt(i,c);});
   if(leaf.instanceColor)leaf.instanceColor.needsUpdate=true;}
  trunk.castShadow=leaf.castShadow=true;scene.add(trunk,leaf,pole,lamp);
}


// Street detail: sidewalks, crosswalks, stop lines, storefronts, props, signals
const trafficSignals=[];let signalLampMesh=null,signalLampData=[];
const vendingMachines=[];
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
  const sidewalkTex=clonedTex(groundTex,1,12);
  const sidewalkMat=new THREE.MeshStandardMaterial({map:sidewalkTex,bumpMap:sidewalkTex,bumpScale:.006,color:0xcfc9b8,roughness:.96});
  const blockCenters=[];for(let i=0;i<ROADS.length-1;i++)blockCenters.push((ROADS[i]+ROADS[i+1])/2);
  for(const r of ROADS)for(const c of blockCenters){
    box(5.4,.14,66,sidewalkMat,r-14.2,.07,c,scene,false);box(5.4,.14,66,sidewalkMat,r+14.2,.07,c,scene,false);
    box(66,.14,5.4,sidewalkMat,c,.075,r-14.2,scene,false);box(66,.14,5.4,sidewalkMat,c,.075,r+14.2,scene,false);
  }
  // Crosswalk stripes + stop lines (single instanced draw)
  const stripeGeo=planeGeo(1,1);
  const stripeMat=new THREE.MeshBasicMaterial({color:0xf7f8f2,transparent:true,opacity:.78,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-5});
  const transforms=[];
  for(const x of ROADS)for(const z of ROADS){
    for(let i=-2;i<=2;i++){
      transforms.push([x+i*3.6,.115,z-9.6,2.1,4.6,0]);transforms.push([x+i*3.6,.115,z+9.6,2.1,4.6,0]);
      transforms.push([x-9.6,.116,z+i*3.6,4.6,2.1,0]);transforms.push([x+9.6,.116,z+i*3.6,4.6,2.1,0]);
    }
    transforms.push([x+5.2,.117,z-13.4,9,.75,0]);transforms.push([x-5.2,.117,z+13.4,9,.75,0]);
    transforms.push([x-13.4,.118,z-5.2,.75,9,0]);transforms.push([x+13.4,.118,z+5.2,.75,9,0]);
  }
  const stripes=new THREE.InstancedMesh(stripeGeo,stripeMat,transforms.length);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,0)),v=new THREE.Vector3(),sc=new THREE.Vector3();
  transforms.forEach((t,i)=>{m4.compose(v.set(t[0],t[1],t[2]),q,sc.set(t[3],t[4],1));stripes.setMatrixAt(i,m4);});
  stripes.receiveShadow=true;scene.add(stripes);

  // Vending machines, benches, cones, utility poles
  const vendMats=[0xc62828,0x1565c0,0xef6c00].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.42,metalness:.25,emissive:c,emissiveIntensity:.08}));
  for(let i=0;i<54;i++){
    const road=schoice(ROADS),side=srand()<.5?-16.8:16.8;let pos=srand(-430,430);
    for(let t=0;t<8&&!propClear(road+side,pos,1.3);t++)pos=pos>400?pos-44:pos+22; // v64: out of intersections/crosswalks
    if(!propClear(road+side,pos,1.3))continue;
    if(srand()<.55){const vm=box(1.15,1.95,.75,schoice(vendMats),road+side,.98,pos);vm.rotation.y=side<0?Math.PI/2:-Math.PI/2;markShootable(vm,'structure');vendingMachines.push({pos:new THREE.Vector3(road+side,0,pos),cool:0});
      const glow=new THREE.Mesh(planeGeo(.82,1.25),basicMat(0xdff4ff));glow.position.set(road+side+(side<0?.4:-.4),1.08,pos);glow.rotation.y=side<0?Math.PI/2:-Math.PI/2;scene.add(glow);}
    else{box(2.4,.16,.62,stdMat(0x7a5a3a,.9),road+side,.55,pos);box(2.4,.55,.13,steelMat,road+side,.9,pos-.28);}
  }
  const coneGeo=new THREE.ConeGeometry(.32,.78,12),coneMat=stdMat(0xe85d18,.65);
  const cones=new THREE.InstancedMesh(coneGeo,coneMat,90);const cq=new THREE.Quaternion();
  let coneCount=0;
  for(let i=0;i<22;i++){const road=schoice(ROADS),side=srand(-9,9)<0?-12.7:12.7;let pos=srand(-440,440);
    for(let t=0;t<8&&!propClear(road+side,pos,.5);t++)pos=pos>400?pos-44:pos+22; // v64: kerbside, never in a lane
    if(!propClear(road+side,pos,.5))continue;
    m4.compose(v.set(road+side,.39,pos),cq,sc.set(1,1,1));cones.setMatrixAt(coneCount++,m4);}
  cones.count=coneCount;cones.castShadow=true;scene.add(cones);
  const poleGeo=new THREE.CylinderGeometry(.13,.18,9.5,8);
  const poles=new THREE.InstancedMesh(poleGeo,stdMat(0x4d4a43,.9),120);
  let pi=0;for(const r of ROADS)for(let pos=-420;pos<=420&&pi<120;pos+=70){
    if(!propClear(r-17.4,pos,.6))continue; // v64: no pole in a cross road / intersection
    m4.compose(v.set(r-17.4,4.75,pos),cq,sc.set(1,1,1));poles.setMatrixAt(pi++,m4);}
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
  const manholes=new THREE.InstancedMesh(new THREE.CylinderGeometry(.72,.72,.045,18),stdMat(0x3b4045,.55,.55),manholeTransforms.length);
  manholeTransforms.forEach((t,i)=>{m4.compose(v.set(t[0],.095,t[1]),cq,sc.set(1,1,1));manholes.setMatrixAt(i,m4);});scene.add(manholes);
  const drains=new THREE.InstancedMesh(new THREE.BoxGeometry(.55,.05,1.5),darkMat,drainTransforms.length);
  drainTransforms.forEach((t,i)=>{m4.compose(v.set(t[0],.09,t[1]),cq,sc.set(1,1,1));drains.setMatrixAt(i,m4);});scene.add(drains);
  const tactile=new THREE.InstancedMesh(new THREE.BoxGeometry(.62,.045,66),stdMat(0xd9b93a,.9),tactileTransforms.length);
  tactileTransforms.forEach((t,i)=>{m4.compose(v.set(t[0],.16,t[1]),cq,sc.set(1,1,1));tactile.setMatrixAt(i,m4);});scene.add(tactile);
  window.__puddleMat=new THREE.MeshPhysicalMaterial({color:0x9fc4d8,roughness:.03,metalness:.05,transparent:true,opacity:0,envMapIntensity:1.8,depthWrite:false});
  const puddles=new THREE.InstancedMesh(new THREE.CircleGeometry(1,20),window.__puddleMat,150);
  const pq=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,0,0));
  for(let i=0;i<150;i++){const road=schoice(ROADS),vert=srand()<.5;m4.compose(v.set(vert?road+srand(-8,8):srand(-440,440),.125,vert?srand(-440,440):road+srand(-8,8)),pq,sc.set(srand(1.2,4.2),srand(.7,2),1));puddles.setMatrixAt(i,m4);}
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
  signalLampMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(.16,10,8),basicMat(0xffffff),signalSpots.length*3);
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
  const tmpColor=new THREE.Color();
  signalLampData.forEach((lamp,i)=>{
    const on=phase[lamp.axis]===lamp.color;
    signalLampMesh.setColorAt(i,tmpColor.setHex(on?colors[lamp.color]:0x1d2124));
  });
  if(signalLampMesh.instanceColor)signalLampMesh.instanceColor.needsUpdate=true;
}

// ---- v50: Osaka itself (simplified OSM geography, © OpenStreetMap contributors) ----
// Suji/toori signs, Midosuji ginkgo avenue, Chuo Odori, Routes 2/43,
// Namba station front, Osaka Castle Park grounds, Airin lodging signs,
// curved river banks. Instanced / shared materials keep it light.
{
  const osakaSign=(word,color,x,z,ry=0,w=9,h=2.4,y=5.6)=>{w=Math.min(w,9);h=Math.min(h,2.4); // v61 sign cap
    cyl(.09,.12,y,steelMat,x,y/2,z,scene,7);
    const m=new THREE.Mesh(planeGeo(w,h),signMatFor(word,color,'double raw'));
    m.position.set(x,y+1.2,z);m.rotation.y=ry;scene.add(m);markShootable(m,'structure');return m;
  };
  // Avenue name boards at major intersections (suji = N-S, toori = E-W)
  for(const [x,name] of OSAKA_NS)for(const z of[-180,0,180])osakaSign(name,'#174f6b',x+13.8,z+13.8,Math.PI/4,11,2.9,4.8);
  for(const [z,name] of OSAKA_EW)for(const x of[-180,90])osakaSign(name,'#5d4037',x-13.8,z-13.8,-Math.PI/4,11,2.9,4.8);
  // Wide arterial overlays (world-fixed markings, no texture flow)
  segmentStrip([0,-332],[0,302],30,.085,segmentRoadMat,scene,.06);          // Midosuji
  segmentStrip([-438,0],[438,0],34,.09,segmentRoadMat,scene,.06);            // Chuo Odori
  for(const route of OSAKA_ROUTES.slice(0,2))
    for(let i=0;i<route.pts.length-1;i++)segmentStrip(route.pts[i],route.pts[i+1],27,.088,segmentRoadMat,scene,.06);
  osakaSign('御堂筋','#123c2e',15,-225,-Math.PI/2,16,4.2,6.4);
  osakaSign('中央大通り','#123c2e',-225,16,0,18,4.2,6.4);
  osakaSign('国道2号','#174f6b',-300,-252,0,15,4,6);
  osakaSign('国道43号','#174f6b',-300,-68,0,15,4,6); // v64: pole off the carriageway
  // Midosuji ginkgo rows (instanced, two draw calls)
  const ginkgo=[];
  for(let z=-318;z<=288;z+=18){if(ROADS.some(r=>Math.abs(z-r)<15)||Math.abs(z-GEO.doton.center)<24)continue;
    ginkgo.push([-14.9,z],[14.9,z+9]);}
  const gTrunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.20,.32,4.2,7),stdMat(0x5b4632,1),ginkgo.length);
  const gLeaf=new THREE.InstancedMesh(new THREE.ConeGeometry(2.05,5.6,9),stdMat(0x7fae3f,1,0,'flat'),ginkgo.length);
  {const m=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),sc=new THREE.Vector3();
   ginkgo.forEach(([x,z],i)=>{const s=srand(.85,1.2);
     m.compose(v.set(x,2.1*s,z),q,sc.set(s,s,s));gTrunk.setMatrixAt(i,m);
     m.compose(v.set(x,6.6*s,z),q,sc.set(s,s,s));gLeaf.setMatrixAt(i,m);});}
  gTrunk.castShadow=gLeaf.castShadow=true;scene.add(gTrunk,gLeaf);
  // Chuo Odori median planting + overhead direction gantries
  for(let x=-420;x<=420;x+=42){if(ROADS.some(r=>Math.abs(x-r)<17))continue;
    box(24,.20,2.2,stdMat(0x5d8a4c,1),x,.16,0,scene,false);} // v64: low median strip
  for(const gx of[-68,112,248]){ // v64: between intersections, poles on sidewalks
    cyl(.22,.28,8.6,steelMat,gx,4.3,-16.5,scene,8);cyl(.22,.28,8.6,steelMat,gx,4.3,16.5,scene,8);
    box(.5,.5,34,steelMat,gx,8.5,0,scene,false);
    const gSign=new THREE.Mesh(planeGeo(9,2.4),
      signMatFor(gx<0?'中央大通り ← 港':'中央大通り → 東','#1565c0','double raw'));
    gSign.position.set(gx,7.0,0);gSign.rotation.y=Math.PI/2;scene.add(gSign);markShootable(gSign,'structure');
  }
  // Namba station front (south of the canal on Midosuji): facade, canopy,
  // underground entrance, taxi/bus bays, dense signs.
  {
    box(14,.28,58,concreteMat,17,.16,122,scene,false); // v68 station-front slab off Midosuji carriageway
    const facade=box(3.2,19,34,new THREE.MeshPhysicalMaterial({color:0x39566b,roughness:.2,metalness:.25,clearcoat:.5,envMapIntensity:1.0}),25.5,9.5,112); // v76 clear of ring deck
    markShootable(facade,'building');colliders.push({minX:23.6,maxX:27.4,minZ:95,maxZ:129});
    for(let f=0;f<4;f++)box(.35,1.1,32,nightGlowMat(0xbfe3ff,.10,1.7),23.8,4.5+f*4.2,112,scene,false);
    box(10,.45,36,steelMat,19.5,6.4,114,scene,false); // canopy
    osakaSign('なんば駅前','#8a1f2d',20,122,-Math.PI/2,24,5.4,9.2);
    box(7,1.1,12,darkMat,-19,.55,112,scene,false);   // underground entrance
    osakaSign('地下街入口','#37474f',-19,104,0,11,2.8,3.4);
    for(let i=0;i<5;i++)box(5.5,.07,1.1,whiteMat,-9,.14,104+i*9,scene,false); // taxi bay marks
    for(const [word,color,z] of[['たこ焼き','#c62828',100],['カラオケ','#6a1b9a',118],['居酒屋','#ef6c00',136],['薬局','#00897b',146]])
      osakaSign(word,color,22.8,z,-Math.PI/2,9,7.5,7.6);
  }
  // Osaka Castle Park grounds around the keep: lawns, paths, sports ground,
  // cherry rows (instanced), moat bridges.
  {
    const cx=225,cz=-135;
    box(78,.22,78,stdMat(0x6f9a58,1),cx,.10,cz,scene,false); // v68 was over roads + canal
    box(78,.26,6,concreteMat,cx,.16,cz+36,scene,false);
    box(6,.26,78,concreteMat,cx-33,.16,cz,scene,false);
    box(34,.24,24,stdMat(0xb99a68,1),cx-14,.15,cz+24,scene,false); // sports ground (v68 inside park)
    const cherry=[];
    for(let i=0;i<44;i++){const a=i/44*Math.PI*2;cherry.push([cx+Math.cos(a)*58,cz+Math.sin(a)*52]);}
    for(let i=0;i<16;i++)cherry.push([cx-70+i*9.3,cz+63]);
    for(let i=cherry.length-1;i>=0;i--)if(!propClear(cherry[i][0],cherry[i][1],1.0))cherry.splice(i,1); // v64
    const cTrunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.36,3.6,7),stdMat(0x4d3a2a,1),cherry.length);
    const cLeaf=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.7,1),stdMat(0xe8a7bf,1,0,'flat'),cherry.length);
    const m=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),sc=new THREE.Vector3();
    cherry.forEach(([x,z],i)=>{const s=srand(.85,1.3);
      m.compose(v.set(x,1.8*s,z),q,sc.set(s,s,s));cTrunk.setMatrixAt(i,m);
      m.compose(v.set(x,5.1*s,z),q,sc.set(s,s*.82,s));cLeaf.setMatrixAt(i,m);});
    cTrunk.castShadow=cLeaf.castShadow=true;scene.add(cTrunk,cLeaf);
    osakaSign('大阪城公園','#2e5b3a',cx,cz+70,0,20,4.6,5.6);
  }
  // Airin (Nishinari) lodging signs + station-front clutter
  for(const [word,x,z] of[['簡易宿所',-24,164],['ホテル',18,164],['簡易宿所',-24,205],['食堂',18,214],['あいりん地区',-16.8,196]]) // v64: poles on sidewalks
    osakaSign(word,'#5d4037',x,z,x<0?Math.PI/2:-Math.PI/2,12,3.4,5.2);
  // Curved river banks (Yodo / Yamato) + Kizu/Neya canal hints, OSM-shaped
  const bankMat=stdMat(0x7d9a62,1);
  const bank=(pts,w)=>{for(let i=0;i<pts.length-1;i++)segmentStrip(pts[i],pts[i+1],w,.30,bankMat,scene,.5);};
  bank([[-455,-352],[-300,-358],[-120,-350],[80,-356],[280,-348],[455,-354]],7);
  bank([[-455,-348],[-300,-342],[-120,-348],[80,-342],[280,-350],[455,-344]],5);
  bank([[-455,374],[-280,380],[-80,372],[140,378],[320,370],[455,376]],7);
  bank([[-180,60],[-196,150],[-188,250],[-205,360]],9);   // Kizu River side
  bank([[292,-350],[284,-220],[298,-90],[288,40]],7);     // eastern canal bank
}

// Expressways: inner city ring + outer ring (bay / Yodo left bank / east / Yamato side)
// v56: one continuous ribbon per ring/ramp (no stepped boxes, no overlapping
// segment tops flickering at corners, no 200m pillar gaps). The visual deck
// width matches groundHeight()/resolveCollisions() so driving a full loop
// never floats off the edge or dips at ramp junctions.
const EXP=330; // EXP kept for legacy HUD/mission references; EXP_H defined with WORLD
function subdividedLoop(points,maxSeg=26){
  const out=[];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<.01)continue; // roundedRectPoints repeats its first point
    const n=Math.max(1,Math.ceil(len/maxSeg));
    for(let j=0;j<n;j++)out.push([lerp(a[0],b[0],j/n),lerp(a[1],b[1],j/n)]);
  }
  return out;
}
function ribbonMesh(samples,width,mat,{loop=false,skirt=0,uvScale=1/13,kind='structure'}={}){
  // samples: [{x,z,y}] centreline. Builds top strip + optional side skirts.
  const n=samples.length,pos=[],uv=[],idx=[];
  let dist=0;
  const frame=i=>{
    const a=samples[loop?(i-1+n)%n:Math.max(0,i-1)],b=samples[loop?(i+1)%n:Math.min(n-1,i+1)];
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
    return {nx:-dz/len,nz:dx/len};
  };
  for(let i=0;i<n;i++){
    const p=samples[i],{nx,nz}=frame(i);
    if(i>0)dist+=Math.hypot(p.x-samples[i-1].x,p.z-samples[i-1].z);
    pos.push(p.x+nx*width/2,p.y,p.z+nz*width/2, p.x-nx*width/2,p.y,p.z-nz*width/2);
    uv.push(dist*uvScale,0, dist*uvScale,width*uvScale);
    if(skirt>0){ // duplicated edge verts so skirt normals stay vertical
      pos.push(p.x+nx*width/2,p.y,p.z+nz*width/2, p.x+nx*width/2,p.y-skirt,p.z+nz*width/2,
               p.x-nx*width/2,p.y,p.z-nz*width/2, p.x-nx*width/2,p.y-skirt,p.z-nz*width/2);
      uv.push(dist*uvScale,0,dist*uvScale,skirt*uvScale,dist*uvScale,0,dist*uvScale,skirt*uvScale);
    }
  }
  const stride=skirt>0?6:2,segCount=loop?n:n-1;
  for(let i=0;i<segCount;i++){
    const a=i*stride,b=((i+1)%n)*stride;
    idx.push(a,b,a+1, b,b+1,a+1); // top
    if(skirt>0){
      idx.push(a+2,b+2,a+3, b+2,b+3,a+3); // left skirt
      idx.push(a+4,a+5,b+4, b+4,a+5,b+5); // right skirt
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));
  geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uv),2));
  geo.setIndex(idx);geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,mat);mesh.receiveShadow=true;scene.add(mesh);
  markShootable(mesh,kind);return mesh;
}
const expDashTransforms=[],expEdgeTransforms=[],expPillarTransforms=[];
function expresswayRing(points){
  const pts=subdividedLoop(points,26);
  const samples=pts.map(([x,z])=>({x,z,y:EXP_H}));
  ribbonMesh(samples.map(p=>({...p,y:EXP_H-.42})),19.4,concreteMat,{loop:true,skirt:.85});
  const deck=ribbonMesh(samples,17,segmentRoadMat,{loop:true,kind:'road'});
  deck.material=segmentRoadMaterial(13,17);
  // guard rails as continuous ribbons at the deck edge
  for(const side of[-1,1]){
    const rail=samples.map((p,i)=>{
      const a=samples[(i-1+samples.length)%samples.length],b=samples[(i+1)%samples.length];
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
      return {x:p.x+(-dz/len)*8.55*side,z:p.z+(dx/len)*8.55*side,y:EXP_H+.58};
    });
    ribbonMesh(rail,.42,steelMat,{loop:true,skirt:.62});
  }
  // centre dashes + edge lines + pillars, all instanced (3 draw calls total)
  let acc=0;
  for(let i=0;i<pts.length;i++){
    const a=pts[i],b=pts[(i+1)%pts.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const ang=-Math.atan2(b[1]-a[1],b[0]-a[0]);
    expEdgeTransforms.push({x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,ang,len,off:-7.7});
    expEdgeTransforms.push({x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,ang,len,off:7.7});
    acc+=len;
    if(acc>=36){acc=0;expPillarTransforms.push({x:a[0],z:a[1],ang});}
    for(let d=4;d<len;d+=12){
      const t=d/len;
      expDashTransforms.push({x:lerp(a[0],b[0],t),z:lerp(a[1],b[1],t),ang});
    }
  }
}
{
  expresswayRing(INNER_EXPRESSWAY);
  expresswayRing(OUTER_EXPRESSWAY);
  for(const ramp of EXPRESSWAY_RAMPS){
    // smooth ramp ribbon: height eases from deck to street, matching
    // expresswayInfo().ramp.height=(1-t)*9 closely enough that the car
    // neither sinks into nor floats above the surface.
    const len=Math.hypot(ramp.b[0]-ramp.a[0],ramp.b[1]-ramp.a[1]);
    const steps=Math.max(10,Math.ceil(len/9)),samples=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      samples.push({x:lerp(ramp.a[0],ramp.b[0],t),z:lerp(ramp.a[1],ramp.b[1],t),y:(1-t)*EXP_H});
    }
    ribbonMesh(samples.map(p=>({...p,y:p.y-.40})),11.6,concreteMat,{skirt:.8}); // v68 narrower ramp: less overlap with stations/buildings
    const deck=ribbonMesh(samples,10.6,segmentRoadMat,{kind:'road'});
    deck.material=segmentRoadMaterial(13,10.6);
    const dx=ramp.b[0]-ramp.a[0],dz=ramp.b[1]-ramp.a[1],dl=Math.hypot(dx,dz)||1;
    for(const side of[-1,1]){
      const rail=samples.map(p=>({x:p.x+(-dz/dl)*5.35*side,z:p.z+(dx/dl)*5.35*side,y:p.y+.55}));
      ribbonMesh(rail,.4,steelMat,{skirt:.58});
    }
    for(let i=2;i<steps;i+=3){
      const p=samples[i];
      if(p.y>1.6)expPillarTransforms.push({x:p.x,z:p.z,ang:-Math.atan2(dz,dx),h:p.y});
    }
    // v64: sign stands beside the ramp mouth (single pole), never in the road
    const px=-dz/dl,pz=dx/dl;
    let signX=ramp.b[0]+px*14.5,signZ=ramp.b[1]+pz*14.5,signPlaced=false;
    signSearch:for(const along of[0,12,24])for(const off of[14.5,-14.5,18,-18,22,-22,27,-27]){
      const cx=ramp.b[0]+px*off-dx/dl*along,cz=ramp.b[1]+pz*off-dz/dl*along;
      if(propClear(cx,cz,1.0)){signX=cx;signZ=cz;signPlaced=true;break signSearch;}
    }
    if(!signPlaced){/* keep first candidate rather than lose the sign */}
    const sign=new THREE.Mesh(planeGeo(11,3.0),new THREE.MeshBasicMaterial({map:signTexture(ramp.name,'#1565c0'),side:THREE.DoubleSide}));
    sign.position.set(signX,5.6,signZ);sign.rotation.y=Math.atan2(ramp.a[0]-ramp.b[0],ramp.a[1]-ramp.b[1]);scene.add(sign);
    cyl(.18,.22,7,steelMat,signX,3.5,signZ,scene,8);
  }
  // instanced markings / pillars shared by both rings and all ramps
  {
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3();
    const dashes=new THREE.InstancedMesh(new THREE.BoxGeometry(4.6,.05,.42),whiteMat,expDashTransforms.length);
    expDashTransforms.forEach((t,i)=>{e.set(0,t.ang,0);q.setFromEuler(e);
      m4.compose(v.set(t.x,EXP_H+.045,t.z),q,sc.set(1,1,1));dashes.setMatrixAt(i,m4);});
    dashes.receiveShadow=true;scene.add(dashes);
    const edges=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.045,.34),whiteMat,expEdgeTransforms.length);
    expEdgeTransforms.forEach((t,i)=>{e.set(0,t.ang,0);q.setFromEuler(e);
      const nx=Math.sin(t.ang),nz=Math.cos(t.ang); // perpendicular of travel dir
      m4.compose(v.set(t.x+nx*t.off,EXP_H+.04,t.z+nz*t.off),q,sc.set(t.len,1,1));edges.setMatrixAt(i,m4);});
    edges.receiveShadow=true;scene.add(edges);
    // v64: no pillar standing in a street below (longer span over crossings)
    const pillarSpots=expPillarTransforms.filter(t=>{ // v68 anti-piercing pillar filter
      if(!pillarClear(t.x,t.z))return false;
      if(t.x>-392&&t.x<-178&&t.z>258&&t.z<342)return false; // airport
      if(t.x>238&&t.x<332&&t.z>-228&&t.z<-132)return false; // mall
      for(const [a,b] of arcadeSegs)if(distToSegment(t.x,t.z,a[0],a[1],b[0],b[1]).dist<16)return false;
      for(const line of RAIL_LINES){if(line.type==='subway')continue;
        if(nearestOnPolyline(line.points,t.x,t.z,!!line.loop).dist<7.5)return false;
        for(const [sx,sz] of line.stations)if(Math.hypot(t.x-sx,t.z-sz)<31)return false;}
      return true;});
    const pillars=new THREE.InstancedMesh(new THREE.CylinderGeometry(1.35,1.8,1,10),concreteMat,pillarSpots.length);
    const beams=new THREE.InstancedMesh(new THREE.BoxGeometry(2.0,.85,15.5),concreteMat,pillarSpots.length); // deck beams; ramp beams shortened below via scale
    pillarSpots.forEach((t,i)=>{
      const h=t.h??EXP_H;
      m4.compose(v.set(t.x,h/2-.35,t.z),q.identity(),sc.set(1,h,1));pillars.setMatrixAt(i,m4);
      e.set(0,t.ang,0);q.setFromEuler(e);
      m4.compose(v.set(t.x,h-1.05,t.z),q,sc.set(1,1,t.h?11/15.5:1));beams.setMatrixAt(i,m4); // v68 ramp beams match narrower ramp
    });
    pillars.castShadow=true;scene.add(pillars,beams);
  }
  // Fictional geography labels at the main crossings / shore
  const geoSigns=[ // v64: single pole on the sidewalk, never in a lane
    ['淀川',106.8,GEO.yodo.max+9],['大和川',106.8,345],
    ['大阪湾',-373.2,-30],['環状高速',-19,-128],['近畿外環高速',413,-60],['湾岸高速',-373.2,60]
  ];
  for(const [word,x,z] of geoSigns){
    const sign=new THREE.Mesh(planeGeo(10,2.8),new THREE.MeshBasicMaterial({map:signTexture(word,'#174f6b'),side:THREE.DoubleSide}));
    sign.position.set(x,4.6,z);scene.add(sign);
    cyl(.16,.2,6.4,steelMat,x,3.2,z,scene,8);
  }
}
function onRamp(x,z){return expresswayInfo(x,z).ramp.dist<6.2;}
function rampHeightAt(x,z){return expresswayInfo(x,z).ramp.height;}
function onExpressway(x,z){return expresswayInfo(x,z).deckDist<9.5;}

// Rail network: elevated loop / radial lines + subway lines, all rideable.
const railLines=[],railStations=[],trains=[];
function pathMetrics(points,loop){
  const segs=[];let total=0;const n=loop?points.length:points.length-1;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    segs.push({a,b,len,start:total});total+=len;
  }
  return {segs,total};
}
function pointAtDistance(line,s){
  let d=line.loop?((s%line.total)+line.total)%line.total:clamp(s,0,line.total);
  let seg=line.segs[line.segs.length-1];
  for(const sg of line.segs){if(d<=sg.start+sg.len||sg===line.segs[line.segs.length-1]){seg=sg;break;}}
  const t=seg.len?clamp((d-seg.start)/seg.len,0,1):0;
  const x=lerp(seg.a[0],seg.b[0],t),z=lerp(seg.a[1],seg.b[1],t);
  const dx=seg.b[0]-seg.a[0],dz=seg.b[1]-seg.a[1],len=Math.hypot(dx,dz)||1;
  return {x,z,angle:Math.atan2(dx,dz),tx:dx/len,tz:dz/len,nx:dz/len,nz:-dx/len,s:d};
}
function stationDistance(line,x,z){
  let best={dist:1e9,s:0};
  for(const seg of line.segs){
    const r=distToSegment(x,z,seg.a[0],seg.a[1],seg.b[0],seg.b[1]);
    if(r.dist<best.dist)best={dist:r.dist,s:seg.start+r.t*seg.len,x:r.x,z:r.z};
  }
  return best;
}
for(const def of RAIL_LINES){
  const metrics=pathMetrics(def.points,!!def.loop);
  const line={...def,...metrics,stations:[]};
  def.stations.forEach(([sx,sz,name],i)=>{
    const proj=stationDistance(line,sx,sz);
    const pt=pointAtDistance(line,proj.s);
    const side=def.loop?((pt.nx*(0-pt.x)+pt.nz*(0-pt.z))>=0?1:-1):(i%2===0)?1:-1; // v61: loop entrances inside the ring
    const platformY=line.y+1.05;
    const station={
      line,name,s:proj.s,x:pt.x,z:pt.z,angle:pt.angle,tx:pt.tx,tz:pt.tz,nx:pt.nx,nz:pt.nz,side,platformY,
      platform:new THREE.Vector3(pt.x+pt.nx*side*6.1,platformY,pt.z+pt.nz*side*6.1),
      entrance:new THREE.Vector3(pt.x+pt.nx*side*14.5,0,pt.z+pt.nz*side*14.5),
      group:new THREE.Group()
    };
    if(true){const ei=expresswayInfo(station.entrance.x,station.entrance.z);
      if(ei.deckDist<14.5&&ei.deckDist>.01){const ux=(station.entrance.x-ei.nearest.x)/ei.deckDist,uz=(station.entrance.z-ei.nearest.z)/ei.deckDist;
        station.entrance.x=ei.nearest.x+ux*14.5;station.entrance.z=ei.nearest.z+uz*14.5;}}
    // v64: entrance building must not stand in a carriageway/intersection;
    // search side / distance from track / along-platform shifts for a
    // sidewalk spot (also clear of the expressway deck for elevated lines).
    if(!propClear(station.entrance.x,station.entrance.z,3.0)){
      let placed=false;
      entranceSearch:for(const sideSign of[1,-1])for(const nd of[14.5,11,20,8,18,26])for(const shift of[0,16,-16,26,-26,36,-36,48,-48,58,-58,72,-72]){
        const nx=pt.x+pt.nx*side*sideSign*nd+pt.tx*shift;
        const nz=pt.z+pt.nz*side*sideSign*nd+pt.tz*shift;
        if(!propClear(nx,nz,3.0))continue;
        if(expresswayInfo(nx,nz).deckDist<14.5)continue;
        station.entrance.x=nx;station.entrance.z=nz;placed=true;break entranceSearch;
      }
      if(!placed){/* keep original spot rather than lose the entrance */}
    }
    station.exitPoint=station.platform.clone().add(new THREE.Vector3(pt.tx*19,0,pt.tz*19));
    line.stations.push(station);railStations.push(station);
  });
  line.stations.sort((a,b)=>a.s-b.s);
  railLines.push(line);
}
// Instanced track infrastructure (keeps draw calls low on iPhone)
const trackInst={deck:[],rail:[],wire:[],sleeper:[],pillar:[],gantry:[],tunnelWall:[],tunnelRoof:[],tunnelFloor:[],signalPost:[],signalHead:[],signalGreen:[],signalRed:[]}; // v84 signals
function pushTrackSegment(list,a,b,width,y,thickness){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  if(len<.01)return;
  list.push({x:(a[0]+b[0])/2,y,z:(a[1]+b[1])/2,rotY:-Math.atan2(dz,dx),sx:len,sy:thickness,sz:width});
}
function offsetPoint(a,b,offset){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
  return [a[0]+dz/len*offset,a[1]-dx/len*offset];
}
for(const line of railLines){
  // v84: infrastructure sampled by arc length along the smoothed curve
  // (per-segment building would explode instance counts on dense points
  // and kink at vertices). Sleepers per track, contact + messenger wire
  // with droppers, portal gantries, and lineside signals.
  const STEP=26;
  for(let s0=0;s0<line.total;s0+=STEP){
    const s1=line.loop?s0+STEP:Math.min(line.total,s0+STEP);
    if(!line.loop&&s1-s0<2)break;
    const pa=pointAtDistance(line,s0),pb=pointAtDistance(line,s1);
    const a=[pa.x,pa.z],b=[pb.x,pb.z];
    if(line.type==='subway'){
      pushTrackSegment(trackInst.tunnelFloor,a,b,11,line.y-.55,.35);
      pushTrackSegment(trackInst.tunnelRoof,a,b,11,line.y+5.55,.45);
      for(const side of[-1,1]){
        const wa=[a[0]+pa.nx*side*5.45,a[1]+pa.nz*side*5.45];
        const wb=[b[0]+pb.nx*side*5.45,b[1]+pb.nz*side*5.45];
        pushTrackSegment(trackInst.tunnelWall,wa,wb,.45,line.y+2.45,6.2);
      }
    }else{
      pushTrackSegment(trackInst.deck,a,b,9.4,line.y-.48,.72);
      for(const side of[-1,1]){
        const wa=[a[0]+pa.nx*side*4.55,a[1]+pa.nz*side*4.55];
        const wb=[b[0]+pb.nx*side*4.55,b[1]+pb.nz*side*4.55];
        pushTrackSegment(trackInst.deck,wa,wb,.42,line.y+.42,.85);
      }
    }
    for(const trackOffset of[-2.25,2.25]){
      for(const railOffset of[-.72,.72]){
        const off=trackOffset+railOffset;
        pushTrackSegment(trackInst.rail,[a[0]+pa.nx*off,a[1]+pa.nz*off],[b[0]+pb.nx*off,b[1]+pb.nz*off],.13,line.y+.10,.18);
      }
      if(line.type!=='subway'){
        pushTrackSegment(trackInst.wire,[a[0]+pa.nx*trackOffset,a[1]+pa.nz*trackOffset],[b[0]+pb.nx*trackOffset,b[1]+pb.nz*trackOffset],.045,line.y+5.05,.045);
        pushTrackSegment(trackInst.wire,[a[0]+pa.nx*trackOffset,a[1]+pa.nz*trackOffset],[b[0]+pb.nx*trackOffset,b[1]+pb.nz*trackOffset],.035,line.y+5.48,.035); // messenger wire
        trackInst.gantry.push({x:a[0]+pa.nx*trackOffset,y:line.y+5.26,z:a[1]+pa.nz*trackOffset,rotY:0,sx:.035,sy:.44,sz:.035}); // dropper
      }else{
        pushTrackSegment(trackInst.wire,[a[0]+pa.nx*(trackOffset+1.05),a[1]+pa.nz*(trackOffset+1.05)],[b[0]+pb.nx*(trackOffset+1.05),b[1]+pb.nz*(trackOffset+1.05)],.16,line.y+.22,.14); // subway third rail
      }
    }
  }
  for(let s0=0;s0<line.total;s0+=1.45){ // sleepers under each track
    const pt=pointAtDistance(line,s0);
    for(const off of[-2.25,2.25])
      trackInst.sleeper.push({x:pt.x+pt.nx*off,y:line.y-.06,z:pt.z+pt.nz*off,rotY:-Math.atan2(pt.tz,pt.tx),sx:.55,sy:.15,sz:2.35});
  }
  if(line.type!=='subway'){
    for(let s0=19;s0<line.total;s0+=38){
      const pt=pointAtDistance(line,s0);
      if(!(isWaterAt(pt.x,pt.z)&&Math.random()<.35))
        trackInst.pillar.push({x:pt.x,y:(line.y-.8)/2,z:pt.z,rotY:0,sx:2.7,sy:Math.max(1,line.y-.8),sz:2.7});
    }
    for(let s0=38;s0<line.total;s0+=76){ // portal gantry: two posts + crossbar
      const pt=pointAtDistance(line,s0);
      for(const side of[-1,1])
        trackInst.gantry.push({x:pt.x+pt.nx*side*4.9,y:line.y+2.55,z:pt.z+pt.nz*side*4.9,rotY:0,sx:.28,sy:5.3,sz:.28});
      trackInst.gantry.push({x:pt.x,y:line.y+5.15,z:pt.z,rotY:-Math.atan2(pt.nz,pt.nx),sx:10.6,sy:.24,sz:.24});
    }
  }
  for(let s0=39,i=0;s0<line.total;s0+=78,i++){ // lineside signals, alternating sides (instanced)
    const pt=pointAtDistance(line,s0),side=i%2?1:-1,off=side*(line.type==='subway'?4.6:4.95);
    const x=pt.x+pt.nx*off,z=pt.z+pt.nz*off;
    trackInst.signalPost.push({x,y:line.y+1.45,z,rotY:0,sx:.10,sy:2.9,sz:.10});
    trackInst.signalHead.push({x,y:line.y+3.15,z,rotY:pt.angle,sx:.36,sy:.84,sz:.20});
    const lx=x-pt.tx*.14,lz=z-pt.tz*.14; // lamps face approaching trains
    trackInst.signalGreen.push({x:lx,y:line.y+3.36,z:lz,rotY:0,sx:.24,sy:.24,sz:.24});
    trackInst.signalRed.push({x:lx,y:line.y+2.94,z:lz,rotY:0,sx:.24,sy:.24,sz:.24});
  }
}
function buildTrackInstances(list,mat,geometry=new THREE.BoxGeometry(1,1,1),shadow=false){
  if(!list.length)return null;
  const mesh=new THREE.InstancedMesh(geometry,mat,list.length);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3();
  list.forEach((t,i)=>{
    e.set(0,t.rotY||0,0);q.setFromEuler(e);
    m4.compose(v.set(t.x,t.y,t.z),q,sc.set(t.sx,t.sy,t.sz));mesh.setMatrixAt(i,m4);
  });
  mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.frustumCulled=false;scene.add(mesh);return mesh;
}
const ballastTex=canvasTex(512,512,(x,w,h)=>{x.fillStyle='#4e4a43';x.fillRect(0,0,w,h);
  for(let i=0;i<7200;i++){const g=58+srand(92)|0,px=srand(w),py=srand(h),r=srand(3,10);
    x.fillStyle=`rgb(${g},${g-4},${g-13})`;x.beginPath();x.ellipse(px,py,r,r*srand(.55,.85),srand(3),0,7);x.fill();
    x.fillStyle='rgba(255,250,238,.20)';x.beginPath();x.ellipse(px-r*.3,py-r*.3,r*.42,r*.26,srand(3),0,7);x.fill();} // angular stones + top light
  for(let i=0;i<26;i++){x.fillStyle=`rgba(38,36,32,${srand(.14,.30)})`;x.beginPath();x.ellipse(srand(w),srand(h),srand(24,90),srand(10,36),srand(3),0,7);x.fill();} // oil / grime between tracks
  noise(x,w,h,2600,.05);},6,6);
const ballastMat=new THREE.MeshStandardMaterial({map:ballastTex,bumpMap:ballastTex,bumpScale:.02,roughness:1});
buildTrackInstances(trackInst.deck,ballastMat);
buildTrackInstances(trackInst.rail,new THREE.MeshStandardMaterial({color:0xd4dbe1,roughness:.16,metalness:.92,envMapIntensity:1.35}));
buildTrackInstances(trackInst.wire,darkMat);
buildTrackInstances(trackInst.sleeper,stdMat(0x55483c,.96));
buildTrackInstances(trackInst.pillar.filter(t=>{ // v64 + v68 anti-piercing
  if(!pillarClear(t.x,t.z))return false;
  if(t.x>-392&&t.x<-178&&t.z>258&&t.z<342)return false;
  if(t.x>238&&t.x<332&&t.z>-228&&t.z<-132)return false;
  for(const [a,b] of arcadeSegs)if(distToSegment(t.x,t.z,a[0],a[1],b[0],b[1]).dist<16)return false;
  const ei=expresswayInfo(t.x,t.z);
  if(ei.ramp.dist<7&&ei.ramp.height<7.5)return false; // pillar would stand in the ramp roadway
  return true;}),concreteMat,new THREE.CylinderGeometry(.5,.62,1,12),true);
buildTrackInstances(trackInst.gantry,steelMat);
buildTrackInstances(trackInst.signalPost,steelMat);
buildTrackInstances(trackInst.signalHead,darkMat);
buildTrackInstances(trackInst.signalGreen,new THREE.MeshBasicMaterial({color:0x2eff7a}),new THREE.SphereGeometry(.5,10,8));
buildTrackInstances(trackInst.signalRed,new THREE.MeshBasicMaterial({color:0x8f1d16}),new THREE.SphereGeometry(.5,10,8));
buildTrackInstances(trackInst.tunnelWall,stdMat(0x59636b,.92));
buildTrackInstances(trackInst.tunnelRoof,stdMat(0x394149,.95));
buildTrackInstances(trackInst.tunnelFloor,stdMat(0x2e3338,1));

// Stations: platforms, roofs, signs, entrances (culled by distance)
const stationRoofMat=stdMat(0x46525c,.55,.35);
const platformTex=clonedTex(groundTex,1,10);
const platformMat=new THREE.MeshStandardMaterial({map:platformTex,bumpMap:platformTex,bumpScale:.008,color:0xd8d2c2,roughness:.94});
const tactileMat=stdMat(0xd9b93a,.9);
for(const station of railStations){
  const line=station.line,g=station.group;
  g.position.set(station.x,0,station.z);g.rotation.y=station.angle;scene.add(g);
  const lineMat=new THREE.MeshStandardMaterial({color:line.color,roughness:.5,metalness:.18,emissive:line.color,emissiveIntensity:.10});
  for(const side of[-1,1]){
    const px=side*6.1;
    box(4.6,.55,56,platformMat,px,station.platformY-.28,0,g);
    box(.55,.08,54,tactileMat,side*4.25,station.platformY+.045,0,g,false); // v84 tactile paving inside the edge
    box(.30,.06,54,whiteMat,side*3.92,station.platformY+.04,0,g,false); // platform edge white line
    box(5.2,.22,48,stationRoofMat,px,station.platformY+3.55,0,g);
    box(5.25,.34,48,lineMat,px,station.platformY+3.32,0,g,false);
    for(const pz of[-21,-7,7,21]){
      cyl(.14,.17,3.55,steelMat,px+side*1.85,station.platformY+1.72,pz,g,8);
      box(2.3,.14,.55,stdMat(0x7a5a3a,.9),px+side*1.15,station.platformY+.48,pz+2.6,g,false);
      box(1.7,.10,.34,basicMat(0xfff4cf),px,station.platformY+3.38,pz,g,false);
    }
    const sign=new THREE.Mesh(planeGeo(7.5,1.8),
      new THREE.MeshBasicMaterial({map:signTexture(`${station.name}駅`,line.css),side:THREE.DoubleSide}));
    sign.position.set(px,station.platformY+2.55,0);sign.rotation.y=side>0?-Math.PI/2:Math.PI/2;g.add(sign);
    if(line.type==='subway'){
      box(.45,6.4,58,stdMat(0x707b84,.9),side*7.9,station.platformY+2.4,0,g,false);
      box(16.4,.5,58,stdMat(0x394149,.95),0,station.platformY+5.75,0,g,false);
    }
  }
  // v84 platform furniture: stop-position marker, departure board, clock
  for(const side of[-1,1]){
    cyl(.06,.06,2.2,steelMat,side*6.1,station.platformY+1.1,24,g,8);
    const stopSign=new THREE.Mesh(planeGeo(1.9,.85),
      new THREE.MeshBasicMaterial({map:signTexture('停車位置',line.css),side:THREE.DoubleSide}));
    stopSign.position.set(side*6.1,station.platformY+2.35,24);stopSign.rotation.y=side>0?-Math.PI/2:Math.PI/2;g.add(stopSign);
    box(.5,.07,7,tactileMat,side*4.25,station.platformY+.05,20.5,g,false); // queue guide
  }
  box(3.4,.85,.14,darkMat,station.side*6.1,station.platformY+2.95,-14,g,false);
  const depBoard=new THREE.Mesh(planeGeo(3.2,.68),
    new THREE.MeshBasicMaterial({map:signTexture(`${line.name} 発車案内`,line.css),side:THREE.DoubleSide}));
  depBoard.position.set(station.side*6.1,station.platformY+2.95,-14);depBoard.rotation.y=station.side>0?-Math.PI/2:Math.PI/2;g.add(depBoard);
  const clock=cyl(.42,.42,.09,whiteMat,-station.side*6.1,station.platformY+2.9,10,g,18);clock.rotation.z=Math.PI/2;
  box(.05,.30,.05,darkMat,-station.side*6.1+station.side*.06,station.platformY+3.02,10,g,false);
  // Stairs / escalator visual toward the entrance side + surface entrance
  const stair=box(3.4,.35,17,concreteMat,station.side*8.4,station.platformY/2,19,g);
  stair.rotation.x=station.platformY>0?.48:-.48;
  const entrance=new THREE.Group();
  entrance.position.copy(station.entrance);entrance.rotation.y=station.angle;scene.add(entrance);station.entranceGroup=entrance;
  box(6.4,3.4,5.2,stdMat(0xd9d2c2,.85),0,1.7,0,entrance);
  box(7.0,.45,5.8,lineMat,0,3.62,0,entrance);
  const door=new THREE.Mesh(planeGeo(3.6,2.7),glassMat);
  door.position.set(-station.side*3.23,1.45,0);door.rotation.y=station.side>0?-Math.PI/2:Math.PI/2;entrance.add(door);
  const eSign=new THREE.Mesh(planeGeo(5.2,1.5),
    new THREE.MeshBasicMaterial({map:signTexture(`${line.name} ${station.name}`,line.css),side:THREE.DoubleSide}));
  eSign.position.set(0,4.35,0);entrance.add(eSign);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.65,.07,8,28),
    new THREE.MeshBasicMaterial({color:line.color,transparent:true,opacity:.85}));
  ring.rotation.x=Math.PI/2;ring.position.set(station.entrance.x,.10,station.entrance.z);scene.add(ring);station.ring=ring;
  colliders.push({minX:station.entrance.x-3.2,maxX:station.entrance.x+3.2,minZ:station.entrance.z-2.8,maxZ:station.entrance.z+2.8});
}

// Trains: four cars, shaped body, bogies, pantographs and a real interior.
const trainBodyMat=new THREE.MeshPhysicalMaterial({color:0xd6dde3,roughness:.38,metalness:.34,clearcoat:.30,clearcoatRoughness:.34,envMapIntensity:.72});
const trainGlassMat=new THREE.MeshPhysicalMaterial({color:0x1d3a4d,roughness:.06,metalness:.05,clearcoat:.4,clearcoatRoughness:.1,transparent:true,opacity:.60,emissive:0xffdf9e,emissiveIntensity:0,envMapIntensity:.65,depthWrite:false}); // v84 clear side windows (was .86 opaque = 曇って見えない)
const trainInteriorMat=stdMat(0xb9b2a2,.92); // v79 darker: cream blew out to white inside
const trainEndMat=stdMat(0x66727c,.85,.15); // gangway/cab end walls read as structure, not white
const trainGlassClear=new THREE.MeshPhysicalMaterial({color:0xcfe6f2,roughness:.03,metalness:0,transparent:true,opacity:.10,envMapIntensity:.30,depthWrite:false}); // v84 windshield you can actually see through
const trainSeatMat=stdMat(0x315a8c,.96);
const _routeStripMats=new Map(); // v82 shared route-strip materials
const bogieMat=stdMat(0x22262b,.62,.55);
function makeTrainCar(line,isFront,isRear,carIndex=0){
  const g=new THREE.Group();scene.add(g);
  const stripeMat=new THREE.MeshPhysicalMaterial({color:line.color,roughness:.38,metalness:.22,clearcoat:.42,envMapIntensity:.65});
  const detail=[],glassParts=[],bodyParts=[];
  // floor, skirt, roof and end walls
  box(2.95,.28,19,bogieMat,0,.92,0,g);
  box(2.72,.55,18.4,darkMat,0,.58,0,g);
  const roof=box(2.82,.34,18.7,trainBodyMat,0,3.62,0,g);roof.scale.x=.96;
  box(2.35,.22,17.8,stdMat(0x9aa4ab,.55,.35),0,3.86,0,g,false);
  for(const end of[-1,1]){
    const outerEnd=(end>0&&isFront)||(end<0&&isRear);
    if(outerEnd){
      // v79 windshield opening: lower panel + header + pillars, clear
      // glass in the hole (the old solid wall behind the glass made the
      // cab view a white wall -- 「なにもみえない」).
      // v80 wide windshield: slim pillars, low sill, high header and no
      // centre pillar, so the cab eye sees track/station/scenery instead
      // of a pillar + dial close-up (「まだ見えない」).
      bodyParts.push(box(2.9,.72,.22,trainBodyMat,0,1.36,end*9.42,g)); // below window
      bodyParts.push(box(2.9,.34,.22,trainBodyMat,0,3.42,end*9.42,g)); // header
      for(const sx of[-1,1])bodyParts.push(box(.18,1.52,.22,trainBodyMat,sx*1.36,2.49,end*9.42,g));
      const shield=box(2.56,1.48,.05,trainGlassClear,0,2.49,end*9.46,g,false);
      shield.userData.windshield=true;glassParts.push(shield);
      const wiper=box(.03,.72,.03,darkMat,-1.02,2.40,end*9.52,g,false);wiper.rotation.z=.92;detail.push(wiper); // v84 parked at the edges
      const wiper2=box(.03,.72,.03,darkMat,1.02,2.40,end*9.52,g,false);wiper2.rotation.z=-.92;detail.push(wiper2);
    }else{
      // v79 gangway: open doorway between cars (the old solid end wall +
      // solid bellows made a 4-car train read as a single carriage and
      // the cab unreachable). Side panels + header + threshold only.
      for(const sx of[-1,1]){
        bodyParts.push(box(.86,2.55,.20,trainBodyMat,sx*1.02,2.28,end*9.42,g));
        // v79 interior face: dark panel + window so the gangway wall is
        // not a white slab (「車両移動も壁真っ白」)
        const inner=box(.80,2.42,.06,trainEndMat,sx*1.02,2.26,end*9.30,g,false);detail.push(inner);
        const win=box(.46,.92,.05,trainGlassMat,sx*1.02,2.62,end*9.26,g,false);glassParts.push(win);
        const frame=box(.10,2.30,.12,darkMat,sx*.62,2.22,end*9.34,g,false);detail.push(frame); // door frame
      }
      bodyParts.push(box(2.9,.62,.20,trainBodyMat,0,3.28,end*9.42,g));
      const headerIn=box(2.82,.54,.06,trainEndMat,0,3.28,end*9.30,g,false);detail.push(headerIn);
      const gSign=new THREE.Mesh(planeGeo(1.7,.38),
        new THREE.MeshBasicMaterial({map:signTexture(`${carIndex+1}号車 ⇄ ${carIndex+(end>0?0:2)}号車`,line.css),side:THREE.DoubleSide}));
      gSign.position.set(0,3.28,end*9.25);gSign.rotation.y=end>0?Math.PI:0;g.add(gSign);detail.push(gSign);
      box(1.24,.10,.34,stdMat(0xd8b62a,.8),0,1.08,end*9.42,g,false); // yellow threshold
      const gFloor=box(1.18,.07,1.65,stdMat(0x4c5258,.92),0,1.10,end*10.05,g,false);detail.push(gFloor);
      for(const sx of[-1,1]){const gp=box(.07,2.0,.10,stdMat(0xd8b62a,.5,.4),sx*.60,2.12,end*9.50,g,false);detail.push(gp);}
    }
    if(outerEnd){
      // sloped cab nose, destination display and lights
      const nose=box(2.78,1.15,.85,trainBodyMat,0,1.48,end*9.72,g);nose.rotation.x=end*-.18;
      // v82 front stripe, skirt and lamp housings
      const frontStripe=box(2.62,.30,.06,stripeMat,0,1.94,end*10.02,g,false);detail.push(frontStripe);
      const skirt=box(2.45,.55,.30,darkMat,0,.72,end*9.78,g,false);detail.push(skirt);
      for(const side of[-1,1]){
        const housing=box(.52,.34,.07,darkMat,side*.92,1.52,end*10.03,g,false);detail.push(housing);
        const cabWin=box(.05,.72,.95,trainGlassMat,side*1.49,2.62,end*8.85,g,false);glassParts.push(cabWin);
      }
      box(2.2,.52,.08,darkMat,0,3.18,end*9.58,g,false);
      const dest=new THREE.Mesh(planeGeo(1.9,.42),
        new THREE.MeshBasicMaterial({map:signTexture(line.name,line.css)}));
      dest.position.set(0,3.18,end*9.64);if(end<0)dest.rotation.y=Math.PI;g.add(dest);
      for(const side of[-1,1]){
        const head=new THREE.Mesh(cachedGeo('trainHeadlight',()=>new THREE.CylinderGeometry(.17,.17,.09,16)),
          basicMat(0xfff2bd));
        head.position.set(side*.92,1.52,end*10.02);head.rotation.x=Math.PI/2;g.add(head);
        const tail=new THREE.Mesh(cachedGeo('trainTaillight',()=>new THREE.CylinderGeometry(.11,.11,.09,14)),
          basicMat(0xff2b25));
        tail.position.set(side*1.18,1.18,end*10.0);tail.rotation.x=Math.PI/2;g.add(tail);
      }
    }
  }
  const doors=[],straps=[];
  const doorLampMat=new THREE.MeshBasicMaterial({color:0x554411}); // v82 lit while doors open
  for(const side of[-1,1]){
    const x=side*1.475;
    bodyParts.push(box(.10,.92,18.8,trainBodyMat,x,1.52,0,g)); // lower side panel
    bodyParts.push(box(.10,.48,18.8,trainBodyMat,x,3.34,0,g)); // cantrail
    bodyParts.push(box(.06,.34,18.8,stripeMat,side*1.51,1.94,0,g,false)); // line stripe
    // window band with pillars; gaps at three double doors per side
    const doorCenters=[-6.2,0,6.2];
    for(let z=-8.7;z<=8.7;z+=1.45){
      if(doorCenters.some(dc=>Math.abs(z-dc)<1.05))continue;
      glassParts.push(box(.055,1.02,1.18,trainGlassMat,x,2.62,z,g,false));
      box(.075,1.12,.13,trainBodyMat,x,2.62,z+.68,g,false);
    }
    for(const dc of doorCenters){
      for(const leaf of[-1,1]){
        const door=box(.09,2.05,.78,trainBodyMat,x,2.02,dc+leaf*.40,g,false);
        const doorGlass=box(.045,.78,.58,trainGlassMat,side*1.53,2.48,dc+leaf*.40,g,false);glassParts.push(doorGlass);
        door.userData={side,baseZ:dc+leaf*.40,leaf,glass:doorGlass,glassBaseZ:dc+leaf*.40};
        doors.push(door);
      }
      box(.07,.18,1.72,darkMat,x,3.12,dc,g,false);
      // v82 interior door lamp + route strip above each door
      const lampIn=box(.04,.09,1.25,doorLampMat,side*1.40,3.20,dc,g,false);detail.push(lampIn);
      if(!_routeStripMats.has(line.name))_routeStripMats.set(line.name,
        new THREE.MeshBasicMaterial({map:signTexture(line.name,line.css)}));
      const routeStrip=new THREE.Mesh(planeGeo(1.55,.30),_routeStripMats.get(line.name));
      routeStrip.position.set(side*1.41,3.34,dc);routeStrip.rotation.y=side>0?-Math.PI/2:Math.PI/2;
      g.add(routeStrip);detail.push(routeStrip);
    }
    // interior: bench seats, seat backs, straps, poles, adverts, ceiling lights
    // v85: in the front car the bench/rack stop short of the cab and no
    // straps/poles/priority seats sit in the cab zone -- the strap at
    // z=7.2 and pole at z=8.05 were right in the driver's face
    // (「見えにくい」, huge strap + pole filling the cab view).
    const benchLen=isFront?13.2:15.8,benchZ=isFront?-1.3:0;
    const seat=box(.52,.18,benchLen,trainSeatMat,side*1.08,1.42,benchZ,g,false);detail.push(seat);
    const back=box(.16,.72,benchLen,trainSeatMat,side*1.34,1.82,benchZ,g,false);detail.push(back);
    // v82 luggage rack + priority-seat ends
    const rack=box(.42,.04,benchLen,steelMat,side*1.16,3.02,benchZ,g,false);detail.push(rack);
    for(const ez of(isFront?[-7.35]:[-7.35,7.35])){
      const prio=box(.54,.20,1.05,stdMat(0xc25e3a,.96),side*1.08,1.44,ez,g,false);detail.push(prio);
      const prioBack=box(.17,.74,1.05,stdMat(0xc25e3a,.96),side*1.34,1.84,ez,g,false);detail.push(prioBack);
    }
    for(let z=-7.2;z<=(isFront?3.6:7.2);z+=1.8){ // v85 no straps/poles in the cab
      const strap=new THREE.Mesh(cachedGeo('strap',()=>new THREE.TorusGeometry(.11,.018,6,14)),whiteMat);
      strap.position.set(side*.72,2.72,z);strap.rotation.y=Math.PI/2;strap.userData.phase=z*.37+side;g.add(strap);detail.push(strap);straps.push(strap);
      const pole=cyl(.025,.025,2.15,steelMat,side*.72,2.12,z+.85,g,8);pole.castShadow=false;detail.push(pole);
    }
    for(let z=-6;z<=(isFront?2:6);z+=4){ // v85 no adverts over the cab
      const ad=new THREE.Mesh(planeGeo(1.55,.62),
        new THREE.MeshBasicMaterial({map:signTexture(choice(signWords),line.css)}));
      ad.position.set(side*1.40,3.08,z);ad.rotation.y=side>0?-Math.PI/2:Math.PI/2;g.add(ad);detail.push(ad);
    }
  }
  // Stainless fluting, side destination displays, door-pocket seams.
  for(const side of[-1,1]){
    for(let fy=1.18;fy<=1.82;fy+=.16){const flute=box(.035,.035,18.55,steelMat,side*1.535,fy,0,g,false);detail.push(flute);}
    const sideDest=new THREE.Mesh(planeGeo(2.5,.52),new THREE.MeshBasicMaterial({map:signTexture(line.name,line.css)}));
    sideDest.position.set(side*1.545,3.28,4.55);sideDest.rotation.y=side>0?Math.PI/2:-Math.PI/2;g.add(sideDest);detail.push(sideDest);
    for(const dc of[-6.2,0,6.2])for(const edge of[-.88,.88]){const seam=box(.04,2.12,.045,darkMat,side*1.54,2.02,dc+edge,g,false);detail.push(seam);}
    for(let sz=-8;sz<=(isFront?4:8);sz+=2){const divider=box(.58,.78,.07,trainSeatMat,side*1.08,1.72,sz,g,false);detail.push(divider);}
  }
  // Roof AC units, gangway bellows, couplers, underbody boxes, headlight glow.
  for(const az of[-5.6,0,5.6]){const ac=box(1.75,.42,3.4,steelMat,0,4.05,az,g,false);detail.push(ac);for(let i=-2;i<=2;i++){const vent=box(1.82,.06,.16,darkMat,0,4.28,az+i*.55,g,false);detail.push(vent);}}
  for(const end of[-1,1]){
    const outerB=(end>0&&isFront)||(end<0&&isRear);
    if(!outerB)for(let i=0;i<3;i++){ // v79 bellows as a frame, doorway stays open
      const bz=end*(9.56+i*.16),bw=1.34-i*.05;
      const top=box(bw*2,.34,.13,darkMat,0,3.32,bz,g,false);detail.push(top);
      for(const sx of[-1,1]){const sideB=box(.30,2.30,.13,darkMat,sx*bw,2.24,bz,g,false);detail.push(sideB);}
    }
    const coupler=box(.34,.30,1.05,steelMat,0,.92,end*10.02,g,false);detail.push(coupler);
    if((end>0&&isFront)||(end<0&&isRear))for(const side of[-1,1]){
      const glow=new THREE.Mesh(cachedGeo('trainGlow',()=>new THREE.CircleGeometry(.34,18)),new THREE.MeshBasicMaterial({color:0xfff0b0,transparent:true,opacity:.34,depthWrite:false}));
      glow.position.set(side*.92,1.52,end*10.10);if(end<0)glow.rotation.y=Math.PI;g.add(glow);detail.push(glow);
    }
  }
  for(const uz of[-4.2,-1.4,1.4,4.2]){const under=box(2.05,.52,2.15,bogieMat,0,.42,uz,g,false);detail.push(under);}
  const floorIn=box(2.72,.08,18.5,stdMat(0x8d9299,.92),0,1.10,0,g,false);detail.push(floorIn);
  const ceil=box(2.55,.10,18.2,trainInteriorMat,0,3.48,0,g,false);detail.push(ceil);
  for(let z=-7.5;z<=7.5;z+=3){
    const light=box(1.35,.06,1.9,basicMat(0xfff6d8),0,3.42,z,g,false);detail.push(light);
  }
  let cabSeatParts=null,cabNeedle=null,cabLever=null,cabBrakeLever=null;
  if(isFront){ // v79 cab: desk, mascon lever, speedometer, partition
    // v82 low, compact desk/panel: the v81 eye sat BEHIND the driver
    // seat, so its backrest/headrest filled the lower half of the
    // screen as a pale box (「電車の運転席 なんでこーなった？」).
    const desk=box(1.72,.36,.46,darkMat,.18,1.50,9.08,g,false);detail.push(desk);
    const panel=box(1.58,.28,.07,stdMat(0x2b333b,.5,.3),.18,1.88,9.22,g,false);panel.rotation.x=-.28;detail.push(panel);
    // v79 instrument cluster: speedometer + pressure gauge + lamps,
    // readable from the driver seat (「運転席もない」)
    for(const [dx,r] of[[.62,.105],[.28,.075],[-.02,.075]]){
      const dial=new THREE.Mesh(cachedGeo('cabDial'+r,()=>new THREE.CircleGeometry(r,20)),basicMat(0xf4f7fa));
      dial.position.set(dx,1.91,9.16);dial.rotation.y=Math.PI;dial.rotation.x=.28;g.add(dial);detail.push(dial);
      const needle=box(.015,r*1.5,.02,basicMat(0xc22e2e),dx,1.91,9.14,g,false);
      needle.rotation.z=-.8;needle.rotation.x=.28;detail.push(needle);if(dx>.5)cabNeedle=needle; // v82 live speedometer
    }
    for(let i=0;i<5;i++){
      const lamp=new THREE.Mesh(cachedGeo('cabLamp',()=>new THREE.CircleGeometry(.038,10)),
        basicMat([0x37d67a,0xffc93c,0xff5a4d,0x4db8ff,0x37d67a][i]));
      lamp.position.set(-.42+i*.13,1.76,9.15);lamp.rotation.y=Math.PI;lamp.rotation.x=.28;g.add(lamp);detail.push(lamp);
    }
    // v84 lever + knob as one pivoting group, so the handle visibly
    // travels with the notch (knobs used to float still: 操作感なし)
    const leverGroup=new THREE.Group();leverGroup.position.set(.34,1.66,8.90);g.add(leverGroup);
    box(.055,.40,.055,steelMat,0,.18,0,leverGroup,false);
    const knob=new THREE.Mesh(cachedGeo('cabKnob',()=>new THREE.SphereGeometry(.08,10,8)),darkMat);
    knob.position.set(0,.40,0);leverGroup.add(knob);detail.push(leverGroup);cabLever=leverGroup;
    const brakeGroup=new THREE.Group();brakeGroup.position.set(.92,1.66,8.92);g.add(brakeGroup);
    box(.045,.38,.045,steelMat,0,.17,0,brakeGroup,false);
    const brakeKnob=new THREE.Mesh(cachedGeo('cabKnob',()=>new THREE.SphereGeometry(.08,10,8)),basicMat(0xc22e2e));
    brakeKnob.position.set(0,.38,0);brakeGroup.add(brakeKnob);detail.push(brakeGroup);cabBrakeLever=brakeGroup;
    // driver seat (cushion, backrest, pedestal) at the right-hand desk;
    // hidden from the seated first-person eye so it cannot block the view
    const seatMat2=stdMat(0x274b73,.95);
    const cushion=box(.58,.16,.55,seatMat2,.62,1.52,8.02,g,false);detail.push(cushion);
    const backrest=box(.58,.85,.15,seatMat2,.62,2.02,7.72,g,false);backrest.rotation.x=.10;detail.push(backrest);
    const pedestal=box(.34,.42,.34,darkMat,.62,1.24,8.02,g,false);detail.push(pedestal);
    const headrest=box(.34,.22,.12,seatMat2,.62,2.58,7.68,g,false);detail.push(headrest);
    cabSeatParts=[cushion,backrest,pedestal,headrest];
    for(const sx of[-1,1]){const part=box(.58,2.45,.12,trainInteriorMat,sx*1.16,2.28,7.02,g,false);detail.push(part);}
    const partTop=box(2.9,.55,.12,trainInteriorMat,0,3.28,7.02,g,false);detail.push(partTop);
    const cabSign=new THREE.Mesh(planeGeo(1.5,.4),new THREE.MeshBasicMaterial({map:signTexture('運転室',line.css),side:THREE.DoubleSide}));
    cabSign.position.set(0,3.02,6.94);cabSign.rotation.y=Math.PI;g.add(cabSign);detail.push(cabSign);
  }
  // bogies and wheels
  const wheels=[];
  for(const bz of[-6.7,6.7]){
    box(2.15,.42,3.1,bogieMat,0,.48,bz,g);
    for(const side of[-1,1])for(const wz of[-1.05,1.05]){
      const wheel=new THREE.Mesh(cachedGeo('trainWheel',()=>new THREE.CylinderGeometry(.43,.43,.22,20)),bogieMat);
      wheel.position.set(side*.78,.43,bz+wz);wheel.rotation.z=Math.PI/2;wheel.castShadow=true;g.add(wheel);wheels.push(wheel);
      const hub=new THREE.Mesh(cachedGeo('trainHub',()=>new THREE.CylinderGeometry(.16,.16,.25,12)),steelMat);
      hub.position.copy(wheel.position);hub.rotation.z=Math.PI/2;g.add(hub);detail.push(hub);
    }
    box(1.7,.28,.5,steelMat,0,.78,bz,g,false);
  }
  // pantograph (not in subway)
  let pantograph=null;
  if(line.type!=='subway'){
    pantograph=new THREE.Group();pantograph.position.set(0,3.92,0);g.add(pantograph);
    for(const side of[-1,1]){
      const arm1=box(.07,.07,2.5,steelMat,side*.55,.42,0,pantograph,false);arm1.rotation.x=.62;
      const arm2=box(.07,.07,2.5,steelMat,side*.55,.42,0,pantograph,false);arm2.rotation.x=-.62;
    }
    box(1.75,.08,.42,darkMat,0,.92,0,pantograph,false);
    cyl(.09,.12,.28,darkMat,0,.08,0,pantograph,8);
  }
  // v79 hit proxies are panels, not one solid box: a solid box is
  // backface-culled from inside (shots from the cabin passed through
  // the train) and its end faces blocked the gangway line of fire.
  const proxyMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});proxyMat.colorWrite=false;
  const proxies=[];
  const addProxy=(w,h,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),proxyMat);
    m.position.set(x,y,z);m.castShadow=false;m.receiveShadow=false;g.add(m);
    markShootable(m,'train',{decalParent:g});proxies.push(m);return m;};
  addProxy(.20,2.86,19.1,-1.46,2.28,0);addProxy(.20,2.86,19.1,1.46,2.28,0);
  addProxy(2.98,.20,19.1,0,3.66,0);addProxy(2.98,.20,19.1,0,.92,0);
  if(isFront)addProxy(2.98,2.86,.20,0,2.28,9.52);
  if(isRear)addProxy(2.98,2.86,.20,0,2.28,-9.52);
  return {group:g,doors,wheels,detail,pantograph,straps,proxy:proxies[0],proxies,glassParts,bodyParts,stripeMat,glassBroken:0,cabSeatParts,cabNeedle,cabLever,cabBrakeLever,doorLampMat};
}
function makeTrain(line,startS,dir=1){
  const cars=[];
  for(let i=0;i<4;i++)cars.push(makeTrainCar(line,i===0,i===3,i));
  const train={line,cars,s:startS,dir,speed:0,accel:0,dwell:0,doorOpen:0,nextStation:null,station:null,sway:rand(10),health:650,maxHealth:650,stolen:false,playerDrive:false,notch:0}; // v79 bus-level toughness (was 900 with a .38 factor: shots barely registered)
  for(const car of cars)for(const px of car.proxies){px.userData.train=train;px.userData.trainCar=car;}
  // choose the next station ahead
  const ahead=line.stations.filter(st=>line.loop||(st.s-startS)*dir>4);
  const aheadDist=st=>line.loop?(((st.s-startS)*dir)%line.total+line.total)%line.total:Math.abs(st.s-startS);
  train.nextStation=ahead.length?ahead.reduce((best,st)=>aheadDist(st)<aheadDist(best)?st:best):line.stations[0];
  trains.push(train);return train;
}
for(const line of railLines){
  makeTrain(line,line.stations[0].s+55,1);
  if(line.loop||line.id==='eastwest'||line.id==='subwayNS')makeTrain(line,line.total*.55,-1);
}
function trainStationDistance(train){
  const st=train.nextStation;if(!st)return 999;
  if(train.line.loop)return (((st.s-train.s)*train.dir)%train.line.total+train.line.total)%train.line.total;
  return (st.s-train.s)*train.dir;
}
// v82 signed distance: negative once the station is behind the train,
// including on loop lines (where the plain distance wraps to ~total and
// the old pass check could miss the crossing entirely).
function trainStationSignedDistance(train){
  const st=train.nextStation;if(!st)return 999;
  let d=(st.s-train.s)*train.dir;
  if(train.line.loop){const total=train.line.total;d=((d%total)+total)%total;if(d>total/2)d-=total;}
  return d;
}
// v80 passenger service: complaints (passing a station, stopping off the
// mark, forgetting the doors, blocking a road crossing), praise/bonus for
// a good stop, conductor announcements that calm complaints, emergency
// button, and delay-recovery bonuses. Rating/complaints persist in save.
function trainServiceKinds(train,station){
  if(train.serviceStation!==station){train.serviceStation=station;train.serviceKinds=new Set();}
  return train.serviceKinds;
}
function trainComplaint(train,kind,station,err=0){
  if(!station)return false;
  const kinds=trainServiceKinds(train,station);
  if(kinds.has(kind))return false;
  kinds.add(kind);
  const conf={
    pass:{penalty:3000,rating:12,line:`えっ、${station.name}駅を通過した！降りるのに！`,msg:`${station.name}駅を通過してしまった`},
    offset:{penalty:Math.min(3000,1200+Math.round(err)*120),rating:6,line:`停車位置がずれてるよ、ホームから遠い…`,msg:`${station.name}駅の停車位置ずれ（誤差${err.toFixed(1)}m）`},
    door:{penalty:1800,rating:8,line:`ドア開いてないよ！降りられない！`,msg:`${station.name}駅でドアを開けずに発車`},
    crossing:{penalty:1500,rating:5,line:`踏切の上で止まってる…車が通れないよ`,msg:'踏切（道路交差）の上で停車'},
    emergency:{penalty:1000,rating:5,line:`非常ボタンで急停車？びっくりした…`,msg:'理由のない非常ボタン急停車'},
  }[kind]||{penalty:1000,rating:5,line:'クレームです！',msg:'クレーム'};
  const paid=Math.min(player.money,conf.penalty);player.money-=paid;
  player.trainRating=clamp((player.trainRating??100)-conf.rating,0,100);
  player.trainComplaints=(player.trainComplaints||0)+1;
  train.delayDebt=(train.delayDebt||0)+conf.rating;
  train.lastComplaintAt=performance.now()/1000;train.lastPenalty=paid;train.complaintCalmed=false;
  message(`乗客クレーム：${conf.msg}　-¥${paid.toLocaleString('ja-JP')}　評価${player.trainRating}`,4);
  showSubtitle(`乗客「${conf.line}」`,3.2);
  voiceAt(player.pos,{female:Math.random()<.5,pitch:rand(280,380),dur:1.1,vol:.09,excited:true,maxDist:26});
  beep(196,.22,'sawtooth',.06,-60);setTimeout(()=>beep(147,.28,'sawtooth',.055,-40),180);
  if(train.passengers)for(const v of train.passengers){if(!v.dead&&v!==train.driver){v.panic=Math.max(v.panic,1.6);v.crouch=Math.max(v.crouch,.5);}}
  saveProgress();
  return true;
}
function trainPraise(train,station,err){
  if(!station)return false;
  const kinds=trainServiceKinds(train,station);
  if(kinds.has('praise')||kinds.has('pass'))return false;
  kinds.add('praise');
  const perfect=err<=2.5;
  let bonus=perfect?800:300;
  let recovered=false;
  if((train.delayDebt||0)>0){bonus+=600;recovered=true;train.delayDebt=0;} // delay-recovery bonus
  if(train.departAt&&train.sectionPar&&performance.now()/1000-train.departAt<train.sectionPar)bonus+=300; // fast section
  player.trainRating=clamp((player.trainRating??100)+(perfect?4:2)+(recovered?3:0),0,100);
  player.trainPraise=(player.trainPraise||0)+1;
  addCombo(recovered?'遅延回復！':perfect?'ぴったり停車！':'停車成功',bonus);
  message(`${station.name}駅 ${perfect?'ぴったり停車':`停車成功（誤差${err.toFixed(1)}m）`}${recovered?'・遅延回復ボーナス':''}　評価${player.trainRating}。「調べる」/ドアボタンでドアを開ける`,3.6);
  showSubtitle(perfect?'乗客「ぴったり止まった、運転うまいね」':'乗客「ありがとう、降ります」',2.6);
  voiceAt(player.pos,{female:true,pitch:rand(300,360),dur:.9,vol:.06,maxDist:24});
  beep(784,.16,'sine',.055);setTimeout(()=>beep(1047,.18,'sine',.05),150);
  saveProgress();
  return true;
}
// v82 opening the doors near a station judges the stop position
// (praise within 5m, offset complaint beyond) and marks the station
// served, so departing afterwards is not also a pass complaint.
// Returns true when a praise/complaint message was shown.
function judgeTrainDoorOpen(train){
  const err=Math.abs(trainStationSignedDistance(train));
  if(err>=25)return false;
  train.dwell=Math.max(train.dwell,10);train.station=train.nextStation;
  train.stoppedStation=train.nextStation;train.stationServed=true;train.stopJudged=true;
  return err<=5?trainPraise(train,train.nextStation,err)
    :trainComplaint(train,'offset',train.nextStation,err);
}
function advanceTrainNextStation(train){
  const line=train.line,idx=line.stations.indexOf(train.nextStation);
  if(!line.loop&&(idx===0&&train.dir<0||idx===line.stations.length-1&&train.dir>0))train.dir*=-1;
  const ni=line.loop?((idx+train.dir)%line.stations.length+line.stations.length)%line.stations.length:idx+train.dir;
  train.nextStation=line.stations[clamp(ni,0,line.stations.length-1)];
  train.station=null;train.approachAnnounced=false;train.stopJudged=false;
  train.doorOpened=false;train.serviceStation=null;train.serviceKinds=null;
  train.prevStationDist=null;train.stoppedStation=null;train.stationServed=false;
  train.departAt=performance.now()/1000;
  train.sectionPar=Math.max(8,Math.abs(trainStationDistance(train))/11.5);
  return train.nextStation;
}
// v84 real-EMU notch curves (m/s^2). Old linear notch*.34 brake hit
// -1.7 at B5 (far too harsh) while B1 was too weak to trim a stop.
const TRAIN_POWER=[0,.30,.50,.70,.90,1.08];
const TRAIN_BRAKE=[0,.22,.40,.58,.78,1.00];
// v85 block working + collision (「前の電車貫通」): trains on the same
// line and direction share a track (lateral offset follows dir), so a
// follower must keep a braking-distance gap to the train ahead and can
// never pass through it. Opposing trains use the other track and pass
// normally. Half-length 40.6m = front face at dir*40.1 + margin.
function trainLeaderGap(train){
  let best=null,bestGap=1e9;
  for(const other of trains){
    if(other===train||other.line!==train.line||other.dir!==train.dir)continue;
    let d=(other.s-train.s)*train.dir;
    if(train.line.loop){const total=train.line.total;d=((d%total)+total)%total;if(d>total/2)d-=total;}
    const gap=d-81.2;
    if(gap>-90&&gap<bestGap){bestGap=gap;best=other;}
  }
  return best?{gap:bestGap,leader:best}:null;
}
function updateTrain(train,dt,now){
  const line=train.line;
  const tMax=train.maxHealth||650;
  if(!train.wrecked&&train.health<tMax&&player.train!==train){train.health=Math.min(tMax,train.health+dt*2.2); // depot repair over time (never a wreck)
    if(train.health>=tMax)restoreTrainVisual(train);}
  if(train.health<tMax*.5&&Math.random()<dt*8&&train.cars[0])puff(train.cars[0].group.position.clone().add(new THREE.Vector3(rand(-1,1),3.4,rand(-4,4))),train.health<tMax*.25?0xff7a18:0x333333,2,1.3); // v79 smoke -> fire
  if(!train.wrecked&&train.stolen&&player.train!==train&&train.cars[0]&&train.cars[0].group.position.distanceTo(player.pos)>280){
    train.stolen=false;train.playerDrive=false;train.notch=0; // v79 abandoned: back into service (like the bus)
  }
  const trainDriverDown=!!(train.driver&&(train.driver.dead||train.driver.panic>0))&&!train.playerDrive; // v81
  if(train.dwell>0){
    if(train.wrecked){ // v84 wrecked train never departs; doors open for escape
      train.dwell=Math.max(train.dwell,6);train.speed=0;train.accel=0;train.notch=0;
      train.doorOpen=clamp(train.doorOpen+dt*3.6,0,1);
    }else if(trainDriverDown){ // v81 driver down at a station: stays put, doors open, no departure announcement
      train.dwell=Math.max(train.dwell,6);train.speed=0;train.accel=0;
      train.doorOpen=clamp(train.doorOpen+dt*3.6,0,1);
    }else
    // v79: a stolen train never departs on its own -- doors stay open
    // while you are in the cabin or have stepped off nearby.
    if(train.stolen){train.dwell=Math.max(train.dwell,6);train.doorOpen=clamp(train.doorOpen+dt*3.6,0,1);}
    // v82: a player-driven train never auto-departs / auto-advances the
    // next station while the doors are open (that silently skipped the
    // station service judgement, so passing later drew no complaint).
    if(train.playerDrive&&player.train===train){
      train.dwell=Math.max(train.dwell,6);train.speed=0;train.accel=0;
      train.doorOpen=clamp(train.doorOpen+dt*3.6,0,1);
    }else{
    train.dwell-=dt;train.speed=0;train.accel=0;
    if(train.dwell<3&&!train.doorWarned){train.doorWarned=true;if(player.train===train||player.station===train.station){message('ドアが閉まります',1.6);beep(988,.12,'sine',.045);setTimeout(()=>beep(988,.12,'sine',.045),220);showSubtitle('駅放送「ドアが閉まります」',1.9);voiceAt(player.pos,{female:true,pitch:232,dur:1.0,vol:.04,maxDist:30});}}
    train.doorOpen=clamp(train.doorOpen+(train.dwell<3?-dt*1.5:dt*3.6),0,1); // v72 doors open fast so boarding starts at once
    // If the player is on this platform, hold the train a while so boarding is easy (capped).
    if(typeof player!=='undefined'&&player.station===train.station&&player.queuedBoard!==train&&train.dwell<7&&(train.holdForPlayer||0)<16){train.dwell=7;train.holdForPlayer=(train.holdForPlayer||0)+dt;train.doorWarned=false;} // v72 shorter hold; reservation boards instantly anyway
    }
    if(train.dwell<=0&&!train.wrecked&&!(train.playerDrive&&player.train===train)){
      advanceTrainNextStation(train);
      if(player.train===train)message(`${line.name}：次は ${train.nextStation.name}駅`,3);
    }
  }else{
    if(!(train.playerDrive&&train.speed<.4))train.doorOpen=clamp(train.doorOpen-dt*2.2,0,1); // v80 doors stay open anywhere stopped
    const signedDist=trainStationDistance(train);
    const dist=Math.max(0,signedDist);
    if(player.train===train&&dist<170&&dist>40&&!train.approachAnnounced&&!train.wrecked&&!(train.driver&&(train.driver.dead||train.driver.panic>0))&&!train.stolen){ // v81/v84 no announcements without a driver / when wrecked
      train.approachAnnounced=true;message(`まもなく ${train.nextStation.name}駅です`,2.6);beep(659,.14,'sine',.04);setTimeout(()=>beep(880,.16,'sine',.04),180);showSubtitle(`車内放送「まもなく、${train.nextStation.name}駅です」`,2.8);voiceAt(player.pos,{female:true,pitch:225,dur:1.5,vol:.045,maxDist:30});noiseAt(player.pos,.7,.02,3200,30,.1,'bandpass');}
    const maxSpeed=(line.type==='subway'?13.5:16.5)*clamp(.45+.55*clamp(train.health/(train.maxHealth||650),0,1),.45,1); // damaged trains slow down
    let desiredAccel;
    const drag=.025+train.speed*.0045; // v84 rolling/air resistance in coast
    if(train.playerDrive&&player.train===train){
      // v84 mascon: notch -5..-1 brake, 0 coast, 1..5 power, real curves.
      // Power fades with speed; B1 is gentle enough to trim a stop.
      const notch=train.notch||0;
      if(train.emergencyStop)desiredAccel=-1.35;
      else if(notch>0)desiredAccel=TRAIN_POWER[notch]*(1-clamp(train.speed/(maxSpeed*1.55),0,.72))-drag;
      else if(notch<0)desiredAccel=-Math.max(TRAIN_BRAKE[-notch],train.speed<.4?.38:0);
      else desiredAccel=-drag;
      if(train.speed>maxSpeed)desiredAccel=Math.min(desiredAccel,-.35);
    }else if(train.stolen&&player.train!==train){
      desiredAccel=-1.15; // v79 your stolen train waits, never auto-drives away
    }else if(train.driver&&(train.driver.dead||train.driver.panic>0)){
      desiredAccel=-1.25; // v79 driver down/threatened: emergency brake
    }else{
      const brakeTarget=Math.sqrt(Math.max(0,2*.72*dist))+0.5; // v84 service-brake profile
      let target=Math.min(maxSpeed,brakeTarget);if(dist<40)target=Math.min(target,Math.max(1.15,dist*.42+.8));
      desiredAccel=clamp((target-train.speed)*1.1,-1.0,.88);
    }
    if(train.emergencyStop)desiredAccel=Math.min(desiredAccel,-1.35);
    if(train.wrecked){desiredAccel=-1.35;train.notch=0;} // v84 wrecked: emergency brake to a stand, mascon does nothing
    // v85 ATS-style block limit: approach the train ahead no faster
    // than a service-brake profile to a stop 7m behind it.
    const block=trainLeaderGap(train);
    train.blockGap=block?block.gap:null;
    if(block&&block.gap<300){
      const blockTarget=Math.sqrt(Math.max(0,2*.50*Math.max(0,block.gap-7)));
      if(train.speed>blockTarget)
        desiredAccel=Math.min(desiredAccel,clamp((blockTarget-train.speed)*1.5,-1.35,.1));
      if(player.train===train&&train.playerDrive&&block.gap<130&&train.speed>2
        &&now>(train.blockWarnCd||0)){
        train.blockWarnCd=now+6;
        message(`前方に電車！あと${Math.max(0,Math.round(block.gap))}m。ブレーキで止まって`,3);
        beep(1047,.14,'square',.05);setTimeout(()=>beep(1047,.14,'square',.05),200);
      }
    }
    // v84 jerk limit: acceleration itself ramps, so power/brake bite
    // progressively instead of snapping (ブレーキがおかしい / 操作感).
    const jerk=train.emergencyStop?3.2:desiredAccel<train.accel?1.7:1.25;
    train.accel+=clamp(desiredAccel-train.accel,-jerk*dt,jerk*dt);
    train.speed=Math.max(0,train.speed+train.accel*dt);
    if(train.speed<.06&&((train.notch||0)<0||train.emergencyStop||train.dwell>0)){train.speed=0;train.accel=Math.min(train.accel,0);} // brake holds at a stand
    if(train.emergencyStop&&train.speed<.12){
      train.speed=0;train.accel=0;train.notch=0;train.emergencyStop=false;
      if(player.train===train){message('非常ブレーキで停車した。どこでも「降りる」/ドアボタンでドアを開けられる',3.4);beep(392,.16,'sine',.055);}
    }
    const beforeSigned=trainStationSignedDistance(train); // v82
    const speedBeforeMove=train.speed;
    train.s+=train.dir*train.speed*dt;
    if(line.loop)train.s=((train.s%line.total)+line.total)%line.total;
    else train.s=clamp(train.s,0,line.total);
    // v85 hard collision stop: never overlap the train ahead. A fast
    // arrival is a rear-end crash (damage both, passengers panic);
    // a slow one just buffers up and stops.
    {const hit=trainLeaderGap(train);
     if(hit&&hit.gap<1.0){
       train.s-=train.dir*(1.0-hit.gap);
       if(line.loop)train.s=((train.s%line.total)+line.total)%line.total;
       else train.s=clamp(train.s,0,line.total);
       if(speedBeforeMove>1.2&&now>(train.crashCd||0)){
         train.crashCd=now+4;
         const impact=speedBeforeMove;
         const pt=pointAtDistance(line,train.s+train.dir*40);
         const hitPos=new THREE.Vector3(pt.x,line.y+1.8,pt.z);
         damageTrain(train,34+impact*20,hitPos,'crash');
         damageTrain(hit.leader,22+impact*13,hitPos,'crash');
         noiseBurst(.5,.34,240);beep(98,.5,'sawtooth',.11,-40);
         if(player.train===train||player.train===hit.leader){
           shake=Math.min(1,shake+.5);
           message('前の電車に追突した！非常ブレーキで停車',3.6);
           showSubtitle('乗客「きゃあ！ぶつかった！」',2.6);
         }
       }
       train.speed=0;train.accel=0;if((train.notch||0)>0)train.notch=0;
     }}
    // v82 passenger service judgement, rebuilt on the SIGNED distance.
    // v80/v81 compared the wrapped/unsigned distance with a stale
    // prevStationDist (only updated in one branch, reset by the dwell
    // auto-advance), so a station could be passed with no complaint --
    // and the follow-up message overwrote the complaint message in the
    // same frame anyway (「クレームない すぎてんのに」).
    if(train.playerDrive&&player.train===train){
      const afterSigned=trainStationSignedDistance(train);
      const station=train.nextStation;
      if(train.speed<.25&&Math.abs(afterSigned)<9){
        train.stoppedStation=station;
        if(!train.stopJudged){
          train.stopJudged=true;
          const err=Math.abs(afterSigned);
          if(err<=5)trainPraise(train,station,err);
          else trainComplaint(train,'offset',station,err);
        }
      }
      if(Math.abs(afterSigned)>14&&train.stoppedStation!==station)train.stopJudged=false;
      const crossed=beforeSigned>0&&afterSigned<=0;
      const alreadyBehind=afterSigned<-3&&afterSigned>-120;
      if(crossed||alreadyBehind){
        if(train.stoppedStation===station||train.stationServed){
          // stopped here: once actually departing, leaving without
          // opening the doors = complaint, then advance to next station
          if(train.speed>=1.2){
            if(!train.doorOpened)trainComplaint(train,'door',station);
            advanceTrainNextStation(train);
            message(`発車：次は ${train.nextStation.name}駅`,2.8);
          }
        }else if(train.speed>=1.2||afterSigned<-3){
          trainComplaint(train,'pass',station);
          advanceTrainNextStation(train);
          // keep the complaint visible: do not overwrite it this frame
          setTimeout(()=>{if(player.train===train)message(`次は ${train.nextStation.name}駅。止まってドアを開けると評価が戻る`,3.2);},2600);
        }
      }
      train.prevStationDist=afterSigned;
    }
    // v80: stopped over a road crossing (踏切) for a while = complaint.
    if(train.speed>3)train.hasMoved=true;
    if(train.playerDrive&&player.train===train&&train.hasMoved&&train.speed<.3&&line.type!=='subway'&&Math.abs(trainStationSignedDistance(train))>16){
      const cp=pointAtDistance(line,train.s);
      const overRoad=ROADS.some(r=>Math.abs(cp.x-r)<12||Math.abs(cp.z-r)<12);
      if(overRoad){train.crossingStopT=(train.crossingStopT||0)+dt;
        if(train.crossingStopT>5&&!train.crossingComplained){train.crossingComplained=true;
          trainComplaint(train,'crossing',train.nextStation);}}
      else{train.crossingStopT=0;train.crossingComplained=false;}
    }else{train.crossingStopT=0;if(train.speed>2)train.crossingComplained=false;}
    if(!train.wrecked&&!(train.playerDrive&&player.train===train)&&!(train.driver&&(train.driver.dead||train.driver.panic>0))&&!train.stolen&&dist<2.4&&train.speed<2.2){ // v72 arrival snap; v81/v84 not for driver-down/stolen/wrecked trains
      train.s=train.nextStation.s;train.speed=0;train.accel=0;train.dwell=player.train===train?16:(player.queuedBoard===train?8:14);train.holdForPlayer=0; // v72 shorter dwells, esp. intermediate stops of a reserved train
      train.station=train.nextStation;train.doorWarned=false;train.approachAnnounced=false;
      if(player.queuedBoard===train&&(player.station===train.station||Math.hypot(player.pos.x-train.station.x,player.pos.z-train.station.z)<60)){player.queuedBoard=null;player.station=train.station;boardTrain(train);}
      else if(player.train===train||player.station===train.station){
        message(player.station===train.station?`${line.name} ${train.station.name}駅に到着。「電車に乗る」ボタンで乗車`:`${line.name} ${train.station.name}駅に到着`,3.6);
        beep(784,.16,'sine',.055);setTimeout(()=>beep(1047,.2,'sine',.05),170);
      }
    }
  }
  // v82 door chime on open/close + brake squeal while braking hard
  if(player.train===train){
    const wasOpen=(train.prevDoorOpen||0)>.5,isOpen=train.doorOpen>.5;
    if(isOpen&&!wasOpen){beep(880,.14,'sine',.05);setTimeout(()=>beep(1175,.18,'sine',.045),160);}
    if(!isOpen&&wasOpen){beep(1175,.12,'sine',.045);setTimeout(()=>beep(880,.16,'sine',.04),150);}
    train.soundCd=(train.soundCd||0)-dt;
    if(train.playerDrive&&(train.notch||0)<=-3&&train.speed>4&&train.soundCd<=0){
      train.soundCd=.9;noiseBurst(.35,.028,3400); // brake squeal
    }
    if(train.playerDrive&&(train.notch||0)>=2&&train.speed>1.5&&train.speed<14&&train.soundCd<=0){
      train.soundCd=1.1;beep(180+train.speed*22,.5,'sawtooth',.016,120); // motor rise
    }
    // v84 rail-joint clicks every ~25m: speed you can hear
    train.jointAcc=(train.jointAcc||0)+train.speed*dt;
    if(train.jointAcc>25){train.jointAcc=0;
      if(train.speed>2.5){noiseBurst(.045,.030,620);setTimeout(()=>noiseBurst(.045,.026,540),95);}}
  }
  train.prevDoorOpen=train.doorOpen;
  // Place cars along the path (curves, lateral double-track offset, sway/lean)
  train.cars.forEach((car,i)=>{
    const carS=train.s+train.dir*(30.6-i*20.4);
    const pt=pointAtDistance(line,carS);
    const lateral=train.dir>0?2.25:-2.25;
    const sway=Math.sin(now*2.1+train.sway+i)*.018*clamp(train.speed/18,0,1);
    car.group.position.set(pt.x+pt.nx*lateral,line.y+sway,pt.z+pt.nz*lateral);
    car.group.rotation.y=pt.angle+(train.dir<0?Math.PI:0);
    const curvePt=pointAtDistance(line,carS+train.dir*14); // v84 cant into curves
    let curveDiff=curvePt.angle-pt.angle;while(curveDiff>Math.PI)curveDiff-=Math.PI*2;while(curveDiff<-Math.PI)curveDiff+=Math.PI*2;
    car.group.rotation.z=Math.sin(now*1.7+train.sway+i*1.3)*.006*clamp(train.speed/16,0,1)
      +clamp(curveDiff*train.dir*2.0,-.045,.045)*clamp(train.speed/16,0,1);
    car.group.rotation.x=clamp(-train.accel*.006,-.012,.012);
    for(const wheel of car.wheels)wheel.rotation.x+=train.speed*dt/.43;
    for(const door of car.doors){
      const open=train.doorOpen*.62;
      door.position.z=door.userData.baseZ+door.userData.leaf*open;if(door.userData.glass)door.userData.glass.position.z=door.userData.glassBaseZ+door.userData.leaf*open;
    }
    const near=car.group.position.distanceToSquared(player.pos)<62500||player.train===train;
    car.group.visible=near;
    const showDetail=player.train===train||car.group.position.distanceToSquared(player.pos)<3600;
    for(const d of car.detail)d.visible=showDetail;
    // v82 seated first-person eye is in front of the seat back; hide the
    // seat itself so no pale box can fill the lower screen.
    if(car.cabSeatParts&&player.train===train&&player.trainCab&&player.view==='first')
      for(const d of car.cabSeatParts)d.visible=false;
    // v82 live cab instruments + door lamps
    if(car.doorLampMat)car.doorLampMat.color.setHex(train.doorOpen>.25?0xffc93c:0x554411);
    if(car.cabNeedle)car.cabNeedle.rotation.z=lerp(car.cabNeedle.rotation.z,.9-1.8*clamp(train.speed/18,0,1),1-Math.exp(-8*dt));
    if(car.cabLever)car.cabLever.rotation.x=lerp(car.cabLever.rotation.x,-.14+Math.max(0,train.notch||0)*.14,1-Math.exp(-10*dt)); // v84 push forward = power
    if(car.cabBrakeLever)car.cabBrakeLever.rotation.x=lerp(car.cabBrakeLever.rotation.x,.14-Math.max(0,-(train.notch||0))*.14,1-Math.exp(-10*dt)); // pull back = brake
    if(showDetail&&car.straps)for(const strap of car.straps)strap.rotation.x=clamp(-train.accel*.16,-.24,.24)+Math.sin(now*2.3+train.sway+strap.userData.phase)*.045*clamp(train.speed/18,0,1);
  });
}
function updateTrains(dt,now){
  for(const train of trains)updateTrain(train,dt,now);
  for(const station of railStations){
    const near=station.group.position.distanceToSquared(player.pos)<40000||player.station===station;
    station.group.visible=near;
    if(station.entranceGroup)station.entranceGroup.visible=station.entrance.distanceToSquared(player.pos)<40000;
    if(station.ring){station.ring.visible=station.entrance.distanceToSquared(player.pos)<14400;station.ring.rotation.z+=dt*1.4;const sc=1+Math.sin(now*3.2)*.14;station.ring.scale.set(sc,sc,sc);}
    // Guidance when approaching a station entrance on foot.
    if(typeof started!=='undefined'&&started&&player.mode==='walk'&&!player.station&&player.insideShop<0&&!player.insideHome){
      const dEntrance=Math.hypot(player.pos.x-station.entrance.x,player.pos.z-station.entrance.z);
      if(dEntrance<30&&now>(station.guideCd||0)){
        station.guideCd=now+20;
        const stopped=stoppedTrainAt(station),info=nextTrainInfo(station);
        message(stopped?`${station.line.name} ${station.name}駅：電車が停車中。入口で「調べる」か「乗る」でホームへ、ホームで「乗る」で乗車`
          :`${station.line.name} ${station.name}駅：入口で「調べる」か「乗る」でホームへ。次の電車まで${trainEtaText(station)}`,4.2);
        beep(880,.09,'sine',.035);
      }
    }
  }
}
function nearestStationEntrance(maxDist=16){
  let best=null,bd=maxDist;
  for(const st of railStations){
    const d=Math.hypot(player.pos.x-st.entrance.x,player.pos.z-st.entrance.z);
    if(d<bd&&Math.abs(player.pos.y)<3){bd=d;best=st;}
  }
  return best;
}
function stoppedTrainAt(station){
  return trains.find(t=>!t.wrecked&&t.station===station&&t.dwell>0)||null; // v84 wreck is not boardable
}
function arrivingTrainAt(station,maxDist=55){
  const info=nextTrainInfo(station);
  if(!info||info.train.station===station)return null;
  return info.dist<=maxDist?info.train:null;
}
function trainRouteToStation(train,station){
  const line=train.line;
  if(train.station===station&&train.dwell>0)return{dist:0,eta:0,stops:0};
  if(line.loop){
    const dist=(((station.s-train.s)*train.dir)%line.total+line.total)%line.total;
    // count intermediate stops along travel direction
    let stops=0;for(const st of line.stations){const d=(((st.s-train.s)*train.dir)%line.total+line.total)%line.total;if(d>4&&d<dist-4)stops++;}
    const dwell=train.dwell>0?train.dwell:0;
    return{dist,eta:dwell*.7+dist/13+9*clamp(1-(train.speed||0)/16,0,1)+stops*13,stops}; // v72 ETA simulated against the approach profile
  }
  const direct=(station.s-train.s)*train.dir;
  let dist,stops=0;
  if(direct>=-2){dist=Math.max(0,direct);
    for(const st of line.stations){const d=(st.s-train.s)*train.dir;if(d>4&&d<dist-4)stops++;}
  }else{
    // passed the station: ride to the terminus, reverse, come back
    const term=train.dir>0?line.stations[line.stations.length-1]:line.stations[0];
    const toTerm=Math.abs(term.s-train.s),back=Math.abs(station.s-term.s);
    dist=toTerm+back;
    for(const st of line.stations){const d1=(st.s-train.s)*train.dir;if(d1>4)stops++;}
    for(const st of line.stations){const d2=(st.s-term.s)*(-train.dir);if(d2>4&&d2<back-4)stops++;}
    stops+=1; // terminus reversal dwell
  }
  const dwell=train.dwell>0?train.dwell:0;
  return{dist,eta:dwell*.7+dist/13+9*clamp(1-(train.speed||0)/16,0,1)+stops*13,stops};
}
function nextTrainInfo(station){
  let best=null,bestEta=1e9,bestDist=0;
  for(const train of trains){
    if(train.line!==station.line||train.wrecked)continue; // v84 wrecked train is out of service
    const r=trainRouteToStation(train,station);
    if(r.eta<bestEta){bestEta=r.eta;best=train;bestDist=r.dist;}
  }
  return best?{train:best,dist:bestDist,eta:Math.max(0,bestEta)}:null;
}
function trainEtaText(station){
  const info=nextTrainInfo(station);if(!info)return'約40秒';
  const sec=Math.max(2,Math.round(info.eta));
  return sec>=75?`約${Math.floor(sec/60)}分${String(sec%60).padStart(2,'0')}秒`:`約${sec}秒`;
}

// Cars: shaped bodies, glasshouse, lights, wheels and interiors with distance LOD.
const cars=[];
// v63: per-type performance. accel/brake in m/s^2, top/cruise/rev in m/s.
// Sports is the fastest car in the game (and is the player's own car);
// police are quick enough to pursue but cannot match it. Kei/van/truck/
// bus/limousine are clearly slower, so the difference is felt when driving.
const CAR_PERF={
  sports:{accel:10,top:36,brake:16,steer:1.08,cruise:13.2,rev:10},
  muscle:{accel:9,top:33.5,brake:13,steer:.90,cruise:12.4,rev:9},
  convertible:{accel:8.6,top:32,brake:14.5,steer:1.03,cruise:12,rev:9},
  police:{accel:8.4,top:31.5,brake:15,steer:1.0,cruise:12.2,rev:9},
  taxi:{accel:7.4,top:29.5,brake:13,steer:.97,cruise:11.6,rev:8.5},
  sedan:{accel:7,top:28.5,brake:13,steer:.95,cruise:11.2,rev:8.5},
  hatch:{accel:6.4,top:26.5,brake:12.5,steer:.98,cruise:10.6,rev:8},
  suv:{accel:6.2,top:26,brake:11.5,steer:.86,cruise:10.4,rev:8},
  limousine:{accel:5.8,top:25.5,brake:10,steer:.74,cruise:10,rev:7},
  pickup:{accel:5.6,top:24.5,brake:10.5,steer:.82,cruise:9.8,rev:7.5},
  kei:{accel:4.9,top:23,brake:11.5,steer:1.0,cruise:9.2,rev:7},
  van:{accel:5,top:22.5,brake:9.5,steer:.78,cruise:9.4,rev:7},
  truck:{accel:4,top:20.5,brake:8.5,steer:.68,cruise:8.8,rev:6},
  bus:{accel:3.2,top:18,brake:7,steer:.52,cruise:8.2,rev:5.5},
};
const CAR_LABELS={sports:'スポーツカー',muscle:'マッスルカー',convertible:'オープンカー',police:'パトカー',taxi:'タクシー',sedan:'セダン',hatch:'ハッチバック',suv:'SUV',limousine:'リムジン',pickup:'ピックアップ',kei:'軽自動車',van:'バン',truck:'トラック',bus:'バス'};
const carColors=[0xd8dadc,0x23272b,0x8e2f32,0x33566e,0xb9b3a4,0x4a5a52,0x5d6470,0xe8e8e6,0x3c4652,0x7a4a35,0x2e3a4a,0x9aa0a3];
const carPaintTex=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#f4f4f4';x.fillRect(0,0,w,h);
  for(let i=0;i<2600;i++){x.fillStyle=srand()<.5?'rgba(255,255,255,.20)':'rgba(70,76,84,.10)';x.fillRect(srand(w),srand(h),1.1,1.1);}
  for(let i=0;i<14;i++){x.fillStyle=`rgba(60,64,68,${srand(.02,.06)})`;x.beginPath();x.ellipse(srand(w),srand(h),srand(16,70),srand(5,18),srand(3),0,7);x.fill();}},3,3);
const tireMat=stdMat(0x111315,.97);
const rimMat=new THREE.MeshPhysicalMaterial({color:0xb9c2c9,roughness:.24,metalness:.85,clearcoat:.5,envMapIntensity:1.15});
// chromeMat is defined with the shared materials near the top (v70)
const carInteriorMat=stdMat(0x2b2e33,.94);
const carSeatMat=stdMat(0x3a4149,.98);
function roundedBoxPart(w,h,d,mat,x,y,z,parent,detail=false){
  const m=new THREE.Mesh(cachedGeo('unitSphere',()=>new THREE.SphereGeometry(.5,18,13)),mat);
  m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=!detail;m.receiveShadow=true;parent.add(m);return m;
}

// v68: visible vehicle damage. Dents/scratches/paint loss/glass/tires/lights
// accumulate where the hit landed and stay on the vehicle; performance drops
// with damage. Decal helpers are declared later but only called at runtime.
function freshVehicleDamage(){return {front:0,rear:0,left:0,right:0,glass:0,tires:[0,0,0,0],head:0,tail:0,hits:0};}
function carDamageRatio(car){return clamp((car.health??car.maxHealth)/Math.max(1,car.maxHealth),0,1);}
function carFlatTires(car){return (car.damage?.tires||[]).filter(t=>t>34).length;}
function carPerfFactor(car){
  const r=carDamageRatio(car),flat=carFlatTires(car);
  return {top:clamp(.52+.48*r-flat*.07,.34,1),accel:clamp(.45+.55*r-flat*.06,.30,1),
    steer:clamp(.62+.38*r-flat*.10,.36,1),pull:clamp(((car.damage?.right||0)-(car.damage?.left||0))*.0006,-.05,.05)};
}
function dentPanel(panel,dx,dy,dz,sx,sy,sz){
  if(!panel)return;
  if(!panel.userData.basePos){panel.userData.basePos=panel.position.clone();panel.userData.baseScale=panel.scale.clone();}
  const bp=panel.userData.basePos,bs=panel.userData.baseScale;
  panel.position.set(bp.x+dx,bp.y+dy,bp.z+dz);
  panel.scale.set(bs.x*sx,bs.y*sy,bs.z*sz);
}
function fakeHit(point,normal,parent){
  return {point,face:{normal},object:{userData:{decalParent:parent},matrixWorld:new THREE.Matrix4()}};
}
function applyCarDamageVisual(car,point,amount,cause='gun'){
  if(!car||!(amount>0))return;
  if(!car.damage)car.damage=freshVehicleDamage();
  const d=car.damage;d.hits++;
  const ratio=carDamageRatio(car),dims=car.dims||{w:2,l:4.7,h:1.5};
  let local=new THREE.Vector3(0,.8,0);
  if(point){car.group.updateMatrixWorld(true);local=car.bodyGroup.worldToLocal(point.clone());}
  const front=local.z>dims.l*.20,rear=local.z<-dims.l*.20;
  const left=local.x<-dims.w*.22,right=local.x>dims.w*.22;
  if(front)d.front+=amount; if(rear)d.rear+=amount;
  if(left)d.left+=amount; if(right)d.right+=amount;
  if(!front&&!rear&&!left&&!right)d.front+=amount*.4;
  // panels physically cave in toward the cabin on the hit side
  const fd=Math.min(1,d.front/90),rd=Math.min(1,d.rear/90),ld=Math.min(1,d.left/90),rdd=Math.min(1,d.right/90);
  if(car.panels){
    dentPanel(car.panels.hood,0,-.17*fd,-.30*fd,1-.05*fd,1-.28*fd,1-.10*fd);
    dentPanel(car.panels.trunk,0,-.16*rd,.30*rd,1-.05*rd,1-.26*rd,1-.10*rd);
    dentPanel(car.panels.body,(ld-rdd)*.07,-.03*Math.max(fd,rd),(rd-fd)*.06,1-.07*Math.max(ld,rdd),1-.05*Math.max(fd,rd),1-.045*Math.max(fd,rd));
    dentPanel(car.panels.roof,0,-.10*Math.min(1,d.glass/80),0,1,1-.18*Math.min(1,d.glass/80),1);
    (car.panels.fenders||[]).forEach((f,i)=>{
      const amt=i===0?ld:rdd,side=i===0?-1:1;
      dentPanel(f,-side*.13*amt,-.05*amt,0,1-.30*amt,1-.12*amt,1-.05*amt);
    });
  }
  // paint: colour fades toward bare/dirty metal, clearcoat dies, roughness up
  if(car.paint){ensureOwnPaint(car);
    const base=new THREE.Color(car.paintBase??0x888888);
    car.paint.color.copy(base).lerp(new THREE.Color(0x2b2b2b),(1-ratio)*.58);
    car.paint.roughness=.30+.52*(1-ratio);
    car.paint.clearcoat=.85*ratio;
  }
  // glass: high hits / blasts / hard crashes crack then shatter it out
  if(local.y>dims.h*.58||cause==='blast'||(cause==='crash'&&amount>16))d.glass+=amount*(cause==='gun'?.8:1.15);
  if(car.glassMat){ensureOwnGlass(car);car.glassMat.opacity=clamp((car.type==='bus'?.80:.88)-d.glass*.006,.20,.88);}
  if(cause==='gun'&&local.y>dims.h*.5){noiseBurst(.16,.11,4600);beep(5400,.06,'triangle',.03,-2800);} // glass crack
  if(d.glass>34&&car.glassParts&&car.glassParts.some(g=>g.visible)){ // v76 shooting glass breaks it
    for(const g of car.glassParts)g.visible=false;
    if(point)puff(point,0xd9f2ff,16,3.2);
    if(typeof player!=='undefined'&&car===player.car)message('ガラスが割れた！',1.8);
  }
  // tires: low hits near a wheel puncture it; the corner sags and squashes
  if(car.wheelGroups&&(local.y<.78||(cause==='crash'&&amount>15)||cause==='blast')){
    let bi=0,bd=1e9;
    car.wheelGroups.forEach((wg,i)=>{const dd=(wg.x-local.x)**2+(wg.z-local.z)**2;if(dd<bd){bd=dd;bi=i;}});
    d.tires[bi]+=amount*(cause==='gun'?.85:1.1);
    const wg=car.wheelGroups[bi];
    if(d.tires[bi]>34&&wg.group.position.y>wg.baseY-.15){
      wg.group.position.y=wg.baseY-.16;wg.tyre.scale.y=.60;
      if(point)puff(point,0x222222,8,1.6);
      if(typeof player!=='undefined'&&car===player.car)message('タイヤがパンクした！ハンドルが取られる',2.2);
    }
  }
  // lamps: front/rear damage kills the lights on that end
  if(front)d.head+=amount; if(rear)d.tail+=amount;
  if(d.head>26&&car.lightMat)car.lightMat.color.setHex(0x2c2c28);
  if(d.tail>26&&car.tailMat)car.tailMat.color.setHex(0x331114);
  // persistent marks for impacts that spawnImpact did not already decal
  if(point&&(cause==='crash'||cause==='blast'||cause==='melee'||cause==='blade'||cause==='fire')){
    const n=point.clone().sub(car.group.position);n.y=0;
    if(n.lengthSq()<.01)n.set(Math.sin(car.angle),0,Math.cos(car.angle));n.normalize();
    if(cause==='fire')addDecal(fakeHit(point,n,car.bodyGroup),'scorch',clamp(.7+amount*.02,.7,1.6));
    else{
      addDecal(fakeHit(point,n,car.bodyGroup),'dent',clamp(.55+amount*.016,.55,1.5));
      const sp=point.clone();sp.y=Math.max(.3,sp.y-.18);
      addDecal(fakeHit(sp,n,car.bodyGroup),'scratch',clamp(.8+amount*.02,.8,1.9));
    }
  }
}
function clearDecalsFor(parent){
  for(let i=impactDecals.length-1;i>=0;i--){
    if(impactDecals[i].parent===parent){const old=impactDecals.splice(i,1)[0];old.parent?.remove(old);old.material?.dispose?.();}
  }
}
function repairCar(car){
  if(!car)return;
  car.health=car.maxHealth;car.dead=false;car.wrecked=false;car.wreckT=0;car.burned=false;car.damage=freshVehicleDamage();
  if(car.paint&&!car.paintShared){car.paint.color.setHex(car.paintBase??0x888888);car.paint.roughness=.26;car.paint.clearcoat=.9;}
  if(car.panels)for(const k of['hood','trunk','body','roof'])dentPanel(car.panels[k],0,0,0,1,1,1);
  if(car.panels)for(const f of car.panels.fenders||[])dentPanel(f,0,0,0,1,1,1);
  if(car.glassMat&&!car.glassShared)car.glassMat.opacity=car.type==='bus'?.80:.88;
  for(const g of car.glassParts||[])g.visible=true;
  for(const wg of car.wheelGroups||[]){wg.group.position.y=wg.baseY;wg.tyre.scale.y=1;}
  if(car.lightMat)car.lightMat.color.setHex(0xfff6c9);
  if(car.tailMat)car.tailMat.color.setHex(0x8a8a8a);
  clearDecalsFor(car.bodyGroup);
}
// v76: car bodies are lofted cross-sections (nose -> hood -> beltline ->
// trunk) instead of scaled spheres, which read as toy/F1 blobs. Geometry is
// cached per type and paint/glass materials are shared by colour, cloned
// only when damage needs per-car changes. Interior heights scale with the
// cabin, so seats/headrests/driver no longer poke through a sports roof.
function loftGeometry(sections,exp=.72,radial=16){
  const pos=[],uv=[],idx=[],rings=sections.length;
  for(let i=0;i<rings;i++){
    const s=sections[i],cy=(s.y0+s.y1)/2,hh=Math.max(.02,(s.y1-s.y0)/2);
    for(let j=0;j<=radial;j++){
      const a=j/radial*Math.PI*2,c=Math.cos(a),sn=Math.sin(a);
      const x=s.hw*Math.sign(c)*Math.pow(Math.abs(c),exp);
      const y=cy+hh*Math.sign(sn)*Math.pow(Math.abs(sn),exp+.10);
      pos.push(x,y,s.z);uv.push(j/radial*3,i/(rings-1)*2);
    }
  }
  for(let i=0;i<rings-1;i++)for(let j=0;j<radial;j++){
    const a=i*(radial+1)+j,b=a+radial+1;idx.push(a,b,a+1,b,b+1,a+1);
  }
  // end caps (fan to centre)
  const cap=(ring,flip)=>{
    const s=sections[ring],ci=pos.length/3;
    pos.push(0,(s.y0+s.y1)/2,s.z);uv.push(.5,flip?0:2);
    for(let j=0;j<radial;j++){const a=ring*(radial+1)+j;
      if(flip)idx.push(ci,a+1,a);else idx.push(ci,a,a+1);}
  };
  cap(0,true);cap(rings-1,false);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();return g;
}
const _carPaintCache=new Map(),_carGlassCache=new Map();
function carPaintMat(color){
  if(!_carPaintCache.has(color))_carPaintCache.set(color,new THREE.MeshPhysicalMaterial({
    color,map:carPaintTex,roughnessMap:carPaintTex,roughness:.26,metalness:.08,
    clearcoat:.9,clearcoatRoughness:.08,envMapIntensity:1.18}));
  return _carPaintCache.get(color);
}
function carGlassMat(bus=false){
  const key=bus?'bus':'car';
  if(!_carGlassCache.has(key))_carGlassCache.set(key,new THREE.MeshPhysicalMaterial({
    color:bus?0x2a3d47:0x18242e,roughness:.05,metalness:.05,clearcoat:.8,clearcoatRoughness:.10,
    transparent:true,opacity:bus?.80:.88,envMapIntensity:1.05})); // v78 bus glass reads as glass, not open air
  return _carGlassCache.get(key);
}
function ensureOwnPaint(car){
  if(!car.paintShared)return;car.paintShared=false;
  const own=car.paint.clone();car.paint=own;
  for(const m of car.paintParts||[])m.material=own;
}
function ensureOwnGlass(car){
  if(!car.glassShared)return;car.glassShared=false;
  const own=car.glassMat.clone();car.glassMat=own;
  for(const m of car.glassParts||[])if(m.material!==undefined)m.material=own;
}
const headlightTex=canvasTex(256,96,(x,w,h)=>{
  x.fillStyle='#20262c';x.fillRect(0,0,w,h);
  const g=x.createLinearGradient(0,0,w,0);g.addColorStop(0,'#3a454f');g.addColorStop(.5,'#59666f');g.addColorStop(1,'#2c343c');
  x.fillStyle=g;x.fillRect(4,4,w-8,h-8);
  for(const cx of[62,138]){ // projector lenses
    const rg=x.createRadialGradient(cx-8,40,4,cx,48,34);
    rg.addColorStop(0,'#ffffff');rg.addColorStop(.35,'#cfe6f5');rg.addColorStop(.75,'#5d7d94');rg.addColorStop(1,'#1c262e');
    x.fillStyle=rg;x.beginPath();x.arc(cx,48,32,0,7);x.fill();
    x.strokeStyle='#d7dde2';x.lineWidth=4;x.beginPath();x.arc(cx,48,32,0,7);x.stroke();
    x.fillStyle='#fff';x.beginPath();x.arc(cx-10,38,7,0,7);x.fill();
  }
  x.fillStyle='#eaf7ff';x.fillRect(14,10,w-28,9); // DRL strip
  x.fillStyle='#ffb03a';x.fillRect(w-42,58,34,22); // indicator
  x.strokeStyle='rgba(255,255,255,.35)';x.lineWidth=2;
  for(let i=0;i<7;i++){x.beginPath();x.moveTo(18+i*34,84);x.lineTo(30+i*34,20);x.stroke();}
});
const taillightTex=canvasTex(256,96,(x,w,h)=>{
  x.fillStyle='#2a0d10';x.fillRect(0,0,w,h);
  const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#c81e28');g.addColorStop(.55,'#8f1218');g.addColorStop(1,'#5d0a10');
  x.fillStyle=g;x.fillRect(4,8,w-8,h-16);
  x.fillStyle='rgba(255,120,120,.75)';
  for(let i=0;i<5;i++)x.fillRect(16+i*46,20,34,16);
  x.fillStyle='#ffb03a';x.fillRect(w-44,52,36,24);
  x.fillStyle='#f4fbff';x.fillRect(12,54,42,22);
  x.strokeStyle='rgba(0,0,0,.45)';x.lineWidth=3;
  for(let i=1;i<5;i++){x.beginPath();x.moveTo(i*51,8);x.lineTo(i*51,h-8);x.stroke();}
});
const grilleTex=canvasTex(256,96,(x,w,h)=>{
  x.fillStyle='#14181c';x.fillRect(0,0,w,h);
  x.fillStyle='#2c333a';for(let yy=8;yy<h-6;yy+=13)x.fillRect(8,yy,w-16,5);
  x.fillStyle='#c8d2da';x.fillRect(8,10,w-16,7);x.fillRect(8,h-17,w-16,7);
  const rg=x.createRadialGradient(128,48,3,128,48,26);
  rg.addColorStop(0,'#eef4f8');rg.addColorStop(.7,'#8fa3b2');rg.addColorStop(1,'#39434c');
  x.fillStyle=rg;x.beginPath();x.arc(128,48,24,0,7);x.fill();
  x.strokeStyle='#20262c';x.lineWidth=4;x.beginPath();x.moveTo(108,48);x.lineTo(148,48);x.moveTo(128,28);x.lineTo(128,68);x.stroke();
});
const plateTex=canvasTex(128,64,(x,w,h)=>{
  x.fillStyle='#f4f6f2';x.fillRect(0,0,w,h);x.strokeStyle='#2e5b3a';x.lineWidth=5;x.strokeRect(3,3,w-6,h-6);
  x.fillStyle='#1d3a24';x.font='900 30px sans-serif';x.textAlign='center';x.textBaseline='middle';
  x.fillText('なにわ',w/2,22);x.font='900 26px sans-serif';x.fillText('12-34',w/2,48);
});
const rimTex=canvasTex(256,256,(x,w,h)=>{
  x.clearRect(0,0,w,h);
  x.strokeStyle='#aeb9c2';x.lineWidth=17;x.beginPath();x.arc(128,128,112,0,7);x.stroke();
  x.strokeStyle='#e3e9ee';x.lineWidth=5;x.beginPath();x.arc(128,128,119,0,7);x.stroke();
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2-.5;
    x.save();x.translate(128,128);x.rotate(a);
    const g=x.createLinearGradient(0,-112,0,0);g.addColorStop(0,'#d7dee5');g.addColorStop(1,'#7e8a94');
    x.fillStyle=g;x.beginPath();x.moveTo(-15,-24);x.lineTo(-9,-108);x.lineTo(11,-108);x.lineTo(17,-24);x.closePath();x.fill();
    x.restore();}
  const rg=x.createRadialGradient(118,118,4,128,128,34);
  rg.addColorStop(0,'#eef3f7');rg.addColorStop(1,'#6d7882');
  x.fillStyle=rg;x.beginPath();x.arc(128,128,33,0,7);x.fill();
  x.fillStyle='#39434c';for(let i=0;i<5;i++){const a=i/5*Math.PI*2;
    x.beginPath();x.arc(128+Math.cos(a)*20,128+Math.sin(a)*20,5.5,0,7);x.fill();}
});
rimTex.wrapS=rimTex.wrapT=THREE.ClampToEdgeWrapping;
const rimFaceMat=new THREE.MeshStandardMaterial({map:rimTex,transparent:true,alphaTest:.12,roughness:.28,metalness:.75,envMapIntensity:1.1});
const tireTex=canvasTex(128,64,(x,w,h)=>{
  x.fillStyle='#141619';x.fillRect(0,0,w,h);
  x.fillStyle='#23272c';for(let i=0;i<8;i++){x.save();x.translate(i*16,0);x.rotate(.5);x.fillRect(-3,-10,7,h+20);x.restore();}
  x.fillStyle='rgba(255,255,255,.06)';x.fillRect(0,4,w,3);x.fillRect(0,h-7,w,3);
},10,1);
const tireSideMat=new THREE.MeshStandardMaterial({map:tireTex,bumpMap:tireTex,bumpScale:.01,roughness:.97});
const busSideTex=canvasTex(512,128,(x,w,h)=>{
  x.clearRect(0,0,w,h);
  for(let i=0;i<6;i++){const px=10+i*84;
    const g=x.createLinearGradient(px,0,px+72,h);g.addColorStop(0,'#7fa8bc');g.addColorStop(.45,'#33566a');g.addColorStop(1,'#1d3442');
    x.fillStyle=g;x.fillRect(px,12,72,92);
    x.fillStyle='rgba(255,255,255,.28)';x.beginPath();x.moveTo(px+8,104);x.lineTo(px+38,12);x.lineTo(px+54,12);x.lineTo(px+24,104);x.fill();
    x.strokeStyle='#20262c';x.lineWidth=5;x.strokeRect(px,12,72,92);
    x.beginPath();x.moveTo(px,58);x.lineTo(px+72,58);x.stroke();}
});
busSideTex.wrapS=busSideTex.wrapT=THREE.ClampToEdgeWrapping;
const driverSkinMats=[0xe8b48f,0xd99e73,0xc98a5e,0xf0c8a4].map(c=>stdMat(c,.72));
const driverShirtMats=[0x33506e,0x6e3333,0x3d5a3a,0x555a60,0x8a6d3b].map(c=>stdMat(c,.94));
const driverHairMats=[0x1c1712,0x2e2118,0x4a3626,0x777777].map(c=>stdMat(c,.9));
const caliperMat=stdMat(0xc62828,.45,.25);
const grilleMat=new THREE.MeshStandardMaterial({map:grilleTex,roughness:.4,metalness:.5});
const plateMat=new THREE.MeshBasicMaterial({map:plateTex});
const busSideBandMat=new THREE.MeshStandardMaterial({map:busSideTex,transparent:true,alphaTest:.08,roughness:.15,metalness:.1,envMapIntensity:.9});
function carBodySections(type,dims){
  const {w:W,l:L,h:H}=dims;
  const belt={sports:.86,convertible:.84,muscle:.92,sedan:.98,taxi:.98,limousine:.98,hatch:1.0,kei:1.02,suv:1.12,pickup:1.14,van:1.20,truck:1.08,bus:2.52}[type]||.98;
  const prof=(type==='bus'||type==='truck')
    ?[[-.5,.94,.96],[-.45,1,1],[-.2,1,1],[.15,1,1],[.38,1,.99],[.47,.97,.94],[.5,.88,.84]]
    :(type==='suv'||type==='van'||type==='kei')
    ?[[-.5,.88,.94],[-.43,.99,1],[-.2,1,1],[.08,.99,.99],[.3,.98,.94],[.43,.94,.84],[.5,.80,.68]]
    :(type==='sports'||type==='convertible'||type==='muscle')
    ?[[-.5,.78,.82],[-.43,.97,.96],[-.26,1,1],[-.02,.98,.97],[.2,.99,.92],[.37,.97,.82],[.46,.90,.68],[.5,.70,.55]]
    :[[-.5,.82,.90],[-.43,.98,.99],[-.22,1,1],[.05,.99,.99],[.28,.98,.93],[.42,.94,.82],[.5,.78,.66]];
  const bottom=type==='bus'?.30:type==='suv'||type==='pickup'||type==='truck'?.34:.24;
  return prof.map(([zf,hwf,tf])=>({z:zf*L,hw:hwf*W/2,y0:bottom+(Math.abs(zf)>.46?.10:0),y1:belt*tf}));
}
function carCabinSections(type,dims){
  const {w:W,h:H,cabinZ:cz,cabinL:cl}=dims;
  const belt={sports:.86,convertible:.84,muscle:.92,sedan:.98,taxi:.98,limousine:.98,hatch:1.0,kei:1.02,suv:1.12,pickup:1.14,van:1.20,truck:1.08,bus:2.52}[type]||.98;
  const rearTop=(type==='hatch'||type==='van'||type==='suv'||type==='kei'||type==='pickup'||type==='truck')?H-.10:belt+.24;
  const pts=[[-.5,.80,rearTop],[-.34,.93,H-.05],[-.08,.96,H],[.18,.95,H-.02],[.36,.90,H-.16],[.5,.74,belt+.14]];
  return pts.map(([zf,hwf,top])=>({z:cz+zf*cl,hw:hwf*W*.44,y0:belt-.06,y1:top}));
}
function makeCar(x,z,angle,opts={}){
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=angle;scene.add(g);
  const bodyGroup=new THREE.Group();g.add(bodyGroup);
  const detail=[],paintParts=[],glassParts=[],fenders=[],headLenses=[],tailLenses=[],wheelGroups=[],indicatorMeshes={L:[],R:[]};
  const police=!!opts.police;
  const type=police?'sedan':(opts.type||choice(['sedan','sedan','hatch','kei','kei','suv','van','taxi','sports','muscle','pickup','convertible','truck','bus','limousine']));
  const dims={
    sedan:{w:2.02,l:4.72,h:1.48,cabinZ:-.22,cabinL:2.28},
    hatch:{w:1.96,l:4.28,h:1.52,cabinZ:-.38,cabinL:2.42},
    suv:{w:2.12,l:4.78,h:1.78,cabinZ:-.28,cabinL:2.78},
    van:{w:2.08,l:4.92,h:1.96,cabinZ:-.12,cabinL:3.35},
    taxi:{w:2.02,l:4.72,h:1.50,cabinZ:-.22,cabinL:2.28},
    sports:{w:2.14,l:4.62,h:1.18,cabinZ:-.34,cabinL:1.95},
    kei:{w:1.78,l:3.55,h:1.62,cabinZ:-.25,cabinL:2.0},
    muscle:{w:2.10,l:5.05,h:1.38,cabinZ:-.55,cabinL:2.05},
    pickup:{w:2.16,l:5.35,h:1.86,cabinZ:.72,cabinL:2.05},
    convertible:{w:2.02,l:4.55,h:1.28,cabinZ:-.42,cabinL:1.95},
    limousine:{w:2.04,l:6.45,h:1.52,cabinZ:-.25,cabinL:4.15},
    truck:{w:2.34,l:6.35,h:2.55,cabinZ:1.72,cabinL:1.65},
    bus:{w:2.48,l:8.60,h:2.95,cabinZ:.15,cabinL:7.55}
  }[type];
  const W=dims.w,L=dims.l,H=dims.h;
  const paintColor=police?0xf2f2f0:type==='taxi'?0xe8b93a:type==='bus'?(opts.color??0xe9e4d2):(opts.color??choice(carColors));
  const paint=carPaintMat(paintColor);
  const P=m=>{paintParts.push(m);return m;};
  const D=m=>{detail.push(m);return m;};
  // Lofted lower body + glasshouse (shared geometry per type).
  let body;
  if(type==='bus'){
    // v78: a bus is a box, not a capsule. Solid lower body + roof +
    // front/rear caps; the window band is dark glass between painted
    // pillars, so seats/passengers no longer show through a curved
    // transparent side (the v77 screenshot defect).
    body=box(W,1.34,L,paint,0,.97,0,bodyGroup);P(body);
    P(box(W,.20,L,paint,0,2.86,0,bodyGroup,false)); // roof
    P(box(W,1.30,.14,paint,0,2.20,-L/2+.07,bodyGroup,false)); // rear cap upper
    P(box(W,.34,.14,paint,0,2.72,L/2-.07,bodyGroup,false)); // front header
    for(const side of[-1,1]){
      P(box(.10,.20,L,paint,side*(W/2-.05),2.68,0,bodyGroup,false)); // top rail
      P(box(.10,.16,L,paint,side*(W/2-.05),1.66,0,bodyGroup,false)); // waist rail
      for(let pz=-L/2+.35;pz<=L/2-.3;pz+=1.22)
        P(box(.11,1.02,.13,paint,side*(W/2-.055),2.17,pz,bodyGroup,false)); // pillars
    }
    body.castShadow=true;body.receiveShadow=true;
  }else{
    const bodyGeo=cachedGeo('carBody'+type,()=>loftGeometry(carBodySections(type,dims),type==='truck'?.55:.72));
    body=new THREE.Mesh(bodyGeo,paint);body.castShadow=true;body.receiveShadow=true;bodyGroup.add(body);P(body);
  }
  body.userData.kind='car';
  const cabinGlass=carGlassMat(type==='bus');
  let cabin;
  if(type==='bus'){
    cabin=new THREE.Mesh(planeGeo(W*.92,1.02),cabinGlass);
    cabin.position.set(0,2.14,L/2+.02);bodyGroup.add(cabin);glassParts.push(cabin);
  }else{
    const cabGeo=cachedGeo('carCabin'+type,()=>loftGeometry(carCabinSections(type,dims),.62));
    cabin=new THREE.Mesh(cabGeo,cabinGlass);cabin.castShadow=true;bodyGroup.add(cabin);glassParts.push(cabin);
    if(type==='convertible'){cabin.scale.y=.42;cabin.position.y=.52;}
  }
  cabin.userData.kind='carGlass';
  // Roof panel (thin, follows the glasshouse) + sunroof on some types.
  let roof=null;
  if(type!=='bus'&&type!=='convertible'){
    roof=P(roundedBoxPart(W*.74,.10,dims.cabinL*.54,paint,0,H-.015,dims.cabinZ-.05,bodyGroup));
    if(type==='sedan'||type==='suv'||type==='hatch')
      D(box(W*.44,.03,dims.cabinL*.30,darkMat,0,H+.045,dims.cabinZ+.08,bodyGroup,false));
  }else roof=new THREE.Object3D();
  // Hood / trunk panels conforming to the loft top (dent targets).
  const beltY=carBodySections(type,dims)[3].y1;
  const hood=P(box(W*.80,.045,L*.27,paint,0,beltY-.055,L*.335,bodyGroup,false));hood.rotation.x=.13;
  const trunk=P(box(W*.82,.045,L*.22,paint,0,beltY-.02,-L*.375,bodyGroup,false));
  trunk.rotation.x=type==='hatch'||type==='van'?-.30:-.06;
  if(type==='bus'||type==='truck'){hood.visible=false;trunk.visible=false;}
  // Side sculpting: character line, door crease, sill, handles, seams, mirrors.
  const cabinY=H-.34;
  for(const side of[-1,1]){
    D(box(.022,.04,L*.70,chromeMat,side*(W/2+.012),beltY-.14,-.04,bodyGroup,false));
    D(box(.018,.03,L*.62,darkMat,side*(W/2+.010),.52,-.02,bodyGroup,false));
    D(box(.09,.17,L*.56,darkMat,side*(W/2-.02),.30,0,bodyGroup,false));
    if(type!=='bus'&&type!=='truck'){
      for(const hz of[.30,-.78]){
        D(box(.03,.04,.30,chromeMat,side*(W/2+.02),beltY-.20,hz,bodyGroup,false));
        D(box(.016,.52,.024,darkMat,side*(W/2+.012),.66,hz+.44,bodyGroup,false));
      }
      D(box(.17,.04,.05,darkMat,side*(W/2+.06),cabinY-.04,dims.cabinZ+dims.cabinL/2-.22,bodyGroup,false));
      const mir=P(roundedBoxPart(.11,.20,.30,paint,side*(W/2+.16),cabinY,dims.cabinZ+dims.cabinL/2-.22,bodyGroup,true));D(mir);
      D(box(.02,.15,.24,chromeMat,side*(W/2+.215),cabinY,dims.cabinZ+dims.cabinL/2-.22,bodyGroup,false));
      // B-pillar + window chrome
      D(box(.05,H-beltY-.06,.09,darkMat,side*(W*.435),beltY+(H-beltY)/2-.04,dims.cabinZ+.05,bodyGroup,false));
      D(box(.03,.045,dims.cabinL*.86,chromeMat,side*(W*.445),beltY+.02,dims.cabinZ,bodyGroup,false));
    }
  }
  if(type==='taxi'){
    D(box(.78,.30,.42,basicMat(0xfff3b0),0,H+.20,-.15,bodyGroup,false));
    for(const s of[-1,1]){
      const t=new THREE.Mesh(planeGeo(.68,.22),signMatFor('タクシー','#263238'));
      t.position.set(0,H+.20,s*.215);if(s<0)t.rotation.y=Math.PI;bodyGroup.add(t);D(t);
    }
  }
  if(type==='suv'||type==='van')for(const side of[-1,1])
    D(box(.06,.06,dims.cabinL*.70,chromeMat,side*(W*.32),H+.07,dims.cabinZ,bodyGroup,false));
  // Front / rear fascia with textured lamps and grille.
  const lightMat=new THREE.MeshBasicMaterial({map:headlightTex,color:0xfff6c9});
  const tailMat=new THREE.MeshBasicMaterial({map:taillightTex,color:0xffffff});
  const indicatorMats={L:basicMat(0x8a5510).clone(),R:basicMat(0x8a5510).clone()};
  const reverseMat=new THREE.MeshBasicMaterial({color:0x9fb4bd});
  const grille=new THREE.Mesh(planeGeo(W*.62,.34),grilleMat);
  grille.position.set(0,.56,L/2+.015);grille.rotation.x=-.10;bodyGroup.add(grille);D(grille);
  D(box(W*.88,.20,.16,darkMat,0,.30,L/2-.06,bodyGroup,false)); // front valance
  D(box(W*.88,.20,.16,darkMat,0,.32,-L/2+.06,bodyGroup,false)); // rear valance
  for(const s of[-1,1]){
    const plate=new THREE.Mesh(planeGeo(.66,.33),plateMat);
    plate.position.set(0,s>0?.42:.48,s*(L/2+.02));if(s<0)plate.rotation.y=Math.PI;bodyGroup.add(plate);D(plate);
  }
  const exhaust=cyl(.05,.05,.22,chromeMat,W*.33,.26,-L/2-.05,bodyGroup,10);exhaust.rotation.x=Math.PI/2;D(exhaust);
  if(type==='sports'||type==='muscle'){
    const ex2=cyl(.05,.05,.22,chromeMat,-W*.33,.26,-L/2-.05,bodyGroup,10);ex2.rotation.x=Math.PI/2;D(ex2);
  }
  for(const side of[-1,1]){
    const lens=new THREE.Mesh(planeGeo(.60,.20),lightMat);
    lens.position.set(side*(W*.335),beltY-.16,L/2+.012);lens.rotation.y=-side*.16;lens.rotation.x=-.08;
    bodyGroup.add(lens);D(lens);headLenses.push(lens);
    const ind=box(.15,.06,.035,side>0?indicatorMats.L:indicatorMats.R,side*(W*.465),beltY-.26,L/2+.01,bodyGroup,false);
    D(ind);indicatorMeshes[side>0?'L':'R'].push(ind);
    const tail=new THREE.Mesh(planeGeo(.60,.19),tailMat);
    tail.position.set(side*(W*.335),beltY-.12,-L/2-.012);tail.rotation.y=Math.PI+side*.14;
    bodyGroup.add(tail);D(tail);tailLenses.push(tail);
    const rind=box(.15,.06,.035,side>0?indicatorMats.L:indicatorMats.R,side*(W*.465),beltY-.24,-L/2-.01,bodyGroup,false);
    D(rind);indicatorMeshes[side>0?'L':'R'].push(rind);
    D(box(.16,.06,.03,reverseMat,side*(W*.17),beltY-.24,-L/2-.015,bodyGroup,false));
  }
  D(box(W*.40,.05,.035,tailMat,0,beltY-.10,-L/2-.02,bodyGroup,false)); // tail light bar
  // Interior scaled to the cabin: nothing pokes above the roof line.
  const isBus=type==='bus';
  const seatY=isBus?1.12:clamp(H*.40,.46,.74);
  const dashZ=isBus?3.78:dims.cabinZ+dims.cabinL/2-.42;
  const dashY=isBus?1.42:beltY+.02;
  const frontSeatZ=isBus?3.18:dims.cabinZ+.18,frontSeatX=isBus?.68:.45;
  D(box(W*.80,.24,.52,carInteriorMat,0,dashY,dashZ,bodyGroup,false));
  const screen=D(box(.46,.28,.03,basicMat(0x27313a),isBus?.18:.10,dashY+.13,dashZ-.27,bodyGroup,false));screen.rotation.x=-.18;
  D(box(.34,.20,.03,basicMat(0x141c24),frontSeatX,dashY+.10,dashZ-.27,bodyGroup,false)); // cluster
  D(box(.32,.30,.95,carInteriorMat,0,seatY-.02,isBus?3.0:frontSeatZ+.28,bodyGroup,false));
  D(box(.58,.14,.03,darkMat,0,H-.22,dims.cabinZ+dims.cabinL/2-.30,bodyGroup,false)); // rear-view mirror
  const seatBackH=isBus?.72:clamp(H-seatY-.34,.42,.72);
  for(const side of[-1,1]){
    D(roundedBoxPart(.56,.16,.58,carSeatMat,side*frontSeatX,seatY,frontSeatZ,bodyGroup,true));
    const back=D(roundedBoxPart(.56,seatBackH,.16,carSeatMat,side*frontSeatX,seatY+seatBackH/2+.04,frontSeatZ-.30,bodyGroup,true));
    back.rotation.x=-.12;
    D(roundedBoxPart(.32,.20,.12,carSeatMat,side*frontSeatX,seatY+seatBackH+.16,frontSeatZ-.38,bodyGroup,true));
    if(side>0)for(const px of[-.10,.10]){
      const pedal=D(box(.10,.18,.03,darkMat,frontSeatX+px,seatY-.30,frontSeatZ+.66,bodyGroup,false));pedal.rotation.x=-.5;
    }
  }
  const driverParts=[];
  if(opts.ai!==false||police){
    const skin=choice(driverSkinMats),shirt=choice(driverShirtMats),hairM=choice(driverHairMats);
    const torsoD=D(roundedBoxPart(.44,seatBackH+.06,.28,shirt,frontSeatX,seatY+seatBackH/2,frontSeatZ-.12,bodyGroup,true));
    driverParts.push(torsoD);
    const headY=seatY+seatBackH+.14;
    const headD=new THREE.Mesh(cachedGeo('driverHead',()=>new THREE.SphereGeometry(.13,14,11)),skin);
    headD.position.set(frontSeatX,headY,frontSeatZ-.10);headD.scale.set(.92,1.08,.98);bodyGroup.add(headD);D(headD);driverParts.push(headD);
    const hairD=new THREE.Mesh(cachedGeo('driverHair',()=>new THREE.SphereGeometry(.137,14,10)),hairM);
    hairD.position.set(frontSeatX,headY+.035,frontSeatZ-.125);hairD.scale.set(.95,.82,1);bodyGroup.add(hairD);D(hairD);driverParts.push(hairD);
    for(const side of[-1,1]){
      const armD=D(box(.10,.10,.58,shirt,frontSeatX+side*.23,seatY+seatBackH*.72,frontSeatZ+.30,bodyGroup,false));
      armD.rotation.x=.16;armD.rotation.y=-side*.26;driverParts.push(armD);
    }
  }
  if(!isBus&&type!=='truck'&&type!=='pickup'){
    D(roundedBoxPart(W*.74,.18,.54,carSeatMat,0,seatY,dims.cabinZ-dims.cabinL/2+.42,bodyGroup,true));
    D(roundedBoxPart(W*.74,seatBackH*.9,.16,carSeatMat,0,seatY+seatBackH*.45,dims.cabinZ-dims.cabinL/2+.16,bodyGroup,true));
  }
  const steering=new THREE.Group();
  steering.position.set(frontSeatX,seatY+seatBackH*.78,frontSeatZ+.62);steering.rotation.x=-.42;
  bodyGroup.add(steering);detail.push(steering);
  const srim=new THREE.Mesh(cachedGeo('steerRim',()=>new THREE.TorusGeometry(.26,.033,8,24)),carInteriorMat);
  steering.add(srim);
  box(.48,.05,.04,carInteriorMat,0,0,0,steering,false);
  box(.05,.40,.04,carInteriorMat,0,-.07,0,steering,false);
  const hubCap=new THREE.Mesh(cachedGeo('steeringHub',()=>new THREE.CylinderGeometry(.085,.085,.06,14)),darkMat);
  hubCap.rotation.x=Math.PI/2;steering.add(hubCap);
  if(police){
    for(const side of[-1,1]){
      D(box(.03,.34,L*.70,darkMat,side*(W/2+.015),.66,-.06,bodyGroup,false));
      const lettering=new THREE.Mesh(planeGeo(2.1,.44),signMatFor('POLICE','#17365d'));
      lettering.position.set(side*(W/2+.035),.66,-.06);lettering.rotation.y=side>0?Math.PI/2:-Math.PI/2;
      bodyGroup.add(lettering);D(lettering);
      D(box(.03,.10,L*.70,basicMat(0x1565c0),side*(W/2+.02),.92,-.06,bodyGroup,false));
    }
    D(box(1.45,.16,.52,darkMat,0,H+.10,-.15,bodyGroup,false));
  }
  if(type==='truck'){
    const cargo=D(box(W*.96,1.78,L*.56,whiteMat,0,1.66,-L*.20,bodyGroup));
    D(box(W*.98,.12,L*.58,darkMat,0,2.60,-L*.20,bodyGroup,false));
    for(const side of[-1,1]){
      const sign=new THREE.Mesh(planeGeo(2.6,.68),signMatFor('なにわ配送','#1565c0'));
      sign.position.set(side*(W/2+.02),1.85,-L*.20);sign.rotation.y=side>0?Math.PI/2:-Math.PI/2;
      bodyGroup.add(sign);D(sign);
      for(let i=0;i<4;i++)D(box(.03,1.6,.05,steelMat,side*(W/2+.01),1.66,-L*.42+i*L*.15,bodyGroup,false));
      D(box(.06,.42,.5,darkMat,side*(W/2-.05),.32,-L*.40,bodyGroup,false)); // mudflap
    }
  }
  const busDoors=[];
  if(isBus){
    const stripeMat=physMat(0x1f7a4d,.4,.1),skirtMat=stdMat(0x37424a,.8);
    for(const side of[-1,1]){
      const band=new THREE.Mesh(planeGeo(L*.94,.94),cabinGlass);
      band.position.set(side*(W/2-.01),2.17,0);band.rotation.y=side>0?Math.PI/2:-Math.PI/2;
      bodyGroup.add(band);D(band);glassParts.push(band);
      D(box(.04,.30,L*.94,stripeMat,side*(W/2+.015),1.38,0,bodyGroup,false));
      D(box(.04,.42,L*.94,skirtMat,side*(W/2+.012),.48,0,bodyGroup,false));
      D(box(.03,.10,L*.94,chromeMat,side*(W/2+.02),1.58,0,bodyGroup,false));
      D(box(.30,.05,.05,darkMat,side*(W/2+.14),2.50,L/2-.28,bodyGroup,false));
      D(box(.05,.40,.22,chromeMat,side*(W/2+.30),2.32,L/2-.28,bodyGroup,false));
    }
    D(box(.07,1.06,.05,paint,0,2.06,L/2+.045,bodyGroup,false));
    D(box(1.78,.42,.06,darkMat,0,2.74,L/2+.03,bodyGroup,false));
    for(const side of[-1,1]){
      const wiperB=D(box(.04,.74,.03,darkMat,side*.52,1.84,L/2+.07,bodyGroup,false));wiperB.rotation.z=side*.5;
      const fog=new THREE.Mesh(cachedGeo('busFog',()=>new THREE.CylinderGeometry(.09,.09,.05,12)),basicMat(0xfff2bd));
      fog.position.set(side*.88,.68,L/2+.06);fog.rotation.x=Math.PI/2;bodyGroup.add(fog);D(fog);
    }
    const rearWin=new THREE.Mesh(planeGeo(W*.70,.74),cabinGlass);
    rearWin.position.set(0,2.24,-L/2-.02);rearWin.rotation.y=Math.PI;bodyGroup.add(rearWin);D(rearWin);glassParts.push(rearWin);
    for(let i=0;i<4;i++)D(box(W*.60,.06,.04,darkMat,0,1.04+i*.17,-L/2-.03,bodyGroup,false));
    D(roundedBoxPart(1.5,.24,4.4,whiteMat,0,3.04,-.3,bodyGroup,true));
    for(let i=-2;i<=2;i++)D(box(.13,.07,.04,basicMat(0xffa726),i*.42,2.94,L/2+.04,bodyGroup,false));
    // interior: floor, aisle, seat pairs, poles/straps, fare box, lights
    D(box(W*.90,.07,L*.90,stdMat(0x4a5058,.95),0,.74,0,bodyGroup,false));
    D(box(.60,.02,L*.78,stdMat(0xd8b13a,.9),0,.79,-.4,bodyGroup,false));
    const seatMatB=stdMat(0x2e5f8a,.96),prioMat=stdMat(0xc25e3a,.96);
    for(let rz=2.3;rz>=-3.0;rz-=.95)for(const side of[-1,1]){
      const sm=rz>1.3?prioMat:seatMatB;
      D(box(.76,.15,.50,sm,side*.67,1.08,rz,bodyGroup,false));
      const bk=D(box(.76,.68,.13,sm,side*.67,1.44,rz-.30,bodyGroup,false));bk.rotation.x=-.10;
    }
    for(const pz of[2.4,.6,-1.2,-3.0]){
      const pole=cyl(.024,.024,1.9,steelMat,.34,1.74,pz,bodyGroup,8);pole.castShadow=false;D(pole);
      const strapB=new THREE.Mesh(cachedGeo('busStrap',()=>new THREE.TorusGeometry(.10,.016,6,14)),whiteMat);
      strapB.position.set(-.34,2.44,pz+.45);strapB.rotation.y=Math.PI/2;bodyGroup.add(strapB);D(strapB);
      D(box(.07,.12,.04,basicMat(0xffd23f),.34,1.56,pz+.18,bodyGroup,false));
    }
    D(box(.42,.76,.42,steelMat,-.72,1.14,3.52,bodyGroup,false));
    D(box(.05,1.45,1.1,cabinGlass,.28,1.74,3.02,bodyGroup,false));
    D(box(W*.92,.06,L*.94,stdMat(0xe8e2d2,.95),0,2.74,0,bodyGroup,false)); // ceiling
    for(let lz=-2.8;lz<=2.8;lz+=1.9)D(box(1.2,.05,1.0,basicMat(0xfff6d8),0,2.70,lz,bodyGroup,false));
    D(box(1.9,.16,.55,seatMatB,0,1.08,-3.78,bodyGroup,false)); // rear bench
    D(box(1.9,.70,.14,seatMatB,0,1.48,-4.02,bodyGroup,false));
    const adB=new THREE.Mesh(planeGeo(2.6,.5),signMatFor('なにわバス','#1f7a4d'));
    adB.position.set(-W/2+.07,2.54,-.4);adB.rotation.y=Math.PI/2;bodyGroup.add(adB);D(adB);
    for(const [dz,dw] of [[2.95,1.02],[-.45,1.18]]){
      for(const leaf of[-1,1]){
        const panel=box(.05,1.92,dw/2-.03,cabinGlass,W/2+.03,1.42,dz+leaf*dw/4,bodyGroup,false);
        const frame=box(.06,.16,dw/2-.03,paint,W/2+.035,.52,dz+leaf*dw/4,bodyGroup,false);
        panel.userData={baseZ:dz+leaf*dw/4,leaf,dw};frame.userData={baseZ:dz+leaf*dw/4,leaf,dw};
        busDoors.push(panel,frame);detail.push(panel,frame);glassParts.push(panel);P(frame);
      }
      D(box(.34,.10,dw,darkMat,W/2+.10,.30,dz,bodyGroup,false));
    }
    const dest=new THREE.Mesh(planeGeo(1.66,.36),signMatFor(opts.busDest||'まんなか区行き','#1c2b1e','raw'));
    dest.position.set(0,2.74,L/2+.07);bodyGroup.add(dest);D(dest);
    const sideDest=new THREE.Mesh(planeGeo(1.7,.4),signMatFor(opts.busDest||'なにわバス','#1c2b1e','raw'));
    sideDest.position.set(W/2+.05,2.62,1.55);sideDest.rotation.y=Math.PI/2;bodyGroup.add(sideDest);D(sideDest);
    const rearDest=new THREE.Mesh(planeGeo(1.1,.34),signMatFor(opts.busDest||'なにわバス','#1c2b1e','raw'));
    rearDest.position.set(0,2.74,-L/2-.04);rearDest.rotation.y=Math.PI;bodyGroup.add(rearDest);D(rearDest);
  }
  if(type==='sports'){
    const wing=D(box(W*.88,.06,.40,darkMat,0,1.08,-L/2+.14,bodyGroup,false));wing.rotation.x=-.10;
    for(const side of[-1,1]){
      D(box(.07,.24,.09,darkMat,side*W*.32,.94,-L/2+.18,bodyGroup,false));
      D(box(.05,.20,.44,darkMat,side*W*.44,1.02,-L/2+.14,bodyGroup,false)); // endplates
      const vent=D(box(.32,.03,.58,darkMat,side*W*.25,beltY-.01,L*.33,bodyGroup,false));vent.rotation.x=.13;
      D(box(.03,.30,.62,darkMat,side*(W/2+.008),.68,-L*.24,bodyGroup,false)); // side intake
    }
    D(box(W*.92,.08,.46,darkMat,0,.18,L/2-.10,bodyGroup,false)); // splitter
    D(box(W*.84,.20,.30,darkMat,0,.28,-L/2+.04,bodyGroup,false)); // diffuser
  }
  if(type==='muscle'){
    for(const sx of[-.32,.32])D(box(.28,.03,L*.66,darkMat,sx,beltY+.005,.06,bodyGroup,false));
    D(roundedBoxPart(.68,.20,.9,darkMat,0,beltY+.04,L*.30,bodyGroup,true));
  }
  if(type==='pickup'){
    D(box(W*.86,.14,L*.40,darkMat,0,1.0,-L*.28,bodyGroup,false));
    for(const side of[-1,1])P(box(.11,.56,L*.42,paint,side*(W/2-.07),1.24,-L*.28,bodyGroup,false));
    P(box(W*.86,.56,.11,paint,0,1.24,-L*.485,bodyGroup,false));
    D(box(W*.76,.09,.11,chromeMat,0,1.80,-.20,bodyGroup,false));
  }
  if(type==='convertible'){
    D(roundedBoxPart(W*.78,.20,.68,darkMat,0,.98,-L*.34,bodyGroup,true));
    for(const side of[-1,1]){
      const hoop=new THREE.Mesh(cachedGeo('rollHoop',()=>new THREE.TorusGeometry(.32,.042,7,16,Math.PI)),chromeMat);
      hoop.position.set(side*.45,1.02,-.64);bodyGroup.add(hoop);D(hoop);
    }
  }
  if(type==='limousine'){
    for(const side of[-1,1])D(box(.035,.40,L*.58,cabinGlass,side*(W/2+.015),1.14,-.25,bodyGroup,false));
    D(box(W*.78,.60,.07,darkMat,0,1.10,.62,bodyGroup,false));
  }
  // Wipers, antenna, badges.
  if(!isBus)for(const side of[-1,1]){
    const wiper=D(box(.04,.03,.66,darkMat,side*W*.22,beltY+.16,dims.cabinZ+dims.cabinL/2-.10,bodyGroup,false));
    wiper.rotation.set(-.62,0,side*.40);
  }
  const antenna=cyl(.011,.018,.42,darkMat,W*.27,H+.18,dims.cabinZ-dims.cabinL*.34,bodyGroup,6);
  antenna.rotation.z=-.12;D(antenna);
  // Wheels: lathed tyre with tread texture, rim barrel + spoke-texture face,
  // brake disc/caliper in detail LOD, dark wheel well + painted arch flare.
  const wheels=[],frontWheelGroups=[];
  const wheelRadius=['suv','van','pickup','truck','bus'].includes(type)?.44:type==='sports'||type==='convertible'?.37:type==='kei'?.33:.40;
  const tyreGeo=cachedGeo('tyreLathe'+wheelRadius,()=>{
    const r=wheelRadius,pts=[[.56,-.105],[.84,-.125],[.97,-.095],[1,-.045],[1,.045],[.97,.095],[.84,.125],[.56,.105]]
      .map(([a,b])=>new THREE.Vector2(a*r,b));
    const geo=new THREE.LatheGeometry(pts,26);geo.rotateZ(Math.PI/2);return geo;
  });
  for(const [wx,wz,isFront] of[[-W/2+.09,L*.315,1],[W/2-.09,L*.315,1],[-W/2+.09,-L*.315,0],[W/2-.09,-L*.315,0]]){
    const steerGroup=new THREE.Group();steerGroup.position.set(wx,wheelRadius,wz);g.add(steerGroup);
    if(isFront)frontWheelGroups.push(steerGroup);
    const spin=new THREE.Group();steerGroup.add(spin);wheels.push(spin);
    const tyre=new THREE.Mesh(tyreGeo,tireSideMat);tyre.castShadow=true;spin.add(tyre);
    wheelGroups.push({group:steerGroup,tyre,baseY:wheelRadius,x:wx,z:wz,front:!!isFront});
    const barrel=new THREE.Mesh(cachedGeo('rimBarrel'+wheelRadius,()=>{
      const geo=new THREE.CylinderGeometry(wheelRadius*.58,wheelRadius*.58,.19,20);geo.rotateZ(Math.PI/2);return geo;}),darkMat);
    spin.add(barrel);
    const face=new THREE.Mesh(cachedGeo('rimFace'+wheelRadius,()=>new THREE.CircleGeometry(wheelRadius*.60,24)),rimFaceMat);
    face.position.x=wx<0?-.108:.108;face.rotation.y=wx<0?-Math.PI/2:Math.PI/2;spin.add(face);
    const disc=new THREE.Mesh(cachedGeo('brakeDisc',()=>{
      const geo=new THREE.CylinderGeometry(.16,.16,.03,18);geo.rotateZ(Math.PI/2);return geo;}),steelMat);
    disc.position.x=wx<0?-.07:.07;spin.add(disc);D(disc);
    D(box(.05,.17,.11,caliperMat,wx<0?-.085:.085,.09,-.12,spin,false));
    // wheel well + arch flare (body side)
    const well=new THREE.Mesh(cachedGeo('wheelWell'+wheelRadius,()=>new THREE.CircleGeometry(wheelRadius+.05,22)),darkMat);
    well.position.set(wx<0?-W/2+.015:W/2-.015,wheelRadius+.01,wz);
    well.rotation.y=wx<0?-Math.PI/2:Math.PI/2;bodyGroup.add(well);
    const arch=new THREE.Mesh(cachedGeo('archFlare'+wheelRadius,()=>new THREE.TorusGeometry(wheelRadius+.075,.052,7,20,Math.PI)),type==='bus'?darkMat:paint);
    arch.position.set(wx<0?-W/2-.005:W/2+.005,wheelRadius+.015,wz);arch.rotation.y=Math.PI/2;
    bodyGroup.add(arch);P(arch);fenders.push(arch);
  }
  let beacon=null,beaconMats=null;
  if(police){
    beacon=new THREE.PointLight(0xff2222,0,30);beacon.position.set(0,2.1,0);g.add(beacon);
    beaconMats=[new THREE.MeshBasicMaterial({color:0xff2222}),new THREE.MeshBasicMaterial({color:0x2266ff})];
    box(.60,.19,.40,beaconMats[0],-.40,H+.30,-.15,bodyGroup,false);
    box(.60,.19,.40,beaconMats[1],.40,H+.30,-.15,bodyGroup,false);
  }
  const car={group:g,bodyGroup,detail,type,angle,speed:0,ai:opts.ai!==false,police,wheels,frontWheelGroups,wheelRadius,beacon,beaconMats,steering,
    health:({sports:88,convertible:82,muscle:118,pickup:145,suv:138,van:142,truck:190,bus:230,limousine:150,kei:78}[type]||105),
    maxHealth:({sports:88,convertible:82,muscle:118,pickup:145,suv:138,van:142,truck:190,bus:230,limousine:150,kei:78}[type]||105),
    perf:police?CAR_PERF.police:(CAR_PERF[type]||CAR_PERF.sedan),own:!!opts.own,
    paint,paintParts,paintShared:true,glassShared:true,indicatorMeshes,
    axis:opts.axis||'z',dir:opts.dir||1,elevated:false,dead:false,smoke:0,fireT:0,burned:false,stolen:false,slip:0,bounce:rand(10),
    tailMat,lightMat,indicatorMats,reverseMat,cabin,glassParts,steerInput:0,steerVisual:0,suspension:0,suspensionVel:0,
    targetAngle:angle,homeX:x,homeZ:z,homeAngle:angle,traffic:opts.ai!==false, // v84 remember traffic cars even if the driver fled (ai=false)
    stuck:0,reverseT:0,lastPos:new THREE.Vector3(x,0,z),driverParts,occupied:opts.ai!==false,busDoors,doorOpen:0,dims,
    panels:{body,hood,trunk,roof,cabin,fenders},headLenses,tailLenses,wheelGroups,paintBase:paintColor,glassMat:cabinGlass,damage:freshVehicleDamage()};
  body.userData.car=car;cabin.userData.car=car;
  body.userData.decalParent=bodyGroup;cabin.userData.decalParent=bodyGroup;
  shootables.push(body,cabin);
  for(const part of glassParts)if(part!==cabin)markShootable(part,'carGlass',{car,decalParent:bodyGroup});
  cars.push(car);return car;
}
function setCarDetail(car,visible){for(const d of car.detail)d.visible=visible;}
// turn: +1 left, -1 right, 0 off; hazards blink both sides.
function setIndicators(car,turn,hazards,now){
  if(!car.indicatorMats)return;
  const on=Math.sin(now*7.5)>0;
  car.indicatorMats.L.color.setHex(on&&(hazards||turn>0)?0xffc21f:0x8a5510);
  car.indicatorMats.R.color.setHex(on&&(hazards||turn<0)?0xffc21f:0x8a5510);
}
function spawnTraffic(){
  // v62: 76 moving cars (was 52), weighted to centre arterials; far cars
  // update every 4th frame and detail meshes hide beyond 45m.
  for(let i=0;i<104;i++){ // v68: more traffic (was 76), centre-weighted
    const vertical=Math.random()<.5,road=i<64?choice(ROADS.filter(r=>Math.abs(r)<=270)):choice(ROADS),dir=Math.random()<.5?1:-1;
    const lane=dir>0?5.2:-5.2;
    let p=rand(-420,420);
    // Keep traffic out of the bay/rivers except on bridge roads.
    for(let tries=0;tries<10;tries++){
      const x=vertical?road+lane:p,z=vertical?p:road-lane;
      // v68: no two traffic cars spawned overlapping in the same lane
      if((!isWaterAt(x,z)||isBridgeAt(x,z))&&!cars.some(c=>c.ai&&Math.hypot(c.group.position.x-x,c.group.position.z-z)<10))break;
      p=rand(-420,420);
    }
    if(vertical)makeCar(road+lane,p,dir>0?0:Math.PI,{axis:'z',dir});
    else makeCar(p,road-lane,dir>0?Math.PI/2:-Math.PI/2,{axis:'x',dir});
  }
  // v64: parked cars sit at the kerb (10.1 from centreline), clear of the
  // traffic lanes (+-5.2), intersections, crosswalks and the canal.
  makeCar(10.1,24,0,{ai:false,color:0xc62828,type:'sedan'});
  makeCar(-10.1,-24,Math.PI,{ai:false,color:0x1565c0,type:'hatch'});
  makeCar(100.1,68,0,{ai:false,color:0xf9a825,type:'suv'});
  makeCar(-100.1,64,Math.PI,{ai:false,color:0xd81b60,type:'sports'});
  makeCar(190.1,-58,0,{ai:false,color:0xf2f2f2,type:'truck'});
  makeCar(100.1,-58,0,{ai:false,color:0x7b1fa2,type:'muscle'});makeCar(-100.1,132,Math.PI,{ai:false,color:0x37474f,type:'pickup'});
  makeCar(190.1,132,0,{ai:false,color:0xd81b60,type:'convertible'});makeCar(-190.1,68,Math.PI,{ai:false,color:0x111111,type:'limousine'});
  makeCar(-190.1,-58,Math.PI,{ai:false,color:0x2e9e5b,type:'bus'});
  for(const [x,z,a,t] of [[-164,-169.9,Math.PI/2,'kei'],[-150,-169.9,Math.PI/2,'suv'],[10.1,58,0,'van'],[-10.1,72,Math.PI,'taxi'],[100.1,-72,0,'sedan'],[-100.1,64,Math.PI,'hatch'],[190.1,58,0,'sports'],[-190.1,-64,Math.PI,'van'],
    [10.1,-58,0,'taxi'],[-10.1,132,Math.PI,'sedan'],[100.1,222,0,'kei'],[-100.1,-222,Math.PI,'van'],[190.1,222,0,'suv'],[-190.1,222,Math.PI,'sedan'],
    [259.9,42,0,'truck'],[-280.1,132,Math.PI,'hatch'],[42,280.1,Math.PI/2,'sedan'],[-42,259.9,-Math.PI/2,'taxi'],[132,-259.9,Math.PI/2,'van'],
    [-132,-280.1,-Math.PI/2,'suv'],[222,100.1,Math.PI/2,'sports'],[-222,-10.1,-Math.PI/2,'sedan']]) // v62: more parked cars
    makeCar(x,z,a,{ai:false,type:t});
}
spawnTraffic();

// ---- Airport, plane and helicopter (fictional bay-side airfield) ----
const aircraft=[];
const AIRPORT={x:-285,z:302,runwayZ:318,runwayMinX:-382,runwayMaxX:-214,helipad:{x:-185,z:286}}; // v68 clear of outer deck + south rail
function aircraftMat(color,rough=.34,metal=.28){return new THREE.MeshPhysicalMaterial({color,roughness:rough,metalness:metal,clearcoat:.65,clearcoatRoughness:.22,envMapIntensity:1.05});}
function markAircraft(air,mesh){mesh.userData.kind='aircraft';mesh.userData.aircraft=air;shootables.push(mesh);return mesh;}
function makePlane(x,z,angle){
  const g=new THREE.Group();g.position.set(x,1.55,z);g.rotation.y=angle;scene.add(g);
  const paint=aircraftMat(0xf2f5f7,.26,.22),accent=aircraftMat(0x1565c0,.3,.25),dark=aircraftMat(0x263238,.45,.4);
  const air={kind:'plane',name:'飛行機',group:g,angle,speed:0,vy:0,pitch:0,roll:0,health:260,maxHealth:260,dead:false,burned:false,fireT:0,paint,paintBase:0xf2f5f7,homeX:x,homeZ:z,homeAngle:angle,homeY:1.55,rotor:null,prop:null};
  const fus=new THREE.Mesh(new THREE.CapsuleGeometry(1.55,11.5,6,18),paint);fus.rotation.x=Math.PI/2;fus.castShadow=true;g.add(fus);markAircraft(air,fus);
  const nose=new THREE.Mesh(new THREE.SphereGeometry(1.48,18,13),paint);nose.position.set(0,.08,7.15);nose.scale.set(.96,.92,1.25);nose.castShadow=true;g.add(nose);markAircraft(air,nose);
  const cockpitGlass=roundedBoxPart(2.25,1.05,2.3,glassMat,0,.72,6.15,g,true);markAircraft(air,cockpitGlass);air.cockpitGlass=cockpitGlass;
  for(const side of[-1,1]){
    const stripe=box(.045,.42,11.8,accent,side*1.53,-.18,.2,g,false);
    for(let i=0;i<9;i++)box(.04,.34,.52,glassMat,side*1.56,.48,4.4-i*1.08,g,false);
    const wing=box(8.6,.20,2.35,paint,side*5.15,-.62,-.35,g);wing.rotation.z=side*.045;markAircraft(air,wing);
    box(8.2,.10,.42,accent,side*5.15,-.48,-1.42,g,false);
    const engine=new THREE.Mesh(new THREE.CapsuleGeometry(.72,1.65,5,14),dark);engine.rotation.x=Math.PI/2;engine.position.set(side*4.15,-1.18,.55);engine.castShadow=true;g.add(engine);markAircraft(air,engine);
    const intake=new THREE.Mesh(new THREE.CircleGeometry(.58,18),darkMat);intake.position.set(side*4.15,-1.18,1.72);g.add(intake);
    const tailWing=box(3.5,.15,1.25,paint,side*2.05,.72,-6.75,g);markAircraft(air,tailWing);
    for(const [wx,wz] of [[side*1.55,-.15],[side*2.15,-1.05]]){
      cyl(.09,.09,.95,steelMat,wx,-1.25,wz,g,8);
      const wheel=new THREE.Mesh(new THREE.TorusGeometry(.34,.14,9,18),tireMat);wheel.position.set(wx,-1.72,wz);wheel.rotation.y=Math.PI/2;g.add(wheel);
    }
  }
  const fin=box(.22,3.15,2.25,accent,0,1.85,-6.65,g);fin.rotation.x=-.18;markAircraft(air,fin);
  const finSign=new THREE.Mesh(planeGeo(1.55,1.05),new THREE.MeshBasicMaterial({map:signTexture('なにわ','#ffffff'),transparent:true}));
  finSign.position.set(.14,2.05,-6.72);finSign.rotation.y=Math.PI/2;g.add(finSign);
  cyl(.08,.08,.9,steelMat,0,-1.25,5.65,g,8);
  const noseWheel=new THREE.Mesh(new THREE.TorusGeometry(.30,.12,9,18),tireMat);noseWheel.position.set(0,-1.72,5.65);noseWheel.rotation.y=Math.PI/2;g.add(noseWheel);
  for(const side of[-1,1]){const lamp=new THREE.Mesh(new THREE.SphereGeometry(.14,10,8),nightGlowMat(side<0?0xff3333:0x33ff77,.35,2.6));lamp.position.set(side*9.35,-.35,-.55);g.add(lamp);}
  aircraft.push(air);return air;
}
function makeHelicopter(x,z,angle){
  const g=new THREE.Group();g.position.set(x,1.35,z);g.rotation.y=angle;scene.add(g);
  const paint=aircraftMat(0xf4f6f8,.28,.25),accent=aircraftMat(0xc62828,.32,.28),dark=aircraftMat(0x263238,.45,.4);
  const air={kind:'heli',name:'ヘリコプター',group:g,angle,speed:0,vy:0,pitch:0,roll:0,health:190,maxHealth:190,dead:false,burned:false,fireT:0,paint,paintBase:0xf4f6f8,homeX:x,homeZ:z,homeAngle:angle,homeY:1.35,rotor:null,tailRotor:null};
  const body=roundedBoxPart(2.55,2.15,5.4,paint,0,.25,.35,g);markAircraft(air,body);
  const glass=roundedBoxPart(2.25,1.35,1.9,glassMat,0,.62,2.55,g,true);markAircraft(air,glass);air.cockpitGlass=glass;
  for(const side of[-1,1]){
    box(.045,.48,4.5,accent,side*1.30,-.25,.15,g,false);
    box(.04,.72,1.05,glassMat,side*1.31,.55,.55,g,false);
    const skid=cyl(.055,.055,4.7,dark,side*1.05,-1.28,.45,g,8);skid.rotation.x=Math.PI/2;
    for(const sz of[-1.25,1.75]){const leg=cyl(.045,.045,1.05,steelMat,side*.92,-.78,sz,g,7);leg.rotation.z=side*.28;}
  }
  const boom=new THREE.Mesh(new THREE.CapsuleGeometry(.42,5.6,5,12),paint);boom.rotation.x=Math.PI/2;boom.position.set(0,.48,-4.65);boom.castShadow=true;g.add(boom);markAircraft(air,boom);
  const fin=box(.16,1.75,1.05,accent,0,.95,-7.65,g);markAircraft(air,fin);
  for(const side of[-1,1])box(1.55,.12,.72,paint,side*.82,.42,-7.25,g,false);
  const mast=cyl(.13,.17,.85,dark,0,1.72,.25,g,10);
  const rotor=new THREE.Group();rotor.position.set(0,2.18,.25);g.add(rotor);air.rotor=rotor;
  for(let i=0;i<4;i++){const blade=box(10.8,.055,.42,dark,0,0,0,rotor,false);blade.rotation.y=i*Math.PI/4;}
  const hub=new THREE.Mesh(new THREE.SphereGeometry(.34,12,9),dark);rotor.add(hub);
  const tailRotor=new THREE.Group();tailRotor.position.set(.22,.95,-7.72);g.add(tailRotor);air.tailRotor=tailRotor;
  for(let i=0;i<2;i++){const blade=box(.045,1.75,.20,dark,0,0,0,tailRotor,false);blade.rotation.x=i*Math.PI/2;}
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),nightGlowMat(0xff3333,.35,2.6));lamp.position.set(0,1.95,-7.65);g.add(lamp);
  aircraft.push(air);return air;
}
{
  const apronMat=new THREE.MeshStandardMaterial({map:concreteTex,roughness:.94,color:0xb9bcb8});
  const apron=box(196,.14,72,apronMat,-284,.07,AIRPORT.z,scene,false);markShootable(apron,'structure');
  const runway=box(168,.16,27,segmentRoadMat,-298,.10,AIRPORT.runwayZ,scene,false);markShootable(runway,'road');
  const lineMat=basicMat(0xf4f6f2);
  for(let x=AIRPORT.runwayMinX+12;x<AIRPORT.runwayMaxX;x+=16)box(8,.035,.55,lineMat,x,.20,AIRPORT.runwayZ,scene,false);
  for(const dz of[-12.4,12.4])box(164,.035,.42,lineMat,-298,.20,AIRPORT.runwayZ+dz,scene,false);
  for(const ex of[AIRPORT.runwayMinX+4,AIRPORT.runwayMaxX-4])for(let i=-3;i<=3;i++)box(7,.04,.8,lineMat,ex,.21,AIRPORT.runwayZ+i*3.1,scene,false);
  for(let x=AIRPORT.runwayMinX+6;x<=AIRPORT.runwayMaxX;x+=18)for(const dz of[-15.2,15.2]){
    const lamp=new THREE.Mesh(cachedGeo('runwayLamp',()=>new THREE.SphereGeometry(.20,9,7)),nightGlowMat(0x9fdcff,.18,2.8));
    lamp.position.set(x,.42,AIRPORT.runwayZ+dz);scene.add(lamp);
  }
  // terminal, tower, hangar and helipad
  const terminalMat=stdMat(0xd8dde0,.72,.08);
  const terminal=box(92,11,22,terminalMat,-270,5.5,268,scene);markShootable(terminal,'structure');
  box(96,1.1,25,darkMat,-270,11.4,268,scene,false);
  box(88,5.2,.35,glassMat,-270,4.1,279.25,scene,false);
  for(let i=0;i<10;i++)box(.28,7.5,.28,steelMat,-312+i*9.3,3.75,280.2,scene,false);
  const airportSign=new THREE.Mesh(planeGeo(16,2.6),new THREE.MeshBasicMaterial({map:signTexture('うみべ空港','#1565c0'),toneMapped:false}));
  airportSign.position.set(-270,9.2,279.45);scene.add(airportSign);markShootable(airportSign,'structure');
  colliders.push({minX:-316,maxX:-224,minZ:257,maxZ:279});
  const tower=cyl(2.4,3.4,24,terminalMat,-205,12,276,scene,14);markShootable(tower,'structure');
  const cab=cyl(4.6,3.6,3.4,glassMat,-205,25.4,276,scene,8);markShootable(cab,'structure');
  box(10,.7,10,darkMat,-205,27.4,276,scene,false);
  colliders.push({minX:-209,maxX:-201,minZ:272,maxZ:280});
  const hangar=box(42,10,24,stdMat(0x8fa0a8,.68,.22),-350,5,276,scene);markShootable(hangar,'structure');
  box(44,1,26,darkMat,-350,10.4,276,scene,false);
  box(34,7.5,.35,darkMat,-350,3.9,288.25,scene,false);
  colliders.push({minX:-371,maxX:-329,minZ:264,maxZ:288});
  const pad=new THREE.Mesh(new THREE.CircleGeometry(14,36),stdMat(0x39424a,.9));
  pad.rotation.x=-Math.PI/2;pad.position.set(AIRPORT.helipad.x,.17,AIRPORT.helipad.z);pad.receiveShadow=true;scene.add(pad);markShootable(pad,'structure');
  const ring=new THREE.Mesh(new THREE.RingGeometry(11.8,12.7,40),new THREE.MeshBasicMaterial({color:0xffd23f,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.position.set(AIRPORT.helipad.x,.20,AIRPORT.helipad.z);scene.add(ring);
  const hSign=new THREE.Mesh(planeGeo(6,6),new THREE.MeshBasicMaterial({map:signTexture('H','#263238'),transparent:true}));
  hSign.rotation.x=-Math.PI/2;hSign.position.set(AIRPORT.helipad.x,.21,AIRPORT.helipad.z);scene.add(hSign);
  for(let i=0;i<12;i++){
    const cone=new THREE.Mesh(cachedGeo('airportCone',()=>new THREE.ConeGeometry(.34,.82,10)),stdMat(0xef6c00,.7));
    cone.position.set(-372+i*16,.55,296);cone.castShadow=true;
    if(propClear(cone.position.x,296,.5))scene.add(cone); // v64
  }
  makePlane(-352,AIRPORT.runwayZ,Math.PI/2);
  makeHelicopter(AIRPORT.helipad.x,AIRPORT.helipad.z,Math.PI/2);
}
function nearestAircraft(maxDist=8){
  let best=null,bd=maxDist;
  for(const air of aircraft){if(air.dead)continue;const d=air.group.position.distanceTo(player.pos);if(d<bd){bd=d;best=air;}}
  return best;
}
function damageAircraft(air,amount,point=null,cause='gun'){
  if(!air||air.dead)return;
  air.health-=amount;showHitmarker(air.health<=0);
  if(air.paint){const r=clamp(air.health/air.maxHealth,0,1); // v68 scorched, dulled paint
    air.paint.color.setHex(0xf2f5f7).lerp(new THREE.Color(0x232323),(1-r)*.62);
    air.paint.roughness=.26+.55*(1-r);air.paint.clearcoat=.65*r;}
  if(point&&(cause==='crash'||cause==='blast'))addDecal(fakeHit(point,new THREE.Vector3(0,1,0),air.group),'dent',clamp(.8+amount*.02,.8,2));
  if(point)puff(point.clone().add(new THREE.Vector3(0,.3,0)),air.health<55?0xff7a18:0x333333,6,1.8);
  if(air.health<=0){
    air.dead=true;air.speed*=.25;air.vy=Math.min(air.vy,-4);
    markWrecked(air,'aircraft',air.name); // v84 wreck: no power, falls, removed later, fresh one at the airfield
    explodeAt(air.group.position.clone(),8.5);addCombo(air.name+'を破壊！',1400);
    if(player.aircraft===air)message(air.name+'が大破した！もう動かない。降りて！',3);
  }else if(cause==='melee'||cause==='blade')addCombo(air.name+'を殴った！',180);
}
function updateVehicleDamage(dt){
  const emit=(pos,health,maxHealth,fireT)=>{
    if(pos.distanceToSquared(player.pos)>22500)return fireT;
    fireT-=dt;
    if(fireT<=0){
      const ratio=health/maxHealth;
      if(ratio<.58)puff(pos.clone().add(new THREE.Vector3(rand(-.35,.35),.75,rand(-.35,.35))),ratio<.30?0x222222:0x777777,ratio<.30?3:2,1.15);
      if(ratio<.30)puff(pos.clone().add(new THREE.Vector3(rand(-.3,.3),.65,rand(-.3,.3))),Math.random()<.6?0xff7a18:0xffd23f,3,1.45);
      fireT=ratio<.16?.055:ratio<.30?.10:ratio<.58?.22:.5;
    }
    return fireT;
  };
  for(const car of cars){
    if((car.damage?.head||0)>26&&car.lightMat)car.lightMat.color.setHex(0x2c2c28); // v68 broken lamps stay dark
    if((car.damage?.tail||0)>26&&car.tailMat)car.tailMat.color.setHex(0x331114);
    if(car.health<car.maxHealth*.58||car.dead)car.fireT=emit(car.group.position,Math.max(0,car.health),car.maxHealth,car.fireT||0);
    if(car.dead&&!car.burned){car.burned=true;if(car.paint){car.paint.color.setHex(0x191919);car.paint.roughness=.92;car.paint.clearcoat=0;}
      addGroundDecal(car.group.position.clone().setY(car.group.position.y+.045),'scorch',3.2);}
    if(car.health>0&&car.health<car.maxHealth*.16&&Math.random()<dt*.55)
      damageCar(car,2.2,null,'fire');
  }
  for(const air of aircraft){
    if(air.health<air.maxHealth*.58||air.dead)air.fireT=emit(air.group.position,Math.max(0,air.health),air.maxHealth,air.fireT||0);
    if(air.dead&&!air.burned){air.burned=true;if(air.paint){air.paint.color.setHex(0x191919);air.paint.roughness=.92;air.paint.clearcoat=0;}}
    if(air.rotor&&player.aircraft!==air&&!air.dead)air.rotor.rotation.y+=dt*1.2; // v84 wrecked rotor stops
    if(air.tailRotor&&player.aircraft!==air&&!air.dead)air.tailRotor.rotation.x+=dt*3;
    if(!air.dead&&player.aircraft!==air&&air.group.position.y>2){
      air.vy-=9*dt;air.group.position.y=Math.max(air.kind==='plane'?1.55:1.35,air.group.position.y+air.vy*dt);
      air.speed=lerp(air.speed,0,dt*.7);
      air.group.position.x+=Math.sin(air.angle)*air.speed*dt;air.group.position.z+=Math.cos(air.angle)*air.speed*dt;
    }
  }
}

// Pedestrians / player: articulated procedural humans.
// Near-distance detail (face, fingers, laces, seams) is toggled by LOD so the
// 56 NPCs do not all pay the close-up mesh cost on iPhone.
const peds=[];
function skinTexture(base,blotch){
  return canvasTex(256,256,(x,w,h)=>{
    x.fillStyle=base;x.fillRect(0,0,w,h);
    for(let i=0;i<26;i++){
      const g=x.createRadialGradient(srand(w),srand(h),1,srand(w),srand(h),srand(12,52));
      g.addColorStop(0,blotch);g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,w,h);
    }
    // pores / fine unevenness; also used as a subtle bump map
    for(let i=0;i<55;i++){
      x.fillStyle=srand()<.5?'rgba(90,45,28,.012)':'rgba(255,235,215,.014)';
      x.fillRect(srand(w),srand(h),1.15,1.15);
    }
    x.strokeStyle='rgba(105,58,38,.08)';x.lineWidth=1;
    for(let i=0;i<18;i++){x.beginPath();const y=srand(h);x.moveTo(0,y);x.bezierCurveTo(w*.3,y+srand(-7,7),w*.7,y+srand(-7,7),w,y+srand(-5,5));x.stroke();}
  },2,2);
}
const skinMats=[
  ['#e6b48c','rgba(205,130,92,.09)'],['#d69c6c','rgba(182,104,64,.10)'],
  ['#b87a4f','rgba(142,78,46,.11)'],['#8f5a3c','rgba(104,56,34,.12)']
].map(([base,blotch])=>{
  const tex=skinTexture(base,blotch);
  // v66: opaque standard material. The old physical material (sheen +
  // clearcoat + env) washed people out to a translucent ghost look in
  // bright/cloudy light, especially light clothing seen from behind.
  return new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.0016,roughness:.62,metalness:0,envMapIntensity:.12,transparent:false,opacity:1,depthWrite:true});
});
const lipMats=[0xa97868,0x9a685c,0xb08272].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.62,envMapIntensity:.10,transparent:false,opacity:1,depthWrite:true}));
const eyeWhiteMat=new THREE.MeshStandardMaterial({color:0xe8e2d6,roughness:.42,envMapIntensity:.12,transparent:false,opacity:1,depthWrite:true});
const irisMats=[0x2b1a12,0x4a2b18,0x1f2a2e].map(c=>{
  const tex=canvasTex(64,64,(x,w,h)=>{const g=x.createRadialGradient(32,32,3,32,32,31);g.addColorStop(0,'#050505');g.addColorStop(.34,'#'+c.toString(16).padStart(6,'0'));g.addColorStop(.78,'#6b4326');g.addColorStop(1,'#160d08');x.fillStyle=g;x.fillRect(0,0,w,h);
    x.strokeStyle='rgba(255,220,170,.28)';for(let i=0;i<36;i++){const a=i/36*Math.PI*2;x.beginPath();x.moveTo(32+Math.cos(a)*8,32+Math.sin(a)*8);x.lineTo(32+Math.cos(a)*29,32+Math.sin(a)*29);x.stroke();}});
  tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
  return new THREE.MeshStandardMaterial({map:tex,roughness:.18,envMapIntensity:.35,transparent:false,opacity:1,depthWrite:true});
});
const pupilMat=basicMat(0x050505);
const highlightMat=basicMat(0xffffff);
const nailMat=new THREE.MeshStandardMaterial({color:0xdfbda9,roughness:.5,envMapIntensity:.12,transparent:false,opacity:1,depthWrite:true});
const innerEarMat=stdMat(0xb9785f,.7);
const mouthMat=new THREE.MeshBasicMaterial({color:0x6e4038,transparent:false,opacity:1,depthWrite:true});
const faceLineMat=new THREE.MeshBasicMaterial({color:0x9a6a4c,transparent:false,opacity:1,depthWrite:true});
const phoneMat=new THREE.MeshStandardMaterial({color:0x14181f,roughness:.35,metalness:.25});
function fabricTexture(hex,style){
  return canvasTex(192,192,(x,w,h)=>{
    x.fillStyle=hex;x.fillRect(0,0,w,h);
    // woven cloth
    for(let y=0;y<h;y+=3){x.fillStyle=y%6?'rgba(255,255,255,.045)':'rgba(0,0,0,.055)';x.fillRect(0,y,w,1);}
    for(let xx=0;xx<w;xx+=3){x.fillStyle=xx%6?'rgba(0,0,0,.035)':'rgba(255,255,255,.03)';x.fillRect(xx,0,1,h);}
    noise(x,w,h,700,.012);
    // soft folds: paired shadow/highlight curves
    for(let i=0;i<22;i++){
      const fx=srand(-30,w),fy=srand(h),len=srand(45,150),ang=srand(-.9,.9);
      x.save();x.translate(fx,fy);x.rotate(ang);
      const g=x.createLinearGradient(0,-9,0,9);
      g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.42,'rgba(0,0,0,.11)');g.addColorStop(.58,'rgba(255,255,255,.08)');g.addColorStop(1,'rgba(0,0,0,0)');
      x.fillStyle=g;x.fillRect(0,-9,len,18);x.restore();
    }
    if(style===0){x.fillStyle='rgba(255,255,255,.10)';for(let y=24;y<h;y+=42)x.fillRect(0,y,w,7);}
    if(style===1){x.strokeStyle='rgba(255,255,255,.08)';x.lineWidth=5;for(let xx=18;xx<w;xx+=42){x.beginPath();x.moveTo(xx,0);x.lineTo(xx,h);x.stroke();}}
    if(style===2){x.fillStyle='rgba(0,0,0,.07)';x.fillRect(0,150,w,34);x.fillStyle='rgba(255,255,255,.06)';x.fillRect(0,150,w,3);}
    // stitched seams
    x.strokeStyle='rgba(255,255,255,.38)';x.lineWidth=2;x.setLineDash([7,6]);
    x.beginPath();x.moveTo(18,0);x.lineTo(18,h);x.moveTo(w-18,0);x.lineTo(w-18,h);x.stroke();x.setLineDash([]);
  },2,2);
}
const clothes=[0x36485a,0x74363e,0x46584a,0x99835f,0x4e4a63,0xb3aa99,0x282c32,0x7e553e,0x6a727c,0x364a40,0x828c92,0x443a33,0x607382,0x955c50,0x3e5263,0xa89478,0x54654f,0x75705f].map((c,i)=>{ // v65: wider muted wardrobe
  const tex=fabricTexture('#'+c.toString(16).padStart(6,'0'),i%4);
  return new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.007,roughness:.94,metalness:0,envMapIntensity:.08,transparent:false,opacity:1,depthWrite:true});
});
const denimMats=[0x35485e,0x2b333e,0x565e66,0x3d4046,0x6b6257].map((c,i)=>{
  const tex=fabricTexture('#'+c.toString(16).padStart(6,'0'),1);
  return new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.011,roughness:.95,metalness:0,envMapIntensity:.08,transparent:false,opacity:1,depthWrite:true});
});
function hairTexture(hex){
  return canvasTex(192,192,(x,w,h)=>{
    x.fillStyle=hex;x.fillRect(0,0,w,h);
    for(let i=0;i<980;i++){
      const sx=srand(w),sy=srand(-20,h),len=srand(28,105),bend=srand(-13,13);
      x.strokeStyle=srand()<.24?'rgba(255,235,205,.10)':'rgba(0,0,0,.16)';x.lineWidth=srand(.5,1.15);
      x.beginPath();x.moveTo(sx,sy);x.quadraticCurveTo(sx+bend,sy+len*.55,sx+bend*.4,sy+len);x.stroke();
    }
  },2,2);
}
const hairMats=[0x171412,0x2d1d14,0x4b301c,0x71502f,0x8b8d90,0x241a16,0x5c4632,0xb8b4ac].map(c=>{
  const tex=hairTexture('#'+c.toString(16).padStart(6,'0'));
  return new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.008,roughness:.52,metalness:0,envMapIntensity:.24,transparent:false,opacity:1,depthWrite:true});
});
const shoeMats=[0x24262a,0xf0eee8,0x7a3b2e,0x315a8c,0x59636b].map((c,i)=>{
  const tex=fabricTexture('#'+c.toString(16).padStart(6,'0'),i%3);
  return new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.006,roughness:.55,metalness:0,envMapIntensity:.18,transparent:false,opacity:1,depthWrite:true});
});
const soleMat=new THREE.MeshStandardMaterial({color:0xe9e4d8,roughness:.92,bumpScale:.004});
const contactShadowTex=canvasTex(128,128,(x,w,h)=>{
  x.clearRect(0,0,w,h);const g=x.createRadialGradient(64,64,4,64,64,62);
  g.addColorStop(0,'rgba(0,0,0,.56)');g.addColorStop(.38,'rgba(0,0,0,.36)');g.addColorStop(.72,'rgba(0,0,0,.13)');g.addColorStop(1,'rgba(0,0,0,0)'); // v69: gradient edge restored (was swallowed by a comment)
  x.fillStyle=g;x.fillRect(0,0,w,h);
});
contactShadowTex.wrapS=contactShadowTex.wrapT=THREE.ClampToEdgeWrapping;
const contactShadowMat=new THREE.MeshBasicMaterial({map:contactShadowTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});

// Shared unit geometries: dimensions come from mesh scale, avoiding a new
// geometry for every body-type variation.
const humanGeo={
  sphere:new THREE.SphereGeometry(.5,22,16),
  sphereLow:new THREE.SphereGeometry(.5,14,11),
  capsule:new THREE.CapsuleGeometry(.5,.72,6,12),
  cylinder:new THREE.CylinderGeometry(.5,.5,1,18),
  tapered:new THREE.CylinderGeometry(.42,.55,1,18),
  box:new THREE.BoxGeometry(1,1,1),
  torus:new THREE.TorusGeometry(.5,.075,8,20),
  cone:new THREE.ConeGeometry(.5,1,14)
};
function headGeometry(variant){
  return cachedGeo('humanHead'+variant,()=>{
    const g=new THREE.SphereGeometry(.5,28,22),pos=g.attributes.position;
    const jaw=[.88,.92,.86,.95,.90,.94,.87,.91][variant%8],fore=[.98,1.0,.97,1.01,.99,.96,1.02,.98][variant%8];
    for(let i=0;i<pos.count;i++){
      let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const t=clamp((.18-y)/.68,0,1);              // forehead -> jaw/chin taper
      x*=lerp(fore,jaw,t*t);
      // Temples narrow slightly, cheekbones keep a little width, jaw is not a ball.
      const cheek=Math.exp(-Math.pow((y+.08)/.16,2)),temple=Math.exp(-Math.pow((y-.22)/.13,2));
      x*=1+cheek*.035-temple*.045;
      if(y<-.28)z*=lerp(1,.93,clamp((-y-.28)/.22,0,1)); // v72 chin only slightly back (was .84: lips/chin stacked as bumps in profile)
      if(z>0){ // v72 facial profile bands: forehead and eye sockets sit back, mouth area eases in
        z*=1-.018*Math.exp(-Math.pow((y-.30)/.14,2))-.022*Math.exp(-Math.pow((y-.07)/.10,2))-.030*Math.exp(-Math.pow((y+.30)/.11,2));
      }
      if(z<0)z*=y>.05?.96:.90;                    // occiput and flatter back of skull
      if(y>.30)z*=.97;
      pos.setXYZ(i,x,y,z);
    }
    g.computeVertexNormals();return g;
  });
}
function torsoGeometry(){
  return cachedGeo('humanTorso',()=>{
    const pts=[];
    // pelvis -> waist -> ribs -> chest -> shoulder line (unit height)
    [[.31,0],[.40,.05],[.415,.13],[.40,.24],[.368,.38],[.375,.50],[.42,.62],[.472,.76],[.462,.87],[.40,.95],[.30,.99],[.21,1]].forEach(p=>pts.push(new THREE.Vector2(p[0],p[1])));
    return new THREE.LatheGeometry(pts,22);
  });
}
let activeHumanLists=null;
function part(geo,mat,parent,x=0,y=0,z=0,sx=1,sy=1,sz=1,detail=false){
  const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);
  m.castShadow=!detail;m.receiveShadow=true;parent.add(m);
  if(detail){
    m.userData.detail=detail;
    if(activeHumanLists)(detail===2?activeHumanLists.medium:activeHumanLists.detail).push(m);
  }
  return m;
}
function limbSegment(parent,mat,rTop,rBottom,len,detail=false){
  // Slightly tapered, rounded limb rather than a plain capsule.
  const g=new THREE.Group();parent.add(g);
  const main=part(humanGeo.capsule,mat,g,0,-len/2,0,rTop*2,len,rTop*2,detail);
  // Muscle / cloth belly in the upper third; medium LOD only, shared geometry.
  const belly=part(humanGeo.sphere,mat,g,0,-len*.34,-rTop*.10,rTop*2.08,len*.58,rTop*1.92,2);
  belly.rotation.x=.035;
  part(humanGeo.sphereLow,mat,g,0,-len+.015,0,rBottom*2,rBottom*1.65,rBottom*2,detail);
  return {group:g,main};
}
function addHand(wrist,skin,side,grip=false,detailList){
  const hand=new THREE.Group();hand.position.set(0,-.035,.005);wrist.add(hand);
  if(activeHumanLists?.crowd){ // palm + finger block + thumb (detail LOD)
    part(humanGeo.sphere,skin,hand,0,-.055,0,.098,.134,.048);
    const fb=part(humanGeo.sphere,skin,hand,0,-.135,.008,.082,grip?.07:.105,.042,true);
    fb.rotation.x=grip?.9:.14;detailList.push(fb);
    const th=part(humanGeo.capsule,skin,hand,side*.045,-.085,.016,.022,.085,.020,true);
    th.rotation.z=side*(grip?.9:.55);detailList.push(th);
    return {hand,fingers:[],thumb:th};
  }
  part(humanGeo.sphere,skin,hand,0,-.055,0,.098,.134,.048);
  part(humanGeo.sphereLow,skin,hand,side*.027,-.034,.013,.054,.078,.037,true); // thenar palm
  part(humanGeo.sphereLow,skin,hand,-side*.025,-.070,.010,.045,.082,.034,true); // hypothenar palm
  const fingers=[];
  const lengths=[.050,.064,.060,.046];
  for(let i=0;i<4;i++){
    const fx=(i-1.5)*.0205;
    const finger=new THREE.Group();finger.position.set(fx,-.112,.006);hand.add(finger);
    const curl=grip?1.55:.16+i*.025;
    finger.rotation.x=curl;
    part(humanGeo.sphereLow,skin,finger,0,-.004,.004,.019,.018,.017,true); // knuckle
    part(humanGeo.capsule,skin,finger,0,-lengths[i]/2,0,.020,lengths[i],.0185,true);
    const mid=new THREE.Group();mid.position.y=-lengths[i];mid.rotation.x=grip?1.05:.18;finger.add(mid);
    part(humanGeo.capsule,skin,mid,0,-.014,0,.0175,.030,.0165,true);
    const tip=new THREE.Group();tip.position.y=-.034;tip.rotation.x=grip?.72:.16;mid.add(tip);
    part(humanGeo.capsule,skin,tip,0,-.011,0,.015,.023,.014,true);
    const nail=part(humanGeo.sphereLow,nailMat,tip,0,-.024,.007,.011,.016,.0035,true);
    fingers.push(finger);detailList.push(finger);
  }
  const thumb=new THREE.Group();thumb.position.set(side*.043,-.055,.014);thumb.rotation.z=side*(grip?.95:.62);thumb.rotation.x=grip?.75:.28;hand.add(thumb);
  part(humanGeo.capsule,skin,thumb,0,-.030,0,.023,.060,.021,true);
  const thumbTip=new THREE.Group();thumbTip.position.y=-.066;thumbTip.rotation.x=grip?.55:.14;thumb.add(thumbTip);
  part(humanGeo.capsule,skin,thumbTip,0,-.015,0,.016,.032,.015,true);
  part(humanGeo.sphereLow,nailMat,thumbTip,0,-.027,.008,.013,.017,.004,true);
  detailList.push(thumb);
  return {hand,fingers,thumb};
}
function addShoe(ankle,shoeMat,detailList){
  const shoe=new THREE.Group();ankle.add(shoe);
  if(activeHumanLists?.crowd){
    part(humanGeo.sphere,soleMat,shoe,0,-.058,.045,.112,.035,.285);
    part(humanGeo.sphere,shoeMat,shoe,0,-.026,.075,.104,.082,.245);
    const tc=part(humanGeo.sphere,soleMat,shoe,0,-.038,.155,.096,.052,.075,true);detailList.push(tc);
    return shoe;
  }
  // sole, heel, rounded toe box, upper and tongue
  part(humanGeo.sphere,soleMat,shoe,0,-.058,.045,.112,.035,.285);
  part(humanGeo.box,soleMat,shoe,0,-.064,-.055,.104,.038,.105,2);
  part(humanGeo.sphere,shoeMat,shoe,0,-.026,.075,.104,.082,.245);
  part(humanGeo.sphere,shoeMat,shoe,0,-.018,-.045,.098,.105,.13,2);
  const tongue=part(humanGeo.box,shoeMat,shoe,0,.018,.018,.062,.018,.105,true);tongue.rotation.x=-.42;
  for(let i=0;i<4;i++){
    const lace=part(humanGeo.cylinder,soleMat,shoe,0,.018+i*.004,.058-i*.026,.072,.007,.007,true);
    lace.rotation.z=Math.PI/2;lace.rotation.y=(i%2?.16:-.16);detailList.push(lace);
  }
  const toeCap=part(humanGeo.sphere,soleMat,shoe,0,-.038,.155,.096,.052,.075,true);detailList.push(toeCap,tongue);
  for(const side of[-1,1]){
    const panel=part(humanGeo.sphere,shoeMat,shoe,side*.047,-.026,.015,.020,.064,.190,true);
    panel.rotation.x=-.08;detailList.push(panel);
  }
  for(let i=0;i<5;i++){
    const tread=part(humanGeo.box,soleMat,shoe,0,-.082,-.075+i*.052,.092,.010,.020,true);
    tread.rotation.y=(i%2?.10:-.10);detailList.push(tread);
  }
  return shoe;
}
function addHair(headGroup,style,mat,headW,headH,detailList){
  const hair=new THREE.Group();headGroup.add(hair);
  if(style==='bald')return hair;
  // Offset back/up so the hair volume does not swallow eyes, brows and nose.
  const cap=part(humanGeo.sphere,mat,hair,0,.065,-headW*.12,headW*1.05,headH*.94,headW*1.02); // v72 no helmet block over the face in profile
  cap.scale.y=headH*(style==='buzz'?.78:.94);
  cap.rotation.x=-.045;
  // Layered crown clumps break up the helmet silhouette (medium LOD).
  if(style!=='buzz'&&!activeHumanLists?.crowd)for(let i=-2;i<=2;i++){
    const crown=part(humanGeo.capsule,mat,hair,i*headW*.15,headH*.34,-headW*.15,headW*.19,headH*.26,headW*.28,2);
    crown.rotation.set(.42,i*.10,i*.16);
  }
  // Flatten the face opening by adding a forehead fringe / hairline pieces.
  if(style!=='buzz'){
    for(let i=-3;i<=3&&!activeHumanLists?.crowd;i++){
      const clump=part(humanGeo.capsule,mat,hair,i*headW*.102,headH*(.345-Math.abs(i)*.010),headW*.40,.034,headH*(style==='long'||style==='bob'?.24:.15),.016,true);
      clump.rotation.z=i*.085;clump.rotation.x=.24;detailList.push(clump);
    }
    for(const side of[-1,1]){
      const sidePanel=part(humanGeo.sphere,mat,hair,side*headW*.44,headH*.02,-headW*.08,.038,headH*(style==='long'?.80:style==='bob'?.60:.34),headW*.56,2); // v72 thinner, higher: ear and jaw stay visible
      sidePanel.rotation.z=side*.05;
      const sideburn=activeHumanLists?.crowd?null:part(humanGeo.capsule,mat,hair,side*headW*.455,headH*.07,headW*.27,.011,headH*.15,.010,true);
      if(sideburn){sideburn.rotation.z=side*.04;detailList.push(sideburn);}
    }
  }
  if(style==='bob'||style==='long'){
    const back=part(humanGeo.capsule,mat,hair,0,-headH*(style==='long'?.72:.42),-headW*.43,headW*.82,headH*(style==='long'?1.35:.82),.075,2);
    back.rotation.x=.05;
    // strand ridges down the back
    for(let i=-3;i<=3&&!activeHumanLists?.crowd;i++){
      const strand=part(humanGeo.capsule,mat,hair,i*headW*.095,-headH*.48,-headW*.485,.018,headH*.82,.014,true);
      strand.rotation.z=i*.035;detailList.push(strand);
    }
  }
  if(style==='ponytail'){
    const tail=part(humanGeo.capsule,mat,hair,0,-headH*.48,-headW*.52,.075,headH*1.05,.075,2);
    tail.rotation.x=.22;
    part(humanGeo.torus,choice(clothes),hair,0,headH*.12,-headW*.47,.075,.075,.075,true).rotation.x=.35;
  }
  if(style==='bun'){
    part(humanGeo.sphere,mat,hair,0,headH*.40,-headW*.40,.082,.074,.082,2);
    const back=part(humanGeo.capsule,mat,hair,0,-headH*.20,-headW*.44,headW*.72,headH*.58,.06,2);
  }
  if(style==='part'){
    const sweep=part(humanGeo.sphere,mat,hair,-headW*.10,headH*.34,headW*.22,headW*.72,headH*.30,headW*.62,true);
    sweep.rotation.z=.16;detailList.push(sweep);
  }
  return hair;
}
function addFace(headGroup,skin,lip,iris,headW,headH,detailList,age=0,browMat=null){
  const face=new THREE.Group();headGroup.add(face);
  const z=headW*.527; // head surface is ~.52*headW; features must sit ON it, not inside
  // cheekbones, jaw and chin (same skin, very shallow relief)
  for(const side of[-1,1]){
    if(activeHumanLists?.crowd)break;
    const cheek=part(humanGeo.sphere,skin,face,side*headW*.265,-headH*.10,z*.76,.036,.026,.008,true);
    const jaw=part(humanGeo.sphere,skin,face,side*headW*.225,-headH*.33,z*.68,.030,.040,.010,true);
    const socket=part(humanGeo.sphere,skin,face,side*headW*.200,headH*.082,z*.82,.033,.020,.006,true);
    detailList.push(cheek,jaw,socket);
  }
  const chin=activeHumanLists?.crowd?null:part(humanGeo.sphere,skin,face,0,-headH*.42,z*.74,.040,.028,.012,true); // v72 shallow: no second bump under the lips
if(chin)detailList.push(chin);
  // nose: bridge, tip and nostril wings
  const bridge=part(humanGeo.capsule,skin,face,0,headH*.02,headW*.505,.010,headH*.22,.012,true);bridge.rotation.x=.20; // v72 sloped bridge into the tip
  const tip=part(humanGeo.sphere,skin,face,0,-headH*.13,headW*.555,.020,.018,.026,true); // defined tip, smooth in profile
  detailList.push(bridge,tip);
  for(const side of[-1,1]){
    if(activeHumanLists?.crowd)break;
    const wing=part(humanGeo.sphereLow,skin,face,side*.015,-headH*.155,headW*.52,.014,.012,.012,true);
    const nostril=part(humanGeo.sphereLow,mouthMat,face,side*.0075,-headH*.172,headW*.535,.004,.003,.003,true);
    detailList.push(wing,nostril);
  }
  // eyes with whites, iris, pupil, highlight, lids and brows
  const eyes=[];
  for(const side of[-1,1]){
    const eye=new THREE.Group();eye.position.set(side*headW*.198,headH*.072,z*.855); // v72 eyes sit in the socket, not on stalks
    face.add(eye);
    part(humanGeo.sphere,eyeWhiteMat,eye,0,0,0,.023,.011,.005,true);
    part(humanGeo.sphereLow,iris,eye,0,0,.004,.010,.010,.003,true);
    if(!activeHumanLists?.crowd)part(humanGeo.sphereLow,pupilMat,eye,0,0,.0065,.005,.005,.002,true);
    if(!activeHumanLists?.crowd)part(humanGeo.sphereLow,highlightMat,eye,.0035,.004,.0085,.0018,.0018,.0012,true);
    const lid=activeHumanLists?.crowd?null:part(humanGeo.capsule,skin,eye,0,.0105,.004,.027,.0032,.0032,true); // v77 skin eyelid, not a brown bar
    if(lid){lid.rotation.z=side*.06;detailList.push(lid);}
    const brow=part(humanGeo.capsule,browMat||hairMats[2],face,side*headW*.198,headH*.158,z*.875,.035,.0035,.0035,true);
    brow.rotation.z=side*-.10;brow.rotation.y=side*.12;
    eyes.push(eye);detailList.push(eye,brow);if(lid)detailList.push(lid);
  }
  // lips and mouth line
  const upper=part(humanGeo.sphere,lip,face,0,-headH*.282,z*.855,.027,.005,.005,true);
  const lower=part(humanGeo.sphere,lip,face,0,-headH*.312,z*.86,.025,.007,.006,true);
  const mouth=part(humanGeo.box,mouthMat,face,0,-headH*.298,z*.88,.028,.0018,.0018,true);
  const philtrum=activeHumanLists?.crowd?null:part(humanGeo.capsule,skin,face,0,-headH*.222,z*.88,.007,headH*.07,.004,true); // v72 lips flush with the profile line
  detailList.push(upper,lower,mouth);if(philtrum)detailList.push(philtrum);
  if(age>.55){ // faint nasolabial / forehead lines for older NPCs
    for(const side of[-1,1]){
      const line=part(humanGeo.capsule,faceLineMat,face,side*.040,-headH*.22,z*.93,.004,headH*.18,.003,true);
      line.rotation.z=side*.28;detailList.push(line);
    }
  }
  // ears with inner-ear relief
  for(const side of[-1,1]){
    const ear=part(humanGeo.sphere,skin,face,side*headW*.455,-headH*.015,-headW*.02,.016,.046,.032,true);
    const inner=activeHumanLists?.crowd?null:part(humanGeo.sphereLow,innerEarMat,face,side*headW*.47,-headH*.01,-headW*.015,.006,.024,.017,true); // v72 ears flush, not wings
    detailList.push(ear);if(inner)detailList.push(inner);
  }
  return {face,eyes,mouth,upperLip:upper,lowerLip:lower};
}
function makeHuman(opts={}){
  const detailList=[],mediumList=[];
  const previousLists=activeHumanLists;activeHumanLists={detail:detailList,medium:mediumList,crowd:!!opts.crowd};
  const crowd=!!opts.crowd; // v76 crowd rig: micro-detail skipped, face/hair/hands stay readable
  const group=new THREE.Group();
  const body=new THREE.Group();group.add(body);
  const shadow=new THREE.Mesh(planeGeo(.72,1.04),contactShadowMat);
  shadow.rotation.x=-Math.PI/2;shadow.position.set(0,.035,.035);shadow.renderOrder=1;group.add(shadow);

  const height=opts.height??rand(1.52,1.87);
  const build=opts.build??rand(.80,1.24); // v65: wider body variety          // slim -> broad
  const female=opts.female??(Math.random()<.48);
  const shoulderW=(female?.386:.438)*build*rand(.96,1.04);
  const hipW=(female?.348:.318)*build*rand(.96,1.05);
  const legLen=height*rand(.455,.476);
  const hipY=legLen+.055;
  const torsoLen=height-hipY-.345;
  const headH=rand(.228,.252)*(height/1.72),headW=headH*rand(.73,.80);
  const skin=opts.skin||choice(skinMats);
  const top=opts.top||choice(clothes);
  const bottom=opts.bottom||choice(denimMats);
  const hairMat=opts.hair||choice(hairMats);
  const shoeMat=opts.shoe||choice(shoeMats);
  const style=opts.style||choice(['shirt','jacket','hoodie','dress','shirt','jacket']);
  const hairStyle=opts.hairStyle||(female?choice(['long','bob','ponytail','bun','part']):choice(['short','part','buzz','short','bald']));
  const age=opts.age??Math.random();
  let secondaryBag=null,secondaryBackpack=null;

  const hips=new THREE.Group();hips.position.y=hipY;body.add(hips);
  // pelvis / trousers seat / skirt
  const pelvis=part(humanGeo.sphere,bottom,hips,0,.015,0,hipW,.24,hipW*.72);
  pelvis.userData.kind='ped';
  const waist=part(humanGeo.cylinder,bottom,hips,0,.105,0,hipW*.92,.11,hipW*.68,2);
  if(style==='dress'){
    const skirt=part(humanGeo.tapered,top,hips,0,-.16,0,hipW*1.55,.42,hipW*1.28);
    skirt.rotation.x=Math.PI; // flare downward
  }else{
    // belt, buckle, fly and front pockets
    const belt=part(humanGeo.cylinder,darkMat,hips,0,.145,0,hipW*.96,.045,hipW*.72,true);
    detailList.push(belt);
    if(!crowd){
      const buckle=part(humanGeo.box,steelMat,hips,0,.145,hipW*.365,.055,.035,.012,true);
      const fly=part(humanGeo.box,bottom,hips,0,.015,hipW*.355,.018,.15,.010,true);
      detailList.push(buckle,fly);
    }
    for(const side of[-1,1]){
      if(crowd)break;
      const pocket=part(humanGeo.box,bottom,hips,side*hipW*.30,.055,hipW*.315,.085,.105,.012,true);
      pocket.rotation.z=side*.18;detailList.push(pocket);
    }
  }

  const spine=new THREE.Group();spine.position.y=.10;hips.add(spine);
  const torsoMesh=part(torsoGeometry(),top,spine,0,0,0,shoulderW,torsoLen,shoulderW*.66);
  torsoMesh.userData.kind='ped';
  // chest volume / bust / belly according to build
  const chest=part(humanGeo.sphere,top,spine,0,torsoLen*.68,.018,shoulderW*.88,torsoLen*.48,shoulderW*.58,2);
  if(female)for(const side of[-1,1])part(humanGeo.sphere,top,spine,side*shoulderW*.19,torsoLen*.63,shoulderW*.27,.13,.15,.11,true);
  if(build>1.08)part(humanGeo.sphere,top,spine,0,torsoLen*.30,shoulderW*.20,shoulderW*.72,torsoLen*.42,shoulderW*.48,true);
  const chestRig=new THREE.Group();chestRig.position.y=torsoLen*.72;spine.add(chestRig);
  // collar, zipper/buttons, pockets and cloth wrinkle ridges
  const collar=part(humanGeo.torus,top,chestRig,0,torsoLen*.245,.005,shoulderW*.43,shoulderW*.34,shoulderW*.43,true);
  collar.rotation.x=Math.PI/2;collar.scale.z=.72;detailList.push(collar);
  if(style==='jacket'||style==='hoodie'){
    const zip=part(humanGeo.box,darkMat,spine,0,torsoLen*.52,shoulderW*.335,.018,torsoLen*.82,.012,true);
    detailList.push(zip);
    if(style==='hoodie'){
      const hood=part(humanGeo.sphere,top,chestRig,0,torsoLen*.20,-shoulderW*.34,shoulderW*.52,torsoLen*.34,shoulderW*.34,2);
      const pouch=part(humanGeo.box,top,spine,0,torsoLen*.20,shoulderW*.325,shoulderW*.48,torsoLen*.22,.025,true);
      detailList.push(pouch);
    }
  }else if(style!=='dress'){
    for(let i=0;i<4&&!crowd;i++){
      const btn=part(humanGeo.cylinder,whiteMat,spine,0,torsoLen*(.78-i*.17),shoulderW*.345,.018,.008,.018,true);
      btn.rotation.x=Math.PI/2;detailList.push(btn);
    }
  }
  for(const side of[-1,1]){
    if(crowd)break;
    const pocket=part(humanGeo.box,top,spine,side*shoulderW*.27,torsoLen*.58,shoulderW*.315,shoulderW*.24,torsoLen*.17,.018,true);
    pocket.rotation.z=side*.04;detailList.push(pocket);
  }
  for(let i=0;i<5&&!crowd;i++){
    const wrinkle=part(humanGeo.torus,top,spine,rand(-.025,.025),torsoLen*(.18+i*.13),shoulderW*.30,shoulderW*rand(.42,.62),.035,.035,true);
    wrinkle.rotation.x=Math.PI/2+rand(-.12,.12);wrinkle.rotation.z=rand(-.16,.16);detailList.push(wrinkle);
  }
  // Layered clothing cues: inner collar, jacket lapels / hoodie cords, side seams.
  const innerCollar=crowd?null:part(humanGeo.torus,whiteMat,chestRig,0,torsoLen*.232,shoulderW*.10,shoulderW*.30,shoulderW*.20,shoulderW*.30,true);
  if(innerCollar){innerCollar.rotation.x=Math.PI/2;innerCollar.scale.z=.62;detailList.push(innerCollar);}
  if(style==='jacket'&&!crowd){
    for(const side of[-1,1]){
      const lapel=part(humanGeo.box,top,chestRig,side*shoulderW*.15,torsoLen*.10,shoulderW*.345,shoulderW*.17,torsoLen*.34,.018,true);
      lapel.rotation.set(-.08,side*.16,side*.24);detailList.push(lapel);
    }
  }
  if(style==='hoodie'&&!crowd)for(const side of[-1,1]){
    const cord=part(humanGeo.capsule,whiteMat,chestRig,side*shoulderW*.11,torsoLen*.05,shoulderW*.365,.014,torsoLen*.28,.014,true);
    cord.rotation.z=side*.08;detailList.push(cord);
  }
  for(const side of[-1,1]){
    if(crowd)break;
    const seam=part(humanGeo.capsule,top,spine,side*shoulderW*.43,torsoLen*.48,0,.012,torsoLen*.72,.012,true);
    detailList.push(seam);
  }
  if(!crowd){const hem=part(humanGeo.cylinder,top,spine,0,.025,0,hipW*1.02,.075,hipW*.74,true);detailList.push(hem);}
  if(opts.backpack){
    const pack=part(humanGeo.sphere,opts.backpackMat||choice(clothes),spine,0,torsoLen*.55,-shoulderW*.42,shoulderW*.72,torsoLen*.62,shoulderW*.38,2);secondaryBackpack=pack;pack.userData.baseRotZ=0;
    const flap=crowd?null:part(humanGeo.box,opts.backpackMat||top,spine,0,torsoLen*.72,-shoulderW*.60,shoulderW*.52,torsoLen*.28,.035,true);
    if(flap)detailList.push(flap);
    for(const side of[-1,1]){
      if(crowd)break;
      const strap=part(humanGeo.torus,darkMat,chestRig,side*shoulderW*.30,torsoLen*.08,0,.16,.24,.16,true);
      strap.rotation.y=Math.PI/2;detailList.push(strap);
    }
  }
  if(opts.bag){
    const bagSide=Math.random()<.5?-1:1;
    const bag=part(humanGeo.sphere,choice(clothes),hips,bagSide*(hipW*.62),-.02,-.02,.20,.30,.11,2);secondaryBag=bag;bag.userData.baseY=-.02;
    const strap=crowd?null:part(humanGeo.capsule,darkMat,spine,bagSide*shoulderW*.18,torsoLen*.52,shoulderW*.30,.018,torsoLen*.95,.018,true);
    if(strap){strap.rotation.z=bagSide*.62;detailList.push(strap);}
  }

  // neck, trapezius and head
  const neckRig=new THREE.Group();neckRig.position.y=torsoLen*.27;chestRig.add(neckRig);
  for(const side of[-1,1]){
    if(crowd)break;
    const trap=part(humanGeo.sphere,top,neckRig,side*shoulderW*.25,-.030,-.01,shoulderW*.48,.13,shoulderW*.46,true);
    trap.rotation.z=side*-.28;detailList.push(trap);
  }
  const neck=part(humanGeo.tapered,skin,neckRig,0,.038,0,.118,.155,.118);
  if(!crowd){const adam=part(humanGeo.sphereLow,skin,neckRig,0,.035,.052,.035,.045,.030,true);detailList.push(adam);}
  const headRig=new THREE.Group();headRig.position.y=.132;neckRig.add(headRig);
  const head=part(headGeometry(opts.headVariant??Math.floor(rand(8))),skin,headRig,0,headH*.34,0,headW,headH,headW*1.04);
  head.userData.kind='ped';
  const faceInfo=addFace(headRig,skin,choice(lipMats),choice(irisMats),headW,headH,detailList,age,hairMat);
  faceInfo.face.position.y=headH*.34;
  const hair=addHair(headRig,hairStyle,hairMat,headW,headH,detailList);
  hair.position.y=headH*.36;
  if(opts.cap||(!opts.noCap&&Math.random()<.13)){
    const capMat=opts.capMat||choice(clothes);
    const crown=part(humanGeo.sphere,capMat,headRig,0,headH*.60,-.008,headW*1.02,headH*.44,headW*1.04,2);
    const band=part(humanGeo.cylinder,capMat,headRig,0,headH*.42,0,headW*1.0,headH*.13,headW*1.02,2);
    const brim=part(humanGeo.sphere,opts.capBrimMat||capMat,headRig,0,headH*.45,headW*.55,headW*.78,.018,headW*.52,2); // v72 cap no longer swallows the head
    const button=part(humanGeo.sphereLow,capMat,headRig,0,headH*.88,0,.035,.025,.035,true);detailList.push(button);
    if(opts.policeCap){
      const badge=part(humanGeo.cylinder,steelMat,headRig,0,headH*.50,headW*.525,.045,.014,.045,true);
      badge.rotation.x=Math.PI/2;detailList.push(badge);
    }
  }
  if(!crowd&&Math.random()<.10){ // glasses
    for(const side of[-1,1]){
      const lens=part(humanGeo.torus,darkMat,headRig,side*headW*.198,headH*.412,headW*.50,.058,.048,.010,true);
      detailList.push(lens);
    }
    const bridgeBar=part(humanGeo.box,darkMat,headRig,0,headH*.425,headW*.505,.050,.007,.007,true);detailList.push(bridgeBar);
  }

  // arms: shoulder ball, upper arm, elbow, forearm, wrist and detailed hand
  const rig={group,body,shadow,hips,spine,chest:chestRig,neck:neckRig,head:headRig,headMesh:head,torso:torsoMesh,pelvis,
    detailList,mediumList,baseHipY:hipY,height,build,female,phaseSeed:rand(10),crouchAmt:0,fallSeed:rand(10),hair,hairBaseY:headH*.36,gripRight:!!opts.gripRight,gaitRun:0,gaitAsym:rand(-.018,.018),posture:opts.posture??rand(-.012,.035),shoulderSlope:rand(-.018,.018),eyes:faceInfo.eyes,mouth:faceInfo.mouth,upperLip:faceInfo.upperLip,lowerLip:faceInfo.lowerLip,bagMesh:secondaryBag,backpackMesh:secondaryBackpack};
  const longSleeve=style!=='dress'&&Math.random()<.72;
  for(const side of[-1,1]){
    const key=side<0?'L':'R';
    const shoulder=new THREE.Group();shoulder.position.set(side*shoulderW*.52,torsoLen*.20+(side<0?rig.shoulderSlope:-rig.shoulderSlope),0);chestRig.add(shoulder);
    part(humanGeo.sphere,top,shoulder,0,-.015,0,.162,.172,.158,2);
    const shoulderSeam=crowd?null:part(humanGeo.torus,top,shoulder,side*.018,-.045,0,.128,.128,.128,true);if(shoulderSeam){shoulderSeam.rotation.y=Math.PI/2;detailList.push(shoulderSeam);}
    const upperLen=height*rand(.158,.171),foreLen=height*rand(.139,.151);
    limbSegment(shoulder,top,.058*build,.047*build,upperLen);
    // sleeve folds / cuff
    for(let i=0;i<3&&!crowd;i++){
      const fold=part(humanGeo.torus,top,shoulder,0,-upperLen*(.28+i*.22),0,.105*build,.028,.105*build,true);
      fold.rotation.x=Math.PI/2;detailList.push(fold);
    }
    const elbow=new THREE.Group();elbow.position.y=-upperLen;shoulder.add(elbow);
    part(humanGeo.sphereLow,longSleeve?top:skin,elbow,0,0,-.012,.088*build,.088*build,.088*build,true);
    limbSegment(elbow,longSleeve?top:skin,.046*build,.034*build,foreLen);
    if(longSleeve){
      const cuff=part(humanGeo.cylinder,top,elbow,0,-foreLen+.025,0,.082*build,.055,.082*build,true);detailList.push(cuff);
    }
    const wrist=new THREE.Group();wrist.position.y=-foreLen;elbow.add(wrist);
    const handInfo=addHand(wrist,skin,side,!!opts.gripRight&&side>0,detailList);
    rig['shoulder'+key]=shoulder;rig['shoulderBaseY'+key]=shoulder.position.y;rig['elbow'+key]=elbow;rig['wrist'+key]=wrist;rig['hand'+key]=handInfo;
    // relaxed anatomical arm hang
    shoulder.rotation.z=side*.075;
  }
  // legs: thigh, knee, shin/calf, ankle, shoe with toe roll
  for(const side of[-1,1]){
    const key=side<0?'L':'R';
    const hip=new THREE.Group();hip.position.set(side*hipW*.31,-.015,0);hips.add(hip);
    const thighLen=legLen*.52,shinLen=legLen*.48;
    const legMat=style==='dress'?skin:bottom;
    limbSegment(hip,legMat,.082*build,.058*build,thighLen);
    if(style!=='dress'&&!crowd){
      const crease=part(humanGeo.box,bottom,hip,0,-thighLen*.52,.072*build,.012,thighLen*.78,.008,true);
      const sideSeam=part(humanGeo.capsule,bottom,hip,side*.078*build,-thighLen*.52,0,.009,thighLen*.80,.009,true);
      detailList.push(crease,sideSeam);
    }
    const knee=new THREE.Group();knee.position.y=-thighLen;hip.add(knee);
    part(humanGeo.sphereLow,legMat,knee,0,0,.018,.105*build,.105*build,.105*build,true);
    limbSegment(knee,legMat,.055*build,.036*build,shinLen);
    // calf muscle bulge
    part(humanGeo.sphere,legMat,knee,0,-shinLen*.28,-.035,.105*build,shinLen*.48,.095*build,true);
    if(style!=='dress'&&!crowd){
      const cuff=part(humanGeo.cylinder,bottom,knee,0,-shinLen+.035,0,.092*build,.07,.092*build,true);detailList.push(cuff);
    }
    const ankle=new THREE.Group();ankle.position.y=-shinLen;ankle.position.z=-.018;knee.add(ankle);
    part(humanGeo.cylinder,skin,ankle,0,.018,0,.062,.075,.062,true);
    if(!crowd){const sock=part(humanGeo.cylinder,whiteMat,ankle,0,-.018,0,.068,.045,.068,true);detailList.push(sock);}
    const shoe=addShoe(ankle,shoeMat,detailList);
    rig['hip'+key]=hip;rig['knee'+key]=knee;rig['ankle'+key]=ankle;rig['shoe'+key]=shoe;
  }
  // Dimensions already use the requested height; do not scale twice.
  group.scale.set(1,1,1);
  rig.castMeshes=[];body.traverse(o=>{if(o.isMesh&&o.castShadow)rig.castMeshes.push(o);});
  rig.setDetail=(visible,medium=visible)=>{
    for(const d of detailList)d.visible=visible;
    for(const d of mediumList)d.visible=medium;
  };
  rig.setCastShadow=visible=>{for(const m of rig.castMeshes)m.castShadow=visible;};
  rig.setDetail(false,false);
  activeHumanLists=previousLists;
  return rig;
}
const GAIT_KEYS={
  // Keys: contact, loading, mid-stance, toe-off, swing recovery, late swing.
  // Angles are anatomical: hip flexion forward, knee flexion backward,
  // ankle positive = plantar-flexion (toe down / push-off). Amplitudes are
  // matched to the actual travel speed below so the planted foot does not skate.
  hipWalk:[.36,.26,.02,-.26,-.07,.26],
  hipRun:[.56,.42,.03,-.42,-.06,.46],
  kneeWalk:[.04,.12,.07,.27,.55,.12],
  kneeRun:[.28,.44,.30,.50,1.08,.28],
  ankleWalk:[-.10,-.02,.06,.36,.02,-.12],
  ankleRun:[-.06,.12,.20,.44,.03,-.08]
};
// Walk stance lasts ~60% of the cycle; running stance only ~34%, followed by
// flight. Sharing one timing made the planted foot drag/skate while running.
const GAIT_U_WALK=[0,.15,.36,.60,.76,.90,1];
const GAIT_U_RUN=[0,.09,.20,.34,.56,.80,1];
function smoothstep(a,b,v){const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);}
// One punch, four beats: raise the guard, coil/wind up, strike fast with a
// brief hold at full extension, then recover to the guard before relaxing.
// The old single sine made the arm snap out and back in ~0.3s with the hit
// landing before the fist arrived, which read as a weird twitch.
function punchCurve(age,dur){
  if(!(age>=0)||!(dur>0)||age>dur)return{guard:0,windup:0,extend:0,phase:1};
  const p=age/dur;
  const guard=smoothstep(0,.16,p)*(1-smoothstep(.82,1,p));
  const windup=p<.30?smoothstep(0,.30,p):1-smoothstep(.30,.50,p);
  let extend;
  if(p<.30)extend=0;
  else if(p<.50){const t=(p-.30)/.20;extend=1-Math.pow(1-t,3);} // fast strike, decelerates into the target
  else if(p<.60)extend=1; // short hold so the hit reads
  else extend=1-smoothstep(.60,.94,p); // slower recovery to guard
  return{guard,windup,extend,phase:p};
}
function gaitKey(keys,u,times=GAIT_U_WALK){
  u=((u%1)+1)%1;
  let i=0;while(i<times.length-2&&u>times[i+1])i++;
  const t=(u-times[i])/(times[i+1]-times[i]);
  const e=t*t*(3-2*t); // smooth velocity at every key, no robotic snaps
  return lerp(keys[i],keys[(i+1)%keys.length],e);
}
function gaitCadence(speed,runAmt=0){
  // Steps/sec from speed: ~0.84m steps walking, ~1.62m steps running.
  const walk=clamp(1.78+speed*.13,1.78,2.05),run=clamp(2.42+speed*.085,2.42,2.88);
  return lerp(walk,run,clamp(runAmt,0,1));
}
function poseHuman(rig,o={}){
  const phase=o.phase||0,speed=clamp(o.speed??0,0,1.35),moving=clamp(o.moving??speed,0,1);
  const crouch=clamp(o.crouch||0,0,1),seated=clamp(o.seated||0,0,1)*(1-clamp(o.fall||0,0,1)),handsUp=clamp(o.handsUp||0,0,1),aim=clamp(o.aim||0,0,1);
  const fall=clamp(o.fall||0,0,1),idle=o.idle||0,lean=o.lean||0,stumble=o.stumble||0,air=clamp(o.air||0,0,1);
  const turnLean=clamp(o.turn||0,-.16,.16),lookYaw=clamp(o.lookYaw||0,-.65,.65),lookPitch=clamp(o.lookPitch||0,-.55,.55);
  const accelLean=clamp(o.accel||0,-1,1); // + starting/accelerating, - braking
  const fatigue=clamp(o.fatigue||0,0,1); // low stamina: drooped shoulders/head, smaller arm swing
  const turnStep=clamp(o.turnStep||0,0,1)*(1-moving)*(1-crouch)*(1-fall)*(1-air); // shuffling feet while turning on the spot
  const land=clamp(o.land||0,0,1)*(1-air)*(1-fall)*(1-crouch); // knees/hips absorb a landing instead of a rigid dip
  const punchSide=o.punchSide||1;
  const pc=o.punchPhase!==undefined?punchCurve(o.punchPhase,1)
    :{guard:clamp(o.punch||0,0,1),windup:0,extend:clamp(o.punch||0,0,1)};
  if(o.punchGuardFloor)pc.guard=Math.max(pc.guard,clamp(o.punchGuardFloor,0,1));
  const punch=pc.extend,pGuard=pc.guard*(1-fall)*(1-handsUp),pWind=pc.windup*(1-fall),pExt=pc.extend*(1-fall);
  // Hit reaction stored on the rig by hitPed/hitVictim/hitOfficer: head and
  // torso snap away from the blow, arms come up, then it settles. Replaces
  // the old sinusoidal stumble wobble with flailing arms.
  let flinch=0,flinchSide=1;
  if(rig.hitReactAt!==undefined){
    const age=performance.now()/1000-rig.hitReactAt,dur=rig.hitReactDur||.55;
    if(age>=0&&age<dur){const t=age/dur;flinch=Math.pow(1-t,1.35)*(rig.hitReactAmt||1);flinchSide=rig.hitReactSide||1;}
  }
  flinch*=(1-fall);
  // Blend walk -> run from actual speed (or an explicit smoothed amount).
  // This avoids the old single sine cycle merely getting bigger/faster.
  const runTarget=o.run!==undefined?clamp(o.run,0,1):smoothstep(.58,1.02,speed);
  rig.gaitRun=o.dt?lerp(rig.gaitRun||0,runTarget,1-Math.exp(-5.5*o.dt)):runTarget;
  const runAmt=rig.gaitRun*moving;
  const actualSpeed=o.actualSpeed??speed*4.85;
  const strideScale=moving*clamp(.72+actualSpeed*.075,.72,1.02)*(1-crouch*.72)*(1-fall);
  const swing=Math.sin(phase),cos2=Math.cos(phase*2);
  const breath=Math.sin(idle*1.65+rig.phaseSeed)*.012*(1-moving*.65)+Math.sin(phase*2-.4)*.010*runAmt*moving;
  const weightShift=Math.sin(idle*.72+rig.phaseSeed)*.018*(1-moving);
  // Vertical travel: lowest just after contact, highest in flight/passing.
  // Contact is phase ~= PI/2 and 3PI/2, hence cos(2*phase).
  const bobAmp=lerp(.010,.026,runAmt)*moving;
  const flightLift=runAmt*.018*moving;
  const forwardLean=((rig.posture||0)*(1-moving*.35)+lerp(.038,.112,runAmt)*moving+lean+accelLean*.045*moving+fatigue*.055*moving)*(1-crouch*.35);
  const pelvisYaw=swing*lerp(.038,.060,runAmt)*moving;
  const chestYaw=-swing*lerp(.048,.076,runAmt)*moving;
  const pelvisRoll=swing*lerp(.032,.047,runAmt)*moving;
  const chestRoll=-swing*lerp(.026,.040,runAmt)*moving;

  rig.body.rotation.set(0,0,0);rig.body.position.set(0,0,0);
  rig.hips.position.set(
    weightShift-swing*lerp(.034,.024,runAmt)*moving+turnLean*.10,
    rig.baseHipY-crouch*.34-seated*.34-land*.15+flightLift*(1-seated)+cos2*bobAmp*(1-seated)+breath*.35-air*.025-pGuard*.045-pWind*.02+flinch*.02,
    -crouch*.10-seated*.045+runAmt*.030*moving+accelLean*.030*moving+pExt*.055-pWind*.030-flinch*.075
  );
  // Coil away from the target while winding up, rotate the punching shoulder
  // through on the strike; pelvis leads, chest follows further.
  const coil=punchSide*(pWind*.17-pExt*.30+pGuard*.05);
  rig.hips.rotation.set(crouch*.34-seated*.06+forwardLean*.42*(1-seated)+land*.20+pExt*.07-flinch*.10,pelvisYaw+coil*.55,pelvisRoll+weightShift*.7+turnLean*.45);
  rig.spine.rotation.set(crouch*.42-seated*.035+forwardLean*.38*(1-seated)+breath+land*.16+pExt*.09-flinch*.14,chestYaw*.72+coil*.78,chestRoll+turnLean*.72);
  rig.chest.rotation.set(crouch*.18-seated*.02+forwardLean*.28*(1-seated)+breath*1.4+land*.10+pExt*.12-pWind*.03-flinch*.17,chestYaw+coil,chestRoll*.8+turnLean*.55+flinch*flinchSide*.10);
  rig.chest.scale.set(1+breath*.55,1,1+breath*.8);
  // Head/neck counter-rotate against pelvis, chest and bob so gaze stays stable.
  rig.neck.rotation.set(
    -crouch*.38-forwardLean*.72+fatigue*.10+lookPitch*.55-cos2*bobAmp*.55+Math.sin(idle*.9+rig.phaseSeed)*.025*(1-moving)+pGuard*.10-flinch*.30,
    -chestYaw*.72+lookYaw*.62-turnLean*1.15*moving+Math.sin(idle*.53+rig.phaseSeed)*.10*(1-moving)-coil*.55+flinch*flinchSide*.34,
    -chestRoll*.85+flinch*flinchSide*.14
  );
  rig.head.rotation.set(
    -forwardLean*.18+lookPitch*.30-cos2*bobAmp*.35+Math.sin(phase*2)*.010*moving+pGuard*.06-flinch*.22,
    -chestYaw*.28+lookYaw*.38-turnLean*.55*moving-coil*.30+flinch*flinchSide*.26,
    -chestRoll*.45+swing*.010*moving+flinch*flinchSide*.10
  );
  const talk=clamp(o.talk||0,0,1);
  if(rig.mouth){const open=talk*(.35+.65*Math.abs(Math.sin(idle*11+rig.phaseSeed*3)));rig.mouth.scale.y=.002+open*.011;rig.mouth.scale.x=.036-open*.006;
    if(rig.lowerLip)rig.lowerLip.position.y=-.076-open*.006;if(rig.upperLip)rig.upperLip.position.y=-.068+open*.002;}
  if(talk>0){rig.head.rotation.x+=Math.sin(idle*5.2+rig.phaseSeed)*.022*talk;rig.head.rotation.z+=Math.sin(idle*3.1+rig.phaseSeed)*.018*talk;}
  if(rig.eyes){ // blink roughly every 3-5s, offset per person
    const bt=((idle+rig.phaseSeed*1.7)%4.3),blink=bt<.11?Math.sin(bt/.11*Math.PI):0;
    for(const eye of rig.eyes)eye.scale.y=1-blink*.82;
  }
  if(rig.bagMesh){rig.bagMesh.rotation.z=Math.sin(phase-.55)*lerp(.035,.11,runAmt)*moving;rig.bagMesh.position.y=(rig.bagMesh.userData.baseY||0)+Math.cos(phase*2-.7)*bobAmp*.35;}
  if(rig.backpackMesh){rig.backpackMesh.rotation.z=swing*lerp(.012,.038,runAmt)*moving;rig.backpackMesh.rotation.x=Math.sin(phase*2-.5)*lerp(.006,.026,runAmt)*moving;}
  if(rig.hair){
    // Slight delayed bounce; long hair/ponytails read as secondary motion,
    // while short hair only moves a few millimetres.
    rig.hair.rotation.x=Math.sin(phase*2-.65)*lerp(.008,.045,runAmt)*moving;
    rig.hair.rotation.z=swing*lerp(.006,.028,runAmt)*moving;
    rig.hair.position.y=(rig.hairBaseY||0)+Math.sin(phase*2-.8)*bobAmp*.18;
  }

  for(const side of[-1,1]){
    const key=side<0?'L':'R';
    const legPhase=phase+(side<0?0:Math.PI)+side*(rig.gaitAsym||0);
    const u=(legPhase-Math.PI/2)/(Math.PI*2);
    const hipFlex=lerp(gaitKey(GAIT_KEYS.hipWalk,u,GAIT_U_WALK),gaitKey(GAIT_KEYS.hipRun,u,GAIT_U_RUN),runAmt)*strideScale;
    const kneeFlex=lerp(gaitKey(GAIT_KEYS.kneeWalk,u,GAIT_U_WALK),gaitKey(GAIT_KEYS.kneeRun,u,GAIT_U_RUN),runAmt)*strideScale;
    const ankleFlex=lerp(gaitKey(GAIT_KEYS.ankleWalk,u,GAIT_U_WALK),gaitKey(GAIT_KEYS.ankleRun,u,GAIT_U_RUN),runAmt)*strideScale;
    const hip=rig['hip'+key],knee=rig['knee'+key],ankle=rig['ankle'+key];
    // Rotation.x is negative for a limb swung forward (+z-facing character).
    hip.rotation.set(-hipFlex-crouch*.92-land*.42+fall*(side<0?.22:-.34),side*(.010+runAmt*.006),side*(lerp(.014,.005,runAmt)+crouch*.10+land*.045+fall*.16));
    knee.rotation.x=kneeFlex+crouch*1.72+land*.78+fall*(side<0?.38:.16);
    ankle.rotation.x=ankleFlex+crouch*.72-land*.34+fall*(side<0?.55:-.25);
    if(turnStep>0){const lift=Math.sin(idle*9.5+(side<0?0:Math.PI)+rig.phaseSeed);hip.rotation.x-=Math.max(0,lift)*.20*turnStep;knee.rotation.x+=Math.max(0,lift)*.42*turnStep;ankle.rotation.x-=Math.max(0,lift)*.18*turnStep;}
    if(pGuard>0&&air<=0&&fall<=0){
      const stance=pGuard*(1-runAmt*.55);
      // Boxing stance under the gait: lead foot (opposite the punching hand)
      // steps in and plants, rear leg drives with the heel lifting on the
      // strike, knees stay soft. Fades with the guard so walking resumes.
      const lead=side!==punchSide;
      hip.rotation.x+=stance*(lead?-.30-pExt*.10:.20+pExt*.16);
      knee.rotation.x+=stance*(lead?.34+pWind*.10:.22+pWind*.12);
      ankle.rotation.x+=stance*(lead?-.16:.10+pExt*.38);
      hip.rotation.y+=stance*punchSide*.10;
    }
    if(flinch>0&&air<=0){knee.rotation.x+=flinch*.30;hip.rotation.x+=flinch*.12;ankle.rotation.x-=flinch*.14;}
    ankle.rotation.y=side*(.028-runAmt*.012);ankle.rotation.z=side*.006;
    // Foot stays planted with slight outward yaw in stance, toes turn in during swing.
    const stanceYaw=side*lerp(.012,.045,1-smoothstep(0,lerp(.60,.34,runAmt),((u%1)+1)%1));
    ankle.rotation.y+=stanceYaw*moving*(1-air)*(1-fall);
    const uu=((u%1)+1)%1,stanceEnd=lerp(.60,.34,runAmt);
    const toeRoll=uu<stanceEnd?lerp(-.13,.42,smoothstep(.10,stanceEnd,uu)):lerp(.24,-.08,smoothstep(stanceEnd,Math.min(1,stanceEnd+.30),uu));
    if(rig['shoe'+key])rig['shoe'+key].rotation.x=toeRoll*moving*(1-air)*(1-fall);
    if(seated>0&&air<=0&&fall<=0){
      hip.rotation.x=lerp(hip.rotation.x,-1.38,seated);
      hip.rotation.z=lerp(hip.rotation.z,side*.055,seated);
      knee.rotation.x=lerp(knee.rotation.x,1.42,seated);
      ankle.rotation.x=lerp(ankle.rotation.x,.06,seated);
      if(rig['shoe'+key])rig['shoe'+key].rotation.x=lerp(rig['shoe'+key].rotation.x,0,seated);
    }
    if(air>0){
      // Jump: lead leg reaches, trailing leg extends, toes point.
      const lead=side<0;
      hip.rotation.x=lerp(hip.rotation.x,lead?-.62:.34,air);
      knee.rotation.x=lerp(knee.rotation.x,lead?.72:.22,air);
      ankle.rotation.x=lerp(ankle.rotation.x,lead?-.08:.58,air);
    }

    const shoulder=rig['shoulder'+key],elbow=rig['elbow'+key],wrist=rig['wrist'+key];
    // Arm swings opposite the same-side leg. Elbow stays bent while running:
    // hand travels roughly cheek-to-hip instead of windmilling straight.
    const armPhase=legPhase+Math.PI-.10; // arms lag the legs slightly, less metronome-like
    const armForward=(Math.sin(armPhase)+.035*Math.sin(armPhase*2))*lerp(.23,.42,runAmt)*strideScale*(side<0?1:.96)*(1+Math.max(0,accelLean)*.10)*(1-fatigue*.30);
    const elbowBend=lerp(.34+Math.max(0,Math.sin(armPhase))*.18,.88+Math.sin(armPhase-.45)*.13,runAmt)*moving
      + .18*(1-moving);
    let sx=-armForward-crouch*.55+land*.30+Math.sin(idle*9.5+(side<0?Math.PI:0)+rig.phaseSeed)*.10*turnStep; // arms trail on landing, counter-swing while turn-stepping
    let sy=side*lerp(.035,.115,runAmt)*moving; // hands track inward, not across body
    let sz=side*(lerp(.045,.085,runAmt)*moving+.030*(1-moving)+fatigue*.035+land*.16)+swing*side*lerp(.008,.016,runAmt)*moving;
    let ex=-elbowBend-crouch*.55;
    if(handsUp>0){
      sx=lerp(sx,-2.78+side*.08,handsUp);sy=lerp(sy,0,handsUp);sz=lerp(sz,side*.48,handsUp);ex=lerp(ex,-.32,handsUp);
    }
    if(aim>0&&side>0){sx=lerp(sx,-1.42,aim);sy=lerp(sy,-.06,aim);sz=lerp(sz,-.10,aim);ex=lerp(ex,-.10,aim);}
    if(aim>0&&side<0){sx=lerp(sx,-1.18,aim);sy=lerp(sy,.10,aim);sz=lerp(sz,.30,aim);ex=lerp(ex,-.72,aim);}
    if(pGuard>0){
      // Both hands up to the chin first (guard), so the punch starts from a
      // stance instead of teleporting out of the walk swing.
      sx=lerp(sx,-.82,pGuard);sy=lerp(sy,-side*.20,pGuard);sz=lerp(sz,side*.20,pGuard);ex=lerp(ex,-1.98,pGuard);
      if(side===punchSide){
        // Windup: fist pulls back toward the cheek/shoulder, elbow cocked.
        const w=pWind*(1-pExt);
        sx=lerp(sx,-.55,w);sy=lerp(sy,-side*.05,w);sz=lerp(sz,side*.34,w);ex=lerp(ex,-2.22,w);
        // Strike: shoulder rolls forward, arm extends to the centre line,
        // elbow nearly straight but not locked, fist pronates (wrist below).
        sx=lerp(sx,-1.50,pExt);sy=lerp(sy,-side*.30,pExt);sz=lerp(sz,side*.03,pExt);ex=lerp(ex,-.07,pExt);
      }else{
        // Guard hand tucks tighter to the chin while the other hand strikes.
        sx=lerp(sx,-.92,pExt);sy=lerp(sy,-side*.30,pExt);sz=lerp(sz,side*.14,pExt);ex=lerp(ex,-2.12,pExt);
      }
    }
    if(flinch>0){
      // Hands fly up to protect the face as the head snaps back.
      sx=lerp(sx,-1.05,flinch);sy=lerp(sy,-side*.16,flinch);sz=lerp(sz,side*.30,flinch);ex=lerp(ex,-1.85,flinch);
    }
    if(air>0){
      sx=lerp(sx,side<0?-1.85:-.55,air);sz=lerp(sz,side*.72,air);ex=lerp(ex,-.45,air);
    }
    if(fall>0){
      sx=lerp(sx,side<0?-2.35:.55,fall);sz=lerp(sz,side*1.05,fall);ex=lerp(ex,side<0?-.25:-.85,fall);
    }
    if(seated>0&&aim<.2&&pGuard<.08&&flinch<.08&&handsUp<.1&&fall<=0){
      sx=lerp(sx,-.52,seated);sy=lerp(sy,side*.02,seated);sz=lerp(sz,side*.10,seated);ex=lerp(ex,-.58,seated);
    }
    shoulder.rotation.set(sx,sy,sz);
    if(rig['shoulderBaseY'+key]!==undefined)shoulder.position.y=rig['shoulderBaseY'+key]-fatigue*.020*(1-handsUp)-Math.max(0,swing*side)*lerp(.010,.022,runAmt)*moving+pGuard*.018;
    shoulder.position.z=(side===punchSide?pExt*.075-pWind*.030:0)-flinch*.02; // shoulder protracts into the punch
    elbow.rotation.set(ex,side*runAmt*.08,side*(.025+runAmt*.045));
    wrist.rotation.set(lerp(-.08,-.28,runAmt)+Math.sin(armPhase)*.07*moving-handsUp*.35-aim*.25-(side===punchSide?pExt*.30:0),0,side*.04+(side===punchSide?pExt*side*.55:0));
    // Relaxed fingers walking, loose fist running, grip only when aiming.
    const hand=rig['hand'+key];
    if(hand&&hand.fingers){
      const curl=pGuard>.08||flinch>.08?1.65:(aim>.35||rig.gripRight)&&side>0?1.55:lerp(.20,.92,runAmt)*moving+.14*(1-moving);
      hand.fingers.forEach((finger,i)=>{finger.rotation.x=curl+i*.035;});
      if(hand.thumb)hand.thumb.rotation.x=(aim>.35||rig.gripRight)&&side>0?.75:lerp(.28,.62,runAmt);
    }
  }
  if(stumble>0&&flinch<=0){
    // Generic stagger (car bump etc.): a short lean-and-recover, no arm flail.
    const wob=Math.sin(clamp(stumble,0,1)*Math.PI);
    rig.body.rotation.z+=wob*.07;rig.spine.rotation.x+=wob*.10;
    rig.shoulderL.rotation.z+=.22*wob;rig.shoulderR.rotation.z-=.22*wob;
  }
  if(fall>0){
    const e=1-Math.pow(1-fall,3),bounce=Math.sin(Math.min(1,fall)*Math.PI)*.035*(1-fall);
    rig.body.rotation.x=-Math.PI/2*e;
    rig.body.rotation.z=Math.sin(rig.fallSeed)*.18*e;
    rig.body.position.y=.17*e+bounce;
    rig.body.position.z=-.12*e;
    rig.head.rotation.y=Math.sin(rig.fallSeed*2)*.55*e;
    rig.shadow.scale.set(1+fall*.35,1+fall*1.55,1);
    rig.shadow.material=contactShadowMat;
  }else{
    rig.shadow.scale.set(1-air*.28+crouch*.22-runAmt*.05,1-air*.28+crouch*.30+runAmt*.16+moving*.06,1);
  }
}
const umbrellaCanopyGeo=new THREE.ConeGeometry(.56,.20,10,1,true);
const umbrellaShaftGeo=new THREE.CylinderGeometry(.012,.012,.92,6);
const umbrellaMats=[0x27324a,0x7a2434,0x24544a,0xd8d5cc,0x2b2f36,0x8a5a1d].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.72,side:THREE.DoubleSide}));
function makePed(x,z){
  const rig=makeHuman({bag:Math.random()<.30,backpack:Math.random()<.16,crowd:true});
  let umbrella=null;
  if(Math.random()<.48){
    umbrella=new THREE.Group();
    const canopy=new THREE.Mesh(umbrellaCanopyGeo,choice(umbrellaMats));canopy.position.y=.82;canopy.castShadow=true;umbrella.add(canopy);
    const shaft=new THREE.Mesh(umbrellaShaftGeo,darkMat);shaft.position.y=.38;umbrella.add(shaft);
    umbrella.position.set(.10,.02,.03);umbrella.rotation.z=-.10;umbrella.visible=false;
    rig.wristR.add(umbrella);
  }
  let phone=null;
  if(Math.random()<.36){ // some pedestrians walk looking at their phone
    phone=box(.075,.15,.014,stdMat(0x14181f,.35,.25),0,-.05,.035,rig.wristL,false);
    phone.rotation.x=-.5;
  }
  const g=rig.group;g.position.set(x,0,z);scene.add(g);
  const ped={group:g,rig,angle:rand(Math.PI*2),speed:rand(1.05,1.95),phase:rand(10),dead:false,flee:0,panic:0,crouch:0,stumble:0,avoidT:0,
    axis:Math.random()<.5?'x':'z',dir:Math.random()<.5?1:-1,fall:0,hp:100,currentSpeed:0,stride:rand(.92,1.06),lean:rand(-.025,.045),detail:0,shadowCast:true,moveAngle:0,umbrella,phone};
  ped.moveAngle=ped.angle;
  rig.torso.userData.ped=ped;rig.headMesh.userData.ped=ped;rig.pelvis.userData.ped=ped;
  shootables.push(rig.torso,rig.headMesh,rig.pelvis);peds.push(ped);return ped;
}
function randomSidewalkPoint(){
  for(let tries=0;tries<24;tries++){
    const road=choice(ROADS),side=Math.random()<.5?-14.5:14.5,p=rand(-430,430);
    const vertical=Math.random()<.5;
    const x=vertical?road+side:p,z=vertical?p:road+side;
    if(!isWaterAt(x,z)&&x>GEO.bayX+18)return [x,z];
  }
  return [14.5,34];
}
// v76: 430 pedestrians. Residential people are allocated by each ward's
// real population ratio (pop = approx. census thousands: Hirano 197k,
// Yodogawa 182k, Higashiyodogawa 172k, Joto 166k ... Taisho 63k,
// Konohana 66k), and a separate daytime crowd is allocated by attraction
// weight (day: Kita/Chuo/Naniwa/Tennoji/Abeno and station/landmark fronts
// gather people even though Chuo/Naniwa/Nishi have few residents).
// Far people stay cheap: detail/shadow LOD, hidden beyond ~160m, coarse
// updates, and the time-of-day mix below thins streets at night.
function wardSidewalkPoint(d){
  const [rx,rz,rw,rh]=d.rect;
  for(let tries=0;tries<40;tries++){
    const vertical=Math.random()<.5,road=choice(ROADS),side=Math.random()<.5?-14.5:14.5;
    const p=vertical?rand(rz,rz+rh):rand(rx,rx+rw);
    const x=vertical?road+side:p,z=vertical?p:road+side;
    if(x<GEO.bayX+18||Math.abs(x)>448||Math.abs(z)>448)continue;
    if(isWaterAt(x,z))continue;
    if(districtAt(x,z)===d)return [x,z];
  }
  return [d.spawn[0]+rand(-8,8),d.spawn[1]+rand(-8,8)];
}
function wardDayPoint(d){
  // Daytime gathering: station entrances, landmarks and shop fronts in the
  // ward first, then its main streets.
  const anchors=[];
  for(const st of railStations)if(districtAt(st.entrance.x,st.entrance.z)===d)anchors.push([st.entrance.x,st.entrance.z,'station']);
  for(const lm of LANDMARKS)if(districtAt(lm.x,lm.z)===d)anchors.push([lm.x,lm.z,'landmark']);
  anchors.push([d.spawn[0],d.spawn[1],'centre']); // ward centre / main street
  if(anchors.length&&Math.random()<.78){
    const [ax,az,zone]=choice(anchors);
    for(let tries=0;tries<10;tries++){
      const x=ax+rand(-24,24),z=az+rand(-24,24);
      if(!isWaterAt(x,z)&&x>GEO.bayX+18&&Math.abs(x)<448&&Math.abs(z)<448)return [x,z,zone];
    }
  }
  const [x,z]=wardSidewalkPoint(d);return [x,z,'centre'];
}
function allocateByWeight(total,weightOf){
  const weights=DISTRICTS.map(weightOf),sum=weights.reduce((a,b)=>a+b,0);
  const exact=weights.map(w=>total*w/sum),base=exact.map(v=>Math.floor(v));
  let rest=total-base.reduce((a,b)=>a+b,0);
  const order=exact.map((v,i)=>[v-base[i],i]).sort((a,b)=>b[0]-a[0]);
  for(let i=0;rest>0;i=(i+1)%order.length){base[order[i][1]]++;rest--;}
  return base;
}
{
  const residential=allocateByWeight(240,d=>d.pop);
  const daytime=allocateByWeight(190,d=>d.day);
  DISTRICTS.forEach((d,di)=>{
    for(let i=0;i<residential[di];i++){
      const [x,z]=wardSidewalkPoint(d);
      const ped=makePed(x,z);ped.zone='residential';ped.ward=d.id;ped.active=true;
    }
    for(let i=0;i<daytime[di];i++){
      const [x,z,zone]=wardDayPoint(d);
      const ped=makePed(x,z);ped.zone=zone;ped.ward=d.id;ped.active=true;
    }
  });
  cityStats.pedTotal=peds.length;
  cityStats.pedByWard=Object.fromEntries(DISTRICTS.map(d=>[d.name,peds.filter(p=>p.ward===d.id).length]));
}
// People who can be shot/punched outside the sidewalk crowd: clerks, vendors,
// waiting passengers and train passengers. They share one hit/fall system.
const victims=[];
const officers=[];
function registerVictim(rig,group,kind,opts={}){
  const v={rig,group,kind,hp:100,dead:false,deadT:0,gone:false,fall:0,panic:0,crouch:0,stumble:0,phase:rand(10),seated:!!opts.seated,shop:opts.shop,train:opts.train,bus:opts.bus,baseY:group.position.y,baseRotY:group.rotation.y};
  for(const mesh of [rig.torso,rig.headMesh,rig.pelvis]){mesh.userData.victim=v;shootables.push(mesh);}
  victims.push(v);return v;
}
function victimWorldPos(v){return v.group.getWorldPosition(new THREE.Vector3());}
// Waiting passengers on a few central platforms (culled with their station).
const stationPeople=[];
for(const station of railStations.filter(st=>Math.hypot(st.x,st.z)<190).slice(0,12)){
  const rig=makeHuman({bag:Math.random()<.45});
  rig.group.position.copy(station.platform).add(new THREE.Vector3(station.tx*rand(-15,15),0,station.tz*rand(-15,15)));
  rig.group.rotation.y=station.angle+(station.side>0?Math.PI:0);
  scene.add(rig.group);rig.setDetail(false,true);rig.setCastShadow(false);
  let phone=null;
  if(Math.random()<.5){phone=box(.075,.15,.014,stdMat(0x14181f,.35,.25),0,-.05,.035,rig.wristL,false);phone.rotation.x=-.5;}
  const person={rig,station,phase:rand(10),phone};person.victim=registerVictim(rig,rig.group,'station');stationPeople.push(person);
}
// v69 movie park staff / guests / parade dancers (same hit/fall system).
{
  const uniformTop=new THREE.MeshStandardMaterial({color:0x8a2d5b,roughness:.9,transparent:false,opacity:1,depthWrite:true});
  const spots=[
    [-287.5,42.8,-Math.PI/2,'staff'],[-287.5,47.2,-Math.PI/2,'staff'], // gate
    [-313.5,29.5,-Math.PI/2,'staff'],[-324.5,60.5,-Math.PI/2,'staff'], // coaster / wheel
    [-300,29.8,0,'staff'],[-288,41.8,0,'staff'], // shop / restaurant counters
    [-330,41.2,0,'dancer'],[-322,48.8,Math.PI,'dancer'],[-314,41.2,0,'dancer'],[-308,48.8,Math.PI,'dancer'],
    [-310,24,2.4,'guest'],[-301,51,.8,'guest'],[-320,54,-1.2,'guest'],[-289,57,2.9,'guest'],[-303,36,-2.2,'guest'],[-318,33,1.5,'guest']
  ];
  for(const [x,z,ry,role] of spots){
    const rig=makeHuman(role==='guest'?{bag:Math.random()<.5}:{style:'shirt',top:uniformTop,bottom:denimMats[1]});
    rig.group.position.set(x,0,z);rig.group.rotation.y=ry;scene.add(rig.group);
    rig.setDetail(false,true);rig.setCastShadow(false);
    const person={rig,role,phase:rand(10)};
    person.victim=registerVictim(rig,rig.group,'park');
    PARK.staff.push(person);
  }
}
// v76 observation-deck guests (crowd detail, same hit/fall system).
for(const [x,y,z,ry] of [
  [122,158.5,210.5,Math.PI],[148,158.5,210.5,Math.PI],[120.5,158.5,233,Math.PI/2],[149.5,158.5,233,-Math.PI/2],[135,158.5,240,0],
  [37.5,84.35,219,2.4],[52.5,84.35,219,-2.4],[45,84.35,232.5,0],[37,84.35,231,.8],
]){
  const rig=makeHuman({crowd:true,bag:Math.random()<.5});
  rig.group.position.set(x,y,z);rig.group.rotation.y=ry;scene.add(rig.group);
  rig.setDetail(false,true);rig.setCastShadow(false);
  poseHuman(rig,{phase:rand(6),speed:0,moving:0,run:0,dt:.016,aim:.15,idle:rand(10)});
  registerVictim(rig,rig.group,'deck');
}
// v76 pilots in parked aircraft: pull the captain out to take it.
for(const air of aircraft){
  const rig=makeHuman({style:'shirt',cap:true,bag:false});
  rig.group.position.set(air.kind==='plane'?.55:.5,air.kind==='plane'?.15:.1,air.kind==='plane'?5.6:1.7);
  rig.group.rotation.y=0;air.group.add(rig.group);
  rig.setDetail(false,true);rig.setCastShadow(false);
  poseHuman(rig,{phase:0,speed:0,moving:0,idle:rand(10),seated:1,aim:.3});
  air.pilot=registerVictim(rig,rig.group,'pilot',{seated:true});
}
function endParkRide(early=false){
  if(!parkRide)return;
  const pt=parkRide.point;parkRide=null;
  player.pos.copy(pt.pos);player.pos.y=0;player.vel.set(0,0,0);player.vy=0;player.onGround=true;player.elevated=false;
  player.stamina=100;player.health=clamp(player.health+8,0,100);
  message(early?'途中で降りた':'楽しかった！スタミナ回復',2.6);
  beep(880,.12,'sine',.05);saveProgress();
}
function updateParkRide(dt,now){
  const ride=parkRide;ride.t+=dt;
  if(ride.t>=ride.point.dur){endParkRide();return;}
  const k=ride.t/ride.point.dur;
  if(ride.point.kind==='coaster'&&PARK.coasterCurve){
    const u=(ride.u0+k)%1,pt=PARK.coasterCurve.getPointAt(u),tan=PARK.coasterCurve.getTangentAt(u);
    player.pos.set(pt.x,pt.y+.95,pt.z);
    player.faceAngle=Math.atan2(tan.x,tan.z);player.yaw=player.faceAngle+Math.PI;
    if(Math.random()<dt*2.2)noiseAt(player.pos,.7,.05,1400,40,0,'bandpass'); // screams / wind
  }else if(ride.point.kind==='wheel'){
    const a=ride.a0+k*Math.PI*2;
    player.pos.set(-334,10+Math.sin(a)*8.6-.5,64-Math.cos(a)*8.6);
    player.faceAngle=Math.PI/2;player.yaw=-Math.PI/2;
  }else if(ride.point.kind==='carousel'){
    const a=ride.a0-k*Math.PI*4; // matches group rotation.y direction
    player.pos.set(-316+Math.cos(a)*4.9,1.95,63+Math.sin(a)*4.9);
    player.faceAngle=Math.atan2(Math.sin(a),-Math.cos(a));player.yaw=player.faceAngle+Math.PI;
  }else if(ride.point.kind==='water'){
    const a=ride.a0+k*Math.PI*2;
    player.pos.set(-296+Math.cos(a)*8.2,1.05+Math.sin(now*2.4)*.08,64+Math.sin(a)*5.6);
    player.faceAngle=Math.atan2(-Math.sin(a)*8.2,Math.cos(a)*5.6);player.yaw=player.faceAngle+Math.PI;
    if(Math.random()<dt*3)ripple(player.pos.x,player.pos.y-.4,player.pos.z);
  }
  player.elevated=true;player.onGround=true;player.vel.set(0,0,0);
  player.moveAmount=0;player.runAmount=0;
  playerAvatar.visible=player.view!=='first';
  playerAvatar.position.set(player.pos.x,player.pos.y-.45,player.pos.z);
  playerAvatar.rotation.set(0,player.faceAngle,0);
  poseHuman(playerRig,{phase:0,speed:0,moving:0,idle:now,seated:1,handsUp:ride.point.kind==='coaster'?.85:0,aim:.05});
  updateWeaponVisibility();
  const back=new THREE.Vector3(Math.sin(player.faceAngle),0,Math.cos(player.faceAngle));
  const desired=player.pos.clone().addScaledVector(back,-6.5);desired.y=player.pos.y+3.2;
  cameraPos.lerp(desired,1-Math.exp(-4.5*dt));camera.position.copy(cameraPos);
  camera.lookAt(player.pos.x,player.pos.y+1.1,player.pos.z);
}
function updatePark(dt,now){
  if(PARK.globe)PARK.globe.rotation.y+=dt*.25;
  if(PARK.globeRing)PARK.globeRing.rotation.z+=dt*.18;
  for(const f of PARK.flags)f.obj.rotation.x=Math.sin(now*2.6+f.seed)*(0.25+worldState.wind*.5);
  PARK.coasterU=((PARK.coasterU||0)+dt/20)%1;
  if(PARK.coasterCurve)for(let i=0;i<PARK.coasterTrain.length;i++){
    const u=((PARK.coasterU-i*.018)%1+1)%1,pt=PARK.coasterCurve.getPointAt(u),tan=PARK.coasterCurve.getTangentAt(u);
    const car=PARK.coasterTrain[i];
    car.position.set(pt.x,pt.y+.18,pt.z);
    car.rotation.set(0,Math.atan2(tan.x,tan.z),0);
    car.rotateX(-Math.asin(clamp(tan.y,-1,1))*.8);
  }
  if(PARK.parkWheel)PARK.parkWheel.rotation.z+=dt*(Math.PI*2/24);
  if(PARK.carousel)PARK.carousel.rotation.y+=dt*(Math.PI*4/16);
  if(PARK.waterBoat){
    const a=now*(Math.PI*2/18);
    PARK.waterBoat.position.set(-296+Math.cos(a)*8.2,.55+Math.sin(now*2.4)*.07,64+Math.sin(a)*5.6);
    PARK.waterBoat.rotation.y=Math.atan2(-Math.sin(a)*8.2,Math.cos(a)*5.6);
    PARK.waterBoat.rotation.z=Math.sin(now*2.1)*.045;
  }
  for(const f of PARK.floats){
    const t=now*.16+f.phase;
    f.g.position.set(-324+Math.sin(t)*13,.12,45);
    f.g.rotation.y=Math.cos(t)>=0?Math.PI/2:-Math.PI/2;
    f.g.position.y=.12+Math.abs(Math.sin(now*2.2+f.phase))*.10;
    f.star.rotation.y+=dt*1.6;
  }
  const distP=Math.hypot(player.pos.x-PARK.x,player.pos.z-PARK.z);
  if(distP<95)for(const person of PARK.staff){
    if(person.victim.dead)continue;
    if(person.role==='dancer')
      poseHuman(person.rig,{phase:now*2.2+person.phase,speed:.32,moving:.55,idle:now,handsUp:.75+Math.sin(now*3+person.phase)*.25,aim:.1});
    else
      poseHuman(person.rig,{phase:person.phase,speed:0,moving:0,idle:now+person.phase,aim:.08,talk:person.role==='staff'&&distP<26?.6:0});
  }
  // BGM + cheers near the park (synthesized, throttled)
  if(!started||distP>80){PARK.greeted=false;return;}
  if(!PARK.greeted){PARK.greeted=true;showSubtitle('スタッフ「なにわムービーパークへようこそ！」',2.6);}
  PARK.soundT-=dt;if(PARK.soundT>0)return;
  PARK.soundT=rand(1.6,3.2);
  const notes=[523,587,659,784,880,784,659,587];
  toneAt(PARK.gate,notes[PARK.bgmStep++%notes.length],.42,'triangle',.028,0,85);
  toneAt(PARK.gate,notes[(PARK.bgmStep+2)%notes.length]/2,.5,'sine',.02,0,85,.18);
  if(Math.random()<.55)noiseAt(new THREE.Vector3(PARK.x,2,PARK.z),1.3,.016,1050,65,0,'bandpass'); // v71 cheers, quiet
  if(Math.random()<.3)voiceAt(PARK.gate,{female:Math.random()<.5,dur:.9,vol:.04,maxDist:45});
}


// GTA-style weapon set: melee, sidearm, automatics, shotgun, rifle, sniper,
// launcher and thrown explosive. Each has its own damage / rate / spread /
// recoil / magazine / reserve / sound / model.
const WEAPONS=[
 {id:'fist',name:'拳',short:'拳',type:'melee',damage:38,rate:.34,range:2.55,knock:1.0,action:'殴る',sound:[190,520],pose:[.30,-.32,-.55],rot:[-.2,0,0]},
 {id:'bat',name:'バット',short:'バット',type:'melee',damage:68,rate:.50,range:2.95,knock:2.2,action:'殴る',sound:[150,420],pose:[.38,-.30,-.62],rot:[-.55,-.25,-.35]},
 {id:'knife',name:'ナイフ',short:'ナイフ',type:'blade',damage:62,rate:.30,range:2.50,knock:.55,action:'切る',sound:[620,2400],pose:[.34,-.34,-.58],rot:[-.15,-.15,-.2]},
 {id:'pistol',name:'ピストル',short:'ピストル',type:'gun',damage:72,rate:.19,mag:12,reserve:Infinity,spread:.0045,recoil:.72,range:230,auto:false,action:'撃つ',sound:[145,1900],pose:[.34,-.34,-.72],rot:[0,-.04,0]},
 {id:'smg',name:'サブマシンガン',short:'SMG',type:'gun',damage:34,rate:.075,mag:32,reserve:Infinity,spread:.019,recoil:.42,range:190,auto:true,action:'撃つ',sound:[190,2300],pose:[.33,-.35,-.78],rot:[0,-.03,0]},
 {id:'shotgun',name:'ショットガン',short:'SG',type:'gun',damage:19,pellets:8,rate:.88,mag:6,reserve:Infinity,spread:.046,recoil:1.65,range:82,auto:false,action:'撃つ',sound:[92,1100],pose:[.32,-.36,-.84],rot:[0,-.02,0]},
 {id:'rifle',name:'アサルトライフル',short:'AR',type:'gun',damage:56,rate:.115,mag:30,reserve:Infinity,spread:.0085,recoil:.82,range:280,auto:true,action:'撃つ',sound:[125,1700],pose:[.32,-.35,-.86],rot:[0,-.02,0]},
 {id:'sniper',name:'スナイパーライフル',short:'SR',type:'gun',damage:190,rate:1.28,mag:5,reserve:Infinity,spread:.0006,recoil:2.05,range:460,auto:false,zoom:true,action:'撃つ',sound:[78,850],pose:[.30,-.34,-.95],rot:[0,-.01,0]},
 {id:'rocket',name:'ロケットランチャー',short:'RPG',type:'launcher',damage:150,rate:1.45,mag:1,reserve:Infinity,spread:.0015,recoil:1.9,range:360,auto:false,action:'撃つ',sound:[64,620],pose:[.42,-.18,-.78],rot:[0,-.02,0]},
 {id:'grenade',name:'手榴弾',short:'手榴弾',type:'thrown',damage:125,rate:.82,mag:1,reserve:Infinity,spread:.002,recoil:.25,range:90,auto:false,action:'投げる',sound:[330,900],pose:[.34,-.34,-.58],rot:[-.2,0,0]},
 {id:'molotov',name:'火炎瓶',short:'火炎瓶',type:'thrown',damage:90,rate:.95,mag:1,reserve:Infinity,spread:.002,recoil:.25,range:80,auto:false,action:'投げる',sound:[420,1200],pose:[.34,-.32,-.58],rot:[-.25,0,-.15]},
 {id:'flamethrower',name:'火炎放射器',short:'火炎放射',type:'flame',damage:11,rate:.065,mag:100,reserve:Infinity,spread:.035,recoil:.18,range:19,auto:true,action:'放射',sound:[90,520],pose:[.34,-.38,-.82],rot:[0,-.02,0]},
];

// Player / game state
const player={
  pos:new THREE.Vector3(0,0,34),yaw:0,pitch:-.08,vy:0,onGround:true,elevated:false,
  health:100,armor:35,wanted:0,money:3000,mode:'walk',car:null,ammo:12,reloading:0,lastCrime:-99,busted:0,dead:false,
  view:'third',faceAngle:Math.PI,moveAmount:0,runAmount:0,stepSide:1,insideShop:-1,escapeTimer:0,seenByPolice:false,vel:new THREE.Vector3(),landDip:0,stamina:100,
  train:null,station:null,aircraft:null,boat:null,trainOffset:0,trainLateral:0,trainSeated:false,trainSeatSide:1,trainCab:false,bus:null,busLocalX:0,busLocalZ:0,busSeated:false,queuedBusStop:null,turnLean:0,prevFaceAngle:Math.PI,bike:null,bikeSpeed:0,bikeAngle:0,bikePhase:0,bikeLean:0,punchT:0,punchSide:1,punchCd:0,punchAge:9,punchDur:.46,punchGuardFloor:0,punchStepX:0,punchStepZ:0,punchStepDist:0,combo:0,comboTimer:0,carjack:null,boost:100,weaponIndex:3,weaponAmmo:WEAPONS.map(w=>({mag:w.mag||0,reserve:w.reserve??0})),reloadingWeapon:-1,triggerLatched:false,swingT:0,policeStage:'none',policeWarned:false,policeWarnCd:0,resistCd:0,resistTimer:0,arrested:false,arrestFine:0,insideHome:false,shopFloor:0,outfitIndex:0,trainRating:100,trainComplaints:0,trainPraise:0
};
let telescope=null; // v83 observation-deck telescope {deckId,pos,zoom,prevYaw,prevPitch,prevRatio}
let started=false,lastShot=0,recoil=0,recoilPitch=0,recoilYaw=0,bob=0,shake=0,stepPhase=0,cameraPos=new THREE.Vector3(0,4,46),lookVel={x:0,y:0},firing=false;
const keys={};let joy={x:0,y:0,active:false};let gas=false,brake=false,runHeld=false,handbrake=false,steerLeft=false,steerRight=false,boostHeld=false,flyUp=false,flyDown=false,yokePitch=0;
let wheelAngle=0,wheelSteer=0,wheelPointer=null,wheelLastAngle=0;
let messageTimer=0;
function message(text,sec=2.2){
  // v85 while driving from the cab, centre text is short and brief so
  // it never covers the track ahead (「ボタンと会話があってまえみえん」)
  if(player.mode==='train'&&player.trainCab){sec=Math.min(sec,2.0);
    if(text.length>34)text=text.slice(0,34)+'…';}
  $('message').textContent=text;$('message').style.opacity=1;messageTimer=sec;}
function addWanted(n=1){
  player.wanted=clamp(player.wanted+n,0,5);player.lastCrime=performance.now()/1000;
  if(player.wanted>0)message(`手配度 ${'★'.repeat(player.wanted)}`,1.6);
}
const crimeCd={};
const pendingReports=[];
const witnessCd={};
function addWantedTo(cap,stars){
  const before=player.wanted;
  player.wanted=clamp(Math.max(player.wanted,Math.min(cap,player.wanted+stars)),0,5);
  player.lastCrime=performance.now()/1000;
  if(player.wanted>before)message(`手配度 ${'★'.repeat(player.wanted)}`,1.6);
  return player.wanted>before;
}
function losClear(a,b){
  // Approximate building occlusion on the ground plane. Indoor/train/shop
  // contexts are gated separately, so walls there cannot leak witnesses.
  const dx=b.x-a.x,dz=b.z-a.z,dist=Math.hypot(dx,dz);
  if(dist<8)return true;
  const steps=Math.min(28,Math.max(3,Math.ceil(dist/4)));
  for(let i=1;i<steps;i++){
    const t=i/steps,x=a.x+dx*t,z=a.z+dz*t;
    for(const c of colliders){
      if(x>c.minX+.25&&x<c.maxX-.25&&z>c.minZ+.25&&z<c.maxZ-.25)return false;
    }
  }
  return true;
}
function inBusCover(){ // v78 riding or driving a bus hides you from police
  return (player.mode==='bus'&&!!player.bus)||(player.mode==='drive'&&player.car&&player.car.type==='bus');
}
function inTrainCover(){ // v79 same setting as the bus
  return player.mode==='train'&&!!player.train;
}
function inVehicleCover(){return inBusCover()||inTrainCover();}
const BUS_EXPOSED_KEYS=new Set(['violence','gunfire','policeCar','severeCrash','property','animal','robbery']);
function crimeContext(){
  if(player.mode==='train'&&player.train)return 'train'; // v79 vehicle first
  if(inBusCover())return 'bus';
  if(player.insideHome)return 'home';
  if(player.insideShop>=0)return 'shop';
  if(player.station)return 'station';
  return 'outdoor';
}
function witnessEntry(kind,obj,pos,facing,police=false){
  return {kind,obj,pos:pos.clone(),facing,police,
    alive:()=>kind==='driver'?!obj.dead&&obj.occupied:kind==='officer'?!obj.dead:!obj.dead};
}
function collectWitnesses(pos,opts={}){
  const ctx=crimeContext(),sound=opts.sound??42,sight=opts.sight??64;
  const out=[];
  const consider=(entry,opts2={})=>{
    if(!entry.alive())return;
    const d=entry.pos.distanceTo(pos);
    const sameContext=opts2.sameContext!==false;
    if(!sameContext)return;
    const heard=d<=sound;
    let seen=false;
    if(d<=sight){
      if(ctx!=='outdoor'||d<8)seen=d<22||opts2.closeAware;
      else{
        const to=pos.clone().sub(entry.pos);to.y=0;
        const dot=to.lengthSq()>.01?to.normalize().dot(new THREE.Vector3(Math.sin(entry.facing),0,Math.cos(entry.facing))):1;
        seen=(d<9||dot>.12)&&losClear(entry.pos,pos);
      }
    }
    if(seen||heard)out.push({...entry,dist:d,seen,heard});
  };
  if(ctx==='home')return out;
  if(ctx==='outdoor'||ctx==='station'){
    for(const ped of peds)if(ped!==opts.excludePed&&!ped.dead)
      consider(witnessEntry('ped',ped,ped.group.position,ped.moveAngle??ped.angle));
    for(const v of victims)if(v!==opts.excludeVictim&&!v.dead&&v.kind==='station')
      consider(witnessEntry('victim',v,victimWorldPos(v),v.group.rotation.y),{closeAware:true});
    for(const officer of officers)if(officer!==opts.excludeOfficer&&!officer.dead)
      consider(witnessEntry('officer',officer,officer.group.position,officer.angle,true));
    for(const car of cars)if(car!==opts.excludeCar&&car!==player.car&&!car.dead&&car.occupied&&car.ai)
      consider(witnessEntry('driver',car,car.group.position,car.angle,!!(car.police&&!car.stolen)));
    if(typeof heli!=='undefined'&&heli.g?.visible&&heli.amount>.45&&player.wanted>=4)
      consider(witnessEntry('policeHeli',heli,heli.g.position,heli.g.rotation.y,true),{closeAware:true});
  }else if(ctx==='shop'){
    const shop=shops[player.insideShop];
    for(const v of victims)if(v!==opts.excludeVictim&&!v.dead&&v.shop===shop)
      consider(witnessEntry('victim',v,victimWorldPos(v),v.group.rotation.y),{closeAware:true});
  }else if(ctx==='train'&&opts.busExposed){
    // v79: only violence from inside the train exposes you (bus rules):
    // passengers see it, gunfire/crashes are heard/seen outside too.
    for(const v of victims)if(v!==opts.excludeVictim&&!v.dead&&v.train===player.train)
      consider(witnessEntry('victim',v,victimWorldPos(v),v.group.rotation.y),{closeAware:true});
    for(const ped of peds)if(ped!==opts.excludePed&&!ped.dead)
      consider(witnessEntry('ped',ped,ped.group.position,ped.moveAngle??ped.angle));
    for(const officer of officers)if(officer!==opts.excludeOfficer&&!officer.dead)
      consider(witnessEntry('officer',officer,officer.group.position,officer.angle,true));
  }else if(ctx==='bus'&&opts.busExposed){
    // v78: only violence from inside a bus exposes you -- passengers see
    // it, and gunfire/crashes are heard/seen outside too.
    const bus=player.bus||player.car;
    for(const v of victims)if(v!==opts.excludeVictim&&!v.dead&&v.bus===bus)
      consider(witnessEntry('victim',v,victimWorldPos(v),v.group.rotation.y),{closeAware:true});
    for(const ped of peds)if(ped!==opts.excludePed&&!ped.dead)
      consider(witnessEntry('ped',ped,ped.group.position,ped.moveAngle??ped.angle));
    for(const officer of officers)if(officer!==opts.excludeOfficer&&!officer.dead)
      consider(witnessEntry('officer',officer,officer.group.position,officer.angle,true));
  }
  // A surviving direct victim knows exactly who did it and can report,
  // even if nobody else was looking. A victim killed outright cannot.
  if(opts.victimPed&&!opts.victimPed.dead)
    out.unshift({...witnessEntry('ped',opts.victimPed,opts.victimPed.group.position,opts.victimPed.angle),dist:0,seen:true,heard:true,victim:true});
  if(opts.victim&&!opts.victim.dead)
    out.unshift({...witnessEntry('victim',opts.victim,victimWorldPos(opts.victim),opts.victim.group.rotation.y),dist:0,seen:true,heard:true,victim:true});
  if(opts.victimOfficer&&!opts.victimOfficer.dead)
    out.unshift({...witnessEntry('officer',opts.victimOfficer,opts.victimOfficer.group.position,opts.victimOfficer.angle,true),dist:0,seen:true,heard:true,victim:true});
  if(opts.victimDriver&&opts.driverCar&&!opts.driverCar.dead)
    out.unshift({...witnessEntry('driver',opts.driverCar,opts.driverCar.group.position,opts.driverCar.angle,!!(opts.driverCar.police&&!opts.driverCar.stolen)),dist:0,seen:true,heard:true,victim:true,
      alive:()=>!opts.driverCar.dead});
  return out.sort((a,b)=>(b.police-a.police)||(a.dist-b.dist));
}
function witnessCrime(pos,opts={}){
  if(!pos||player.dead)return false;
  const key=opts.key||'crime',stars=opts.stars??1,cap=opts.cap??5;
  // v78: inside a bus (riding or driving) police/witnesses cannot pin
  // anything on you -- unless you shoot, hit someone, or crash hard.
  if(inVehicleCover()){ // v79 bus + train
    if(!BUS_EXPOSED_KEYS.has(key))return false;
    opts={...opts,busExposed:true};
  }
  if(player.wanted>=cap&&!opts.force)return false;
  const witnesses=collectWitnesses(pos,opts);
  if(!witnesses.length)return false; // nobody saw or heard enough: no stars
  const now=performance.now()/1000;
  const police=witnesses.find(w=>w.police&&w.seen);
  if(police){
    if(now<(witnessCd[key+':police']||0))return 'police';
    witnessCd[key+':police']=now+(opts.policeCd??4.5);
    witnessCd[key]=now+(opts.cd??8);
    if(addWantedTo(cap,stars))message(`警察に見られた！${opts.label||'犯行'}`,2.4);
    return 'police';
  }
  if(now<(witnessCd[key]||0))return 'witnessed';
  witnessCd[key]=now+(opts.cd??8);
  const witness=witnesses[0];
  if(witness.kind==='ped'&&witness.obj){
    const wp=witness.obj;wp.reportT=Math.max(wp.reportT||0,rand(2.8,4.5));wp.reaction='report';wp.flee=0;wp.crouch=0;
    if(!wp.phone){wp.phone=box(.075,.15,.014,stdMat(0x14181f,.35,.25),0,-.05,.035,wp.rig.wristL,false);wp.phone.rotation.x=-.5;}
    wp.phone.visible=true;
    // v76: the phone report is visible/audible before stars land;
    // police stay low-level (arrest-focused, slow to escalate).
    message('目撃者がスマホで警察に通報している…',2.2);
    showSubtitle('目撃者「もしもし、警察ですか。今ここで…」',2.2);
  }
  pendingReports.push({t:opts.delay??rand(1.4,3.2),stars,cap,label:opts.label||'犯行',witness,busExposed:!!opts.busExposed,
    heardOnly:!witness.seen&&witness.heard});
  return 'report';
}
function updateReports(dt){
  for(let i=pendingReports.length-1;i>=0;i--){
    const r=pendingReports[i];r.t-=dt;
    if(r.witness&&!r.witness.alive()){pendingReports.splice(i,1);continue;} // silenced before reporting
    if(r.t>0)continue;
    pendingReports.splice(i,1);
    if(player.dead||player.wanted>=r.cap)continue;
    if(inVehicleCover()&&!r.busExposed)continue; // v79 slipped into a bus/train: report cannot identify you
    if(addWantedTo(r.cap,r.stars))
      message(r.heardOnly?`音に気づいた人が通報した（${r.label}）`:`目撃者が警察に通報した（${r.label}）`,2.6);
  }
}
function crimeWanted(key,n=1,cap=5,cdSec=8,pos=player.pos,opts={}){
  return witnessCrime(pos,{key,stars:n,cap,cd:cdSec,sound:opts.sound??46,label:opts.label||'器物損壊',...opts});
}
let trafficWarnCd=0;
function trafficWarning(text){
  const now=performance.now()/1000;
  if(now<trafficWarnCd)return;trafficWarnCd=now+14;
  message(text+'（注意のみ・手配度は上がらない）',2.2);beep(880,.09,'square',.035);
}
function noteResistance(reason='抵抗した'){
  const now=performance.now()/1000;
  if(player.wanted<=0||now<(player.resistCd||0))return;
  player.resistCd=now+6;player.busted=Math.max(0,player.busted-.45);
  addWanted(1);message(`${reason}！手配度が上がった`,2.4);
}
function showHitmarker(kill=false){const el=$('hitmarker');if(!el)return;el.textContent=kill?'✕':'×';el.style.color=kill?'#ffd23f':'#fff';el.classList.add('show');clearTimeout(showHitmarker.t);showHitmarker.t=setTimeout(()=>el.classList.remove('show'),kill?260:130);}
function addCombo(label,baseMoney=0){
  player.combo=Math.min(99,player.combo+1);player.comboTimer=4.5;
  const mult=1+Math.min(2,(player.combo-1)*.12),gain=Math.round(baseMoney*mult);
  if(gain>0)player.money+=gain;
  const el=$('combo');if(el){el.textContent=`${player.combo} COMBO${gain?`  +¥${gain.toLocaleString('ja-JP')}`:''}${label?`  ${label}`:''}`;el.style.opacity=1;el.classList.add('pop');setTimeout(()=>el.classList.remove('pop'),110);}
  beep(520+Math.min(760,player.combo*42),.09,'square',.045,180);
  return gain;
}
function damagePlayer(n,reason){
  if(player.dead)return;const df=$('damageFlash');if(df){df.style.opacity=Math.min(.55,.18+n/45);setTimeout(()=>df.style.opacity=0,90);}const absorbed=Math.min(player.armor,n*.55);player.armor-=absorbed;player.health-=(n-absorbed);shake=Math.min(1,shake+n/35);
  if(player.health<=0){player.health=0;endGame('倒れた',reason||'街の真ん中で力尽きた。');}
}

// Weapon view models (procedural, distinct silhouettes per weapon)
const weaponMats={
  dark:stdMat(0x1d2126,.34,.72),
  steel:stdMat(0x59636c,.30,.82),
  wood:stdMat(0x8a5a34,.78,.02),
  grip:stdMat(0x2c2f33,.88,.08),
  olive:stdMat(0x4c5a3a,.62,.28),
  skin:stdMat(0xd99e73,.72),
};
function buildWeaponModel(id,scale=1){
  const g=new THREE.Group(),m=weaponMats;
  const B=(w,h,d,mat,x,y,z,rx=0,ry=0,rz=0)=>{const q=box(w,h,d,mat,x,y,z,g,false);q.rotation.set(rx,ry,rz);return q;};
  const C=(r,len,mat,x,y,z,rx=Math.PI/2,rz=0)=>{const q=cyl(r,r,len,mat,x,y,z,g,12);q.rotation.x=rx;q.rotation.z=rz;return q;};
  if(id==='fist'){
    const hand=new THREE.Mesh(new THREE.SphereGeometry(.105,14,11),m.skin);hand.scale.set(1,.82,1.18);g.add(hand);
    for(let i=0;i<4;i++){const kn=new THREE.Mesh(new THREE.SphereGeometry(.038,9,7),m.skin);kn.position.set(-.062+i*.042,.035,-.105);g.add(kn);}
    C(.058,.44,stdMat(0x315a8c,.9),0,-.05,.25,Math.PI/2-.25);
  }else if(id==='bat'){
    C(.035,.78,m.wood,0,.10,-.28,Math.PI/2-.72);
    const barrel=C(.058,.52,m.wood,0,.34,-.58,Math.PI/2-.72);barrel.scale.set(1,1,1);
    C(.045,.16,m.grip,0,-.08,.02,Math.PI/2-.72);
  }else if(id==='knife'){
    B(.045,.16,.20,m.grip,0,-.03,.02,.25);
    const blade=B(.018,.11,.46,m.steel,0,.035,-.30,-.06);blade.scale.x=.55;
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.055,.18,4),m.steel);tip.position.set(0,.035,-.62);tip.rotation.x=-Math.PI/2;tip.scale.x=.28;g.add(tip);
    B(.11,.035,.035,m.steel,0,.01,-.10);
  }else if(id==='grenade'){
    const body=new THREE.Mesh(new THREE.SphereGeometry(.105,16,12),m.olive);body.scale.y=1.12;g.add(body);
    for(const y of[-.055,0,.055]){const ring=new THREE.Mesh(new THREE.TorusGeometry(.098,.012,6,18),m.dark);ring.position.y=y;ring.rotation.x=Math.PI/2;g.add(ring);}
    C(.032,.09,m.steel,0,.14,0,0);
    const pin=new THREE.Mesh(new THREE.TorusGeometry(.045,.008,6,14),m.steel);pin.position.set(.07,.17,0);g.add(pin);
    B(.035,.16,.055,m.steel,.055,.05,0,0,0,-.18);
  }else if(id==='rocket'){
    C(.105,1.05,m.olive,0,.02,-.28);
    const cone=new THREE.Mesh(new THREE.ConeGeometry(.105,.30,16),m.dark);cone.position.set(0,.02,-.96);cone.rotation.x=-Math.PI/2;g.add(cone);
    C(.125,.20,m.dark,0,.02,.30);
    B(.07,.24,.10,m.grip,0,-.17,-.05,.22);B(.07,.20,.09,m.grip,0,-.15,.28,.15);
    B(.05,.16,.22,m.dark,0,.17,-.35);C(.035,.18,m.steel,0,.22,-.35);
  }else if(id==='molotov'){
    const glass=new THREE.MeshStandardMaterial({color:0x3f7a4d,roughness:.18,metalness:.05,transparent:true,opacity:.88});
    C(.075,.30,glass,0,-.02,0,0);C(.035,.16,glass,0,.20,0,0);
    const cloth=B(.07,.18,.035,stdMat(0xe8dcc0,1),0,.31,0,.25);
    const flame=new THREE.Mesh(new THREE.ConeGeometry(.055,.20,10),new THREE.MeshBasicMaterial({color:0xff8a1f,transparent:true,opacity:.92}));
    flame.position.set(0,.47,0);g.add(flame);
  }else if(id==='flamethrower'){
    C(.16,.62,m.olive,0,.02,.18);C(.13,.52,m.steel,0,.02,-.18);
    C(.045,.72,m.dark,0,.04,-.62);const nozzle=new THREE.Mesh(new THREE.ConeGeometry(.085,.24,14),m.dark);
    nozzle.position.set(0,.04,-1.05);nozzle.rotation.x=-Math.PI/2;g.add(nozzle);
    B(.07,.26,.10,m.grip,0,-.22,-.08,.25);B(.06,.20,.09,m.grip,0,-.18,.34,.12);
    const pilot=new THREE.Mesh(new THREE.ConeGeometry(.045,.18,10),new THREE.MeshBasicMaterial({color:0xffb03a,transparent:true,opacity:.95}));
    pilot.position.set(0,.04,-1.22);pilot.rotation.x=-Math.PI/2;g.add(pilot);
  }else{
    const long=id==='sniper'?1.35:id==='shotgun'?1.12:id==='rifle'?1.05:id==='smg'?.88:.62;
    B(.105,.15,.52*long,m.dark,0,0,-.14*long);
    B(.085,.075,.42*long,m.steel,0,.095,-.28*long);
    C(id==='shotgun'?.045:.032,.34*long,m.dark,0,.035,-.55*long);
    const grip=B(.095,.32,.13,m.grip,0,-.20,.08,.28);
    if(id!=='pistol'){
      B(.09,.30,.11,m.grip,0,-.24,-.18,.18);                 // magazine
      B(.09,.13,.34,id==='shotgun'?m.wood:m.grip,0,-.015,.30,-.06); // stock
      B(.035,.13,.035,m.dark,0,.17,-.48*long);                // front sight
    }else B(.025,.09,.025,m.dark,0,.18,-.38);
    if(id==='smg'){C(.05,.30,m.dark,0,.035,-.72);B(.075,.38,.09,m.grip,0,-.28,-.10,.08);}
    if(id==='shotgun'){B(.11,.11,.34,m.wood,0,-.055,-.48);C(.052,.16,m.steel,0,.035,-.78);}
    if(id==='rifle'){B(.045,.10,.30,m.dark,0,.18,-.18);B(.08,.34,.10,m.grip,0,-.27,-.16,.32);}
    if(id==='sniper'){
      C(.045,.34,m.dark,0,.20,-.20);C(.058,.07,m.steel,0,.20,-.39);C(.058,.07,m.steel,0,.20,-.02);
      B(.08,.36,.10,m.grip,0,-.27,-.12,.22);
      for(const side of[-1,1])C(.014,.34,m.steel,side*.09,-.22,-.72,Math.PI/2-.55,side*.35);
    }
  }
  // Shared close-up detail: rails, trigger guard, fasteners and grip ribs.
  if(['pistol','smg','shotgun','rifle','sniper','flamethrower'].includes(id)){
    for(let i=0;i<5;i++)B(.075,.022,.045,m.dark,0,.155,-.12-i*.11);
    const guard=new THREE.Mesh(new THREE.TorusGeometry(.075,.012,6,16,Math.PI),m.dark);
    guard.position.set(0,-.105,-.02);guard.rotation.z=Math.PI;g.add(guard);
    B(.018,.075,.025,m.steel,0,-.075,-.015,.28);
    for(const sx of[-.056,.056])for(const sz of[-.28,.02]){const screw=C(.014,.012,m.steel,sx,.025,sz,0,Math.PI/2);}
    for(let i=0;i<4;i++)B(.102,.014,.018,m.dark,0,-.13-i*.055,.105-i*.018,.28);
    B(.012,.055,.16,m.steel,.057,.045,-.16); // ejection port / side plate
  }
  if(id==='bat'){for(let i=0;i<5;i++){const ring=new THREE.Mesh(new THREE.TorusGeometry(.043,.006,6,14),m.grip);ring.position.set(0,-.02+i*.055,.01-i*.045);ring.rotation.x=.72;g.add(ring);}}
  if(id==='knife'){B(.052,.025,.20,stdMat(0x5d2d1d,.72),0,-.03,.02,.25);}
  g.scale.setScalar(scale);
  g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  return g;
}
const gun=new THREE.Group();camera.add(gun);gun.position.set(.34,-.34,-.72);gun.rotation.y=-.04;
const gunModels=WEAPONS.map(w=>{const model=buildWeaponModel(w.id,1);model.visible=false;gun.add(model);return model;});
const fist=new THREE.Group();camera.add(fist);fist.visible=false;
{const skin=stdMat(0xd99e73,.72);
 const hand=new THREE.Mesh(new THREE.SphereGeometry(.105,14,11),skin);hand.scale.set(1,.82,1.18);fist.add(hand);
 for(let i=0;i<4;i++){const kn=new THREE.Mesh(new THREE.SphereGeometry(.038,9,7),skin);kn.position.set(-.062+i*.042,.035,-.105);fist.add(kn);}
 const arm=cyl(.055,.07,.42,stdMat(0x315a8c,.9),0,-.05,.24,fist,10);arm.rotation.x=Math.PI/2-.25;}
// First-person cockpit: dashboard, wheel, mirrors and pillars always readable.
const cockpit=new THREE.Group();cockpit.position.set(0,-.10,-.18);cockpit.scale.setScalar(.88);camera.add(cockpit);cockpit.visible=false;
let cockpitWheel=null,cockpitNeedle=null;
{
  const dashMat=stdMat(0x20242a,.78,.08);
  const leatherMat=stdMat(0x2b2f36,.92);
  const trimMat=stdMat(0x59636e,.38,.55);
  const stitchMat=basicMat(0xc8b28a);
  const dash=box(1.72,.30,.46,dashMat,0,-.56,-.82,cockpit,false);dash.rotation.x=.20;
  box(1.72,.06,.34,leatherMat,0,-.42,-.88,cockpit,false);
  box(1.66,.018,.018,stitchMat,0,-.455,-.705,cockpit,false);
  // centre console, gear selector and cupholders (right-hand-drive cabin)
  const consoleBox=box(.34,.34,.62,dashMat,.02,-.72,-.58,cockpit,false);consoleBox.rotation.x=.18;
  box(.10,.16,.10,trimMat,.02,-.58,-.48,cockpit,false);
  const knob=new THREE.Mesh(new THREE.SphereGeometry(.045,12,9),leatherMat);knob.position.set(.02,-.48,-.48);cockpit.add(knob);
  for(const cx of[-.09,.13]){const cup=new THREE.Mesh(new THREE.TorusGeometry(.045,.012,6,18),trimMat);cup.rotation.x=Math.PI/2;cup.position.set(cx,-.60,-.34);cockpit.add(cup);}
  // infotainment screen with a tiny procedural map (no photo asset)
  const screenTex=canvasTex(256,160,(x,w,h)=>{x.fillStyle='#10202e';x.fillRect(0,0,w,h);x.strokeStyle='#3d6b86';x.lineWidth=10;x.beginPath();x.moveTo(0,118);x.quadraticCurveTo(90,88,150,104);x.quadraticCurveTo(205,118,w,82);x.stroke();
    x.strokeStyle='#d7e5ec';x.lineWidth=5;for(let i=0;i<6;i++){x.beginPath();x.moveTo(18+i*42,0);x.lineTo(8+i*46,h);x.stroke();x.beginPath();x.moveTo(0,22+i*24);x.lineTo(w,14+i*26);x.stroke();}
    x.strokeStyle='#ffd23f';x.lineWidth=7;x.beginPath();x.moveTo(42,142);x.quadraticCurveTo(105,92,142,96);x.quadraticCurveTo(182,100,214,42);x.stroke();
    x.fillStyle='#fff';x.beginPath();x.moveTo(142,82);x.lineTo(154,104);x.lineTo(142,98);x.lineTo(130,104);x.fill();
    x.fillStyle='rgba(255,255,255,.92)';x.font='bold 19px sans-serif';x.fillText('なにわナビ',14,26);});
  const screen=box(.36,.22,.025,new THREE.MeshBasicMaterial({map:screenTex}),-.13,-.43,-.84,cockpit,false);screen.rotation.x=-.14;screen.rotation.y=.10;
  box(.40,.26,.018,dashMat,-.13,-.43,-.855,cockpit,false);
  for(const vx of[-.58,-.38,.08,.62])box(.15,.05,.03,darkMat,vx,-.42,-.86,cockpit,false); // vents
  for(let i=0;i<4;i++)box(.055,.035,.02,trimMat,-.24+i*.075,-.585,-.80,cockpit,false); // climate buttons
  // right-hand steering wheel at hand height, not oversized
  cockpitWheel=new THREE.Group();cockpitWheel.position.set(.36,-.47,-.64);cockpitWheel.rotation.x=-.36;cockpitWheel.visible=false;cockpit.add(cockpitWheel); // HTML wheel is the single on-screen wheel
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.185,.024,10,36),leatherMat);cockpitWheel.add(rim);
  box(.34,.038,.03,trimMat,0,0,0,cockpitWheel,false);box(.038,.27,.03,trimMat,0,-.06,0,cockpitWheel,false);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.062,.062,.045,18),dashMat);hub.rotation.x=Math.PI/2;cockpitWheel.add(hub);
  const hubRing=new THREE.Mesh(new THREE.TorusGeometry(.038,.006,6,24),stitchMat);hubRing.position.z=.026;cockpitWheel.add(hubRing);
  box(.16,.025,.025,dashMat,.20,.055,.02,cockpitWheel,false); // indicator stalk
  // twin instrument dials + needle behind the wheel
  const cluster=box(.36,.18,.03,dashMat,.36,-.36,-.82,cockpit,false);cluster.rotation.x=-.14;
  for(const dx of[-.085,.085]){
    const dial=new THREE.Mesh(new THREE.CircleGeometry(.062,28),basicMat(0x10161e));
    dial.position.set(.36+dx,-.36,-.80);cockpit.add(dial);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.062,.006,6,32),trimMat);ring.position.copy(dial.position);cockpit.add(ring);
    for(let i=0;i<7;i++){const a=-2.25+i*.75;box(.006,.018,.006,basicMat(0xe8f2f8),.36+dx+Math.sin(a)*.048,-.36+Math.cos(a)*.048,-.795,cockpit,false);}
  }
  cockpitNeedle=box(.010,.095,.010,basicMat(0xff5252),.445,-.36,-.79,cockpit,false);
  cockpitNeedle.geometry.translate(0,.035,0);
  // rear-view mirror + side mirrors + A-pillars, kept to the edges
  const mirrorMat=new THREE.MeshPhysicalMaterial({color:0xcfe6f4,roughness:.04,metalness:.72,envMapIntensity:1.7});
  box(.40,.11,.03,dashMat,0,.36,-.80,cockpit,false);
  const rm=new THREE.Mesh(planeGeo(.36,.085),mirrorMat);rm.position.set(0,.36,-.782);cockpit.add(rm);
  box(.035,.09,.025,dashMat,0,.45,-.80,cockpit,false);
  for(const side of[-1,1]){
    box(.17,.11,.03,dashMat,side*.80,.08,-.74,cockpit,false);
    const sm=new THREE.Mesh(planeGeo(.145,.085),mirrorMat);sm.position.set(side*.80,.08,-.722);sm.rotation.y=side*-.16;cockpit.add(sm);
    const pillar=box(.055,.92,.055,dashMat,side*.86,.02,-.82,cockpit,false);pillar.rotation.z=side*.28;
  }
}
const muzzle=new THREE.PointLight(0xffb84d,0,18);muzzle.position.set(.34,-.2,-1.25);camera.add(muzzle);


// Player avatar (third-person): same detailed human rig as NPCs, always near LOD.
const playerRig=makeHuman({
  height:1.76,build:1.02,female:false,style:'jacket',hairStyle:'part',age:.28,
  skin:skinMats[0],top:clothes[0],bottom:denimMats[1],hair:hairMats[1],shoe:shoeMats[0],
  backpack:true,backpackMat:clothes[6],gripRight:true,headVariant:1
});
const playerAvatar=playerRig.group;scene.add(playerAvatar);
playerRig.setDetail(true,true);
{
  const handGun=new THREE.Group();
  handGun.position.set(0,-.105,.055);handGun.rotation.x=Math.PI/2-.12;
  playerRig.wristR.add(handGun);playerRig.handGun=handGun;
  playerRig.weaponModels=WEAPONS.map(w=>{const model=buildWeaponModel(w.id,.72);model.visible=false;handGun.add(model);return model;});
}


function currentWeapon(){return WEAPONS[player.weaponIndex];}
function currentAmmo(){return player.weaponAmmo[player.weaponIndex];}
function syncLegacyAmmo(){player.ammo=currentAmmo().mag;}
function weaponAmmoText(w=currentWeapon(),a=currentAmmo()){
  if(w.type==='melee'||w.type==='blade')return '∞';
  return `${a.mag} / ${a.reserve===Infinity?'∞':a.reserve}`;
}
function updateWeaponVisibility(){
  const w=currentWeapon(),melee=w.type==='melee'||w.type==='blade';
  const inHand=(player.mode==='walk'||player.mode==='train'||player.mode==='bus')&&started&&!player.dead;
  gunModels.forEach((model,i)=>model.visible=i===player.weaponIndex&&w.id!=='fist');
  if(playerRig.weaponModels)playerRig.weaponModels.forEach((model,i)=>model.visible=i===player.weaponIndex&&w.id!=='fist');
  const punching=player.punchAge<player.punchDur;
  gun.visible=inHand&&player.view==='first'&&w.id!=='fist'&&(!punching||melee);
  fist.visible=inHand&&player.view==='first'&&(w.id==='fist'||punching);
  if(playerRig.handGun)playerRig.handGun.visible=inHand&&player.view!=='first'&&w.id!=='fist'&&(firing||player.reloading>0||player.runAmount<.45||melee)&&!punching;
}
function poseFirstPersonFist(){
  // Guard at the lower corner, pull back on the windup, thrust to the centre
  // of the screen at full extension, then recover along the same path.
  const pc=punchCurve(player.punchAge,player.punchDur),side=player.punchSide;
  const gx=side*.27,gy=-.29,gz=-.44;
  const wx=side*.33,wy=-.24,wz=-.35;
  const ex=side*.06,ey=-.17,ez=-.80;
  const w=pc.windup*(1-pc.extend);
  fist.position.set(
    lerp(lerp(gx,wx,w),ex,pc.extend),
    lerp(lerp(gy,wy,w),ey,pc.extend),
    lerp(lerp(gz,wz,w),ez,pc.extend));
  fist.rotation.set(-.2-pc.extend*.25,side*-.15*(1-pc.extend),side*pc.extend*.7);
}
function refreshWeaponUI(){
  const w=currentWeapon();
  const fire=$('btnFire');if(fire)fire.textContent=w.action;
  const reloadBtn=$('btnReload');if(reloadBtn)reloadBtn.textContent=(w.type==='melee'||w.type==='blade')?'武器':'装填';
  document.querySelectorAll('#weaponGrid button').forEach((el,i)=>{
    el.classList.toggle('active',i===player.weaponIndex);
    const small=el.querySelector('small');if(small)small.textContent=weaponAmmoText(WEAPONS[i],player.weaponAmmo[i]);
  });
  updateWeaponVisibility();
}
function selectWeapon(index,announce=true){
  index=((index%WEAPONS.length)+WEAPONS.length)%WEAPONS.length;
  if(index===player.weaponIndex){refreshWeaponUI();return;}
  player.weaponIndex=index;player.reloading=0;player.reloadingWeapon=-1;player.triggerLatched=false;syncLegacyAmmo();
  refreshWeaponUI();
  if(announce&&started){message(`${currentWeapon().name}　${weaponAmmoText()}`,1.25);beep(620,.055,'square',.04);setTimeout(()=>beep(840,.05,'square',.035),55);}
}
function cycleWeapon(step=1){selectWeapon(player.weaponIndex+step);}
function refillAllWeapons(){
  player.weaponAmmo=WEAPONS.map(w=>({mag:w.mag||0,reserve:w.reserve??0}));
  syncLegacyAmmo();refreshWeaponUI();
}
// Ward area select / fast travel (fictional ward names).
function refreshAreaUI(){
  const current=districtAt(player.pos.x,player.pos.z);
  document.querySelectorAll('#areaGrid button').forEach((el,i)=>{
    if(i>=DISTRICTS.length)return; // v69 park destination button
    el.classList.toggle('current',DISTRICTS[i]===current);
    const small=el.querySelector('small');if(small)small.textContent=DISTRICTS[i]===current?'現在地':DISTRICTS[i].desc;
  });
}
function anyPanelOpen(){return ['weaponWheel','areaPanel','menuPanel','mapPanel'].some(id=>!$(id)?.classList.contains('hidden'));}
function toggleAreaPanel(force){
  const panel=$('areaPanel');if(!panel)return;
  const show=force!==undefined?force:panel.classList.contains('hidden');
  if(show){refreshAreaUI();$('weaponWheel')?.classList.add('hidden');$('menuPanel')?.classList.add('hidden');$('mapPanel')?.classList.add('hidden');}
  panel.classList.toggle('hidden',!show);
}
function toggleMenuPanel(force){
  const panel=$('menuPanel');if(!panel)return;
  const show=force!==undefined?force:panel.classList.contains('hidden');
  if(show){$('weaponWheel')?.classList.add('hidden');$('areaPanel')?.classList.add('hidden');$('mapPanel')?.classList.add('hidden');}
  panel.classList.toggle('hidden',!show);
}
function safeLandSpawn(x,z){
  const ok=(px,pz)=>!isWaterAt(px,pz)&&!isPierAt(px,pz)&&Math.abs(px)<448&&Math.abs(pz)<448
    &&!colliders.some(c=>px>c.minX-1&&px<c.maxX+1&&pz>c.minZ-1&&pz<c.maxZ+1);
  if(ok(x,z))return[x,z];
  for(let r=6;r<=140;r+=6)for(let i=0;i<16;i++){
    const a=i/16*Math.PI*2,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
    if(ok(px,pz))return[px,pz];
  }
  return[14.5,0];
}
function fastTravelDistrict(index){
  const district=DISTRICTS[index];if(!district)return;
  endTelescope(true); // v83
  toggleAreaPanel(false);
  if(!started||player.dead)return;
  // Ward travel works from anywhere: inside a shop/home/station/train,
  // while driving, cycling or flying, and at any wanted level. Vehicles
  // are left where they are and the player arrives on foot.
  if(player.car){player.car.speed=0;player.car.ai=false;player.car.occupied=false;player.car=null;}
  if(player.bike){player.bike.g.rotation.z=.07;player.bike=null;player.bikeSpeed=0;}
  if(player.boat){player.boat.speed=0;player.boat=null;}
  player.train=null;player.trainSeated=false;player.bus=null;player.busSeated=false;player.queuedBusStop=null;player.station=null;player.aircraft=null;player.boat=null;player.carjack=null;
  player.mode='walk';player.insideShop=-1;player.insideHome=false;player.shopFloor=0;player.deck=null;
  gas=brake=flyUp=flyDown=handbrake=boostHeld=false;wheelAngle=0;wheelSteer=0;firing=false;
  document.body.classList.remove('driving','busdrive','cycling','train','bus','flying','boating');
  $('btnEnter').textContent='乗る';$('btnRun').textContent='走る';
  $('btnGas').textContent='アクセル';$('btnBrake').innerHTML='ブレーキ<small>バック</small>';$('btnHorn').textContent='クラクション';
  const [x,z]=safeLandSpawn(district.spawn[0],district.spawn[1]); // v76 never arrive in river/sea/canal
  player.pos.set(x,0,z);player.pos.y=groundHeight(player.pos,0,false);
  player.vel.set(0,0,0);player.vy=0;player.onGround=true;player.elevated=false;
  player.yaw=0;player.pitch=-.08;player.faceAngle=Math.PI;player.moveAmount=0;player.runAmount=0;
  cameraPos.set(x,player.pos.y+4.2,z+9.5);camera.position.copy(cameraPos);
  playerAvatar.position.copy(player.pos);
  message(`${district.name}へ移動：${district.desc}`,3);saveProgress();
  beep(660,.09,'sine',.06);setTimeout(()=>beep(990,.12,'sine',.055),90);
  refreshAreaUI();
}
{ // Area panel grid
  const grid=$('areaGrid'),panel=$('areaPanel');
  if(grid&&panel){
    DISTRICTS.forEach((district,i)=>{
      const b=document.createElement('button');b.type='button';
      b.innerHTML=`${district.name}<small>${district.desc}</small>`;
      scrollTapButton(b,()=>fastTravelDistrict(i));
      grid.appendChild(b);
    });
    {const b=document.createElement('button');b.type='button'; // v69 park destination
     b.innerHTML=`なにわムービーパーク<small>此花区・湾岸の映画テーマパーク</small>`;
     scrollTapButton(b,()=>{fastTravelDistrict(DISTRICTS.findIndex(d=>d.id==='konohana'));
       player.pos.set(-288,0,45);player.yaw=Math.PI/2;player.faceAngle=-Math.PI/2;
       cameraPos.set(-280,4.2,45);camera.position.copy(cameraPos);
       message('なにわムービーパークへ移動：ゲートから入れる',3);saveProgress();});
     grid.appendChild(b);}
    tapButton('areaClose',()=>toggleAreaPanel(false));
    panel.addEventListener('pointerdown',e=>{if(e.target===panel)toggleAreaPanel(false);});panel.addEventListener('touchstart',e=>{if(e.target===panel){e.preventDefault();toggleAreaPanel(false);}},{passive:false});
  }
}
syncLegacyAmmo();refreshWeaponUI();
{ // Weapon wheel / grid
  const grid=$('weaponGrid'),wheel=$('weaponWheel');
  if(grid&&wheel){
    WEAPONS.forEach((w,i)=>{
      const b=document.createElement('button');b.type='button';
      b.innerHTML=`${i===9?'0':i===10?'-':i===11?'=':i+1}. ${w.name}<small>${weaponAmmoText(w,player.weaponAmmo[i])}</small>`;
      scrollTapButton(b,()=>{selectWeapon(i);wheel.classList.add('hidden');});
      grid.appendChild(b);
    });
    tapButton('weaponClose',()=>wheel.classList.add('hidden'));
    wheel.addEventListener('pointerdown',e=>{if(e.target===wheel)wheel.classList.add('hidden');});wheel.addEventListener('touchstart',e=>{if(e.target===wheel){e.preventDefault();wheel.classList.add('hidden');}},{passive:false});
  }
}
syncLegacyAmmo();refreshWeaponUI();

// Enterable shops, shopping mall and the player's apartment home.
// All names are fictional. Interiors are detailed procedural rooms placed
// away from the city grid; bounds/floor height are generalized per place.
const shops=[
  {name:'なにわコンビニ',type:'convenience',x:16.8,z:-22,side:1,sign:'コンビニ',color:0x1d7a4f,item:{label:'おにぎりセット',price:500,kind:'heal'}},
  {name:'たこ焼き屋',type:'food',x:-16.8,z:22,side:-1,sign:'たこ焼き',color:0xc62828,item:{label:'たこ焼き大盛り',price:700,kind:'heal'}},
  {name:'うどん食堂',type:'food',x:106.8,z:-42,side:1,sign:'うどん',color:0xef6c00,item:{label:'肉うどん定食',price:900,kind:'healArmor'}},
  {name:'薬局・回復',type:'pharmacy',x:-106.8,z:-116,side:-1,sign:'薬局',color:0x1565c0,item:{label:'救急セット',price:1200,kind:'full'}},
  {name:'スポーツ用品店',type:'sports',x:196.8,z:132,side:1,sign:'スポーツ',color:0x00838f,item:{label:'防具ベスト',price:2500,kind:'armor'}},
  {name:'カフェなにわ',type:'cafe',x:-196.8,z:-42,side:-1,sign:'カフェ',color:0x6d4c41,item:{label:'濃いコーヒー',price:600,kind:'stamina'}},
  {name:'かわぞえコンビニ',type:'convenience',x:-163.2,z:-240,side:1,sign:'コンビニ',color:0x2e7d52,item:{label:'弁当・お茶セット',price:650,kind:'heal'}},
  {name:'パン屋こむぎ',type:'bakery',x:73.2,z:68,side:-1,sign:'パン屋',color:0xd98a25,item:{label:'焼きたてパン袋',price:600,kind:'stamina'}},
  {name:'ラーメンなにわ',type:'food',x:-73.2,z:116,side:1,sign:'ラーメン',color:0xb7372e,item:{label:'濃厚ラーメン',price:950,kind:'healArmor'}},
  {name:'古着屋まわり道',type:'clothing',x:163.2,z:-132,side:-1,sign:'古着',color:0x68418f,item:{label:'防寒ジャケット',price:1800,kind:'armor'}},
  {name:'家電なにわ',type:'electronics',x:-163.2,z:122,side:1,sign:'家電',color:0x176b87,item:{label:'携帯充電セット',price:900,kind:'stamina'}},
  {name:'スーパーかわぞえ',type:'supermarket',x:253.2,z:42,side:-1,sign:'スーパー',color:0x2e7d32,item:{label:'惣菜・飲料セット',price:800,kind:'heal'}},
  {name:'なにわモール',type:'mall',mall:true,x:300,z:-180,side:1,sign:'なにわモール',color:0x315a8c,item:{label:'フードコート定食',price:1000,kind:'healArmor'}},
  // v45 enterable landmarks (fictional names; interiors in buildLandmarkInterior)
  {name:'きたまちツインタワー',type:'landmark',landmark:'twin',x:-135,z:-225,side:1,sign:'ツインタワー',color:0x174f6b,
   item:{label:'空中庭園カフェセット',price:900,kind:'healArmor'},returnPos:new THREE.Vector3(-135,0,-200),gateYaw:0,exitYaw:0,entranceYaw:Math.PI,
   bounds:{hx:30,hz:22,height:30},interior:new THREE.Vector3(3050,0,700),wallColor:0xe8e2d4,
   enterMsg:'きたまちツインタワー：ロビー・受付・エレベーターで空中庭園展望フロアへ',exitMsg:'ツインタワーを出た'},
  {name:'なにわ城・天守',type:'landmark',landmark:'castle',x:225,z:-135,side:1,sign:'なにわ城',color:0x2e5b3a,
   item:{label:'城下町のお土産セット',price:800,kind:'heal'},returnPos:new THREE.Vector3(225,0,-92),gateYaw:0,exitYaw:0,entranceYaw:Math.PI,
   bounds:{hx:30,hz:24,height:24},interior:new THREE.Vector3(3300,0,700),wallColor:0xf0e9da,floorColor:0xe8dcc2,
   enterMsg:'なにわ城・天守：鎧と屏風の展示、階段で二階と最上階の展望へ',exitMsg:'天守を出た。城公園の堀が見える'},
  {name:'どうとん川アーケード',type:'landmark',landmark:'doton',x:0,z:45,side:1,sign:'どうとん川',color:0x8a1f2d,
   item:{label:'食い倒れセット',price:1100,kind:'healArmor'},returnPos:new THREE.Vector3(-36,0,59),gateYaw:0,exitYaw:0,entranceYaw:Math.PI,
   bounds:{hx:40,hz:18,height:13},interior:new THREE.Vector3(3550,0,700),wallColor:0xf0dfc8,floorColor:0xe6d3ae,
   enterMsg:'どうとん川アーケード：屋台と提灯、運河の船が見える',exitMsg:'アーケードを出た。運河沿いの遊歩道'},
  {name:'みなみ展望塔',type:'landmark',landmark:'tower',x:45,z:225,side:1,sign:'展望塔',color:0x8a1f2d,
   item:{label:'展望塔グッズ＋お菓子',price:700,kind:'heal'},returnPos:new THREE.Vector3(45,0,236),gateYaw:0,exitYaw:0,entranceYaw:Math.PI,
   bounds:{hx:18,hz:18,height:30},interior:new THREE.Vector3(3800,0,700),wallColor:0xf0e2d2,
   enterMsg:'みなみ展望塔：お土産とおみくじ、エレベーターで展望台へ',exitMsg:'展望塔を出た。下町の飲食店街'},
  {name:'そらまちタワー',type:'landmark',landmark:'supertall',x:135,z:225,side:1,sign:'そらまち',color:0x4527a0,
   item:{label:'60F展望台カフェセット',price:1200,kind:'healArmor'},returnPos:new THREE.Vector3(135,0,252),gateYaw:0,exitYaw:0,entranceYaw:Math.PI,
   bounds:{hx:24,hz:20,height:42},interior:new THREE.Vector3(4050,0,700),wallColor:0xe9e4f2,
   enterMsg:'そらまちタワー：ロビーからエレベーターで60F展望台へ',exitMsg:'そらまちタワーを出た'},
  {name:'にしドーム球場',type:'landmark',landmark:'dome',x:-225,z:135,side:1,sign:'にしドーム',color:0x315a8c,
   item:{label:'球場グルメセット',price:1000,kind:'healArmor'},returnPos:new THREE.Vector3(-225,0,174),gateYaw:0,exitYaw:0,entranceYaw:Math.PI,
   bounds:{hx:42,hz:32,height:25},interior:new THREE.Vector3(4300,0,700),wallColor:0xdfe6ee,lightPower:420,
   enterMsg:'にしドーム球場：試合中！スタンドへ上がって観戦できる',exitMsg:'ドームを出た'},
  {name:'うみべ水族館',type:'landmark',landmark:'aquarium',x:-340,z:212,side:1,sign:'水族館',color:0x0d4d66,
   item:{label:'水族館グッズ＋ドリンク',price:850,kind:'stamina'},returnPos:new THREE.Vector3(-312,0,212),gateYaw:Math.PI/2,exitYaw:-Math.PI/2,entranceYaw:Math.PI,
   bounds:{hx:34,hz:24,height:17},interior:new THREE.Vector3(4550,0,700),wallColor:0x1d3d56,floorColor:0xbcd2d8,lightPower:200,
   enterMsg:'うみべ水族館：大水槽・クラゲ・ペンギン、2F観覧デッキへ',exitMsg:'水族館を出た。湾岸の遊歩道'},
  {name:'うみべ大観覧車',type:'landmark',landmark:'ferris',x:-310,z:238,side:1,sign:'観覧車',color:0x8a2d5b,
   item:{label:'観覧車グッズ＋ジュース',price:650,kind:'stamina'},returnPos:new THREE.Vector3(-298,0,238),gateYaw:Math.PI/2,exitYaw:-Math.PI/2,entranceYaw:Math.PI,
   bounds:{hx:26,hz:20,height:26},interior:new THREE.Vector3(4800,0,700),wallColor:0xf2e2ec,
   enterMsg:'うみべ大観覧車：乗り場からゴンドラに乗れる',exitMsg:'観覧車乗り場を出た'},
  // v54: enterable convenience stores spread across the wards (fictional names).
  // Appended at the end so existing saved insideShop indices stay valid.
  {name:'きたまちコンビニ',type:'convenience',x:73.2,z:-222,side:-1,sign:'コンビニ',color:0x1565c0,item:{label:'おにぎり・味噌汁セット',price:550,kind:'heal'}},
  {name:'ひがしコンビニ',type:'convenience',x:196.8,z:-312,side:1,sign:'コンビニ',color:0xc62828,item:{label:'サンドイッチセット',price:600,kind:'heal'}},
  {name:'かわひがしコンビニ',type:'convenience',x:343.2,z:-22,side:-1,sign:'コンビニ',color:0x2e7d52,item:{label:'弁当・お茶セット',price:650,kind:'heal'}},
  {name:'ひらのコンビニ',type:'convenience',x:343.2,z:150,side:-1,sign:'コンビニ',color:0xef6c00,item:{label:'惣菜パンセット',price:580,kind:'stamina'}},
  {name:'すみよしコンビニ',type:'convenience',x:73.2,z:312,side:-1,sign:'コンビニ',color:0x00838f,item:{label:'おにぎりセット',price:500,kind:'heal'}},
  {name:'みなとコンビニ',type:'convenience',x:-343.2,z:42,side:-1,sign:'コンビニ',color:0x1d7a4f,item:{label:'港の弁当セット',price:680,kind:'healArmor'}},
  {name:'にしコンビニ',type:'convenience',x:-163.2,z:-312,side:-1,sign:'コンビニ',color:0x6a1b9a,item:{label:'朝食セット',price:560,kind:'stamina'}},
  {name:'いくのコンビニ',type:'convenience',x:253.2,z:240,side:-1,sign:'コンビニ',color:0xad1457,item:{label:'焼きそばパンセット',price:590,kind:'heal'}},
  // v65: more enterable places (bookstore / gym / sento / clinic / school /
  // office / izakaya / home centre / game centre + north supermarket and
  // south drugstore). Appended at the end so saved insideShop indices stay
  // valid; interiors live on a second row (z=900) clear of home (2600,700)
  // and the landmark interiors (3050+). Facades sit on avenue sidewalks,
  // clear of roads / elevated rail / expressway / water (verified in v65).
  {name:'本屋うめだ',type:'bookstore',x:106.8,z:-68,side:1,sign:'本屋',color:0x5d4037,item:{label:'雑誌・文庫セット',price:700,kind:'stamina'},interior:new THREE.Vector3(700,0,900)},
  {name:'ジムなにわ',type:'gym',x:-196.8,z:112,side:1,sign:'ジム',color:0x00838f,item:{label:'プロテイン・タオル',price:800,kind:'stamina'},interior:new THREE.Vector3(770,0,900)},
  {name:'銭湯みなみ',type:'sento',x:73.2,z:222,side:-1,sign:'銭湯',color:0x1565c0,item:{label:'風呂上がりセット',price:900,kind:'healArmor'},interior:new THREE.Vector3(840,0,900)},
  {name:'クリニックひがし',type:'clinic',x:226.8,z:68,side:1,sign:'病院',color:0x2e9e5b,item:{label:'診察・点滴セット',price:2000,kind:'full'},interior:new THREE.Vector3(910,0,900)},
  {name:'なにわ学校',type:'school',x:343.2,z:-152,side:-1,sign:'学校',color:0xef6c00,item:{label:'給食セット',price:600,kind:'heal'},interior:new THREE.Vector3(980,0,900)},
  {name:'オフィスきたまち',type:'office',x:-16.8,z:-222,side:-1,sign:'オフィス',color:0x37474f,item:{label:'社食セット',price:750,kind:'heal'},interior:new THREE.Vector3(1050,0,900)},
  {name:'居酒屋てんのうじ',type:'izakaya',x:106.8,z:68,side:1,sign:'居酒屋',color:0x8a1f2d,item:{label:'串カツ盛り合わせ',price:1100,kind:'healArmor'},interior:new THREE.Vector3(1120,0,900)},
  {name:'ホームセンターみなと',type:'homecenter',x:-253.2,z:212,side:1,sign:'ホームセンター',color:0x2e7d32,item:{label:'工具セット',price:1600,kind:'armor'},interior:new THREE.Vector3(1190,0,900)},
  {name:'ゲームセンターひらの',type:'gamecenter',x:343.2,z:68,side:-1,sign:'ゲーム',color:0x6a1b9a,item:{label:'クレーンゲーム景品',price:600,kind:'stamina'},interior:new THREE.Vector3(1260,0,900)},
  {name:'スーパーきた',type:'supermarket',x:16.8,z:-480,side:1,sign:'スーパー',color:0x2e7d32,item:{label:'北岸の惣菜セット',price:820,kind:'heal'},interior:new THREE.Vector3(1330,0,900)},
  {name:'ドラッグみなみ',type:'pharmacy',x:196.8,z:330,side:1,sign:'ドラッグ',color:0xad1457,item:{label:'救急・日用品セット',price:1150,kind:'full'},interior:new THREE.Vector3(1400,0,900)},
  // v65 north-bank enterable places (Nishiyodogawa / Yodogawa / Higashiyodogawa)
  {name:'食堂にしよど',type:'food',x:-253.2,z:-480,side:1,sign:'食堂',color:0xef6c00,item:{label:'町工場の定食',price:850,kind:'healArmor'},interior:new THREE.Vector3(1470,0,900)},
  {name:'ホームセンターよどがわ',type:'homecenter',x:-73.2,z:-480,side:1,sign:'ホームセンター',color:0x2e7d32,item:{label:'工具・園芸セット',price:1500,kind:'armor'},interior:new THREE.Vector3(1540,0,900)},
  {name:'薬局ひがしよど',type:'pharmacy',x:196.8,z:-480,side:1,sign:'薬局',color:0x1565c0,item:{label:'救急セット',price:1200,kind:'full'},interior:new THREE.Vector3(1610,0,900)},
  // v84 police station + koban (enterable; appended so saved indices hold)
  {name:'なにわ警察署',type:'police',x:-16.8,z:-172,side:-1,sign:'警察署',color:0x1b3a6b,item:{label:'相談・落とし物受付',price:100,kind:'stamina'},interior:new THREE.Vector3(1680,0,900)},
  {name:'みなみ交番',type:'koban',x:16.8,z:172,side:1,sign:'交番',color:0x1b3a6b,item:{label:'相談・落とし物受付',price:100,kind:'stamina'},interior:new THREE.Vector3(1750,0,900)},
  {name:'ひがし交番',type:'koban',x:253.2,z:-68,side:-1,sign:'交番',color:0x1b3a6b,item:{label:'相談・落とし物受付',price:100,kind:'stamina'},interior:new THREE.Vector3(1820,0,900)},
  {name:'にし交番',type:'koban',x:-253.2,z:42,side:-1,sign:'交番',color:0x1b3a6b,item:{label:'相談・落とし物受付',price:100,kind:'stamina'},interior:new THREE.Vector3(1890,0,900)},
];
const shopMatCache=new Map();
function smat(color,rough=.82,metal=0){
  const key=color+'/'+rough+'/'+metal;
  if(!shopMatCache.has(key))shopMatCache.set(key,new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal}));
  return shopMatCache.get(key);
}
const productColors=[0xd84315,0x1565c0,0x2e7d32,0xf9a825,0x6a1b9a,0x00838f,0xec407a,0xef6c00,0x455a64,0x8bc34a,0xff7043,0x26a69a];
function sbox(shop,w,h,d,mat,x,y,z,parent=scene,shadow=false){
  const mesh=box(w,h,d,mat,x,y,z,parent,shadow);
  markShootable(mesh,'shop',{shop,decalParent:parent===scene?undefined:parent});
  return mesh;
}
function signPlane(text,color,w,h,x,y,z,ry=0,parent=scene){w=Math.min(w,12);h=Math.min(h,w<4?6.5:3); // v61 sign cap
  const mesh=new THREE.Mesh(planeGeo(w,h),signMatFor(text,color,'double'));
  mesh.position.set(x,y,z);mesh.rotation.y=ry;parent.add(mesh);return mesh;
}
function shelfUnit(shop,c,x,z,ry,label,rows=4){
  const g=new THREE.Group();g.position.set(c.x+x,0,c.z+z);g.rotation.y=ry;scene.add(g);
  sbox(shop,5.6,2.25,.72,smat(0xe8e4da,.55,.25),0,1.12,0,g);
  sbox(shop,5.75,.16,.86,smat(shop.color,.6),0,2.32,0,g);
  signPlane(label,'#263238',2.6,.48,0,2.62,.10,0,g);
  for(let r=0;r<rows;r++){
    const y=.38+r*.48;
    sbox(shop,5.35,.07,.92,smat(0xf4f1e8,.45,.2),0,y,.08,g);
    sbox(shop,5.35,.09,.035,smat(0xffd23f,.6),0,y-.08,.55,g);
    for(let i=0;i<11;i++){
      const px=-2.45+i*.49,col=productColors[(i+r*3+label.length)%productColors.length];
      if((i+r)%4===0){
        const bottle=cyl(.105,.115,.38,smat(col,.35,.05),px,y+.24,.18,g,10);bottle.castShadow=false;
        cyl(.045,.045,.10,smat(0xf4f1e8,.5),px,y+.47,.18,g,8);
      }else{
        sbox(shop,.34,.42,.30,smat(col,.68),px,y+.25,.16,g);
        sbox(shop,.35,.10,.315,smat(0xffffff,.75),px,y+.38,.16,g);
      }
    }
  }
  return g;
}
function fridgeUnit(shop,c,x,z,ry,label){
  const g=new THREE.Group();g.position.set(c.x+x,0,c.z+z);g.rotation.y=ry;scene.add(g);
  sbox(shop,6.4,2.65,.95,smat(0xdfe7ec,.38,.35),0,1.32,0,g);
  sbox(shop,6.5,.42,1.02,smat(shop.color,.55),0,2.82,0,g);
  signPlane(label,'#ffffff',3.2,.34,0,2.82,.53,0,g);
  for(let r=0;r<4;r++){
    const y=.42+r*.52;sbox(shop,5.9,.06,.72,smat(0xffffff,.4,.2),0,y,.08,g);
    for(let i=0;i<13;i++){
      const col=productColors[(i*2+r)%productColors.length];
      const bottle=cyl(.095,.105,.36,smat(col,.25,.05),-2.7+i*.45,y+.22,.18,g,9);bottle.castShadow=false;
      cyl(.04,.04,.09,smat(0xffffff,.45),-2.7+i*.45,y+.44,.18,g,7);
    }
  }
  const glass=new THREE.Mesh(planeGeo(6.05,2.25),glassMat);
  glass.position.set(0,1.42,.50);g.add(glass);markShootable(glass,'glass',{shop,decalParent:g});
  for(let i=-2;i<=2;i++)sbox(shop,.07,2.25,.06,smat(0x9fb4bd,.35,.6),i*1.22,1.42,.53,g);
  const light=new THREE.PointLight(0xdff4ff,10,8,1.8);light.position.set(0,2.5,1.1);g.add(light);
  return g;
}
function freezerUnit(shop,c,x,z,ry){
  const g=new THREE.Group();g.position.set(c.x+x,0,c.z+z);g.rotation.y=ry;scene.add(g);
  sbox(shop,4.8,1.05,1.25,smat(0xe6eef2,.4,.3),0,.53,0,g);
  const glass=new THREE.Mesh(planeGeo(4.45,.92),glassMat);
  glass.rotation.x=-Math.PI/2;glass.position.set(0,1.08,0);g.add(glass);markShootable(glass,'glass',{shop,decalParent:g});
  for(let i=0;i<10;i++)sbox(shop,.34,.22,.42,smat(productColors[i%productColors.length],.65),-2+i*.44,.92,rand(-.28,.28),g);
  signPlane('冷凍食品','#1565c0',2.2,.42,0,1.38,.66,0,g);
  return g;
}
function registerCounter(shop,c,x,z,ry=0,hot=false){
  const g=new THREE.Group();g.position.set(c.x+x,0,c.z+z);g.rotation.y=ry;scene.add(g);
  sbox(shop,7.6,1.12,1.35,smat(shop.color,.58),0,.56,0,g,true);
  sbox(shop,7.85,.14,1.55,smat(0xf4f1e8,.42),0,1.18,0,g);
  // register, customer display, payment terminal, scanner and bagging area
  sbox(shop,.78,.52,.62,smat(0x263238,.45,.35),-1.9,1.50,-.18,g);
  const screen=sbox(shop,.72,.48,.06,smat(0x9fd8ef,.25),-1.9,1.88,-.30,g);screen.rotation.x=-.18;
  const cust=sbox(shop,.58,.34,.05,smat(0xdff4ff,.25),-1.15,1.72,.34,g);cust.rotation.y=Math.PI;cust.rotation.x=.12;
  sbox(shop,.34,.12,.48,smat(0x14181f,.5),-.75,1.31,.28,g);
  sbox(shop,.42,.28,.08,smat(0x9fd8ef,.3),-.75,1.48,.42,g);
  sbox(shop,1.55,.08,.95,smat(0xd8d2c4,.7),1.15,1.28,.08,g);
  for(let i=0;i<4;i++)sbox(shop,.28,.36,.24,smat(productColors[i*3%productColors.length],.65),.62+i*.36,1.48,.02,g);
  if(hot){
    sbox(shop,2.15,1.05,.82,smat(0x3a3f45,.45,.4),2.65,1.72,-.08,g);
    const glass=new THREE.Mesh(planeGeo(1.95,.82),glassMat);glass.position.set(2.65,1.74,.35);g.add(glass);
    markShootable(glass,'glass',{shop,decalParent:g});
    for(let i=0;i<6;i++){const food=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),smat(0xc98a4b,.65));food.position.set(1.95+(i%3)*.62,1.48+Math.floor(i/3)*.42,.18);g.add(food);}
    signPlane('ホットスナック','#c62828',1.8,.34,2.65,2.42,.38,0,g);
  }
  signPlane(shop.item.label+' ¥'+shop.item.price.toLocaleString('ja-JP'),'#263238',4.6,.62,0,3.05,-.72,0,g);
  return g;
}
function tableSet(shop,c,x,z,seats=4){
  const g=new THREE.Group();g.position.set(c.x+x,0,c.z+z);scene.add(g);
  sbox(shop,1.55,.10,1.05,smat(0x8a5a34,.72),0,.76,0,g,true);
  for(const px of[-.65,.65])for(const pz of[-.4,.4])sbox(shop,.09,.72,.09,smat(0x4d3825,.8),px,.36,pz,g);
  const spots=[[-1.05,0,Math.PI/2],[1.05,0,-Math.PI/2],[0,-.82,0],[0,.82,Math.PI]];
  for(let i=0;i<seats;i++){
    const [px,pz,ry]=spots[i],chair=new THREE.Group();chair.position.set(px,0,pz);chair.rotation.y=ry;g.add(chair);
    sbox(shop,.52,.09,.50,smat(0x6d4c41,.78),0,.48,0,chair);
    sbox(shop,.52,.72,.09,smat(0x6d4c41,.78),0,.86,-.24,chair);
    for(const lx of[-.2,.2])for(const lz of[-.18,.18])sbox(shop,.06,.46,.06,smat(0x33383d,.6,.4),lx,.23,lz,chair);
  }
  sbox(shop,.34,.06,.24,smat(0xffffff,.8),rand(-.35,.35),.84,rand(-.22,.22),g);
  cyl(.07,.055,.14,smat(0xdff4ff,.3),rand(-.45,.45),.88,rand(-.28,.28),g,10);
  return g;
}
function clothingRack(shop,c,x,z,ry,label){
  const g=new THREE.Group();g.position.set(c.x+x,0,c.z+z);g.rotation.y=ry;scene.add(g);
  for(const px of[-2.2,2.2])sbox(shop,.09,1.85,.09,steelMat,px,.92,0,g);
  const bar=cyl(.035,.035,4.6,steelMat,0,1.82,0,g,8);bar.rotation.z=Math.PI/2;
  signPlane(label,'#263238',2.0,.42,0,2.18,0,0,g);
  for(let i=0;i<12;i++){
    const col=productColors[(i*2+label.length)%productColors.length];
    sbox(shop,.30,1.05,.10,smat(col,.94),-2.05+i*.37,1.22,rand(-.03,.03),g);
    sbox(shop,.34,.16,.12,smat(col,.94),-2.05+i*.37,1.72,0,g);
  }
  return g;
}
function makeShopPerson(shop,x,z,ry,kind='customer',uniform=null,seated=false){
  const rig=makeHuman(uniform?{height:rand(1.60,1.78),build:rand(.92,1.08),female:Math.random()<.45,style:'shirt',cap:true,
    top:smat(uniform,.92),bottom:denimMats[1]}:{bag:Math.random()<.4,backpack:Math.random()<.14});
  rig.group.position.set(x,seated?.03:0,z);rig.group.rotation.y=ry;scene.add(rig.group);
  rig.setDetail(true,true);rig.setCastShadow(true);
  if(uniform){
    if(shop.type!=='police'&&shop.type!=='koban'){ // v84 officers wear no apron
      const apron=box(.44,.62,.035,smat(0xf4f1e8,.94),0,.02,.215,rig.chest,false);apron.rotation.x=.04;}
    box(.16,.10,.025,smat(0xffd23f,.55),.14,.34,.245,rig.chest,false); // name badge
    box(.46,.07,.04,smat(uniform,.85),0,-.28,.22,rig.chest,false);
  }
  poseHuman(rig,{phase:rand(10),speed:0,moving:0,idle:rand(10),aim:uniform?.12:.05,seated:seated?1:0});
  const victim=registerVictim(rig,rig.group,kind,{shop,seated});
  return {rig,victim};
}
function shopExterior(shop){
  const side=shop.side;
  shop.returnPos=new THREE.Vector3(shop.x-side*3.2,0,shop.z);
  const facade=sbox(shop,1.25,7.4,18.5,smat(0xd8d0bf,.85),shop.x+side*2.25,3.7,shop.z,scene,true);
  colliders.push({minX:Math.min(shop.x,shop.x+side*3.1),maxX:Math.max(shop.x,shop.x+side*3.1),minZ:shop.z-9.25,maxZ:shop.z+9.25});
  // full-height glass with mullions, automatic-door frame and posters
  const glass=new THREE.Mesh(planeGeo(14.5,4.7),glassMat);
  glass.position.set(shop.x+side*1.58,2.65,shop.z);glass.rotation.y=side>0?-Math.PI/2:Math.PI/2;scene.add(glass);
  markShootable(glass,'glass',{shop});
  for(let mz=-7;mz<=7;mz+=2)sbox(shop,.14,4.8,.14,smat(0x263238,.5,.5),shop.x+side*1.52,2.65,shop.z+mz);
  sbox(shop,.16,.18,14.7,smat(0x263238,.5,.5),shop.x+side*1.52,5.05,shop.z);
  const door=new THREE.Mesh(planeGeo(3.4,4.35),new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:.68}));
  door.position.set(shop.x+side*1.50,2.2,shop.z);door.rotation.y=side>0?-Math.PI/2:Math.PI/2;scene.add(door);
  markShootable(door,'glass',{shop});shop.door=door;shop.doorBaseZ=shop.z;shop.doorOpen=0;
  sbox(shop,.22,.28,4.1,smat(0x14181f,.55),shop.x+side*1.48,4.55,shop.z);
  for(const pz of[-5.6,5.6]){
    const poster=signPlane(shop.sign,'#'+shop.color.toString(16).padStart(6,'0'),2.5,3.2,shop.x+side*1.50,2.75,shop.z+pz,side>0?-Math.PI/2:Math.PI/2);
    markShootable(poster,'shop',{shop});
  }
  const sign=signPlane(shop.name,'#'+shop.color.toString(16).padStart(6,'0'),14,2.7,shop.x+side*1.48,6.35,shop.z,side>0?-Math.PI/2:Math.PI/2);
  markShootable(sign,'shop',{shop});
  sbox(shop,3.1,.20,18.6,smat(shop.color,.68),shop.x+side*.35,5.25,shop.z);
  // noren / awning strips, lanterns, vending machine, bicycle rack, planters, AC
  for(let i=0;i<6;i++)sbox(shop,.08,1.0,2.55,smat(shop.color,.92),shop.x-side*1.05,4.55,shop.z-6.6+i*2.65);
  for(const pz of[-7.5,7.5]){
    const lantern=new THREE.Mesh(new THREE.SphereGeometry(.34,12,9),nightGlowMat(0xffb36b,.22,2.0));
    lantern.position.set(shop.x-side*1.35,4.55,shop.z+pz);lantern.scale.y=1.22;scene.add(lantern);
    sbox(shop,1.0,.72,2.3,smat(0xb8b0a0,.9),shop.x-side*2.15,.38,shop.z+pz);
    const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(.78,1),smat(0x3f7d3a,1));
    bush.position.set(shop.x-side*2.15,1.02,shop.z+pz);bush.scale.y=.72;scene.add(bush);
  }
  const vm=sbox(shop,.78,1.95,1.15,smat(shop.color,.42,.25),shop.x-side*1.15,.98,shop.z-8.15,scene,true);
  const vmGlow=new THREE.Mesh(planeGeo(.82,1.25),basicMat(0xdff4ff));
  vmGlow.position.set(shop.x-side*1.57,1.08,shop.z-8.15);vmGlow.rotation.y=side>0?-Math.PI/2:Math.PI/2;scene.add(vmGlow);
  for(let i=0;i<4;i++){
    const rack=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,7,18,Math.PI),steelMat);
    rack.position.set(shop.x-side*2.25,.06,shop.z+4.8+i*1.05);rack.rotation.y=Math.PI/2;scene.add(rack);
  }
  sbox(shop,.55,.82,1.15,steelMat,shop.x+side*1.75,5.75,shop.z-7.6);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.7,.07,8,28),new THREE.MeshBasicMaterial({color:(shop.type==='police'||shop.type==='koban')?0xff352e:0x55e58a,transparent:true,opacity:.85})); // v84 red ring at police
  ring.rotation.x=Math.PI/2;ring.position.set(shop.returnPos.x,.09,shop.z);scene.add(ring);shop.entryRing=ring;
  // v56: each enterable shop gets its own street props so no two look alike
  const px=shop.x-side*2.35,faceRy=side>0?-Math.PI/2:Math.PI/2;
  const crate=(z,y,col)=>sbox(shop,.72,.42,.72,smat(col,.8),px,y,shop.z+z,scene,true);
  const menuBoard=(z,word)=>{const b=sbox(shop,.10,1.25,.92,smat(0x3a2e22,.8),px,.62,shop.z+z);b.rotation.z=side*.10;
    const t=signPlane(word,'#f7ead2',.82,1.05,px-side*.07,.66,shop.z+z,faceRy);markShootable(t,'shop',{shop});};
  if(shop.type==='convenience'||shop.type==='supermarket'){
    for(let i=0;i<3;i++){crate(-4.6,.22,productColors[i*3%12]);crate(-4.6,.65,productColors[(i*3+1)%12]);}
    sbox(shop,.65,1.05,1.5,steelMat,px,.53,shop.z+3.4,scene,true); // newspaper / magazine rack
    for(let i=0;i<4;i++)sbox(shop,.06,.62,.30,smat(productColors[i*2%12],.7),px-side*.35,.72,shop.z+2.85+i*.36);
    menuBoard(5.4,'本日のおすすめ');
  }else if(shop.type==='food'||shop.type==='cafe'||shop.type==='bakery'){
    menuBoard(-3.6,'メニュー');menuBoard(3.8,shop.type==='bakery'?'焼きたて':'おすすめ');
    for(const z of[-1.8,1.8]){cyl(.42,.42,.08,smat(0x8a5a34,.72),px,.72,shop.z+z,scene,14);
      cyl(.06,.08,.72,steelMat,px,.36,shop.z+z,scene,8);
      sbox(shop,.46,.08,.46,smat(0x6d4c41,.8),px-side*.75,.46,shop.z+z);}
    if(shop.type==='bakery')for(let i=0;i<3;i++)crate(5.6,.22+i*.43,0xc98a4b);
  }else if(shop.type==='pharmacy'){
    const crossMat=nightGlowMat(0x2e9e5b,.35,1.8);
    sbox(shop,.16,1.5,.5,crossMat,shop.x-side*1.7,5.9,shop.z-6.8);
    sbox(shop,.16,.5,1.5,crossMat,shop.x-side*1.7,5.9,shop.z-6.8);
    menuBoard(4.2,'相談できます');
  }else if(shop.type==='clothing'||shop.type==='sports'){
    const bar=cyl(.035,.035,3.6,steelMat,px,1.72,shop.z-3.8,scene,8);bar.rotation.x=Math.PI/2;
    for(const z of[-5.5,-2.1])sbox(shop,.08,1.72,.08,steelMat,px,.86,shop.z+z);
    for(let i=0;i<7;i++)sbox(shop,.09,1.02,.34,smat(productColors[(i*2)%12],.94),px,1.14,shop.z-5.25+i*.48);
    if(shop.type==='sports')for(let i=0;i<3;i++){
      const ball=new THREE.Mesh(new THREE.SphereGeometry(.30,14,10),smat(productColors[i*4%12],.55));
      ball.position.set(px,.31,shop.z+3.4+i*.72);ball.castShadow=true;scene.add(ball);markShootable(ball,'shop',{shop});}
  }else if(shop.type==='electronics'){
    for(let i=0;i<4;i++)sbox(shop,.62,.85,.62,smat(productColors[(i*3)%12],.6),px,.44,shop.z-4.8+i*.78,scene,true);
    menuBoard(4.4,'携帯修理');
  }else{ // v65 facilities: board + crates + type prop on the sidewalk
    menuBoard(-3.8,shop.sign);menuBoard(4.0,'営業中');
    for(let i=0;i<3;i++)crate(5.8,.22+i*.43,productColors[(i*4+2)%12]);
    if(shop.type==='sento'||shop.type==='izakaya')for(const z of[-6.2,6.2]){
      const lan=new THREE.Mesh(new THREE.SphereGeometry(.40,12,9),nightGlowMat(0xff8a5c,.26,2.1));
      lan.position.set(px,3.4,shop.z+z);lan.scale.y=1.25;scene.add(lan);markShootable(lan,'shop',{shop});}
    if(shop.type==='clinic'){const crossMat=nightGlowMat(0x2e9e5b,.35,1.8);
      sbox(shop,.16,1.5,.5,crossMat,shop.x-side*1.7,5.9,shop.z-6.8);
      sbox(shop,.16,.5,1.5,crossMat,shop.x-side*1.7,5.9,shop.z-6.8);}
    if(shop.type==='gym')for(let i=0;i<3;i++){
      const ball=new THREE.Mesh(new THREE.SphereGeometry(.34,14,10),smat(productColors[i*4%12],.55));
      ball.position.set(px,.35,shop.z+1.6+i*.8);ball.castShadow=true;scene.add(ball);markShootable(ball,'shop',{shop});}
    if(shop.type==='homecenter')for(let i=0;i<4;i++)
      sbox(shop,.55,.75,.55,smat(0x3f7d3a,.95),px,.38,shop.z-1.8+i*.85,scene,true); // plant pots
    if(shop.type==='police'||shop.type==='koban'){ // v84 red lamp + notice board outside
      cyl(.05,.05,3.1,steelMat,px,1.55,shop.z+6.4,scene,8);
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(.30,12,9),nightGlowMat(0xff352e,.4,2.6));
      lamp.position.set(px,3.3,shop.z+6.4);scene.add(lamp);markShootable(lamp,'shop',{shop});
      sbox(shop,.12,1.7,2.3,smat(0x263238,.7),px,.95,shop.z-6.2);
      const notice=signPlane('お知らせ','#f7ead2',1.9,1.35,px-side*.08,1.0,shop.z-6.2,faceRy);
      markShootable(notice,'shop',{shop});
    }
  }
  // price poster + opening-hours board on every shopfront
  const hours=signPlane('9:00-23:00','#263238',1.9,.62,shop.x-side*1.62,3.55,shop.z+7.6,faceRy);
  markShootable(hours,'shop',{shop});
}
function shopShell(shop){
  const c=shop.interior,b=shop.bounds;
  const floorTex=clonedTex(groundTex,b.hx/2.2,b.hz/2.2);
  const floorMat=new THREE.MeshStandardMaterial({map:floorTex,color:shop.type==='cafe'||shop.type==='bakery'?0xc9a06a:0xe9e4d8,roughness:.48,metalness:.04,envMapIntensity:.35});
  const floor=new THREE.Mesh(planeGeo(b.hx*2,b.hz*2),floorMat);
  floor.rotation.x=-Math.PI/2;floor.position.set(c.x,.02,c.z);floor.receiveShadow=true;scene.add(floor);
  markShootable(floor,'shopFloor',{shop});
  const wallMat=smat(shop.type==='cafe'?0xe4d2b8:0xece5d5,.92);
  sbox(shop,b.hx*2,6,.5,wallMat,c.x,3,c.z-b.hz);
  sbox(shop,b.hx*2,6,.5,wallMat,c.x,3,c.z+b.hz);
  sbox(shop,.5,6,b.hz*2,wallMat,c.x-b.hx,3,c.z);
  sbox(shop,.5,6,b.hz*2,wallMat,c.x+b.hx,3,c.z);
  sbox(shop,b.hx*2,.35,b.hz*2,smat(0xf7f3e8,.95),c.x,6.12,c.z);
  // ceiling light panels, AC vents, aisle signs and wall posters
  for(let lx=-9;lx<=9;lx+=4.5)for(let lz=-6;lz<=6;lz+=6)
    sbox(shop,2.8,.10,.85,basicMat(0xfff6d8),c.x+lx,5.90,c.z+lz);
  for(let lx=-7.5;lx<=7.5;lx+=7.5)sbox(shop,1.8,.16,1.1,smat(0xb8c2c9,.6,.35),c.x+lx,5.82,c.z);
  const light=new THREE.PointLight(0xfff1cf,70,38,1.65);light.position.set(c.x,5.25,c.z);scene.add(light);
  const light2=new THREE.PointLight(0xffffff,28,26,1.8);light2.position.set(c.x-8,4.8,c.z-5);scene.add(light2);
  signPlane(shop.name,'#'+shop.color.toString(16).padStart(6,'0'),9,1.8,c.x,4.65,c.z-b.hz+.30,0);
  for(const px of[-9.5,9.5])signPlane(shop.sign,'#'+shop.color.toString(16).padStart(6,'0'),3.6,2.4,c.x+px,3.35,c.z-b.hz+.30,0);
  // entrance glass / automatic doors on the south wall
  const doorGlass=new THREE.Mesh(planeGeo(5.2,3.6),glassMat);
  doorGlass.position.set(c.x,1.85,c.z+b.hz-.28);doorGlass.rotation.y=Math.PI;scene.add(doorGlass);
  markShootable(doorGlass,'glass',{shop});
  for(let i=-2;i<=2;i++)sbox(shop,.10,3.6,.10,smat(0x263238,.5,.5),c.x+i*1.3,1.85,c.z+b.hz-.34);
  const exitMat=new THREE.Mesh(planeGeo(4.4,2.1),basicMat(0x2e7d52));
  exitMat.rotation.x=-Math.PI/2;exitMat.position.set(c.x,.055,c.z+b.hz-1.15);scene.add(exitMat);
  signPlane('出口','#2e7d52',2.2,.62,c.x,3.95,c.z+b.hz-.34,Math.PI);
}
function buildRegularShop(shop){
  const c=shop.interior;
  shopShell(shop);
  const type=shop.type;
  if(type==='convenience'||type==='supermarket'){
    fridgeUnit(shop,c,-6.4,-7.75,0,'飲料・乳製品');
    fridgeUnit(shop,c,2.2,-7.75,0,'弁当・おにぎり');
    shelfUnit(shop,c,-7.8,-3.2,0,'お菓子');
    shelfUnit(shop,c,-7.8,.9,0,'パン・麺類');
    shelfUnit(shop,c,0,-3.2,0,'日用品');
    shelfUnit(shop,c,0,.9,0,'調味料');
    shelfUnit(shop,c,7.8,-3.2,0,'雑誌・文具');
    freezerUnit(shop,c,8.2,1.2,0);
    // ATM / copy machine / coffee machine (fictional fixtures)
    sbox(shop,1.25,1.85,.85,smat(0x315a8c,.5,.3),c.x-11.7,.93,c.z+4.8);
    signPlane('ATM','#ffffff',.9,.4,c.x-11.7,1.55,c.z+5.25,0);
    sbox(shop,1.55,1.15,.95,smat(0xe8e4da,.55,.2),c.x-9.8,.58,c.z+4.8);
    signPlane('コピー','#263238',1.1,.38,c.x-9.8,1.32,c.z+5.30,0);
    sbox(shop,.95,1.55,.75,smat(0x4d3825,.55),c.x+11.6,.78,c.z+4.7);
    signPlane('コーヒー','#ffffff',.85,.36,c.x+11.6,1.35,c.z+5.10,0);
  }else if(type==='pharmacy'){
    fridgeUnit(shop,c,7.6,-7.75,0,'ドリンク・冷却');
    shelfUnit(shop,c,-8,-3.4,0,'風邪・痛み');
    shelfUnit(shop,c,-8,.8,0,'胃腸・目薬');
    shelfUnit(shop,c,-.5,-3.4,0,'絆創膏・衛生');
    shelfUnit(shop,c,-.5,.8,0,'ビタミン');
    shelfUnit(shop,c,7.4,-3.2,0,'日用品');
    signPlane('相談カウンター','#1565c0',4.4,.72,c.x+7.4,3.35,c.z+3.2,Math.PI);
  }else if(type==='sports'||type==='clothing'){
    clothingRack(shop,c,-7.8,-4.2,0,type==='sports'?'トレーニング':'ジャケット');
    clothingRack(shop,c,-7.8,.2,0,type==='sports'?'ランニング':'シャツ');
    clothingRack(shop,c,0,-4.2,0,type==='sports'?'アウトドア':'パンツ');
    clothingRack(shop,c,0,.2,0,type==='sports'?'球技':'ワンピース');
    // shoe wall
    sbox(shop,6.2,2.5,.65,smat(0xe8e4da,.6),c.x+8.8,1.25,c.z-6.8);
    signPlane('シューズ','#263238',2.6,.5,c.x+8.8,2.82,c.z-6.42,0);
    for(let r=0;r<4;r++)for(let i=0;i<6;i++){
      sbox(shop,.72,.16,.34,smat(productColors[(i+r)%productColors.length],.65),c.x+6.35+i*.98,.45+r*.52,c.z-6.35);
      sbox(shop,.72,.07,.36,smat(0xffffff,.8),c.x+6.35+i*.98,.36+r*.52,c.z-6.35);
    }
    for(let i=0;i<5;i++){
      const ball=new THREE.Mesh(new THREE.SphereGeometry(.34,16,12),smat(productColors[i*2%productColors.length],.55));
      ball.position.set(c.x+6.2+i*1.05,.36,c.z-.6);ball.castShadow=true;scene.add(ball);
    }
    tableSet(shop,c,7.8,2.8,2);
  }else if(type==='electronics'){
    // TV wall + display tables with phones / small appliances
    for(let i=0;i<4;i++){
      sbox(shop,4.6,2.65,.22,smat(0x14181f,.35,.4),c.x-8.4+i*5.6,2.75,c.z-8.55);
      const screen=new THREE.Mesh(planeGeo(4.25,2.32),new THREE.MeshBasicMaterial({color:[0x315a8c,0x2e7d52,0x68418f,0xb7372e][i]}));
      screen.position.set(c.x-8.4+i*5.6,2.75,c.z-8.42);scene.add(screen);
    }
    for(const [tx,tz,label] of [[-7.5,-2.8,'スマートフォン'],[0,-2.8,'イヤホン'],[7.5,-2.8,'カメラ'],[-4,1.6,'生活家電'],[4,1.6,'ゲーム']]){
      sbox(shop,5.8,.92,1.55,smat(0xe8e4da,.55),c.x+tx,.46,c.z+tz);
      signPlane(label,'#263238',2.6,.46,c.x+tx,1.28,c.z+tz+.82,0);
      for(let i=0;i<7;i++)sbox(shop,.42,.10,.62,smat(productColors[(i+label.length)%productColors.length],.4,.3),c.x+tx-2.25+i*.75,1.02,c.z+tz+rand(-.3,.3));
    }
  }else if(type==='bookstore'){
    shelfUnit(shop,c,-7.8,-3.4,0,'雑誌');shelfUnit(shop,c,-7.8,.8,0,'マンガ');
    shelfUnit(shop,c,0,-3.4,0,'文庫・小説');shelfUnit(shop,c,0,.8,0,'実用書');
    shelfUnit(shop,c,7.8,-3.4,0,'文具');tableSet(shop,c,7.8,1.8,4);
    signPlane('新刊コーナー','#5d4037',4.6,.72,c.x-3.9,3.5,c.z-8.62,0);
    for(let i=0;i<5;i++)sbox(shop,1.15,.16,.85,smat(productColors[i*2%12],.75),c.x+5.6+i*1.25,.95,c.z+3.4); // flat display stacks
    sbox(shop,6.4,.85,1.15,smat(0x8a5a34,.72),c.x+8.2,.43,c.z+3.4);
  }else if(type==='gym'){
    const mirror=new THREE.Mesh(planeGeo(17,3.4),glassMat);
    mirror.position.set(c.x,2.5,c.z-8.68);scene.add(mirror);markShootable(mirror,'glass',{shop});
    signPlane('トレーニングルーム','#00838f',6.4,.8,c.x,4.75,c.z-8.62,0);
    for(let i=0;i<4;i++){const tx=-8.4+i*4.4; // treadmills facing the mirror
      sbox(shop,1.15,.28,3.1,smat(0x263238,.6,.3),c.x+tx,.30,c.z-4.6);
      sbox(shop,1.05,.12,2.7,smat(0x14181f,.85),c.x+tx,.48,c.z-4.6);
      sbox(shop,.10,1.25,.10,steelMat,c.x+tx-.5,1.05,c.z-6.0);sbox(shop,.10,1.25,.10,steelMat,c.x+tx+.5,1.05,c.z-6.0);
      const scr=sbox(shop,.95,.62,.07,smat(0x9fd8ef,.3),c.x+tx,1.78,c.z-6.05);scr.rotation.x=-.22;}
    for(let i=0;i<3;i++){const bx=-7.5+i*5.2; // benches + dumbbell rack
      sbox(shop,.62,.42,2.5,smat(0x37474f,.8),c.x+bx,.45,c.z+.6);
      for(const dz of[-.8,.8]){const bar=cyl(.035,.035,1.7,steelMat,c.x+bx,.78,c.z+.6+dz,scene,8);bar.rotation.z=Math.PI/2;
        for(const dx of[-.78,.78]){const plate=cyl(.30,.30,.12,darkMat,c.x+bx+dx,.78,c.z+.6+dz,scene,14);plate.rotation.z=Math.PI/2;}}}
    sbox(shop,7.5,1.05,.75,smat(0x455a64,.55,.4),c.x+7.6,.53,c.z-1.2);
    signPlane('ダンベル','#263238',2.6,.5,c.x+7.6,1.42,c.z-.78,0);
    for(let i=0;i<6;i++){const ball=new THREE.Mesh(new THREE.SphereGeometry(.42,14,10),smat(productColors[i*2%12],.6));
      ball.position.set(c.x+4.9+i*1.05,.43,c.z+2.6);ball.castShadow=true;scene.add(ball);markShootable(ball,'shop',{shop});}
    for(let i=0;i<4;i++)sbox(shop,2.6,.07,1.15,smat(productColors[i*3%12],.95),c.x-8.6+i*3.1,.06,c.z+3.2); // yoga mats
  }else if(type==='sento'){
    signPlane('男湯','#1565c0',3.4,1.15,c.x-6.5,3.9,c.z-8.62,0);
    signPlane('女湯','#c62828',3.4,1.15,c.x+6.5,3.9,c.z-8.62,0);
    for(const bx of[-6.5,6.5]){ // tiled baths with steaming water surface
      sbox(shop,10.5,1.05,5.6,smat(0x7fb3c8,.45),c.x+bx,.53,c.z-5.2);
      const water=new THREE.Mesh(planeGeo(9.7,4.8),
        new THREE.MeshPhysicalMaterial({color:0x5fb6d9,roughness:.12,metalness:.05,clearcoat:.7,transparent:true,opacity:.88,envMapIntensity:.9}));
      water.rotation.x=-Math.PI/2;water.position.set(c.x+bx,1.02,c.z-5.2);scene.add(water);markShootable(water,'shop',{shop});
      sbox(shop,10.5,2.6,.35,smat(0xbfe0ee,.5),c.x+bx,2.3,c.z-8.45); // tile mural wall
      for(let i=0;i<4;i++){sbox(shop,.62,.42,.62,smat(0xe8e4da,.7),c.x+bx-3.6+i*2.4,.21,c.z-1.4); // washing stools
        cyl(.16,.13,.24,smat(productColors[i*3%12],.6),c.x+bx-3.6+i*2.4,.55,c.z-1.4,scene,10);}}
    for(let i=0;i<8;i++)sbox(shop,1.05,2.05,.55,smat(i%2?0xd8cfb8:0xc9b896,.8),c.x-10.6+i*1.18,1.03,c.z+2.6); // lockers
    signPlane('脱衣所・ロッカー','#263238',4.2,.62,c.x-6.5,2.55,c.z+2.92,0);
    sbox(shop,3.6,1.5,.9,smat(0x8a5a34,.72),c.x+8.4,.75,c.z+2.4); // bandai counter
    fridgeUnit(shop,c,10.2,-.6,0,'牛乳・ジュース');
  }else if(type==='clinic'){
    const crossMat=nightGlowMat(0x2e9e5b,.3,1.5);
    sbox(shop,.18,1.7,.55,crossMat,c.x,4.6,c.z-8.55);sbox(shop,.18,.55,1.7,crossMat,c.x,4.6,c.z-8.55);
    signPlane('受付・待合室','#2e9e5b',5.2,.78,c.x,3.55,c.z-8.62,0);
    for(let r=0;r<2;r++)for(let i=0;i<6;i++){ // waiting chairs
      sbox(shop,.62,.10,.58,smat(0x7fb3c8,.8),c.x-8.8+i*1.55,.48,c.z-3.4+r*2.1);
      sbox(shop,.62,.72,.10,smat(0x7fb3c8,.8),c.x-8.8+i*1.55,.92,c.z-3.68+r*2.1);
      sbox(shop,.08,.46,.08,steelMat,c.x-8.8+i*1.55,.23,c.z-3.4+r*2.1);}
    for(const bx of[5.2,9.6]){ // examination beds + curtains
      sbox(shop,2.1,.72,4.6,smat(0xe8e4da,.7),c.x+bx,.52,c.z-4.6);
      sbox(shop,1.9,.22,4.3,smat(0xbfe0ee,.9),c.x+bx,.98,c.z-4.6);
      sbox(shop,1.5,.28,.85,smat(0xffffff,.95),c.x+bx,1.12,c.z-6.2);
      const curtain=new THREE.Mesh(planeGeo(4.4,2.5),
        new THREE.MeshStandardMaterial({color:0xcfe4d8,roughness:.95,side:THREE.DoubleSide,transparent:true,opacity:.92}));
      curtain.position.set(c.x+bx-1.55,1.85,c.z-4.6);curtain.rotation.y=Math.PI/2;scene.add(curtain);markShootable(curtain,'shop',{shop});}
    shelfUnit(shop,c,-8.2,1.6,0,'お薬');shelfUnit(shop,c,-.6,1.6,0,'衛生用品');
    signPlane('診察室','#263238',3.2,.62,c.x+7.4,3.3,c.z-8.62,0);
  }else if(type==='school'){
    const board=sbox(shop,13,3.4,.22,smat(0x245b4a,.85),c.x-2,2.75,c.z-8.55);
    signPlane('なにわ学校　今日の給食','#ffffff',8.6,.95,c.x-2,3.55,c.z-8.40,0);
    signPlane('牛乳・パン・シチュー','#ffffff',6.4,.72,c.x-2,2.35,c.z-8.40,0);
    for(let r=0;r<3;r++)for(let i=0;i<5;i++){const dx=-9.2+i*3.4,dz=-4.4+r*3.1; // desks + chairs
      sbox(shop,1.35,.09,.85,smat(0xc9a06a,.72),c.x+dx,.74,c.z+dz);
      for(const lx of[-.55,.55])sbox(shop,.08,.70,.08,steelMat,c.x+dx+lx,.36,c.z+dz);
      sbox(shop,.58,.09,.55,smat(0x8a5a34,.8),c.x+dx,.46,c.z+dz+1.0);
      sbox(shop,.58,.62,.09,smat(0x8a5a34,.8),c.x+dx,.82,c.z+dz+1.28);
      sbox(shop,.52,.07,.38,smat(productColors[(i+r)%12],.75),c.x+dx,.83,c.z+dz);}
    for(let i=0;i<8;i++)sbox(shop,1.02,1.85,.5,smat(0xb8a888,.8),c.x+7.2+i*0+ (i%4)*1.12,.93,c.z-5.5+Math.floor(i/4)*2.6); // shoe lockers
    signPlane('下駄箱','#263238',2.6,.55,c.x+8.9,2.25,c.z-5.2,0);
    const globe=new THREE.Mesh(new THREE.SphereGeometry(.52,16,12),smat(0x5d94b8,.55));
    globe.position.set(c.x+9.8,1.35,c.z+1.8);globe.castShadow=true;scene.add(globe);markShootable(globe,'shop',{shop});
    cyl(.07,.16,.85,smat(0x6d4c41,.8),c.x+9.8,.43,c.z+1.8,scene,10);
  }else if(type==='office'){
    signPlane('なにわ商事　大阪支店','#37474f',8.8,1.05,c.x,4.35,c.z-8.62,0);
    for(let r=0;r<2;r++)for(let i=0;i<4;i++){const dx=-8.6+i*4.3,dz=-4.6+r*4.0; // desk rows + monitors
      sbox(shop,3.4,.12,1.7,smat(0xe8e4da,.6),c.x+dx,.76,c.z+dz);
      for(const lx of[-1.5,1.5])sbox(shop,.12,.72,1.5,smat(0x9fb4bd,.55,.35),c.x+dx+lx,.37,c.z+dz);
      for(const mx of[-.85,.85]){const mon=sbox(shop,1.05,.68,.07,smat(0x9fd8ef,.3),c.x+dx+mx,1.28,c.z+dz-.42);mon.rotation.x=-.10;
        sbox(shop,.85,.05,.34,smat(0x263238,.6),c.x+dx+mx,.85,c.z+dz+.18);}
      sbox(shop,.62,.10,.60,smat(0x37474f,.85),c.x+dx,.50,c.z+dz+1.35);
      sbox(shop,.62,.85,.11,smat(0x37474f,.85),c.x+dx,.98,c.z+dz+1.64);}
    tableSet(shop,c,7.9,1.6,4); // meeting table
    const wb=sbox(shop,6.8,2.7,.16,smat(0xf7f7f2,.5),c.x+8.6,2.7,c.z-8.5);
    signPlane('今月の目標','#c62828',4.6,.72,c.x+8.6,3.45,c.z-8.38,0);
    for(let i=0;i<4;i++)sbox(shop,1.0,2.0,.6,smat(0x9fb4bd,.55,.35),c.x-11.2+i*1.15,1.0,c.z+2.8); // filing cabinets
  }else if(type==='izakaya'){
    sbox(shop,15.5,1.22,1.5,smat(0x6d4c41,.7),c.x-1.5,.61,c.z-6.6,scene,true); // counter
    sbox(shop,15.5,.14,1.85,smat(0x8a5a34,.6),c.x-1.5,1.29,c.z-6.6);
    for(let i=0;i<7;i++){cyl(.34,.30,.72,smat(0xb7372e,.8),c.x-7.8+i*2.1,.36,c.z-4.9,scene,12); // counter stools
      cyl(.30,.34,.34,steelMat,c.x-7.8+i*2.1,1.53,c.z-6.9,scene,12);}
    signPlane('串カツ・焼鳥・おでん','#8a1f2d',8.8,1.15,c.x-1.5,4.15,c.z-8.62,0);
    for(const [tx,tz] of [[-8.5,-1.2],[-2.8,-1.2],[2.9,-1.2],[8.4,-1.2],[-5.6,2.6],[.4,2.6],[6.4,2.6]])
      tableSet(shop,c,tx,tz,4);
    for(let i=0;i<6;i++){const lan=new THREE.Mesh(new THREE.SphereGeometry(.36,12,9),nightGlowMat(0xff8a5c,.30,2.2));
      lan.position.set(c.x-9+i*3.6,4.35,c.z-3.2);lan.scale.y=1.25;scene.add(lan);markShootable(lan,'shop',{shop});}
    fridgeUnit(shop,c,9.8,-6.9,0,'ドリンク');
  }else if(type==='homecenter'){
    shelfUnit(shop,c,-7.8,-3.6,0,'工具');shelfUnit(shop,c,-7.8,.6,0,'園芸');
    shelfUnit(shop,c,0,-3.6,0,'日用品');shelfUnit(shop,c,0,.6,0,'収納');
    for(let i=0;i<5;i++)sbox(shop,5.6,.22,.62,smat(0xc9a06a,.85),c.x+7.9,.25+i*.30,c.z-4.4); // lumber stack
    signPlane('木材・合板','#6d4c41',3.6,.62,c.x+7.9,2.15,c.z-4.4,0);
    for(let i=0;i<6;i++){cyl(.34,.27,.55,smat(0xb87333,.85),c.x+5.4+i*1.05,.28,c.z-.6,scene,11);
      const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(.48,1),smat(0x3f7d3a,1));
      bush.position.set(c.x+5.4+i*1.05,.92,c.z-.6);bush.scale.y=.85;scene.add(bush);markShootable(bush,'shop',{shop});}
    for(let i=0;i<4;i++)sbox(shop,1.15,.95,.85,smat(productColors[i*3%12],.65),c.x-8.8+i*2.2,.48,c.z+3.3); // storage boxes
  }else if(type==='gamecenter'){
    signPlane('ゲームセンター','#6a1b9a',8.2,1.1,c.x,4.55,c.z-8.62,0);
    for(let i=0;i<6;i++){const ax=-9.3+i*3.35; // arcade cabinets
      sbox(shop,1.65,2.25,1.05,smat(productColors[i*2%12],.55),c.x+ax,1.13,c.z-6.9);
      const scr=new THREE.Mesh(planeGeo(1.30,1.05),
        new THREE.MeshBasicMaterial({color:[0x38c8ff,0xff5aa8,0xffd23f,0x7be495,0x9a6bff,0xff8a5c][i]}));
      scr.position.set(c.x+ax,1.62,c.z-6.34);scr.rotation.x=-.16;scene.add(scr);markShootable(scr,'glass',{shop});
      sbox(shop,1.45,.12,.62,smat(0x263238,.55),c.x+ax,.92,c.z-6.15);
      cyl(.07,.07,.22,smat(0xc62828,.5),c.x+ax-.35,1.08,c.z-6.15,scene,8);}
    for(let i=0;i<3;i++){const gx=5.6+i*3.1; // crane machines
      sbox(shop,2.5,2.5,1.6,smat(0xf2e2ec,.55),c.x+gx,1.25,c.z-1.4);
      const glass=new THREE.Mesh(planeGeo(2.15,1.65),glassMat);
      glass.position.set(c.x+gx,1.72,c.z-.56);scene.add(glass);markShootable(glass,'glass',{shop});
      for(let j=0;j<6;j++){const prize=new THREE.Mesh(new THREE.SphereGeometry(.24,10,8),smat(productColors[(j+i)%12],.8));
        prize.position.set(c.x+gx-.75+(j%3)*.75,.78+Math.floor(j/3)*.42,c.z-.85);scene.add(prize);}
      signPlane('クレーン','#ad1457',1.9,.45,c.x+gx,2.78,c.z-.56,0);}
    for(let i=0;i<4;i++)tableSet(shop,c,-8.6+i*4.6,2.4,2); // versus tables
  }else if(type==='police'||type==='koban'){
    // v84 police interior: reception, desk rows, cells, wanted board, map
    signPlane(type==='police'?'なにわ警察署　受付':'交番　受付','#1b3a6b',8.2,1.05,c.x-2,4.35,c.z-8.62,0);
    signPlane('相談・落とし物','#c62828',4.6,.72,c.x-2,3.45,c.z-8.62,0);
    for(let r=0;r<2;r++)for(let i=0;i<3;i++){const dx=-9.2+i*4.4,dz=-4.8+r*3.8; // officer desks
      sbox(shop,3.4,.12,1.7,smat(0xd8dee6,.6),c.x+dx,.76,c.z+dz);
      for(const lx of[-1.5,1.5])sbox(shop,.12,.72,1.5,smat(0x7d8a96,.55,.35),c.x+dx+lx,.37,c.z+dz);
      const mon=sbox(shop,1.05,.68,.07,smat(0x9fd8ef,.3),c.x+dx-.7,1.28,c.z+dz-.42);mon.rotation.x=-.10;
      sbox(shop,.85,.05,.34,smat(0x263238,.6),c.x+dx-.7,.85,c.z+dz+.18);
      sbox(shop,.62,.10,.60,smat(0x1b3a6b,.85),c.x+dx,.50,c.z+dz+1.35);
      sbox(shop,.62,.85,.11,smat(0x1b3a6b,.85),c.x+dx,.98,c.z+dz+1.64);
      sbox(shop,.5,.34,.36,smat(0xf4f1e8,.9),c.x+dx+.95,.99,c.z+dz);} // paperwork stack
    // cells with bars at the back-right
    signPlane('留置室','#263238',3.0,.62,c.x+8.6,3.6,c.z-8.62,0);
    sbox(shop,6.4,.25,4.6,smat(0x9fb4bd,.7),c.x+8.6,.13,c.z-6.2);
    for(let i=0;i<13;i++)cyl(.035,.035,3.1,steelMat,c.x+5.7+i*.48,1.7,c.z-4.15,scene,7);
    sbox(shop,6.4,.18,.14,steelMat,c.x+8.6,3.28,c.z-4.15);
    sbox(shop,6.4,.18,.14,steelMat,c.x+8.6,.32,c.z-4.15);
    sbox(shop,4.6,.42,1.1,smat(0x7d8a96,.8),c.x+8.6,.45,c.z-7.6); // cell bench
    // wanted / notice board + district map
    const wb=sbox(shop,6.2,2.6,.16,smat(0xe8dfc8,.85),c.x-8.4,2.7,c.z-8.5);
    signPlane('指名手配・お知らせ','#c62828',5.2,.72,c.x-8.4,3.55,c.z-8.38,0);
    for(let i=0;i<6;i++)sbox(shop,.78,1.02,.05,smat(productColors[i*2%12],.9),c.x-10.6+(i%3)*2.1,2.35-Math.floor(i/3)*1.25,c.z-8.38);
    const mapBoard=sbox(shop,5.4,2.6,.16,smat(0xdfe9f2,.7),c.x+1.8,2.7,c.z-8.5);
    signPlane('管内地図','#1b3a6b',4.2,.68,c.x+1.8,3.55,c.z-8.38,0);
    for(let i=0;i<4;i++){sbox(shop,.07,1.7,.05,smat(0x8fb8d8,.7),c.x+.2+i*1.05,2.35,c.z-8.38);
      sbox(shop,4.6,.07,.05,smat(0x8fb8d8,.7),c.x+1.8,1.75+i*.42,c.z-8.38);}
    for(let i=0;i<5;i++)sbox(shop,1.0,2.05,.6,smat(0x5a6b7a,.55,.35),c.x-11.4+i*1.14,1.03,c.z+2.8); // lockers
    signPlane('更衣・ロッカー','#263238',3.6,.55,c.x-9.1,2.45,c.z+3.12,0);
    for(let i=0;i<4;i++){ // waiting chairs
      sbox(shop,.62,.10,.58,smat(0x315a8c,.8),c.x+6.4+i*1.5,.48,c.z+2.6);
      sbox(shop,.62,.72,.10,smat(0x315a8c,.8),c.x+6.4+i*1.5,.92,c.z+2.88);}
    const lampIn=new THREE.Mesh(new THREE.SphereGeometry(.26,12,9),nightGlowMat(0xff352e,.4,2.4));
    lampIn.position.set(c.x+11.6,4.6,c.z+7.6);scene.add(lampIn);markShootable(lampIn,'shop',{shop});
  }else{
    // food / cafe / bakery: kitchen counter, display case, tables and menu
    sbox(shop,15.5,1.18,1.55,smat(0x8a5a34,.68),c.x-1.5,.59,c.z-6.9,scene,true);
    sbox(shop,15.5,.14,1.75,smat(0xf4f1e8,.45),c.x-1.5,1.25,c.z-6.9);
    for(let i=0;i<7;i++){
      cyl(.34,.38,.30,steelMat,c.x-7.8+i*2.05,1.48,c.z-7.15,scene,14);
      const food=new THREE.Mesh(new THREE.SphereGeometry(.27,12,8),smat(i%2?0xc98a4b:0xe8c48a,.65));
      food.position.set(c.x-7.8+i*2.05,1.66,c.z-7.15);food.scale.y=.55;scene.add(food);
    }
    signPlane('メニュー','#263238',7.5,1.25,c.x-1.5,4.05,c.z-8.62,0);
    for(const [tx,tz] of [[-8.5,-2.6],[-3,-2.6],[2.5,-2.6],[8,-2.6],[-5.8,1.8],[.2,1.8],[6.2,1.8]])
      tableSet(shop,c,tx,tz,4);
    if(type==='bakery'||type==='cafe'){
      sbox(shop,5.6,1.25,1.05,smat(0xe8e4da,.5),c.x+8.8,.63,c.z-6.6);
      const glass=new THREE.Mesh(planeGeo(5.25,.92),glassMat);
      glass.position.set(c.x+8.8,1.05,c.z-6.05);scene.add(glass);markShootable(glass,'glass',{shop});
      for(let i=0;i<10;i++){
        const bread=new THREE.Mesh(new THREE.SphereGeometry(.24,12,8),smat(i%2?0xd99a4b:0xb87333,.72));
        bread.position.set(c.x+6.55+(i%5)*1.05,.82+Math.floor(i/5)*.42,c.z-6.45);bread.scale.set(1.25,.62,.82);scene.add(bread);
      }
      signPlane(type==='bakery'?'焼きたてパン':'ケーキ・ドリンク','#6d4c41',3.4,.55,c.x+8.8,1.72,c.z-6.02,0);
    }
  }
  // v56 interior life: hanging aisle signs, wall clock, security camera,
  // basket stack, queue poles and floor guide arrows in every shop
  for(const [ax,label] of [[-7.8,'入口'],[0,shop.sign],[7.8,'レジ']])
    signPlane(label,'#'+shop.color.toString(16).padStart(6,'0'),3.4,.72,c.x+ax,4.55,c.z+2.2,Math.PI);
  {const clock=cyl(.52,.52,.09,smat(0xf7f3e8,.5),c.x+9.5,4.7,c.z-8.68,scene,20);clock.rotation.x=Math.PI/2;
   sbox(shop,.06,.38,.04,darkMat,c.x+9.5,4.82,c.z-8.60);const hand=sbox(shop,.05,.30,.04,darkMat,c.x+9.62,4.62,c.z-8.60);hand.rotation.z=-.8;}
  sbox(shop,.22,.22,.62,darkMat,c.x-12.2,5.45,c.z+8.2).rotation.x=.5; // security camera
  for(let i=0;i<4;i++)sbox(shop,.85,.30,.62,smat(shop.color,.65),c.x-10.8,.18+i*.27,c.z+6.9); // baskets
  for(const qx of[-3.4,3.4]){cyl(.05,.07,.95,steelMat,c.x+qx,.48,c.z+3.55,scene,8);
    const ball=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),steelMat);ball.position.set(c.x+qx,.99,c.z+3.55);scene.add(ball);}
  sbox(shop,6.8,.07,.10,smat(0xb7372e,.7),c.x,.93,c.z+3.55);
  for(let i=0;i<3;i++){const arrow=sbox(shop,.85,.035,.34,smat(0x2e7d52,.7),c.x-2+i*2,.06,c.z+4.9);arrow.rotation.y=.0;}
  registerCounter(shop,c,0,6.15,0,type==='convenience'||type==='supermarket');
  shop.counterPos=new THREE.Vector3(c.x,0,c.z+4.65);
  shop.exitPos=new THREE.Vector3(c.x,0,c.z+7.85);
  shop.entrancePos=new THREE.Vector3(c.x,0,c.z+6.55);
  const clerk=makeShopPerson(shop,c.x+2.15,c.z+7.35,Math.PI,'clerk',shop.color);
  shop.clerkRig=clerk.rig;shop.clerkVictim=clerk.victim;
  if(type==='convenience'||type==='supermarket'||type==='food'||type==='izakaya'||type==='sento'||type==='clinic'||type==='police')
    makeShopPerson(shop,c.x-4.6,c.z-5.6,0,'clerk',shop.color); // shelf-stocking second clerk
  const seatedTypes=['food','cafe','bakery','izakaya','clinic','school','office','police','koban'];
  const customerSpots=seatedTypes.includes(type)
    ?[[-8.5,-1.55,Math.PI],[2.5,-1.55,Math.PI],[.2,2.85,0]]
    :[[-5.5,-1.2,rand(Math.PI*2)],[4.8,-.4,rand(Math.PI*2)],[-1.5,2.9,Math.PI]];
  shop.customers=customerSpots.map(([px,pz,ry])=>makeShopPerson(shop,c.x+px,c.z+pz,ry,'customer',null,seatedTypes.includes(type)));
}
function buildMall(shop){
  const c=shop.interior;
  // Exterior: large facade, glass entrance, banners, canopy, parking lot.
  shop.returnPos=new THREE.Vector3(276,0,-180);
  sbox(shop,34,17,72,smat(0xd8d2c2,.82),306,8.5,-180,scene,true);
  sbox(shop,35.2,1.0,73.2,smat(0x315a8c,.62),306,17.45,-180);
  colliders.push({minX:289,maxX:323,minZ:-216,maxZ:-144});
  const glass=new THREE.Mesh(planeGeo(34,8.5),glassMat);
  glass.position.set(288.8,4.6,-180);glass.rotation.y=-Math.PI/2;scene.add(glass);markShootable(glass,'glass',{shop});
  for(let mz=-16;mz<=16;mz+=4)sbox(shop,.18,8.6,.18,smat(0x263238,.5,.5),288.65,4.6,-180+mz);
  const door=new THREE.Mesh(planeGeo(7.5,5.2),new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:.70}));
  door.position.set(288.55,2.65,-180);door.rotation.y=-Math.PI/2;scene.add(door);markShootable(door,'glass',{shop});
  shop.door=door;shop.doorBaseZ=-180;shop.doorOpen=0;
  sbox(shop,7,.35,18,smat(0x315a8c,.62),285.5,6.15,-180);
  const mainSign=signPlane('なにわモール','#315a8c',30,4.6,288.55,13.6,-180,-Math.PI/2);
  markShootable(mainSign,'shop',{shop});
  for(const bz of[-207,-195,-165,-153]){
    signPlane(['セール','フードコート','映画・ゲーム','新店オープン'][Math.abs(bz)%4],'#c62828',3.2,10.5,288.55,8.2,bz,-Math.PI/2);
  }
  for(let wz=-210;wz<=-150;wz+=10)for(let wy=10.5;wy<=15;wy+=4.5)
    sbox(shop,.14,2.6,6.5,glassMat,288.72,wy,wz);
  // parking bays, crossings, carts, trees, lamps and parked cars
  sbox(shop,34,.12,72,smat(0x3a3f45,.92),268,.06,-180);
  for(let pz=-212;pz<=-148;pz+=8){
    sbox(shop,13,.045,.22,smat(0xffffff,.8),262,.145,pz);
    sbox(shop,.22,.045,7.6,smat(0xffffff,.8),255.5,.145,pz+4);
    sbox(shop,.22,.045,7.6,smat(0xffffff,.8),268.5,.145,pz+4);
  }
  for(let i=0;i<7;i++)sbox(shop,4.8,.05,.85,smat(0xffffff,.8),280,.15,-196+i*5.2);
  for(const [px,pz] of [[255,-222],[255,-204],[255,-156],[255,-138],[240,-222]]) // v64: clear of the roads
    makeCar(px,pz,Math.PI/2,{ai:false,color:schoice(carColors),type:schoice(['sedan','hatch','suv','van'])});
  for(let i=0;i<8;i++){
    const cart=new THREE.Group();cart.position.set(282.5,.45,-198+i*1.15);scene.add(cart);
    sbox(shop,.95,.62,.68,steelMat,0,.25,0,cart);
    for(const wx of[-.34,.34])for(const wz of[-.24,.24])cyl(.09,.09,.06,darkMat,wx,-.28,wz,cart,9);
  }
  for(const pz of[-212,-196,-164,-148]){
    cyl(.18,.28,3.2,smat(0x5b4632,1),283,1.6,pz,scene,8);
    const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(2.0,1),smat(0x3f7d3a,1));
    leaf.position.set(283,4.4,pz);leaf.castShadow=true;scene.add(leaf);
    sbox(shop,2.2,.65,2.2,smat(0xb8b0a0,.9),283,.33,pz);
  }
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.3,.09,8,32),new THREE.MeshBasicMaterial({color:0x55e58a,transparent:true,opacity:.8}));
  ring.rotation.x=Math.PI/2;ring.position.set(shop.returnPos.x,.10,-180);scene.add(ring);shop.entryRing=ring;

  // Interior: atrium, skylight, two floors, escalators, store rows, food court.
  shop.bounds={hx:42,hz:28,height:13};
  const floorTex=clonedTex(groundTex,20,13);
  const floor=new THREE.Mesh(planeGeo(84,56),new THREE.MeshStandardMaterial({map:floorTex,color:0xe9e2d2,roughness:.42,envMapIntensity:.4}));
  floor.rotation.x=-Math.PI/2;floor.position.set(c.x,.02,c.z);floor.receiveShadow=true;scene.add(floor);
  markShootable(floor,'shopFloor',{shop});
  const wallMat=smat(0xece5d5,.92);
  sbox(shop,84,13,.6,wallMat,c.x,6.5,c.z-28);
  sbox(shop,84,13,.6,wallMat,c.x,6.5,c.z+28);
  sbox(shop,.6,13,56,wallMat,c.x-42,6.5,c.z);
  sbox(shop,.6,13,56,wallMat,c.x+42,6.5,c.z);
  // skylight roof strips over the atrium
  for(let lx=-24;lx<=24;lx+=8){
    const sky=new THREE.Mesh(planeGeo(6.8,24),new THREE.MeshBasicMaterial({color:0xbfe3f2,transparent:true,opacity:.72,side:THREE.DoubleSide}));
    sky.rotation.x=Math.PI/2;sky.position.set(c.x+lx,12.7,c.z);scene.add(sky);
    sbox(shop,.35,.35,25,smat(0x9fb4bd,.45,.55),c.x+lx-3.6,12.65,c.z);
  }
  sbox(shop,84,.45,56,smat(0xf4f1e8,.95),c.x,13.05,c.z);
  const light=new THREE.PointLight(0xfff1cf,180,95,1.55);light.position.set(c.x,11.5,c.z);scene.add(light);
  for(const [lx,lz] of [[-28,-16],[28,-16],[-28,16],[28,16]]){
    const pl=new THREE.PointLight(0xffffff,55,45,1.7);pl.position.set(c.x+lx,8.5,c.z+lz);scene.add(pl);
  }
  // upper balcony slabs around atrium + bridge
  sbox(shop,84,.45,17,smat(0xe4ddca,.75),c.x,5,c.z-19.5,scene,true);
  sbox(shop,84,.45,17,smat(0xe4ddca,.75),c.x,5,c.z+19.5,scene,true);
  sbox(shop,23,.45,22,smat(0xe4ddca,.75),c.x-30.5,5,c.z,scene,true);
  sbox(shop,23,.45,22,smat(0xe4ddca,.75),c.x+30.5,5,c.z,scene,true);
  sbox(shop,38,.42,5.2,smat(0xe4ddca,.75),c.x,5,c.z+7.2,scene,true); // bridge
  // glass railings around atrium / bridge
  const rail=(w,d,x,z)=>{const g=new THREE.Mesh(planeGeo(Math.max(w,d),1.05),glassMat);
    g.position.set(c.x+x,5.78,c.z+z);if(d>w)g.rotation.y=Math.PI/2;scene.add(g);markShootable(g,'glass',{shop});
    sbox(shop,w,.09,d,steelMat,c.x+x,6.34,c.z+z);};
  rail(38,.12,0,-11);rail(38,.12,0,11);rail(.12,22,-19,0);rail(.12,22,19,0);
  rail(38,.12,0,4.55);rail(38,.12,0,9.85);
  // escalators (east up / west down visual pair); walking on the strip moves floors
  for(const [ex,ez,dir] of [[13.5,-2.6,1],[13.5,2.6,-1]]){
    const steps=14;
    for(let i=0;i<steps;i++){
      const t=i/(steps-1);
      sbox(shop,1.05,.22,2.15,smat(0x9fb4bd,.45,.55),c.x+7.5+t*12,.25+t*4.75,c.z+ez);
    }
    for(const side of[-1,1]){
      const hand=sbox(shop,13.4,.16,.16,smat(0x263238,.5),c.x+13.5,3.55,c.z+ez+side*1.18);
      hand.rotation.z=-.385;
      const panel=new THREE.Mesh(planeGeo(13.2,1.0),glassMat);
      panel.position.set(c.x+13.5,3.05,c.z+ez+side*1.18);panel.rotation.z=-.385;scene.add(panel);
    }
    signPlane(dir>0?'2Fへ':'1Fへ','#315a8c',2.0,.55,c.x+6.2,2.2,c.z+ez,Math.PI/2);
  }
  // store rows on both floors (fictional tenants)
  const tenants=['古着屋','靴・バッグ','雑貨・文具','家電・携帯','本・ゲーム','美容・コスメ','スポーツ','おもちゃ','花・ギフト','カフェ','パン・スイーツ','眼鏡・時計'];
  const tenantAt=(x,z,ry,floorY,name,color)=>{
    const g=new THREE.Group();g.position.set(c.x+x,floorY,c.z+z);g.rotation.y=ry;scene.add(g);
    sbox(shop,11.5,4.4,.55,smat(0xf4f1e8,.82),0,2.2,-1.55,g);
    const glass=new THREE.Mesh(planeGeo(10.6,3.25),glassMat);
    glass.position.set(0,1.85,.35);g.add(glass);markShootable(glass,'glass',{shop,decalParent:g});
    for(let i=-3;i<=3;i++)sbox(shop,.10,3.25,.10,smat(0x263238,.5,.5),i*1.55,1.85,.40,g);
    sbox(shop,11.7,.95,.72,smat(color,.62),0,4.15,.18,g);
    signPlane(name,'#ffffff',6.8,.72,0,4.15,.58,0,g);
    for(let i=0;i<6;i++){
      sbox(shop,1.05,1.45,.62,smat(productColors[(i+name.length)%productColors.length],.72),-4.1+i*1.65,.78,-.55,g);
      sbox(shop,.72,.62,.42,smat(productColors[(i*3+name.length)%productColors.length],.68),-4.1+i*1.65,1.82,-.55,g);
    }
    sbox(shop,3.2,1.02,.85,smat(color,.62),2.8,.51,.95,g);
  };
  tenants.forEach((name,i)=>{
    const color=productColors[i%productColors.length];
    if(i<6)tenantAt(-31.25+i*12.5,-24.6,0,0,name,color);
    else tenantAt(-31.25+(i-6)*12.5,24.6,Math.PI,0,name,color);
  });
  tenants.slice().reverse().forEach((name,i)=>{
    const color=productColors[(i+4)%productColors.length];
    if(i<6)tenantAt(-31.25+i*12.5,-24.6,0,5.22,'2F '+name,color);
    else tenantAt(-31.25+(i-6)*12.5,24.6,Math.PI,5.22,'2F '+name,color);
  });
  // food court (west ground floor), directory, benches, plants, banners, elevator
  signPlane('フードコート','#c62828',9,1.5,c.x-31,4.25,c.z-10.8,0);
  for(let i=0;i<4;i++){
    const fx=-38+i*4.6;
    sbox(shop,4.1,1.15,1.25,smat(productColors[i*3%productColors.length],.62),c.x+fx,.58,c.z-13.2);
    signPlane(['うどん','たこ焼き','ラーメン','カフェ'][i],'#ffffff',2.7,.58,c.x+fx,2.55,c.z-13.85,0);
    sbox(shop,4.1,.12,1.45,smat(0xf4f1e8,.5),c.x+fx,1.22,c.z-13.2);
  }
  for(const [tx,tz] of [[-36,-6],[-30,-6],[-24,-6],[-36,1],[-30,1],[-24,1],[-33,8],[-27,8]])
    tableSet(shop,c,tx,tz,4);
  const directory=sbox(shop,3.4,3.6,.45,smat(0x263238,.55),c.x-4,1.8,c.z+15.5);
  signPlane('案内板 1F・2F','#ffffff',3.0,.62,c.x-4,3.25,c.z+15.76,0);
  signPlane('フードコート ←','#ffffff',2.8,.5,c.x-4,2.45,c.z+15.76,0);
  signPlane('エスカレーター →','#ffffff',2.8,.5,c.x-4,1.75,c.z+15.76,0);
  for(const [bx,bz] of [[-12,14],[8,14],[-12,-14],[24,14]]){
    sbox(shop,4.6,.18,1.05,smat(0x8a5a34,.75),c.x+bx,.55,c.z+bz);
    sbox(shop,4.6,.72,.14,smat(0x8a5a34,.75),c.x+bx,.95,c.z+bz-.48);
    const planter=sbox(shop,2.2,.72,1.15,smat(0xb8b0a0,.9),c.x+bx+3.6,.38,c.z+bz);
    const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(.92,1),smat(0x3f7d3a,1));
    bush.position.set(c.x+bx+3.6,1.12,c.z+bz);bush.scale.y=.78;scene.add(bush);
  }
  for(let i=0;i<6;i++){
    signPlane(['セール開催中','なにわモール','フードコート','新店オープン','2Fも営業中','駐車場無料'][i],
      ['#c62828','#315a8c','#ef6c00','#2e7d52','#68418f','#00838f'][i],3.0,5.8,c.x-25+i*10,9.2,c.z+(i%2?6.5:-6.5),0);
  }
  // glass elevator shaft
  sbox(shop,4.2,11,.35,glassMat,c.x+24,5.5,c.z-15.8);
  sbox(shop,.35,11,4.2,glassMat,c.x+22,5.5,c.z-13.8);
  sbox(shop,3.4,.28,3.4,smat(0xd8d2c2,.7),c.x+24,5.25,c.z-13.8);
  signPlane('エレベーター','#315a8c',3.2,.62,c.x+24,8.6,c.z-15.55,0);
  signPlane('トイレ →','#2e7d52',2.6,.58,c.x+34,3.4,c.z+16,Math.PI);
  // entrance glass + exit mat (south-centre inside)
  const doorGlass=new THREE.Mesh(planeGeo(9,4.6),glassMat);
  doorGlass.position.set(c.x,2.35,c.z+27.65);doorGlass.rotation.y=Math.PI;scene.add(doorGlass);
  markShootable(doorGlass,'glass',{shop});
  const exitMat=new THREE.Mesh(planeGeo(6,2.6),basicMat(0x2e7d52));
  exitMat.rotation.x=-Math.PI/2;exitMat.position.set(c.x,.055,c.z+25.6);scene.add(exitMat);
  signPlane('出口・駐車場','#2e7d52',4.2,.72,c.x,5.15,c.z+27.62,Math.PI);
  registerCounter(shop,c,-29,-11.2,0,true);
  shop.counterPos=new THREE.Vector3(c.x-29,0,c.z-9.55);
  shop.exitPos=new THREE.Vector3(c.x,0,c.z+25.6);
  shop.entrancePos=new THREE.Vector3(c.x,0,c.z+23.8);
  const clerk=makeShopPerson(shop,c.x-26.8,c.z-10.0,Math.PI,'clerk',shop.color);
  shop.clerkRig=clerk.rig;shop.clerkVictim=clerk.victim;
  shop.customers=[
    makeShopPerson(shop,c.x-36,c.z-4.9,Math.PI,'customer',null,true),
    makeShopPerson(shop,c.x-24,c.z+2.1,0,'customer',null,true),
    makeShopPerson(shop,c.x-8,c.z+14,rand(Math.PI*2)),
    makeShopPerson(shop,c.x+14,c.z-14,rand(Math.PI*2)),
  ];
  // upper-floor customers (baseY preserved by registerVictim)
  for(const [px,pz] of [[-24,-18],[18,18],[30,-18]]){
    const person=makeShopPerson(shop,c.x+px,c.z+pz,rand(Math.PI*2));
    person.rig.group.position.y=5.22;person.victim.baseY=5.22;shop.customers.push(person);
  }
}
// ---- v45: enterable landmarks (fictional names, procedural interiors) ----
// Reuses the shop interior system (bounds clamp, victims, crime context,
// save/restore, ward travel) with per-landmark floors, ramps, blockers,
// elevator/ride points, staff/customers and ambient sound.
function landmarkFloorY(shop,pos,currentY){
  const lx=pos.x-shop.interior.x,lz=pos.z-shop.interior.z;
  for(const r of shop.ramps||[]){
    if(lx>=r.x1&&lx<=r.x2&&lz>=r.z1&&lz<=r.z2){
      const t=r.axis==='x'?clamp((lx-r.x1)/Math.max(.01,r.x2-r.x1),0,1):clamp((lz-r.z1)/Math.max(.01,r.z2-r.z1),0,1);
      const y=lerp(r.y0,r.y1,t);
      if(currentY<y+3.4)return y;
    }
  }
  let best=0;
  for(const zn of shop.zones||[]){
    if(lx>=zn.x1&&lx<=zn.x2&&lz>=zn.z1&&lz<=zn.z2&&zn.y<=currentY+1.45&&zn.y>best)best=zn.y;
  }
  return best;
}
const skylineTex=canvasTex(1024,384,(x,w,h)=>{
  const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#7fb6dd');g.addColorStop(.55,'#c7dfea');g.addColorStop(.78,'#e8e0c8');g.addColorStop(1,'#9db8a4');
  x.fillStyle=g;x.fillRect(0,0,w,h);
  x.fillStyle='rgba(255,244,200,.9)';x.beginPath();x.arc(w*.78,h*.20,34,0,7);x.fill();
  x.fillStyle='rgba(255,255,255,.75)';
  for(let i=0;i<26;i++){x.beginPath();x.ellipse(srand(w),srand(h*.32),srand(28,90),srand(7,16),0,0,7);x.fill();}
  // flat plain + river band (Osaka has no mountains)
  x.fillStyle='#9db8a4';x.fillRect(0,h*.74,w,h*.04);
  x.fillStyle='#5d94b8';x.fillRect(0,h*.80,w,h*.07);
  // city silhouette layers
  for(const [base,col,minH,maxH] of [[h*.80,'#8fa5b2',40,120],[h*.88,'#5d7484',55,175],[h,'#3d4f5c',70,230]]){
    x.fillStyle=col;let px=-10;
    while(px<w){const bw=srand(24,64),bh=srand(minH,maxH);x.fillRect(px,base-bh,bw,bh);
      if(srand()<.3)x.fillRect(px+bw*.35,base-bh-12,bw*.3,12);
      x.fillStyle='rgba(255,240,180,.75)';
      for(let wy=base-bh+10;wy<base-12;wy+=15)for(let wx=px+5;wx<px+bw-7;wx+=12)if(srand()<.4)x.fillRect(wx,wy,5,7);
      x.fillStyle=col;px+=bw+srand(2,12);}
  }
  x.fillStyle='#4d6b57';x.fillRect(0,h*.94,w,h*.06);
});
skylineTex.wrapS=skylineTex.wrapT=THREE.ClampToEdgeWrapping;
const skylineMat=new THREE.MeshBasicMaterial({map:skylineTex,toneMapped:false});
function buildLandmarkInterior(shop){
  const c=shop.interior,b=shop.bounds,hx=b.hx,hz=b.hz,H=b.height;
  shop.zones=[{x1:-hx,x2:hx,z1:-hz,z2:hz,y:0}];shop.ramps=[];shop.blockers=[];shop.points=[];shop.anim=[];shop.customers=[];
  shop.soundT=rand(2,5);
  const L=(w,h,d,mat,x,y,z,shadow=false)=>sbox(shop,w,h,d,mat,c.x+x,y,c.z+z,scene,shadow);
  const LC=(rt,rb,h,mat,x,y,z,seg=14)=>{const m=cyl(rt,rb,h,mat,c.x+x,y,c.z+z,scene,seg);m.castShadow=false;markShootable(m,'shop',{shop});return m;};
  const sign=(text,color,w,h,x,y,z,ry=0)=>{const m=signPlane(text,color,w,h,c.x+x,y,c.z+z,ry);markShootable(m,'shop',{shop});return m;};
  const glassP=(w,h,x,y,z,ry=0)=>{const m=new THREE.Mesh(planeGeo(w,h),glassMat);m.position.set(c.x+x,y,c.z+z);m.rotation.y=ry;scene.add(m);markShootable(m,'glass',{shop});return m;};
  const zone=(x1,x2,z1,z2,y)=>shop.zones.push({x1,x2,z1,z2,y});
  const ramp=(x1,x2,z1,z2,y0,y1,axis)=>shop.ramps.push({x1,x2,z1,z2,y0,y1,axis});
  const block=(x1,x2,z1,z2,y0=0,y1=3.2)=>shop.blockers.push({x1,x2,z1,z2,y0,y1});
  const point=(x,y,z,label,opts={})=>shop.points.push({pos:new THREE.Vector3(c.x+x,y,c.z+z),label,r:opts.r||3.4,msg:opts.msg,sub:opts.sub,
    teleport:opts.teleport?new THREE.Vector3(c.x+opts.teleport[0],opts.teleport[1],c.z+opts.teleport[2]):null,deck:opts.deck,telescope:opts.telescope,
    yaw:opts.yaw,price:opts.price,heal:opts.heal,buyLabel:opts.buyLabel});
  const person=(x,y,z,ry,kind='customer',uniform=null,seated=false)=>{
    const p=makeShopPerson(shop,c.x+x,c.z+z,ry,kind,uniform,seated);
    p.rig.group.position.y=y+(seated?.03:0);p.victim.baseY=p.rig.group.position.y;
    p.rig.setCastShadow(false);if(kind!=='clerk')p.rig.setDetail(false,true);
    if(kind==='clerk'){shop.clerkRig=p.rig;shop.clerkVictim=p.victim;}else shop.customers.push(p);
    return p;
  };
  const staff=(x,y,z,ry)=>person(x,y,z,ry,'clerk',shop.color);
  const guest=(x,y,z,ry,seated=false)=>person(x,y,z,ry,'customer',null,seated);
  // shell: floor, walls, ceiling, light strips, one point light
  const floorTex2=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#ddd6c6';x.fillRect(0,0,w,h);
    for(let i=0;i<=4;i++){x.strokeStyle='rgba(110,100,84,.5)';x.lineWidth=3;x.beginPath();x.moveTo(i*64,0);x.lineTo(i*64,h);x.stroke();x.beginPath();x.moveTo(0,i*64);x.lineTo(w,i*64);x.stroke();}
    noise(x,w,h,500,.015);},Math.max(4,hx/3),Math.max(4,hz/3));
  const floor=new THREE.Mesh(planeGeo(hx*2,hz*2),
    new THREE.MeshStandardMaterial({map:floorTex2,color:shop.floorColor||0xffffff,roughness:.5,envMapIntensity:.3}));
  floor.rotation.x=-Math.PI/2;floor.position.set(c.x,.02,c.z);floor.receiveShadow=true;scene.add(floor);
  markShootable(floor,'shopFloor',{shop});
  const wallMat=smat(shop.wallColor||0xece5d5,.92);
  L(hx*2,H,.6,wallMat,0,H/2,-hz);L(hx*2,H,.6,wallMat,0,H/2,hz);
  L(.6,H,hz*2,wallMat,-hx,H/2,0);L(.6,H,hz*2,wallMat,hx,H/2,0);
  L(hx*2,.4,hz*2,smat(0xf7f3e8,.95),0,H+.2,0);
  for(let lx=-hx+8;lx<hx;lx+=12)for(let lz=-hz+7;lz<hz;lz+=12)
    L(3.2,.10,1.0,basicMat(0xfff6d8),lx,Math.min(H-.25,7.6),lz);
  const light=new THREE.PointLight(0xfff1cf,shop.lightPower||260,Math.max(hx,hz)*3.4,1.55);
  light.position.set(c.x,Math.min(H-1,9),c.z);scene.add(light);
  sign(shop.name,'#'+shop.color.toString(16).padStart(6,'0'),Math.min(20,hx*1.1),2.4,0,4.9,-hz+.45,0);
  // entrance mat + exit (south centre inside, like shops)
  const mat=new THREE.Mesh(planeGeo(4.4,2.2),basicMat(0x2e7d52));
  mat.rotation.x=-Math.PI/2;mat.position.set(c.x,.055,c.z+hz-2.0);scene.add(mat);
  sign('出口 EXIT','#2e7d52',4.6,1.0,0,3.6,hz-.45,Math.PI);
  glassP(4.2,3.4,0,1.8,hz-.42,Math.PI);
  shop.exitPos=new THREE.Vector3(c.x,0,c.z+hz-2.2);
  shop.entrancePos=new THREE.Vector3(c.x,0,c.z+hz-4.6);
  // exterior entry ring + gate sign at the return point
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.1,.09,8,32),new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.9}));
  ring.rotation.x=Math.PI/2;ring.position.set(shop.returnPos.x,.10,shop.returnPos.z);scene.add(ring);shop.entryRing=ring;
  const gateYaw=shop.gateYaw||0;
  for(const s of[-1,1])cyl(.09,.11,4.6,steelMat,shop.returnPos.x+Math.cos(gateYaw)*s*3.4,2.3,shop.returnPos.z-Math.sin(gateYaw)*s*3.4,scene,8);
  const gate=new THREE.Mesh(planeGeo(7.6,1.7),
    new THREE.MeshBasicMaterial({map:signTexture(shop.name+' 入口','#'+shop.color.toString(16).padStart(6,'0')),side:THREE.DoubleSide,toneMapped:false}));
  gate.position.set(shop.returnPos.x,4.35,shop.returnPos.z);gate.rotation.y=gateYaw;scene.add(gate);markShootable(gate,'structure');
  // shared builders -------------------------------------------------------
  const counterAt=(x,z,ry=0,hot=false)=>{
    registerCounter(shop,c,x,z,ry,hot);
    const fx=Math.sin(ry),fz=Math.cos(ry);
    shop.counterPos=new THREE.Vector3(c.x+x+fx*1.9,0,c.z+z+fz*1.9);
    staff(x-fx*1.55,0,z-fz*1.55,ry);
    block(x-4,x+4,z-.9,z+.9,0,2.2);
  };
  const elevator=(x,z,topY,topLabel)=>{
    // glass shaft + cabin doors at both levels; ride is a ding + teleport
    L(.35,topY+3.4,3.6,steelMat,x-2.5,(topY+3.4)/2,z);L(.35,topY+3.4,3.6,steelMat,x+2.5,(topY+3.4)/2,z);
    L(5.3,topY+3.4,.35,steelMat,x,(topY+3.4)/2,z-1.8);
    glassP(4.6,topY+3.0,x,(topY+3)/2,z+1.82,0);
    for(const fy of[0,topY]){
      L(1.55,3.1,.22,smat(0xb8c2c9,.35,.7),x-.82,fy+1.55,z+1.55);
      L(1.55,3.1,.22,smat(0xaab6bf,.35,.7),x+.82,fy+1.55,z+1.55);
      L(3.6,.5,.3,smat(shop.color,.55),x,fy+3.45,z+1.6);
      sign('エレベーター','#263238',3.4,.62,x,fy+3.45,z+1.78,0);
      L(.42,.9,.14,smat(0x263238,.45,.4),x+2.15,fy+1.35,z+1.86);
      L(.20,.20,.06,basicMat(0xffd23f),x+2.15,fy+1.55,z+1.95);
    }
    block(x-2.7,x+2.7,z-2.0,z+1.9,0,topY+3.4);
    point(x,0,z+3.6,topLabel+'へ（エレベーター）',{teleport:[x,topY,z+3.8],yaw:Math.PI,
      msg:`エレベーターで${topLabel}へ`,sub:`案内「${topLabel}に到着しました」`});
    point(x,topY,z+3.6,'1Fロビーへ（エレベーター）',{teleport:[x,0,z+3.8],yaw:Math.PI,
      msg:'エレベーターで1Fロビーへ',sub:'案内「1階、ロビーに到着しました」'});
  };
  const stairs=(x1,x2,z1,z2,y0,y1,axis,label)=>{
    ramp(x1,x2,z1,z2,y0,y1,axis);
    const n=12;
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,y=lerp(y0,y1,t);
      if(axis==='z')L(x2-x1,.22,(z2-z1)/n+.1,smat(0xcac2b0,.85),(x1+x2)/2,y,(z1+z2)/2+(t-.5)*(z2-z1));
      else L((x2-x1)/n+.1,.22,z2-z1,smat(0xcac2b0,.85),(x1+x2)/2+(t-.5)*(x2-x1),y,(z1+z2)/2);
    }
    if(label)sign(label,'#37474f',4.2,.8,(x1+x2)/2,Math.max(y0,y1)+2.6,(z1+z2)/2,axis==='z'?0:Math.PI/2);
  };
  const skylineWall=(w,h,x,y,z,ry)=>{
    const m=new THREE.Mesh(planeGeo(w,h),skylineMat);
    m.position.set(c.x+x,y,c.z+z);m.rotation.y=ry;scene.add(m);markShootable(m,'glass',{shop});return m;
  };
  const deck=(y,label,opts={})=>{
    zone(-hx+1.2,hx-1.2,-hz+1.2,hz-1.2,y);
    const slab=L(hx*2-.6,.4,hz*2-.6,smat(0xe4ddca,.8),0,y-.2,0);slab.receiveShadow=true;
    // window band with city view on all four sides + mullions + railing
    const wy=y+2.6,wh=4.6;
    skylineWall(hx*2-2,wh,0,wy,-hz+.55,0);skylineWall(hx*2-2,wh,0,wy,hz-.55,Math.PI);
    skylineWall(hz*2-2,wh,-hx+.55,wy,0,Math.PI/2);skylineWall(hz*2-2,wh,hx-.55,wy,0,-Math.PI/2);
    for(let mx=-hx+4;mx<hx;mx+=6){L(.16,wh,.16,smat(0x263238,.5,.5),mx,wy,-hz+.62);L(.16,wh,.16,smat(0x263238,.5,.5),mx,wy,hz-.62);}
    for(let mz=-hz+4;mz<hz;mz+=6){L(.16,wh,.16,smat(0x263238,.5,.5),-hx+.62,wy,mz);L(.16,wh,.16,smat(0x263238,.5,.5),hx-.62,wy,mz);}
    L(hx*2-2,.12,.12,steelMat,0,y+1.05,-hz+1.15);L(hx*2-2,.12,.12,steelMat,0,y+1.05,hz-1.15);
    sign(label,'#'+shop.color.toString(16).padStart(6,'0'),Math.min(18,hx),2.0,0,y+5.6,-hz+.7,0);
    // binoculars + view point
    for(const bx of[-hx*.45,hx*.45]){
      LC(.09,.13,1.25,steelMat,bx,y+.62,-hz+2.3,8);
      const scope=LC(.20,.24,.85,smat(0x37474f,.4,.6),bx,y+1.42,-hz+2.3,12);scope.rotation.x=Math.PI/2.4;
      point(bx,y,-hz+3.6,'望遠鏡を覗く',{r:3.2,telescope:(shop.landmark==='supertall'||shop.landmark==='tower')?shop.landmark:null,
        msg:opts.viewMsg||'望遠鏡：ドラッグで見渡し、＋−でズーム',sub:'客「あっちが湾やね。船も見える」'}); // v83 real zoom view
    }
    if(opts.cafe){
      for(const [tx,tz] of [[-hx*.55,hz*.45],[0,hz*.55],[hx*.55,hz*.45]]){
        const t=tableSet(shop,c,tx,tz,4);t.position.y=y;
        guest(tx-1.05,y,tz,Math.PI/2,true);guest(tx+1.05,y,tz,-Math.PI/2,true);
      }
      point(0,y,hz*.55,'カフェで休む ¥700',{r:4.2,price:700,heal:45,buyLabel:'展望カフェのケーキセット',
        msg:'展望カフェで休んだ。体力回復',sub:'店員「ゆっくりしていってくださいね」'});
    }
    guest(-hx*.3,y,-hz+3.4,Math.PI);guest(hx*.25,y,-hz+3.4,Math.PI);
    guest(hx*.6,y,hz-3.4,0);
  };
  const plant=(x,y,z,sc=1)=>{
    LC(.34*sc,.26*sc,.55*sc,smat(0x8a5a34,.85),x,y+.28*sc,z,10);
    const leaf=new THREE.Mesh(cachedGeo('lmLeaf',()=>new THREE.IcosahedronGeometry(2.2,1)),smat(0x3f7d3a,1));
    leaf.position.set(c.x+x,y+1.5*sc,c.z+z);leaf.scale.set(.55*sc,.62*sc,.55*sc);scene.add(leaf);
  };
  const bench=(x,y,z,ry=0)=>{
    const g=new THREE.Group();g.position.set(c.x+x,y,c.z+z);g.rotation.y=ry;scene.add(g);
    sbox(shop,3.4,.16,.85,smat(0x8a5a34,.75),0,.52,0,g);
    sbox(shop,3.4,.7,.14,smat(0x8a5a34,.75),0,.95,-.36,g);
    for(const px of[-1.45,1.45])sbox(shop,.12,.52,.7,steelMat,px,.26,0,g);
    return g;
  };
  const id=shop.landmark;
  if(id==='twin'){
    // lobby: marble columns, reception, art wall, cafe; sky garden deck
    for(const px of[-20,-10,10,20])for(const pz of[-12,4]){LC(.85,.95,9,smat(0xd8d2c2,.6),px,4.5,pz,14);block(px-1,px+1,pz-1,pz+1,0,9);}
    L(16,.25,10,smat(0x315a8c,.9),0,.14,-4); // carpet
    L(12,1.15,1.6,smat(0x263238,.55),0,.58,-15);sign('受付 INFORMATION','#263238',8,1.1,0,2.6,-15.9,0);
    staff(-2.5,0,-16.6,0);guest(1.5,0,-13.4,Math.PI);
    for(let i=0;i<4;i++){L(3.4,2.5,.18,smat(productColors[i*3%productColors.length],.8),-24+i*7.5,3.4,-hz+.75);}
    sign('アートウォール','#37474f',7,.9,-13,5.6,-hz+.8,0);
    shelfUnit(shop,c,-24,10,Math.PI/2,'お土産・雑貨');
    counterAt(22,12,Math.PI,true);
    guest(-8,0,8,rand(6));guest(6,0,-2,rand(6));guest(14,0,2,Math.PI);
    bench(-14,0,14);bench(14,0,-10);
    elevator(-24,-14,20,'空中庭園展望フロア');
    deck(20,'空中庭園展望フロア',{cafe:true,viewMsg:'空中庭園：双子の塔の間から、川とキタの街が一望できる'});
    for(let i=0;i<10;i++)plant(-hx+4+i*(hx*2-8)/9,20,hz-3.2,1.15);
    for(let i=0;i<6;i++)plant(-hx+4+i*(hx*2-8)/5,20,-hz+5.6,.95);
    L(10,.5,3.4,smat(0x7fb6dd,.25),0,20.28,2);block(-5,5,.3,3.7,20,20.9); // garden pond
    point(0,20,5.6,'庭園の池を見る',{msg:'空中庭園の池：水面に塔が映っている',sub:'客「ここ、風が気持ちいいね」'});
  }else if(id==='castle'){
    // museum hall: armor, scrolls, castle model; stairs to 2F and keep top
    L(20,.22,12,smat(0x6d5238,.9),0,.13,2);
    for(let i=0;i<4;i++){
      const ax=-21+i*7;
      L(1.5,.9,1.5,smat(0x4d3825,.8),ax,.45,-14);
      L(.95,1.25,.62,smat(i%2?0x8a1f2d:0x263238,.55,.35),ax,1.55,-14);       // armor torso
      const helm=LC(.42,.55,.55,smat(0xd9a514,.4,.6),ax,2.45,-14,12);          // helmet
      L(1.5,.12,.12,smat(0xd9a514,.4,.6),ax,2.75,-14);
      sign(['赤備えの鎧','黒漆の鎧','金箔の兜','陣羽織'][i],'#37474f',3.2,.7,ax,3.6,-14.9,0);
      block(ax-1,ax+1,-15,-13,0,3);
    }
    for(let i=0;i<3;i++){ // hanging scrolls
      L(1.7,3.6,.12,smat(0xf4ecd8,.92),-24+i*5,3.2,hz-.75);
      L(1.1,2.6,.14,smat(productColors[(i*4+2)%productColors.length],.85),-24+i*5,3.2,hz-.82);
    }
    sign('屏風・掛け軸','#5d4037',6,.9,-19,5.6,hz-.8,Math.PI);
    // castle model in a glass case
    L(9,1.0,7,smat(0x4d3825,.8),14,.5,-12);block(9.2,18.8,-15.8,-8.2,0,2.6);
    L(6.4,1.1,5.2,smat(0x8d8a80,.95),14,1.55,-12);
    let mw=4.6,my=2.1;
    for(let tier=0;tier<3;tier++){L(mw,.95,mw*.85,whiteMat,14,my+.48,-12);
      const roof=new THREE.Mesh(new THREE.ConeGeometry(mw*.72,.85,4),smat(0x245b63,.6));
      roof.position.set(c.x+14,my+1.35,c.z-12);roof.rotation.y=Math.PI/4;scene.add(roof);my+=1.35;mw*=.76;}
    glassP(8.6,2.9,14,2.45,-8.35,0);
    sign('なにわ城 模型（縮尺1/50）','#2e5b3a',7,.9,14,4.6,-8.2,0);
    point(14,0,-5.6,'城の模型を見る',{msg:'模型：堀と石垣、天守の重なりがよく分かる',sub:'案内「天守最上階からは城公園が一望できます」'});
    counterAt(18,16,Math.PI);
    guest(-12,0,-8,Math.PI);guest(-4,0,4,rand(6));guest(6,0,10,0);guest(20,0,2,rand(6));
    bench(-16,0,12);bench(2,0,-16);
    stairs(-hx+1.2,-hx+6.2,-16,12,0,6,'z','天守へ上がる階段');
    zone(-hx+1.2,hx-1.2,-hz+1.2,hz-1.2,6);
    L(hx*2-.6,.4,hz*2-.6,smat(0xe8dfca,.85),0,5.8,0);
    sign('天守 二階・展示室','#2e5b3a',12,1.6,0,10.4,-hz+.7,0);
    for(let i=0;i<5;i++){L(4.6,2.2,.5,smat(0xf4ecd8,.9),-20+i*10,7.4,-hz+1.6);
      L(3.6,1.5,.55,smat(productColors[(i*2+1)%productColors.length],.8),-20+i*10,7.4,-hz+1.65);}
    guest(-10,6,-12,Math.PI);guest(8,6,-6,rand(6));guest(18,6,8,0);
    stairs(hx-6.2,hx-1.2,12,-16,6,13,'z','最上階への階段');
    deck(13,'天守最上階・展望',{viewMsg:'天守最上階：堀と桜の公園、遠くに湾まで見渡せる'});
    point(-14,13,hz-4.6,'金の飾りを見る',{msg:'金の飾りが夕日に光っている',sub:'客「写真撮って。城下町みたいやね」'});
  }else if(id==='doton'){
    // covered canal arcade: food stalls, lanterns, tables, canal window
    L(hx*2-4,.18,9,smat(0x8a6a4a,.9),0,.11,0); // arcade street
    const words=['たこ焼き','串カツ','ラーメン','かに料理','お好み焼き','寿司','うどん','焼肉'];
    for(const side of[-1,1])for(let i=0;i<4;i++){
      const sx=-30+i*20,sz=side*(hz-4.2);
      L(15,5.6,.7,smat(productColors[(i*2+(side>0?1:0))%productColors.length],.8),sx,2.8,sz+side*2.6);
      L(13,1.1,2.2,smat(0x6d5238,.8),sx,.55,sz);
      sign(words[i+(side>0?4:0)],'#8a1f2d',9,1.9,sx,4.6,sz-side*1.35,side>0?Math.PI:0);
      for(let n=0;n<5;n++)L(1.7,1.15,.08,smat(shop.color,.92),sx-4.4+n*2.2,3.15,sz-side*1.2);
      for(let lx=-6;lx<=6;lx+=4){
        const lan=new THREE.Mesh(cachedGeo('canalLantern',()=>new THREE.SphereGeometry(.42,10,8)),nightGlowMat(0xffb36b,.35,2.2));
        lan.position.set(c.x+sx+lx,4.15,c.z+sz-side*1.7);lan.scale.y=1.25;scene.add(lan);
        shop.anim.push({obj:lan,kind:'sway',seed:sx+lx+side});
      }
      block(sx-7.5,sx+7.5,sz-1.6,sz+1.6,0,3);
      if(i%2===0)guest(sx+3,0,sz-side*3.4,side>0?0:Math.PI);
    }
    // giant food sign over the arcade
    const crab=new THREE.Mesh(cachedGeo('foodSign',()=>new THREE.SphereGeometry(2.0,12,9)),nightGlowMat(0xd84315,.3,1.9));
    crab.position.set(c.x,8.6,c.z);crab.scale.set(1.5,.95,.6);scene.add(crab);
    sign('どうとん川・食い倒れアーケード','#8a1f2d',22,2.6,0,10.6,-hz+.7,0);
    for(const [tx,tz] of [[-22,0],[-7,1.5],[8,-1.5],[23,0]]){
      tableSet(shop,c,tx,tz,4);guest(tx-1.05,0,tz,Math.PI/2,true);guest(tx+1.05,0,tz,-Math.PI/2,true);
    }
    counterAt(33,0,-Math.PI/2,true);
    // canal window at the west end with a moving boat silhouette
    skylineWall(hz*2-3,7,-hx+.55,4.6,0,Math.PI/2);
    const water=L(.3,1.6,hz*2-4,smat(0x2e86a8,.2),-hx+1.1,1.0,0);
    const boat=new THREE.Group();boat.position.set(c.x-hx+1.7,1.95,c.z-8);scene.add(boat);
    sbox(shop,.9,.55,5.4,smat(0x6d5238,.8),0,0,0,boat);
    sbox(shop,.8,.8,2.6,smat(0xf4f1e8,.85),0,.62,0,boat);
    shop.anim.push({obj:boat,kind:'boat',baseZ:c.z,range:hz-7});
    point(-hx+4.2,0,0,'運河と船を見る',{msg:'運河：観光船が提灯の明かりを映して進んでいく',sub:'客「船から見る看板もええらしいよ」'});
    guest(-14,0,-3,rand(6));guest(16,0,3.4,rand(6));
  }else if(id==='tower'){
    // base: souvenir + food street corner; elevator to the deck
    shelfUnit(shop,c,-12,-3,0,'お土産・名物');
    shelfUnit(shop,c,-12,3.5,0,'お菓子・飲料');
    for(let i=0;i<3;i++){L(3.2,2.2,.5,smat(productColors[i*4%productColors.length],.8),6+i*5,2.2,-hz+.8);}
    sign('下町の歴史写真','#8a1f2d',8,1.0,11,4.2,-hz+.85,0);
    counterAt(11,11,Math.PI,true);
    tableSet(shop,c,-8,9,4);guest(-9.05,0,9,Math.PI/2,true);guest(-6.95,0,9,-Math.PI/2,true);
    guest(2,0,-6,rand(6));guest(-4,0,2,Math.PI);
    // fortune box + lucky statue corner
    L(1.6,1.5,1.6,smat(0xb7372e,.7),-13,.75,13);sign('おみくじ','#b7372e',2.6,.7,-13,2.1,13.85,0);
    point(-13,0,10.6,'おみくじを引く ¥200',{price:200,heal:12,buyLabel:'おみくじ（大吉）',
      msg:'おみくじ：大吉！体力も少し回復',sub:'客「足の裏、撫でたらご利益あるらしいで」'});
    const statue=LC(.55,.75,2.3,smat(0xd9a514,.45,.55),13,1.15,-11,12);
    point(13,0,-8.4,'幸運の像を見る',{msg:'幸運の像：足の裏がつるつるに光っている',sub:'案内「展望台はエレベーターでどうぞ」'});
    elevator(-12,-13,20,'展望台');
    point(-12,0,-9.4,'展望台へ（エレベーター）',{deck:'tower',r:4.2,msg:'エレベーターで展望台へ。城・ドーム・水族館・観覧車・ムービーパーク・運河まで見渡せる',sub:'案内「展望台に到着しました」'});
    deck(20,'みなみ展望塔・展望台',{cafe:true,viewMsg:'展望台：下町と繁華街、遠くに超高層と湾が見える'});
    L(6,.35,6,smat(0x9fd8ef,.15),0,20.2,0); // glass floor panel
    point(0,20,4.6,'ガラス床に立つ',{msg:'ガラス床：真下の街並みが見えて少し怖い',sub:'客「うわ、下見たら足すくむ」'});
  }else if(id==='supertall'){
    // marble lobby, art, hotel-style reception; elevator to 60F deck
    for(const px of[-16,-8,8,16])for(const pz of[-12,2]){L(1.5,10,1.5,smat(0xe8e2d4,.55),px,5,pz);block(px-1,px+1,pz-1,pz+1,0,10);}
    L(18,.25,12,smat(0x4527a0,.92),0,.14,-4);
    L(14,1.2,1.8,smat(0x263238,.5),0,.6,-15.5);sign('総合案内','#263238',8,1.1,0,2.8,-16.5,0);
    staff(-3,0,-17.2,0);guest(2,0,-13.2,Math.PI);
    const art=L(7,5.5,.3,smat(0x7b4bb7,.7),-hx+.8,4.2,4);art.rotation.y=0;
    sign('現代アート','#4527a0',6,.9,-hx+.85,7.6,4,Math.PI/2);
    shelfUnit(shop,c,17,-8,-Math.PI/2,'展望台グッズ');
    counterAt(16,12,Math.PI);
    bench(-12,0,12);bench(12,0,-2);guest(-6,0,6,rand(6));guest(8,0,-8,Math.PI);guest(0,0,12,0);
    plant(-19,0,14,1.3);plant(19,0,14,1.3);
    elevator(-17,-14,32,'60F展望台');
    point(-17,0,-10.4,'展望台へ（エレベーター）',{deck:'supertall',r:4.2,msg:'エレベーターで展望台へ。城・ツインタワー・ドーム・水族館・観覧車・ムービーパーク・運河まで見渡せる',sub:'案内「展望台に到着しました」'});
    deck(32,'そらまちタワー 60F展望台',{cafe:true,viewMsg:'60F展望台：大阪平野と湾、城とドームまで一望できる'});
    L(8,.35,8,smat(0x9fd8ef,.12),0,32.2,2);
    point(0,32,7.4,'ガラス床に立つ',{msg:'ガラス床：300m下の交差点が模型みたいに見える',sub:'客「車が米粒みたいや」'});
    sign('地上300m','#4527a0',9,1.4,0,32+6.8,hz-.7,Math.PI);
  }else if(id==='dome'){
    // stadium: field, diamond, stands with fans, scoreboard, roof ribs
    const field=L(46,.22,34,smat(0x4d8a4a,1),-4,.13,0);field.receiveShadow=true;
    const dirt=L(17,.26,17,smat(0xb98a5e,1),-16,.16,0);dirt.rotation.y=Math.PI/4;
    LC(1.5,1.7,.5,smat(0xc9a06a,1),-16,.32,0,14); // mound
    for(const [bx,bz] of [[-16,0],[-9.5,6.5],[-2.5,0],[-9.5,-6.5]])L(1.1,.3,1.1,whiteMat,bx,.34,bz);
    L(.25,7,26,smat(0x2e7d52,.8),19,3.5,0); // outfield wall
    sign('にしドーム','#315a8c',16,2.2,19.2,8.4,0,-Math.PI/2);
    // players + staff on the field
    for(const [px,pz] of [[-16,0],[-9.5,6.5],[-2.5,0],[-9.5,-6.5],[8,10],[12,-8],[4,0]])
      person(px,0,pz,rand(6),'customer',0xf4f1e8);
    guest(-20,0,8,Math.PI/2);
    block(-27,19,-17,17,0,1.2); // keep visitors off the field (gate gap at south-west handled by bounds edge)
    // stands: south ramp + tiers of seats with fans, concourse on top.
    // v83: the ramp leaves the west strip flat as the entrance concourse
    // (the old full-width ramp spawned you mid-stands next to the exit).
    ramp(-20,hx-2,19,hz-2.5,0,7,'z');
    zone(-20,hx-2,hz-2.5,hz-1.2,7);
    shop.entrancePos=new THREE.Vector3(c.x-34,0,c.z+24);
    shop.exitPos=new THREE.Vector3(c.x-34,0,c.z+29.2);
    shop.entranceYaw=0;shop.exitYaw=Math.PI; // face the field in, the plaza out
    const dmat=new THREE.Mesh(planeGeo(4.4,2.4),basicMat(0x2e7d52));
    dmat.rotation.x=-Math.PI/2;dmat.position.set(c.x-34,.06,c.z+29.0);scene.add(dmat);
    sign('出口 EXIT','#2e7d52',4.6,1.0,-34,3.6,hz-.45,Math.PI);
    glassP(4.2,3.4,-34,1.8,hz-.42,Math.PI);
    sign('にしドーム 入口・コンコース','#315a8c',13,1.6,-34,5.2,18.6,0);
    for(let row=0;row<6;row++){
      const rz=20.5+row*1.75,ry=.7+row*1.12;
      L(hx*2-6,.55,1.7,smat(row%2?0x315a8c:0x4a7ab5,.85),0,ry,rz);
      for(let sx=-hx+6;sx<hx-5;sx+=4.6){
        if(srand()<.42)continue;
        guest(sx+srand(-.8,.8),ry+.28,rz,Math.PI,true);
      }
    }
    sign('三塁側スタンド','#315a8c',14,1.8,0,10.5,hz-.7,Math.PI);
    // scoreboard north wall
    L(30,9,.5,smat(0x14181f,.4),-4,11,-hz+.8);
    sign('なにわ 3 - 2 ひがし  7回裏','#ffd23f',26,3.2,-4,12.5,-hz+1.1,0);
    sign('にしドーム球場','#ffffff',18,2.2,-4,8.6,-hz+1.1,0);
    // roof ribs + light ring
    for(let i=0;i<7;i++){
      const rib=new THREE.Mesh(new THREE.TorusGeometry(hz-2,.28,6,28,Math.PI),steelMat);
      rib.position.set(c.x-hx+6+i*(hx*2-12)/6,13,c.z);rib.rotation.y=Math.PI/2;scene.add(rib);
    }
    const crown=new THREE.Mesh(new THREE.TorusGeometry(10,.5,8,36),nightGlowMat(0x38c8ff,.25,2.2));
    crown.rotation.x=Math.PI/2;crown.position.set(c.x-4,21.5,c.z);scene.add(crown);
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;L(2.6,1.1,.4,basicMat(0xfff6d8),-4+Math.cos(a)*26,17.5,Math.sin(a)*20);}
    counterAt(-34,4,Math.PI/2,true);
    shelfUnit(shop,c,-34,12,Math.PI/2,'球団グッズ');
    guest(-30,0,18,rand(6));guest(-10,7,hz-1.9,Math.PI);guest(-36,0,24,0);
    point(0,7,hz-1.9,'スタンドから試合を見る',{r:5,msg:'スタンド：応援の声と太鼓が響いている',sub:'ファン「あと一人！あと一人！」'});
    point(-24,0,20,'グラウンド入口を見る',{msg:'グラウンド：芝の匂いと土の色がきれい',sub:'スタッフ「試合中は中に入れません」'});
  }else if(id==='aquarium'){
    // tanks with animated fish, jellyfish, penguins, ramp to 2F
    const tank=(x,z,w,ry,label,fishColor,n=7)=>{
      const g=new THREE.Group();g.position.set(c.x+x,0,c.z+z);g.rotation.y=ry;scene.add(g);
      sbox(shop,w,4.6,1.6,smat(0x0d3d56,.35),0,2.3,-.4,g);
      const waterM=new THREE.Mesh(planeGeo(w-.6,3.9),
        new THREE.MeshPhysicalMaterial({color:0x1d7ea8,roughness:.12,transparent:true,opacity:.82,emissive:0x0d4d66,emissiveIntensity:.55}));
      waterM.position.set(0,2.35,.45);g.add(waterM);markShootable(waterM,'glass',{shop,decalParent:g});
      sbox(shop,w+.4,.5,2.0,smat(0x263238,.6),0,4.85,0,g);
      sbox(shop,w+.4,.7,2.0,smat(0x263238,.6),0,.35,0,g);
      signPlane(label,'#0d4d66',Math.min(9,w*.7),.85,0,5.55,.2,0,g);
      for(let i=0;i<n;i++){
        const fish=new THREE.Group();
        const body=new THREE.Mesh(cachedGeo('lmFish',()=>new THREE.SphereGeometry(.30,10,8)),smat(fishColor,.5));
        body.scale.set(1.7,.75,.38);fish.add(body);
        const tail=new THREE.Mesh(cachedGeo('lmTail',()=>new THREE.ConeGeometry(.24,.5,8)),smat(fishColor,.5));
        tail.position.x=-.62;tail.rotation.z=Math.PI/2;tail.scale.z=.3;fish.add(tail);
        fish.position.set(rand(-w/2+1.4,w/2-1.4),rand(1.2,3.7),.1);g.add(fish);
        shop.anim.push({obj:fish,kind:'fish',range:w/2-1.5,seed:rand(20),speed:rand(.25,.5),baseY:fish.position.y});
      }
      // coral / rocks
      for(let i=0;i<5;i++){const rock=new THREE.Mesh(cachedGeo('lmRock',()=>new THREE.IcosahedronGeometry(.5,0)),smat(i%2?0x8a6a9a:0x5d7a72,.95));
        rock.position.set(-w/2+1.5+i*(w-3)/4,.85,.15);rock.scale.y=.7;g.add(rock);}
      return g;
    };
    tank(-16,-hz+2.6,26,0,'太平洋の大水槽',0x9fc6dc,9);
    tank(15,-hz+2.6,22,0,'サンゴ礁の海',0xffb36b,8);
    tank(-hx+2.6,-4,24,Math.PI/2,'日本の川',0x8bc34a,7);
    tank(hx-2.6,-4,24,-Math.PI/2,'深海の生き物',0x7b4bb7,6);
    block(-29,-3,-hz+1,-hz+4.4,0,5);block(4,26,-hz+1,-hz+4.4,0,5);
    block(-hx+1,-hx+4.4,-16,8,0,5);block(hx-4.4,hx-1,-16,8,0,5);
    // central whale-shark silhouette tank
    L(20,5.2,7,smat(0x0d3d56,.35),0,2.6,-6);block(-10.4,10.4,-9.8,-2.2,0,5.4);
    glassP(19,4.2,0,2.7,-2.35,0);
    const shark=new THREE.Group();shark.position.set(c.x,3.1,c.z-6);scene.add(shark);
    const sb=new THREE.Mesh(new THREE.SphereGeometry(1.15,14,10),smat(0x5d7a8a,.55));sb.scale.set(3.4,.95,1);shark.add(sb);
    const st=new THREE.Mesh(new THREE.ConeGeometry(1.0,2.2,10),smat(0x5d7a8a,.55));
    st.position.x=-4.6;st.rotation.z=Math.PI/2;st.scale.z=.28;shark.add(st);
    for(let i=0;i<14;i++){const dot=new THREE.Mesh(cachedGeo('lmDot',()=>new THREE.SphereGeometry(.09,7,6)),whiteMat);
      dot.position.set(rand(-3.4,3.4),rand(-.7,.9),rand(.7,1.05));shark.add(dot);}
    shop.anim.push({obj:shark,kind:'shark',baseX:c.x,range:4.6,seed:0,speed:.16});
    sign('ジンベエザメの海','#0d4d66',12,1.3,0,6.1,-2.2,0);
    point(0,0,.6,'大水槽を見る',{msg:'大水槽：ジンベエザメがゆっくり横切っていく',sub:'客「でっかい！写真撮って」'});
    // jellyfish corner
    for(let i=0;i<6;i++){
      const jx=-24+i*3.4;
      const jelly=new THREE.Group();jelly.position.set(c.x+jx,3.4,c.z+12);scene.add(jelly);
      const bell=new THREE.Mesh(new THREE.SphereGeometry(.55,12,8,0,Math.PI*2,0,Math.PI/2),
        new THREE.MeshPhysicalMaterial({color:0xffb7d5,transparent:true,opacity:.75,emissive:0x8a2d5b,emissiveIntensity:.5}));
      jelly.add(bell);
      for(let tI=0;tI<5;tI++)cyl(.025,.015,1.1,smat(0xffb7d5,.7),Math.cos(tI*1.26)*.32,-.55,Math.sin(tI*1.26)*.32,jelly,5);
      shop.anim.push({obj:jelly,kind:'jelly',seed:i*1.3,baseY:3.4});
    }
    L(22,5.4,.5,smat(0x1a2b4a,.5),-15.5,2.7,13.6);sign('クラゲの宇宙','#8a2d5b',9,1.1,-15.5,5.9,13.25,Math.PI);
    block(-26.5,-4.5,12.6,14.4,0,5.4);
    // penguin pool
    L(14,.5,8,smat(0xdff4ff,.4),18,.25,11);L(12,.35,6,smat(0x5db8d8,.2),18,.55,11);
    block(10.6,25.4,6.6,15.4,0,1.4);
    for(let i=0;i<6;i++){
      const px=13.5+i*1.9,pz=9+(i%2)*3.6;
      const body=LC(.30,.38,.95,smat(0x263238,.8),px,1.15,pz,10);
      L(.42,.62,.16,whiteMat,px,1.05,pz+.30);
      const beak=LC(.02,.09,.30,smat(0xef6c00,.6),px,1.62,pz+.42,7);beak.rotation.x=Math.PI/2;
    }
    sign('ペンギンの浜辺','#176b87',9,1.1,18,3.4,15.2,Math.PI);
    point(18,0,4.8,'ペンギンを見る',{msg:'ペンギン：よちよち歩いて水に飛び込んだ',sub:'客「かわいい！こっち見てる」'});
    counterAt(14,19,Math.PI);
    shelfUnit(shop,c,-24,19,Math.PI,'水族館グッズ');
    guest(-14,0,-14,Math.PI);guest(12,0,-14,Math.PI);guest(-20,0,4,rand(6));guest(20,0,1,rand(6));
    bench(-8,0,16);bench(6,0,16);
    // elevator to 2F viewing deck over the big tank (east strip + north deck)
    elevator(27,15.5,5.6,'2F観覧デッキ');
    zone(-hx+1.2,hx-1.2,-hz+1.2,-hz+11,5.6);
    zone(23.5,hx-1.2,-hz+1.2,hz-1.2,5.6);
    L(hx*2-.6,.4,11,smat(0x2b4d63,.8),0,5.4,-hz+5.9);
    L(10.5,.4,hz*2-.6,smat(0x2b4d63,.8),28.2,5.4,0);
    L(.12,.12,hz*2-8,steelMat,23.2,6.65,4);
    block(22.6,23.4,-12,22.8,5.6,7.2); // deck railing (opening at north deck)
    L(hx*2-3,.12,.12,steelMat,0,6.65,-hz+11.2);
    sign('2F 観覧デッキ','#0d4d66',11,1.4,0,9.2,-hz+.7,0);
    guest(-12,5.6,-hz+8.6,Math.PI);guest(10,5.6,-hz+8.6,Math.PI);
    point(0,5.6,-hz+8.8,'上から大水槽を見る',{msg:'2Fデッキ：水面の光と魚の群れがきれい',sub:'案内「餌やりの時間は案内板をご覧ください」'});
  }else if(id==='ferris'){
    // boarding hall, queue, ticket counter, gondola cabin with city view
    for(let i=0;i<4;i++){L(.16,1.0,12,steelMat,-14+i*4.6,.5,6);L(.16,.12,12,smat(0x8a2d5b,.6),-14+i*4.6,1.02,6);}
    sign('乗り場はこちら','#8a2d5b',9,1.2,-7,3.4,12.4,Math.PI);
    counterAt(15,13,Math.PI);
    shelfUnit(shop,c,20,-6,-Math.PI/2,'観覧車グッズ');
    guest(-10,0,8,Math.PI);guest(-5,0,3,Math.PI);guest(4,0,10,rand(6));guest(10,0,-2,rand(6));
    bench(-18,0,14);bench(2,0,15);
    plant(-20,0,-14,1.2);plant(20,0,14,1.2);
    // wheel silhouette behind glass (north wall), slowly turning
    skylineWall(hx*2-3,15,0,9.5,-hz+.55,0);
    const wheel=new THREE.Group();wheel.position.set(c.x,11,c.z-hz+2.2);scene.add(wheel);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(8.6,.32,8,44),nightGlowMat(0xff5aa8,.35,2.2));wheel.add(rim);
    for(let i=0;i<8;i++){const sp=box(.22,16.8,.22,steelMat,0,0,0,wheel,false);sp.rotation.z=i*Math.PI/8;
      const a=i/8*Math.PI*2;box(1.7,1.7,1.7,smat(productColors[i%productColors.length],.55),Math.cos(a)*8.6,Math.sin(a)*8.6,0,wheel,false);}
    shop.anim.push({obj:wheel,kind:'wheel'});
    sign('うみべ大観覧車 乗り場','#8a2d5b',15,1.9,0,19.6,-hz+.75,0);
    // gondola cabin at the top (teleport ride), swaying gently
    const cabin=new THREE.Group();cabin.position.set(c.x,16,c.z-8);scene.add(cabin);
    sbox(shop,5.6,.35,4.6,smat(0x8a2d5b,.6),0,-.18,0,cabin);
    sbox(shop,5.6,.35,4.6,smat(0x8a2d5b,.6),0,3.15,0,cabin);
    for(const px of[-2.65,2.65])for(const pz of[-2.15,2.15])sbox(shop,.22,3.3,.22,steelMat,px,1.5,pz,cabin);
    const cg=new THREE.Mesh(planeGeo(5.2,2.9),glassMat);cg.position.set(0,1.55,-2.28);cg.rotation.y=Math.PI;cabin.add(cg);
    const cg2=cg.clone();cg2.position.z=2.28;cg2.rotation.y=0;cabin.add(cg2);
    sbox(shop,4.6,.55,.8,smat(0x6d4c41,.8),0,.55,1.55,cabin);
    sbox(shop,4.6,.55,.8,smat(0x6d4c41,.8),0,.55,-1.55,cabin);
    shop.anim.push({obj:cabin,kind:'cabin',seed:0});
    zone(-3.2,3.2,-10.6,-5.4,16);
    block(-hx,-3.4,-11,-5,15.4,20);block(3.4,hx,-11,-5,15.4,20);
    block(-3.4,3.4,-hz,-10.8,15.4,20);block(-3.4,3.4,-5.2,-3.4,15.4,20);
    skylineWall(20,9,0,17.5,-hz+1.4,0);
    point(-8,0,-6,'観覧車に乗る',{teleport:[0,16,-8],yaw:Math.PI,r:4.2,
      msg:'観覧車に乗った。一番上からの景色！',sub:'案内「湾と街が一望できます。ゆっくりお楽しみください」'});
    point(0,16,-5.8,'ゴンドラを降りる',{teleport:[-8,0,-3.4],yaw:0,r:3.6,
      msg:'観覧車を降りた',sub:'客「夜景もきれいやろうね」'});
    point(0,16,-9.6,'ゴンドラから湾を見る',{r:2.8,msg:'ゴンドラ：湾の船と港のクレーンが見える',sub:'客「水族館の屋根、あれやね」'});
    guest(1.4,16,-6.6,Math.PI,true);
  }
  // v76 interior detail pack: posters, info boards, queue rails, plants,
  // benches, lighting strips and extra guests in every landmark.
  {
    const pack={
      twin:['空中庭園','展望フロア案内','カフェ','お土産'],
      castle:['天守閣','桜まつり','展示案内','城公園'],
      doton:['くいだおれ','運河クルーズ','屋台','繁華街'],
      tower:['みなみ展望塔','新世界風の街','展望台','お土産'],
      supertall:['そらまちタワー','地上300m','展望台','カフェ'],
      dome:['にしドーム','試合案内','応援グッズ','売店'],
      aquarium:['うみべ水族館','ジンベエザメ','ペンギン','クラゲ'],
      ferris:['うみべ観覧車','湾の景色','乗り場','夜景'],
    }[id]||['案内','展示','カフェ','お土産'];
    for(let i=0;i<4;i++){
      const px=-hx+7+i*(hx*2-14)/3;
      L(4.6,3.1,.16,smat(0x263238,.6),px,3.4,-hz+1.05);
      sign(pack[i],'#315a8c',4.2,2.7,px,3.4,-hz+1.16,0);
    }
    for(let i=0;i<5;i++){ // queue rails near the entrance
      LC(.05,.05,1.0,steelMat,-8+i*4,.5,hz-7.5,7);
      if(i<4)L(4,.07,.07,steelMat,-6+i*4,.98,hz-7.5);
    }
    for(const [px,pz] of [[-hx+4,hz-5],[hx-4,hz-5],[-hx+4,-hz+5.5],[hx-4,-hz+5.5]])plant(px,0,pz,1.05);
    bench(-hx+8,0,hz-10,0);bench(hx-8,0,hz-10,0);
    for(let i=0;i<4;i++) // ceiling light strips
      L(hx*1.2,.08,.5,nightGlowMat(0xfff2d8,.5,1.15),0,H-1.1,-hz+8+i*(hz*2-16)/3);
    guest(-6,0,hz-11,Math.PI);guest(7,0,hz-12,rand(6));
    staff(-hx+6,0,-hz+7,0,'案内スタッフ');
    sign('案内・チケット','#37474f',6.5,1.1,-hx+6,3.1,-hz+6.4,0);
    L(5.2,1.05,1.1,smat(0x37474f,.55),-hx+6,.53,-hz+7.2);
    block(-hx+3.2,-hx+8.8,-hz+6.5,-hz+7.9,0,1.2);
    point(-hx+6,0,-hz+9.2,'案内を見る',{r:3.6,msg:pack[0]+'：'+pack[1]+'。'+pack[2]+'と'+pack[3]+'もある',sub:'案内スタッフ「展望フロアはエレベーターからどうぞ」'});
  }
  shop.entranceYaw=shop.entranceYaw??0;
}
function updateLandmarks(dt,now){
  if(player.insideShop<0)return;
  const shop=shops[player.insideShop];
  if(!shop.landmark)return;
  for(const a of shop.anim||[]){
    if(a.kind==='fish'){
      const t=now*a.speed+a.seed,x=Math.sin(t)*a.range;
      a.obj.position.x=x;a.obj.position.y=a.baseY+Math.sin(now*1.7+a.seed)*.22;
      a.obj.rotation.y=Math.cos(t)>=0?0:Math.PI;
    }else if(a.kind==='shark'){
      const t=now*a.speed+a.seed;
      a.obj.position.x=a.baseX+Math.sin(t)*a.range;
      a.obj.position.y=3.1+Math.sin(now*.7)*.25;
      a.obj.rotation.y=Math.cos(t)>=0?0:Math.PI;
    }else if(a.kind==='jelly'){
      a.obj.position.y=a.baseY+Math.sin(now*.9+a.seed)*.55;
      const s=1+Math.sin(now*2.2+a.seed)*.10;a.obj.scale.set(s,2-s>0?1/Math.sqrt(s):1,s);
    }else if(a.kind==='sway'){
      a.obj.rotation.z=Math.sin(now*1.6+a.seed)*.10;
    }else if(a.kind==='boat'){
      a.obj.position.z=a.baseZ+Math.sin(now*.14)*a.range;
      a.obj.position.y=1.95+Math.sin(now*1.3)*.07;
      a.obj.rotation.y=Math.cos(now*.14)>=0?0:Math.PI;
    }else if(a.kind==='wheel'){
      a.obj.rotation.z+=dt*.07;
    }else if(a.kind==='cabin'){
      a.obj.rotation.z=Math.sin(now*.55)*.035;
      a.obj.rotation.x=Math.sin(now*.42+1)*.022;
    }
  }
  // per-landmark ambient sound (synthesized, throttled)
  if(!audioCtx||!started)return;
  shop.soundT-=dt;if(shop.soundT>0)return;
  const id=shop.landmark;
  if(id==='aquarium'){shop.soundT=rand(2.5,5);noiseAt(player.pos,1.6,.030,480,40,0,'bandpass');
    if(Math.random()<.5)toneAt(player.pos,rand(900,1400),.35,'sine',.012,-300,30);}
  else if(id==='dome'){shop.soundT=rand(3,6.5);noiseAt(player.pos,1.4,.045,900,45,0,'bandpass');
    if(Math.random()<.45){toneAt(player.pos,392,.5,'square',.020,0,40);toneAt(player.pos,523,.5,'square',.018,0,40,.28);}}
  else if(id==='castle'){shop.soundT=rand(5,9);toneAt(player.pos,660,1.1,'sine',.020,-60,40);
    if(Math.random()<.5)noiseAt(player.pos,.8,.014,1800,30,0,'bandpass');}
  else if(id==='doton'){shop.soundT=rand(1.8,3.6);const notes=[523,587,659,784,880];
    toneAt(player.pos,choice(notes),.4,'triangle',.028,0,38);
    if(Math.random()<.6)noiseAt(player.pos,.5,.030,2400,34,0,'bandpass');}
  else if(id==='ferris'){shop.soundT=rand(3.5,7);toneAt(player.pos,180,.8,'sine',.020,40,34);
    if(Math.random()<.5)noiseAt(player.pos,.7,.016,700,32,0,'bandpass');}
  else{shop.soundT=rand(4,8);noiseAt(player.pos,1.8,.016,420,42,0,'bandpass'); // deck wind / lobby hush
    if(Math.random()<.4)toneAt(player.pos,1175,.16,'sine',.014,0,36);}
}

{
  let regularShopIndex=0;
  shops.forEach(shop=>{
    if(shop.landmark){cityStats.enterable++;buildLandmarkInterior(shop);return;}
    shop.bounds=shop.mall?{hx:42,hz:28,height:13}:{hx:13,hz:9,height:6};
    if(!shop.interior)shop.interior=shop.mall?new THREE.Vector3(2200,0,700):new THREE.Vector3(700+(regularShopIndex++)*70,0,700); // v65 preset interiors kept
    if(shop.type==='convenience')cityStats.enterableConvenience++;
    cityStats.enterable++;
    if(shop.mall)buildMall(shop);
    else{shopExterior(shop);buildRegularShop(shop);}
  });
}
function shopFloorY(shop,pos,currentY){
  if(shop.landmark)return landmarkFloorY(shop,pos,currentY);
  const c=shop.interior;
  if(shop.mall){
    const lx=pos.x-c.x,lz=pos.z-c.z;
    if(lx>=6.8&&lx<=20.2&&Math.abs(Math.abs(lz)-2.6)<1.55)
      return clamp((lx-7.5)/12,0,1)*5.22;
    const balcony=Math.abs(lx)>19||Math.abs(lz)>11||(lz>4.4&&lz<10&&Math.abs(lx)<19);
    if(currentY>2.6&&balcony)return 5.22;
    if(currentY>2.6&&!balcony)return 5.22; // railing clamp handles the void edge
    return 0;
  }
  return 0;
}

// v54 street frontage (instanced): convenience stores and local shops line the
// avenues in every ward, with ward-specific sign pools. Every slab footprint
// passes footprintClear(), so nothing stands in a road / on elevated rail /
// over water, and entrances (shops, stations, home, spawns, landmarks) stay open.
{
  const convSignMats=[0x1d7a4f,0x1565c0,0xc62828,0xef6c00].map(color=>{
    const tex=canvasTex(512,128,(x,w,h)=>{
      x.fillStyle='#f7f7f2';x.fillRect(0,0,w,h);
      x.fillStyle='#'+color.toString(16).padStart(6,'0');x.fillRect(0,0,w,30);x.fillRect(0,h-18,w,18);
      x.fillStyle='#263238';x.font='900 58px sans-serif';x.textAlign='center';x.textBaseline='middle';
      x.fillText('コンビニ',w/2,h/2+8);
    });
    return new THREE.MeshBasicMaterial({map:tex,toneMapped:false});
  });
  const slabPalette=[0xe8e0cc,0xdccbb4,0xcfd8dc,0xe6d3c3,0xb8aa98,0x9fb4bd,0xd8cfb8,0xc9a58c,0xaeb8ba,0xf0e9da];
  const slabMats=slabPalette.map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.88}));
  const lists={slab:slabMats.map(()=>[]),roof:[],glass:[],frame:[],window:[],awning:[],stripe:[],planter:[],bush:[],lantern:[],vending:[],balcony:[],laundry:[]};
  const signLists=new Map(),convSignLists=convSignMats.map(()=>[]),verticalLists=new Map();
  const pushSign=(map,key,t)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(t);};
  const homeRect={minX:-216,maxX:-200,minZ:-240,maxZ:-204};
  const rectHits=(minX,maxX,minZ,maxZ,r)=>maxX>r.minX&&minX<r.maxX&&maxZ>r.minZ&&minZ<r.maxZ;
  const entranceClear=(x,z)=>{
    if(Math.hypot(x+191.5,z+222)<18)return false; // home entrance
    for(const shop of shops)if(shop.returnPos&&Math.hypot(x-shop.returnPos.x,z-shop.returnPos.z)<15)return false;
    for(const st of railStations)if(Math.hypot(x-st.entrance.x,z-st.entrance.z)<13)return false;
    for(const d of DISTRICTS)if(Math.hypot(x-d.spawn[0],z-d.spawn[1])<11)return false;
    return true;
  };
  const UNIT=16,STEP=18;
  const placeFrontage=(cx,cz,vertical,side)=>{
    // vertical: avenue runs N-S, slab depth is in x; otherwise depth is in z.
    const w=vertical?6:UNIT,d=vertical?UNIT:6;
    if(!footprintClear(cx,cz,w,d))return;
    if(nearLandmark(cx,cz,2))return;
    if(rectHits(cx-w/2,cx+w/2,cz-d/2,cz+d/2,homeRect))return;
    if(!entranceClear(cx,cz))return;
    const district=districtAt(cx,cz),prof=district.profile;
    if(srand()>prof.shopRate)return;
    const isConv=srand()<prof.convRate;
    const word=isConv?'コンビニ':schoice(prof.pool);
    const h=isConv?4.8:word==='スーパー'||word==='ホームセンター'||word==='市場'?6.4:
      clamp((district.profileName==='downtown'?srand(10,24):district.profileName==='commercial'||district.profileName==='lodging'?srand(7,15):srand(6,11)),5,26);
    const rotY=vertical?(side>0?-Math.PI/2:Math.PI/2):(side>0?Math.PI:0);
    const faceOff=3.06; // slab face toward the avenue
    const fx=vertical?cx-side*faceOff:cx, fz=vertical?cz:cz-side*faceOff;
    const along=(off)=>vertical?[fx,cz+off]:[cx+off,fz];
    lists.slab[Math.floor(srand(slabMats.length))].push({x:cx,y:h/2,z:cz,sx:w,sy:h,sz:d});
    lists.roof.push({x:cx,y:h+.22,z:cz,sx:w+.5,sy:.44,sz:d+.5});
    colliders.push({minX:cx-w/2,maxX:cx+w/2,minZ:cz-d/2,maxZ:cz+d/2});
    cityStats.frontage++;if(isConv)cityStats.convenienceFrontage++;
    // glass shopfront + mullions
    lists.glass.push({x:fx,y:2.05,z:fz,rotY,sx:UNIT*.88,sy:3.7});
    for(let i=-2;i<=2;i++){const [mx,mz]=along(i*3.2);
      lists.frame.push({x:mx,y:2.05,z:mz,sx:vertical?.14:.14,sy:3.7,sz:vertical?.14:.14});}
    lists.frame.push({x:fx,y:3.95,z:fz,sx:vertical?.16:UNIT*.9,sy:.18,sz:vertical?UNIT*.9:.16});
    // sign band
    if(isConv){
      const v=Math.floor(srand(convSignMats.length));
      convSignLists[v].push({x:fx,y:4.45,z:fz,rotY,sx:UNIT*.94,sy:1.35});
      lists.stripe.push({x:vertical?cx-side*3.12:cx,y:3.72,z:vertical?cz:cz-side*3.12,
        sx:vertical?.14:UNIT*.94,sy:.30,sz:vertical?UNIT*.94:.14,color:[0x1d7a4f,0x1565c0,0xc62828,0xef6c00][v]});
      const [vx,vz]=along(6.4);
      lists.vending.push({x:vertical?vx-side*.75:vx,y:.98,z:vertical?vz:vz-side*.75,
        sx:vertical?.75:1.15,sy:1.95,sz:vertical?1.15:.75,color:schoice([0xc62828,0x1565c0,0xef6c00,0x2e7d52])});
    }else{
      pushSign(signLists,word,{x:fx,y:Math.min(h-1.1,5.6),z:fz,rotY,sx:Math.min(13,UNIT*.82),sy:2.5});
      if(srand()<.72)lists.awning.push({
        x:vertical?cx-side*4.05:cx,y:4.05,z:vertical?cz:cz-side*4.05,
        sx:vertical?2.1:UNIT*.9,sy:.16,sz:vertical?UNIT*.9:2.1,
        color:schoice([0xb7372e,0x176b87,0xd98a25,0x2e7d52,0x68418f,0x37474f])});
      if((district.profileName==='downtown'||district.profileName==='commercial'||district.profileName==='lodging')&&srand()<.55){
        const [vx,vz]=along(UNIT/2-.9);
        pushSign(verticalLists,schoice(prof.pool),{x:vx,y:7.6,z:vz,rotY,sx:2.0,sy:8.2});
      }
    }
    // upper windows / balconies / laundry for residential character
    for(let wy=6.4;wy<h-1.2;wy+=3.1){
      for(let i=-2;i<=2;i++){const [wx,wz]=along(i*3.0);
        lists.window.push({x:wx,y:wy,z:wz,rotY,sx:1.7,sy:1.9});}
      if((district.danchi||district.profileName==='residential')&&srand()<.8){
        lists.balcony.push({x:vertical?cx-side*3.65:cx,y:wy-1.25,z:vertical?cz:cz-side*3.65,
          sx:vertical?1.3:UNIT*.86,sy:.16,sz:vertical?UNIT*.86:1.3});
        for(let i=0;i<3;i++){const [lx,lz]=along(srand(-6,6));
          lists.laundry.push({x:vertical?lx-side*.65:lx,y:wy-.55,z:vertical?lz:lz-side*.65,rotY,sx:1.15,sy:1.35,
            color:schoice([0xffffff,0xbfe3f2,0xf2c9d8,0xfff0b4,0xc8e6c9])});}
      }
    }
    // planter + bush + lantern on the sidewalk edge (outside the carriageway)
    if(srand()<.62){const [px,pz]=along(srand(-6,6));
      lists.planter.push({x:vertical?px-side*1.15:px,y:.36,z:vertical?pz:pz-side*1.15,sx:1.0,sy:.72,sz:2.2});
      lists.bush.push({x:vertical?px-side*1.15:px,y:.98,z:vertical?pz:pz-side*1.15,sx:1.5,sy:1.05,sz:1.5});}
    if((district.profileName==='commercial'||district.profileName==='lodging')&&srand()<.5)
      for(const off of[-6,0,6]){const [lx,lz]=along(off);
        lists.lantern.push({x:vertical?lx-side*.85:lx,y:4.55,z:vertical?lz:lz-side*.85,sx:.68,sy:.84,sz:.68});}
  };
  for(const road of ROADS)for(const side of[-1,1])for(let p=-429;p<=429;p+=STEP){
    if(ROADS.some(r=>Math.abs(p-r)<20))continue; // keep intersections clear
    placeFrontage(road+side*20.9,p,true,side);   // N-S avenue, face at road+side*17.9
    placeFrontage(p,road+side*20.9,false,side);  // E-W avenue
  }
  const buildInstanced=(list,mat,geo=new THREE.BoxGeometry(1,1,1),shadow=false)=>{
    if(!list.length)return null;
    const mesh=new THREE.InstancedMesh(geo,mat,list.length);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3(),col=new THREE.Color();
    list.forEach((t,i)=>{
      e.set(0,t.rotY||0,0);q.setFromEuler(e);
      m4.compose(v.set(t.x,t.y,t.z),q,sc.set(t.sx??1,t.sy??1,t.sz??1));mesh.setMatrixAt(i,m4);
      if(t.color!==undefined)mesh.setColorAt(i,col.setHex(t.color));
    });
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.castShadow=shadow;mesh.receiveShadow=true;scene.add(mesh);return mesh;
  };
  const unitPlane=planeGeo(1,1);
  lists.slab.forEach((list,i)=>buildInstanced(list,slabMats[i],new THREE.BoxGeometry(1,1,1),true));
  buildInstanced(lists.roof,roofMat);
  { // stocked interior behind the glass: shelves, fridges, warm light
    const shopInTex=canvasTex(512,256,(x,w,h)=>{
      const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#f7ead2');g.addColorStop(.75,'#e8d9bd');g.addColorStop(1,'#b8a888');
      x.fillStyle=g;x.fillRect(0,0,w,h);
      x.fillStyle='rgba(255,246,214,.9)';for(let i=0;i<4;i++)x.fillRect(30+i*128,10,86,12); // ceiling lights
      for(let unit=0;unit<4;unit++){
        const ux=14+unit*126;
        x.fillStyle='#f2efe6';x.fillRect(ux,44,112,196);
        x.fillStyle=['#c62828','#1565c0','#2e7d52','#ef6c00'][unit];x.fillRect(ux,44,112,20);
        for(let r=0;r<4;r++){
          const y=78+r*40;x.fillStyle='#d8d2c4';x.fillRect(ux+4,y+30,104,5);
          for(let i=0;i<8;i++){x.fillStyle=['#d84315','#1565c0','#2e7d32','#f9a825','#6a1b9a','#00838f','#ec407a','#ef6c00'][(i+r+unit)%8];
            x.fillRect(ux+8+i*13,y+((i+r)%3)*3,10,28-((i+r)%3)*3);
            x.fillStyle='rgba(255,255,255,.75)';x.fillRect(ux+8+i*13,y+8,10,6);}
        }
      }
      const shade=x.createLinearGradient(0,0,w,0);shade.addColorStop(0,'rgba(20,30,40,.34)');shade.addColorStop(.18,'rgba(20,30,40,0)');
      shade.addColorStop(.82,'rgba(20,30,40,0)');shade.addColorStop(1,'rgba(20,30,40,.34)');x.fillStyle=shade;x.fillRect(0,0,w,h);
      x.fillStyle='rgba(255,255,255,.20)';x.beginPath();x.moveTo(60,h);x.lineTo(210,0);x.lineTo(270,0);x.lineTo(120,h);x.fill();
      x.fillStyle='rgba(255,255,255,.10)';x.beginPath();x.moveTo(330,h);x.lineTo(440,0);x.lineTo(478,0);x.lineTo(368,h);x.fill();
      for(let i=0;i<7;i++){x.fillStyle=`rgba(255,252,240,${srand(.5,.9)})`;x.fillRect(srand(w-44),srand(56,196),srand(22,44),srand(15,30));} // posters / price cards
      x.fillStyle='rgba(30,34,38,.55)';x.fillRect(0,h-16,w,16); // kick plate / shadow at glass foot
    });
    const shopInMat=new THREE.MeshStandardMaterial({map:shopInTex,emissive:0xffdfae,emissiveMap:shopInTex,emissiveIntensity:.34,roughness:.35,envMapIntensity:.5});
    buildInstanced(lists.glass,shopInMat,unitPlane);
  }
  buildInstanced(lists.frame,darkMat);
  buildInstanced(lists.window,new THREE.MeshStandardMaterial({color:0x2b4256,roughness:.22,metalness:.25,emissive:0xffdf9e,emissiveIntensity:.06}),unitPlane);
  buildInstanced(lists.awning,new THREE.MeshStandardMaterial({roughness:.74}));
  buildInstanced(lists.stripe,new THREE.MeshStandardMaterial({roughness:.55,emissive:0x222222,emissiveIntensity:.35}));
  buildInstanced(lists.planter,concreteMat);
  buildInstanced(lists.bush,stdMat(0x3f7d3a,1,0,'flat'),new THREE.IcosahedronGeometry(.5,1));
  buildInstanced(lists.lantern,nightGlowMat(0xffb36b,.24,2.1),new THREE.SphereGeometry(.5,10,8));
  buildInstanced(lists.vending,new THREE.MeshStandardMaterial({roughness:.42,metalness:.25,emissive:0x333333,emissiveIntensity:.25}));
  buildInstanced(lists.balcony,concreteMat);
  buildInstanced(lists.laundry,new THREE.MeshStandardMaterial({roughness:.95,side:THREE.DoubleSide}),unitPlane);
  for(const [word,list] of signLists)buildInstanced(list,signMatByWord[word],unitPlane);
  for(const [word,list] of verticalLists)buildInstanced(list,signMatByWord[word],unitPlane);
  convSignLists.forEach((list,i)=>buildInstanced(list,convSignMats[i],unitPlane));
  window.__cityStats=cityStats;
}


// v76: instanced infill buildings fill the gaps between the big blocks so
// the city reads dense from the street and from the observation decks.
// One InstancedMesh per facade family (always drawn, ~7 draw calls total),
// placed only where footprintClear + collider/entrance/landmark/arcade
// guards pass. Centre and populous wards accept more and taller infill.
{
  const candidates=[];
  const homeRect={minX:-218,maxX:-198,minZ:-242,maxZ:-202};
  for(let gx=-440;gx<=440;gx+=8.5)for(let gz=-440;gz<=440;gz+=8.5){
    const x=gx+srand(-3,3),z=gz+srand(-3,3);
    if(x<GEO.bayX+24||isWaterAt(x,z))continue;
    if(ROADS.some(r=>Math.abs(x-r)<17.5||Math.abs(z-r)<17.5))continue;
    if(nearLandmark(x,z,4))continue;
    if(x>homeRect.minX&&x<homeRect.maxX&&z>homeRect.minZ&&z<homeRect.maxZ)continue;
    if(Math.hypot(x+191.5,z+222)<20)continue; // home entrance
    if(shops.some(sh=>sh.returnPos&&Math.hypot(x-sh.returnPos.x,z-sh.returnPos.z)<16))continue;
    if(railStations.some(st=>Math.hypot(x-st.entrance.x,z-st.entrance.z)<14))continue;
    if(DISTRICTS.some(d=>Math.hypot(x-d.spawn[0],z-d.spawn[1])<12))continue;
    if(arcadeSegs.some(([a,b])=>distToSegment(x,z,a[0],a[1],b[0],b[1]).dist<19))continue;
    if(x>-390&&x<-200&&z>288&&z<348)continue; // airport runway/apron
    const district=districtAt(x,z);
    const score=district.day*1.6+district.pop/28+srand(6);
    candidates.push({x,z,district,score});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const lists=new Map(),roofs=[],signs=new Map(),awnings=[];
  const placedRects=[];
  const matFor=d=>d.profileName==='downtown'?8:d.profileName==='port'?12:
    d.danchi?11:d.profileName==='lodging'?13:d.profileName==='commercial'?5:
    d.profileName==='green'?4:0;
  let placed=0;const rej={accept:0,foot:0,collide:0};cityStats.infillReject=rej;cityStats.infillCandidates=candidates.length;
  for(const c of candidates){
    if(placed>=720)break;
    const d=c.district;
    const accept=d.profileName==='downtown'?.96:d.profileName==='commercial'||d.profileName==='lodging'?.90:
      d.profileName==='port'?.78:d.profileName==='green'?.66:.72+d.pop/520;
    if(srand()>accept){rej.accept++;continue;}
    const w=Math.round(srand(7,12)),dep=Math.round(srand(7,12));
    if(!footprintClear(c.x,c.z,w,dep,.6)){rej.foot++;continue;}
    const rect={minX:c.x-w/2,maxX:c.x+w/2,minZ:c.z-dep/2,maxZ:c.z+dep/2};
    const hits=r=>rect.maxX>r.minX-.7&&rect.minX<r.maxX+.7&&rect.maxZ>r.minZ-.7&&rect.minZ<r.maxZ+.7;
    if(colliders.some(hits)||placedRects.some(hits)){rej.collide++;continue;}
    const h=Math.round(clamp(
      d.profileName==='downtown'?srand(20,58):d.profileName==='commercial'?srand(12,34):
      d.profileName==='lodging'?srand(9,22):d.profileName==='port'?srand(7,15):
      srand(8,20)+d.pop/14,6,62)*d.height);
    const mi=matFor(d);
    if(!lists.has(mi))lists.set(mi,[]);
    lists.get(mi).push({x:c.x,y:h/2+.15,z:c.z,sx:w,sy:h,sz:dep,
      color:[0xffffff,0xf2e8d8,0xdfe8ee,0xe8d8c8,0xd8e2d8][Math.floor(srand(5))]});
    roofs.push({x:c.x,y:h+.38,z:c.z,sx:w+.6,sy:.5,sz:dep+.6});
    if((d.profileName==='downtown'||d.profileName==='commercial'||d.profileName==='lodging')&&srand()<.55){
      const word=schoice(d.profile.pool);
      if(!signs.has(word))signs.set(word,[]);
      signs.get(word).push({x:c.x,y:Math.min(h-1.4,srand(4.5,8)),z:c.z+dep/2+.12,rotY:0,sx:Math.min(9,w*.7),sy:2.2});
      if(srand()<.6)awnings.push({x:c.x,y:3.9,z:c.z+dep/2+1.0,sx:w*.8,sy:.16,sz:2.0,
        color:schoice([0xb7372e,0x176b87,0xd98a25,0x2e7d52,0x68418f])});
    }
    colliders.push(rect);placedRects.push(rect);placed++;
  }
  const buildInst=(list,mat,geo=new THREE.BoxGeometry(1,1,1))=>{
    if(!list.length)return;
    const mesh=new THREE.InstancedMesh(geo,mat,list.length);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),
      v=new THREE.Vector3(),sc=new THREE.Vector3(),col=new THREE.Color();
    list.forEach((t,i)=>{
      e.set(0,t.rotY||0,0);q.setFromEuler(e);
      m4.compose(v.set(t.x,t.y,t.z),q,sc.set(t.sx,t.sy,t.sz));mesh.setMatrixAt(i,m4);
      if(t.color!==undefined)mesh.setColorAt(i,col.setHex(t.color));
    });
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.receiveShadow=true;scene.add(mesh);
  };
  for(const [mi,list] of lists)buildInst(list,buildingMats[mi]);
  buildInst(roofs,roofMat);
  buildInst(awnings,stdMat(0xffffff,.8));
  for(const [word,list] of signs)buildInst(list,signMatByWord[word],planeGeo(1,1));
  cityStats.infillBuildings=placed;
  cityStats.buildings+=placed;
}

// v56 covered shopping arcades (shotengai): arched translucent roof, entrance
// gates, hanging banners/lanterns, and per-shop street detail (crates of
// produce, menu boards, noren, price posters, shopkeepers) on both sides.
// Everything instanced except roofs/gates/clerks, so it stays light.
{
  // ARCADES defined with LANDMARKS (v68: spans avoid elevated rail)
  const words=['たこ焼き','八百屋','精肉','鮮魚','惣菜','パン屋','薬局','古着','雑貨','花屋','文具','弁当','ラーメン','寿司','焼鳥','酒屋','米屋','金物','美容室','クリーニング'];
  const lists={crate:[],board:[],noren:[],poster:[],lantern:[],banner:new Map(),hang:new Map()};
  const pushMap=(map,key,t)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(t);};
  const roofMat=new THREE.MeshPhysicalMaterial({color:0xf2e3c2,roughness:.32,metalness:.05,transparent:true,opacity:.62,side:THREE.DoubleSide,envMapIntensity:.7,depthWrite:false});
  const ribMat=stdMat(0x37474f,.5,.55);
    const clearOfEntrances=(x,z)=>{
    for(const shop of shops)if(shop.returnPos&&Math.hypot(x-shop.returnPos.x,z-shop.returnPos.z)<7)return false;
    for(const st of railStations)if(Math.hypot(x-st.entrance.x,z-st.entrance.z)<7)return false;
    return true;
  };
  let wi=0;
  for(const arc of ARCADES){
    const len=arc.to-arc.from,mid=(arc.from+arc.to)/2;
    const cx=arc.vertical?arc.road:mid,cz=arc.vertical?mid:arc.road;
    // tiled pedestrian floor over the carriageway
    const floor=box(arc.vertical?30:len,.10,arc.vertical?len:30,
      stdMat(0xc9b896,.92),cx,.16,cz,scene,false);
    floor.receiveShadow=true;
    // arched roof: cross-section arc extruded along the street
    const arcPts=[];const W=15.2,peak=9.6,edge=6.9; // v68: roof edge inside shopfront faces (was piercing buildings)
    for(let i=0;i<=10;i++){const t=i/10,off=lerp(-W,W,t);
      arcPts.push([off,edge+(peak-edge)*Math.cos((t-.5)*Math.PI)]);}
    const pos=[],idx=[];
    for(const end of[arc.from,arc.to])for(const [off,y] of arcPts)
      pos.push(arc.vertical?arc.road+off:end,y,arc.vertical?end:arc.road+off);
    for(let i=0;i<10;i++)idx.push(i,i+11,i+1, i+11,i+12,i+1);
    const roofGeo=new THREE.BufferGeometry();
    roofGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));
    roofGeo.setIndex(idx);roofGeo.computeVertexNormals();
    const roof=new THREE.Mesh(roofGeo,roofMat);scene.add(roof);markShootable(roof,'structure');
    // ribs + entrance gates with the arcade name
    for(let p=arc.from;p<=arc.to;p+=11){
      for(let i=0;i<10;i++){
        const [o1,y1]=arcPts[i],[o2,y2]=arcPts[i+1];
        const a=arc.vertical?[arc.road+o1,p]:[p,arc.road+o1];
        const b=arc.vertical?[arc.road+o2,p]:[p,arc.road+o2];
        const segLen=Math.hypot(b[0]-a[0],b[1]-a[1],y2-y1);
        const rib=box(segLen,.16,.16,ribMat,(a[0]+b[0])/2,(y1+y2)/2,(a[1]+b[1])/2,scene,false);
        rib.rotation.y=-Math.atan2(b[1]-a[1],b[0]-a[0]);
        rib.rotation.z=Math.atan2(y2-y1,Math.hypot(b[0]-a[0],b[1]-a[1]))*(arc.vertical?1:1);
      }
    }
    for(const end of[arc.from,arc.to]){
      for(const side of[-1,1]){
        const gx=arc.vertical?arc.road+side*15.9:end,gz=arc.vertical?end:arc.road+side*15.9;
        cyl(.34,.42,8.6,ribMat,gx,4.3,gz,scene,10);
        colliders.push({minX:gx-.45,maxX:gx+.45,minZ:gz-.45,maxZ:gz+.45});
      }
      const gate=new THREE.Mesh(planeGeo(16,2.2),
        signMatFor(arc.name,'#8a1f2d','double raw'));
      gate.position.set(arc.vertical?arc.road:end,7.6,arc.vertical?end:arc.road);
      if(arc.vertical)gate.rotation.y=Math.PI/2;
      scene.add(gate);markShootable(gate,'structure');
    }
    // per-shop street detail on both sidewalks
    for(const side of[-1,1])for(let p=arc.from+5;p<arc.to-3;p+=9){
      const word=words[wi++%words.length];
      const face=arc.road+side*15.6; // just in front of the shopfronts
      const x=arc.vertical?face:p,z=arc.vertical?p:face;
      if(!clearOfEntrances(x,z))continue;
      const rotY=arc.vertical?(side>0?-Math.PI/2:Math.PI/2):(side>0?Math.PI:0);
      // hanging sign + noren + price poster
      pushMap(lists.hang,word,{x,z:x===undefined?0:z,y:4.9,rotY,sx:2.0,sy:2.0});
      lists.hang.get(word).at(-1).z=z;
      for(let k=-1;k<=1;k++){
        const off=k*1.15;
        lists.noren.push({x:arc.vertical?x-side*.4:x+off,y:3.35,z:arc.vertical?z+off:z-side*.4,rotY,sx:1.05,sy:1.15,
          color:[0xb7372e,0x176b87,0x2e7d52,0x37474f,0xd98a25][wi%5]});
      }
      lists.poster.push({x:arc.vertical?x-side*.25:x+2.6,y:2.2,z:arc.vertical?z+2.6:z-side*.25,rotY,sx:1.15,sy:1.5});
      // crates of produce / goods stacked outside, menu board at the kerb
      const crateCol=productColors[wi%12];
      for(let lvl=0;lvl<2;lvl++)
        lists.crate.push({x:arc.vertical?x-side*.8:x-2.4,y:.24+lvl*.47,z:arc.vertical?z-2.4:z-side*.8,
          sx:.86,sy:.45,sz:.86,color:lvl?productColors[(wi+3)%12]:crateCol});
      lists.crate.push({x:arc.vertical?x-side*.8:x-1.45,y:.24,z:arc.vertical?z-1.45:z-side*.8,
        sx:.86,sy:.45,sz:.86,color:productColors[(wi+6)%12]});
      lists.board.push({x:arc.vertical?x-side*1.0:x+2.2,y:.62,z:arc.vertical?z+2.2:z-side*1.0,rotY,sx:.95,sy:1.25}); // v64: by the shopfront
      if(wi%2===0)lists.lantern.push({x:arc.vertical?arc.road+side*7.5:p,y:6.1,z:arc.vertical?p:arc.road+side*7.5,sx:.72,sy:.9,sz:.72});
    }
    // banners across the roof + two shopkeepers per arcade
    for(let p=arc.from+14;p<arc.to;p+=22)
      pushMap(lists.banner,words[wi++%words.length],
        {x:arc.vertical?arc.road:p,y:6.9,z:arc.vertical?p:arc.road,rotY:arc.vertical?Math.PI/2:0,sx:2.4,sy:3.2});
    for(const [side,p] of [[-1,arc.from+len*.35],[1,arc.from+len*.68]]){
      const face=arc.road+side*14.6;
      const x=arc.vertical?face:p,z=arc.vertical?p:face;
      if(!clearOfEntrances(x,z))continue;
      const rig=makeHuman({height:rand(1.60,1.78),build:rand(.92,1.08),female:Math.random()<.45,style:'shirt',cap:true,
        top:smat([0xb7372e,0x176b87,0x2e7d52][wi%3],.92),bottom:denimMats[1]});
      rig.group.position.set(x,0,z);
      rig.group.rotation.y=arc.vertical?(side>0?-Math.PI/2:Math.PI/2):(side>0?Math.PI:0);
      scene.add(rig.group);rig.setDetail(true,true);rig.setCastShadow(true);
      const apron=box(.44,.62,.035,smat(0xf4f1e8,.94),0,.02,.215,rig.chest,false);apron.rotation.x=.04;
      poseHuman(rig,{phase:rand(10),speed:0,moving:0,idle:rand(10),aim:.12,crouch:0});
      registerVictim(rig,rig.group,'clerk');
    }
  }
  const buildA=(list,mat,geo=new THREE.BoxGeometry(1,1,1))=>{
    if(!list.length)return;
    const mesh=new THREE.InstancedMesh(geo,mat,list.length);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3(),col=new THREE.Color();
    list.forEach((t,i)=>{e.set(0,t.rotY||0,0);q.setFromEuler(e);
      m4.compose(v.set(t.x,t.y,t.z),q,sc.set(t.sx??1,t.sy??1,t.sz??1));mesh.setMatrixAt(i,m4);
      if(t.color!==undefined)mesh.setColorAt(i,col.setHex(t.color));});
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.receiveShadow=true;scene.add(mesh);
  };
  const planeGeoA=planeGeo(1,1);
  buildA(lists.crate,new THREE.MeshStandardMaterial({roughness:.82}));
  buildA(lists.board,stdMat(0x3a2e22,.85),planeGeoA);
  buildA(lists.noren,new THREE.MeshStandardMaterial({roughness:.95,side:THREE.DoubleSide}),planeGeoA);
  buildA(lists.poster,new THREE.MeshBasicMaterial({color:0xfff6d8,side:THREE.DoubleSide}),planeGeoA);
  buildA(lists.lantern,nightGlowMat(0xffb36b,.26,2.2),new THREE.SphereGeometry(.5,10,8));
  for(const [word,list] of lists.hang)buildA(list,signMatByWord[word],planeGeoA);
  for(const [word,list] of lists.banner)buildA(list,signMatByWord[word],planeGeoA);
  cityStats.arcades=ARCADES.length;
}

// Player's home: fictional 2-storey / 8-unit light-steel apartment,
// 1LDK (LDK about 10 tatami + 3-tatami western room, about 35 m2).
// No real building name or address is shown.
let ownCar=null;
const home={
  name:'かわぞえハイツ',unit:'201号室',
  exterior:new THREE.Vector3(-208,0,-222),
  entrance:new THREE.Vector3(-191.5,0,-222),
  parking:new THREE.Vector3(-188,0,-206),
  interior:new THREE.Vector3(2600,3,700),
  bounds:{hx:9.2,hz:7.2,height:3.1},
};
{
  const c=home.interior;
  // ---- Exterior apartment block ----
  const wallMat=smat(0xe3dccb,.88),trimMat=smat(0x8a7a68,.8),roofMatHome=smat(0x4d4a43,.85);
  const block=box(10,7.2,30,wallMat,-208,3.6,-222,scene,true);
  markShootable(block,'structure');
  box(11,.55,31,roofMatHome,-208,7.45,-222,scene,false);
  box(10.6,.35,30.6,trimMat,-208,3.62,-222,scene,false);
  colliders.push({minX:-213,maxX:-203,minZ:-237,maxZ:-207});
  // 4 units per floor: doors/windows on east corridor side, balconies west
  for(let floor=0;floor<2;floor++){
    const fy=floor*3.55;
    box(1.7,.22,30,smat(0xb8b0a0,.9),-202.2,fy+.12,-222,scene,false); // corridor slab
    box(.10,.95,30,steelMat,-201.45,fy+.72,-222,scene,false);        // corridor railing
    for(let unit=0;unit<4;unit++){
      const uz=-233.25+unit*7.5;
      const door=box(.16,2.15,1.05,smat(floor===1&&unit===2?0x315a8c:0x6d5a48,.72),-202.92,fy+1.18,uz-1.7,scene,false);
      markShootable(door,'structure');
      box(.12,.55,.72,glassMat,-202.82,fy+1.72,uz+.55,scene,false);
      box(.12,1.25,2.2,glassMat,-202.82,fy+1.75,uz+1.85,scene,false);
      // balcony (west), sliding glass, railing, laundry and outdoor AC unit
      box(1.8,.20,5.6,smat(0xb8b0a0,.9),-213.8,fy+.12,uz,scene,false);
      box(.10,.95,5.6,steelMat,-214.65,fy+.72,uz,scene,false);
      box(.14,2.15,3.6,glassMat,-213.05,fy+1.35,uz,scene,false);
      box(.75,.68,.42,steelMat,-213.55,fy+.58,uz+2.25,scene,false);
      const laundry=box(.06,.78,1.15,smat(productColors[(floor*4+unit)%productColors.length],.94),-214.35,fy+1.85,uz-1.45,scene,false);
      laundry.rotation.x=.05;
      cyl(.025,.025,3.8,steelMat,-214.35,fy+2.32,uz,scene,6).rotation.x=Math.PI/2;
    }
  }
  // external stairs to 2F, entrance canopy, sign, mailboxes, meters
  for(let i=0;i<11;i++)box(2.2,.18,.78,smat(0xb8b0a0,.9),-200.6,.28+i*.325,-209.5-i*.72,scene,false);
  box(.10,.95,8.6,steelMat,-199.45,2.15,-213.2,scene,false).rotation.x=.42;
  box(3.6,.22,5.2,smat(0x315a8c,.68),-200.8,3.05,-222,scene,false);
  const homeSign=signPlane('かわぞえハイツ','#315a8c',7.5,1.55,-202.75,6.55,-222,Math.PI/2);
  markShootable(homeSign,'structure');
  for(let i=0;i<8;i++){
    box(.42,.52,.72,steelMat,-201.9,.75+(i%2)*.62,-229.5+Math.floor(i/2)*1.05,scene,false);
    box(.10,.30,.42,smat(0x263238,.6),-201.62,.78+(i%2)*.62,-229.5+Math.floor(i/2)*1.05,scene,false);
  }
  // parking space, bicycle rack, hedge/fence, garden and the player's car
  box(15,.12,11,smat(0x3a3f45,.92),-191,.06,-206,scene,false);
  for(let i=0;i<4;i++){
    box(.20,.045,8.6,smat(0xffffff,.8),-197+i*4.2,.14,-206,scene,false);
    box(4.0,.045,.20,smat(0xffffff,.8),-195+i*4.2,.14,-210.2,scene,false);
  }
  signPlane('駐車場','#263238',3.2,.85,-198.2,1.65,-211.2,Math.PI/2);
  ownCar=makeCar(-188,-206,Math.PI/2,{ai:false,color:0xd32f2f,type:'sports',own:true});ownCar.own=true; // v63: own car is the fastest sports car
  for(let i=0;i<5;i++){
    const rack=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,7,18,Math.PI),steelMat);
    rack.position.set(-199.5,.06,-235+i*1.05);rack.rotation.y=Math.PI/2;scene.add(rack);
  }
  for(let hz=-238;hz<=-206;hz+=4){
    const hedge=new THREE.Mesh(new THREE.IcosahedronGeometry(1.15,1),smat(0x3f7d3a,1));
    hedge.position.set(-216.5,.85,hz);hedge.scale.set(.85,.78,1.45);hedge.castShadow=true;scene.add(hedge);
  }
  box(.14,1.05,34,steelMat,-198.3,.55,-222,scene,false);
  const homeRing=new THREE.Mesh(new THREE.TorusGeometry(1.65,.07,8,28),new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.85}));
  homeRing.rotation.x=Math.PI/2;homeRing.position.set(home.entrance.x,.10,home.entrance.z);scene.add(homeRing);
  home.entryRing=homeRing;

  // ---- Interior 1LDK (floor y=3, second floor) ----
  const woodTex=canvasTex(256,256,(x,w,h)=>{
    x.fillStyle='#b98a5e';x.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=32){x.fillStyle=y%64?'#c29468':'#ad7f55';x.fillRect(0,y,w,30);
      x.fillStyle='rgba(70,42,22,.35)';x.fillRect(0,y+30,w,2);
      for(let i=0;i<18;i++){x.strokeStyle='rgba(90,55,28,.18)';x.beginPath();const yy=y+rand(4,27);x.moveTo(0,yy);x.bezierCurveTo(w*.3,yy+rand(-3,3),w*.7,yy+rand(-3,3),w,yy);x.stroke();}}
  },5,4);
  const floor=new THREE.Mesh(planeGeo(18.4,14.4),
    new THREE.MeshStandardMaterial({map:woodTex,roughness:.58,envMapIntensity:.28}));
  floor.rotation.x=-Math.PI/2;floor.position.set(c.x,c.y+.02,c.z);floor.receiveShadow=true;scene.add(floor);
  markShootable(floor,'shopFloor',{home:true});
  // balcony floor west of LDK
  const balc=new THREE.Mesh(planeGeo(2.2,7.2),smat(0xb8b0a0,.9));
  balc.rotation.x=-Math.PI/2;balc.position.set(c.x-10.3,c.y+.01,c.z+1);balc.receiveShadow=true;scene.add(balc);
  markShootable(balc,'shopFloor',{home:true});
  const wallMatIn=smat(0xf0e9da,.94);
  const H=(w,h,d,mat,x,y,z,shadow=false)=>{const m=box(w,h,d,mat,c.x+x,c.y+y,c.z+z,scene,shadow);markShootable(m,'shop',{home:true});return m;};
  const signH=(text,color,w,h,x,y,z,ry=0)=>signPlane(text,color,w,h,c.x+x,c.y+y,c.z+z,ry);
  // outer walls + ceiling
  H(18.4,3.1,.35,wallMatIn,0,1.55,-7.2);H(18.4,3.1,.35,wallMatIn,0,1.55,7.2);
  H(.35,3.1,14.4,wallMatIn,9.2,1.55,0);
  H(.35,3.1,4.2,wallMatIn,-9.2,1.55,-5.1);H(.35,3.1,3.0,wallMatIn,-9.2,1.55,5.7);
  H(18.4,.28,14.4,smat(0xf7f3e8,.96),0,3.22,0);
  for(const [lx,lz] of [[-4,2],[4,3],[-5,-4],[5,-4],[7,0]])
    H(1.9,.09,.62,basicMat(0xfff6d8),lx,3.02,lz);
  const homeLight=new THREE.PointLight(0xfff1cf,42,24,1.65);homeLight.position.set(c.x-2,c.y+2.7,c.z+1);scene.add(homeLight);
  const homeLight2=new THREE.PointLight(0xffffff,18,16,1.8);homeLight2.position.set(c.x+6,c.y+2.6,c.z-3);scene.add(homeLight2);
  // partitions with door gaps:
  // western room NW | wash/bath NE | kitchen SE | LDK centre-west/south
  H(.28,3.1,5.2,wallMatIn,-1.2,1.55,-4.6);          // western room east wall (gap z -2..0)
  H(8.0,3.1,.28,wallMatIn,-5.2,1.55,-1.9);          // western room south wall
  H(.28,3.1,4.6,wallMatIn,2.4,1.55,-4.9);           // wash/bath west wall (gap)
  H(6.8,3.1,.28,wallMatIn,5.8,1.55,-1.9);           // wash/bath south wall
  H(.28,3.1,3.4,wallMatIn,2.4,1.55,5.5);            // kitchen west partial wall
  // entrance (east): door, shoe storage, mirror, umbrella stand
  H(.18,2.25,1.15,smat(0x315a8c,.68),9.0,1.13,4.3);
  H(.85,2.25,2.5,smat(0x8a6a4a,.78),8.55,1.13,1.55);
  for(let i=0;i<4;i++)H(.88,.06,2.3,smat(0x6d5238,.8),8.55,.45+i*.52,1.55);
  for(let i=0;i<5;i++)H(.42,.16,.28,smat(productColors[i*2%productColors.length],.7),8.35,.22+(i%2)*.52,.75+Math.floor(i/2)*.72);
  H(.08,1.65,.72,steelMat,9.0,1.45,2.75);
  cyl(.20,.16,.62,smat(0x455a64,.6,.4),c.x+8.55,c.y+.31,c.z+5.65,scene,12);
  signH('玄関','#315a8c',1.5,.45,8.95,2.62,4.3,-Math.PI/2);
  const exitMat=new THREE.Mesh(planeGeo(2.3,1.5),basicMat(0x2e7d52));
  exitMat.rotation.x=-Math.PI/2;exitMat.position.set(c.x+7.7,c.y+.055,c.z+4.3);scene.add(exitMat);
  // washroom + bath + toilet (NE)
  H(2.5,.88,.72,smat(0xf4f1e8,.55),4.1,.44,-6.65);
  cyl(.34,.28,.20,smat(0xffffff,.35),c.x+4.1,c.y+.96,c.z-6.65,scene,16);
  H(1.15,1.25,.08,steelMat,4.1,1.85,-7.0);
  H(.95,1.05,.95,smat(0xe8e4da,.55),6.9,.53,-6.55);              // washer
  cyl(.34,.34,.08,smat(0x9fd8ef,.3),c.x+6.9,c.y+.62,c.z-6.05,scene,18).rotation.x=Math.PI/2;
  H(2.7,.78,1.55,smat(0xeaf4f8,.38),7.55,.39,-3.55);            // bath tub
  H(2.35,.10,1.22,smat(0x9fd8ef,.18),7.55,.72,-3.55);
  cyl(.09,.11,.55,steelMat,c.x+8.55,c.y+1.75,c.z-4.45,scene,10);
  H(.55,.75,.72,smat(0xffffff,.45),3.45,.38,-3.4);               // toilet
  H(.55,.72,.22,smat(0xf4f1e8,.5),3.45,.95,-3.78);
  signH('洗面・浴室','#176b87',2.4,.5,5.8,2.62,-2.08,Math.PI);
  // kitchen (SE): counters, sink, stove, fridge, microwave, dining set
  H(5.8,.92,.95,smat(0xe8e4da,.55),6.1,.46,6.55);
  H(5.8,.10,1.05,smat(0x8a5a34,.62),6.1,.97,6.55);
  H(1.55,.16,.68,steelMat,4.7,1.02,6.55);
  for(const bx of[6.55,7.35])for(const bz of[6.32,6.78])cyl(.17,.17,.045,darkMat,c.x+bx,c.y+1.05,c.z+bz,scene,14);
  H(1.05,1.95,.92,smat(0xdfe7ec,.42,.3),8.45,.98,6.45);
  H(.92,.55,.68,smat(0x263238,.5),7.9,1.72,6.55);
  for(let i=0;i<5;i++)H(.34,.48,.30,smat(productColors[i*3%productColors.length],.68),3.65+i*.48,1.28,6.75);
  tableSet({color:0x315a8c},new THREE.Vector3(c.x,c.y,c.z),4.6,3.9,4).position.y=c.y;
  signH('キッチン','#ef6c00',2.2,.5,6.1,2.62,7.0,Math.PI);
  // LDK (about 10 tatami): sofa, TV, low table, rug, curtains, AC, shelves
  const rug=new THREE.Mesh(planeGeo(6.4,4.6),smat(0x7a8794,.98));
  rug.rotation.x=-Math.PI/2;rug.position.set(c.x-3.8,c.y+.045,c.z+2.4);rug.receiveShadow=true;scene.add(rug);
  H(3.9,.62,1.15,smat(0x315a8c,.94),-3.8,.42,5.15,true);
  H(3.9,1.05,.32,smat(0x2b4d78,.94),-3.8,.92,5.72);
  for(const px of[-5.55,-2.05])H(.42,.78,1.15,smat(0x2b4d78,.94),px,.55,5.15);
  for(const px of[-4.75,-2.85])H(1.55,.18,.92,smat(0x3d6aa0,.96),px,.78,5.05);
  H(2.5,.42,.95,smat(0x6d5238,.72),-3.8,.25,2.45);
  H(3.6,.62,.55,smat(0x4d3825,.72),-3.8,.31,-.75);
  H(3.15,1.82,.14,smat(0x14181f,.35,.35),-3.8,1.58,-1.08);
  const tvScreen=new THREE.Mesh(planeGeo(2.9,1.58),basicMat(0x315a8c));
  tvScreen.position.set(c.x-3.8,c.y+1.58,c.z-.99);scene.add(tvScreen);
  signH('なにわニュース','#ffffff',2.5,.55,-3.8,1.58,-.97,0);
  H(2.15,.48,.34,smat(0xf4f1e8,.55),-6.9,2.72,2.2);             // air conditioner
  for(let i=0;i<5;i++)H(1.95,.045,.36,smat(0xb8c2c9,.6),-6.9,2.52+i*.10,2.2);
  H(1.35,2.05,.42,smat(0x8a6a4a,.78),.65,1.03,6.75);            // shelf
  for(let r=0;r<4;r++)for(let i=0;i<4;i++)
    H(.22,.42,.28,smat(productColors[(i+r*2)%productColors.length],.75),.22+i*.30,.38+r*.48,6.72);
  // sliding glass to balcony + curtains
  const slide=new THREE.Mesh(planeGeo(5.6,2.35),glassMat);
  slide.position.set(c.x-9.15,c.y+1.25,c.z+1);slide.rotation.y=Math.PI/2;scene.add(slide);
  markShootable(slide,'glass',{home:true});
  for(const pz of[-1.65,3.65])H(.16,2.55,.85,smat(0xd8d5cc,.96),-8.95,1.32,pz);
  // balcony: railing, laundry, plants, outdoor AC unit
  H(.10,1.02,7.2,steelMat,-11.35,.55,1);
  H(2.2,.10,.12,steelMat,-10.3,1.08,-2.55);H(2.2,.10,.12,steelMat,-10.3,1.08,4.55);
  cyl(.025,.025,5.6,steelMat,c.x-10.75,c.y+2.15,c.z+1,scene,6).rotation.x=Math.PI/2;
  for(let i=0;i<4;i++){
    const cloth=H(.06,.92,.95,smat(productColors[i*3%productColors.length],.96),-10.75,1.62,-.9+i*1.25);
    cloth.rotation.x=.04;
  }
  H(.85,.72,.48,steelMat,-10.55,.40,4.0);
  for(const pz of[-1.9,3.2]){
    cyl(.28,.22,.42,smat(0xb87333,.85),c.x-10.75,c.y+.21,c.z+pz,scene,12);
    const plant=new THREE.Mesh(new THREE.IcosahedronGeometry(.42,1),smat(0x3f7d3a,1));
    plant.position.set(c.x-10.75,c.y+.72,c.z+pz);scene.add(plant);
  }
  signH('LDK 約10畳','#315a8c',2.6,.52,-3.8,2.78,7.0,Math.PI);
  // western room (about 3 tatami): bed, desk, closet, AC
  H(2.15,.52,3.35,smat(0x8a6a4a,.78),-7.65,.30,-5.15,true);
  H(1.95,.28,3.1,smat(0xf4f1e8,.96),-7.65,.68,-5.15);
  H(1.95,.16,1.85,smat(0x315a8c,.96),-7.65,.86,-4.55);
  H(1.25,.18,.62,smat(0xffffff,.96),-7.65,.90,-6.35);
  H(2.25,.10,1.05,smat(0x6d5238,.72),-3.1,.76,-6.45);
  for(const px of[-4.05,-2.15])H(.10,.72,.85,smat(0x4d3825,.8),px,.38,-6.45);
  H(.78,.48,.06,smat(0x9fd8ef,.3),-3.1,1.18,-6.82);
  H(2.9,2.35,.62,smat(0xd8c8ae,.85),-5.2,1.18,-2.35);           // closet
  for(let i=0;i<3;i++)H(.06,2.15,.66,smat(0x8a6a4a,.8),-6.15+i*.95,1.18,-2.35);
  H(1.85,.44,.32,smat(0xf4f1e8,.55),-7.8,2.68,-4.2);            // AC
  signH('洋室 約3畳','#68418f',2.2,.48,-5.2,2.78,-2.05,0);
  // Extra lived-in detail (kept low-poly): tiles, towels, clock, photos, lamp.
  for(let i=0;i<8;i++)H(.62,.62,.04,smat(i%2?0xd9e6e2:0xbcd2d8,.42),3.55+i*.68,1.55,7.0);
  for(let i=0;i<4;i++){H(.16,.52,.05,smat(productColors[i*2%productColors.length],.96),3.0+i*.38,1.45,-2.02);}
  cyl(.42,.42,.06,smat(0xffffff,.5),c.x-.4,c.y+2.35,c.z+7.02,scene,24).rotation.x=Math.PI/2;
  for(let i=0;i<3;i++){H(.72,.92,.05,smat(0x4d3825,.7),-1.6+i*1.05,1.85,7.02);H(.58,.78,.06,smat(productColors[i*3%productColors.length],.8),-1.6+i*1.05,1.85,7.0);}
  cyl(.16,.22,.52,smat(0x315a8c,.6),c.x-4.15,c.y+1.02,c.z-6.45,scene,12);
  const lampShade=cyl(.30,.38,.42,basicMat(0xfff0bd),c.x-4.15,c.y+1.48,c.z-6.45,scene,14);
  H(2.6,.05,1.9,smat(0x8a6a9a,.98),-5.4,.055,-4.8);
  H(1.7,.08,.75,smat(0x2e7d52,.9),7.7,.045,4.3); // entrance mat
  for(let i=0;i<4;i++)H(.34,.20,.26,smat(productColors[(i+2)%productColors.length],.75),5.2+i*.48,1.16,6.18);
  // Doors for every room: hinged panels that open as the player approaches.
  home.doors=[];
  const doorMat=smat(0x9a7a58,.72),doorMatBlue=smat(0x315a8c,.62);
  const addDoor=(name,hx,hz,width,axis,mat=doorMat,openDir=1)=>{
    const pivot=new THREE.Group();pivot.position.set(c.x+hx,c.y,c.z+hz);scene.add(pivot);
    const panel=axis==='z'?box(.07,2.08,width,mat,0,1.06,width/2,pivot,false):box(width,2.08,.07,mat,width/2,1.06,0,pivot,false);
    markShootable(panel,'shop',{home:true});
    const knob=new THREE.Mesh(new THREE.SphereGeometry(.045,10,8),steelMat);
    knob.position.set(axis==='z'?.075:width-.14,1.02,axis==='z'?width-.14:.075);pivot.add(knob);
    const inset=axis==='z'?box(.085,1.45,width*.62,smat(0xb08d68,.78),0,1.12,width/2,pivot,false):box(width*.62,1.45,.085,smat(0xb08d68,.78),width/2,1.12,0,pivot,false);
    home.doors.push({name,pivot,axis,openDir,open:0,world:new THREE.Vector3(c.x+hx+(axis==='x'?width/2:0),c.y+1,c.z+hz+(axis==='z'?width/2:0))});
    return pivot;
  };
  addDoor('玄関',8.96,3.72,1.16,'z',doorMatBlue,-1);
  addDoor('洋室',-1.2,-2.0,1.05,'z',doorMat,1);
  addDoor('洗面・浴室',2.4,-2.62,.92,'z',doorMat,-1);
  addDoor('キッチン',2.4,3.82,1.0,'x',doorMat,1);
  addDoor('トイレ',2.72,-2.62,.72,'x',doorMat,-1);
  home.points={
    exit:new THREE.Vector3(c.x+7.7,c.y,c.z+4.3),
    bed:new THREE.Vector3(c.x-6.2,c.y,c.z-5.0),
    closet:new THREE.Vector3(c.x-5.2,c.y,c.z-3.55),
    kitchen:new THREE.Vector3(c.x+5.6,c.y,c.z+5.15),
    bath:new THREE.Vector3(c.x+5.2,c.y,c.z-4.6),
    desk:new THREE.Vector3(c.x-3.1,c.y,c.z-5.45),
    sofa:new THREE.Vector3(c.x-3.8,c.y,c.z+3.85),
    balcony:new THREE.Vector3(c.x-10.3,c.y,c.z+1),
  };
  home.startPos=new THREE.Vector3(c.x+6.7,c.y,c.z+3.4);
}
const outfitPalettes=[
  {name:'青ジャケット',top:clothes[0],bottom:denimMats[1]},
  {name:'赤シャツ',top:clothes[1],bottom:denimMats[0]},
  {name:'緑コーデ',top:clothes[2],bottom:denimMats[3]},
  {name:'黄シャツ',top:clothes[3],bottom:denimMats[2]},
  {name:'紫ジャケット',top:clothes[4],bottom:denimMats[1]},
  {name:'白シャツ',top:clothes[5],bottom:denimMats[0]},
  {name:'黒コーデ',top:clothes[6],bottom:denimMats[3]},
  {name:'橙シャツ',top:clothes[7],bottom:denimMats[2]},
  {name:'バス運転手の制服',top:stdMat(0x1d3557,.9),bottom:stdMat(0x232a33,.92)}, // v78
];
let currentTopMat=clothes[0],currentBottomMat=denimMats[1];
function changeOutfit(){
  player.outfitIndex=(player.outfitIndex+1)%outfitPalettes.length;
  const outfit=outfitPalettes[player.outfitIndex];
  playerAvatar.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(mesh.material===currentTopMat)mesh.material=outfit.top;
    else if(mesh.material===currentBottomMat)mesh.material=outfit.bottom;
  });
  currentTopMat=outfit.top;currentBottomMat=outfit.bottom;
  message(`着替えた：${outfit.name}`,2.2);beep(760,.10,'sine',.055);setTimeout(()=>beep(1020,.10,'sine',.045),100);
  saveProgress();
}

// Osaka street-food stalls: noren, lanterns, a steaming griddle and a cook.
// They are a quick street-side recovery stop between shops and vending machines.
const foodStalls=[];
{
  const stallDefs=[
    {name:'たこ焼き屋台',food:'たこ焼き8個',x:16.8,z:68,color:0xc62828,price:600},
    {name:'お好み焼き屋台',food:'豚玉お好み焼き',x:-16.8,z:-68,color:0xef6c00,price:800},
    {name:'串カツ屋台',food:'串カツ5本',x:106.8,z:68,color:0x6d4c41,price:700},
    {name:'焼きそば屋台',food:'ソース焼きそば',x:-106.8,z:68,color:0x2e7d52,price:650},
    {name:'たこ焼き屋台',food:'ねぎたこ焼き',x:196.8,z:-68,color:0xad1457,price:650},
    {name:'お好み焼き屋台',food:'海鮮お好み焼き',x:-196.8,z:132,color:0x1565c0,price:900},
  ];
  const woodMat=stdMat(0x7a5636,.88);
  const darkWoodMat=stdMat(0x4d3825,.92);
  const griddleMat=stdMat(0x25282c,.42,.72);
  const foodMat=stdMat(0xc98a4b,.72);
  const sauceMat=stdMat(0x5d2d1d,.38);
  for(const [i,def] of stallDefs.entries()){
    const side=def.x>0?1:-1; // front faces the road
    const g=new THREE.Group();g.position.set(def.x,0,def.z);g.rotation.y=side>0?-Math.PI/2:Math.PI/2;scene.add(g);
    const clothMat=new THREE.MeshStandardMaterial({color:def.color,roughness:.86,side:THREE.DoubleSide});
    box(5.8,.18,2.5,darkWoodMat,0,.10,0,g); // low platform
    markShootable(box(5.6,1.02,.82,woodMat,0,.62,.58,g),'shop',{decalParent:g}); // counter
    box(5.75,.10,1.02,darkWoodMat,0,1.18,.58,g);
    box(3.7,.10,1.05,griddleMat,-.55,1.28,.58,g,false); // hot plate
    for(let r=0;r<3;r++)for(let c=0;c<8;c++){
      const ball=new THREE.Mesh(new THREE.SphereGeometry(.105,9,7),c%3?sauceMat:foodMat);
      ball.position.set(-2.05+c*.43,1.40,.30+r*.28);ball.castShadow=true;g.add(ball);
    }
    for(const px of[-2.72,2.72])for(const pz of[-.95,1.02])cyl(.055,.07,2.85,darkWoodMat,px,1.43,pz,g,8);
    const roof=box(6.25,.16,2.95,clothMat,0,2.92,0,g);roof.rotation.x=.07;markShootable(roof,'shop',{decalParent:g});
    box(6.0,.52,.08,clothMat,0,2.58,1.34,g,false); // front valance
    for(let n=0;n<5;n++){ // split noren curtain, gently uneven hems
      const noren=box(1.02,.78+((n+i)%3)*.07,.035,clothMat,-2.2+n*1.1,2.02,1.28,g,false);
      noren.rotation.x=.025*Math.sin(i+n);
    }
    const sign=new THREE.Mesh(planeGeo(3.6,.85),new THREE.MeshBasicMaterial({map:signTexture(def.name.replace('屋台',''),'#'+def.color.toString(16).padStart(6,'0')),toneMapped:false}));
    sign.position.set(0,3.28,1.18);g.add(sign);
    const lanternMat=new THREE.MeshStandardMaterial({color:0xffd9a0,emissive:0xff9d45,emissiveIntensity:.35,roughness:.65});
    for(const lx of[-2.45,0,2.45]){
      cyl(.018,.018,.42,darkMat,lx,2.72,1.38,g,6);
      const lantern=new THREE.Mesh(new THREE.SphereGeometry(.24,12,9),lanternMat);
      lantern.scale.y=1.22;lantern.position.set(lx,2.38,1.38);lantern.castShadow=true;g.add(lantern);
    }
    // stools, crates and a sauce pot make the pitch read as a working stall.
    for(const sx of[-1.9,0,1.9]){cyl(.34,.38,.12,woodMat,sx,.52,1.72,g,12);cyl(.07,.09,.48,steelMat,sx,.25,1.72,g,8);}
    box(.78,.58,.62,woodMat,2.35,.48,-.58,g);box(.68,.48,.55,darkWoodMat,2.32,1.02,-.58,g);
    cyl(.34,.38,.42,steelMat,1.75,1.48,.58,g,14);
    const vendorRig=makeHuman({height:1.69,build:1.03,style:'shirt',cap:true,
      top:new THREE.MeshStandardMaterial({color:def.color,roughness:.92}),bottom:denimMats[1]});
    vendorRig.group.position.set(.25,0,-.48);vendorRig.group.rotation.y=0;g.add(vendorRig.group);
    vendorRig.setDetail(true,true);
    poseHuman(vendorRig,{phase:0,speed:0,moving:0,idle:i*1.31,aim:.12});
    colliders.push({minX:def.x-1.05,maxX:def.x+1.05,minZ:def.z-3.05,maxZ:def.z+3.05});
    const stallObj={...def,group:g,pos:new THREE.Vector3(def.x-side*2.15,0,def.z),steamPos:new THREE.Vector3(def.x-side*.58,1.48,def.z-.55),vendorRig,lanternMat,cool:0,seed:i*1.73};stallObj.vendorVictim=registerVictim(vendorRig,vendorRig.group,'vendor');foodStalls.push(stallObj);
  }
}
function nearestFoodStall(maxDist=3.8){
  let best=null,bd=maxDist;
  for(const stall of foodStalls){const d=Math.hypot(player.pos.x-stall.pos.x,player.pos.z-stall.pos.z);if(d<bd){bd=d;best=stall;}}
  return best;
}
function updateFoodStalls(dt,now){
  const night=worldState.hour<6.2||worldState.hour>17.4;
  for(const stall of foodStalls){
    const d2=stall.group.position.distanceToSquared(player.pos);
    stall.group.visible=d2<57600;
    if(!stall.group.visible)continue;
    stall.lanternMat.emissiveIntensity=lerp(stall.lanternMat.emissiveIntensity,night?1.65:.32,1-Math.exp(-3*dt));
    // Cook works the griddle: right hand circles, left hand steadies a tray.
    const vv=stall.vendorVictim;
    if(vv&&vv.dead)poseHuman(stall.vendorRig,{phase:0,speed:0,moving:0,fall:vv.fall,idle:0});
    else poseHuman(stall.vendorRig,{phase:0,speed:0,moving:0,idle:now+stall.seed,aim:.10,crouch:vv&&vv.crouch>0?.72:0,handsUp:vv&&vv.panic>0?1:0,lookYaw:clamp(Math.sin(now*.35+stall.seed)*.18,-.25,.25),lookPitch:.22});
    if(!(vv&&vv.dead)){ // a downed vendor stays down, no griddle work
      const stir=now*3.1+stall.seed;
      stall.vendorRig.shoulderR.rotation.set(-.88+Math.sin(stir)*.13,-.10,.18+Math.cos(stir)*.10);
      stall.vendorRig.elbowR.rotation.set(-.58+Math.cos(stir)*.16,0,.08);
      stall.vendorRig.shoulderL.rotation.set(-.62,.08,-.22);
      stall.vendorRig.elbowL.rotation.set(-.72,0,-.06);
    }
    if(started&&d2<2025&&Math.random()<dt*2.6)
      puff(stall.steamPos.clone().add(new THREE.Vector3(rand(-.35,.35),rand(0,.18),rand(-.9,.9))),0xf2f5f2,1,.42);
  }
}

// Missions: sequential objectives with markers and cash rewards
const missionMarker=new THREE.Group();scene.add(missionMarker);
{
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.7,1.7,15,24,1,true),new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.16,side:THREE.DoubleSide,depthWrite:false}));
  beam.position.y=7.5;missionMarker.add(beam);missionMarker.userData.beam=beam;
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.5,.13,8,36),basicMat(0xffd23f));
  ring.rotation.x=Math.PI/2;ring.position.y=.18;missionMarker.add(ring);
}
const missionDefs=[
  {kind:'delivery',title:'家の駐車スペースへ出る',target:new THREE.Vector3(-188,0,-212),reward:2500},
  {kind:'shop',title:'近くのコンビニで買い物する',target:new THREE.Vector3(-166.2,0,-240),reward:3500,shop:true},
  {kind:'drift',title:'ドリフトを3回決める（車で）',target:new THREE.Vector3(-180,0,-180),reward:7000,need:3,needCar:true},
  {kind:'destruction',title:'破壊チャレンジ：箱・ドラム缶を5個壊す',target:new THREE.Vector3(-90,0,-180),reward:8000,need:5},
  {kind:'fight',title:'格闘チャレンジ：近接攻撃を3回当てる',target:new THREE.Vector3(-90,0,-90),reward:7000,need:3},
  {kind:'collect',title:'近くの配達バッグを3つ集める',targets:[new THREE.Vector3(-180,0,-180),new THREE.Vector3(-90,0,-180),new THREE.Vector3(-90,0,-90)],reward:8000},
  {kind:'race',title:'商店街まで短距離レース（車で）',target:new THREE.Vector3(-90,0,-90),reward:9000,needCar:true,timeLimit:55},
  {kind:'photo',title:'川沿いで写真スポットに立つ',target:new THREE.Vector3(-180,0,-338),reward:5000,hold:2},
  {kind:'escape',title:'手配を振り切る',target:new THREE.Vector3(-360,0,360),reward:10000},
  {kind:'photo',title:'みなみ展望塔の前で写真スポットに立つ',target:new THREE.Vector3(45,0,205),reward:4500,hold:3},
  {kind:'race',title:'チェックポイントへ急げ（車で）',target:new THREE.Vector3(-270,0,-180),reward:12000,needCar:true,timeLimit:75},
  {kind:'highway',title:'都心環状高速の南入口へ行く',target:new THREE.Vector3(90,0,242),reward:5000},
  {kind:'train',title:'駅から電車に乗る',target:new THREE.Vector3(0,0,-118),reward:6000},
  {kind:'escape',title:'手配を振り切る',target:new THREE.Vector3(-360,0,360),reward:10000},
  {kind:'delivery',title:'淀川の橋を渡って北へ',target:new THREE.Vector3(90,0,-405),reward:7000},
  {kind:'delivery',title:'大阪湾の港へ荷物を届ける',target:new THREE.Vector3(-360,0,-18),reward:8000},
  {kind:'photo',title:'大和川沿いで写真スポットに立つ',target:new THREE.Vector3(180,0,360),reward:5000,hold:3},
  {kind:'train',title:'地下鉄に乗って移動する',target:new THREE.Vector3(38,0,60),reward:6500},
  {kind:'photo',title:'なにわ城公園で写真スポットに立つ',target:new THREE.Vector3(225,0,-82),reward:6500,hold:3},
  {kind:'photo',title:'ムービーパークのゲートで写真スポットに立つ',target:new THREE.Vector3(-280,0,45),reward:6800,hold:3},
  {kind:'delivery',title:'駅前へ荷物を届ける',target:new THREE.Vector3(24,0,-118),reward:5500},
  {kind:'race',title:'外環状高速を走り抜ける（車で）',target:new THREE.Vector3(398,EXP_H,60),reward:15000,needCar:true,timeLimit:95},
  {kind:'photo',title:'大阪湾を見渡す場所で立つ',target:new THREE.Vector3(-372,0,-54),reward:6000,hold:3},
  {kind:'delivery',title:'東部運河の橋を渡って配達する',target:new THREE.Vector3(360,0,90),reward:7500},
  {kind:'collect',title:'駅前の配達バッグを3つ集める',targets:[new THREE.Vector3(24,0,-118),new THREE.Vector3(-24,0,118),new THREE.Vector3(118,0,24)],reward:8500},
  {kind:'delivery',title:'商店街の店先へ荷物を届ける',target:new THREE.Vector3(-90,0,0),reward:5200},
  {kind:'photo',title:'環状線の高架が見える場所で立つ',target:new THREE.Vector3(118,0,-24),reward:5600,hold:3},
  {kind:'delivery',title:'南港方面の倉庫へ荷物を届ける',target:new THREE.Vector3(-270,0,270),reward:6800},
  {kind:'photo',title:'北東の市街を見渡す場所で立つ',target:new THREE.Vector3(270,0,-270),reward:5800,hold:3},
  {kind:'delivery',title:'淀川北岸へ荷物を届ける',target:new THREE.Vector3(-180,0,-405),reward:8200},
  {kind:'collect',title:'港・駅・商店街の配達バッグを集める',targets:[new THREE.Vector3(-360,0,90),new THREE.Vector3(118,0,-24),new THREE.Vector3(-90,0,0)],reward:9500},
  {kind:'race',title:'都心環状高速の東側へ急げ（車で）',target:new THREE.Vector3(158,EXP_H,0),reward:14000,needCar:true,timeLimit:80},
  {kind:'photo',title:'大和川の橋の上で写真スポットに立つ',target:new THREE.Vector3(0,0,398),reward:6200,hold:3},
  {kind:'delivery',title:'湾岸の倉庫から商店街へ配達する',target:new THREE.Vector3(-90,0,90),reward:7600},
  {kind:'collect',title:'川沿いの配達バッグを3つ集める',targets:[new THREE.Vector3(90,0,-360),new THREE.Vector3(270,0,360),new THREE.Vector3(360,0,-90)],reward:9800},
  {kind:'photo',title:'港のクレーンが見える場所で立つ',target:new THREE.Vector3(-360,0,180),reward:6400,hold:3},
  {kind:'delivery',title:'運河沿いの倉庫へ荷物を届ける',target:new THREE.Vector3(270,0,180),reward:7200},
  {kind:'collect',title:'駅・港・城公園の配達バッグを集める',targets:[new THREE.Vector3(24,0,-118),new THREE.Vector3(-360,0,90),new THREE.Vector3(225,0,-82)],reward:10200},
  {kind:'race',title:'湾岸通りを北へ急げ（車で）',target:new THREE.Vector3(-360,0,-270),reward:13500,needCar:true,timeLimit:85},
  {kind:'delivery',title:'東部市街の南へ荷物を届ける',target:new THREE.Vector3(360,0,270),reward:7800},
  {kind:'collect',title:'市街の配達バッグを3つ集める',targets:[new THREE.Vector3(-180,0,-90),new THREE.Vector3(90,0,180),new THREE.Vector3(270,0,-180)],reward:9600},
  {kind:'race',title:'淀川の橋を渡って北へ急げ（車で）',target:new THREE.Vector3(0,0,-405),reward:14500,needCar:true,timeLimit:90},
  {kind:'delivery',title:'大和川沿いの倉庫へ荷物を届ける',target:new THREE.Vector3(-90,0,360),reward:7600},
  {kind:'collect',title:'川沿いの配達バッグを3つ集める',targets:[new THREE.Vector3(180,0,-338),new THREE.Vector3(292,0,90),new THREE.Vector3(-180,0,360)],reward:9800},
  {kind:'delivery',title:'北の湾岸倉庫へ荷物を届ける',target:new THREE.Vector3(-360,0,-270),reward:8400},
  {kind:'collect',title:'商店街と駅前の配達バッグを集める',targets:[new THREE.Vector3(-90,0,-90),new THREE.Vector3(90,0,0),new THREE.Vector3(0,0,118)],reward:9400},
  {kind:'race',title:'東部市街を南へ急げ（車で）',target:new THREE.Vector3(360,0,360),reward:14200,needCar:true,timeLimit:88},
  {kind:'delivery',title:'淀川北岸の商店街へ配達する',target:new THREE.Vector3(270,0,-405),reward:8600},
  {kind:'collect',title:'湾岸と運河の配達バッグを集める',targets:[new THREE.Vector3(-360,0,-180),new THREE.Vector3(360,0,-180),new THREE.Vector3(180,0,270)],reward:10100},
  {kind:'photo',title:'夕日の湾が見える場所で立つ',target:new THREE.Vector3(-398,0,90),reward:6600,hold:3},
  {kind:'delivery',title:'なにわ城公園へ荷物を届ける',target:new THREE.Vector3(225,0,-82),reward:7400},
  {kind:'collect',title:'湾岸・駅・商店街の配達バッグを集める',targets:[new THREE.Vector3(-360,0,0),new THREE.Vector3(118,0,24),new THREE.Vector3(-90,0,90)],reward:10400},
  {kind:'race',title:'大和川沿いを東へ急げ（車で）',target:new THREE.Vector3(360,0,360),reward:14600,needCar:true,timeLimit:92},
  {kind:'delivery',title:'北東の商店街へ荷物を届ける',target:new THREE.Vector3(270,0,-90),reward:8000},
  {kind:'collect',title:'環状線沿いの配達バッグを集める',targets:[new THREE.Vector3(118,0,118),new THREE.Vector3(-118,0,118),new THREE.Vector3(-118,0,-118)],reward:10600},
  {kind:'photo',title:'淀川と高速が見える場所で立つ',target:new THREE.Vector3(-180,0,-338),reward:6800,hold:3},
  {kind:'delivery',title:'南東の商店街へ荷物を届ける',target:new THREE.Vector3(180,0,270),reward:7900},
  {kind:'collect',title:'川と湾岸の配達バッグを集める',targets:[new THREE.Vector3(-360,0,270),new THREE.Vector3(90,0,360),new THREE.Vector3(360,0,-90)],reward:10800},
  {kind:'photo',title:'運河と東部市街が見える場所で立つ',target:new THREE.Vector3(270,0,0),reward:6700,hold:3},
  {kind:'delivery',title:'西の商店街へ荷物を届ける',target:new THREE.Vector3(-180,0,90),reward:7700},
  {kind:'collect',title:'高速と駅の配達バッグを集める',targets:[new THREE.Vector3(158,0,90),new THREE.Vector3(-24,0,-118),new THREE.Vector3(270,0,180)],reward:10900},
  {kind:'race',title:'都心環状高速を西へ急げ（車で）',target:new THREE.Vector3(-158,EXP_H,0),reward:14800,needCar:true,timeLimit:85},
  {kind:'delivery',title:'南港線沿いの倉庫へ配達する',target:new THREE.Vector3(-180,0,270),reward:8100},
  {kind:'collect',title:'運河と港の配達バッグを集める',targets:[new THREE.Vector3(360,0,180),new THREE.Vector3(-360,0,-90),new THREE.Vector3(90,0,270)],reward:11000},
  {kind:'photo',title:'淀川北岸で写真スポットに立つ',target:new THREE.Vector3(-90,0,-405),reward:6900,hold:3},
  {kind:'delivery',title:'北西の商店街へ荷物を届ける',target:new THREE.Vector3(-270,0,-90),reward:8000},
  {kind:'collect',title:'駅と川沿いの配達バッグを集める',targets:[new THREE.Vector3(0,0,-118),new THREE.Vector3(-180,0,360),new THREE.Vector3(118,0,90)],reward:11200},
  {kind:'race',title:'運河沿いを北へ急げ（車で）',target:new THREE.Vector3(360,0,-270),reward:15000,needCar:true,timeLimit:90},
  {kind:'delivery',title:'南の商店街へ荷物を届ける',target:new THREE.Vector3(0,0,270),reward:8100},
  {kind:'collect',title:'橋と駅の配達バッグを集める',targets:[new THREE.Vector3(90,0,-338),new THREE.Vector3(-118,0,0),new THREE.Vector3(180,0,360)],reward:11400},
  {kind:'photo',title:'外環状高速が見える場所で立つ',target:new THREE.Vector3(360,0,90),reward:7000,hold:3},
  {kind:'delivery',title:'東の商店街へ荷物を届ける',target:new THREE.Vector3(270,0,90),reward:8200},
  {kind:'collect',title:'港と商店街の配達バッグを集める',targets:[new THREE.Vector3(-360,0,270),new THREE.Vector3(-90,0,-180),new THREE.Vector3(180,0,0)],reward:11500},
  {kind:'race',title:'大和川の橋を渡って南へ急げ（車で）',target:new THREE.Vector3(90,0,405),reward:15200,needCar:true,timeLimit:90},
  {kind:'delivery',title:'北の商店街へ荷物を届ける',target:new THREE.Vector3(0,0,-270),reward:8300},
  {kind:'collect',title:'駅と港の配達バッグを集める',targets:[new THREE.Vector3(-118,0,-24),new THREE.Vector3(-360,0,90),new THREE.Vector3(90,0,-90)],reward:11600},
  {kind:'photo',title:'環状線と高速が見える場所で立つ',target:new THREE.Vector3(158,0,118),reward:7100,hold:3},
  {kind:'delivery',title:'運河沿いの店へ荷物を届ける',target:new THREE.Vector3(270,0,-180),reward:8400},
  {kind:'collect',title:'川沿いと港の配達バッグを集める',targets:[new THREE.Vector3(-180,0,-338),new THREE.Vector3(360,0,180),new THREE.Vector3(-360,0,270)],reward:11700},
  {kind:'photo',title:'淀川の釣り人が見える場所で立つ',target:new THREE.Vector3(-45,0,-338),reward:7200,hold:3},
  {kind:'delivery',title:'駅前の駐輪場へ荷物を届ける',target:new THREE.Vector3(24,0,-104),reward:8500},
  {kind:'collect',title:'商店街と運河の配達バッグを集める',targets:[new THREE.Vector3(-90,0,180),new THREE.Vector3(270,0,-90),new THREE.Vector3(90,0,90)],reward:11800},
  {kind:'photo',title:'自転車が行き交う通りで写真スポットに立つ',target:new THREE.Vector3(98,0,45),reward:7300,hold:3},
  {kind:'delivery',title:'自転車で駅前から商店街へ配達する',target:new THREE.Vector3(-90,0,-45),reward:6800,needBike:true},
  {kind:'collect',title:'駐輪場と店先の配達バッグを集める',targets:[new THREE.Vector3(24,0,-104),new THREE.Vector3(-24,0,104),new THREE.Vector3(104,0,-24)],reward:11900},
  {kind:'photo',title:'駐輪した自転車の列が見える場所で立つ',target:new THREE.Vector3(14,0,-38),reward:7400,hold:3},
  {kind:'delivery',title:'犬の散歩道の先へ荷物を届ける',target:new THREE.Vector3(90,0,-180),reward:8600},
  {kind:'collect',title:'自販機と駅前の配達バッグを集める',targets:[new THREE.Vector3(16.8,0,90),new THREE.Vector3(-104,0,24),new THREE.Vector3(180,0,-90)],reward:12000},
  {kind:'photo',title:'犬を連れた人が行き交う通りで立つ',target:new THREE.Vector3(104,0,45),reward:7500,hold:3},
  {kind:'delivery',title:'たこ焼き屋台へ材料を届ける',target:new THREE.Vector3(14.65,0,68),reward:8700},
  {kind:'collect',title:'屋台と駅前の配達バッグを集める',targets:[new THREE.Vector3(-14.65,0,-68),new THREE.Vector3(104.65,0,68),new THREE.Vector3(24,0,-104)],reward:12100},
  {kind:'photo',title:'提灯の屋台が見える場所で立つ',target:new THREE.Vector3(8,0,68),reward:7600,hold:3},
];
let missionIndex=0,missionTimer=0,missionCheckpoint=0,missionHold=0,missionHadWanted=false,missionProgress=0;
// Persist position / orientation / condition on this device only, so a
// revisit starts where the player left off (vehicles/trains restore on foot
// at the same place, which is always safe).
let savedProgress=null;
function saveProgress(){try{localStorage.setItem('naniwa-open-world-v1',JSON.stringify({
  worldVersion:85,trainRating:player.trainRating,trainComplaints:player.trainComplaints,trainPraise:player.trainPraise,money:player.money,missionIndex,health:player.health,armor:player.armor,stamina:player.stamina,
  wanted:0,weaponIndex:player.weaponIndex,outfitIndex:player.outfitIndex,view:player.view,
  pos:{x:player.pos.x,y:player.pos.y,z:player.pos.z},yaw:player.yaw,pitch:player.pitch,faceAngle:player.faceAngle,
  mode:player.mode,insideHome:!!player.insideHome,insideShop:player.insideShop,elevated:!!player.elevated,deck:player.deck?player.deck.id:null,deckShop:player.deckShop,
  hour:worldState.hour,weather:worldState.weather,savedAt:Date.now()}));}catch(e){}}
try{savedProgress=JSON.parse(localStorage.getItem('naniwa-open-world-v1')||'null');
  if(savedProgress){const saved=savedProgress;
    if(Number.isFinite(saved.money))player.money=clamp(saved.money,0,9999999);
    if(Number.isFinite(saved.missionIndex))missionIndex=Math.max(0,Math.floor(saved.missionIndex));
    if(Number.isFinite(saved.health)&&saved.health>0)player.health=clamp(saved.health,1,100);
    if(Number.isFinite(saved.armor))player.armor=clamp(saved.armor,0,100);
    if(Number.isFinite(saved.stamina))player.stamina=clamp(saved.stamina,0,100);
    player.wanted=0;player.busted=0;player.escapeTimer=0; // restart always clears the police stars
    if(Number.isFinite(saved.weaponIndex))player.weaponIndex=clamp(Math.floor(saved.weaponIndex),0,WEAPONS.length-1);
    if(Number.isFinite(saved.outfitIndex))player.outfitIndex=clamp(Math.floor(saved.outfitIndex),0,outfitPalettes.length-1);
    if(Number.isFinite(saved.trainRating))player.trainRating=clamp(saved.trainRating,0,100);
    if(Number.isFinite(saved.trainComplaints))player.trainComplaints=Math.max(0,Math.floor(saved.trainComplaints));
    if(Number.isFinite(saved.trainPraise))player.trainPraise=Math.max(0,Math.floor(saved.trainPraise));
    if(['third','first','far'].includes(saved.view))player.view=saved.view;
    // hour/weather are applied after worldState is defined below.
  }}catch(e){savedProgress=null;}
function restoreSavedPosition(){
  const saved=savedProgress;
  if(!saved||!saved.pos||![saved.pos.x,saved.pos.y,saved.pos.z].every(Number.isFinite))return false;
  player.mode='walk';if(player.car&&player.car.bodyGroup)player.car.bodyGroup.visible=true;player.car=null;player.bike=null;player.train=null;player.trainSeated=false;player.bus=null;player.busSeated=false;player.queuedBusStop=null;player.station=null;player.aircraft=null;player.boat=null;player.carjack=null;
  player.insideHome=!!saved.insideHome;
  player.deck=saved.deck&&DECKS[saved.deck]?DECKS[saved.deck]:null;
  player.deckShop=Number.isFinite(saved.deckShop)?saved.deckShop:-1;
  if(player.deck){player.insideHome=false;player.insideShop=-1;
    const d=player.deck; // v77 supertall moved north: old deck saves clamp in
    if(d.r){const dx=player.pos.x-d.x,dz=player.pos.z-d.z,dd=Math.hypot(dx,dz);
      if(dd>d.r){player.pos.x=d.x+dx/dd*d.r;player.pos.z=d.z+dz/dd*d.r;}}
    else{player.pos.x=clamp(player.pos.x,d.x-d.hx,d.x+d.hx);player.pos.z=clamp(player.pos.z,d.z-d.hz,d.z+d.hz);}
    player.pos.y=d.y;}
  player.insideShop=Number.isFinite(saved.insideShop)&&saved.insideShop>=0&&saved.insideShop<shops.length?Math.floor(saved.insideShop):-1;
  if(player.insideHome)player.insideShop=-1;
  if(player.insideHome||player.insideShop>=0)player.pos.set(saved.pos.x,saved.pos.y,saved.pos.z);
  else player.pos.set(clamp(saved.pos.x,-WORLD,WORLD),saved.pos.y,clamp(saved.pos.z,-WORLD,WORLD)); // v62: core coords unchanged, old saves migrate as-is; clamp only to the wider world
  if(player.insideHome){
    const c=home.interior;
    player.pos.x=clamp(player.pos.x,c.x-11.0,c.x+8.7);player.pos.z=clamp(player.pos.z,c.z-6.7,c.z+6.7);player.pos.y=c.y;
  }else if(player.insideShop>=0){
    const shop=shops[player.insideShop],c=shop.interior,b=shop.bounds;
    player.pos.x=clamp(player.pos.x,c.x-b.hx+.9,c.x+b.hx-.9);player.pos.z=clamp(player.pos.z,c.z-b.hz+.9,c.z+b.hz-.9);
    player.pos.y=shopFloorY(shop,player.pos,player.pos.y);
  }else{
    player.elevated=!!saved.elevated;
    player.pos.y=groundHeight(player.pos,player.pos.y,player.elevated);
    if(isWaterAt(player.pos.x,player.pos.z)&&!isBridgeAt(player.pos.x,player.pos.z))player.pos.y=-.62;
  }
  if(Number.isFinite(saved.yaw))player.yaw=saved.yaw;
  if(Number.isFinite(saved.pitch))player.pitch=clamp(saved.pitch,-1.2,1.2);
  player.faceAngle=Number.isFinite(saved.faceAngle)?saved.faceAngle:player.yaw+Math.PI;
  player.vel.set(0,0,0);player.vy=0;player.onGround=true;
  document.body.classList.toggle('first',player.view==='first');
  return true;
}
function resetToHome(){
  endTelescope(true); // v83
  player.mode='walk';player.car=null;player.bike=null;player.train=null;player.trainSeated=false;player.bus=null;player.busSeated=false;player.queuedBusStop=null;player.station=null;player.aircraft=null;player.boat=null;player.carjack=null;
  player.insideShop=-1;player.insideHome=true;player.wanted=0;player.busted=0;player.escapeTimer=0;
  player.pos.copy(home.startPos);player.yaw=Math.PI/2;player.faceAngle=-Math.PI/2;player.pitch=-.06;
  player.vel.set(0,0,0);player.vy=0;player.onGround=true;player.elevated=false;
  document.body.classList.remove('driving','busdrive','cycling','train','bus','flying','boating');
  $('btnEnter').textContent='乗る';$('btnRun').textContent='走る';
  playerAvatar.position.copy(player.pos);cameraPos.set(player.pos.x+4.6,player.pos.y+2.1,player.pos.z+2.8);camera.position.copy(cameraPos);
  clearPolice();saveProgress();
  message('家に戻った。玄関から外へ出られる',2.8);beep(660,.10,'sine',.055);
}
function currentMission(){return missionDefs[missionIndex%missionDefs.length];}
function missionTarget(){const m=currentMission();return m.targets?m.targets[Math.min(missionCheckpoint,m.targets.length-1)]:m.target;}
function missionTimeLeft(){const m=currentMission();return m.timeLimit?Math.max(0,m.timeLimit-missionTimer):null;}
function resetMissionState(){missionTimer=0;missionCheckpoint=0;missionHold=0;missionHadWanted=player.wanted>0;missionProgress=0;}
function noteMissionEvent(type){
  const m=currentMission();
  if(m.kind!==type||!m.need)return;
  missionProgress++;
  message(`${m.kind==='fight'?'格闘':m.kind==='drift'?'ドリフト':'破壊'} ${missionProgress}/${m.need}`,1.4);
  if(missionProgress>=m.need)completeMission();
}
function completeMission(){
  const m=currentMission();
  const timeBonus=m.timeLimit?Math.max(0,Math.round((m.timeLimit-missionTimer)*90)):0;
  const total=(m.reward||0)+timeBonus;
  if(total){player.money+=total;message(`ミッション完了 ¥${total.toLocaleString('ja-JP')}${timeBonus?`（タイムボーナス¥${timeBonus.toLocaleString('ja-JP')}）`:''}`,3);beep(880,.16,'sine',.09);setTimeout(()=>beep(1320,.2,'sine',.08),130);addCombo('ミッション完了！',0);}
  else message('次の目的地へ',2);
  missionIndex++;resetMissionState();saveProgress();
}
function failMission(reason){message(reason,3);beep(220,.25,'sawtooth',.07,-80);resetMissionState();}
function updateMission(dt){
  const m=currentMission(),target=missionTarget();missionTimer+=dt;
  missionMarker.position.copy(target);missionMarker.rotation.y+=dt*1.4;
  {const pulse=1+Math.sin(performance.now()/1000*3.4)*.07;missionMarker.scale.set(pulse,1,pulse);}
  missionMarker.visible=player.insideShop<0&&!player.insideHome&&m.kind!=='escape';
  {const beam=missionMarker.userData.beam; // v78 never block the view up close
   if(beam){const bd=camera.position.distanceTo(missionMarker.position);
     beam.material.opacity=.16*clamp((bd-14)/46,0,1);
     beam.visible=bd>13&&!((player.mode==='fly'||player.mode==='boat')&&player.view==='first');}}
  if(m.timeLimit&&missionTimer>m.timeLimit){failMission('時間切れ。もう一度挑戦');return;}
  if(player.insideShop>=0)return;
  if(m.kind==='train'){
    if(player.mode==='train')completeMission();
    return;
  }
  if(m.kind==='escape'){
    if(player.wanted>0)missionHadWanted=true;
    if(missionHadWanted&&player.wanted===0)completeMission();
    else if(!missionHadWanted&&Math.random()<dt*.35)message('手配度が付いたら、警察を振り切って');
    return;
  }
  if(m.kind==='fight'||m.kind==='destruction'||m.kind==='drift')return;
  const dist=player.pos.distanceTo(target);
  if(dist<4.6){
    if(m.needCar&&player.mode!=='drive'){if(Math.random()<dt*.7)message('車で来て');return;}
    if(m.needBike&&player.mode!=='bike'){if(Math.random()<dt*.7)message('駐輪した自転車で来て');return;}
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
const worldState={hour:10.2,weather:'clear',weatherTimer:150,rainAmount:0,wetness:0,cloudAmount:0,wind:.25,windGust:0,rainIntensity:.75};
if(savedProgress){if(Number.isFinite(savedProgress.hour))worldState.hour=((savedProgress.hour%24)+24)%24;if(['clear','cloud','rain'].includes(savedProgress.weather))worldState.weather=savedProgress.weather;}
let reportCd=0,recordCd=0;
const rainCount=1100,rainGeo=new THREE.BufferGeometry(),rainPos=new Float32Array(rainCount*3);
for(let i=0;i<rainCount;i++){rainPos[i*3]=rand(-55,55);rainPos[i*3+1]=rand(0,48);rainPos[i*3+2]=rand(-55,55);}
rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xcfe6ff,size:.14,transparent:true,opacity:0,depthWrite:false}));
rain.frustumCulled=false;scene.add(rain);
const headlight=new THREE.SpotLight(0xfff2c4,0,85,.48,.55,1.25);scene.add(headlight,headlight.target);
const moon=new THREE.Mesh(new THREE.SphereGeometry(18,18,14),new THREE.MeshBasicMaterial({color:0xf4f1dc,fog:false}));
moon.position.set(-420,330,-620);scene.add(moon);

// Synthesized audio
let audioCtx=null,engineOsc=null,engineOsc2=null,engineGain=null,engineFilter=null,ambienceGain=null,rainGain=null,skidGain=null,trainGain=null,windGain=null,trainClackCd=0;
let crowdGain=null,shopGain=null,trafficGain=null,waterGain=null,insectGain=null,noiseBufferShared=null,whiteNoiseBuffer=null,engineNoiseGain=null,engineNoiseFilter=null,rainGain2=null;
function initAudio(){
  if(audioCtx)return;try{audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    // v55 mix bus: gentle glue compression + generated room + short city
    // reflection delay, so one-shot sounds sit in a space instead of
    // sounding like raw oscillators pasted on top of the game.
    const master=audioCtx.createGain();master.gain.value=.72; // v71 calmer overall mix
    const hp=audioCtx.createBiquadFilter();hp.type='highpass';hp.frequency.value=26;hp.Q.value=.5;
    const comp=audioCtx.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=4;comp.knee.value=22;comp.attack.value=.003;comp.release.value=.18;
    master.connect(hp).connect(comp).connect(audioCtx.destination);audioCtx.__master=master;
    try{const conv=audioCtx.createConvolver(),len=Math.floor(audioCtx.sampleRate*1.35),imp=audioCtx.createBuffer(2,len,audioCtx.sampleRate);
      for(let ch=0;ch<2;ch++){const d=imp.getChannelData(ch);let lp=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;lp+=.24*(w-lp);d[i]=lp*Math.pow(1-i/len,2.2)*1.7;}}
      conv.buffer=imp;const wet=audioCtx.createGain();wet.gain.value=.11;master.connect(conv);conv.connect(wet);wet.connect(comp);}catch(e){}
    try{const delay=audioCtx.createDelay(.4);delay.delayTime.value=.105;
      const fb=audioCtx.createGain();fb.gain.value=.16;const dlp=audioCtx.createBiquadFilter();dlp.type='lowpass';dlp.frequency.value=2300;
      const echo=audioCtx.createGain();echo.gain.value=.045;master.connect(delay);delay.connect(dlp).connect(fb).connect(delay);dlp.connect(echo).connect(comp);}catch(e){}
    // Pink-ish noise (integrated white) — far less hissy/cheap than raw white.
    const noiseBuf=audioCtx.createBuffer(1,audioCtx.sampleRate*2,audioCtx.sampleRate),nd=noiseBuf.getChannelData(0);
    {let b0=0,b1=0,b2=0;for(let i=0;i<nd.length;i++){const w=Math.random()*2-1;
      b0=.997*b0+.029*w;b1=.985*b1+.032*w;b2=.95*b2+.048*w;nd[i]=clamp((b0+b1+b2+w*.05)*3.2,-1,1);}}
    noiseBufferShared=noiseBuf;
    // True white noise for gunshot cracks / body-fall transients: the pink
    // buffer above is deliberately soft and made shots sound gutless.
    const whiteBuf=audioCtx.createBuffer(1,audioCtx.sampleRate,audioCtx.sampleRate),wd=whiteBuf.getChannelData(0);
    for(let i=0;i<wd.length;i++)wd[i]=Math.random()*2-1;
    whiteNoiseBuffer=whiteBuf;
    engineOsc=audioCtx.createOscillator();engineGain=audioCtx.createGain();engineOsc.type='sawtooth';engineGain.gain.value=0;
    const filter=audioCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;filter.Q.value=.8;engineFilter=filter;
    const engineBody=audioCtx.createBiquadFilter();engineBody.type='peaking';engineBody.frequency.value=180;engineBody.Q.value=.7;engineBody.gain.value=4;
    engineOsc.connect(filter).connect(engineBody).connect(engineGain).connect(master);engineOsc.start();
    engineOsc2=audioCtx.createOscillator();engineOsc2.type='square';engineOsc2.frequency.value=104;
    const engineGain2=audioCtx.createGain();engineGain2.gain.value=.16;
    engineOsc2.connect(engineGain2).connect(filter);engineOsc2.start();
    {const src=audioCtx.createBufferSource();src.buffer=noiseBuf;src.loop=true;
      engineNoiseFilter=audioCtx.createBiquadFilter();engineNoiseFilter.type='bandpass';engineNoiseFilter.frequency.value=760;engineNoiseFilter.Q.value=.65;
      engineNoiseGain=audioCtx.createGain();engineNoiseGain.gain.value=.10;
      src.connect(engineNoiseFilter).connect(engineNoiseGain).connect(engineGain);src.start();}
    const mkNoise=(freq,type,gain,q=.55)=>{const src=audioCtx.createBufferSource();src.buffer=noiseBuf;src.loop=true;src.playbackRate.value=rand(.94,1.06);
      const f=audioCtx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;
      const g=audioCtx.createGain();g.gain.value=gain;src.connect(f).connect(g).connect(master);src.start();return g;};
    ambienceGain=mkNoise(460,'lowpass',.014);rainGain=mkNoise(1900,'bandpass',0,.42);rainGain2=mkNoise(5200,'highpass',0,.4);
    skidGain=mkNoise(1350,'bandpass',0,1.15);trainGain=mkNoise(210,'lowpass',0);windGain=mkNoise(760,'bandpass',0,.42);
    crowdGain=mkNoise(540,'bandpass',0,.48);shopGain=mkNoise(920,'bandpass',0,.45);trafficGain=mkNoise(165,'lowpass',0);
    waterGain=mkNoise(390,'bandpass',0,.5);insectGain=mkNoise(4600,'bandpass',0,2.2);
    // slow swells so loops do not sound like static hiss
    const swell=(gain,rate,depth)=>{const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.frequency.value=rate;g.gain.value=depth;o.connect(g);g.connect(gain.gain);o.start();};
    swell(crowdGain,.13,.004);swell(shopGain,.09,.003);swell(waterGain,.07,.006);swell(windGain,.05,.004);
  }catch(e){}
}
function audioEnv(g,t,vol,attack,dur){
  g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol),t+Math.max(.003,attack));
  g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(dur,attack+.02));
}
function beep(freq,dur,type='sine',vol=.08,slide=0){
  if(!audioCtx)return;const t=audioCtx.currentTime;
  // v55: layered partials + soft lowpass + musical envelope. Square/saw
  // requests become mellow harmonic stacks, never a raw buzzer.
  const lp=audioCtx.createBiquadFilter();lp.type='lowpass';lp.Q.value=.55;
  lp.frequency.setValueAtTime(clamp(freq*7,950,6800),t);
  lp.frequency.exponentialRampToValueAtTime(clamp(freq*3.2,620,4200),t+dur);
  const g=audioCtx.createGain();audioEnv(g,t,vol*.92,.008,dur);
  lp.connect(g).connect(audioCtx.__master||audioCtx.destination);
  const partials=type==='square'?[[1,1],[3,.16],[5,.045]]:type==='sawtooth'?[[1,1],[2,.34],[3,.15],[4,.06]]:type==='triangle'?[[1,1],[3,.10],[5,.025]]:[[1,1],[2,.20],[3,.05]];
  for(const [mult,amp] of partials){
    const o=audioCtx.createOscillator();o.type='sine';o.detune.value=rand(-2.5,2.5);
    o.frequency.setValueAtTime(freq*mult,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(28,(freq+slide)*mult),t+dur);
    const og=audioCtx.createGain();og.gain.value=amp;o.connect(og).connect(lp);o.start(t);o.stop(t+dur+.06);
  }
}
function noiseBurst(dur=.14,vol=.22,freq=1400){
  if(!audioCtx||!noiseBufferShared)return;const t=audioCtx.currentTime;
  // v55 impact: pink-noise body + brighter crack layer + sub thump for
  // low sounds, all with fast-attack / exponential-decay envelopes.
  const mkLayer=(type,f,q,amp,rate=1)=>{
    const src=audioCtx.createBufferSource();src.buffer=noiseBufferShared;src.loop=true;src.playbackRate.value=rate*rand(.94,1.06);
    const flt=audioCtx.createBiquadFilter();flt.type=type;flt.Q.value=q;
    flt.frequency.setValueAtTime(f,t);flt.frequency.exponentialRampToValueAtTime(Math.max(60,f*.55),t+dur);
    const g=audioCtx.createGain();audioEnv(g,t,vol*amp,.0035,dur);
    src.connect(flt).connect(g).connect(audioCtx.__master||audioCtx.destination);
    src.start(t,rand(1.4));src.stop(t+dur+.05);
  };
  mkLayer('lowpass',freq,.55,1);
  if(freq>420)mkLayer('bandpass',Math.min(6200,freq*1.9),.75,.34,1.12);
  if(freq<950){const o=audioCtx.createOscillator();o.type='sine';
    const f0=clamp(freq/6.5,42,118);o.frequency.setValueAtTime(f0*1.35,t);
    o.frequency.exponentialRampToValueAtTime(f0*.72,t+Math.min(dur,.32));
    const g=audioCtx.createGain();audioEnv(g,t,vol*.52,.006,Math.min(dur*1.15,.42));
    o.connect(g).connect(audioCtx.__master||audioCtx.destination);o.start(t);o.stop(t+dur+.08);}
}


// ---- v42 spatial synthesized sound: voices, crowd, shops, traffic, nature ----
// Everything is generated with WebAudio (no recordings). Volume/pan come from
// distance and direction relative to the camera; counts are capped so iPhone
// does not pay for dozens of simultaneous nodes.
let activeVoices=0,lastScreamAt=0,screamCountWindow=0;
let outdoorVol=.55;try{const ov=parseFloat(localStorage.getItem('osakaOutdoorVol'));if(Number.isFinite(ov))outdoorVol=clamp(ov,0,1);}catch(e){} // v71 menu slider, modest default
function audioSpatial(pos,maxDist=55){
  if(!pos)return{vol:1,pan:0,dist:0};
  const dx=pos.x-player.pos.x,dz=pos.z-player.pos.z,dist=Math.hypot(dx,dz);
  const vol=clamp(1-dist/maxDist,0,1);let v=Math.pow(vol,2.6); // v71 steeper distance falloff: nearby is clear, far fades fast
  const indoors=player.insideShop>=0||player.insideHome||player.mode==='train'||player.mode==='bus';
  if(dist>7)v*=outdoorVol*(indoors?.38:1); // v71 outdoor sounds muffled indoors; close-up voices stay natural
  // camera right vector from yaw (forward = -sin,-cos in this world)
  const rx=Math.cos(player.yaw),rz=-Math.sin(player.yaw);
  const pan=dist>.1?clamp((dx*rx+dz*rz)/dist,-.85,.85):0;
  return{vol:v,pan,dist};
}
function audioDest(pan=0){
  const master=audioCtx.__master||audioCtx.destination;
  if(audioCtx.createStereoPanner&&Math.abs(pan)>.02){const p=audioCtx.createStereoPanner();p.pan.value=pan;p.connect(master);return p;}
  return master;
}
function toneAt(pos,freq,dur,type='sine',vol=.06,slide=0,maxDist=55,delay=0){
  if(!audioCtx||!started)return;const sp=audioSpatial(pos,maxDist);if(sp.vol<=.003)return;
  const t=audioCtx.currentTime+delay;
  const lp=audioCtx.createBiquadFilter();lp.type='lowpass';lp.Q.value=.5;
  lp.frequency.value=clamp(freq*6,850,6200);
  const g=audioCtx.createGain();audioEnv(g,t,vol*sp.vol,.011,dur);
  lp.connect(g).connect(audioDest(sp.pan));
  const partials=type==='square'?[[1,1],[3,.13]]:type==='sawtooth'?[[1,1],[2,.28],[3,.10]]:type==='triangle'?[[1,1],[3,.08]]:[[1,1],[2,.16]];
  for(const [mult,amp] of partials){
    const o=audioCtx.createOscillator();o.type='sine';o.detune.value=rand(-2,2);
    o.frequency.setValueAtTime(freq*mult,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(28,(freq+slide)*mult),t+dur);
    const og=audioCtx.createGain();og.gain.value=amp;o.connect(og).connect(lp);o.start(t);o.stop(t+dur+.06);
  }
}
function noiseAt(pos,dur=.14,vol=.16,freq=1200,maxDist=55,delay=0,type='lowpass'){
  if(!audioCtx||!started||!noiseBufferShared)return;const sp=audioSpatial(pos,maxDist);if(sp.vol<=.003)return;
  const t=audioCtx.currentTime+delay;
  const src=audioCtx.createBufferSource();src.buffer=noiseBufferShared;src.loop=true;
  src.playbackRate.value=rand(.9,1.1);
  const f=audioCtx.createBiquadFilter();f.type=type;f.Q.value=type==='bandpass'?.72:.5;
  f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(Math.max(70,freq*.72),t+dur);
  const g=audioCtx.createGain();audioEnv(g,t,vol*sp.vol,Math.min(.025,dur*.22),dur);
  src.connect(f).connect(g).connect(audioDest(sp.pan));src.start(t,rand(1.4));src.stop(t+dur+.05);
}
// Formant-ish murmur: pitch + two vowel resonances + syllable envelope.
// Intelligibility comes from the subtitle; the sound is a nearby voice.
function voiceAt(pos,opts={}){
  if(!audioCtx||!started||activeVoices>=3)return 0; // v71 at most 3 simultaneous voices
  const sp=audioSpatial(pos,opts.maxDist||26);if(sp.vol<=.01)return 0;
  const female=!!opts.female,pitch=opts.pitch||(female?rand(195,245):rand(105,145));
  const dur=opts.dur||rand(1.1,1.9),vol=(opts.vol||.055)*sp.vol;
  const t0=audioCtx.currentTime+(opts.delay||0);
  const osc=audioCtx.createOscillator();osc.type='sawtooth';
  const vib=audioCtx.createOscillator(),vibG=audioCtx.createGain();vib.frequency.value=rand(4.5,6);vibG.gain.value=pitch*.012;
  vib.connect(vibG);vibG.connect(osc.frequency);
  const lp=audioCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=female?2600:1900;
  const out=audioCtx.createGain();out.gain.value=0;
  const dest=audioDest(sp.pan);lp.connect(out).connect(dest);
  for(const [ff,q,gv] of [[female?640:520,4,.55],[female?1350:1080,7,.30],[female?2500:2100,9,.12]]){
    const bp=audioCtx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=ff*rand(.92,1.08);bp.Q.value=q;
    const fg=audioCtx.createGain();fg.gain.value=gv;osc.connect(bp).connect(fg).connect(lp);
  }
  const syllables=Math.max(3,Math.round(dur*rand(4.2,5.4)));
  let tt=t0;
  for(let i=0;i<syllables;i++){
    const sd=dur/syllables*rand(.72,1.15),gap=rand(.015,.07);
    const contour=pitch*(1+Math.sin(i*1.7)*.06+(opts.question&&i>syllables-3?.10:0)+(opts.excited?.08:0))*rand(.96,1.05);
    osc.frequency.setValueAtTime(contour,tt);
    osc.frequency.exponentialRampToValueAtTime(contour*rand(.92,1.06),tt+sd);
    out.gain.setValueAtTime(0,tt);
    out.gain.linearRampToValueAtTime(vol*rand(.7,1.15),tt+sd*.32);
    out.gain.linearRampToValueAtTime(vol*.18,tt+sd);
    tt+=sd+gap;
  }
  out.gain.linearRampToValueAtTime(0,tt+.05);
  activeVoices++;osc.start(t0);vib.start(t0);osc.stop(tt+.08);vib.stop(tt+.08);
  osc.onended=()=>{activeVoices=Math.max(0,activeVoices-1);};
  return tt-t0;
}
function screamAt(pos,female=false,intensity=1){
  if(!audioCtx||!started)return;
  const now=performance.now()/1000;
  if(now-lastScreamAt<.45)return; // one clear scream, not a chorus of nodes
  if(now-lastScreamAt>4)screamCountWindow=0;
  if(screamCountWindow>=3&&now-lastScreamAt<4)return;
  lastScreamAt=now;screamCountWindow++;
  const sp=audioSpatial(pos,70);if(sp.vol<=.01)return;
  const base=female?rand(760,980):rand(480,640),dur=rand(.55,.95)*intensity;
  voiceAt(pos,{female,pitch:base,dur,vol:.16*intensity,excited:true,maxDist:70});
  toneAt(pos,base*1.5,dur*.8,'sine',.05*intensity,-base*.55,70);
  noiseAt(pos,dur*.7,.05*intensity,2400,70,0,'bandpass'); // breath
}
function gaspAt(pos,female=false){voiceAt(pos,{female,pitch:female?rand(330,410):rand(190,240),dur:.32,vol:.07,excited:true,maxDist:34});noiseAt(pos,.16,.035,1800,34,0,'bandpass');}
// v55 dedicated vehicle / weapon voices (formant-filtered, enveloped).
function hornSound(pos=null,vol=.17,dur=.44){
  if(!audioCtx)return;const sp=pos?audioSpatial(pos,95):{vol:1,pan:0};if(sp.vol<=.004)return;
  const t=audioCtx.currentTime,dest=audioDest(sp.pan);
  const lp=audioCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2750;lp.Q.value=.6;
  const out=audioCtx.createGain();out.gain.setValueAtTime(.0001,t);
  out.gain.exponentialRampToValueAtTime(vol*sp.vol,t+.028);
  out.gain.setValueAtTime(vol*sp.vol,t+Math.max(.05,dur-.11));
  out.gain.exponentialRampToValueAtTime(.0001,t+dur+.13);
  lp.connect(out).connect(dest);
  for(const f0 of [400,500]){ // dual-tone car horn
    for(const [mult,amp,type] of [[1,.62,'sawtooth'],[2,.20,'sawtooth'],[3,.075,'square']]){
      const o=audioCtx.createOscillator();o.type=type;
      o.frequency.setValueAtTime(f0*mult*1.014,t);
      o.frequency.exponentialRampToValueAtTime(f0*mult,t+.07);
      const bp=audioCtx.createBiquadFilter();bp.type='bandpass';bp.Q.value=.85;
      bp.frequency.value=clamp(f0*mult*1.55,620,2400);
      const g=audioCtx.createGain();g.gain.value=amp;
      o.connect(bp).connect(g).connect(lp);o.start(t);o.stop(t+dur+.16);
    }
  }
  if(noiseBufferShared){const src=audioCtx.createBufferSource();src.buffer=noiseBufferShared;src.loop=true;
    const bp=audioCtx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1750;bp.Q.value=.7;
    const g=audioCtx.createGain();audioEnv(g,t,vol*.10*sp.vol,.02,dur);
    src.connect(bp).connect(g).connect(dest);src.start(t,rand(1.2));src.stop(t+dur+.05);}
}
function bellSound(pos=null,vol=.055,strikes=2){
  if(!audioCtx)return;const sp=pos?audioSpatial(pos,55):{vol:1,pan:0};if(sp.vol<=.004)return;
  for(let s=0;s<strikes;s++){const t=audioCtx.currentTime+s*.17;
    for(const [f,amp,dec] of [[2093,1,.55],[2637,.42,.38],[3520,.22,.26],[5274,.08,.16]]){
      const o=audioCtx.createOscillator();o.type='sine';o.frequency.value=f*rand(.998,1.002);
      const g=audioCtx.createGain();audioEnv(g,t,vol*amp*sp.vol,.002,dec);
      o.connect(g).connect(audioDest(sp.pan));o.start(t);o.stop(t+dec+.05);
    }}
}
function boatHornSound(vol=.11,dur=.85){
  if(!audioCtx)return;const t=audioCtx.currentTime;
  const lp=audioCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=950;lp.Q.value=.7;
  const out=audioCtx.createGain();out.gain.setValueAtTime(.0001,t);
  out.gain.exponentialRampToValueAtTime(vol,t+.09);
  out.gain.setValueAtTime(vol,t+Math.max(.12,dur-.18));
  out.gain.exponentialRampToValueAtTime(.0001,t+dur+.22);
  lp.connect(out).connect(audioCtx.__master||audioCtx.destination);
  for(const f0 of [174.6,233.1])for(const [mult,amp] of [[1,.7],[2,.24],[3,.09]]){
    const o=audioCtx.createOscillator();o.type='sawtooth';
    o.frequency.setValueAtTime(f0*mult*.985,t);o.frequency.exponentialRampToValueAtTime(f0*mult,t+.12);
    const g=audioCtx.createGain();g.gain.value=amp;o.connect(g).connect(lp);o.start(t);o.stop(t+dur+.26);
  }
}
function sirenSound(vol=.035){
  if(!audioCtx)return;const t=audioCtx.currentTime;
  const lp=audioCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2600;lp.Q.value=.6;
  const g=audioCtx.createGain();audioEnv(g,t,vol,.05,.62);lp.connect(g).connect(audioCtx.__master||audioCtx.destination);
  for(const [mult,amp] of [[1,1],[2,.14]]){
    const o=audioCtx.createOscillator();o.type='sine';
    o.frequency.setValueAtTime(720*mult,t);
    o.frequency.exponentialRampToValueAtTime(1180*mult,t+.30);
    o.frequency.exponentialRampToValueAtTime(760*mult,t+.60);
    const og=audioCtx.createGain();og.gain.value=amp;o.connect(og).connect(lp);o.start(t);o.stop(t+.68);
  }
}
// v60 gunshot: real shots are a near-instant pressure crack + muzzle blast
// + low thump + mechanical action, not a soft pink-noise puff with a saw
// beep (the old "gutless" sound). White-noise transients, fast attack,
// weapon-specific body, indoor early reflections vs outdoor echo tail.
function gunNoiseLayer(t,{type='lowpass',f0=4000,f1=600,q=.6,vol=.5,dur=.18,attack=.0007,pan=0,rate=1}={}){
  if(!audioCtx||!whiteNoiseBuffer)return;
  const src=audioCtx.createBufferSource();src.buffer=whiteNoiseBuffer;src.loop=true;src.playbackRate.value=rate*rand(.97,1.03);
  const flt=audioCtx.createBiquadFilter();flt.type=type;flt.Q.value=q;
  flt.frequency.setValueAtTime(f0,t);
  flt.frequency.exponentialRampToValueAtTime(Math.max(45,f1),t+dur);
  const g=audioCtx.createGain();
  g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol),t+attack);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  src.connect(flt).connect(g).connect(audioDest(pan));
  src.start(t,rand(.8));src.stop(t+dur+.05);
}
function gunThump(t,f0,f1,vol,dur,pan=0){
  if(!audioCtx)return;
  const o=audioCtx.createOscillator();o.type='sine';
  o.frequency.setValueAtTime(f0,t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
  const g=audioCtx.createGain();
  g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(vol,t+.004);
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g).connect(audioDest(pan));o.start(t);o.stop(t+dur+.05);
}
function gunSound(weapon){
  if(!audioCtx)return;
  const id=weapon.id,t=audioCtx.currentTime;
  const indoors=player.insideShop>=0||player.mode==='train'||player.mode==='bus'||player.insideHome;
  const P={
    pistol:{crack:.95,blast:.72,body:.20,blastF:5200,thump:150,dur:.20,action:.055},
    smg:{crack:.78,blast:.55,body:.15,blastF:5800,thump:165,dur:.14,action:.045},
    shotgun:{crack:1.05,blast:1.0,body:.34,blastF:3400,thump:105,dur:.34,action:.16},
    rifle:{crack:1.0,blast:.82,body:.24,blastF:4600,thump:132,dur:.24,action:.06},
    sniper:{crack:1.1,blast:1.05,body:.42,blastF:3000,thump:88,dur:.48,action:.22},
    rocket:{crack:.55,blast:.95,body:.40,blastF:1500,thump:64,dur:.62,action:0},
    grenade:{crack:.35,blast:.4,body:.12,blastF:2200,thump:120,dur:.16,action:0},
    molotov:{crack:.3,blast:.32,body:.08,blastF:2600,thump:140,dur:.14,action:0},
    flamethrower:{crack:.25,blast:.5,body:.10,blastF:1100,thump:80,dur:.22,action:0}
  }[id]||{crack:.9,blast:.7,body:.2,blastF:4800,thump:140,dur:.2,action:.055};
  // 1) supersonic crack: bright, almost no attack time
  gunNoiseLayer(t,{type:'highpass',f0:1500,f1:2600,q:.5,vol:P.crack,dur:id==='sniper'||id==='shotgun'?.075:.052});
  gunNoiseLayer(t,{type:'bandpass',f0:3600,f1:2100,q:.7,vol:P.crack*.55,dur:.06});
  // 2) muzzle blast: broadband body sweeping down
  gunNoiseLayer(t,{type:'lowpass',f0:P.blastF,f1:420,q:.55,vol:P.blast,dur:P.dur});
  gunNoiseLayer(t+.004,{type:'bandpass',f0:900,f1:320,q:.8,vol:P.body*1.6,dur:P.dur*.9});
  // 3) chest thump
  gunThump(t,P.thump,P.thump*.34,P.body*1.9,Math.min(.42,P.dur*1.5));
  // 4) space: hard early reflections indoors, rolling echo outdoors
  if(indoors){
    gunNoiseLayer(t+.034,{type:'bandpass',f0:2400,f1:1200,q:.8,vol:P.crack*.30,dur:.09});
    gunNoiseLayer(t+.072,{type:'bandpass',f0:1500,f1:700,q:.8,vol:P.crack*.18,dur:.12});
    gunNoiseLayer(t+.13,{type:'lowpass',f0:900,f1:300,q:.6,vol:P.body*.7,dur:.18});
  }else{
    gunNoiseLayer(t+.11,{type:'lowpass',f0:1500,f1:380,q:.6,vol:P.crack*.16,dur:.22});
    gunNoiseLayer(t+.23,{type:'lowpass',f0:900,f1:260,q:.6,vol:P.crack*.08,dur:.30});
  }
  // 5) action cycling + shell casing tick
  if(P.action>0){
    gunNoiseLayer(t+P.action,{type:'bandpass',f0:2900,f1:1900,q:2.2,vol:.16,dur:.035});
    gunNoiseLayer(t+P.action+.035,{type:'bandpass',f0:4200,f1:3000,q:3,vol:.07,dur:.05});
  }
  if(id==='rocket')gunNoiseLayer(t+.05,{type:'bandpass',f0:700,f1:240,q:.7,vol:.5,dur:.55});
  if(id==='flamethrower')gunNoiseLayer(t,{type:'bandpass',f0:520,f1:300,q:.6,vol:.42,dur:.24});
}
// A person hitting the ground (v71 heavier): knees/hands catch first,
// then the torso lands with a deep dull thud and ground resonance,
// shoulder/head second thud, limbs settle with clothes scrape. Timed
// to the fall animation contact (~370ms), spatialised, harder and
// brighter on train/shop/bus floors than asphalt. Weight is in the
// low end; overall level stays modest.
function bodyFallSound(pos,cause='gun',delayMs=370){
  if(!audioCtx||!started||!pos)return;
  const at=pos.clone?pos.clone():new THREE.Vector3(pos.x,pos.y||0,pos.z);
  const hard=player.mode==='train'||player.mode==='bus'||player.insideShop>=0||player.insideHome;
  setTimeout(()=>{
    if(!audioCtx)return;
    const sp=audioSpatial(at,52);if(sp.vol<=.004)return;
    const t=audioCtx.currentTime,v=sp.vol*(cause==='blast'||cause==='car'?1.15:1),pan=sp.pan;
    gunNoiseLayer(t-.10,{type:'bandpass',f0:1700,f1:850,q:.7,vol:.13*v,dur:.18,attack:.018,pan}); // clothes rushing
    gunNoiseLayer(t-.045,{type:'lowpass',f0:hard?820:560,f1:140,q:.6,vol:.30*v,dur:.11,attack:.003,pan}); // knees/hands catch
    gunThump(t-.04,hard?92:80,40,.34*v,.18,pan);
    gunNoiseLayer(t,{type:'lowpass',f0:hard?760:500,f1:72,q:.55,vol:.82*v,dur:.30,attack:.0025,pan}); // torso lands
    gunThump(t,hard?78:66,29,.88*v,.44,pan); // deep body weight
    gunThump(t+.012,hard?54:46,26,.5*v,.5,pan); // ground resonance tail
    gunNoiseLayer(t+.02,{type:'bandpass',f0:1150,f1:520,q:.8,vol:.16*v,dur:.12,attack:.004,pan}); // flesh/clothing slap
    gunNoiseLayer(t+.13,{type:'lowpass',f0:hard?680:460,f1:95,q:.6,vol:.42*v,dur:.18,attack:.003,pan}); // shoulder/head second thud
    gunThump(t+.13,hard?84:72,36,.4*v,.26,pan);
    gunNoiseLayer(t+.15,{type:'bandpass',f0:hard?2300:1500,f1:650,q:1.1,vol:.13*v,dur:.08,attack:.002,pan}); // limb tap
    gunNoiseLayer(t+.24,{type:'bandpass',f0:hard?2700:1900,f1:850,q:.7,vol:.10*v,dur:.26,attack:.02,pan}); // settle scrape
    gunNoiseLayer(t+.34,{type:'bandpass',f0:1500,f1:800,q:.7,vol:.05*v,dur:.18,attack:.03,pan}); // clothes settle
  },delayMs);
}
// v71 heavy melee impact: fist/bat/blade/wall each sound different.
// A punch is a deep body thump + flesh slap + clothes rustle, not a
// soft pink-noise puff with a square beep (the old gutless sound).
// Overall level stays modest; weight comes from the low end.
function punchHitSound(pos,cause='punch',killed=false){
  if(!audioCtx||!started)return;
  const kind=cause==='blade'?'blade':cause==='wall'?'wall':(typeof currentWeapon==='function'&&currentWeapon().id==='bat')?'bat':'fist';
  const sp=pos?audioSpatial(pos,42):{vol:1,pan:0};if(sp.vol<=.004)return;
  const t=audioCtx.currentTime,v=sp.vol*(killed?1.18:1),pan=sp.pan;
  if(kind==='fist'){
    gunThump(t,118,42,.62*v,.30,pan); // chest/body weight
    gunNoiseLayer(t,{type:'lowpass',f0:460,f1:85,q:.6,vol:.58*v,dur:.17,attack:.002,pan}); // flesh body
    gunNoiseLayer(t,{type:'bandpass',f0:1350,f1:700,q:.8,vol:.20*v,dur:.055,attack:.001,pan}); // knuckle slap
    gunNoiseLayer(t+.015,{type:'bandpass',f0:2400,f1:1200,q:.7,vol:.07*v,dur:.10,attack:.008,pan}); // clothes
    if(killed)gunThump(t+.02,84,34,.5*v,.38,pan); // dropping weight, bodyFallSound lands ~370ms later
  }else if(kind==='bat'){
    gunThump(t,96,38,.66*v,.34,pan);
    gunNoiseLayer(t,{type:'bandpass',f0:820,f1:300,q:1.6,vol:.42*v,dur:.13,attack:.0015,pan}); // wood knock
    gunNoiseLayer(t,{type:'lowpass',f0:380,f1:80,q:.6,vol:.5*v,dur:.19,attack:.002,pan});
    gunNoiseLayer(t+.01,{type:'bandpass',f0:2600,f1:1400,q:2.2,vol:.08*v,dur:.07,attack:.001,pan}); // bat ring
    if(killed)gunThump(t+.02,76,32,.52*v,.4,pan);
  }else if(kind==='blade'){
    gunNoiseLayer(t-.03,{type:'highpass',f0:2600,f1:5200,q:.6,vol:.13*v,dur:.11,attack:.012,pan}); // slice
    gunNoiseLayer(t,{type:'lowpass',f0:520,f1:110,q:.6,vol:.34*v,dur:.15,attack:.003,pan}); // wet thud
    gunThump(t,102,46,.34*v,.24,pan);
  }else{ // wall / structure: dull knock, no flesh
    gunThump(t,92,44,.4*v,.22,pan);
    gunNoiseLayer(t,{type:'bandpass',f0:640,f1:260,q:1.1,vol:.3*v,dur:.11,attack:.002,pan});
    gunNoiseLayer(t,{type:'bandpass',f0:2100,f1:1100,q:.8,vol:.07*v,dur:.06,attack:.001,pan});
  }
}
function shoutAt(pos,text,female=false){
  showSubtitle((female?'女性':'男性')+'「'+text+'」',1.5);
  voiceAt(pos,{female,pitch:female?rand(300,380):rand(165,205),dur:Math.min(1.5,.45+text.length*.09),vol:.10,excited:true,maxDist:48});
}
// Subtitle (conversation / announcement), separate from the centre message.
let subtitleTimer=0;
function showSubtitle(text,dur=2.6){
  const el=document.getElementById('subtitle');if(!el)return;
  if(player.mode==='train'&&player.trainCab){dur=Math.min(dur,1.6); // v85 short in the cab
    if(text.length>26)text=text.slice(0,26)+'…';}
  el.textContent=text;el.style.opacity=1;subtitleTimer=dur;
}
// ---- conversations ----
const TALK_LINES={
 street:[
  [['今日、えらい人多いなあ','ほんまや。駅前ずっと混んでる'],['このへん、店増えたよね','前より明るくなった気がする'],
   ['信号、長いなあ','あと少しや、待っとこ'],['帰りに何か買ってこか','たこ焼きの匂いしてきた']],
  [['あの店、並んでたよ','週末はいつもやね'],['自転車、気をつけてや','うん、ありがとう'],
   ['川沿い、風気持ちいいね','夕方はもっときれいやで'],['傘、持ってきた？','折りたたみ入れてる']],
  [['仕事、今日は早いん？','うん、たまには早く帰る'],['明日の予定、どうする？','昼からでええよ'],
   ['あの看板、新しくなった？','先週替わったみたい'],['ちょっと休憩しよか','ベンチ空いてるやん']]],
 phone:[['もしもし、今駅の近く','うん、あと五分くらいで着く'],['それ、今日中で大丈夫？','助かる、ありがとう'],['今、川沿い歩いてる','景色ええよ、送るわ']],
 shop:[[['いらっしゃいませ','これ、温めてもらえますか'],['袋はご利用ですか','大丈夫です、そのままで'],
        ['おすすめはどれですか','今日はこっちが人気です'],['ポイントカードはありますか','アプリに入ってます']],
       [['すみません、あれはどこですか','奥の棚にありますよ'],['これ、最後の一つやね','買っといてよかった'],
        ['レジ、少し並んでるね','すぐ空くと思うよ'],['ありがとうございました','またお越しください']]],
 mall:[[['フードコート、席あるかな','奥のほう見てみよ'],['エスカレーター混んでるね','階段でもええよ'],
        ['この服、色違いある？','店員さんに聞いてみよ'],['買いすぎたかも','必要なものだけやん']]],
 station:[[['次の電車、すぐ来る？','あと二分くらいやね'],['ホーム、風強いね','線路から離れとこ'],
           ['乗り換え、こっちで合ってる？','案内表示見てみよ'],['座れるといいなあ','この時間なら大丈夫かも']]],
 train:[[['次の駅で降りるね','うん、気をつけて'],['窓の外、川が見える','夕日きれいやね'],
         ['忘れ物ない？','大丈夫、持ってる'],['少し眠いわ','着いたら起こすよ']]],
 stall:[[['焼きたてお願いします','少し待ってくださいね'],['ソース多めで','はい、ありがとうございます'],
         ['いい匂いしてるね','お腹すいてきた']]],
 home:[[['テレビ','明日の天気は、晴れのち曇りの予報です'],['テレビ','川沿いの遊歩道では、夕方の散歩を楽しむ人の姿が見られました'],
        ['ラジオ','この時間の交通情報です。都心環状線は順調に流れています']]],
 park:[['あのジェットコースター、すごい回転やね','次はあれ乗ろ'],['地球儀の前で写真撮ろ','パレードももうすぐやで'],['ポップコーンの匂いする','お土産も見てこか']],
 landmark:{
  twin:[['空中庭園、風気持ちいいね','双子の塔の間やからね'],['エレベーター速かった','耳、少しキーンとした']],
  castle:[['鎧、思ったより大きいね','最上階からの眺めもええよ'],['堀の桜、春はきれいやろうね','また来たいね']],
  doton:[['たこ焼き、熱々や','串カツも食べよ'],['船、提灯映ってきれい','写真撮ろか']],
  tower:[['展望台から家見えるかな','あっちが湾やね'],['おみくじ大吉やった','幸運の像も撫でとこ']],
  supertall:[['60階、耳キーンとする','ガラス床は怖いわ'],['城もドームも見える','街が模型みたいやね']],
  dome:[['あと一人！あと一人！','応援すごいなあ'],['球場グルメ美味しい','次の回も楽しみやね']],
  aquarium:[['ジンベエザメでっかい','クラゲもきれいやね'],['ペンギンこっち見てる','餌やりの時間、もうすぐや']],
  ferris:[['一番上、湾が一望やね','夜景もきれいやろうね'],['ゴンドラ少し揺れる','大丈夫、ゆっくりやから']]}
};
let talkCd=2.5,talkQueue=[],talkTimer=0,talkSpeaker=null; // v71 first conversation comes sooner when near people
function queueTalk(lines,speakers,labels){
  talkQueue=lines.map((text,i)=>({text,speaker:speakers[i%speakers.length],label:labels[i%labels.length]}));
  talkTimer=0;
}
function updateConversations(dt){
  if(subtitleTimer>0){subtitleTimer-=dt;if(subtitleTimer<=0){const el=document.getElementById('subtitle');if(el)el.style.opacity=0;}}
  if(!started||player.dead)return;
  if(talkSpeaker){talkSpeaker.talkT=Math.max(0,(talkSpeaker.talkT||0)-dt);if(talkSpeaker.rig)talkSpeaker.rig.talkT=Math.max(0,(talkSpeaker.rig.talkT||0)-dt);}
  if(talkQueue.length){
    talkTimer-=dt;
    if(talkTimer<=0){
      const line=talkQueue.shift();talkSpeaker=line.speaker;
      const pos=line.speaker&&line.speaker.group?line.speaker.group.getWorldPosition(new THREE.Vector3()):player.pos;
      const female=!!(line.speaker&&line.speaker.rig&&line.speaker.rig.female);
      const dur=clamp(.75+line.text.length*.13,1.15,2.6);
      if(line.speaker){line.speaker.talkT=dur;if(line.speaker.rig)line.speaker.rig.talkT=dur;}
      showSubtitle(line.label+'「'+line.text+'」',dur+.25);
      voiceAt(pos,{female,dur:dur*.82,vol:.062,question:/[？?]/.test(line.text),maxDist:19}); // v71 clear up close, fades by ~19m
      talkTimer=dur+.18;
      if(!talkQueue.length)talkCd=rand(4,8); // v71 conversations recur a bit sooner
    }
    return;
  }
  talkCd-=dt;if(talkCd>0)return;
  if(player.wanted>=3||player.panic>0){talkCd=4;return;}
  // context first: shop / mall / train / station / home
  if(player.insideShop>=0){
    const shop=shops[player.insideShop];
    if(shop.clerkVictim&&!shop.clerkVictim.dead&&Math.random()<.62){
      const pair=choice(shop.landmark?(TALK_LINES.landmark[shop.landmark]||TALK_LINES.shop[0]):shop.mall?TALK_LINES.mall:TALK_LINES.shop[0]);
      const cust=(shop.customers||[]).find(c=>c.victim&&!c.victim.dead);
      const clerk={group:shop.clerkRig.group,rig:shop.clerkRig};
      queueTalk(pair,cust?[clerk,{group:cust.rig.group,rig:cust.rig}]:[clerk],[shop.landmark?'スタッフ':'店員','客']);return;
    }
    const custs=(shop.customers||[]).filter(c=>c.victim&&!c.victim.dead);
    if(custs.length>=2){queueTalk(choice(TALK_LINES.shop[1]),custs.slice(0,2).map(c=>({group:c.rig.group,rig:c.rig})),['客','客']);return;}
    talkCd=5;return;
  }
  if(player.mode==='train'&&player.train&&player.train.passengers){
    const ps=player.train.passengers.filter(v=>!v.dead);
    if(ps.length>=2){queueTalk(choice(TALK_LINES.train),ps.slice(0,2).map(v=>({group:v.group,rig:v.rig})),['乗客','乗客']);return;}
    talkCd=6;return;
  }
  if(player.station){
    const ps=stationPeople.filter(p=>p.station===player.station&&!(p.victim&&p.victim.dead));
    if(ps.length>=2){queueTalk(choice(TALK_LINES.station),ps.slice(0,2).map(p=>({group:p.rig.group,rig:p.rig})),['待つ人','待つ人']);return;}
    talkCd=6;return;
  }
  if(player.insideHome){const pair=choice(TALK_LINES.home);queueTalk([pair[1]], [null],[pair[0]]);return;}
  if(PARK.staff.length&&Math.hypot(player.pos.x-PARK.x,player.pos.z-PARK.z)<48){
    const nearPark=PARK.staff.filter(pp=>pp.rig&&pp.rig.group&&pp.rig.group.position.distanceToSquared(player.pos)<144&&!(pp.victim&&pp.victim.dead));
    if(nearPark.length>=2){queueTalk(choice(TALK_LINES.park),nearPark.slice(0,2).map(pp=>({group:pp.rig.group,rig:pp.rig})),['客','客']);return;}
    if(nearPark.length===1){queueTalk(choice(TALK_LINES.park),[nearPark[0],nearPark[0]].map(pp=>({group:pp.rig.group,rig:pp.rig})),['客','客']);return;}
  }
  // street: nearest calm pair, or a phone call
  const near=peds.filter(p=>!p.dead&&p.panic<=0&&p.flee<=0&&p.group.position.distanceToSquared(player.pos)<169) // v71 within 13m
    .sort((a,b)=>a.group.position.distanceToSquared(player.pos)-b.group.position.distanceToSquared(player.pos));
  if(near.length&&near[0].phone&&Math.random()<.35){
    queueTalk(choice(TALK_LINES.phone),[near[0]],['電話中']);return;
  }
  for(let i=0;i<Math.min(near.length,6);i++)for(let j=i+1;j<Math.min(near.length,8);j++){
    if(near[i].group.position.distanceToSquared(near[j].group.position)<20){
      const set=choice(TALK_LINES.street);
      queueTalk(choice(set),[near[i],near[j]],['歩行者','歩行者']);
      near[i].pause=Math.max(near[i].pause||0,2.2);near[j].pause=Math.max(near[j].pause||0,2.2);
      return;
    }
  }
  talkCd=rand(1.2,3); // v71 retry sooner while walking among people
}
// ---- ambient scheduler: BGM, register, birds, passing cars, footsteps ----
let ambSchedT=0,bgmStep=0,registerCd=6,birdCd=3,stepNpcCd=0;
const BGM_CHORDS=[[220,261.6,329.6,392],[174.6,220,261.6,329.6],[130.8,196,261.6,329.6],[196,246.9,293.7,349.2]];const BGM_MEL=[659.3,587.3,523.3,587.3,784,659.3,587.3,523.3];
function updateAmbientSounds(dt,day){
  if(!audioCtx||!started)return;
  ambSchedT-=dt;registerCd-=dt;birdCd-=dt;stepNpcCd-=dt;
  const indoors=player.insideShop>=0||player.insideHome;
  if(ambSchedT<=0){
    ambSchedT=.42;
    // soft shop BGM (music-box-ish), only indoors in a shop/mall
    if(player.insideShop>=0){
      // modern city-pop/lo-fi pad: Am7-Fmaj7-Cmaj7-G6, soft piano-ish melody
      const step=bgmStep++,chord=BGM_CHORDS[Math.floor(step/4)%BGM_CHORDS.length];
      if(step%4===0){for(const f of chord)toneAt(player.pos,f,1.9,'triangle',.0075,0,30);
        toneAt(player.pos,chord[0]/2,1.9,'sine',.012,0,30);}
      if(step%2===0)toneAt(player.pos,BGM_MEL[step%BGM_MEL.length],.7,'sine',.011,0,30);
      noiseAt(player.pos,.05,.004,6500,30,0,'bandpass'); // brushed hat
    }
    // distant city details: crossing chime / construction / siren far away
    if(!indoors&&player.mode!=='train'&&Math.random()<.045){ // v71 distant details rarer
      const a=rand(Math.PI*2),pos=new THREE.Vector3(player.pos.x+Math.cos(a)*rand(35,70),0,player.pos.z+Math.sin(a)*rand(35,70));
      const kind=Math.random();
      if(kind<.4){toneAt(pos,880,.16,'sine',.014,0,80);toneAt(pos,880,.16,'sine',.014,0,80,.24);}
      else if(kind<.7)noiseAt(pos,.09,.02,900,80); // v71 construction clank, quiet
      else{toneAt(pos,720,.5,'sine',.008,260,90);toneAt(pos,980,.5,'sine',.007,-260,90,.5);}
    }
    // water lapping near bay / rivers / canal
    const nearWater=player.pos.x<GEO.bayX+55||Math.abs(player.pos.z-GEO.yodo.center)<70||Math.abs(player.pos.z-GEO.yamato.center)<70||Math.abs(player.pos.x-GEO.canal.center)<60;
    if(nearWater&&!indoors)noiseAt(player.pos,1.1,.010,520,40,0,'bandpass'); // v71
  }
  if(player.insideShop>=0&&registerCd<=0){
    registerCd=rand(5,11);
    const shop=shops[player.insideShop],pos=shop.counterPos||player.pos;
    toneAt(pos,1568,.09,'square',.022,0,26);toneAt(pos,2093,.12,'square',.018,0,26,.11);
    noiseAt(pos,.18,.018,3200,26,.2,'bandpass'); // bag / receipt
    if(Math.random()<.5)voiceAt(pos,{female:Math.random()<.6,dur:.7,vol:.035,maxDist:22});
  }
  if(birdCd<=0){
    birdCd=rand(2.5,7);
    if(day>.35&&worldState.rainAmount<.3&&!indoors&&player.mode!=='train'){
      const a=rand(Math.PI*2),pos=new THREE.Vector3(player.pos.x+Math.cos(a)*rand(10,30),6,player.pos.z+Math.sin(a)*rand(10,30));
      const f=rand(2400,3600),n=2+(Math.random()*3|0);
      for(let i=0;i<n;i++)toneAt(pos,f*rand(.92,1.1),.09,'sine',.011,-f*.28,45,i*.16); // v71
    }else if(day<.25&&worldState.rainAmount<.2&&!indoors){
      // evening insects, very quiet
      for(let i=0;i<4;i++)toneAt(player.pos,rand(4200,4800),.06,'sine',.006,0,30,i*.11);
    }
  }
  // nearby pedestrian footsteps / clothing, throttled
  if(stepNpcCd<=0&&player.mode==='walk'&&!indoors){
    stepNpcCd=.5;
    let best=null,bd=64;
    for(const p of peds){if(p.dead||p.currentSpeed<.4)continue;const d=p.group.position.distanceToSquared(player.pos);if(d<bd){bd=d;best=p;}}
    if(best){noiseAt(best.group.position,.05,.02,700,12);noiseAt(best.group.position,.04,.012,1500,12,.28,'bandpass');} // v71
  }
}

// Effects
const effects=[];
const tracerMat=new THREE.LineBasicMaterial({color:0xffe28a,transparent:true,opacity:.95});
const puffGeo=new THREE.SphereGeometry(.09,7,6),puffMats=new Map();
function tracer(from,to,color=0xffe28a,radius=.020){
  const dir=to.clone().sub(from),len=Math.max(.01,dir.length());
  const geo=new THREE.CylinderGeometry(radius,radius,len,6,1,true);
  const mat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.96,depthWrite:false});
  const line=new THREE.Mesh(geo,mat);
  line.position.copy(from).addScaledVector(dir,.5);
  line.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
  line.renderOrder=7;scene.add(line);
  effects.push({obj:line,life:.10,maxLife:.10,disposeGeo:true,disposeMat:true,baseOpacity:.96});
}
function puff(pos,color=0xcccccc,n=10,speed=2.4){
  if(effects.length>110)return;
  if(!puffMats.has(color))puffMats.set(color,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.82}));
  for(let i=0;i<n;i++){
    const m=new THREE.Mesh(puffGeo,puffMats.get(color));
    const sc=rand(.55,1.45);m.scale.set(sc,sc,sc);
    m.position.copy(pos);scene.add(m);
    const life=rand(.35,.75);
    effects.push({obj:m,life,maxLife:life,baseScale:sc,vel:new THREE.Vector3(rand(-speed,speed),rand(.5,speed),rand(-speed,speed))});
  }
}
const rippleGeo=new THREE.RingGeometry(.42,.5,20);
function ripple(x,y,z){
  if(effects.length>120)return;
  const mat=new THREE.MeshBasicMaterial({color:0xcfe6f2,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide});
  const m=new THREE.Mesh(rippleGeo,mat);m.rotation.x=-Math.PI/2;m.position.set(x,y,z);
  const sc=rand(.5,1.15);m.scale.set(sc,sc,sc);scene.add(m);
  const life=rand(.55,.9);
  effects.push({obj:m,life,maxLife:life,grow:rand(1.7,2.7),disposeMat:true,baseOpacity:.5});
}
// Visible impact feedback: exact hit point ring, sparks/dust/blood, persistent
// bullet-hole / crack / dent / scorch decals (capped for phone performance).
const decalGeo=planeGeo(1,1);
function decalTexture(draw){return canvasTex(128,128,(x,w,h)=>{x.clearRect(0,0,w,h);draw(x,w,h);});}
const decalMats={
  hole:new THREE.MeshBasicMaterial({map:decalTexture((x,w,h)=>{const g=x.createRadialGradient(64,64,2,64,64,34);g.addColorStop(0,'rgba(8,8,8,.96)');g.addColorStop(.32,'rgba(25,22,20,.88)');g.addColorStop(.62,'rgba(70,64,58,.42)');g.addColorStop(1,'rgba(70,64,58,0)');x.fillStyle=g;x.beginPath();x.arc(64,64,34,0,7);x.fill();x.strokeStyle='rgba(20,18,16,.72)';x.lineWidth=3;for(let i=0;i<7;i++){const a=i/7*Math.PI*2+.4;x.beginPath();x.moveTo(64+Math.cos(a)*8,64+Math.sin(a)*8);x.lineTo(64+Math.cos(a)*rand(30,52),64+Math.sin(a)*rand(30,52));x.stroke();}}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),
  crack:new THREE.MeshBasicMaterial({map:decalTexture((x,w,h)=>{x.strokeStyle='rgba(235,248,255,.92)';x.lineWidth=2.4;for(let i=0;i<11;i++){const a=i/11*Math.PI*2;x.beginPath();x.moveTo(64,64);let px=64,py=64;for(let s=0;s<3;s++){px+=Math.cos(a+rand(-.22,.22))*rand(13,22);py+=Math.sin(a+rand(-.22,.22))*rand(13,22);x.lineTo(px,py);}x.stroke();}for(const r of[18,34,50]){x.beginPath();x.arc(64,64,r,rand(3),rand(3)+rand(2.4,4.6));x.stroke();}x.fillStyle='rgba(255,255,255,.95)';x.beginPath();x.arc(64,64,5,0,7);x.fill();}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),
  dent:new THREE.MeshBasicMaterial({map:decalTexture((x,w,h)=>{const g=x.createRadialGradient(52,50,4,64,64,58);g.addColorStop(0,'rgba(255,255,255,.34)');g.addColorStop(.35,'rgba(20,20,22,.58)');g.addColorStop(.72,'rgba(10,10,12,.30)');g.addColorStop(1,'rgba(10,10,12,0)');x.fillStyle=g;x.beginPath();x.arc(64,64,58,0,7);x.fill();x.fillStyle='rgba(5,5,6,.94)';x.beginPath();x.arc(64,64,8,0,7);x.fill();x.strokeStyle='rgba(230,235,238,.55)';x.lineWidth=2;for(let i=0;i<6;i++){const a=rand(Math.PI*2);x.beginPath();x.moveTo(64+Math.cos(a)*10,64+Math.sin(a)*10);x.lineTo(64+Math.cos(a)*rand(28,54),64+Math.sin(a)*rand(28,54));x.stroke();}}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),
  blood:new THREE.MeshBasicMaterial({map:decalTexture((x,w,h)=>{for(let i=0;i<24;i++){const a=rand(Math.PI*2),d=rand(4,48);x.fillStyle=`rgba(${120+rand(55)|0},12,18,${rand(.45,.92)})`;x.beginPath();x.arc(64+Math.cos(a)*d,64+Math.sin(a)*d,rand(2,13),0,7);x.fill();}}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),
  scorch:new THREE.MeshBasicMaterial({map:decalTexture((x,w,h)=>{const g=x.createRadialGradient(64,64,3,64,64,62);g.addColorStop(0,'rgba(5,5,5,.96)');g.addColorStop(.48,'rgba(18,14,12,.82)');g.addColorStop(.78,'rgba(55,38,26,.38)');g.addColorStop(1,'rgba(55,38,26,0)');x.fillStyle=g;x.beginPath();x.arc(64,64,62,0,7);x.fill();
    // soot streaks rising from the burn centre
    for(let i=0;i<9;i++){const sx=34+rand(60);const lg=x.createLinearGradient(sx,70,sx+rand(-8,8),6);lg.addColorStop(0,'rgba(10,9,8,.55)');lg.addColorStop(1,'rgba(10,9,8,0)');x.fillStyle=lg;x.fillRect(sx,6,rand(3,9),64);}}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),
  // v68: paint peel / scrape streaks with bare-metal glints
  scratch:new THREE.MeshBasicMaterial({map:decalTexture((x,w,h)=>{for(let i=0;i<16;i++){const y=18+rand(92),x0=8+rand(30),len=rand(45,105);
      x.strokeStyle=`rgba(18,18,20,${rand(.35,.75)})`;x.lineWidth=rand(2.5,6);x.beginPath();x.moveTo(x0,y);x.lineTo(x0+len,y+rand(-9,9));x.stroke();
      x.strokeStyle=`rgba(225,232,238,${rand(.4,.85)})`;x.lineWidth=rand(.8,1.8);x.beginPath();x.moveTo(x0,y-2);x.lineTo(x0+len*.92,y+rand(-9,9)-2);x.stroke();}
    for(let i=0;i<26;i++){x.fillStyle=`rgba(30,30,32,${rand(.3,.8)})`;x.beginPath();x.arc(rand(w),rand(h),rand(1,3.4),0,7);x.fill();}}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),
  // v68: chipped concrete / plaster crater with radiating cracks
  chip:new THREE.MeshBasicMaterial({map:decalTexture((x,w,h)=>{for(let i=0;i<14;i++){const a=rand(Math.PI*2),d=rand(4,30);
      x.fillStyle=`rgba(${140+rand(50)|0},${132+rand(42)|0},${118+rand(36)|0},${rand(.35,.8)})`;
      x.beginPath();x.arc(64+Math.cos(a)*d,64+Math.sin(a)*d,rand(4,15),0,7);x.fill();}
    const g=x.createRadialGradient(64,64,1,64,64,26);g.addColorStop(0,'rgba(12,11,10,.95)');g.addColorStop(.55,'rgba(52,48,44,.75)');g.addColorStop(1,'rgba(52,48,44,0)');
    x.fillStyle=g;x.beginPath();x.arc(64,64,26,0,7);x.fill();
    x.strokeStyle='rgba(35,32,30,.8)';for(let i=0;i<9;i++){const a=i/9*Math.PI*2+rand(.4);x.lineWidth=rand(1,2.4);
      x.beginPath();x.moveTo(64+Math.cos(a)*10,64+Math.sin(a)*10);
      x.lineTo(64+Math.cos(a)*rand(34,60),64+Math.sin(a)*rand(34,60));x.stroke();}}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),
};
const impactDecals=[];
function hitNormal(hit){
  if(hit&&hit.face&&hit.object){
    const n=hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    if(n.lengthSq()>.01)return n;
  }
  return new THREE.Vector3(0,1,0);
}
function addDecal(hit,kind='hole',size=.42){
  if(!hit||!hit.point)return null;
  const parent=(hit.object&&hit.object.userData.decalParent)||scene;
  const normal=hitNormal(hit);
  const point=hit.point.clone().addScaledVector(normal,.028);
  const decal=new THREE.Mesh(decalGeo,(decalMats[kind]||decalMats.hole).clone()); // v68 clone so each mark can fade on its own
  decal.userData.born=performance.now()/1000;decal.userData.kind=kind;
  decal.scale.set(size,size,1);decal.renderOrder=5;
  const worldQuat=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
  const spin=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),rand(Math.PI*2));
  worldQuat.multiply(spin);
  parent.updateMatrixWorld(true);
  decal.position.copy(parent===scene?point:parent.worldToLocal(point.clone()));
  if(parent!==scene){
    const parentQuat=new THREE.Quaternion();parent.getWorldQuaternion(parentQuat);
    decal.quaternion.copy(parentQuat.invert().multiply(worldQuat));
    const parentScale=new THREE.Vector3();parent.getWorldScale(parentScale);
    decal.scale.set(size/Math.max(.001,parentScale.x),size/Math.max(.001,parentScale.y),1);
  }else decal.quaternion.copy(worldQuat);
  parent.add(decal);impactDecals.push(decal);
  while(impactDecals.length>230){const old=impactDecals.shift();old.parent?.remove(old);old.material?.dispose?.();}
  return decal;
}
const brokenGlass=[];
function registerGlassHit(hit){
  // v68: repeated hits shatter shop/building glass out; it is repaired
  // after a while or once the player has left the area.
  const mesh=hit?.object;if(!mesh||mesh.userData.kind!=='glass')return;
  mesh.userData.glassHits=(mesh.userData.glassHits||0)+1;
  if(mesh.userData.glassHits>=3&&mesh.visible){
    mesh.visible=false;puff(hit.point,0xd9f2ff,22,3.6);noiseBurst(.3,.26,2800);
    brokenGlass.push({mesh,at:performance.now()/1000,pos:hit.point.clone()});
    addCombo('ガラスを割った！',300);
  }
}
function updateDecals(dt,now){
  // v68: marks stay where they were made, then fade out when old or far
  // away so the decal count (and memory) stays bounded on a phone.
  for(let i=impactDecals.length-1;i>=0;i--){
    const d=impactDecals[i],age=now-(d.userData.born||now);
    let fade=0;
    if(age>170)fade=dt*.05;
    else if(age>45&&d.parent===scene&&d.position.distanceToSquared(player.pos)>67600)fade=dt*.08; // >260m
    if(fade>0){
      d.material.opacity=Math.max(0,(d.material.opacity??1)-fade);
      if(d.material.opacity<=.04){impactDecals.splice(i,1);d.parent?.remove(d);d.material.dispose();continue;}
    }
  }
  for(let i=brokenGlass.length-1;i>=0;i--){
    const b=brokenGlass[i];
    if(now-b.at>110||b.pos.distanceToSquared(player.pos)>57600){
      b.mesh.visible=true;b.mesh.userData.glassHits=0;brokenGlass.splice(i,1);
    }
  }
}
function addGroundDecal(pos,kind='blood',size=1.1){
  const fake={point:pos.clone(),face:{normal:new THREE.Vector3(0,1,0)},object:{userData:{},matrixWorld:new THREE.Matrix4()}};
  return addDecal(fake,kind,size);
}
function impactRing(point,normal,color=0xffe28a,size=.34){
  if(effects.length>130)return;
  const mat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.95,depthWrite:false,side:THREE.DoubleSide});
  const ring=new THREE.Mesh(new THREE.RingGeometry(.72,1,24),mat);
  ring.position.copy(point).addScaledVector(normal,.045);
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
  ring.scale.setScalar(size);ring.renderOrder=6;scene.add(ring);
  effects.push({obj:ring,life:.22,maxLife:.22,grow:5.2,disposeGeo:true,disposeMat:true,baseOpacity:.95});
  const flash=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false}));
  flash.position.copy(point).addScaledVector(normal,.06);flash.renderOrder=6;scene.add(flash);
  effects.push({obj:flash,life:.11,maxLife:.11,grow:3.4,disposeGeo:true,disposeMat:true,baseOpacity:.9});
}
function spawnImpact(hit,weapon=null,scale=1){
  if(!hit||!hit.point)return;
  const u=hit.object?hit.object.userData:{};
  const kind=u.ped||u.victim||u.officer?'person':u.breakable?'breakable':u.kind||'structure';
  const point=hit.point,normal=hitNormal(hit);
  const big=weapon&&(weapon.id==='sniper'||weapon.id==='shotgun'||weapon.id==='rocket')?1.45:1;
  if(kind==='person'){
    puff(point,0xa51f24,Math.round(13*scale),2.5);puff(point,0x6e1116,7,1.7);
    impactRing(point,normal,0xff4b4b,.30*big);
    addGroundDecal(new THREE.Vector3(point.x,Math.max(.035,player.insideShop>=0?.035:groundHeight(point,point.y,false)+.035),point.z),'blood',rand(.75,1.25)*big);
  }else if(kind==='water'){
    puff(point,0xe8f6ff,15,2.8);puff(point,0x7fc4e8,9,2.0);ripple(point.x,point.y+.04,point.z);
    impactRing(point,new THREE.Vector3(0,1,0),0xbfeaff,.42);
  }else if(kind==='carGlass'||kind==='glass'){
    puff(point,0xd9f2ff,13,2.7);puff(point,0xffffff,6,3.4);
    addDecal(hit,'crack',.78*big);impactRing(point,normal,0xd9f2ff,.36*big);
    if(kind==='glass')registerGlassHit(hit); // v68 shatter after repeated hits
    noiseBurst(.16,.20,3200);
  }else if(kind==='car'||kind==='train'||kind==='aircraft'||kind==='boat'||kind==='bike'){
    puff(point,0xffd27a,13,3.4);puff(point,0xfff3b0,6,4.2);puff(point,0x555555,5,1.5);
    addDecal(hit,'dent',.62*big);
    const sp=point.clone();sp.y=Math.max(.25,sp.y-.16);
    addDecal(fakeHit(sp,normal,(hit.object&&hit.object.userData.decalParent)||scene),'scratch',.85*big); // v68 paint peel
    impactRing(point,normal,0xffd27a,.38*big);
    noiseBurst(.10,.18,1500);
  }else if(kind==='breakable'){
    puff(point,0xd8c9a8,12,2.6);puff(point,0x9a6b3a,7,2.2);
    impactRing(point,normal,0xffd23f,.34*big);
  }else if(kind==='road'||kind==='ground'||kind==='shopFloor'){
    puff(point,0x8d9299,10,2.4);puff(point,0xd8d2c4,8,1.9);puff(point,0x33383d,5,1.5);
    addDecal(hit,'hole',.46*big);impactRing(point,normal,0xffe28a,.36*big);
  }else{
    // building / shop / structure / stall / vending machine / rail structure
    puff(point,0xd8d2c4,13,2.6);puff(point,0x9a9488,8,2.1);puff(point,0xffd27a,4,3.0);
    addDecal(hit,'chip',.72*big); // v68 chipped crater + cracks
    addDecal(hit,'hole',.40*big);
    if(kind==='shop'&&hit.object&&point.y>2.1)hit.object.matrixAutoUpdate=true;hit.object.rotation.z=clamp((hit.object.rotation.z||0)+rand(-.05,.05),-.14,.14); // sign knocked askew (unfreeze its matrix)
    impactRing(point,normal,0xffe28a,.38*big);
  }
}
// Projectiles (rocket / grenade / molotov) and lingering fire patches.
const projectiles=[],firePatches=[];
function spawnProjectile(kind,origin,dir,weapon){
  let mesh;
  if(kind==='rocket'){
    mesh=new THREE.Group();
    const body=cyl(.085,.085,.72,weaponMats.olive,0,0,0,mesh,12);body.rotation.x=Math.PI/2;
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.09,.28,12),weaponMats.dark);tip.position.z=.48;tip.rotation.x=Math.PI/2;mesh.add(tip);
    const flame=new THREE.Mesh(new THREE.ConeGeometry(.11,.42,12),new THREE.MeshBasicMaterial({color:0xff8a1f,transparent:true,opacity:.95}));
    flame.position.z=-.55;flame.rotation.x=-Math.PI/2;mesh.add(flame);
  }else if(kind==='molotov'){
    mesh=buildWeaponModel('molotov',.9);
  }else{
    mesh=buildWeaponModel('grenade',.95);
  }
  mesh.position.copy(origin);scene.add(mesh);
  const speed=kind==='rocket'?58:kind==='grenade'?24:22;
  const vel=dir.clone().multiplyScalar(speed);
  if(kind!=='rocket')vel.y+=5.2;
  projectiles.push({kind,mesh,vel,life:kind==='grenade'?2.15:5.5,weapon,spin:rand(7,13),trail:0});
}
function explodeProjectile(p,pos){
  if(p.kind==='rocket'){explodeAt(pos,8.8);addGroundDecal(new THREE.Vector3(pos.x,Math.max(.04,groundHeight(pos,pos.y,false)+.04),pos.z),'scorch',3.6);return;}
  if(p.kind==='grenade'){explodeAt(pos,7.6);addGroundDecal(new THREE.Vector3(pos.x,Math.max(.04,groundHeight(pos,pos.y,false)+.04),pos.z),'scorch',2.8);return;}
  // molotov
  puff(pos,0xff7a18,26,4.2);puff(pos,0xffd23f,16,3.2);puff(pos,0x333333,12,2.2);
  noiseBurst(.38,.30,700);beep(180,.28,'sawtooth',.09,-90);shake=Math.min(1,shake+.28);
  spawnFirePatch(pos,3.4,7.5);
  witnessCrime(pos,{key:'violence',stars:1,cap:4,sound:58,label:'火炎瓶'});panicAround(pos,44,'fire');
}
function spawnFirePatch(pos,radius=3.2,duration=7){
  const y=Math.max(.06,groundHeight(pos,pos.y,false)+.06);
  const center=new THREE.Vector3(pos.x,y,pos.z);
  const mat=new THREE.MeshBasicMaterial({color:0xff6a12,transparent:true,opacity:.42,depthWrite:false,side:THREE.DoubleSide});
  const disc=new THREE.Mesh(new THREE.CircleGeometry(radius,28),mat);
  disc.rotation.x=-Math.PI/2;disc.position.copy(center);disc.renderOrder=4;scene.add(disc);
  addGroundDecal(center.clone().setY(y-.015),'scorch',radius*1.65);
  firePatches.push({pos:center,radius,life:duration,maxLife:duration,disc,tick:0});
  while(firePatches.length>14){const old=firePatches.shift();scene.remove(old.disc);old.disc.geometry.dispose();old.disc.material.dispose();}
}
function updateProjectiles(dt){
  const ray=new THREE.Raycaster();
  for(let i=projectiles.length-1;i>=0;i--){
    const p=projectiles[i];p.life-=dt;p.trail-=dt;
    if(p.kind!=='rocket')p.vel.y-=17.5*dt;
    const step=p.vel.clone().multiplyScalar(dt);
    const dist=step.length();
    let exploded=false;
    if(dist>.001){
      ray.set(p.mesh.position,step.clone().normalize());ray.far=dist+.25;
      const hits=ray.intersectObjects(shootables,false).filter(h=>h.distance>.18&&!h.object.userData.ped&&!h.object.userData.victim);
      if(hits.length){
        const hit=hits[0];
        if(p.kind==='grenade'&&p.life>.55&&hitNormal(hit).y>.55){
          p.mesh.position.copy(hit.point).add(new THREE.Vector3(0,.14,0));
          p.vel.y=Math.abs(p.vel.y)*.38;p.vel.x*=.62;p.vel.z*=.62;
          noiseBurst(.07,.10,900);
        }else{
          spawnImpact(hit,p.weapon,1.25);
          explodeProjectile(p,hit.point.clone());
          exploded=true;
        }
      }
    }
    if(!exploded){
      p.mesh.position.add(step);
      const gy=groundHeight(p.mesh.position,p.mesh.position.y,false);
      if(p.mesh.position.y<=gy+.12){
        p.mesh.position.y=gy+.12;
        if(p.kind==='grenade'&&p.life>.55){p.vel.y=Math.abs(p.vel.y)*.36;p.vel.x*=.6;p.vel.z*=.6;noiseBurst(.07,.10,900);}
        else{explodeProjectile(p,p.mesh.position.clone());exploded=true;}
      }
    }
    if(!exploded&&p.life<=0){explodeProjectile(p,p.mesh.position.clone());exploded=true;}
    if(exploded){scene.remove(p.mesh);projectiles.splice(i,1);continue;}
    if(p.kind==='rocket'){
      p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      if(p.trail<=0){p.trail=.035;puff(p.mesh.position.clone(),0xd8dde2,2,.65);puff(p.mesh.position.clone(),0xff9a2e,1,.8);}
    }else{
      p.mesh.rotation.x+=p.spin*dt;p.mesh.rotation.z+=p.spin*.63*dt;
      if(p.kind==='molotov'&&p.trail<=0){p.trail=.05;puff(p.mesh.position.clone(),0xff8a1f,2,.7);}
    }
  }
}
function updateFirePatches(dt){
  for(let i=firePatches.length-1;i>=0;i--){
    const f=firePatches[i];f.life-=dt;f.tick-=dt;
    f.disc.material.opacity=.16+.30*clamp(f.life/f.maxLife,0,1);
    if(Math.random()<dt*22)puff(f.pos.clone().add(new THREE.Vector3(rand(-f.radius,f.radius)*.72,.18,rand(-f.radius,f.radius)*.72)),Math.random()<.55?0xff7a18:0xffd23f,2,1.5);
    if(Math.random()<dt*5)puff(f.pos.clone().add(new THREE.Vector3(rand(-1,1),.7,rand(-1,1))),0x333333,1,1.0);
    if(f.tick<=0){
      f.tick=.55;
      for(const ped of peds)if(!ped.dead&&ped.group.position.distanceTo(f.pos)<f.radius)hitPed(ped,17,'fire',f.pos);
      for(const v of victims)if(!v.dead&&victimWorldPos(v).distanceTo(f.pos)<f.radius)hitVictim(v,17,'fire',f.pos);
      for(const a of animals)if(!a.dead&&a.obj.g.position.distanceTo(f.pos)<f.radius)hitAnimal(a,17,'fire');
      for(const o of officers)if(!o.dead&&o.group.position.distanceTo(f.pos)<f.radius)hitOfficer(o,17,'fire',f.pos);
      for(const car of cars)if(!car.dead&&car.group.position.distanceTo(f.pos)<f.radius+1.4)damageCar(car,9,f.pos.clone().add(new THREE.Vector3(0,.5,0)),'fire');
      for(const item of breakables)if(!item.dead&&item.group.position.distanceTo(f.pos)<f.radius)damageBreakable(item,24,'fire');
      if(player.pos.distanceTo(f.pos)<f.radius&&player.mode!=='train')damagePlayer(5,'炎に巻き込まれた。');
    }
    if(f.life<=0){scene.remove(f.disc);f.disc.geometry.dispose();f.disc.material.dispose();firePatches.splice(i,1);}
  }
}

function killPed(ped,cause){
  if(ped.dead)return;ped.dead=true;ped.deadT=rand(38,52);ped.gone=false;
  bodyFallSound(ped.group.position,cause,cause==='car'||cause==='blast'?300:380);
  panicAround(ped.group.position,44,cause==='car'?'car':'gun');
  addGroundDecal(new THREE.Vector3(ped.group.position.x,.04,ped.group.position.z),'blood',rand(1.1,1.6));ped.fall=0;ped.flee=0;ped.panic=0;ped.crouch=0;ped.stumble=0;ped.recordT=0;ped.reportT=0;ped.rig.crouchAmt=0;player.money+=Math.floor(rand(300,1800));
  witnessCrime(ped.group.position,{key:'violence',stars:1,cap:5,sound:cause==='blast'?88:cause==='gun'?62:cause==='car'||cause==='bike'?46:cause==='fire'?52:20,
    label:cause==='car'||cause==='bike'?'人をひくところ':cause==='punch'?'殴るところ':cause==='blast'?'爆発':'人を撃つところ',excludePed:ped});
  message(cause==='car'?'人をひいた':cause==='punch'?'殴り倒した':cause==='blast'?'爆発に巻き込んだ':'人を倒した');
}

// Collision / height helpers
function railDeckHeight(pos,currentY){
  // Walking on the track itself: the deck follows every line, so entering
  // the tracks never drops the player through the world or traps them.
  if(!(currentY>2.2||currentY<-2.2))return null;
  let best=null,bd=5.6;
  for(const line of railLines){
    if(Math.abs(currentY-(line.y+.15))>3.4)continue;
    for(const seg of line.segs){
      const r=distToSegment(pos.x,pos.z,seg.a[0],seg.a[1],seg.b[0],seg.b[1]);
      if(r.dist<bd){bd=r.dist;best=line.y+.15;}
    }
  }
  return best;
}
function stationLocal(st,pos){
  const dx=pos.x-st.x,dz=pos.z-st.z;
  return {along:dx*st.tx+dz*st.tz,across:dx*st.nx+dz*st.nz};
}
function groundHeight(pos,currentY,elevated){
  if(typeof player!=='undefined'&&player.deck&&pos===player.pos)return player.deck.y;
  if(typeof player!=='undefined'&&player.station&&pos===player.pos){
    const st=player.station,{along,across}=stationLocal(st,pos),aa=Math.abs(across),al=Math.abs(along);
    if(al<=32&&aa>3.0&&aa<4.4)return lerp(st.line.y+.15,st.platformY,(aa-3.0)/1.4); // step up deck->platform
    if(al<=29.5&&aa>=3.2&&aa<=8.9)return st.platformY; // platform strip (both sides)
    if(aa<=5.4)return st.line.y+.15; // track deck, any distance along the line
    if(st.line.type==='subway')return st.platformY; // tunnel walls (clamped in update)
    return 0; // jumped off the elevated platform side/end: fall to the street
  }
  const deck=railDeckHeight(pos,currentY);
  if(deck!==null)return deck;
  const exp=expresswayInfo(pos.x,pos.z);
  // v56: take the higher surface at ramp/deck junctions so a full loop
  // never dips where a ramp peels off; widths match the visual deck (17m).
  const onRampSurface=exp.ramp.dist<5.6&&(elevated||Math.abs(currentY-exp.ramp.height)<3.6); // v68 matches narrower ramp
  const onDeckSurface=elevated&&exp.deckDist<8.6;
  if(onRampSurface&&onDeckSurface){
    // Merge wedge: blend deck->ramp by which centreline we are closer to,
    // so neither driving the loop past a junction nor peeling off down a
    // ramp has a height step.
    const w=clamp((exp.deckDist-exp.ramp.dist+2)/4,0,1);
    return lerp(EXP_H,exp.ramp.height,w);
  }
  if(onRampSurface)return exp.ramp.height;
  if(onDeckSurface)return EXP_H;
  return 0;
}
function resolveCollisions(pos,radius,elevated,allowWater=false){
  if(typeof player!=='undefined'&&player.deck&&pos===player.pos){
    const d=player.deck;
    if(d.r){const dx=pos.x-d.x,dz=pos.z-d.z,dist=Math.hypot(dx,dz);
      if(dist>d.r){pos.x=d.x+dx/dist*d.r;pos.z=d.z+dz/dist*d.r;}}
    else{pos.x=clamp(pos.x,d.x-d.hx,d.x+d.hx);pos.z=clamp(pos.z,d.z-d.hz,d.z+d.hz);}
    return;
  }
  pos.x=clamp(pos.x,-WORLD,WORLD);pos.z=clamp(pos.z,-WORLD,WORLD);
  if(elevated){
    const exp=expresswayInfo(pos.x,pos.z);
    // Stay on whichever surface we are actually over (deck wins near a
    // junction); guard at the guard-rail line, not 4m past the deck edge.
    const onDeck=exp.deckDist<=exp.ramp.dist+2.5;
    const nearest=onDeck?exp.nearest:exp.ramp;
    const dist=onDeck?exp.deckDist:exp.ramp.dist;
    const limit=onDeck?7.9:4.9; // v68 ramp guard-rail line
    if(dist>limit){
      const pull=(dist-limit)/dist;
      pos.x+=(nearest.x-pos.x)*pull;pos.z+=(nearest.z-pos.z)*pull;
    }
    return;
  }
  const onPlatform=typeof player!=='undefined'&&pos===player.pos&&(player.station||player.train);
  // Loose collision: boxes are inset so alleys/gaps stay passable, and
  // anything clearly above street level (jump / platform / low flight)
  // is not blocked by ground-level walls. Two passes prevent corner traps.
  if(!onPlatform&&(pos.y??0)<3.2)for(let pass=0;pass<2;pass++)for(const c of colliders){
    const inset=Math.min(.38,(c.maxX-c.minX)*.18,(c.maxZ-c.minZ)*.18);
    const minX=c.minX+inset,maxX=c.maxX-inset,minZ=c.minZ+inset,maxZ=c.maxZ-inset;
    if(pos.x<minX-radius||pos.x>maxX+radius||pos.z<minZ-radius||pos.z>maxZ+radius)continue;
    const nx=clamp(pos.x,minX,maxX),nz=clamp(pos.z,minZ,maxZ);
    const dx=pos.x-nx,dz=pos.z-nz,d2=dx*dx+dz*dz;
    if(d2<radius*radius){
      if(d2>0.0001){const d=Math.sqrt(d2);pos.x=nx+dx/d*radius;pos.z=nz+dz/d*radius;}
      else{
        const left=Math.abs(pos.x-minX),right=Math.abs(maxX-pos.x),top=Math.abs(pos.z-minZ),bot=Math.abs(maxZ-pos.z);
        const m=Math.min(left,right,top,bot);
        if(m===left)pos.x=minX-radius;else if(m===right)pos.x=maxX+radius;else if(m===top)pos.z=minZ-radius;else pos.z=maxZ+radius;
      }
    }
  }
  // Water: bay / Yodo / Yamato / canal, except bridges and the port causeway.
  if(!allowWater&&!onPlatform&&isWaterAt(pos.x,pos.z)&&!isBridgeAt(pos.x,pos.z)){
    if(pos.x<GEO.bayX)pos.x=GEO.bayX+radius;
    else if(pos.z>GEO.yodo.min&&pos.z<GEO.yodo.max)pos.z=(pos.z<GEO.yodo.center?GEO.yodo.min-radius:GEO.yodo.max+radius);
    else if(pos.z>GEO.yamato.min&&pos.z<GEO.yamato.max)pos.z=(pos.z<GEO.yamato.center?GEO.yamato.min-radius:GEO.yamato.max+radius);
    else if(pos.x>GEO.canal.min&&pos.x<GEO.canal.max)pos.x=(pos.x<GEO.canal.center?GEO.canal.min-radius:GEO.canal.max+radius);
    else if(pos.z>GEO.doton.minZ&&pos.z<GEO.doton.maxZ)pos.z=(pos.z<GEO.doton.center?GEO.doton.minZ-radius:GEO.doton.maxZ+radius);
  }
}
// Breakable street props: crates, barrels and explosive drums. Smashing them
// is the stress-relief loop: debris, noise, combo money, then they respawn.
const breakables=[];
{
  const crateMat=stdMat(0x9a6b3a,.9);
  const crateEdge=stdMat(0x6f4a26,.92);
  const barrelMats=[0x2e7d52,0x1565c0,0x616a72].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.45,metalness:.5}));
  const drumMat=new THREE.MeshStandardMaterial({color:0xd84315,roughness:.4,metalness:.45,emissive:0x7a1800,emissiveIntensity:.35});
  for(let i=0;i<110;i++){
    const road=schoice(ROADS),side=srand()<.5?-16.4:16.4,vert=srand()<.5;let along=srand(-438,438);
    // v64: crates/barrels stay on the sidewalk, out of intersections/crosswalks
    for(let t=0;t<8&&!propClear(vert?road+side:along,vert?along:road+side,1.0);t++)along=along>400?along-44:along+22;
    const x=vert?road+side:along,z=vert?along:road+side;
    if(isWaterAt(x,z)||x<GEO.bayX+20||!propClear(x,z,1.0))continue;
    const kind=i%5===0?'drum':i%2?'barrel':'crate';
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=srand(Math.PI*2);scene.add(g);
    let hitMesh;
    if(kind==='crate'){
      hitMesh=box(.92,.92,.92,crateMat,0,.46,0,g);
      for(const ry of[-.3,.3])box(.98,.12,.98,crateEdge,0,.46+ry,0,g,false);
      box(.98,.12,.2,crateEdge,0,.46,.38,g,false);box(.98,.12,.2,crateEdge,0,.46,-.38,g,false);
    }else{
      hitMesh=cyl(.34,.34,.96,kind==='drum'?drumMat:schoice(barrelMats),0,.48,0,g,16);
      for(const ry of[.18,.48,.78]){const band=new THREE.Mesh(new THREE.TorusGeometry(.345,.022,6,20),darkMat);band.rotation.x=Math.PI/2;band.position.y=ry;g.add(band);}
      if(kind==='drum'){const warn=box(.4,.3,.03,basicMat(0xffd23f),0,.55,.35,g,false);}
    }
    const item={group:g,kind,hp:kind==='crate'?34:kind==='drum'?22:55,dead:false,respawn:0,seed:srand(10)};
    hitMesh.userData.kind='breakable';hitMesh.userData.breakable=item;shootables.push(hitMesh);
    breakables.push(item);
  }
}
let explodeDepth=0;
function explodeAt(pos,radius=7.5){
  if(explodeDepth>3)return;explodeDepth++;try{explodeAtInner(pos,radius);}finally{explodeDepth--;}}
function explodeAtInner(pos,radius=7.5){
  puff(pos,0xff7a18,34,5.2);puff(pos,0xffd23f,22,4.2);puff(pos,0x333333,24,3.2);
  noiseBurst(.65,.42,320);beep(72,.55,'sawtooth',.16,-38);shake=Math.min(1,shake+.65);muzzle.position.copy(pos);muzzle.intensity=60;
  for(const ped of peds){if(ped.dead)continue;const d=ped.group.position.distanceTo(pos);if(d<radius)hitPed(ped,d<3.5?130:65,'blast',pos);}
  for(const v of victims){if(v.dead)continue;const d=victimWorldPos(v).distanceTo(pos);if(d<radius)hitVictim(v,d<3.5?130:65,'blast',pos);}
  for(const a of animals){if(a.dead)continue;const d=a.obj.g.position.distanceTo(pos);if(d<radius)hitAnimal(a,d<3.5?130:65,'blast');}
  for(const o of officers){if(o.dead)continue;const d=o.group.position.distanceTo(pos);if(d<radius)hitOfficer(o,d<3.5?150:75,'blast',pos);}
  for(const car of [...cars]){const d=car.group.position.distanceTo(pos);if(d<radius+2){car.speed*=.45;damageCar(car,55,car.group.position.clone().add(new THREE.Vector3(0,.8,0)),'blast');}}
  for(const air of [...aircraft]){const d=air.group.position.distanceTo(pos);if(d<radius+3)damageAircraft(air,70,air.group.position.clone(),'blast');}
  if(typeof heli!=='undefined'&&heli.g&&heli.g.position.distanceTo(pos)<radius+3)damagePoliceHeli(70,heli.g.position.clone(),'blast'); // v84
  for(const b of rideableBoats){const d=b.group.position.distanceTo(pos);if(d<radius+2)damageBoat(b,55,b.group.position.clone().add(new THREE.Vector3(0,.7,0)),'blast');}
  for(const b of boats){const d=b.g.position.distanceTo(pos);if(d<radius+4)damageBoat(b,55,b.g.position.clone().add(new THREE.Vector3(0,1,0)),'blast');}
  for(const g of parkedBikes){const bk=g.userData.bike;if(bk&&g.position.distanceTo(pos)<radius)damageBike(bk,40,g.position.clone().add(new THREE.Vector3(0,.5,0)),'blast');}
  for(const t of trains)for(const c of t.cars){if(c.group.position.distanceTo(pos)<radius+3){damageTrain(t,60,pos.clone(),'blast');break;}}
  addGroundDecal(new THREE.Vector3(pos.x,Math.max(.04,groundHeight(pos,pos.y,false)+.04),pos.z),'scorch',radius*.85); // v68 blast scorch
  const pd=player.pos.distanceTo(pos);
  if(pd<radius&&player.mode!=='train')damagePlayer(clamp(26-pd*2.4,4,26),'爆発に巻き込まれた。');
  witnessCrime(pos,{key:'violence',stars:1,cap:4,sound:95,label:'爆発'});
}
function breakProp(item,cause='hit'){
  if(!item||item.dead)return;item.dead=true;item.respawn=26;item.group.visible=false;noteMissionEvent('destruction');
  const pos=item.group.position.clone();pos.y+=.55;
  if(item.kind==='drum'){addCombo('大爆発！',900);explodeAt(pos,8.5);return;}
  const colors=item.kind==='crate'?[0x9a6b3a,0xc99a5a,0x6f4a26]:[0x9fb4bd,0xd7e8f2,0x616a72];
  for(const c of colors)puff(pos,c,12,3.1);
  noiseBurst(.24,.26,item.kind==='crate'?760:980);beep(item.kind==='crate'?180:240,.16,'square',.07,-70);
  shake=Math.min(1,shake+.16);
  addCombo(item.kind==='crate'?'箱を破壊！':'ドラム缶を破壊！',item.kind==='crate'?260:420);
}
function damageBreakable(item,amount,cause='hit'){
  if(!item||item.dead)return;item.hp-=amount;
  item.group.rotation.z=rand(-.08,.08);setTimeout(()=>{if(!item.dead)item.group.rotation.z=0;},90);
  if(item.hp<=0)breakProp(item,cause);
  else{puff(item.group.position.clone().add(new THREE.Vector3(0,.6,0)),0xd8c9a8,6,1.8);noiseBurst(.1,.14,820);}
}
function updateBreakables(dt){
  for(const item of breakables){
    if(item.dead){item.respawn-=dt;if(item.respawn<=0){item.dead=false;item.hp=item.kind==='crate'?34:item.kind==='drum'?22:55;item.group.visible=true;}continue;}
    const d2=item.group.position.distanceToSquared(player.pos);
    item.group.visible=d2<57600;
    if(!item.group.visible)continue;
    if(player.mode==='drive'&&player.car&&Math.abs(player.car.speed)>3.2&&item.group.position.distanceTo(player.car.group.position)<2.05){
      breakProp(item,'car');player.car.speed*=.94;shake=Math.min(1,shake+.2);
    }else if(player.mode==='bike'&&Math.abs(player.bikeSpeed)>5&&item.group.position.distanceTo(player.pos)<1.25){
      breakProp(item,'bike');player.bikeSpeed*=.72;
    }
  }
}
function panicAround(pos,radius=42,cause='gun'){
  // v76: gunfire/killing nearby -> everyone reacts. Close = run,
  // mid = run or crouch, far = crouch/record/report. Shop staff,
  // station crowds and train/bus passengers included.
  if(cause==='gun'||cause==='explosion')radius=Math.max(radius,58);
  let witnesses=0;
  for(const ped of peds)if(!ped.dead&&ped.active&&ped.group.position.distanceTo(pos)<radius){
    const d=ped.group.position.distanceTo(pos);witnesses++;
    ped.panic=rand(3.5,6.5);
    ped.fleeAngle=Math.atan2(ped.group.position.x-pos.x,ped.group.position.z-pos.z)+rand(-.45,.45);ped.angle=ped.fleeAngle;
    const roll=Math.random();
    if(d<22||cause==='explosion'||cause==='fire'){ped.reaction='flee';ped.flee=rand(3.5,6.5);ped.crouch=0;ped.recordT=0;ped.reportT=0;}
    else if(d<38&&roll<.72){ped.reaction='flee';ped.flee=rand(3,5.5);ped.crouch=0;}
    else if(d<38){ped.reaction='crouch';ped.crouch=rand(1.2,2.4);ped.flee=0;}
    else if(roll<.34){ped.reaction='record';ped.recordT=rand(3.5,6.5);ped.flee=0;ped.crouch=0;}
    else if(roll<.62){ped.reaction='report';ped.reportT=rand(2.8,5);ped.flee=0;ped.crouch=0;
      if(!ped.phone){ped.phone=box(.075,.15,.014,stdMat(0x14181f,.35,.25),0,-.05,.035,ped.rig.wristL,false);ped.phone.rotation.x=-.5;}}
    else{ped.reaction='flee';ped.flee=rand(2,4);ped.crouch=0;}
  }
  for(const v of victims)if(!v.dead&&victimWorldPos(v).distanceTo(pos)<radius){
    const wp=victimWorldPos(v),d=wp.distanceTo(pos);
    v.panic=rand(3.5,6.5);v.crouch=rand(1.0,2.2);
    if(!v.homePos)v.homePos=v.group.position.clone();
    if(!v.seated&&v.kind!=='clerk'&&v.kind!=='vendor'&&v.kind!=='fisherman'&&d<40){
      // standing people in shops/stations/parks/decks run from the threat
      v.fleeT=rand(2.2,4);v.fleeFrom=pos.clone();
    }else v.fleeT=0;
  }
  // audible reaction: nearest witness screams/gasps (throttled in screamAt)
  if(started&&(cause==='gun'||cause==='explosion'||cause==='fire'||cause==='carjack')){
    let best=null,bd=1e9;
    for(const ped of peds)if(!ped.dead){const d=ped.group.position.distanceToSquared(pos);if(d<bd){bd=d;best=ped;}}
    if(best&&bd<3600){if(Math.random()<.72)screamAt(best.group.position,!!best.rig.female,cause==='explosion'?1.15:.9);
      else gaspAt(best.group.position,!!best.rig.female);}
    if(Math.random()<.30)shoutAt(pos,choice(['きゃあ！','何それ！','危ない！','逃げて！','警察呼んで！']),Math.random()<.55);
  }
  // Reactions only. Wanted stars come solely from witnessCrime():
  // police sight, a surviving victim, or a witness report (incl. sound).
}
function hitPed(ped,amount,cause='gun',fromPos=player.pos){
  if(!ped||ped.dead)return false;
  if(cause==='gun')amount*=1.75; // a solid gun hit drops a person
  ped.hp=(ped.hp??100)-amount;ped.stumble=1.15;ped.panic=3.2;
  ped.rig.hitReactAt=performance.now()/1000;ped.rig.hitReactDur=cause==='punch'||cause==='blade'?.62:.5;
  ped.rig.hitReactAmt=cause==='blast'?1.15:cause==='punch'||cause==='blade'?1:.8;
  ped.rig.hitReactSide=Math.random()<.5?-1:1;
  const away=ped.group.position.clone().sub(fromPos);away.y=0;
  if(away.lengthSq()>.01){away.normalize();
    // Stagger back under knockback velocity (decays in updatePeds) instead
    // of teleporting ~1m in one frame.
    const kb=cause==='blast'?5.2:cause==='punch'?2.9:cause==='blade'?2.3:1.5;
    ped.kbX=(ped.kbX||0)+away.x*kb;ped.kbZ=(ped.kbZ||0)+away.z*kb;
    ped.fleeAngle=Math.atan2(away.x,away.z)+rand(-.4,.4);ped.angle=ped.fleeAngle;ped.flee=3.6;}
  puff(ped.group.position.clone().add(new THREE.Vector3(0,1.15,0)),0x9e2a2a,cause==='punch'?5:16,2.6);if(cause==='punch'||cause==='blade')gaspAt(ped.group.position,!!ped.rig.female);else screamAt(ped.group.position,!!ped.rig.female,1);
  if(cause==='punch'||cause==='blade')punchHitSound(ped.group.position,cause,ped.hp<=0);else noiseBurst(.12,.2,900); // v71
  if(ped.hp<=0){killPed(ped,cause);showHitmarker(true);addCombo(cause==='punch'?'殴り倒した！':cause==='blade'?'切り倒した！':cause==='fire'?'燃やした！':'倒した！',700);return true;}
  showHitmarker(false);addCombo(cause==='punch'?'パンチ命中！':cause==='blade'?'斬撃命中！':cause==='fire'?'炎が命中！':'命中！',120);
  witnessCrime(ped.group.position,{key:'violence',stars:1,cap:5,sound:cause==='gun'?62:cause==='fire'?52:cause==='blast'?88:20,
    label:cause==='punch'?'殴るところ':cause==='blade'?'切りつけるところ':'人を撃つところ',victimPed:ped,excludePed:ped});
  panicAround(ped.group.position,36,cause);
  return false;
}
function hitVictim(v,amount,cause='gun',fromPos=player.pos){
  if(!v||v.dead)return false;
  if(cause==='gun')amount*=1.75; // a solid gun hit drops a person
  v.hp-=amount;v.stumble=1.2;v.panic=3.4;v.crouch=.8;
  v.rig.hitReactAt=performance.now()/1000;v.rig.hitReactDur=cause==='punch'||cause==='blade'?.62:.5;
  v.rig.hitReactAmt=cause==='blast'?1.15:cause==='punch'||cause==='blade'?1:.8;
  v.rig.hitReactSide=Math.random()<.5?-1:1;
  const wp=victimWorldPos(v);
  puff(wp.clone().add(new THREE.Vector3(0,1.15,0)),0x9e2a2a,cause==='punch'?5:14,2.4);if(cause==='punch'||cause==='blade')gaspAt(wp,!!v.rig.female);else screamAt(wp,!!v.rig.female,1);
  if(cause==='punch'||cause==='blade')punchHitSound(wp,cause,v.hp<=0);else noiseBurst(.12,.2,900); // v71
  if(v.hp<=0){
    v.dead=true;v.deadT=rand(40,55);v.gone=false;v.fall=0;player.money+=Math.floor(rand(300,1400));
    bodyFallSound(wp,cause,v.seated?300:370);
    witnessCrime(wp,{key:'violence',stars:1,cap:5,sound:cause==='blast'?88:cause==='gun'?62:cause==='fire'?52:20,
      label:v.kind==='clerk'?'店員を倒すところ':v.kind==='passenger'?'乗客を倒すところ':'人を倒すところ',excludeVictim:v});
    message(v.kind==='clerk'?'店員を倒した':v.kind==='passenger'?'乗客を倒した':'人を倒した');
    showHitmarker(true);addCombo('倒した！',700);
    panicAround(wp,40,cause);return true;
  }
  showHitmarker(false);addCombo(cause==='punch'?'パンチ命中！':cause==='blade'?'斬撃命中！':cause==='fire'?'炎が命中！':'命中！',120);
  witnessCrime(wp,{key:'violence',stars:1,cap:5,sound:cause==='gun'?62:cause==='fire'?52:cause==='blast'?88:20,
    label:cause==='punch'?'殴るところ':cause==='blade'?'切りつけるところ':'人を撃つところ',victim:v,excludeVictim:v});
  panicAround(wp,38,cause);
  return false;
}
function updateVictims(dt,now){
  for(const v of victims){
    const wp=victimWorldPos(v),near=wp.distanceToSquared(player.pos)<22500||(v.train&&player.train===v.train)||(v.bus&&(player.bus===v.bus||player.car===v.bus))||(v.shop&&player.insideShop>=0&&shops[player.insideShop]===v.shop);
    if(v.dead){
      // Shot down: stays down, never gets back up. After a while the body
      // is gone; a new person only appears once the player is not there
      // to see it (left the shop/train, or far away).
      v.deadT=(v.deadT??45)-dt;
      if(v.deadT<=0&&!v.gone){v.gone=true;v.group.visible=false;}
      if(v.gone){v.group.visible=false;
        const playerPresent=(v.shop&&player.insideShop>=0&&shops[player.insideShop]===v.shop)||
          (v.train&&player.train===v.train)||(v.bus&&(player.bus===v.bus||player.car===v.bus))||wp.distanceToSquared(player.pos)<14400;
        if(!playerPresent){
          v.dead=false;v.gone=false;v.hp=100;v.fall=0;v.panic=0;v.crouch=0;v.stumble=0;
          v.group.rotation.set(0,v.baseRotY,0);v.group.position.y=v.baseY;v.group.visible=true;
          poseHuman(v.rig,{phase:v.phase,speed:0,moving:0,idle:now+v.phase,seated:v.seated?1:0});
        }
        continue;
      }
      v.group.visible=near;
      if(near){v.fall=Math.min(1,v.fall+dt*2.2);poseHuman(v.rig,{phase:v.phase,speed:0,moving:0,fall:v.fall,idle:0});}
      continue;
    }
    v.group.visible=near;
    if(!near)continue;
    v.panic=Math.max(0,v.panic-dt);v.crouch=Math.max(0,v.crouch-dt);v.stumble=Math.max(0,v.stumble-dt);
    if(v.fleeT>0&&v.homePos){ // v76 run away, then drift back
      v.fleeT-=dt;
      const away=wp.clone().sub(v.fleeFrom||wp);away.y=0;
      if(away.lengthSq()<.01)away.set(1,0,0);away.normalize();
      v.group.position.x+=away.x*3.6*dt;v.group.position.z+=away.z*3.6*dt;
      v.group.rotation.y=Math.atan2(away.x,away.z);
    }else if(v.homePos&&v.panic<=0){
      v.group.position.lerp(v.homePos,1-Math.exp(-1.2*dt));
      v.group.rotation.y=v.baseRotY;
    }
    if(v.seated)v.group.position.y=(v.homePos?v.homePos.y:v.baseY)-(v.crouch>0?.34:0); // duck in seat
    if(v.kind==='clerk'||v.kind==='vendor'||v.kind==='fisherman')continue; // posed by shop/stall/fishing updates (panic/fall handled above)
    if(v.kind==='station'&&v.panic<=0)continue; // posed by station waiting update
    poseHuman(v.rig,{phase:v.phase,speed:v.fleeT>0?.85:0,moving:v.fleeT>0?1:0,idle:now+v.phase,seated:v.seated&&v.crouch<=0?1:0,crouch:v.seated?(v.crouch>0?.55:0):(v.crouch>0?.72:0),
      handsUp:v.panic>0?1:0,stumble:v.stumble>0?clamp(v.stumble,0,1):0,
      lookYaw:v.panic>0?Math.sin(now*2.2+v.phase)*.5:Math.sin(now*.4+v.phase)*.18,lookPitch:v.seated?.12:0,talk:(v.rig.talkT||0)>0?1:0});
  }
}
function ensureTrainPassengers(train){
  if(train.passengersReady)return;train.passengersReady=true;train.passengers=[];
  const spots=[[0,-1.02,-4.5,1],[0,1.02,.5,1],[0,-.35,4.8,0],[1,-1.02,-5.5,1],[1,1.02,-1.5,1],[1,-.35,3.8,0],[2,1.02,-6.4,1],[2,-1.02,.8,1],[2,.35,6.2,0],[3,-1.02,-3.2,1],[3,1.02,4.6,1],[3,-.35,-6.8,0]]; // v79 every car occupied
  for(const [ci,lx,lz,seated] of spots){
    const rig=makeHuman({bag:Math.random()<.35,backpack:Math.random()<.14});
    rig.group.position.set(lx,seated?1.00:1.14,lz);
    rig.group.rotation.y=lx<0?Math.PI/2:-Math.PI/2;
    train.cars[ci].group.add(rig.group);rig.setDetail(true,true);rig.setCastShadow(false);
    const v=registerVictim(rig,rig.group,'passenger',{seated:!!seated,train});
    v.trainSeat={car:ci,lx,lz};
    train.passengers.push(v);
  }
  // v76 driver in the front cab: knock him down to take the mascon.
  const driverRig=makeHuman({style:'shirt',cap:true,bag:false});
  driverRig.group.position.set(.62,1.00,8.15);driverRig.group.rotation.y=0;
  train.cars[0].group.add(driverRig.group);driverRig.setDetail(true,true);driverRig.setCastShadow(false);
  poseHuman(driverRig,{phase:0,speed:0,moving:0,idle:0,seated:1,aim:.35});
  train.driver=registerVictim(driverRig,driverRig.group,'driver',{seated:true,train});
  train.driver.trainSeat={car:0,lx:.62,lz:8.15};
  train.passengers.push(train.driver);
  train.notch=0;train.playerDrive=false;
}
// ---- v60: train seats the player can sit in -------------------------------
// Player trainOffset is along-line s minus train.s; car i centre sits at
// dir*(30.6-i*20.4), local +z maps to tangent*dir, local +x to normal*dir.
function trainSeatOccupied(side,offset){
  const train=player.train;if(!train)return true;
  for(const v of victims){
    if(v.kind!=='passenger'||v.dead||!v.trainSeat||v.train!==train)continue;
    const pSide=train.dir*v.trainSeat.lx>0?1:-1;
    const pOffset=train.dir*(30.6-v.trainSeat.car*20.4+v.trainSeat.lz);
    if(pSide===side&&Math.abs(pOffset-offset)<1.2)return true;
  }
  return false;
}
function toggleTrainSeat(){
  if(player.mode!=='train'||!player.train)return;
  if(player.trainSeated){
    player.trainSeated=false;player.trainLateral=player.trainSeatSide*.42;
    message('席を立った');beep(520,.07,'sine',.04);return;
  }
  let side=player.trainLateral>=0?1:-1;
  let offset=clamp(player.trainOffset,-37,37),found=false;
  for(let d=0;d<=16&&!found;d+=1.4){
    for(const cand of(d===0?[offset]:[offset+d,offset-d])){
      if(cand<-37||cand>37)continue;
      if(!trainSeatOccupied(side,cand)){offset=cand;found=true;break;}
    }
  }
  if(!found){side=-side;offset=clamp(player.trainOffset,-37,37);found=!trainSeatOccupied(side,offset);}
  if(!found){message('空いてる席がない…');beep(220,.09,'sine',.04);return;}
  player.trainSeatSide=side;player.trainOffset=offset;
  player.trainLateral=side*1.02;player.trainSeated=true;
  const pt=pointAtDistance(player.train.line,player.train.s+offset);
  player.faceAngle=pt.angle-side*Math.PI/2;
  player.yaw=player.faceAngle+Math.PI;player.pitch=clamp(player.pitch,-.25,.25);
  message('席に座った。スティック強倒し / 「調べる」で立つ',2.8);
  beep(640,.07,'sine',.04);
}
// ---- v60: city buses — routes, stops, ride as passenger or drive ---------
const BUS_FARE=210;
const busStops=[];
const routeBuses=[];
const busRoutes=[
  {id:'8',name:'8系統 きたまち〜ひがし循環',dest:'8 ひがし循環',
   points:[[5.2,-270],[5.2,84.8],[174.8,84.8],[174.8,-174.8],[5.2,-174.8]],
   stops:[[5.2,-225,'きたまち南'],[5.2,-135,'御堂筋北'],[5.2,-45,'御堂筋中央'],[5.2,45,'なんば北'],
          [90,84.8,'中央東'],[174.8,45,'ひがし商店街'],[174.8,-45,'城東南'],[174.8,-135,'城東口'],[90,-174.8,'きたまち東'],[45,-174.8,'きたまち西']]},
  {id:'12',name:'12系統 にし〜みなみ循環',dest:'12 みなみ循環',
   points:[[-174.8,-180],[-174.8,174.8],[84.8,174.8],[84.8,-84.8],[-174.8,-84.8]],
   stops:[[-174.8,-140,'にし北',4],[-174.8,-90,'にし住宅街'],[-174.8,0,'にし中央'],[-174.8,90,'大正口'],[-174.8,150,'にし南'],[-90,174.8,'あべの西'],
          [0,174.8,'あべの通'],[84.8,150,'みなみ東'],[84.8,90,'みなみ口'],[84.8,0,'中央南'],[84.8,-60,'中央東口'],[0,-84.8,'本町通'],[-90,-84.8,'福島口']]}
];
function routeMetrics(route){
  const pts=route.points,segs=[];let total=0;
  for(let i=0;i<pts.length;i++){
    const a=pts[i],b=pts[(i+1)%pts.length];
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    segs.push({ax:a[0],az:a[1],dx:dx/len,dz:dz/len,len,start:total});
    total+=len;
  }
  route.segs=segs;route.total=total;
  route.stopList=route.stops.map(([x,z,name,segHint])=>{
    let best=null;
    for(const sg of (segHint===undefined?segs:[segs[segHint]])){
      const t=clamp((x-sg.ax)*sg.dx+(z-sg.az)*sg.dz,0,sg.len);
      const px=sg.ax+sg.dx*t,pz=sg.az+sg.dz*t,d=Math.hypot(x-px,z-pz);
      if(!best||d<best.d)best={d,s:sg.start+t,x:px,z:pz,fx:sg.dx,fz:sg.dz};
    }
    return {name,x:best.x,z:best.z,s:best.s,fx:best.fx,fz:best.fz,route};
  }).sort((a,b)=>a.s-b.s);
  return route;
}
function routePoint(route,s){
  const total=route.total;let ss=((s%total)+total)%total;
  for(const sg of route.segs){
    if(ss<=sg.start+sg.len){
      const t=ss-sg.start;
      return {x:sg.ax+sg.dx*t,z:sg.az+sg.dz*t,angle:Math.atan2(sg.dx,sg.dz),fx:sg.dx,fz:sg.dz};
    }
  }
  const sg=route.segs[0];return {x:sg.ax,z:sg.az,angle:Math.atan2(sg.dx,sg.dz),fx:sg.dx,fz:sg.dz};
}
function nextBusStop(route,s){
  for(const st of route.stopList)if(st.s>s+.5)return st;
  return route.stopList[0];
}
function busStopDistance(route,s,stop){
  let d=stop.s-s;if(d<-.5)d+=route.total;return d;
}
function buildBusStops(){
  const poleMat=stdMat(0x2e7d4f,.55,.3);
  const shelterMat=stdMat(0x3a464e,.6,.35);
  const roofMat=stdMat(0x274b63,.5,.2);
  const benchMat=stdMat(0x8a6a45,.85);
  for(const route of busRoutes){
    routeMetrics(route);
    for(const stop of route.stopList){
      const lx=stop.fz,lz=-stop.fx; // left of travel = door side
      let sx=stop.x+lx*10.6,sz=stop.z+lz*10.6; // v67: shelter centre well onto the sidewalk (kerb at 11.5 from road centre, lane at 5.2)
      {const ei=expresswayInfo(sx,sz); // v61: never shelter under the deck
       if(ei.deckDist<11.5&&ei.deckDist>.01){const ux=(sx-ei.nearest.x)/ei.deckDist,uz=(sz-ei.nearest.z)/ei.deckDist;
         sx=ei.nearest.x+ux*11.5;sz=ei.nearest.z+uz*11.5;}
       for(const line of railLines){if(line.type==='subway')continue;
         const nr=nearestOnPolyline(line.points,sx,sz,!!line.loop);
         if(nr.dist<8.5&&nr.dist>.01){sx=nr.x+(sx-nr.x)/nr.dist*8.5;sz=nr.z+(sz-nr.z)/nr.dist*8.5;}}}
      // v64: shelter must not sit in the intersection/crosswalk; slide it
      // along the route (boarding point stays, shelter is just beside it).
      if(!propClear(sx,sz,2.2)){
        let placed=false;
        shelterSearch:for(const shift of[0,15,-15,24,-24])for(const lat of[0,3,-3,6,-6,9,-9,12,-12]){
          const nx=sx+stop.fx*shift+lx*lat,nz=sz+stop.fz*shift+lz*lat;
          if(propClear(nx,nz,2.2)){sx=nx;sz=nz;placed=true;break shelterSearch;}
        }
        if(!placed){/* keep original shelter spot */}
      }
      const g=new THREE.Group();g.position.set(sx,0,sz);
      g.rotation.y=Math.atan2(-lx,-lz);scene.add(g);
      // v67: light concrete waiting pad on the sidewalk + kerb strip, so
      // the stop reads as a bus stop, not furniture in the carriageway.
      const pad=box(7.2,.07,3.8,stdMat(0xb9bcb4,.95),0,.035,0,g,false);
      pad.receiveShadow=true;
      box(7.2,.09,.28,stdMat(0x8f948c,.95),0,.045,-1.95,g,false);
      const pole=cyl(.045,.045,3.1,poleMat,-2.9,1.55,-1.35,g,8);pole.castShadow=true;
      const sign=new THREE.Mesh(planeGeo(1.15,1.5),
        new THREE.MeshBasicMaterial({map:signTexture('バス停\n'+stop.name+'\n'+route.id+'系統','#1f7a4d'),side:THREE.DoubleSide}));
      sign.position.set(-2.9,2.45,-1.35);g.add(sign);
      for(const px of[-2.2,2.2])for(const pz of[-.75,.75]){
        const post=cyl(.05,.05,2.5,shelterMat,px,1.25,pz,g,8);post.castShadow=true;
      }
      const roof=box(5.4,.12,2.2,roofMat,0,2.62,0,g,true);roof.rotation.x=.06;
      const backGlass=new THREE.Mesh(planeGeo(4.6,1.7),
        new THREE.MeshPhysicalMaterial({color:0xbfe0ea,roughness:.08,transparent:true,opacity:.34,side:THREE.DoubleSide}));
      backGlass.position.set(0,1.35,.78);g.add(backGlass);
      box(4.2,.09,.55,benchMat,0,.52,.35,g,true);
      box(4.2,.5,.07,benchMat,0,.92,.62,g);
      for(const px of[-1.9,1.9])box(.09,.5,.5,shelterMat,px,.26,.35,g);
      const tt=new THREE.Mesh(planeGeo(.95,1.35),
        new THREE.MeshBasicMaterial({map:signTexture(route.name+'\n'+stop.name+'\n7:12 7:27 7:42\n8:02 8:22 8:42\n運賃 ¥'+BUS_FARE,'#f4f1e4'),side:THREE.DoubleSide}));
      tt.position.set(2.45,1.5,.2);tt.rotation.y=-.35;g.add(tt);
      const trash=cyl(.24,.20,.62,shelterMat,3.1,.31,.5,g,10);trash.castShadow=true;
      // v67: road marking sits in the kerbside stopping bay (bus pulls
      // in to here), with a dashed bay outline along the kerb.
      const mark=new THREE.Mesh(planeGeo(2.4,10),
        new THREE.MeshBasicMaterial({map:signTexture('バス\n停','#ffffff'),transparent:true,opacity:.85}));
      mark.rotation.x=-Math.PI/2;mark.rotation.z=Math.atan2(stop.fx,stop.fz)+Math.PI;
      mark.position.set(stop.x+lx*3.6,.035,stop.z+lz*3.6);scene.add(mark);
      const bayMat=new THREE.MeshBasicMaterial({color:0xf5f2e6,transparent:true,opacity:.8});
      for(const bayOff of[1.9,5.3]){
        const bayLine=new THREE.Mesh(planeGeo(.22,13),bayMat);
        bayLine.rotation.x=-Math.PI/2;bayLine.rotation.z=Math.atan2(stop.fx,stop.fz)+Math.PI;
        bayLine.position.set(stop.x+lx*bayOff,.032,stop.z+lz*bayOff);scene.add(bayLine);
      }
      const tactile=box(4.6,.035,.5,stdMat(0xd8b13a,.9),
        stop.x+lx*8.9,.02,stop.z+lz*8.9,scene);
      tactile.rotation.y=Math.atan2(stop.fx,stop.fz);
      stop.group=g;stop.shelterX=sx;stop.shelterZ=sz;stop.leftX=lx;stop.leftZ=lz;
      busStops.push(stop);
      // v67: two people queue on the sidewalk pad facing the road.
      g.updateMatrixWorld(true);
      for(const qx of[-1.5,.9]){
        const rig=makeHuman({bag:Math.random()<.5});
        const qp=g.localToWorld(new THREE.Vector3(qx+rand(-.25,.25),0,-1.05));
        rig.group.position.set(qp.x,0,qp.z);
        rig.group.rotation.y=Math.atan2(-lx,-lz)+rand(-.35,.35);
        scene.add(rig.group);rig.setDetail(false,true);
        poseHuman(rig,{phase:rand(10),speed:0,moving:0,idle:rand(10),aim:.04});
        registerVictim(rig,rig.group,'busstop',{});
      }
    }
  }
}
function busSeatSpots(){
  const spots=[];
  for(let rz=2.35;rz>=-3.05;rz-=.92)for(const side of[-1,1])spots.push({x:side*.68,z:rz,seated:true});
  spots.push({x:-.35,z:-3.72,seated:true},{x:.35,z:-3.72,seated:true});
  spots.push({x:-.30,z:.4,seated:false},{x:.28,z:-1.5,seated:false});
  return spots;
}
function spawnRouteBuses(){
  for(const route of busRoutes){
    for(let i=0;i<2;i++){
      const startS=route.total*(i*.5+.12);
      const pt=routePoint(route,startS);
      const car=makeCar(pt.x,pt.z,pt.angle,{type:'bus',ai:false,busDest:route.dest,color:i?0xe9e4d2:0xe4ead9});
      car.ai=false;car.occupied=true;car.routeBus=true;car.route=route;
      car.routeS=startS;car.dwell=0;car.dwellStop=null;car.dwellAge=0;car.dwellHold=0;
      car.stopRequest=false;car.stolen=false;car.busPassengers=[];car.driverDown=false;
      // v81: the bus driver is a real person in the driver seat (was only
      // an occupied flag, so knocking him down changed nothing and the
      // route AI kept driving/announcing -- the reported defect).
      const driverRig=makeHuman({style:'shirt',cap:true,bag:false});
      driverRig.group.position.set(.68,.55,3.18);driverRig.group.rotation.y=0;
      car.bodyGroup.add(driverRig.group);driverRig.setDetail(false,true);driverRig.setCastShadow(false);
      poseHuman(driverRig,{phase:0,speed:0,moving:0,idle:0,seated:1,aim:.35});
      car.busDriver=registerVictim(driverRig,driverRig.group,'driver',{seated:true,bus:car});
      const spots=busSeatSpots().filter(()=>Math.random()<.62).slice(0,6);
      for(const spot of spots){
        const rig=makeHuman({bag:Math.random()<.4});
        rig.group.position.set(spot.x,spot.seated?.55:.72,spot.z);
        rig.group.rotation.y=spot.seated?0:rand(-.5,.5);
        car.bodyGroup.add(rig.group);rig.setDetail(false,true);
        poseHuman(rig,{phase:rand(10),speed:0,moving:0,idle:rand(10),seated:spot.seated?1:0,aim:.05});
        const v=registerVictim(rig,rig.group,'passenger',{bus:car,seated:spot.seated});
        v.busSeat=spot;car.busPassengers.push(v);
      }
      routeBuses.push(car);
    }
  }
}
buildBusStops();
spawnRouteBuses();
function nearestBusStop(maxDist=9){
  let best=null,bd=maxDist;
  for(const stop of busStops){
    const d=Math.hypot(player.pos.x-stop.shelterX,player.pos.z-stop.shelterZ);
    const dRoad=Math.hypot(player.pos.x-stop.x,player.pos.z-stop.z);
    const dd=Math.min(d,dRoad+2);
    if(dd<bd){bd=dd;best=stop;}
  }
  return best;
}
function busDriverDown(car){ // v81 driver dead / threatened / gone
  return !!car&&(car.driverDown||(car.busDriver&&(car.busDriver.dead||car.busDriver.panic>0)));
}
function resetBusDriver(car){ // v81 back into service with a fresh driver
  car.driverDown=false;car.occupied=true;
  const v=car.busDriver;
  if(v){v.dead=false;v.gone=false;v.hp=100;v.fall=0;v.panic=0;v.crouch=0;v.stumble=0;
    v.group.visible=true;v.group.rotation.set(0,0,0);v.group.position.set(.68,.55,3.18);}
}
function boardableBus(){
  const stop=nearestBusStop(13);if(!stop)return null;
  for(const car of routeBuses){
    if(car.route!==stop.route||car.dwell<=0||car.dwellStop!==stop||car.stolen||car.wrecked||car.dead||busDriverDown(car))continue; // v81/v84 no boarding a driverless/wrecked bus
    if(Math.hypot(player.pos.x-car.group.position.x,player.pos.z-car.group.position.z)<13)return {car,stop};
  }
  return null;
}
// v66: bus-jacking must actually be reachable. A bus counts as stealable
// while it is stopped/slow at or just short of its stop (dwelling, doors
// opening/closing, or held in traffic just before the stop), within a
// generous radius of the player -- not only in the exact dwell window at
// the exact shelter spot, which expired before the button could be used.
function nearestStolenBus(maxDist=8){ // v78 your jacked bus stays yours nearby
  let best=null,bd=maxDist;
  for(const car of routeBuses){
    if(!car.stolen||car.dead||player.bus===car||player.car===car)continue;
    const d=Math.hypot(player.pos.x-car.group.position.x,player.pos.z-car.group.position.z);
    if(d<bd){bd=d;best={car,dist:d};}
  }
  return best;
}
function enterBusCabin(car){ // v78 driver seat -> passenger cabin
  if(!car||Math.abs(car.speed)>1.2){message('客席へは停車中だけ移動できる');beep(220,.09,'sine',.04);return;}
  // v81: land in the cabin aisle (not the front driver-seat trigger zone,
  // which bounced straight back), clear driving inputs and the cockpit.
  car.speed=0;player.mode='bus';player.bus=car;player.car=null;player.busSeated=false;
  player.busLocalX=-.30;player.busLocalZ=1.85;player.queuedBusStop=null;
  gas=brake=handbrake=boostHeld=false;wheelAngle=0;wheelSteer=0;cockpit.visible=false;
  if(car.bodyGroup)car.bodyGroup.visible=true;
  player.busMoveAt=performance.now()/1000;
  {const fx=Math.sin(car.angle),fz=Math.cos(car.angle),rx=Math.cos(car.angle),rz=-Math.sin(car.angle);
   player.pos.set(car.group.position.x+rx*player.busLocalX+fx*player.busLocalZ,car.group.position.y+.72,car.group.position.z+rz*player.busLocalX+fz*player.busLocalZ);
   cameraPos.set(player.pos.x-fx*2.4,player.pos.y+1.7,player.pos.z-fz*2.4);}
  player.faceAngle=car.angle;player.yaw=car.angle+Math.PI;player.pitch=0;
  document.body.classList.remove('driving','busdrive');document.body.classList.add('bus');
  setBusDoors(car,1);car.bodyGroup.position.y=-.075;airBrakeSound(car.group.position);
  $('btnEnter').textContent='バスを降りる';
  message('客席へ移動した（ドア開放）。席は「調べる」、運転席へは前まで歩いて「調べる」',3.6);
  beep(784,.1,'sine',.045);
}
function returnBusDriver(car){ // v78 passenger cabin -> driver seat
  if(!car)return;
  if(car.wrecked||car.dead){message('大破したバスは動かない。「バスを降りる」で降りて。しばらくすると撤去されて新しいバスが来る',3.4);beep(220,.1,'square',.045);return;} // v84
  if(Math.abs(car.speed)>1.2){message('バスが止まってから運転席へ');beep(220,.09,'sine',.04);return;}
  // v81 taking the seat of a driver-down bus: move the driver aside so
  // the seat is free, and the bus is yours from here (no route AI).
  if(car.busDriver&&(car.driverDown||car.busDriver.dead||car.busDriver.panic>0)){
    car.busDriver.group.position.set(-.38,.55,2.55);car.busDriver.group.rotation.y=.7;
  }
  car.driverDown=false;player.busMoveAt=performance.now()/1000;
  gas=brake=handbrake=boostHeld=false;wheelAngle=0;wheelSteer=0;
  player.bus=null;player.busSeated=false;
  document.body.classList.remove('bus');
  setBusDoors(car,0);car.bodyGroup.position.y=0;
  finishEnterCar(car);
  message('運転席に座った。自分の操作で運転できる。バスの中では警察にバレない（撃つ・ぶつけるは別）',3.2);
}
function stealableBus(){
  let best=null,bd=13.5;
  for(const car of routeBuses){
    if(car.stolen||car.dead||player.bus===car)continue;
    const d=Math.hypot(player.pos.x-car.group.position.x,player.pos.z-car.group.position.z);
    if(d>=bd)continue;
    const next=nextBusStop(car.route,car.routeS);
    const nearStop=car.dwell>0||busStopDistance(car.route,car.routeS,next)<24;
    if(Math.abs(car.speed)>2.6||(!nearStop&&!busDriverDown(car)))continue; // v81 driver-down bus can be taken wherever it stopped
    bd=d;best={car,stop:car.dwellStop||next,dist:d};
  }
  return best;
}
function boardBus(car,stop){
  if(player.money<BUS_FARE){message('運賃 ¥'+BUS_FARE+' が足りない…');beep(220,.1,'sine',.045);return;}
  player.money-=BUS_FARE;
  player.mode='bus';player.bus=car;player.busSeated=false;
  player.busLocalX=.45;player.busLocalZ=2.55;player.queuedBusStop=null;
  player.faceAngle=car.angle;player.yaw=car.angle+Math.PI;player.pitch=0;
  document.body.classList.add('bus');$('btnEnter').textContent='降車ボタン';
  const next=nextBusStop(car.route,car.routeS+1);
  message('バスに乗った（¥'+BUS_FARE+'）。次は「'+next.name+'」。「調べる」で座る／「降車ボタン」で次の停留所で降りる',4);
  beep(784,.12,'sine',.045);setTimeout(()=>beep(1047,.16,'sine',.04),140);
  showSubtitle('車内放送「次は、'+next.name+'、です」',2.8);
  voiceAt(player.pos,{female:true,pitch:228,dur:1.2,vol:.04,maxDist:20});
}
function alightBus(){
  const car=player.bus;if(!car)return;
  const stop=car.dwellStop||nearestBusStop(14);
  const lx=stop?stop.leftX:Math.cos(car.angle),lz=stop?stop.leftZ:-Math.sin(car.angle);
  player.mode='walk';player.bus=null;player.busSeated=false;
  player.pos.set(car.group.position.x+lx*5.6,0,car.group.position.z+lz*5.6);
  player.vel.set(0,0,0);player.onGround=true;
  document.body.classList.remove('bus');$('btnEnter').textContent='乗る';
  message(stop?('「'+stop.name+'」で降りた'):'バスを降りた');
  beep(520,.08,'sine',.04);
}
function toggleBusSeat(){
  const car=player.bus;if(!car)return;
  if(player.busSeated){
    player.busSeated=false;player.busLocalX*=.35;
    message('席を立った');beep(520,.07,'sine',.04);return;
  }
  const side=player.busLocalX>=0?1:-1;
  let best=null,bd=1e9;
  for(const spot of busSeatSpots()){
    if(!spot.seated||Math.sign(spot.x)!==side)continue;
    if(car.busPassengers.some(v=>!v.dead&&v.busSeat&&Math.abs(v.busSeat.x-spot.x)<.2&&Math.abs(v.busSeat.z-spot.z)<.5))continue;
    const d=Math.abs(spot.z-player.busLocalZ);
    if(d<bd){bd=d;best=spot;}
  }
  if(!best){message('空いてる席がない…');beep(220,.09,'sine',.04);return;}
  player.busLocalX=best.x;player.busLocalZ=best.z;player.busSeated=true;
  player.faceAngle=car.angle;player.yaw=car.angle+Math.PI;
  message('席に座った。スティック強倒し / 「調べる」で立つ',2.8);
  beep(640,.07,'sine',.04);
}
function setBusDoors(car,open01){
  car.doorOpen=open01;
  for(const panel of car.busDoors||[]){
    panel.position.z=panel.userData.baseZ+panel.userData.leaf*open01*(panel.userData.dw/2-.06);
  }
}
function airBrakeSound(pos){
  noiseAt(pos,.55,.10,900,42,0,'bandpass');
  noiseAt(pos,.8,.05,420,42,.05,'lowpass');
}
function busAnnouncement(car,text){
  if(busDriverDown(car)||car.stolen||car.wrecked||car.dead)return; // v81/v84 no driver / wreck: no announcements
  if(player.bus===car||player.pos.distanceTo(car.group.position)<26){
    message(text,3);showSubtitle('車内放送「'+text+'」',2.8);
    voiceAt(car.group.position,{female:true,pitch:228,dur:1.2,vol:.038,maxDist:30});
  }
}
// v78 fun bus settings: earn fares as the driver, tour-guide bonuses at
// landmarks, and a driver-uniform fare bonus. All cooldown-gated.
const busFun={fareCd:{},tourCd:{},timer:0};
function updateBusFun(dt,now){
  busFun.timer-=dt;if(busFun.timer>0)return;busFun.timer=.6;
  const car=(player.mode==='drive'&&player.car&&player.car.type==='bus')?player.car
    :(player.mode==='bus'&&player.bus&&player.bus.stolen)?player.bus:null;
  if(!car||car.wrecked||car.dead)return; // v84 no fares from a wreck
  const uniform=outfitPalettes[player.outfitIndex]?.name==='バス運転手の制服';
  // fare earning: stopped by a bus stop with doors open / in the cabin
  if(Math.abs(car.speed)<1.2&&(car.doorOpen>.5||player.mode==='bus')){
    for(const stop of busStops){
      const d=Math.hypot(car.group.position.x-stop.x,car.group.position.z-stop.z);
      if(d>17)continue;
      const key=stop.route.id+stop.name;
      if(now<(busFun.fareCd[key]||0))continue;
      busFun.fareCd[key]=now+75;
      const riders=1+Math.floor(Math.random()*5);
      const fare=BUS_FARE*riders*(uniform?2:1);
      player.money+=fare;
      message(`「${stop.name}」で${riders}人乗車。運賃 ¥${fare.toLocaleString('ja-JP')} ゲット${uniform?'（制服ボーナス×2）':''}`,3.4);
      showSubtitle('乗客「ありがとうございます」',2);
      beep(1047,.12,'sine',.05);setTimeout(()=>beep(1319,.14,'sine',.045),130);
      addCombo('バス運転手',0);
      break;
    }
  }
  // tour guide: slow pass by a landmark with passengers aboard
  if(Math.abs(car.speed)<9){
    for(const lm of LANDMARKS){
      if(lm.id==='airport')continue;
      const d=Math.hypot(car.group.position.x-lm.x,car.group.position.z-lm.z);
      if(d>lm.r+26)continue;
      if(now<(busFun.tourCd[lm.id]||0))continue;
      busFun.tourCd[lm.id]=now+180;
      const tip=uniform?3000:1500;
      player.money+=tip;
      message(`観光ガイド「こちらが${lm.name}です」チップ ¥${tip.toLocaleString('ja-JP')}`,3.6);
      showSubtitle(`車内放送「${lm.name}、${lm.name}でございます」`,2.6);
      voiceAt(car.group.position,{female:true,pitch:228,dur:1.2,vol:.04,maxDist:26});
      addCombo('観光バスガイド',0);
      break;
    }
  }
}
function updateRouteBuses(dt,now){
  for(const car of routeBuses){
    if(car.wrecked||car.dead){ // v84 wrecked bus: no route driving, doors open, removed later
      car.speed=0;car.dwell=0;
      setBusDoors(car,clamp(car.doorOpen+dt*1.6,0,1));
      car.brakeLight=true;if(car.tailMat)car.tailMat.color.setHex(0xffffff);
      continue;
    }
    if(player.car===car)continue;
    if(player.carjack&&player.carjack.car===car){car.speed=0;continue;}
    if(car.stolen){
      if(player.pos.distanceTo(car.group.position)>190&&player.bus!==car&&player.car!==car){
        car.stolen=false;repairCar(car);resetBusDriver(car); // v68/v81
        for(const part of car.driverParts)part.visible=true;
        const pt=routePoint(car.route,car.routeS);
        car.group.position.set(pt.x,0,pt.z);car.angle=pt.angle;car.group.rotation.y=pt.angle;
        car.speed=0;car.dwell=0;car.dwellStop=null;car.dwellAge=0;car.dwellHold=0;setBusDoors(car,0);
      }
      continue;
    }
    // v81: driver knocked down / threatened -> emergency brake to a halt,
    // doors open, no route driving and no announcements until the player
    // takes the driver seat (front of the cabin, 「運転する」).
    if(busDriverDown(car)){
      if(car.driverDown&&player.bus!==car&&player.car!==car&&player.pos.distanceTo(car.group.position)>190){
        repairCar(car);resetBusDriver(car);
        const pt=routePoint(car.route,car.routeS);
        car.group.position.set(pt.x,0,pt.z);car.angle=pt.angle;car.group.rotation.y=pt.angle;
        car.speed=0;car.dwell=0;car.dwellStop=null;setBusDoors(car,0);continue;
      }
      if(!car.driverDown){car.driverDown=true;car.occupied=false;car.dwell=0;car.dwellStop=null;car.stopRequest=false;
        airBrakeSound(car.group.position);
        if(player.bus===car)message('運転手が倒れた！バスは非常ブレーキで止まる。前の運転席で「運転する」と自分で運転できる',4);
        else if(player.pos.distanceTo(car.group.position)<30)message('バスの運転手が倒れてバスが止まった。近づいて「バスに乗る（運転）」で運転できる',3.6);
      }
      car.speed=Math.max(0,car.speed-3.6*dt);
      car.routeS=(car.routeS+car.speed*dt)%car.route.total;
      const pt=routePoint(car.route,car.routeS);
      car.group.position.set(pt.x+pt.fz*(car.kerbPull||0),0,pt.z-pt.fx*(car.kerbPull||0));
      car.angle+=angleDiff(pt.angle,car.angle)*Math.min(1,dt*3.2);car.group.rotation.y=car.angle;
      for(const w of car.wheels)w.rotation.x+=car.speed*dt/.44;
      car.brakeLight=true;if(car.tailMat)car.tailMat.color.setHex(0xffffff);
      const openTarget=car.speed<.3?1:0;
      setBusDoors(car,clamp(car.doorOpen+(openTarget?dt*1.6:-dt*1.6),0,1));
      car.bodyGroup.position.y=lerp(car.bodyGroup.position.y,car.speed<.3?-.075:0,dt*3);
      continue;
    }
    const route=car.route;
    const stop=nextBusStop(route,car.routeS);
    const distToStop=busStopDistance(route,car.routeS,stop);
    if(car.dwell>0){
      car.dwellAge=(car.dwellAge||0)+dt;
      if(player.mode==='walk'&&player.pos.distanceTo(car.group.position)<16&&(car.dwellHold||0)<14){
        car.dwell=Math.max(car.dwell,2.2);car.dwellHold=(car.dwellHold||0)+dt;
      }
      car.dwell-=dt;car.speed=0;
      if(car.dwellStop){const dp=routePoint(car.route,car.routeS);
        car.kerbPull=lerp(car.kerbPull||0,3.4,1-Math.exp(-2.2*dt));
        car.group.position.set(dp.x+dp.fz*(car.kerbPull||0),0,dp.z-dp.fx*(car.kerbPull||0));}
      const openTarget=car.dwell>.7?1:0;
      setBusDoors(car,clamp(car.doorOpen+(openTarget?dt*1.6:-dt*1.6),0,1));
      car.bodyGroup.position.y=lerp(car.bodyGroup.position.y,-.075,dt*3);
      car.brakeLight=true;car.turnSignal=1;
      if(car.tailMat)car.tailMat.color.setHex(0xffffff);
      setIndicators(car,1,true,now);
      if(player.queuedBusStop===car.dwellStop&&player.mode==='walk'){
        const d=Math.hypot(player.pos.x-car.group.position.x,player.pos.z-car.group.position.z);
        const atShelter=Math.hypot(player.pos.x-car.dwellStop.shelterX,player.pos.z-car.dwellStop.shelterZ)<9;
        if(d<12&&atShelter&&(car.dwellAge||0)>3.2)boardBus(car,car.dwellStop); // v62 walked away = no auto-board; v66 delay leaves a window to steal instead
      }
      if(car.dwell<=0){
        car.dwellStop=null;car.dwellAge=0;car.dwellHold=0;car.stopRequest=false;car.turnSignal=-1;
        const nx=nextBusStop(route,car.routeS+1);
        busAnnouncement(car,'発車します。次は「'+nx.name+'」です');
        airBrakeSound(car.group.position);
      }
      continue;
    }
    car.bodyGroup.position.y=lerp(car.bodyGroup.position.y,0,dt*3);
    if(car.doorOpen>0)setBusDoors(car,Math.max(0,car.doorOpen-dt*1.6));
    let target=11.5;
    if(distToStop<42)target=Math.min(target,Math.max(1.2,distToStop*.32));
    const ahead=routePoint(route,car.routeS+16);
    const turn=angleDiff(ahead.angle,car.angle);
    if(Math.abs(turn)>.35)target=Math.min(target,5.2);
    const fx=Math.sin(car.angle),fz=Math.cos(car.angle);
    for(const other of cars){
      if(other===car||other.dead)continue;
      const dx=other.group.position.x-car.group.position.x,dz=other.group.position.z-car.group.position.z;
      const fwd=dx*fx+dz*fz,lat=Math.abs(dx*fz-dz*fx);
      if(fwd>0&&fwd<17&&lat<2.6){target=Math.min(target,fwd<9?0:4.5);break;}
    }
    if(player.mode==='walk'){
      const dx=player.pos.x-car.group.position.x,dz=player.pos.z-car.group.position.z;
      const fwd=dx*fx+dz*fz,lat=Math.abs(dx*fz-dz*fx);
      if(fwd>0&&fwd<13&&lat<2.4)target=0;
    }
    const accel=target>car.speed?1.55:3.4;
    car.speed+=clamp(target-car.speed,-accel*dt,accel*dt);
    if(car.speed<0)car.speed=0;
    car.brakeLight=target<car.speed-.2;
    car.turnSignal=distToStop<30?1:(Math.abs(turn)>.35?(turn>0?1:-1):0);
    if(car.tailMat)car.tailMat.color.setHex(car.brakeLight?0xffffff:0x8a8a8a);
    setIndicators(car,car.turnSignal,false,now);
    car.routeS=(car.routeS+car.speed*dt)%route.total;
    const pt=routePoint(route,car.routeS);
    // v67: pull in toward the kerb as the stop approaches, merge back
    // out after departure, so the bus stops beside the shelter instead
    // of in the middle of the road.
    const pullTarget=distToStop<34?3.4:0;
    car.kerbPull=lerp(car.kerbPull||0,pullTarget,1-Math.exp(-1.6*dt));
    car.group.position.set(pt.x+pt.fz*(car.kerbPull||0),0,pt.z-pt.fx*(car.kerbPull||0));
    car.angle+=angleDiff(pt.angle,car.angle)*Math.min(1,dt*3.2);
    car.group.rotation.y=car.angle;
    car.steerVisual=clamp(angleDiff(pt.angle,car.angle)*1.6,-.5,.5);
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/.44;
    car.bodyGroup.rotation.z=lerp(car.bodyGroup.rotation.z,clamp(-car.steerVisual*car.speed*.006,-.035,.035),dt*4);
    car.bodyGroup.rotation.x=lerp(car.bodyGroup.rotation.x,clamp((target-car.speed)*.004,-.02,.025),dt*4);
    if(distToStop<1.1&&car.speed<2.2){
      car.speed=0;car.dwellStop=stop;car.dwellAge=0;car.dwellHold=0;
      const wantsBoard=player.queuedBusStop===stop&&player.mode==='walk';
      car.dwell=(wantsBoard||player.bus===car)?11:8;
      airBrakeSound(car.group.position);
      busAnnouncement(car,'「'+stop.name+'」に到着。ドアが開きます');
      beep(880,.1,'sine',.035);
    }
  }
}
function nearestCar(maxDist=5.2){
  // v62: route buses live in `cars` too, but they are never a "car" target:
  // trying to get into a car must not steal/board a passing bus.
  let best=null,bd=maxDist;
  for(const car of cars){if(car.dead||car.routeBus||car.type==='bus')continue;const d=car.group.position.distanceTo(player.pos);if(d<bd){bd=d;best=car;}}
  return best;
}
function facingDot(x,z){
  const dx=x-player.pos.x,dz=z-player.pos.z,d=Math.hypot(dx,dz)||1;
  return (dx*Math.sin(player.faceAngle)+dz*Math.cos(player.faceAngle))/d;
}
// v62: one explicit ride target. Nearest + facing wins; the button shows
// exactly what will happen. A bus can only be stolen while it is dwelling
// at its stop (clear intent) and carries a score penalty, so a car/bike
// beside the player always beats a bus. Passenger boarding stays on the
// interact button at the bus stop.
function rideTarget(){
  if(player.mode!=='walk'||player.insideShop>=0||player.insideHome||player.station)return null;
  const cand=[];
  const car=nearestCar(6.4);
  if(car){const d=car.group.position.distanceTo(player.pos);
    cand.push({kind:'car',obj:car,dist:d,score:d-facingDot(car.group.position.x,car.group.position.z)*2.4-(car.own?1.6:0),
      label:car.own?'自分のスポーツカーに乗る':car.police?'パトカーを奪う':car.occupied?'車を奪う':'車に乗る'});}
  const bike=nearestParkedBike(4.4);
  if(bike){const d=bike.g.position.distanceTo(player.pos);
    cand.push({kind:'bike',obj:bike,dist:d,score:d-facingDot(bike.g.position.x,bike.g.position.z)*1.4,label:'自転車に乗る'});}
  const boat=nearestRideableBoat(9);
  if(boat){const d=boat.group.position.distanceTo(player.pos);
    cand.push({kind:'boat',obj:boat,dist:d,score:d-facingDot(boat.group.position.x,boat.group.position.z)*2.0,label:'ボートに乗る'});}
  const air=nearestAircraft(8.5);
  if(air){const d=air.group.position.distanceTo(player.pos);
    cand.push({kind:'air',obj:air,dist:d,score:d-facingDot(air.group.position.x,air.group.position.z)*2.0,
      label:air.kind==='plane'?'飛行機に乗る':'ヘリに乗る'});}
  const sb=nearestStolenBus(8);
  if(sb)cand.push({kind:'busSteal',obj:sb.car,dist:sb.dist,score:sb.dist-facingDot(sb.car.group.position.x,sb.car.group.position.z)*2.2-1.2,label:'バスに乗る（運転）'});
  const bb=stealableBus();
  if(bb){const d=bb.dist;
    const handVehicle=cand.some(c=>(c.kind==='car'||c.kind==='bike')&&c.dist<4.6);
    cand.push({kind:'busSteal',obj:bb.car,dist:d,score:d-facingDot(bb.car.group.position.x,bb.car.group.position.z)*2.2+(handVehicle?7:0),label:busDriverDown(bb.car)?'バスに乗る（運転）':'バスを奪う'});}
  cand.sort((a,b)=>a.score-b.score);
  return cand[0]||null;
}
function nearestParkedBike(maxDist=3.4){
  let best=null,bd=maxDist;
  for(const g of parkedBikes){if(!g.userData.bike||g.userData.bike.wrecked)continue;const d=g.position.distanceTo(player.pos);if(d<bd){bd=d;best=g.userData.bike;}} // v84 wrecked bike not rideable
  return best;
}
function toggleBike(targetBike=null){
  if(player.dead)return;
  if(player.mode==='bike'&&player.bike){
    const bike=player.bike,side=new THREE.Vector3(Math.cos(player.bikeAngle),0,-Math.sin(player.bikeAngle));
    const rolling=Math.abs(player.bikeSpeed)>3;
    player.pos.copy(bike.g.position).addScaledVector(side,.85);player.pos.y=bike.g.position.y;
    if(rolling){player.vel.set(Math.sin(player.bikeAngle)*player.bikeSpeed*.55,0,Math.cos(player.bikeAngle)*player.bikeSpeed*.55);player.landDip=.22;shake=Math.min(1,shake+.12);}
    bike.g.rotation.z=.07;player.mode='walk';player.bike=null;player.bikeSpeed=0;player.vel.set(0,0,0);
    document.body.classList.remove('cycling');$('btnEnter').textContent='乗る';$('btnRun').textContent='走る';$('btnGas').textContent='アクセル';$('btnBrake').textContent='ブレーキ';$('btnHorn').textContent='クラクション';
    message(rolling?'自転車から飛び降りた':'自転車を停めた');beep(330,.07,'sine',.045);return;
  }
  const bike=targetBike||nearestParkedBike();if(!bike){message('近くに乗れる自転車がない');return;}
  if(bike.wrecked){message('大破した自転車は漕げない。しばらくすると撤去されて新しいのが来る',3);return;} // v84
  player.mode='bike';player.bike=bike;player.bikeSpeed=0;player.bikeAngle=bike.g.rotation.y;player.bikePhase=0;player.bikeLean=0;
  bike.g.rotation.z=0;bike.g.visible=true;player.pos.copy(bike.g.position);player.faceAngle=player.bikeAngle;
  player.yaw=player.bikeAngle+Math.PI;player.pitch=-.04;player.vel.set(0,0,0);player.elevated=false;
  document.body.classList.add('cycling');$('btnEnter').textContent='降りる';$('btnRun').textContent='全力';$('btnGas').textContent='漕ぐ';$('btnBrake').textContent='ブレーキ';$('btnHorn').textContent='ベル';message('左右で曲がる・漕ぐで進む・ブレーキで止まる',2.6);
  message('自転車：漕ぐで進む、全力で加速、ベルは右のボタン一つ、降りるは右上',3.2);beep(2093,.13,'sine',.04);
}
function finishEnterCar(car){
  if(!car||!car.group)return;
  if(car.wrecked||car.dead){message('大破した'+(car.type==='bus'?'バス':'車')+'は動かない。しばらくすると撤去されて新しいのが来る',3.2);beep(220,.1,'square',.045);return;} // v84
  car.speed=0;car.slip=0;car.steerInput=0;car.suspension=car.suspension||0;car.suspensionVel=car.suspensionVel||0;
  if(![car.group.position.x,car.group.position.y,car.group.position.z,car.angle].every(Number.isFinite)){car.group.position.set(7,0,18);car.angle=0;}
  player.mode='drive';player.car=car;player.aircraft=null;player.vel.set(0,0,0);car.ai=false;car.occupied=false;car.speed=0;
  if(car.police)car.stolen=true;
  if(car.routeBus){car.stolen=true;car.dwell=0;car.dwellStop=null;car.dwellAge=0;car.dwellHold=0;player.queuedBusStop=null;setBusDoors(car,0);car.bodyGroup.position.y=0;}
  noiseBurst(.09,.10,460);noiseAt(car.group.position,.16,.14,340,26,.05);toneAt(car.group.position,1046,.09,'sine',.03,0,24,.28);toneAt(car.group.position,1568,.1,'sine',.025,0,24,.42);document.body.classList.add('driving');document.body.classList.toggle('busdrive',car.type==='bus');document.body.classList.remove('flying');
  player.yaw=car.angle+Math.PI;player.pitch=-.03;$('btnEnter').textContent='降りる';
  $('btnGas').textContent='アクセル';$('btnBrake').innerHTML='ブレーキ<small>バック</small>';$('btnHorn').textContent='クラクション';$('btnExitVehicle').textContent='車を降りる';
  message(car.police?'パトカーを奪った！ハンドルを回して運転、「降りる」はいつでも押せる':car.type==='bus'?'バス運転：ハンドルを回す、アクセル／ブレーキ。停車中に「調べる」で客席へ。バスの中では警察にバレない':'運転：ハンドルを回す、アクセル／ブレーキ（バック）。「降りる」はいつでも押せる',3.4);beep(330,.09,'square',.06);
}
function startCarjack(car){
  if(player.carjack)return;
  car.ai=false;car.speed=0;
  const side=new THREE.Vector3(Math.cos(car.angle),0,-Math.sin(car.angle));
  const doorPos=car.group.position.clone().addScaledVector(side,2.15);doorPos.y=car.group.position.y;
  player.carjack={car,t:0,doorPos,driver:null,door:null};
  player.faceAngle=Math.atan2(car.group.position.x-player.pos.x,car.group.position.z-player.pos.z);
  message(car.police?'警官を引きずり下ろしてパトカーを奪う！':'運転手を引きずり下ろす！');noiseBurst(.14,.18,700);shake=Math.min(1,shake+.22);
  addCombo(car.police?'パトカーを奪う！':'車を奪う！',car.police?1000:500);
  witnessCrime(car.group.position,{key:'carjack',stars:car.police?2:1,cap:5,sound:36,label:car.police?'パトカー強奪':'車を奪うところ',victimDriver:true,driverCar:car,excludeCar:car});
  panicAround(car.group.position,34,'carjack');
}
function updateCarjack(dt,now){
  const cj=player.carjack;if(!cj)return false;
  cj.t+=dt;const car=cj.car;
  car.speed=0;car.group.rotation.y=car.angle;
  // Player steps to the driver door, yanks it open, driver spills out hands-up.
  player.pos.lerp(cj.doorPos,1-Math.exp(-7*dt));
  player.faceAngle=angleLerp(player.faceAngle,Math.atan2(car.group.position.x-player.pos.x,car.group.position.z-player.pos.z),1-Math.exp(-10*dt));
  player.punchT=Math.max(player.punchT,cj.t<.45?.55:0);player.punchSide=-1;
  if(cj.t>=.28&&!cj.driver){
    for(const part of car.driverParts||[])part.visible=false;
    const side=new THREE.Vector3(Math.cos(car.angle),0,-Math.sin(car.angle));
    const out=car.group.position.clone().addScaledVector(side,2.5);
    cj.driver=makePed(out.x,out.z);cj.driver.group.position.y=car.group.position.y;
    cj.driver.hp=100;cj.driver.panic=4;cj.driver.crouch=.9;cj.driver.stumble=1.2;
    cj.driver.fleeAngle=car.angle-Math.PI/2+rand(-.4,.4);cj.driver.angle=cj.driver.fleeAngle;
    const door=box(.06,1.05,1.05,stdMat(0x39424c,.4,.4),0,0,0,scene,false);
    door.position.copy(car.group.position).addScaledVector(side,1.18);door.position.y+=.82;
    door.rotation.y=car.angle;cj.door=door;
    noiseBurst(.16,.22,560);beep(240,.14,'square',.07,-80);shake=Math.min(1,shake+.28);
    message(car.police?'警官「止まれー！」':'運転手「ひいっ！」',1.4);
  }
  if(cj.door)cj.door.rotation.y=car.angle-clamp((cj.t-.28)*3.2,0,1)*1.15;
  if(cj.driver&&cj.t>=.72){cj.driver.crouch=0;cj.driver.flee=4.2;cj.driver.panic=4;}
  playerAvatar.visible=player.view!=='first';
  playerAvatar.position.copy(player.pos);playerAvatar.rotation.set(0,player.faceAngle,0);
  poseHuman(playerRig,{phase:bob,speed:.25,moving:.55,run:.2,dt,aim:.15,idle:now,punch:clamp(player.punchT*1.8,0,1),punchSide:-1});
  const dist=player.view==='far'?9.2:5.2,target=player.pos.clone();target.y+=1.45;
  const desired=target.clone().add(new THREE.Vector3(Math.sin(player.yaw)*dist*.72,2.0,Math.cos(player.yaw)*dist*.72));
  cameraPos.lerp(desired,1-Math.exp(-8*dt));camera.position.copy(cameraPos);
  if(cj.t>=1.05){
    if(cj.door)scene.remove(cj.door);
    player.carjack=null;finishEnterCar(car);
  }
  return true;
}
function toggleCar(targetCar=null){
  if(player.dead||player.carjack)return;
  if(player.mode==='drive'&&player.car){
    const car=player.car,moving=Math.abs(car.speed)>4;
    player.mode='walk';document.body.classList.remove('driving','busdrive');
    const side=new THREE.Vector3(Math.cos(car.angle),0,-Math.sin(car.angle));
    player.pos.copy(car.group.position).addScaledVector(side,2.6);player.pos.y=car.group.position.y;
    player.elevated=car.elevated;if(car.bodyGroup)car.bodyGroup.visible=true;for(const fg of car.frontWheelGroups||[])fg.visible=true;cockpit.visible=false;player.car=null;car.ai=false;car.occupied=false;
    if(moving){player.vel.set(Math.sin(car.angle)*car.speed*.35,0,Math.cos(car.angle)*car.speed*.35);car.speed*=.72;
      if(Math.abs(car.speed)>18)damagePlayer(5,'走行中の車から飛び降りた。');}
    else{player.vel.set(0,0,0);car.speed=0;}
    gas=brake=handbrake=boostHeld=false;wheelAngle=0;wheelSteer=0;
    $('btnEnter').textContent='乗る';message(moving?'車から飛び降りた':car.type==='bus'?'バスを降りた':'車から降りた');beep(220,.08,'square',.05);noiseBurst(.07,.07,460);
    saveProgress();return;
  }
  // v62: only the explicit ride target (or nearest non-bus car). A bus is
  // entered here only when rideTarget chose 'バスを奪う' at its stop.
  const car=targetCar||nearestCar(6.4);
  if(!car){message('近くに乗れる車がない。バスはバス停で停車中に「バスを奪う」／「調べる」で乗車');return;}
  if(Math.abs(car.speed)>7){message(car.type==='bus'?'バスが走っている。バス停で止まったら「バスを奪う」':'速すぎて奪えない。止まっている車へ');return;}
  if(car.routeBus&&busDriverDown(car)){ // v81 take the empty driver seat
    if(car.busDriver)car.busDriver.group.position.set(-.38,.55,2.55);
    car.driverDown=false;finishEnterCar(car);return;}
  if(car.occupied){startCarjack(car);return;}
  if(car.police&&!car.stolen){addCombo('パトカーを奪う！',1000);witnessCrime(car.group.position,{key:'carjack',stars:2,cap:5,sound:34,label:'パトカー強奪'});panicAround(car.group.position,36,'carjack');}
  finishEnterCar(car);
}
function toggleAircraft(targetAir=null){
  if(player.dead||player.carjack)return;
  if(player.mode==='fly'&&player.aircraft){
    const air=player.aircraft,alt=air.group.position.y;
    player.mode='walk';document.body.classList.remove('flying');
    const side=new THREE.Vector3(Math.cos(air.angle),0,-Math.sin(air.angle));
    player.pos.copy(air.group.position).addScaledVector(side,air.kind==='plane'?4.2:3.2);
    player.pos.y=Math.max(0,alt-1.2);if(air.cockpitGlass)air.cockpitGlass.visible=true;player.aircraft=null;player.elevated=false;yokePitch=0;wheelSteer=0;
    player.vel.set(Math.sin(air.angle)*Math.min(air.speed,18)*.35,0,Math.cos(air.angle)*Math.min(air.speed,18)*.35);
    player.vy=alt>5?-2.2:0;player.onGround=alt<=2.2;
    gas=brake=flyUp=flyDown=false;wheelAngle=0;wheelSteer=0;
    $('btnEnter').textContent='乗る';$('btnGas').textContent='アクセル';$('btnBrake').innerHTML='ブレーキ<small>バック</small>';
    message(alt>5?'パラシュートで降下中':'機体から降りた',2.4);beep(300,.09,'sine',.05);saveProgress();return;
  }
  const air=targetAir||nearestAircraft();if(!air){message('近くに乗れる飛行機・ヘリがない');return;}
  if(air.pilot&&!air.pilot.dead&&air.pilot.group.parent===air.group){
    // drag the captain out, GTA-style
    const wp=air.pilot.group.getWorldPosition(new THREE.Vector3());
    scene.attach(air.pilot.group);
    const side=new THREE.Vector3(Math.cos(air.angle),0,-Math.sin(air.angle));
    air.pilot.group.position.copy(air.group.position).addScaledVector(side,3.6);
    air.pilot.group.position.y=Math.max(0,air.group.position.y-1.2);
    air.pilot.baseY=air.pilot.group.position.y;air.pilot.homePos=air.pilot.group.position.clone();
    air.pilot.seated=false;air.pilot.panic=5;air.pilot.crouch=.9;air.pilot.stumble=1.2;air.pilot.fleeT=3.5;air.pilot.fleeFrom=player.pos.clone();
    message(air.kind==='plane'?'機長を引きずり出して飛行機を奪った！':'パイロットを引きずり出してヘリを奪った！',3);
    addCombo(air.kind==='plane'?'飛行機を奪った！':'ヘリを奪った！',1000);
    witnessCrime(air.group.position,{key:'airjack',stars:2,cap:4,sound:40,label:'機体を奪うところ'});
    panicAround(air.group.position,40,'carjack');
  }
  player.mode='fly';player.aircraft=air;air.camSnap=true;player.yaw=air.angle+Math.PI;player.car=null;player.vel.set(0,0,0);
  player.pos.copy(air.group.position);player.yaw=air.angle+Math.PI;player.pitch=-.03;player.faceAngle=air.angle;
  document.body.classList.add('flying');document.body.classList.remove('driving');
  $('btnEnter').textContent='降りる';$('btnGas').textContent='アクセル';$('btnBrake').innerHTML='ブレーキ<small>減速</small>';$('btnExitVehicle').textContent='降りる';
  message(air.kind==='plane'?'飛行機：アクセルで滑走、速度が出たら操縦桿を引く。操縦桿左右で旋回':'ヘリ：操縦桿を引いて離陸、アクセルで前進、操縦桿左右で向き、押して下降',4);
  beep(520,.12,'sine',.06);noiseBurst(.18,.10,520);
}

// Rideable small boats at piers (bay / rivers / canals).
function nearestRideableBoat(maxDist=9){
  let best=null,bd=maxDist;
  for(const b of rideableBoats){if(b.wrecked||b.dead)continue;const d=b.group.position.distanceTo(player.pos);if(d<bd){bd=d;best=b;}} // v84 wrecked boat not rideable
  return best;
}
function toggleBoat(targetBoat=null){
  if(player.dead||player.carjack)return;
  if(player.mode==='boat'&&player.boat){
    const boat=player.boat,side=new THREE.Vector3(Math.cos(boat.angle),0,-Math.sin(boat.angle));
    player.mode='walk';document.body.classList.remove('boating');
    player.pos.copy(boat.group.position).addScaledVector(side,2.4);
    const onPier=isPierAt(player.pos.x,player.pos.z);
    player.pos.y=onPier?0:(isWaterAt(player.pos.x,player.pos.z)?-.62:0);
    player.vel.set(Math.sin(boat.angle)*boat.speed*.3,0,Math.cos(boat.angle)*boat.speed*.3);
    player.boat=null;gas=brake=handbrake=boostHeld=false;wheelAngle=0;wheelSteer=0;
    $('btnEnter').textContent='乗る';$('btnGas').textContent='アクセル';$('btnBrake').innerHTML='ブレーキ<small>バック</small>';$('btnHorn').textContent='クラクション';
    message(onPier?'桟橋に降りた':'船から降りた（泳いで岸へ）',2.4);beep(300,.09,'sine',.05);noiseBurst(.12,.08,520);
    saveProgress();return;
  }
  const boat=targetBoat||nearestRideableBoat();if(!boat){message('近くに乗れるボートがない。桟橋へ');return;}
  if(boat.wrecked||boat.dead){message('大破したボートは動かない。しばらくすると撤去されて新しいのが来る',3);return;} // v84
  player.mode='boat';player.boat=boat;boat.camSnap=true;player.car=null;player.aircraft=null;player.vel.set(0,0,0);
  boat.speed=0;player.pos.copy(boat.group.position);player.pos.y=.55;
  player.yaw=boat.angle+Math.PI;player.pitch=-.04;player.faceAngle=boat.angle;player.elevated=false;
  document.body.classList.add('boating');document.body.classList.remove('driving','flying');
  $('btnEnter').textContent='降りる';$('btnGas').textContent='アクセル';$('btnBrake').innerHTML='ブレーキ<small>バック</small>';
  $('btnHorn').textContent='汽笛';$('btnExitVehicle').textContent='船を降りる';
  message(`${boat.name}：舵輪を回して舵、アクセルで前進、ブレーキで減速／バック。水面だけ進める。「船を降りる」はいつでも`,3.8);
  beep(392,.16,'sine',.06);setTimeout(()=>beep(294,.22,'sine',.05),180);noiseBurst(.16,.07,480);
}
function stationAction(station){ // v72 one predicate for label + action, so they never disagree
  const {along,across}=stationLocal(station,player.pos);
  if(Math.abs(across)<3.4)return 'platform'; // actually on the track deck
  if(player.pos.distanceTo(station.exitPoint)<11||along>20)return 'exit'; // exit end beats boarding
  if(stoppedTrainAt(station))return 'board';
  return 'reserve';
}
function stationExitGrace(station){ // just left this station: do not bounce straight back in
  const g=player.justExitedStation;
  return !!(g&&g.station===station&&performance.now()/1000<g.until);
}
function returnToPlatform(station){
  if(!station)return false;
  player.station=station;player.queuedBoard=null;player.mode='walk';
  player.pos.copy(station.platform);player.pos.y=station.platformY;
  player.vel.set(0,0,0);player.vy=0;player.onGround=true;player.elevated=false;
  $('btnEnter').textContent='電車に乗る';
  message(`${station.name}駅ホームに戻った。出口はホーム端の「駅を出る」`,2.6);beep(520,.09,'sine',.05);
  return true;
}
function stationTrackNear(){
  // On/near a track deck close to a station, even outside station mode.
  if(player.mode!=='walk'||player.insideShop>=0||player.insideHome)return null;
  let best=null,bd=75;
  for(const st of railStations){
    if(stationExitGrace(st))continue; // v72
    const {along,across}=stationLocal(st,player.pos);
    if(Math.abs(across)>5.4)continue;
    if(Math.abs(player.pos.y-(st.line.y+.15))>3.2&&Math.abs(player.pos.y-st.platformY)>3.2)continue;
    const d=Math.hypot(along,across);
    if(d<bd){bd=d;best=st;}
  }
  return best;
}
function enterStation(station){
  player.justExitedStation=null;
  player.station=station;player.vel.set(0,0,0);player.elevated=false;
  player.pos.copy(station.platform);player.pos.y=station.platformY;player.onGround=true;player.vy=0;
  player.yaw=station.angle+Math.PI;player.faceAngle=station.angle;
  const train=stoppedTrainAt(station),info=nextTrainInfo(station);
  $('btnEnter').textContent='電車に乗る';
  message(train?`${station.line.name} ${station.name}駅ホーム：電車が停車中。「電車に乗る」ボタンで乗車（長めに停車）`:
    `${station.line.name} ${station.name}駅ホーム：次の電車まで${trainEtaText(station)}。来たら「電車に乗る」ボタン（先に押すと予約乗車）`,4.2);
  beep(660,.1,'sine',.055);noiseBurst(.06,.045,900);
}
function exitStation(){
  const station=player.station;if(!station)return;
  player.station=null;player.queuedBoard=null;$('btnEnter').textContent='乗る';player.vel.set(0,0,0);player.vy=0;
  // v72: land outside the entrance, facing away, with a short grace so
  // the entrance/track判定 cannot pull the player back to the platform.
  const out=new THREE.Vector3(station.entrance.x-station.x,0,station.entrance.z-station.z);
  if(out.lengthSq()<.01)out.set(station.nx*station.side,0,station.nz*station.side);
  out.normalize();
  player.pos.copy(station.entrance).addScaledVector(out,3.2);player.pos.y=0;player.onGround=true;player.elevated=false;
  player.yaw=Math.atan2(-out.x,-out.z);player.faceAngle=player.yaw+Math.PI;
  player.justExitedStation={station,until:performance.now()/1000+1.6};
  message(`${station.name}駅を出た`);beep(330,.08,'sine',.05);
}
function reserveTrain(train,station){ // v72: reservation also hurries the train's current stop
  player.queuedBoard=train;
  if(train.dwell>0&&train.station!==station)train.dwell=Math.min(train.dwell,5);
  message(`乗車予約した。次の電車まで${trainEtaText(station)}、来たらすぐ自動で乗る`,3);beep(784,.1,'sine',.05);
}
function trainCarIndex(train,offset){ // v79 which car the player is in
  const local=train.dir*offset;
  return clamp(Math.round((30.6-local)/20.4),0,3);
}
function nearestStolenTrain(maxDist=16){ // v79 your stolen train stays yours nearby
  let best=null,bd=maxDist;
  for(const t of trains){
    if(!t.stolen||t.wrecked||player.train===t||t.speed>.4)continue; // v84 wreck cannot be re-boarded as yours
    for(const c of t.cars){
      const d=Math.hypot(player.pos.x-c.group.position.x,player.pos.z-c.group.position.z);
      if(d<bd){bd=d;best={train:t,dist:d};}
    }
  }
  return best;
}
function boardTrain(train,opts={}){
  if(!train)return;
  if(train.wrecked){message('大破した電車には乗れない。しばらくすると撤去されて新しい編成が来る',3);return;} // v84
  train.doorOpen=1;player.queuedBoard=null;
  ensureTrainPassengers(train);
  const fare=train.stolen?0:240; // v79 re-boarding your stolen train is free
  if(player.money>=fare)player.money-=fare;
  player.mode='train';player.train=train;player.station=null;player.vel.set(0,0,0);
  // v72: step in at the door nearest where the player was standing
  // (old spawn was offset 0 = the gangway between cars 2 and 3).
  const stPt=pointAtDistance(train.line,train.station?train.station.s:train.s);
  const along=(player.pos.x-stPt.x)*stPt.tx+(player.pos.z-stPt.z)*stPt.tz;
  let doorOffset=train.dir*10.2,bestDoor=1e9;
  for(let i=0;i<4;i++)for(const dc of[-6.2,0,6.2]){const o=train.dir*(30.6-i*20.4+dc);if(Math.abs(o-along)<bestDoor){bestDoor=Math.abs(o-along);doorOffset=o;}}
  player.trainOffset=clamp(doorOffset,-39.3,39.3);player.trainLateral=0;player.trainSeated=false;player.trainCab=false;
  player.yaw=train.cars[0].group.rotation.y+Math.PI;player.pitch=-.02;
  $('btnEnter').textContent='降りる';document.body.classList.add('train');
  message(train.stolen?`自分の電車にまた乗った。先頭車の運転席で「調べる」と運転再開、客席はそのまま歩ける`
    :`${train.line.name}に乗った（¥${fare}）。次は ${train.nextStation.name}駅。車両間は貫通路を歩いて移動、先頭車に運転士がいる`,4.2);
  beep(784,.14,'sine',.05);setTimeout(()=>beep(1047,.18,'sine',.045),150);
}
function alightTrain(){
  const train=player.train;if(!train)return;
  // v79 bus rules: your stolen train lets you off whenever it is stopped,
  // and stays there so you can get back on.
  if((train.stolen||train.playerDrive||train.wrecked)&&train.speed<.4){ // v84 escape a wreck anywhere it stopped
    train.notch=0;train.doorOpen=1;
    if(train.station)train.dwell=Math.max(train.dwell,8);
    const station=train.station;
    player.mode='walk';player.train=null;player.trainSeated=false;player.trainCab=false;player.vel.set(0,0,0);
    if(station&&train.dwell>0){
      player.station=station;player.pos.copy(station.platform);player.pos.y=station.platformY;
      player.onGround=true;player.elevated=false;
      message(`${station.name}駅で降りた。電車は待っている。「乗る」でまた乗れる`,3.2);
    }else{
      const pt=pointAtDistance(train.line,train.s+player.trainOffset);
      const trackLateral=train.dir>0?2.25:-2.25,side=player.trainLateral>=0?1:-1;
      player.station=null;
      player.pos.set(pt.x+pt.nx*(trackLateral+side*4.3),train.line.y+1.05,pt.z+pt.nz*(trackLateral+side*4.3));
      player.onGround=true;player.elevated=train.line.y>0;
      message('電車を降りた。近くに停めてある間は「乗る」でまた乗れる',3.2);
    }
    $('btnEnter').textContent='乗る';document.body.classList.remove('train');
    beep(660,.1,'sine',.05);return;
  }
  if(!train.station||train.dwell<=0){
    message(`走行中は降りられない。次は ${train.nextStation.name}駅`,2.4);beep(220,.1,'square',.045);return;
  }
  const station=train.station;
  player.mode='walk';player.train=null;player.trainSeated=false;player.trainCab=false;player.station=station;player.vel.set(0,0,0);
  player.pos.copy(station.platform);player.pos.y=station.platformY;player.onGround=true;player.elevated=false;
  $('btnEnter').textContent='乗る';document.body.classList.remove('train');
  message(`${station.name}駅で降りた`);beep(660,.1,'sine',.05);
}
function toggleEnter(){
  if(player.dead)return;
  if(player.mode==='drive'){toggleCar();return;}
  if(player.mode==='boat'){toggleBoat();return;}
  if(player.mode==='fly'){toggleAircraft();return;}
  if(player.mode==='train'){alightTrain();return;}
  if(player.mode==='bus'){
    const car=player.bus;
    if(car&&car.stolen){ // v78 your bus: get off whenever stopped
      if(Math.abs(car.speed)<1.2){alightBus();return;}
      message('走行中は降りられない。運転席に戻って止めて',2.2);return;
    }
    if(car&&((car.wrecked||car.dead)&&Math.abs(car.speed)<1.2)){alightBus();return;} // v84 escape a wrecked bus
    if(car&&(car.dwell>0||(busDriverDown(car)&&Math.abs(car.speed)<1.2))){alightBus();return;} // v81 get off a stopped driverless bus
    if(car&&!car.stopRequest){
      car.stopRequest=true;
      const next=nextBusStop(car.route,car.routeS);
      message('降車ボタンを押した。次は「'+next.name+'」で停まる',2.6);
      beep(1318,.12,'sine',.05);showSubtitle('車内放送「次、停まります」',1.8);
    }else if(car)message('降車ボタンは押してある。次で停まる',1.6);
    return;
  }
  if(player.mode==='bike'){toggleBike();return;}
  if(player.mode==='walk'&&player.station){
    const train=stoppedTrainAt(player.station);
    if(train){boardTrain(train);return;}
    const info=nextTrainInfo(player.station);
    if(info){reserveTrain(info.train,player.station);return;}
    message(`電車を待っている。次の電車まで${trainEtaText(player.station)}。「電車に乗る」を押せば来たら自動で乗る`,3);return;
  }
  {const st2=nearestStolenTrain(16); // v79 get back on your stolen train
   if(st2){boardTrain(st2.train,{reboard:true});return;}}
  // v62: a vehicle beside the player beats station/train proximity, so
  // pressing enter next to your car never boards a train or bus instead.
  const target=rideTarget();
  if(target){
    if(target.kind==='car'||target.kind==='busSteal')toggleCar(target.obj);
    else if(target.kind==='bike')toggleBike(target.obj);
    else if(target.kind==='boat')toggleBoat(target.obj);
    else if(target.kind==='air')toggleAircraft(target.obj);
    return;
  }
  // Stopped train nearby even if not in station mode (tracks / entrance):
  if(player.mode==='walk'&&player.insideShop<0&&!player.insideHome){
    for(const st of railStations){
      const t=stoppedTrainAt(st);
      if(t&&Math.hypot(player.pos.x-st.x,player.pos.z-st.z)<26){player.station=st;boardTrain(t);return;}
    }
  }
  const stationNear=player.mode==='walk'&&player.insideShop<0&&!player.insideHome?nearestStationEntrance():null;
  if(stationNear&&!stationExitGrace(stationNear)){enterStation(stationNear);return;} // v72
  message('近くに乗れる車・自転車・飛行機・ヘリ・ボートがない。駅入口では「乗る」でホームへ、バス停では「調べる」でバスに乗る');
}
function reload(){
  if(!started||player.dead)return;
  if(player.mode!=='walk'&&player.mode!=='train'&&player.mode!=='bus')return;
  const w=currentWeapon(),a=currentAmmo();
  if(w.type==='melee'||w.type==='blade'){
    const wheel=$('weaponWheel');if(wheel){refreshWeaponUI();toggleAreaPanel(false);wheel.classList.toggle('hidden');}
    return;
  }
  if(player.reloading>0)return;
  if(a.mag>=(w.mag||0)){message(`${w.name}は装填済み`,1);return;}
  if(a.reserve<=0){message(`${w.name}の予備弾がない。薬局・回復で補給できる`,2.2);beep(220,.12,'square',.05);return;}
  player.reloading=w.id==='rocket'?1.8:w.id==='sniper'?1.55:w.id==='shotgun'?1.45:w.type==='flame'?1.15:.92;
  player.reloadingWeapon=player.weaponIndex;
  message(`${w.name} 装填中…`,1);beep(180,.12,'square',.05);setTimeout(()=>beep(320,.08,'square',.04),180);
  refreshWeaponUI();
}
function finishReload(){
  const idx=player.reloadingWeapon>=0?player.reloadingWeapon:player.weaponIndex;
  const w=WEAPONS[idx],a=player.weaponAmmo[idx];
  if(w&&a&&(w.mag||0)>0){
    const need=(w.mag||0)-a.mag,take=a.reserve===Infinity?need:Math.min(need,a.reserve);
    a.mag+=take;if(a.reserve!==Infinity)a.reserve-=take;
  }
  player.reloading=0;player.reloadingWeapon=-1;syncLegacyAmmo();refreshWeaponUI();
  message(`${w?w.name:'武器'} 装填完了 ${weaponAmmoText(w,a)}`,.9);beep(760,.09,'square',.05);
}
const raycaster=new THREE.Raycaster();
function aimDirection(spread=0){
  const dir=new THREE.Vector3();camera.getWorldDirection(dir);
  if(spread>0){dir.x+=rand(-spread,spread);dir.y+=rand(-spread,spread);dir.z+=rand(-spread,spread);}
  return dir.normalize();
}
function muzzlePoint(){
  if(player.view==='first')return new THREE.Vector3(.27,-.17,-1.05).applyMatrix4(camera.matrixWorld);
  return player.pos.clone().add(new THREE.Vector3(Math.sin(player.faceAngle)*.78,1.38,Math.cos(player.faceAngle)*.78));
}
function validHit(h){
  const u=h.object.userData;
  if(u.ped&&u.ped.dead)return false;
  if(u.victim&&u.victim.dead)return false;
  if(u.officer&&u.officer.dead)return false;
  if(u.breakable&&u.breakable.dead)return false;
  if(u.victim&&u.victim.train&&player.train!==u.victim.train&&h.distance>16)return false;
  if(u.victim&&u.victim.bus&&player.bus!==u.victim.bus&&player.car!==u.victim.bus&&h.distance>14)return false;
  return h.distance>.34;
}
function fleeCarOccupant(car,cause='gun'){
  if(!car||!car.occupied||car===player.car||car.police||car.routeBus)return false;
  car.occupied=false;car.ai=false;
  for(const part of car.driverParts||[])part.visible=false;
  const side=new THREE.Vector3(Math.cos(car.angle),0,-Math.sin(car.angle));
  const rig=makeHuman({crowd:true,bag:Math.random()<.4});
  rig.group.position.copy(car.group.position).addScaledVector(side,2.2);
  rig.group.position.y=car.group.position.y;
  rig.group.rotation.y=Math.atan2(side.x,side.z);scene.add(rig.group);
  rig.setDetail(false,true);rig.setCastShadow(false);
  const v=registerVictim(rig,rig.group,'driver',{});
  v.homePos=rig.group.position.clone();v.panic=5;v.crouch=.6;v.fleeT=4.5;v.fleeFrom=player.pos.clone();
  screamAt(rig.group.position,!!rig.female,.95);
  message('運転手が車から逃げ出した！',2.2);
  panicAround(car.group.position,42,cause);
  return true;
}
function damageCar(car,amount,point=null,cause='gun'){
  if(!car||car.dead||!(amount>0))return;
  car.health-=amount;if(cause!=='fire'&&cause!=='blast')showHitmarker(car.health<=0);
  applyCarDamageVisual(car,point||car.group.position.clone().add(new THREE.Vector3(0,.8,0)),amount,cause); // v68
  if((cause==='gun'||cause==='blast'||cause==='fire')&&car.occupied&&car.ai)
    fleeCarOccupant(car,cause); // v76 occupants bail out when shot at
  const ratio=car.health/car.maxHealth;
  if(point&&ratio<.58)puff(point.clone().add(new THREE.Vector3(0,.28,0)),ratio<.28?0xff7a18:0x333333,ratio<.28?7:5,1.7);
  if(car.health<=0){
    car.dead=true;const wasPlayerCar=player.car===car;car.speed=0;car.slip=0;
    const label=car.police?'パトカー':car.type==='bus'?'バス':car.own?'自分のスポーツカー':'車';
    markWrecked(car,car.type==='bus'?'bus':'car',label); // v84 wreck: immobile, removed after a while, fresh one comes
    addCombo(car.police?'パトカーを破壊！':car.type==='bus'?'バスを大破させた！':'車を破壊！',car.police?1300:900);
    explodeAt(car.group.position.clone().add(new THREE.Vector3(0,.9,0)),7.2);
    if(wasPlayerCar||player.bus===car)message(label+'が大破した！もう動かない。「降りる」で脱出して。しばらくすると撤去されて新しいのが来る',3.6);
    else if(car.group.position.distanceTo(player.pos)<60)message(label+'が大破した。動かなくなる。しばらくすると撤去されて新しいのが来る',3);
  }else if(cause==='melee'||cause==='blade'){
    addCombo(cause==='blade'?'車を切った！':'車を殴った！',160);
  }else if(ratio<.16&&cause!=='fire'&&Math.random()<.5){
    message('車が燃えている！もうすぐ爆発する',2.2);
  }
}
function restoreTrainVisual(train){ // v79 depot repair restores glass/body
  for(const car of train.cars){
    car.glassBroken=0;
    for(const pane of car.glassParts){pane.visible=true;pane.userData.hits=0;
      if(pane.userData.ownGlass){pane.material=pane.userData.baseMat||trainGlassMat;pane.userData.ownGlass=false;}}
    if(car.ownStripe){car.ownStripe.color.setHex(train.line.color);car.ownStripe.roughness=.38;}
    if(car.ownBody){car.ownBody.color.setHex(0xd6dde3);car.ownBody.roughness=.38;car.ownBody.clearcoat=.30;}
  }
}
function damageTrain(train,amount,point,cause='gun'){
  if(!train||train.wrecked||!(amount>0))return; // v84 wreck takes no further damage / combos
  ensureTrainPassengers(train); // v79 people aboard react even if you never rode it
  const tMax=train.maxHealth||650;
  train.health-=amount*.85;showHitmarker(train.health<=0); // v79 bus-level: every hit registers
  const car=(point&&train.cars.reduce((best,c)=>c.group.position.distanceTo(point)<(best?best.group.position.distanceTo(point):1e9)?c:best,null))||train.cars[0];
  const r=clamp(train.health/tMax,0,1);
  if(car){
    if(!car.ownStripe){car.ownStripe=car.stripeMat.clone();
      for(const b of car.bodyParts)if(b.material===car.stripeMat)b.material=car.ownStripe;}
    car.ownStripe.color.setHex(train.line.color).lerp(new THREE.Color(0x1c1c1c),(1-r)*.65);
    car.ownStripe.roughness=.38+.55*(1-r);
    if(!car.ownBody){car.ownBody=trainBodyMat.clone();
      for(const b of car.bodyParts)if(b.material===trainBodyMat)b.material=car.ownBody;}
    car.ownBody.color.setHex(0xd6dde3).lerp(new THREE.Color(0x2a2a2a),(1-r)*.62); // scorch/dents read on the body
    car.ownBody.roughness=.38+.55*(1-r);car.ownBody.clearcoat=.30*r;
    // v79 glass: the pane nearest the hit cracks first, then shatters
    // out with shards + sound (inside and outside alike).
    let pane=null,pd=1e9;
    if(point)for(const gp of car.glassParts){if(!gp.visible)continue;
      const wp=gp.getWorldPosition(new THREE.Vector3()),d=wp.distanceTo(point);
      if(d<pd){pd=d;pane=gp;}}
    const glassHit=pane&&pd<2.3&&(cause==='gun'||cause==='blast'||cause==='fire'||cause==='melee'||cause==='blade');
    if(glassHit){
      pane.userData.hits=(pane.userData.hits||0)+1;
      const wp=pane.getWorldPosition(new THREE.Vector3());
      if(pane.userData.hits>=2||amount>=90||cause==='blast'){
        pane.visible=false;car.glassBroken++;
        puff(wp,0xd9f2ff,16,3.0);puff(wp,0x9fd4e8,8,2.0);
        noiseBurst(.26,.16,4200);noiseBurst(.16,.11,6400);
        beep(5200,.07,'triangle',.035,-2600);beep(3900,.09,'triangle',.028,-1800);
        message('電車のガラスが割れた！',1.8);
      }else{
        if(!pane.userData.ownGlass){pane.userData.baseMat=pane.material;pane.material=pane.material.clone();pane.userData.ownGlass=true;}
        pane.material.opacity=.42;pane.material.roughness=.55; // cracked, milky
        puff(wp,0xd9f2ff,6,1.8);
        noiseBurst(.14,.10,4600);beep(5400,.06,'triangle',.03,-2800);
        message('電車のガラスにひびが入った！',1.6);
      }
    }else if(point&&(cause==='gun'||cause==='melee'||cause==='blade')){
      noiseBurst(.10,.08,3000); // metal ping / dent
    }
    if(point)addDecal(fakeHit(point,new THREE.Vector3(0,0,1),car.group),cause==='blast'||cause==='fire'?'scorch':'dent',clamp(.8+amount*.016,.8,1.9));
  }
  if(point)puff(point,r<.3?0x222222:0x8d9299,7,1.8);
  // v79 passengers panic / crouch / scream; driver panics too, which
  // stops the train and lets you take the mascon (threaten = shoot near).
  panicAround(point||car.group.position,56,cause==='blast'?'explosion':'gun');
  if(train.passengers)for(const v of train.passengers){if(v.dead)continue;
    v.panic=Math.max(v.panic,rand(3.5,6));v.crouch=Math.max(v.crouch,rand(1.2,2.4));}
  if(train.health<=0){
    train.health=0;train.notch=0;train.emergencyStop=true;
    markWrecked(train,'train','電車'); // v84 wrecked train brakes to a stand and never moves again
    addCombo('電車を大破させた！',1600);
    explodeAt(point?point.clone():player.pos.clone(),7.2);
    message('電車が大破した！非常ブレーキで止まる。もう動かない。しばらくすると撤去されて新しい編成が来る',3.6);
    if(player.train===train)message('電車が大破した！止まったら「降りる」で脱出して。マスコンはもう効かない',3.6);
  }else if(cause==='melee'||cause==='blade'){
    addCombo(cause==='blade'?'電車を切った！':'電車を殴った！',160);
  }
}
function damageBoat(boat,amount,point=null,cause='gun'){
  if(!boat||boat.wrecked||!(amount>0))return; // v84
  boat.health=(boat.health??170)-amount;showHitmarker(boat.health<=0);
  const r=clamp(boat.health/Math.max(1,boat.maxHealth||170),0,1);
  if(boat.hullMat){boat.hullMat.color.setHex(boat.hullBase??0x888888).lerp(new THREE.Color(0x1d1d1d),(1-r)*.6);
    boat.hullMat.roughness=.4+.5*(1-r);}
  boat.list=clamp((1-r)*.16,0,.16); // v68 takes on a list as it is holed
  if(point&&(cause==='crash'||cause==='blast'||cause==='fire'))
    addDecal(fakeHit(point,new THREE.Vector3(0,1,0),boat.group||boat.g),cause==='fire'?'scorch':'dent',clamp(.7+amount*.02,.7,1.8));
  if(point)puff(point,r<.35?0x333333:0xd7e8f2,7,1.9);
  if(boat.health<=0){
    boat.health=0;boat.list=.22;boat.speed=0;
    markWrecked(boat,'boat',boat.rideable?'ボート':'船'); // v84 wreck drifts to a stop, removed later, fresh boat comes
    explodeAt((boat.group||boat.g).position.clone().add(new THREE.Vector3(0,.8,0)),6.4);
    addCombo('船を大破させた！',900);
    message((boat.rideable?'ボート':'船')+'が大破した！もう動かない。しばらくすると撤去されて新しいのが来る',3.2);
  }else if(cause==='melee'||cause==='blade')addCombo('船を殴った！',150);
}
function damageBike(bike,amount,point=null,cause='gun'){
  if(!bike||bike.wrecked||!(amount>0))return; // v84
  bike.health=(bike.health??60)-amount;showHitmarker(bike.health<=0);
  const r=clamp(bike.health/Math.max(1,bike.maxHealth||60),0,1);
  if(bike.frameMat){bike.frameMat.color.setHex(bike.frameBase??0x888888).lerp(new THREE.Color(0x222222),(1-r)*.55);
    bike.frameMat.roughness=.38+.5*(1-r);}
  bike.bent=clamp(1-r,0,1); // v68 bent frame / buckled wheel
  if(bike.wheels)for(const w of bike.wheels)w.scale.y=1-bike.bent*.16;
  if(point&&(cause==='crash'||cause==='blast'))addDecal(fakeHit(point,new THREE.Vector3(0,0,1),bike.g),'scratch',.8);
  if(bike.health<=0){
    bike.health=0;markWrecked(bike,'bike','自転車');addCombo('自転車を壊した！',350); // v84 wreck: cannot pedal, removed later, fresh bike comes
    if(typeof player!=='undefined'&&player.bike===bike)message('自転車が大破した！もう漕げない。降りて。しばらくすると撤去されて新しいのが来る',3.2);
    else if(bike.g&&bike.g.position.distanceTo(player.pos)<40)message('自転車が大破した。しばらくすると撤去されて新しいのが来る',2.6);
  }else if(cause==='melee'||cause==='blade')addCombo('自転車を殴った！',120);
}
// ---- v84 wreck system (all vehicles) ----
// 「大破した電車は動いたらダメ」「時間経ったら消える仕組み」「全部の乗り物ね」
// A wrecked vehicle (car / bus / train / bicycle / boat / plane / heli /
// police heli) has no power and cannot be driven, boarded or stolen. It
// brakes / drifts / falls to a stand, stays as a smoking wreck for a while,
// then is removed and a fresh one comes (traffic re-enters far away, a bus
// re-enters its route, a train re-enters at a far station, aircraft/boats/
// bikes return repaired to their home spots, police units are replaced by
// the normal police spawner). The timer pauses while the player is aboard,
// so a wreck never vanishes from under the player.
const WRECK_TIME={car:45,bus:50,train:60,bike:35,boat:45,aircraft:50};
function markWrecked(obj,kind,label){
  if(!obj||obj.wrecked)return obj;
  obj.wrecked=true;obj.dead=true;obj.wreckKind=kind;obj.wreckLabel=label||'乗り物';
  obj.wreckT=WRECK_TIME[kind]||45;
  if('speed'in obj&&kind!=='aircraft'&&kind!=='train')obj.speed=0; // train/aircraft brake/fall to a stand
  return obj;
}
function wreckRemovedMessage(label,pos,fresh){
  if(pos&&pos.distanceTo(player.pos)<85)
    message('大破した'+label+'は撤去された。'+(fresh||'新しいのが来た'),3.2);
}
function respawnCar(car){
  const label=car.wreckLabel||'車',pos=car.group.position.clone();
  if(pos.distanceTo(player.pos)<90)puff(pos.clone().add(new THREE.Vector3(0,.8,0)),0x999999,12,2.2);
  if(car.police){ // removed; spawnPolice sends a fresh patrol car while wanted
    if(car.checkpoint){scene.remove(car.checkpoint);car.checkpoint=null;}
    scene.remove(car.group);car.wrecked=false;car.wreckT=0;car.speed=0;
    wreckRemovedMessage(label,pos,'新しいパトカーが来る');
    return;
  }
  repairCar(car); // clears wrecked/dead/burned and restores the body
  car.speed=0;car.slip=0;car.stolen=false;car.group.visible=true;
  if(car.routeBus){ // fresh bus re-enters the route far from the player
    resetBusDriver(car);
    for(const v of car.busPassengers||[]){v.dead=false;v.gone=false;v.hp=100;v.fall=0;v.panic=0;v.crouch=0;v.stumble=0;
      v.group.visible=true;v.group.rotation.set(0,v.busSeat&&v.busSeat.seated?0:rand(-.5,.5),0);
      if(v.busSeat)v.group.position.set(v.busSeat.x,v.busSeat.seated?.55:.72,v.busSeat.z);}
    for(const part of car.driverParts||[])part.visible=true;
    let bestS=car.routeS,bd=-1;
    for(let i=0;i<24;i++){const s=car.route.total*i/24,pt=routePoint(car.route,s);
      const d=Math.hypot(pt.x-player.pos.x,pt.z-player.pos.z);if(d>bd){bd=d;bestS=s;}}
    car.routeS=bestS;const pt=routePoint(car.route,bestS);
    car.group.position.set(pt.x,0,pt.z);car.angle=pt.angle;car.moveAngle=pt.angle;car.group.rotation.set(0,pt.angle,0);
    car.ai=false;car.occupied=true;car.driverDown=false;car.dwell=0;car.dwellStop=null;
    car.dwellAge=0;car.dwellHold=0;car.stopRequest=false;car.kerbPull=0;setBusDoors(car,0);
    if(car.bodyGroup)car.bodyGroup.position.y=0;
  }else if(car.own){ // fresh own car back at the home parking space
    const hx=typeof home!=='undefined'&&home.parking?home.parking.x:(car.homeX??pos.x);
    const hz=typeof home!=='undefined'&&home.parking?home.parking.z:(car.homeZ??pos.z);
    car.group.position.set(hx,groundHeight({x:hx,z:hz},0,false),hz);
    car.angle=Math.PI/2;car.moveAngle=car.angle;car.group.rotation.set(0,car.angle,0);
    car.ai=false;car.occupied=false;car.elevated=false;
  }else if(car.traffic||car.ai){ // fresh traffic car enters on a distant road
    let best=null,bd=-1;
    for(let i=0;i<28;i++){
      const vertical=Math.random()<.5,road=choice(ROADS),dir=Math.random()<.5?1:-1,lane=dir>0?5.2:-5.2;
      const p=rand(-420,420),x=vertical?road+lane:p,z=vertical?p:road-lane;
      if(isWaterAt(x,z)&&!isBridgeAt(x,z))continue;
      const d=Math.hypot(x-player.pos.x,z-player.pos.z);
      if(d>bd){bd=d;best={x,z,vertical,dir};}
    }
    if(best){
      car.axis=best.vertical?'z':'x';car.dir=best.dir;
      car.angle=best.vertical?(best.dir>0?0:Math.PI):(best.dir>0?Math.PI/2:-Math.PI/2);
      car.moveAngle=car.angle;car.group.position.set(best.x,0,best.z);car.group.rotation.set(0,car.angle,0);
    }
    car.ai=true;car.occupied=true;car.speed=6;car.turnCd=0;car.queued=false;
    for(const part of car.driverParts||[])part.visible=true; // fresh driver aboard
  }else{ // parked car: a fresh one is parked where the old one was
    car.group.position.set(car.homeX??pos.x,0,car.homeZ??pos.z);
    car.angle=car.homeAngle??car.angle;car.moveAngle=car.angle;car.group.rotation.set(0,car.angle,0);
    car.ai=false;car.occupied=false;
  }
  car.lastPos.copy(car.group.position);
  wreckRemovedMessage(label,pos);
}
function respawnTrain(train){
  const pos=train.cars[0]?train.cars[0].group.position.clone():player.pos.clone();
  if(pos.distanceTo(player.pos)<110)puff(pos.clone().add(new THREE.Vector3(0,2,0)),0x999999,14,2.6);
  train.health=train.maxHealth||650;train.wrecked=false;train.dead=false;train.wreckT=0;
  train.stolen=false;train.playerDrive=false;train.notch=0;train.emergencyStop=false;
  train.speed=0;train.accel=0;train.doorOpen=1;train.approachAnnounced=false;
  train.stopJudged=false;train.stoppedStation=null;train.stationServed=false;train.doorOpened=false;
  restoreTrainVisual(train);
  if(train.passengers)for(const v of train.passengers){v.dead=false;v.gone=false;v.hp=100;v.fall=0;v.panic=0;v.crouch=0;v.stumble=0;v.group.visible=true;}
  // fresh formation enters service at the station farthest from the player
  let st=train.line.stations[0],bd=-1;
  for(const cand of train.line.stations){const pt=pointAtDistance(train.line,cand.s);
    const d=Math.hypot(pt.x-player.pos.x,pt.z-player.pos.z);if(d>bd){bd=d;st=cand;}}
  train.s=st.s;train.station=st;train.nextStation=st;train.dwell=8;train.holdForPlayer=0;train.doorWarned=false;
  wreckRemovedMessage('電車',pos,'新しい編成が来た');
}
function respawnAircraft(air){
  const pos=air.group.position.clone();
  if(pos.distanceTo(player.pos)<90)puff(pos.clone(),0x999999,12,2.4);
  air.health=air.maxHealth;air.dead=false;air.wrecked=false;air.wreckT=0;air.burned=false;
  air.speed=0;air.vy=0;air.pitch=0;air.roll=0;air.steerInput=0;
  if(air.paint){air.paint.color.setHex(air.paintBase??0xf2f5f7);air.paint.roughness=.26;air.paint.clearcoat=.65;}
  clearDecalsFor(air.group);
  air.angle=air.homeAngle??air.angle;
  air.group.position.set(air.homeX??pos.x,air.homeY??1.5,air.homeZ??pos.z);
  air.group.rotation.set(0,air.angle,0);air.group.visible=true;
  if(air.cockpitGlass)air.cockpitGlass.visible=true;
  wreckRemovedMessage(air.name,pos,'新しい'+air.name+'が空港に来た');
}
function respawnBoat(boat){
  const g=boat.group||boat.g,pos=g.position.clone();
  if(pos.distanceTo(player.pos)<90)puff(pos.clone().add(new THREE.Vector3(0,.8,0)),0x999999,10,2.0);
  boat.health=boat.maxHealth||170;boat.wrecked=false;boat.dead=false;boat.wreckT=0;boat.list=0;boat.speed=0;
  if(boat.hullMat){boat.hullMat.color.setHex(boat.hullBase??0x888888);boat.hullMat.roughness=boat.rideable?.32:.55;}
  clearDecalsFor(g);
  if(boat.rideable){boat.angle=boat.homeAngle??boat.angle;
    g.position.set(boat.homeX??pos.x,-.16,boat.homeZ??pos.z);g.rotation.set(0,boat.angle,0);}
  else{boat.pos=boat.homePos??boat.pos;boat.dir=boat.homeDir??boat.dir;}
  g.visible=true;
  wreckRemovedMessage(boat.rideable?'ボート':'船',pos);
}
function respawnBike(bike,cyclist=null){
  const pos=bike.g.position.clone();
  if(pos.distanceTo(player.pos)<60)puff(pos.clone().add(new THREE.Vector3(0,.6,0)),0x999999,8,1.6);
  bike.health=bike.maxHealth||60;bike.wrecked=false;bike.dead=false;bike.wreckT=0;bike.bent=0;
  if(bike.frameMat){bike.frameMat.color.setHex(bike.frameBase??0x888888);bike.frameMat.roughness=.38;}
  if(bike.wheels)for(const w of bike.wheels)w.scale.y=1;
  clearDecalsFor(bike.g);
  if(cyclist){ // fresh cyclist re-enters far away
    const along=cyclist.vertical?player.pos.z:player.pos.x;
    cyclist.pos=along>0?-380:380;cyclist.cur=cyclist.speed;cyclist.lateral=0;
    if(cyclist.victim){const v=cyclist.victim;v.dead=false;v.gone=false;v.hp=100;v.fall=0;v.panic=0;v.crouch=0;v.stumble=0;v.group.visible=true;}
    bike.g.rotation.z=0;
  }else{
    bike.g.position.set(bike.homeX??pos.x,0,bike.homeZ??pos.z);
    bike.g.rotation.set(0,bike.homeAngle??bike.g.rotation.y,.07);
  }
  bike.g.visible=true;
  wreckRemovedMessage('自転車',pos);
}
function wreckTick(obj,dt,aboard,respawn){
  if(!obj||!obj.wrecked)return;
  if(aboard)return; // never vanish from under the player
  obj.wreckT-=dt;
  if(obj.wreckT<=0)respawn(obj);
}
function updateWrecks(dt){
  for(const car of cars)wreckTick(car,dt,player.car===car||player.bus===car,respawnCar);
  for(const train of trains)wreckTick(train,dt,player.train===train,respawnTrain);
  for(const air of aircraft)wreckTick(air,dt,player.aircraft===air,respawnAircraft);
  for(const b of boats)wreckTick(b,dt,false,respawnBoat);
  if(typeof rideableBoats!=='undefined')for(const b of rideableBoats)wreckTick(b,dt,player.boat===b,respawnBoat);
  if(typeof parkedBikes!=='undefined')for(const g of parkedBikes){
    const bike=g.userData.bike;if(bike)wreckTick(bike,dt,player.bike===bike,b=>respawnBike(b));}
  if(typeof cyclists!=='undefined')for(const c of cyclists)
    wreckTick(c.bike,dt,false,b=>respawnBike(b,c));
  if(typeof heli!=='undefined'&&heli.wrecked){ // police heli: removed, fresh one returns while wanted
    heli.wreckT-=dt;
    if(heli.g&&heli.g.position.distanceTo(player.pos)<90&&Math.random()<dt*6)
      puff(heli.g.position.clone().add(new THREE.Vector3(rand(-.6,.6),.8,rand(-.6,.6))),0x333333,2,1.2);
    if(heli.wreckT<=0){
      const pos=heli.g?heli.g.position.clone():player.pos.clone();
      heli.health=heli.maxHealth;heli.dead=false;heli.wrecked=false;heli.wreckT=0;heli.vy=0;
      heli.amount=0;heli.announced=false;heli.rotorSpeed=0;
      if(heli.g){heli.g.position.set(-520,95,-520);heli.g.rotation.set(0,0,0);heli.g.visible=false;}
      if(heli.spot)heli.spot.intensity=0;
      if(heli.cone)heli.cone.visible=false;
      wreckRemovedMessage('警察ヘリ',pos,'新しい警察ヘリが来る');
    }
  }
  // smoke from wrecked boats/bikes (cars/aircraft/trains smoke in their updates)
  if(typeof rideableBoats!=='undefined')for(const b of rideableBoats)
    if(b.wrecked&&b.group.position.distanceTo(player.pos)<80&&Math.random()<dt*5)
      puff(b.group.position.clone().add(new THREE.Vector3(rand(-.4,.4),1,rand(-1,1))),0x333333,2,1.1);
  for(const b of boats)
    if(b.wrecked&&b.g.position.distanceTo(player.pos)<110&&Math.random()<dt*5)
      puff(b.g.position.clone().add(new THREE.Vector3(rand(-1,1),2.4,rand(-2,2))),0x333333,2,1.3);
}

function meleeAttack(weapon){
  if(!started||player.dead||player.carjack)return;
  if(player.mode!=='walk'&&player.mode!=='train'&&player.mode!=='bus')return;
  const now=performance.now()/1000;
  if(now<(player.punchCd||0))return;
  player.punchCd=now+weapon.rate;player.punchSide*=-1;player.punchT=1;player.swingT=1;
  // Animation beats (see punchCurve): guard+windup, strike, hold, recover.
  // The hit lands at full extension, not on the button press.
  player.punchGuardFloor=punchCurve(player.punchAge,player.punchDur).guard; // combo: guard stays up
  player.punchAge=0;
  player.punchDur=weapon.id==='bat'?.62:weapon.id==='knife'?.42:.46;
  const impactMs=(weapon.id==='bat'?.30:weapon.id==='knife'?.20:.22)*1000;
  // Whoosh as the strike launches, after the windup.
  setTimeout(()=>{if(started&&!player.dead)noiseAt(player.pos,.13,weapon.id==='bat'?.05:.035,weapon.id==='knife'?2600:1500,10,0,'bandpass');},impactMs*.55); // v71 whoosh = air only, no beep; hit sound lands at impact
  const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
  const cause=weapon.type==='blade'?'blade':'punch';
  let best=null,bd=weapon.range+.45,bestPos=null;
  const consider=(pos,fn)=>{
    const to=pos.clone().sub(player.pos);to.y=0;const d=to.length();
    if(d<bd&&d>.01&&to.normalize().dot(f)>.24){bd=d;best=fn;bestPos=pos.clone();}
  };
  for(const ped of peds)if(!ped.dead)consider(ped.group.position,()=>{
    const point=ped.group.position.clone().add(new THREE.Vector3(0,1.22,0));
    spawnImpact({point,face:{normal:f.clone().multiplyScalar(-1)},object:{userData:{ped},matrixWorld:new THREE.Matrix4()}},weapon,weapon.type==='blade'?1.15:.72);
    hitPed(ped,weapon.damage,cause);noteMissionEvent('fight');
  });
  for(const v of victims)if(!v.dead)consider(victimWorldPos(v),()=>{
    const point=victimWorldPos(v).add(new THREE.Vector3(0,1.22,0));
    spawnImpact({point,face:{normal:f.clone().multiplyScalar(-1)},object:{userData:{victim:v},matrixWorld:new THREE.Matrix4()}},weapon,weapon.type==='blade'?1.15:.72);
    hitVictim(v,weapon.damage,cause);noteMissionEvent('fight');
  });
  for(const o of officers)if(!o.dead)consider(o.group.position,()=>{
    const point=o.group.position.clone().add(new THREE.Vector3(0,1.22,0));
    spawnImpact({point,face:{normal:f.clone().multiplyScalar(-1)},object:{userData:{officer:o},matrixWorld:new THREE.Matrix4()}},weapon,weapon.type==='blade'?1.15:.72);
    hitOfficer(o,weapon.damage,cause);noteMissionEvent('fight');
  });
  for(const a of animals)if(!a.dead)consider(a.obj.g.position,()=>{
    const point=a.obj.g.position.clone().add(new THREE.Vector3(0,a.height,0));
    spawnImpact({point,face:{normal:f.clone().multiplyScalar(-1)},object:{userData:{animal:a},matrixWorld:new THREE.Matrix4()}},weapon,.8);
    hitAnimal(a,weapon.damage,cause);noteMissionEvent('fight');
  });
  for(const item of breakables)if(!item.dead)consider(item.group.position,()=>{
    spawnImpact({point:item.group.position.clone().add(new THREE.Vector3(0,.62,0)),face:{normal:f.clone().multiplyScalar(-1)},object:{userData:{breakable:item},matrixWorld:new THREE.Matrix4()}},weapon,1);
    damageBreakable(item,weapon.damage*1.45,cause);noteMissionEvent('fight');
  });
  for(const air of aircraft)if(!air.dead)consider(air.group.position,()=>{damageAircraft(air,weapon.damage*.55,air.group.position.clone().add(new THREE.Vector3(0,.6,0)),cause);crimeWanted('property',1,2,9,air.group.position,{sound:26,label:'機体を壊すところ'});});
  for(const b of rideableBoats)consider(b.group.position,()=>{const point=b.group.position.clone().add(new THREE.Vector3(0,.7,0));
    spawnImpact({point,face:{normal:f.clone().multiplyScalar(-1)},object:{userData:{kind:'boat',boat:b,decalParent:b.group},matrixWorld:new THREE.Matrix4()}},weapon,1.05);
    damageBoat(b,weapon.damage*.7,point,cause);crimeWanted('property',1,2,9,point,{sound:26,label:'船を壊すところ'});noteMissionEvent('fight');});
  for(const g of parkedBikes){const bk=g.userData.bike;if(!bk)continue;consider(g.position,()=>{const point=g.position.clone().add(new THREE.Vector3(0,.6,0));
    spawnImpact({point,face:{normal:f.clone().multiplyScalar(-1)},object:{userData:{kind:'bike',bike:bk,decalParent:g},matrixWorld:new THREE.Matrix4()}},weapon,1.0);
    damageBike(bk,weapon.damage,point,cause);crimeWanted('property',1,2,9,point,{sound:26,label:'自転車を壊すところ'});noteMissionEvent('fight');});}
  for(const car of cars)if(!car.dead)consider(car.group.position,()=>{
    const point=car.group.position.clone().add(new THREE.Vector3(0,.85,0)).addScaledVector(f,-1.15);
    spawnImpact({point,face:{normal:f.clone().multiplyScalar(-1)},object:{userData:{kind:'car',car,decalParent:car.bodyGroup},matrixWorld:new THREE.Matrix4()}},weapon,1.05);
    damageCar(car,weapon.damage*.62,point,cause);crimeWanted('property',1,2,9,point,{sound:26,label:'車を壊すところ',excludeCar:car});noteMissionEvent('fight');
  });
  // Face the target (soft lock) and step in with the strike instead of an
  // instant velocity lunge. The step is applied during the strike window
  // in updatePlayer, so feet and fist arrive together.
  if(player.mode==='walk'){
    const aimPos=bestPos||player.pos.clone().addScaledVector(f,3);
    const targetFace=Math.atan2(aimPos.x-player.pos.x,aimPos.z-player.pos.z);
    let diff=targetFace-player.faceAngle;
    while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
    player.faceAngle+=clamp(diff,-.85,.85)*.8;
    const stepDir=new THREE.Vector3(Math.sin(player.faceAngle),0,Math.cos(player.faceAngle));
    player.punchStepX=stepDir.x;player.punchStepZ=stepDir.z;
    player.punchStepDist=player.onGround?(best?(bd>1.35?.36:.14):.20):0;
    if(weapon.id==='bat')player.punchStepDist*=.7;
  }else player.punchStepDist=0;
  if(best){setTimeout(()=>{if(started&&!player.dead){best();shake=Math.min(1,shake+.13*weapon.knock);}},impactMs);return;}
  // Swing at a wall / shop / train side: still leave a visible mark, when
  // the fist/weapon actually arrives.
  const origin=player.pos.clone().add(new THREE.Vector3(0,1.35,0));
  raycaster.set(origin,aimDirection(0));raycaster.far=weapon.range+.7;
  const hits=raycaster.intersectObjects(shootables,false).filter(validHit);
  if(hits.length){
    const hit=hits[0],u=hit.object.userData;
    setTimeout(()=>{
      if(!started||player.dead)return;
      spawnImpact(hit,weapon,.82);
      if(u.kind==='train'){damageTrain(u.train,weapon.damage,hit.point,cause);crimeWanted('property',1,2,9,hit.point,{sound:30,label:'電車を壊すところ'});}
      if(u.kind==='glass'||u.kind==='carGlass')crimeWanted('property',1,2,9,hit.point,{sound:30,label:'ガラスを割るところ'});
      punchHitSound(hit.point,'wall');shake=Math.min(1,shake+.08); // v71 dull wall knock
    },impactMs);
  }
}
function punch(){
  if(telescope)return; // v83
  const w=currentWeapon();
  meleeAttack((w.type==='melee'||w.type==='blade')?w:WEAPONS[0]);
}
function shoot(now){
  if(telescope)return; // v83 looking, not shooting
  if(!started||player.dead||player.carjack)return;
  if(player.mode!=='walk'&&player.mode!=='train'&&player.mode!=='bus')return;
  const weapon=currentWeapon(),ammo=currentAmmo();
  if(weapon.type==='melee'||weapon.type==='blade'){meleeAttack(weapon);return;}
  if(now-lastShot<weapon.rate)return;
  if(!weapon.auto&&player.triggerLatched)return;
  if(player.reloading>0){if(!player.triggerLatched)message('装填中',.8);player.triggerLatched=true;return;}
  if(ammo.mag<=0){
    if(!player.triggerLatched){message(ammo.reserve>0?'弾がない。装填して':'予備弾がない。薬局・回復で補給',1.6);beep(900,.05,'square',.04);if(ammo.reserve>0)reload();}
    player.triggerLatched=true;return;
  }
  player.triggerLatched=true;
  lastShot=now;ammo.mag--;syncLegacyAmmo();
  recoil=Math.min(2.4,weapon.recoil);player.swingT=1;
  recoilPitch=Math.min(.11,recoilPitch+weapon.recoil*.018);
  recoilYaw=clamp(recoilYaw+rand(-1,1)*weapon.recoil*.006,-.035,.035);
  muzzle.intensity=weapon.type==='flame'?22:weapon.id==='sniper'||weapon.id==='shotgun'||weapon.id==='rocket'?52:34;
  // Distinct synthesized reports: crack + body thump + mechanical tail.
  gunSound(weapon);
  shake=Math.min(1,shake+.065*weapon.recoil);
  const baseDir=aimDirection(0),origin=camera.position.clone(),muzzlePos=muzzlePoint();
  if(weapon.type==='gun'){
    puff(muzzlePos.clone().addScaledVector(baseDir,.35),0xd8dde2,weapon.id==='shotgun'||weapon.id==='sniper'?5:2,.75);
    const shellPos=muzzlePos.clone();shellPos.x+=rand(.12,.28);shellPos.y+=rand(.02,.12);
    puff(shellPos,0xd8a832,1,1.15);
  }

  if(weapon.type==='launcher'||weapon.type==='thrown'){
    spawnProjectile(weapon.id,muzzlePos.clone().addScaledVector(baseDir,.55),baseDir,weapon);
    witnessCrime(player.pos,{key:'gunfire',stars:1,cap:3,sound:weapon.id==='rocket'?92:58,label:weapon.id==='rocket'?'ロケット発射':'投げるところ'});
    panicAround(player.pos,weapon.id==='rocket'?58:42,'gun');
    if(ammo.mag===0)setTimeout(reload,320);
    return;
  }

  if(weapon.type==='flame'){
    // Continuous cone: layered flame puffs, short ray, scorch + lingering fire.
    for(let i=0;i<5;i++){
      const d=2.2+i*3.1;
      const p=muzzlePos.clone().addScaledVector(baseDir,d);
      p.x+=rand(-.35,.35)*(i*.35+1);p.y+=rand(-.22,.30);p.z+=rand(-.35,.35)*(i*.35+1);
      puff(p,i<2?0xffd23f:i<4?0xff7a18:0xd84315,3,1.25);
    }
    raycaster.set(origin,aimDirection(weapon.spread));raycaster.far=weapon.range;
    const hits=raycaster.intersectObjects(shootables,false).filter(validHit);
    const end=hits.length?hits[0].point:origin.clone().addScaledVector(baseDir,weapon.range);
    if(hits.length){
      const hit=hits[0],u=hit.object.userData;
      if(Math.random()<.42)spawnImpact(hit,weapon,.72);
      if(Math.random()<.20)addDecal(hit,'scorch',rand(.65,1.05));
      if(u.ped)hitPed(u.ped,weapon.damage,'fire');
      else if(u.victim)hitVictim(u.victim,weapon.damage,'fire');
      else if(u.animal)hitAnimal(u.animal,weapon.damage,'fire');
      else if(u.officer)hitOfficer(u.officer,weapon.damage,'fire');
      else if(u.breakable)damageBreakable(u.breakable,weapon.damage*1.7,'fire');
      else if(u.kind==='policeHeli')damagePoliceHeli(weapon.damage*.8,hit.point,'fire');
      else if(u.aircraft)damageAircraft(u.aircraft,weapon.damage*.8,hit.point,'fire');
      else if(u.car)damageCar(u.car,weapon.damage*.75,hit.point,'fire');
      else if(u.boat)damageBoat(u.boat,weapon.damage*.8,hit.point,'fire');
      else if(u.bike)damageBike(u.bike,weapon.damage,hit.point,'fire');
      else if(u.kind==='train')damageTrain(u.train,weapon.damage,hit.point,'fire');
    }
    if(now>(player.flamePatchCd||0)){
      player.flamePatchCd=now+.42;
      const groundPoint=end.clone();groundPoint.y=groundHeight(groundPoint,groundPoint.y,false)+.06;
      if(groundPoint.distanceTo(player.pos)>2.4)spawnFirePatch(groundPoint,2.15,3.8);
    }
    witnessCrime(player.pos,{key:'gunfire',stars:1,cap:3,sound:54,label:'火炎放射'});
    panicAround(player.pos,46,'fire');
    if(ammo.mag===0)setTimeout(reload,260);
    return;
  }

  // Guns. Shotgun pellets aggregate damage per target so combo/money does not spam.
  const pellets=weapon.pellets||1;
  const aggregate=new Map();
  const addAggregate=(key,fn,amount)=>{const cur=aggregate.get(key)||{fn,amount:0};cur.amount+=amount;aggregate.set(key,cur);};
  let personHit=false,nearestBlockDist=Infinity;
  for(let pellet=0;pellet<pellets;pellet++){
    const dir=aimDirection(weapon.spread);
    raycaster.set(origin,dir);raycaster.far=weapon.range;
    const hits=raycaster.intersectObjects(shootables,false).filter(validHit);
    let end=origin.clone().addScaledVector(dir,Math.min(weapon.range,190));
    if(hits.length){
      const hit=hits[0],u=hit.object.userData;end=hit.point.clone();
      nearestBlockDist=Math.min(nearestBlockDist,hit.distance);
      const falloff=weapon.id==='shotgun'?clamp(1.18-hit.distance/95,.28,1.18):weapon.id==='smg'?clamp(1.05-hit.distance/260,.55,1.05):1;
      const damage=weapon.damage*falloff;
      spawnImpact(hit,weapon,pellets>1?.62:1);
      if(u.ped){personHit=true;if(pellets>1)addAggregate(u.ped,amt=>hitPed(u.ped,amt,'gun'),damage);else hitPed(u.ped,damage,'gun');}
      else if(u.victim){personHit=true;if(pellets>1)addAggregate(u.victim,amt=>hitVictim(u.victim,amt,'gun'),damage);else hitVictim(u.victim,damage,'gun');}
      else if(u.animal){personHit=true;if(pellets>1)addAggregate(u.animal,amt=>hitAnimal(u.animal,amt,'gun'),damage);else hitAnimal(u.animal,damage,'gun');}
      else if(u.officer){personHit=true;if(pellets>1)addAggregate(u.officer,amt=>hitOfficer(u.officer,amt,'gun'),damage);else hitOfficer(u.officer,damage,'gun');}
      else if(u.breakable){if(pellets>1)addAggregate(u.breakable,amt=>damageBreakable(u.breakable,amt,'gun'),damage*1.25);else{damageBreakable(u.breakable,damage*1.25,'gun');showHitmarker(false);}}
      else if(u.kind==='policeHeli'){if(pellets>1)addAggregate(heli,amt=>damagePoliceHeli(amt,end,'gun'),damage*.45);else damagePoliceHeli(damage*.45,end,'gun');crimeWanted('property',2,5,9,end,{key:'gunfire',sound:62,label:'警察ヘリを撃つところ'});}
      else if(u.aircraft){if(pellets>1)addAggregate(u.aircraft,amt=>damageAircraft(u.aircraft,amt,end,'gun'),damage*.45);else damageAircraft(u.aircraft,damage*.45,end,'gun');crimeWanted('property',1,2,9,end,{key:'gunfire',sound:62,label:'機体を撃つところ'});}
      else if(u.car){if(pellets>1)addAggregate(u.car,amt=>damageCar(u.car,amt,end,'gun'),damage*.42);else damageCar(u.car,damage*.42,end,'gun');crimeWanted('property',1,2,9,end,{key:'gunfire',sound:62,label:'車を撃つところ',excludeCar:u.car});}
      else if(u.kind==='train'){if(pellets>1)addAggregate(u.train,amt=>damageTrain(u.train,amt,end),damage);else damageTrain(u.train,damage,end);crimeWanted('property',1,2,9,end,{key:'gunfire',sound:62,label:'電車を撃つところ'});}
      else if(u.boat){if(pellets>1)addAggregate(u.boat,amt=>damageBoat(u.boat,amt,end,'gun'),damage*.5);else damageBoat(u.boat,damage*.5,end,'gun');crimeWanted('property',1,2,9,end,{key:'gunfire',sound:62,label:'船を撃つところ'});}
      else if(u.bike){if(pellets>1)addAggregate(u.bike,amt=>damageBike(u.bike,amt,end,'gun'),damage*.7);else damageBike(u.bike,damage*.7,end,'gun');crimeWanted('property',1,2,9,end,{key:'gunfire',sound:62,label:'自転車を撃つところ'});}
      else if(u.kind==='glass'||u.kind==='carGlass'){showHitmarker(false);crimeWanted('property',1,2,9,end,{key:'gunfire',sound:62,label:'ガラスを撃つところ'});}
      else if(u.kind==='shop'||u.kind==='shopFloor'){showHitmarker(false);if(player.insideShop>=0)crimeWanted('property',1,2,9,end,{key:'gunfire',sound:62,label:'店内を撃つところ'});}
      else showHitmarker(false);
    }
    tracer(muzzlePos,end,weapon.id==='sniper'?0xffffff:weapon.id==='shotgun'?0xffb03a:0xffe28a,weapon.id==='sniper'?.030:weapon.id==='rifle'?.022:.017);
  }
  for(const entry of aggregate.values())entry.fn(entry.amount);

  if(!personHit&&pellets===1){
    // Gentle lock-on assist: a person near the crosshair, not blocked by a nearer wall.
    let best=null,bestScore=weapon.id==='sniper'?.020:.055;
    const check=(pos,fn)=>{
      const target=pos.clone().add(new THREE.Vector3(0,1.18,0));
      const to=target.clone().sub(origin),d=to.length();
      if(d<2||d>Math.min(weapon.range,95)||d>nearestBlockDist+2.5)return;
      const score=to.normalize().angleTo(baseDir);
      if(score<bestScore){bestScore=score;best={fn,end:target};}
    };
    for(const ped of peds)if(!ped.dead)check(ped.group.position,()=>hitPed(ped,weapon.damage,'gun'));
    for(const v of victims)if(!v.dead)check(victimWorldPos(v),()=>hitVictim(v,weapon.damage,'gun'));
    for(const o of officers)if(!o.dead)check(o.group.position,()=>hitOfficer(o,weapon.damage,'gun'));
    for(const a of animals)if(!a.dead)check(a.obj.g.position.clone().add(new THREE.Vector3(0,a.height-1.18,0)),()=>hitAnimal(a,weapon.damage,'gun'));
    if(best){
      best.fn();
      spawnImpact({point:best.end,face:{normal:baseDir.clone().multiplyScalar(-1)},object:{userData:{ped:true},matrixWorld:new THREE.Matrix4()}},weapon,1);
      tracer(muzzlePos,best.end,0xffe28a,.018);
    }
  }
  // Gunfire itself: only people who saw it or heard it nearby can report.
  // If a person was hit, hitPed/hitVictim/hitOfficer already judged that.
  if(!personHit)witnessCrime(player.pos,{key:'gunfire',stars:1,cap:3,
    sound:weapon.id==='sniper'?96:weapon.id==='shotgun'?78:weapon.id==='smg'?56:64,label:'銃声'});
  panicAround(player.pos,weapon.id==='sniper'?72:weapon.id==='shotgun'?56:48,'gun');
  if((player.insideShop>=0||player.mode==='train')&&now>(player.contextMsgCd||0)){
    player.contextMsgCd=now+2.4;
    message(player.insideShop>=0?'店の中で撃った！':'電車の中で撃った！',1.6);
  }
  if(ammo.mag===0)setTimeout(reload,280);
}
function endGame(title,text){
  if(player.dead)return;player.dead=true;$('endTitle').textContent=title;$('endText').textContent=text;$('end').classList.remove('hidden');
  $('restartBtn').textContent=player.arrested?'留置所前から再開':'もう一度';
  if(engineGain)engineGain.gain.value=0;
}
const policeUniformMat=new THREE.MeshStandardMaterial({color:0x1d3557,roughness:.88,envMapIntensity:.10,transparent:false,opacity:1,depthWrite:true});
const policeTrouserMat=new THREE.MeshStandardMaterial({color:0x17263c,roughness:.92,envMapIntensity:.10,transparent:false,opacity:1,depthWrite:true});
const policeCapMat=new THREE.MeshPhysicalMaterial({color:0x1d3557,roughness:.82,sheen:.2,envMapIntensity:.18});
const policeVestMat=new THREE.MeshStandardMaterial({color:0xc6d62e,roughness:.72,emissive:0x394000,emissiveIntensity:.18});
const policeReflectMat=basicMat(0xe8f4ff);
function makeOfficer(car,index){
  const rig=makeHuman({height:rand(1.68,1.84),build:rand(.98,1.14),female:Math.random()<.28,style:'shirt',top:policeUniformMat,bottom:policeTrouserMat,
    cap:true,policeCap:true,capMat:policeCapMat,capBrimMat:darkMat,hairStyle:Math.random()<.5?'short':'part',posture:.018});
  const g=rig.group;
  const base=car?car.group.position:player.pos;
  const a=rand(Math.PI*2);
  g.position.set(base.x+Math.cos(a)*3.2,0,base.z+Math.sin(a)*3.2);
  g.rotation.y=Math.atan2(player.pos.x-g.position.x,player.pos.z-g.position.z);
  scene.add(g);rig.setDetail(true,true);rig.setCastShadow(true);
  // Reflective vest, radio, belt pouch and a baton. No firearm is drawn:
  // these officers are here to surround, warn and arrest.
  for(const zSide of[-1,1]){
    const vest=box(.46,.58,.035,policeVestMat,0,.18,zSide*.205,rig.chest,false);vest.rotation.x=zSide*.04;
    box(.47,.055,.04,policeReflectMat,0,.30,zSide*.228,rig.chest,false);
    box(.47,.055,.04,policeReflectMat,0,.05,zSide*.228,rig.chest,false);
  }
  box(.13,.20,.07,darkMat,-.25,.28,.22,rig.chest,false); // radio
  box(.16,.22,.09,darkMat,.24,-.02,.16,rig.hips,false); // pouch
  const baton=cyl(.022,.026,.48,darkMat,.27,-.28,.02,rig.hips,8);baton.rotation.z=.18;
  const officer={rig,group:g,car,index,angle:g.rotation.y,phase:rand(10),speed:0,hp:140,dead:false,fall:0,stumble:0,slot:index,removeT:0,warnPose:0};
  for(const mesh of[rig.torso,rig.headMesh,rig.pelvis]){mesh.userData.officer=officer;shootables.push(mesh);}
  officers.push(officer);return officer;
}
function removeOfficer(officer){
  scene.remove(officer.group);
  const i=officers.indexOf(officer);if(i>=0)officers.splice(i,1);
}
function clearPolice(){
  pendingReports.length=0;
  for(const officer of[...officers])removeOfficer(officer);
  for(const car of cars)if(car.police&&!car.stolen&&car!==player.car&&!car.wrecked){ // v84 wreck stays until removed by the wreck timer
    if(car.checkpoint)scene.remove(car.checkpoint);
    scene.remove(car.group);car.dead=true;car.checkpoint=null;
  }
  player.policeStage='none';player.policeWarned=false;player.busted=0;player.resistTimer=0;
  updatePoliceAlert('none',0);
}
function hitOfficer(officer,amount,cause='gun',fromPos=player.pos){
  if(!officer||officer.dead)return false;
  if(cause==='gun')amount*=1.75; // a solid gun hit drops a person
  officer.hp-=amount;officer.stumble=1.15;officer.warnPose=1;
  officer.rig.hitReactAt=performance.now()/1000;officer.rig.hitReactDur=cause==='punch'||cause==='blade'?.58:.5;
  officer.rig.hitReactAmt=cause==='blast'?1.1:cause==='punch'||cause==='blade'?.92:.75;
  officer.rig.hitReactSide=Math.random()<.5?-1:1;
  const away=officer.group.position.clone().sub(fromPos);away.y=0;
  if(away.lengthSq()>.01){away.normalize();
    const kb=cause==='blast'?4.8:cause==='punch'?2.5:cause==='blade'?2.0:1.3;
    officer.kbX=(officer.kbX||0)+away.x*kb;officer.kbZ=(officer.kbZ||0)+away.z*kb;}
  puff(officer.group.position.clone().add(new THREE.Vector3(0,1.18,0)),0x9e2a2a,cause==='punch'?5:12,2.0);
  if(cause==='punch'||cause==='blade')punchHitSound(officer.group.position,cause,officer.hp<=0);else noiseBurst(.12,.2,900); // v71
  player.resistCd=performance.now()/1000+6;player.busted=Math.max(0,player.busted-.5);
  if(officer.hp<=0){
    officer.dead=true;officer.fall=0;officer.removeT=rand(34,46);
    bodyFallSound(officer.group.position,cause,370);
    // Killed outright: this officer cannot report. Only other police or
    // witnesses who saw/heard it can raise the wanted level.
    witnessCrime(officer.group.position,{key:'violence',stars:2,cap:5,sound:cause==='blast'?88:cause==='gun'?62:cause==='car'?46:22,
      label:'警官を倒すところ',excludeOfficer:officer});
    message('警官を倒した');
    showHitmarker(true);addCombo('警官を倒した！',900);panicAround(officer.group.position,42,cause);return true;
  }
  witnessCrime(officer.group.position,{key:'violence',stars:cause==='gun'||cause==='blast'?2:1,cap:5,
    sound:cause==='gun'?62:cause==='blast'?88:22,label:'警官に抵抗するところ',victimOfficer:officer,excludeOfficer:officer});
  showHitmarker(false);addCombo(cause==='punch'?'警官にパンチ命中！':'警官に命中！',160);
  panicAround(officer.group.position,38,cause);return false;
}
function makeCheckpoint(car){
  if(car.checkpoint)return;
  const g=new THREE.Group();g.position.copy(car.group.position);g.rotation.y=car.angle;scene.add(g);
  const barrierMat=stdMat(0xf2f2f2,.55);
  const redMat=stdMat(0xc62828,.55);
  for(let i=-2;i<=1;i++){ // v64: +x side stays open so traffic can pass
    const seg=box(2.2,.28,.18,i%2?redMat:barrierMat,i*2.25,.82,2.8,g,false);
    box(.16,.82,.16,steelMat,i*2.25,.41,2.8,g,false);
    const cone=new THREE.Mesh(new THREE.ConeGeometry(.34,.82,12),stdMat(0xe85d18,.65));
    cone.position.set(i*2.4,.41,4.4);cone.castShadow=true;g.add(cone);
    const band=cyl(.24,.28,.16,whiteMat,i*2.4,.48,4.4,g,12);band.castShadow=false;
  }
  const sign=new THREE.Mesh(planeGeo(4.2,1.3),new THREE.MeshBasicMaterial({map:signTexture('検問','#17365d'),side:THREE.DoubleSide}));
  sign.position.set(-1.15,2.25,2.75);g.add(sign);
  cyl(.07,.09,2.3,steelMat,-3.7,1.15,2.75,g,8);cyl(.07,.09,2.3,steelMat,1.4,1.15,2.75,g,8);
  car.checkpoint=g;
}
function spawnPolice(){
  const wantedCars=cars.filter(c=>c.police&&!c.stolen&&!c.dead&&c!==player.car);
  const need=player.wanted===0?0:Math.min(5,player.wanted+1); // 1 star = 2 cars
  const playerVel=player.mode==='drive'&&player.car?new THREE.Vector3(Math.sin(player.car.angle),0,Math.cos(player.car.angle)).multiplyScalar(player.car.speed):player.vel;
  while(wantedCars.length<need){
    const idx=wantedCars.length;
    const roadblock=player.wanted>=4&&idx%3===2;
    let x,z,angle;
    if(roadblock){
      const ahead=playerVel.length()>3?playerVel.clone().normalize():new THREE.Vector3(Math.sin(player.faceAngle),0,Math.cos(player.faceAngle));
      const p=player.pos.clone().addScaledVector(ahead,rand(48,66));
      x=clamp(p.x,-430,430);z=clamp(p.z,-430,430);
      angle=Math.atan2(ahead.x,ahead.z)+Math.PI/2;
    }else{
      const a=rand(Math.PI*2),dist=rand(88,132);
      x=clamp(player.pos.x+Math.cos(a)*dist,-430,430);z=clamp(player.pos.z+Math.sin(a)*dist,-430,430);
      const road=ROADS.reduce((p,r)=>Math.abs(r-x)<Math.abs(p-x)?r:p,0);x=road+5;
      angle=Math.atan2(player.pos.x-x,player.pos.z-z);
    }
    const car=makeCar(x,z,angle,{police:true,ai:false});
    car.speed=roadblock?0:6;car.roadblock=roadblock?22:0;car.slot=idx;
    if(roadblock)makeCheckpoint(car);
    wantedCars.push(car);
  }
  if(player.wanted===0)clearPolice();
}
function ensureOfficers(){
  if(player.wanted<=0)return;
  const alive=officers.filter(o=>!o.dead);
  const desired=Math.min(5,1+player.wanted); // 1 star = 2 officers
  const policeCars=cars.filter(c=>c.police&&!c.stolen&&!c.dead&&c!==player.car)
    .sort((a,b)=>a.group.position.distanceToSquared(player.pos)-b.group.position.distanceToSquared(player.pos));
  let guard=0;
  while(alive.length<desired&&guard++<desired){
    const car=policeCars[alive.length%Math.max(1,policeCars.length)];
    if(!car)break;
    const nearCar=car.group.position.distanceTo(player.pos)<62;
    const playerSlow=player.mode!=='drive'||Math.abs(player.car?.speed||0)<13;
    if(!nearCar&&!car.roadblock)break;
    if(!playerSlow&&!car.roadblock&&car.group.position.distanceTo(player.pos)>34)break;
    alive.push(makeOfficer(car,alive.length));
  }
}
function arrestPlayer(){
  if(player.dead)return;
  const fine=3000+player.wanted*2500;
  const paid=Math.min(player.money,fine);
  player.money-=paid;player.arrestFine=paid;player.arrested=true;player.busted=0;
  firing=false;player.triggerLatched=false;
  beep(392,.18,'square',.07);setTimeout(()=>beep(294,.24,'square',.07),180);
  endGame('逮捕された',`警官に包囲されて逮捕された。\n罰金 ¥${paid.toLocaleString('ja-JP')}（請求 ¥${fine.toLocaleString('ja-JP')}）\n留置所前から再開できる。`);
  saveProgress();
}
function respawnAfterArrest(){
  clearPolice();
  player.dead=false;player.arrested=false;player.wanted=0;player.busted=0;player.escapeTimer=0;player.seenByPolice=false;
  player.health=Math.max(player.health,68);player.armor=Math.max(player.armor,22);player.stamina=100;
  player.mode='walk';player.car=null;player.bike=null;player.train=null;player.trainSeated=false;player.bus=null;player.busSeated=false;player.queuedBusStop=null;player.station=null;player.aircraft=null;player.insideShop=-1;player.insideHome=false;player.carjack=null;player.deck=null;
  gas=brake=flyUp=flyDown=handbrake=boostHeld=false;wheelAngle=0;wheelSteer=0;pendingReports.length=0;
  player.pos.set(14.5,0,0);player.vel.set(0,0,0);player.vy=0;player.onGround=true;player.elevated=false;
  player.yaw=-Math.PI/2;player.pitch=-.06;player.faceAngle=Math.PI/2;player.moveAmount=0;player.runAmount=0;
  document.body.classList.remove('driving','busdrive','cycling','train','bus','flying','boating');
  $('btnEnter').textContent='乗る';$('btnRun').textContent='走る';$('end').classList.add('hidden');
  cameraPos.set(7,3.2,7);message('まんなか留置所前から再開',3);saveProgress();
}
const policeAlertEls={root:null,title:null,text:null,fill:null};
function updatePoliceAlert(stage,progress=0,text=''){
  if(!policeAlertEls.root){
    policeAlertEls.root=$('policeAlert');policeAlertEls.title=$('policeAlertTitle');
    policeAlertEls.text=$('policeAlertText');policeAlertEls.fill=$('policeMeterFill');
  }
  const root=policeAlertEls.root;if(!root)return;
  if(stage==='none'||player.wanted<=0){root.classList.add('hidden');root.classList.remove('urgent');return;}
  root.classList.remove('hidden');
  const titles={pursuit:'警察接近中',surround:'包囲されている',warn:'止まりなさい！',arrest:'逮捕される！'};
  policeAlertEls.title.textContent=titles[stage]||'警察接近中';
  policeAlertEls.text.textContent=text||(stage==='pursuit'?'警察が追跡している':stage==='surround'?'逃げ道をふさがれている':'止まれば逮捕、逃げれば手配度アップ');
  policeAlertEls.fill.style.width=`${clamp(progress,0,1)*100}%`;
  root.classList.toggle('urgent',stage==='warn'||stage==='arrest');
}


function cycleWeather(){
  const order=['clear','cloud','rain'];
  const next=order[(order.indexOf(worldState.weather)+1)%order.length];
  worldState.weather=next;worldState.weatherTimer=rand(95,155);
  message(next==='rain'?'雨に切り替える':next==='cloud'?'曇りに切り替える':'晴れに切り替える',2.2);
  beep(next==='rain'?440:next==='cloud'?620:880,.12,'sine',.05);
}
function toggleView(){
  player.view=player.view==='third'?'first':player.view==='first'?'far':'third';
  if(player.aircraft)player.aircraft.camSnap=true;if(player.boat)player.boat.camSnap=true; // v76 no camera left behind on view switch
  document.body.classList.toggle('first',player.view==='first');
  message(player.view==='first'?'一人称視点':player.view==='far'?'三人称（遠）':'三人称視点',1.2);
  beep(520,.06,'sine',.04);
}
function nearestShopEntrance(){
  let best=-1,bd=1e9;
  shops.forEach((shop,i)=>{const d=Math.hypot(player.pos.x-shop.returnPos.x,player.pos.z-shop.returnPos.z);
    const r=shop.landmark==='dome'?11:shop.landmark?7.5:5.2; // v83 dome gate is reachable from its doors/sign
    if(d<r&&d<bd){bd=d;best=i;}});
  return best;
}
function enterShopByIndex(idx){ // v83 shared by gate-priority + normal entry
  const shop=shops[idx];player.insideShop=idx;player.vel.set(0,0,0);player.pos.copy(shop.entrancePos);
  player.yaw=shop.entranceYaw!==undefined?shop.entranceYaw:0;player.faceAngle=player.yaw+Math.PI;player.elevated=false;
  cameraPos.set(player.pos.x+Math.sin(player.yaw)*4.6,player.pos.y+2.1,player.pos.z+Math.cos(player.yaw)*4.6);
  message(shop.enterMsg||(shop.mall?'なにわモール：吹き抜け・エスカレーター・フードコート。店員カウンターで買える':`${shop.name}：${shop.item.label} ¥${shop.item.price.toLocaleString('ja-JP')}`),3.8);
  beep(660,.1,'sine',.06);noiseBurst(.06,.05,900);saveProgress();
}
// v83 observation-deck telescopes (そらまちタワー / みなみ展望塔):
// the camera sits at the real exterior deck scope, so the zoomed view
// is the actual city (all spots), not the interior skyline picture.
const TELESCOPE_ZOOMS=[1.5,3,5,8,12];
function startTelescope(deckId,scopePos){
  const d=DECKS[deckId];if(!d||telescope)return false;
  const sc=scopePos||d.scopes[deckId==='supertall'?2:3]; // default: west-facing scope
  const dx=sc[0]-d.x,dz=sc[1]-d.z,len=Math.hypot(dx,dz)||1;
  telescope={deckId,deck:d,zoom:3,prevYaw:player.yaw,prevPitch:player.pitch,
    prevRatio:pixelRatioCap,label:'',
    pos:new THREE.Vector3(sc[0]+dx/len*.55,d.y+1.62,sc[1]+dz/len*.55)};
  player.yaw=Math.atan2(-dx,-dz);
  player.pitch=deckId==='supertall'?-.30:-.20;
  player.vel.set(0,0,0);firing=false;lookVel.x=lookVel.y=0;
  pixelRatioCap=pixelRatioMax;syncRendererSize(); // v83 sharpest buffer while zoomed
  camera.position.copy(telescope.pos);cameraPos.copy(camera.position); // v83 snap, no swoop
  camera.rotation.order='YXZ';camera.rotation.set(player.pitch,player.yaw,0);
  document.body.classList.add('telescoping');
  const ov=$('scopeOverlay');if(ov)ov.classList.remove('hidden');
  updateScopeLabel(true);
  message(`${d.name}の望遠鏡：ドラッグ／スティックで見渡し、＋−でズーム、「やめる」で戻る`,3.6);
  beep(880,.09,'sine',.05);setTimeout(()=>beep(1175,.11,'sine',.04),110);
  return true;
}
function endTelescope(silent){
  if(!telescope)return false;
  player.yaw=telescope.prevYaw;player.pitch=telescope.prevPitch;
  pixelRatioCap=Math.min(telescope.prevRatio,pixelRatioMax);syncRendererSize();
  telescope=null;lookVel.x=lookVel.y=0;
  document.body.classList.remove('telescoping');
  const ov=$('scopeOverlay');if(ov)ov.classList.add('hidden');
  if(!silent){message('望遠鏡をやめた',1.8);beep(587,.09,'sine',.045);}
  return true;
}
function telescopeZoom(step){
  if(!telescope)return;
  const i=TELESCOPE_ZOOMS.indexOf(telescope.zoom);
  const ni=clamp((i<0?1:i)+step,0,TELESCOPE_ZOOMS.length-1);
  telescope.zoom=TELESCOPE_ZOOMS[ni];
  beep(step>0?1046:784,.07,'sine',.045);updateScopeLabel(true);
}
function updateScopeLabel(force){
  if(!telescope)return;
  const fx=-Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  let best=null,bestAng=1e9;
  for(const l of LANDMARKS){
    if(l.id===telescope.deckId)continue;
    const dx=l.x-telescope.pos.x,dz=l.z-telescope.pos.z,dist=Math.hypot(dx,dz);
    const ang=Math.acos(clamp((fx*dx+fz*dz)/Math.max(1,dist),-1,1));
    if(ang<bestAng){bestAng=ang;best={name:l.name,dist};}
  }
  const fovHalf=Math.atan(Math.tan((72/telescope.zoom)*Math.PI/360)*1.4);
  const text=(best&&bestAng<fovHalf)?`${best.name}　約${Math.round(best.dist)}m`:'大阪の街並み';
  const label=`${telescope.deck.name}　×${telescope.zoom}　${text}`;
  if(force||label!==telescope.label){telescope.label=label;
    const el=$('scopeLabel');if(el)el.textContent=label;}
}
function nearestDeckScope(){
  if(!player.deck)return null;
  let best=null,bd=3.4;
  for(const sc of player.deck.scopes||[]){
    const d=Math.hypot(player.pos.x-sc[0],player.pos.z-sc[1]);
    if(d<bd){bd=d;best=sc;}
  }
  return best;
}
function enterDeck(id,shop){
  const d=DECKS[id];if(!d)return;
  endTelescope(true); // v83
  player.deck=d;player.deckShop=shop?shops.indexOf(shop):-1;
  player.insideShop=-1;player.insideHome=false;player.shopFloor=0;player.mode='walk';
  player.pos.set(d.spawn[0],d.y,d.spawn[1]);player.vel.set(0,0,0);player.vy=0;player.onGround=true;player.elevated=true;
  player.yaw=Math.atan2(d.x,d.z)+Math.PI;player.pitch=-.10;player.faceAngle=player.yaw+Math.PI;
  cameraPos.set(d.spawn[0]+Math.sin(player.yaw)*7,d.y+3.2,d.spawn[1]+Math.cos(player.yaw)*7);
  noiseBurst(.25,.10,880);
}
function leaveDeck(){
  const d=player.deck;if(!d)return;
  endTelescope(true); // v83
  const shop=player.deckShop>=0?shops[player.deckShop]:null;
  player.deck=null;player.elevated=false;
  if(shop){player.insideShop=player.deckShop;player.shopFloor=0;
    player.pos.copy(shop.entrancePos);player.pos.y=0;}
  else player.pos.set(d.x,0,d.z+30);
  player.vel.set(0,0,0);player.vy=0;player.onGround=true;
  message('エレベーターで下りた',2);noiseBurst(.25,.10,660);saveProgress();
}
function interact(){
  if(!started||player.dead)return;
  if(telescope){endTelescope();return;} // v83
  if(player.deck){
    const d=player.deck;
    if(Math.hypot(player.pos.x-d.elevator[0],player.pos.z-d.elevator[1])<3.2){leaveDeck();return;}
    const scope=nearestDeckScope();
    if(scope){startTelescope(d.id,scope);return;}
    if(Math.hypot(player.pos.x-d.elevator[0],player.pos.z-d.elevator[1])<4.6){leaveDeck();return;}
    if(Math.hypot(player.pos.x-d.cafe[0],player.pos.z-d.cafe[1])<5){
      if(player.money>=700){player.money-=700;player.health=clamp(player.health+16,0,100);player.stamina=100;
        message('展望カフェでケーキセット ¥700。体力回復',2.6);beep(1046,.12,'sine',.06);}
      else message('展望カフェ ¥700。お金が足りない',2.4);
      return;
    }
    message('城・ツインタワー・ドーム・水族館・観覧車・ムービーパーク・運河の繁華街まで見渡せる。エレベーターで下りられる',3.4);
    return;
  }
  if(player.mode==='walk'&&player.insideShop<0&&!player.insideHome&&!player.station){
    const gi=nearestShopEntrance(); // v83 landmark gate wins over bus stops/cars at the door
    if(gi>=0&&shops[gi].landmark){enterShopByIndex(gi);return;}
  }
  if(parkRide){endParkRide(true);return;} // v69
  if(player.mode==='boat'){honk();return;}
  if(player.mode==='drive'&&player.car&&player.car.type==='bus'){
    if(performance.now()/1000-(player.busMoveAt||0)<.6)return; // v81 no double-fire bounce
    enterBusCabin(player.car);return; // v78 driver -> cabin (doors open)
  }
  if(player.mode==='walk'&&player.insideShop<0&&!player.insideHome&&!player.station){
    const parkPt=PARK.points.find(pt=>player.pos.distanceTo(pt.pos)<pt.r); // v69 theme park
    if(parkPt){
      if(parkPt.price){
        if(player.money<parkPt.price){message(`お金が足りない（¥${parkPt.price.toLocaleString('ja-JP')}必要）`);beep(180,.12,'square',.05);return;}
        player.money-=parkPt.price;player.health=clamp(player.health+parkPt.heal,0,100);player.stamina=100;
        message(`${parkPt.msg}（¥${parkPt.price.toLocaleString('ja-JP')}）`,2.8);
        toneAt(parkPt.pos,1568,.09,'square',.035,0,24);showSubtitle('スタッフ「ありがとうございました！」',1.8);
        saveProgress();return;
      }
      if(parkPt.kind==='gate'){message(parkPt.msg,3.6);beep(784,.1,'sine',.05);return;}
      parkRide={point:parkPt,t:0,u0:PARK.coasterU||0,a0:parkPt.kind==='wheel'?(PARK.parkWheel?PARK.parkWheel.rotation.z:0):parkPt.kind==='carousel'?(PARK.carousel?PARK.carousel.rotation.y:0):performance.now()/1000*(Math.PI*2/18)};
      player.vel.set(0,0,0);message(parkPt.msg+'（「調べる」で途中で降りれる）',3.2);
      beep(660,.1,'sine',.06);setTimeout(()=>beep(990,.14,'sine',.055),130);
      noiseAt(parkPt.pos,1.1,.022,1100,45,0,'bandpass'); // v71 cheers, quiet
      return;
    }
    const rt=rideTarget();
    if(rt&&(rt.kind==='car'||rt.kind==='bike')&&rt.dist<4.6){toggleEnter();return;} // v62: vehicle at hand first
    const sb2=nearestStolenBus(6.5);
    if(sb2&&Math.abs(sb2.car.speed)<1.2){ // v78 board your bus as a passenger
      const car=sb2.car;player.mode='bus';player.bus=car;player.busSeated=false;
      player.busLocalX=.35;player.busLocalZ=2.55;player.faceAngle=car.angle;player.yaw=car.angle+Math.PI;
      document.body.classList.add('bus');setBusDoors(car,1);
      $('btnEnter').textContent='バスを降りる';
      message('自分のバスの客席に乗った。前まで歩いて「調べる」で運転席へ',3.2);beep(784,.1,'sine',.045);return;
    }
    const bb=boardableBus();
    if(bb){boardBus(bb.car,bb.stop);return;}
    const stop=nearestBusStop(7.5);
    if(stop){
      player.queuedBusStop=stop;
      let eta=null;
      for(const car of routeBuses){
        if(car.route!==stop.route||car.stolen)continue;
        const d=busStopDistance(stop.route,car.routeS,stop);
        const t=car.dwell>0&&car.dwellStop===stop?0:d/9+8;
        if(eta===null||t<eta)eta=t;
      }
      message('「'+stop.name+'」バス停（'+stop.route.name+'）。次のバスまで約'+Math.max(5,Math.round(eta||30))+'秒。来たら自動で乗る（運賃 ¥'+BUS_FARE+'）。「乗る」で運転手から奪って運転もできる',4.2);
      beep(784,.1,'sine',.05);return;
    }
  }
  if(player.mode==='bike')return; // bell lives on its single dedicated button
  if(player.mode==='train'&&player.train){
    const train=player.train;
    const cabOffset=train.dir*36.5;
    const inCab=Math.abs(player.trainOffset-cabOffset)<5.5;
    if(inCab){
      if(performance.now()/1000-(player.trainMoveAt||0)<.6)return; // v81 no double-fire bounce
      if(train.playerDrive&&player.trainCab){
        if(train.speed<.4){
          if(train.doorOpen<.5){
            // v80 doors open anywhere you stop; at a station the stop
            // position is judged (praise / offset complaint).
            train.doorOpen=1;train.doorOpened=true;
            const judged=judgeTrainDoorOpen(train); // v82 signed-distance judgement
            if(!judged)message(Math.abs(trainStationSignedDistance(train))<25?'ドアを開けた。発車はマスコンを入れる。もう一度「調べる」で客席へ'
              :'駅以外でドアを開けた。「降りる」でここから降りられる。もう一度「調べる」で客席へ',3.2);
            beep(784,.14,'sine',.05);
          }else{ // v79 driver seat -> passenger cabin (bus rules)
            train.notch=0;player.trainCab=false;player.trainSeated=false;
            player.trainOffset=train.dir*27.5;player.trainLateral=0;player.trainMoveAt=performance.now()/1000;
            message('客席へ移動した。運転席へは先頭車の前まで歩いて「調べる」',3.4);beep(784,.1,'sine',.045);
          }
        }else message(`マスコン運転中：力行/ブレーキ段数で速度調整。次は${train.nextStation.name}駅まで${Math.max(0,Math.round(trainStationDistance(train)))}m`,2.8);
        return;
      }
      if(train.playerDrive&&!player.trainCab){ // back to the driver seat
        player.trainCab=true;player.trainSeated=false;
        {const hp=pointAtDistance(train.line,train.s+player.trainOffset);
         player.yaw=Math.atan2(-hp.tx*train.dir,-hp.tz*train.dir);player.pitch=-.01;}
        player.trainOffset=train.dir*38.0;player.trainLateral=train.dir*.55;
        message('運転席に戻った。マスコン▲力行 ▼ブレーキで発車',3);beep(784,.1,'sine',.045);return;
      }
      if(train.wrecked){message('大破した電車は動かない。運転は奪えない。「降りる」で脱出して',3.2);beep(220,.1,'square',.045);return;} // v84
      if(train.driver&&!train.driver.dead&&train.driver.panic<=0){
        message('運転士がいる。倒すか脅せば運転を奪える（殴る/撃つ。近くで撃っても脅せる）',3);beep(330,.1,'sine',.05);return;
      }
      train.playerDrive=true;train.stolen=true;train.notch=0;train.dwell=0;
      // v82 service state at takeover: if we are at the next station,
      // it counts as served (doors were open to board); otherwise the
      // signed-distance crossing check arms from here.
      train.prevStationDist=trainStationSignedDistance(train);
      train.stoppedStation=null;train.stationServed=false;train.stopJudged=false;train.doorOpened=false;
      if(Math.abs(train.prevStationDist)<9){train.stoppedStation=train.nextStation;
        train.stationServed=true;train.doorOpened=true;train.station=train.nextStation;}
      player.trainCab=true;player.trainSeated=false;
      {const hp=pointAtDistance(train.line,train.s+player.trainOffset);
       player.yaw=Math.atan2(-hp.tx*train.dir,-hp.tz*train.dir);player.pitch=-.01;} // face the windshield
      player.trainOffset=train.dir*38.0;player.trainLateral=train.dir*.55;
      message('運転を奪った！マスコン：▲力行 ▼ブレーキ（W/Sキーも可）。駅にぴったり止めよう。停車中に「調べる」でドア→客席',4);
      addCombo('電車の運転を奪った！',1200);
      panicAround(player.pos,44,'gun');
      return;
    }
    // v79 gangway step: near a car boundary, interact walks you through
    const localAlong=train.dir*player.trainOffset;
    for(const boundary of[20.4,0,-20.4]){
      if(Math.abs(localAlong-boundary)<2.4&&!player.trainSeated){
        const pt0=pointAtDistance(train.line,train.s+player.trainOffset);
        const fwdDot=(-Math.sin(player.yaw))*pt0.tx+(-Math.cos(player.yaw))*pt0.tz;
        const step=(fwdDot>=0?1:-1)*train.dir*4.6;
        player.trainOffset=clamp(player.trainOffset+step,-39.3,39.3);player.trainLateral=0;
        message(`${trainCarIndex(train,player.trainOffset)+1}号車へ移動した（全4両）`,2);beep(660,.08,'sine',.04);
        return;
      }
    }
    toggleTrainSeat();return;
  }
  if(player.mode==='bus'){
    if(performance.now()/1000-(player.busMoveAt||0)<.6)return; // v81
    const bc=player.bus;
    if(bc&&player.busLocalZ>2.45&&!player.busSeated){
      if(bc.stolen||busDriverDown(bc)){returnBusDriver(bc);return;} // v81 運転する
      message('運転手がいる。倒すか脅せば運転を奪える（殴る/撃つ。近くで撃っても脅せる）',3);beep(330,.1,'sine',.05);return;
    }
    toggleBusSeat();return;
  }
  if(player.mode==='walk'&&player.station){
    const station=player.station,act=stationAction(station);
    if(act==='platform'){returnToPlatform(station);return;} // on the tracks: always a way back
    if(act==='exit'){exitStation();return;}
    if(act==='board'){boardTrain(stoppedTrainAt(station));return;}
    const info=nextTrainInfo(station);
    if(info){reserveTrain(info.train,station);return;}
    message(`${station.line.name} ${station.name}駅：次の電車まで${trainEtaText(station)}。出口はホーム端、飛び降りても出られる`,3);return;
  }
  {const trackSt=stationTrackNear();if(trackSt&&!player.station){returnToPlatform(trackSt);return;}}
  if(player.insideHome){
    const pts=home.points;
    if(player.pos.distanceTo(pts.exit)<3.6){
      player.insideHome=false;player.vel.set(0,0,0);player.pos.copy(home.entrance);player.pos.y=0;
      player.yaw=-Math.PI/2;player.faceAngle=Math.PI/2;message('家を出た。駐車スペースは南側',2.4);beep(300,.07,'sine',.05);return;
    }
    if(player.pos.distanceTo(pts.bed)<2.7){
      player.health=100;player.stamina=100;player.armor=clamp(player.armor+15,0,100);saveProgress();
      message('ベッドで休んだ。体力・スタミナ全回復、セーブ完了',3);beep(520,.14,'sine',.06);setTimeout(()=>beep(780,.16,'sine',.05),140);return;
    }
    if(player.pos.distanceTo(pts.closet)<2.7){changeOutfit();return;}
    if(player.pos.distanceTo(pts.kitchen)<2.8){
      player.health=clamp(player.health+45,0,100);player.stamina=100;saveProgress();
      message('キッチンで食事した。体力・スタミナ回復',2.6);noiseBurst(.16,.05,1800);beep(660,.10,'sine',.05);return;
    }
    if(player.pos.distanceTo(pts.bath)<2.9){
      player.health=clamp(player.health+35,0,100);player.stamina=clamp(player.stamina+45,0,100);saveProgress();
      message('洗面・浴室でさっぱりした。回復してセーブ完了',2.6);noiseBurst(.35,.045,2400);return;
    }
    if(player.pos.distanceTo(pts.desk)<2.5){
      saveProgress();message('デスクでセーブした（所持金・ミッション・体力）',2.6);beep(880,.10,'sine',.055);return;
    }
    if(player.pos.distanceTo(pts.sofa)<2.8){
      player.stamina=100;player.health=clamp(player.health+18,0,100);
      message('LDKのソファで休んだ。スタミナ回復',2.4);beep(440,.12,'sine',.045);return;
    }
    if(player.pos.distanceTo(pts.balcony)<2.8){
      message('バルコニー：洗濯物と室外機。川沿いの住宅街が見える',2.8);return;
    }
    message('家：ベッド回復/セーブ、クローゼット着替え、キッチン・浴室回復、玄関から外へ',3.2);return;
  }
  if(player.insideShop>=0){
    const shop=shops[player.insideShop];
    if(player.pos.distanceTo(shop.exitPos)<3.4){
      player.insideShop=-1;player.vel.set(0,0,0);player.pos.copy(shop.returnPos);player.pos.y=0;
      player.yaw=shop.exitYaw!==undefined?shop.exitYaw:(shop.side>0?Math.PI/2:-Math.PI/2);
      player.faceAngle=player.yaw+Math.PI;
      message(shop.exitMsg||(shop.mall?'モールを出た。駐車場は西側':'店を出た'));beep(300,.07,'sine',.05);saveProgress();return;
    }
    if(shop.landmark&&shop.points){
      for(const pt of shop.points){
        if(player.pos.distanceTo(pt.pos)>=pt.r)continue;
        if(pt.price){
          if(player.money<pt.price){message(`お金が足りない（¥${pt.price.toLocaleString('ja-JP')}必要）`);beep(180,.12,'square',.05);return;}
          player.money-=pt.price;player.health=clamp(player.health+(pt.heal||35),0,100);player.stamina=100;
          message(pt.msg||`${pt.buyLabel||'買い物'}（¥${pt.price.toLocaleString('ja-JP')}）`,2.8);
          toneAt(pt.pos,1568,.09,'square',.035,0,24);toneAt(pt.pos,2093,.13,'square',.03,0,24,.11);
          if(pt.sub)showSubtitle(pt.sub,2.0);
          saveProgress();return;
        }
        if(pt.telescope){startTelescope(pt.telescope);if(pt.sub)showSubtitle(pt.sub,2.4);return;} // v83
        if(pt.deck){enterDeck(pt.deck,shop);if(pt.msg)message(pt.msg,3.4);if(pt.sub)showSubtitle(pt.sub,2.4);saveProgress();return;}
        if(pt.teleport){
          player.pos.copy(pt.teleport);player.vel.set(0,0,0);player.vy=0;player.onGround=true;
          if(pt.yaw!==undefined){player.yaw=pt.yaw;player.faceAngle=pt.yaw+Math.PI;}
          cameraPos.set(player.pos.x+Math.sin(player.yaw)*4.6,player.pos.y+2.1,player.pos.z+Math.cos(player.yaw)*4.6);
          beep(1175,.16,'sine',.05);setTimeout(()=>beep(1568,.20,'sine',.045),170);noiseBurst(.25,.03,700);
        }else beep(760,.09,'sine',.045);
        if(pt.msg)message(pt.msg,3.0);
        if(pt.sub)showSubtitle(pt.sub,2.4);
        saveProgress();return;
      }
    }
    if(player.pos.distanceTo(shop.counterPos)<4.4){
      if(currentMission().kind==='robbery'){
        if(currentWeapon().id==='fist'){message('強盗には拳以外の武器を選んでカウンターへ',2.6);return;}
        const loot=Math.floor(rand(9000,17000));player.money+=loot;
        witnessCrime(player.pos,{key:'robbery',stars:2,cap:5,sound:34,label:'強盗'});
        panicAround(player.pos,55,'gun');shake=Math.min(1,shake+.25);
        message(`強盗成功！ ¥${loot.toLocaleString('ja-JP')}を奪った`,3.2);
        beep(220,.22,'sawtooth',.10,-70);noiseBurst(.2,.18,900);
        completeMission();return;
      }
      const item=shop.item||{label:'回復アイテム',price:500,kind:'heal'};
      if(player.money<item.price){message(`お金が足りない（¥${item.price.toLocaleString('ja-JP')}必要）`);beep(180,.12,'square',.05);return;}
      player.money-=item.price;
      if(item.kind==='heal')player.health=clamp(player.health+55,0,100);
      else if(item.kind==='healArmor'){player.health=clamp(player.health+70,0,100);player.armor=clamp(player.armor+20,0,100);}
      else if(item.kind==='full'){player.health=100;player.armor=clamp(player.armor+35,0,100);refillAllWeapons();}
      else if(item.kind==='armor')player.armor=100;
      else if(item.kind==='stamina'){player.health=clamp(player.health+25,0,100);player.stamina=100;}
      message(`${item.label}を買った（¥${item.price.toLocaleString('ja-JP')}）`,2.4);toneAt(shop.counterPos,1568,.09,'square',.035,0,24);toneAt(shop.counterPos,2093,.13,'square',.03,0,24,.11);noiseAt(shop.counterPos,.22,.03,3000,24,.22,'bandpass');showSubtitle('店員「ありがとうございました」',1.8);voiceAt(shop.counterPos,{female:!!(shop.clerkRig&&shop.clerkRig.female),dur:.9,vol:.05,maxDist:20});
      if(currentMission().shop)completeMission();
      return;
    }
    message(shop.landmark?`${shop.name}：カウンターで買える。案内表示の場所で「調べる」、緑のマットで外へ`:shop.mall?'フードコートで買える。エスカレーターで2F、緑のマットで駐車場へ':'カウンターで買える。緑のマットで外へ',3.2);return;
  }
  if(player.mode==='walk'&&player.pos.distanceTo(home.entrance)<5.2){
    player.insideHome=true;player.vel.set(0,0,0);player.pos.copy(home.startPos);
    player.yaw=Math.PI/2;player.faceAngle=-Math.PI/2;player.elevated=false;
    message(`${home.name} ${home.unit}：1LDKの拠点。回復・セーブ・着替えができる`,3.4);
    beep(660,.10,'sine',.055);noiseBurst(.06,.045,900);return;
  }
  const station=player.mode==='walk'?nearestStationEntrance():null;
  if(station&&!stationExitGrace(station)){enterStation(station);return;} // v72
  if(station){message(`${station.name}駅の外。もう一度押すとホームへ入れる`,2);return;}
  const idx=nearestShopEntrance();
  if(idx>=0&&player.mode==='walk'){enterShopByIndex(idx);return;} // v83
  const stall=player.mode==='walk'?nearestFoodStall():null;
  if(stall){
    const now=performance.now()/1000;
    if(now<stall.cool){message('焼きたてを食べたばかり。少し待って');return;}
    if(player.money<stall.price){message(`お金が足りない（¥${stall.price.toLocaleString('ja-JP')}必要）`);beep(180,.12,'square',.05);return;}
    player.money-=stall.price;stall.cool=now+20;
    player.health=clamp(player.health+35,0,100);player.stamina=clamp(player.stamina+35,0,100);
    message(`${stall.name}で${stall.food}を買った（¥${stall.price.toLocaleString('ja-JP')}）体力・スタミナ回復`,2.8);
    noiseBurst(.22,.055,2600);toneAt(stall.pos||player.pos,880,.1,'sine',.04,0,24);showSubtitle('屋台「はい、焼きたてです」',1.7);voiceAt(stall.pos||player.pos,{dur:.8,vol:.045,maxDist:20});noiseAt(player.pos,.3,.025,2200,18,.35,'bandpass');
    saveProgress();return;
  }
  const vend=player.mode==='walk'?nearestVendingMachine():null;
  if(vend){
    const now=performance.now()/1000;
    if(now<vend.cool){message('飲み物を買ったばかり。少し待って');return;}
    if(player.money<150){message('お金が足りない（¥150必要）');beep(180,.12,'square',.05);return;}
    player.money-=150;vend.cool=now+18;
    player.stamina=clamp(player.stamina+48,0,100);player.health=clamp(player.health+8,0,100);
    message('冷たい飲み物を買った（¥150）スタミナ回復',2.4);
    beep(1180,.08,'square',.045);setTimeout(()=>beep(760,.10,'sine',.05),110);setTimeout(()=>{noiseBurst(.12,.09,520);beep(520,.14,'sine',.04,-120);},240);setTimeout(()=>noiseBurst(.18,.03,2400),620);
    saveProgress();return;
  }
  const boatNear2=nearestRideableBoat();
  if(boatNear2&&player.mode==='walk')message('「乗る」でボートに乗れる');
  else if(nearestParkedBike(4.2)&&player.mode==='walk')message('「乗る」で自転車に乗れる');
  else if(nearestCar(6)&&player.mode==='walk')message('「乗る」で運転できる');
  else message('黄色いマーカーが次の目的地');
}
function nearestVendingMachine(maxDist=3.4){
  let best=null,bd=maxDist;
  for(const vm of vendingMachines){const d=Math.hypot(player.pos.x-vm.pos.x,player.pos.z-vm.pos.z);if(d<bd){bd=d;best=vm;}}
  return best;
}
function interactLabel(){
  if(telescope)return '望遠鏡をやめる'; // v83
  if(player.deck){const d=player.deck;
    if(Math.hypot(player.pos.x-d.elevator[0],player.pos.z-d.elevator[1])<3.2)return 'エレベーターで下りる';
    if(nearestDeckScope())return '望遠鏡を覗く';
    if(Math.hypot(player.pos.x-d.elevator[0],player.pos.z-d.elevator[1])<4.6)return 'エレベーターで下りる';
    if(Math.hypot(player.pos.x-d.cafe[0],player.pos.z-d.cafe[1])<5)return '展望カフェ ¥700';
    return d.name+'：望遠鏡で全部のスポットが見える';}
  if(player.mode==='walk'&&player.insideShop<0&&!player.insideHome&&!player.station){
    const gi=nearestShopEntrance();
    if(gi>=0&&shops[gi].landmark)return shops[gi].name+'に入る'; // v83 gate label first
  }
  if(parkRide)return '降りる'; // v69
  if(player.mode==='boat')return '汽笛';
  if(player.mode==='train'&&player.train){
    const tr=player.train;
    if(Math.abs(player.trainOffset-tr.dir*36.5)<5.5){
      if(tr.playerDrive&&player.trainCab)return tr.speed<.4?(tr.doorOpen<.5?'ドアを開ける':'客席へ移動'):'マスコン運転中';
      if(tr.playerDrive)return '運転席に戻る';
      return (tr.driver&&!tr.driver.dead&&tr.driver.panic<=0)?'運転士（倒して奪う）':'運転を奪う';
    }
    const localAlong=tr.dir*player.trainOffset;
    if(!player.trainSeated&&[20.4,0,-20.4].some(b=>Math.abs(localAlong-b)<2.4))return '車両間を移動';
    return player.trainSeated?'席を立つ':'席に座る';
  }
  if(player.mode==='walk'&&nearestStolenTrain(16))return '自分の電車に乗る';
  if(player.mode==='bus'){
    const bc=player.bus;
    if(bc&&player.busLocalZ>2.45&&!player.busSeated)
      return bc.stolen?'運転席に戻る':busDriverDown(bc)?(Math.abs(bc.speed)>1.2?'運転する（停車後）':'運転する'):'運転手（倒して奪う）';
    return player.busSeated?'席を立つ':'席に座る';
  }
  if(player.mode==='drive'&&player.car&&player.car.type==='bus')return Math.abs(player.car.speed)>1.2?'客席へ（停車中）':'客席へ移動';
  if(player.mode==='walk'&&player.station){
    const act=stationAction(player.station);
    if(act==='platform')return 'ホームに戻る';
    if(act==='exit')return '駅を出る';
    if(act==='board')return '電車に乗る';
    return player.queuedBoard?'乗車予約中':'電車に乗る';
  }
  if(player.mode==='walk'&&!player.station&&stationTrackNear())return 'ホームに戻る';
  if(player.insideHome){
    const pts=home.points;
    if(player.pos.distanceTo(pts.exit)<3.6)return '家を出る';
    if(player.pos.distanceTo(pts.bed)<2.7)return '寝る・回復・セーブ';
    if(player.pos.distanceTo(pts.closet)<2.7)return '着替える';
    if(player.pos.distanceTo(pts.kitchen)<2.8)return '食事・回復';
    if(player.pos.distanceTo(pts.bath)<2.9)return '洗面・浴室・回復';
    if(player.pos.distanceTo(pts.desk)<2.5)return 'セーブ';
    if(player.pos.distanceTo(pts.sofa)<2.8)return 'ソファで休む';
    if(player.pos.distanceTo(pts.balcony)<2.8)return 'バルコニー';
    return '家の中';
  }
  if(player.insideShop>=0){
    const shop=shops[player.insideShop];
    if(player.pos.distanceTo(shop.exitPos)<3.4)return '出る';
    if(shop.landmark&&shop.points)for(const pt of shop.points)if(player.pos.distanceTo(pt.pos)<pt.r)return pt.label;
    if(player.pos.distanceTo(shop.counterPos)<4.4)return currentMission().kind==='robbery'?'武器を見せて奪う':`買う ¥${(shop.item?.price||500).toLocaleString('ja-JP')}`;
    return shop.landmark?shop.name:'調べる';
  }
  {const parkPt=PARK.points.find(pt=>player.pos.distanceTo(pt.pos)<pt.r);if(parkPt)return parkPt.label;} // v69
  {const rt=rideTarget();if(rt&&(rt.kind==='car'||rt.kind==='bike')&&rt.dist<4.6)return rt.label;}
  if(nearestStolenBus(6.5))return '客席に乗る';
  if(boardableBus())return 'バスに乗る';
  const busStopNear=nearestBusStop(7.5);if(busStopNear)return player.queuedBusStop===busStopNear?'バス待ち中':busStopNear.name+'バス停';
  const boatNear=nearestRideableBoat();if(boatNear)return 'ボートに乗る';
  const airNear=nearestAircraft(8.5);
  if(airNear)return airNear.kind==='plane'?'飛行機に乗る':'ヘリに乗る';
  if(Math.hypot(player.pos.x-AIRPORT.x,player.pos.z-AIRPORT.z)<95)return 'うみべ空港';
  if(player.pos.distanceTo(home.entrance)<5.2)return '家に入る';
  const station=nearestStationEntrance();if(station)return station.name+'駅';
  if(nearestShopEntrance()>=0){const sh=shops[nearestShopEntrance()];return sh.landmark?sh.name+'に入る':sh.mall?'モールに入る':'店に入る';}
  const stall=nearestFoodStall();if(stall)return `${stall.food} ¥${stall.price.toLocaleString('ja-JP')}`;
  if(nearestVendingMachine())return '飲み物 ¥150';
  return nearestParkedBike(4.2)?'自転車に乗る':'調べる';
}

// Car horn: startles nearby pedestrians (and street animals) out of the way.
let lastHorn=-99,hornReadyAt=0;
function honk(){
  if(!started||(player.mode!=='drive'&&player.mode!=='bike'&&player.mode!=='boat'))return;
  const now=performance.now()/1000;if(now<hornReadyAt)return;hornReadyAt=now+.45;lastHorn=now;
  if(player.mode==='bike')bellSound(null,.06,2);
  else if(player.mode==='boat')boatHornSound(.12,.9);
  else hornSound(null,.19,.46);
  const cp=player.mode==='bike'?player.pos:player.mode==='boat'?player.boat.group.position:player.car.group.position;
  const heading=player.mode==='bike'?player.bikeAngle:player.mode==='boat'?player.boat.angle:player.car.angle,fwd={x:Math.sin(heading),z:Math.cos(heading)};
  for(const ped of peds){
    if(ped.dead)continue;
    const dx=ped.group.position.x-cp.x,dz=ped.group.position.z-cp.z,d=Math.hypot(dx,dz);
    if(d<17&&d>.5&&(dx*fwd.x+dz*fwd.z)/d>.25){
      ped.flee=Math.max(ped.flee,1.3);ped.panic=Math.max(ped.panic,.9);
      ped.fleeAngle=Math.atan2(dx,dz)+choice([-1,1])*rand(.55,1.1);ped.angle=ped.fleeAngle;
    }
  }
}
// Input
addEventListener('keydown',e=>{keys[e.code]=true;
  if(telescope&&(e.code==='Equal'||e.code==='NumpadAdd')){telescopeZoom(1);return;} // v83
  if(telescope&&(e.code==='Minus'||e.code==='NumpadSubtract')){telescopeZoom(-1);return;}
  if(telescope&&e.code==='Escape'){endTelescope();return;}
  if(e.code==='Tab'){e.preventDefault();cycleWeapon(e.shiftKey?-1:1);}
  if(e.code==='BracketLeft')cycleWeapon(-1);if(e.code==='BracketRight')cycleWeapon(1);
  if(/^Digit[0-9]$/.test(e.code))selectWeapon(e.code==='Digit0'?9:Number(e.code.slice(5))-1);
  if(e.code==='Minus')selectWeapon(10);if(e.code==='Equal')selectWeapon(11);
  if(e.code==='KeyF')toggleEnter();if(e.code==='KeyR')reload();
  if(e.code==='KeyV')toggleView();if(e.code==='KeyE')interact();if(e.code==='KeyH')honk();if(e.code==='KeyQ')punch();if(e.code==='KeyY')cycleWeather();if(e.code==='KeyM')toggleAreaPanel();if(e.code==='KeyN')toggleMapPanel();if(e.code==='Escape'){toggleAreaPanel(false);toggleMenuPanel(false);toggleMapPanel(false);$('weaponWheel')?.classList.add('hidden');}
  if(e.code==='Space'){e.preventDefault();if(player.mode==='fly')flyUp=true;else jump();}
  if(player.mode==='train'&&player.train&&player.train.playerDrive){
    // v84 throttle key auto-repeat so holding W/S walks the notches
    const nowMs=performance.now();
    if((e.code==='KeyW'||e.code==='KeyS')&&nowMs-(window.__notchKeyAt||0)>=190){
      window.__notchKeyAt=nowMs;
      window.__notchStep&&window.__notchStep(e.code==='KeyW'?1:-1);
    }
  }
  if(e.code==='KeyC'&&player.mode==='fly')flyDown=true;
});
addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='Space')flyUp=false;if(e.code==='KeyC')flyDown=false;});
let wheelWeaponCd=0;
addEventListener('wheel',e=>{e.preventDefault();const now=performance.now()/1000;
  if(telescope&&Math.abs(e.deltaY)>4){if(now>wheelWeaponCd){wheelWeaponCd=now+.18;telescopeZoom(e.deltaY<0?1:-1);}return;} // v83
  if(started&&(player.mode==='walk'||player.mode==='train')&&now>wheelWeaponCd&&Math.abs(e.deltaY)>4){wheelWeaponCd=now+.16;cycleWeapon(e.deltaY>0?1:-1);}
},{passive:false});
function jump(){
  if(player.mode==='walk'&&player.onGround&&started){player.vy=5.4;player.onGround=false;}
}
let lookPointer=null,lastLook={x:0,y:0};
renderer.domElement.addEventListener('pointerdown',e=>{
  e.preventDefault();
  if(!started)return;
  try{renderer.domElement.setPointerCapture(e.pointerId);}catch(err){}
  if(e.pointerType==='mouse'&&document.pointerLockElement!==renderer.domElement){renderer.domElement.requestPointerLock?.();}
  lookPointer=e.pointerId;lastLook={x:e.clientX,y:e.clientY};
  if(e.pointerType==='mouse'&&!telescope)firing=true; // v83
});
addEventListener('pointermove',e=>{
  if(document.pointerLockElement===renderer.domElement){
    const ls=telescope?1/Math.max(1,telescope.zoom*.6):1; // v83 fine aim while zoomed
    player.yaw-=e.movementX*.0022*ls;player.pitch=clamp(player.pitch-e.movementY*.0022*ls,telescope?-1.0:-1.25,telescope?.55:1.25);return;
  }
  if(e.pointerId!==lookPointer)return;
  e.preventDefault();
  const dx=e.clientX-lastLook.x,dy=e.clientY-lastLook.y;
  const ls2=telescope?1/Math.max(1,telescope.zoom*.6)
    :(player.mode==='train'&&player.trainCab&&player.view==='first'?.30:1); // v83/v85 cab drag is fine trim only
  player.yaw-=dx*.0052*ls2;player.pitch=clamp(player.pitch-dy*.0045*ls2,telescope?-1.0:-1.2,telescope?.55:1.2);
  lookVel.x=telescope?0:-dx*.0012;lookVel.y=telescope?0:-dy*.0010;
  lastLook={x:e.clientX,y:e.clientY};
});
addEventListener('pointerup',e=>{if(e.pointerId===lookPointer)lookPointer=null;if(e.pointerType==='mouse'){firing=false;player.triggerLatched=false;}});
addEventListener('pointercancel',()=>{lookPointer=null;firing=false;player.triggerLatched=false;});
{
  const stick=$('stick'),knob=$('knob');let sid=null;
  const setKnob=(dx,dy)=>{knob.style.transform=`translate(${dx}px,${dy}px)`;};
  stick.addEventListener('pointerdown',e=>{e.preventDefault();sid=e.pointerId;try{stick.setPointerCapture(e.pointerId);}catch(err){}move(e);});
  stick.addEventListener('pointermove',e=>{if(e.pointerId===sid){e.preventDefault();move(e);}});
  const end=e=>{if(e.pointerId===sid){sid=null;joy.x=joy.y=0;setKnob(0,0);}};
  stick.addEventListener('pointerup',end);stick.addEventListener('pointercancel',end);
  function move(e){const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
    let dx=(e.clientX-cx)/(r.width/2),dy=(e.clientY-cy)/(r.height/2);
    const len=Math.hypot(dx,dy);if(len>1){dx/=len;dy/=len;}
    const dz=.07,mag=Math.hypot(dx,dy),scaled=mag<dz?0:(mag-dz)/(1-dz);joy.x=mag?dx/mag*scaled:0;joy.y=mag?dy/mag*scaled:0;setKnob(dx*26,dy*26);}
}
function holdButton(id,on,off,tap=false){
  const el=$(id);if(!el)return;el.type='button';
  let lastAt=0,active=false,pressSeen=false;
  const start=e=>{e.preventDefault();e.stopPropagation();const n=performance.now();
    if(tap&&n-lastAt<260)return;lastAt=n;pressSeen=true;
    if(e.pointerId!==undefined){try{el.setPointerCapture(e.pointerId);}catch(err){}}
    el.classList.add('on');if(!active||tap){active=true;try{on();}catch(err){console.warn('[hold]',id,err);}}};
  const end=e=>{e.preventDefault();e.stopPropagation();el.classList.remove('on');if(active){active=false;off&&off();}};
  el.addEventListener('pointerdown',start);
  el.addEventListener('touchstart',start,{passive:false});
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  el.addEventListener('touchend',end,{passive:false});el.addEventListener('touchcancel',end,{passive:false});
  el.addEventListener('contextmenu',e=>e.preventDefault());
  if(tap){ // click fallback if iOS swallows pointer/touch; guard vs double-fire
    el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();
      if(pressSeen){pressSeen=false;return;} // v72 same tap, not a second press
      if(performance.now()-lastAt<260)return;lastAt=performance.now();try{on();}catch(err){}off&&off();});
  }
}

holdButton('btnFire',()=>{firing=true;shoot(performance.now()/1000);},()=>{firing=false;player.triggerLatched=false;});
holdButton('btnPunch',()=>punch(),null,true);
tapButton('btnWeapon',()=>{const w=$('weaponWheel');if(w){const show=w.classList.contains('hidden');refreshWeaponUI();toggleAreaPanel(false);toggleMenuPanel(false);toggleMapPanel(false);w.classList.toggle('hidden',!show);if(show){message('武器を選んでね',1.2);beep(700,.06,'sine',.04);}}});
tapButton('btnArea',()=>{toggleAreaPanel();if(!$('areaPanel').classList.contains('hidden')){message('区を選ぶと飛べるよ',1.4);beep(700,.06,'sine',.04);}});
{ // Menu: pointerdown for immediacy, click as a fallback if a browser
  // swallows the pointer event. The timestamp guard prevents double-toggle.
  let menuTapAt=0;
  const openMenu=e=>{e.preventDefault();e.stopPropagation();
    const now=performance.now();if(now-menuTapAt<450)return;menuTapAt=now;
    toggleMenuPanel();beep(660,.06,'sine',.04);};
  const menuBtn=$('btnMenu');
  if(menuBtn){menuBtn.type='button';menuBtn.addEventListener('pointerdown',openMenu);menuBtn.addEventListener('touchstart',openMenu,{passive:false});menuBtn.addEventListener('click',openMenu);}
}
tapButton('btnCallCar',()=>callOwnCar());
tapButton('menuClose',()=>toggleMenuPanel(false));
{const ov=$('outdoorVol');if(ov){ov.value=Math.round(outdoorVol*100);const lab=$('outdoorVolVal');if(lab)lab.textContent=ov.value+'%';
  ov.addEventListener('input',()=>{outdoorVol=clamp(ov.value/100,0,1);if(lab)lab.textContent=ov.value+'%';try{localStorage.setItem('osakaOutdoorVol',String(outdoorVol));}catch(e){}});}} // v71 outdoor volume slider
$('menuPanel')?.addEventListener('pointerdown',e=>{if(e.target===$('menuPanel'))toggleMenuPanel(false);});$('menuPanel')?.addEventListener('touchstart',e=>{if(e.target===$('menuPanel')){e.preventDefault();toggleMenuPanel(false);}},{passive:false});
tapButton('menuHomeReset',()=>{toggleMenuPanel(false);resetToHome();});
tapButton('minimap',()=>{if(started)toggleMapPanel(true);});
tapButton('mapClose',()=>toggleMapPanel(false));
$('mapPanel')?.addEventListener('pointerdown',e=>{if(e.target===$('mapPanel'))toggleMapPanel(false);});$('mapPanel')?.addEventListener('touchstart',e=>{if(e.target===$('mapPanel')){e.preventDefault();toggleMapPanel(false);}},{passive:false});
holdButton('btnLeft',()=>steerLeft=true,()=>steerLeft=false);
holdButton('btnRight',()=>steerRight=true,()=>steerRight=false);
holdButton('btnBoost',()=>boostHeld=true,()=>boostHeld=false);
holdButton('btnEnter',()=>toggleEnter(),null,true);
holdButton('btnExitVehicle',()=>{if(player.mode==='drive'||player.mode==='fly'||player.mode==='boat')toggleEnter();},null,true);
holdButton('btnFlyUp',()=>flyUp=true,()=>flyUp=false);
  const notchStep=d=>{const t=player.train;if(!t||!t.playerDrive||!player.trainCab)return; // v79 mascon only from the driver seat
    lookVel.x=lookVel.y=0; // v85 braking/power must never swing the view
    if(t.wrecked){t.notch=0;message('大破した電車は動かない。「降りる」で脱出して。しばらくすると撤去されて新しい編成が来る',3);beep(220,.1,'square',.045);return;} // v84
    if(d>0)t.emergencyStop=false;
    const prevNotch=t.notch||0;
    t.notch=clamp(prevNotch+d,-5,5);
    if(t.notch!==prevNotch){ // v84 detent click + air-brake hiss + vibration
      noiseBurst(.05,.05,1800);
      if(prevNotch>=0&&t.notch<0)noiseBurst(.28,.045,2600); // brake application hiss
      if(prevNotch<0&&t.notch>=0)noiseBurst(.22,.04,3000); // brake release hiss
      try{navigator.vibrate&&navigator.vibrate(8);}catch(e){}
    }
    beep(t.notch>0?880:t.notch<0?520:660,.07,'sine',.05);
    if(t.notch>0&&(t.dwell>0||t.stationServed)){
      // v80 departing a station stop without opening the doors = complaint
      const complained=t.station&&!t.doorOpened?trainComplaint(t,'door',t.station):false;
      t.dwell=0;t.doorOpen=0;
      advanceTrainNextStation(t);
      if(complained)setTimeout(()=>{if(player.train===t)message(`発車：次は${t.nextStation.name}駅`,2.6);},2600);
      else message(`発車：次は${t.nextStation.name}駅`,2.6);}};
  // v84 press-and-hold repeats the notch (tap = one detent), so running
  // the handle from B5 to P5 is one hold, not ten taps.
  const masconHold=(id,d)=>{
    const el=$(id);if(!el)return;el.type='button';
    let timer=null,delay=null,lastAt=0;
    const stop=()=>{if(delay)clearTimeout(delay);if(timer)clearInterval(timer);delay=timer=null;el.classList.remove('on');};
    const start=e=>{e.preventDefault();e.stopPropagation();
      const n=performance.now();if(n-lastAt<240)return;lastAt=n;
      el.classList.add('on');notchStep(d);
      delay=setTimeout(()=>{timer=setInterval(()=>notchStep(d),300);},420);};
    el.addEventListener('pointerdown',start);
    el.addEventListener('touchstart',start,{passive:false});
    for(const type of['pointerup','pointercancel','touchend','touchcancel','pointerleave'])
      el.addEventListener(type,e=>{e.preventDefault();stop();},{passive:false});
    el.addEventListener('contextmenu',e=>e.preventDefault());
  };
  masconHold('masconUp',1);
  masconHold('masconDown',-1);
  window.__notchStep=notchStep;
  // v80 運転をやめる: emergency brake to a halt, back to the cabin.
  const stopDriving=()=>{const t=player.train;if(!t||!t.playerDrive)return;
    t.emergencyStop=true;t.notch=-5;
    player.trainCab=false;player.trainSeated=false;
    player.trainOffset=t.dir*27.5;player.trainLateral=0;player.trainMoveAt=performance.now()/1000;
    message(t.speed>.4?'運転をやめた。非常ブレーキで止まる。客席に戻った（運転席へは先頭車の前で「調べる」）'
      :'運転をやめた。客席に戻った（運転席へは先頭車の前で「調べる」）',3.6);
    showSubtitle('車掌「非常ブレーキで停車します。おつかまりください」',2.8);
    voiceAt(player.pos,{female:true,pitch:228,dur:1.2,vol:.055,maxDist:26});
    beep(311,.2,'sawtooth',.06,-90);noiseBurst(.3,.07,900);};
  holdButton('masconStop',stopDriving,null,true);
  window.__stopDriving=stopDriving;
  // v80 conductor announcement: calms a fresh complaint (half refund).
  const conductorAnnounce=()=>{const t=player.train;if(!t||!t.playerDrive)return;
    const now=performance.now()/1000;
    if(now<(t.announceCd||0)){message('車掌アナウンスは少し間を置いて',1.6);return;}
    t.announceCd=now+25;
    const fresh=t.lastComplaintAt&&now-t.lastComplaintAt<20&&!t.complaintCalmed;
    if(fresh){t.complaintCalmed=true;
      const refund=Math.round((t.lastPenalty||0)/2);player.money+=refund;
      player.trainRating=clamp((player.trainRating??100)+3,0,100);
      message(`車掌アナウンスで客が落ち着いた。返金¥${refund.toLocaleString('ja-JP')}　評価${player.trainRating}`,3.4);}
    else{player.trainRating=clamp((player.trainRating??100)+1,0,100);
      message(`車掌アナウンスをした　評価${player.trainRating}`,2.6);}
    showSubtitle(`車掌「ご乗車ありがとうございます。次は${t.nextStation.name}駅です。お忘れ物のないようご注意ください」`,3.2);
    voiceAt(player.pos,{female:true,pitch:232,dur:1.6,vol:.06,maxDist:28});
    beep(880,.12,'sine',.045);setTimeout(()=>beep(1175,.14,'sine',.04),160);
    if(t.passengers)for(const v of t.passengers){v.panic=0;v.crouch=0;}
    saveProgress();};
  holdButton('masconAnnounce',conductorAnnounce,null,true);
  window.__conductorAnnounce=conductorAnnounce;
  // v80 emergency button: hard stop; unjustified use draws a complaint.
  const emergencyButton=()=>{const t=player.train;if(!t||!t.playerDrive)return;
    const justified=t.health<(t.maxHealth||650)*.5||player.wanted>0;
    t.emergencyStop=true;t.notch=-5;
    message('非常ボタン！急停車する',2.8);
    showSubtitle('車掌「非常ボタンが押されました。おつかまりください」',2.8);
    beep(1568,.16,'square',.06);setTimeout(()=>beep(1568,.16,'square',.06),220);
    noiseBurst(.35,.09,700);
    if(t.passengers)for(const v of t.passengers){if(!v.dead&&v!==t.driver){v.panic=Math.max(v.panic,2.5);v.crouch=Math.max(v.crouch,1);}}
    if(!justified&&t.speed>1)trainComplaint(t,'emergency',t.nextStation);
    else if(justified){player.trainRating=clamp((player.trainRating??100)+2,0,100);
      message(`危険を回避した　評価${player.trainRating}`,2.6);}};
  holdButton('masconEmergency',emergencyButton,null,true);
  window.__emergencyButton=emergencyButton;
  // v80 doors anywhere: toggle while stopped, station or not.
  const toggleTrainDoors=()=>{const t=player.train;if(!t||!t.playerDrive)return;
    if(t.speed>.4){message('走行中はドアを開けられない。止まってから',2.2);beep(220,.1,'square',.045);return;}
    if(t.doorOpen<.5){t.doorOpen=1;t.doorOpened=true;
      const judged=judgeTrainDoorOpen(t); // v82
      if(!judged)message(Math.abs(trainStationSignedDistance(t))<25?'ドアを開けた':'駅以外でドアを開けた。「降りる」でここから降りられる',3);
      beep(784,.14,'sine',.05);noiseBurst(.18,.05,1200);}
    else{t.doorOpen=0;message('ドアを閉めた',2);beep(587,.12,'sine',.045);noiseBurst(.15,.045,900);}};
  holdButton('masconDoor',toggleTrainDoors,null,true);
  window.__toggleTrainDoors=toggleTrainDoors;
holdButton('btnFlyDown',()=>flyDown=true,()=>flyDown=false);
holdButton('btnJump',()=>jump(),null,true);
holdButton('btnReload',()=>reload(),null,true);
holdButton('btnView',()=>toggleView(),null,true);
holdButton('btnInteract',()=>interact(),null,true);
holdButton('scopeZoomIn',()=>telescopeZoom(1),null,true); // v83
holdButton('scopeZoomOut',()=>telescopeZoom(-1),null,true);
holdButton('scopeExit',()=>endTelescope(),null,true);
holdButton('btnRun',()=>runHeld=true,()=>runHeld=false);
holdButton('btnHand',()=>handbrake=true,()=>handbrake=false);
holdButton('btnGas',()=>gas=true,()=>gas=false);
holdButton('btnHorn',()=>honk(),null,true);
holdButton('btnBrake',()=>brake=true,()=>brake=false);
{ // Steering wheel: drag around the rim to rotate it; springs back on release.
  const wheelEl=$('wheelControl');
  if(wheelEl){
    const angleOf=e=>{const r=wheelEl.getBoundingClientRect();
      return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2));};
    const applyWheel=()=>{wheelSteer=clamp(-wheelAngle/2.35,-1,1); // left drag (wheelAngle<0) => steer+ => angle+ => screen-left
      wheelEl.style.setProperty('--wheel-rot',(wheelAngle*180/Math.PI)+'deg');};
    wheelEl.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();
      wheelPointer=e.pointerId;wheelLastAngle=angleOf(e);
      try{wheelEl.setPointerCapture(e.pointerId);}catch(err){}});
    wheelEl.addEventListener('pointermove',e=>{if(e.pointerId!==wheelPointer)return;
      e.preventDefault();e.stopPropagation();
      const a=angleOf(e);let d=a-wheelLastAngle;
      while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;
      wheelLastAngle=a;wheelAngle=clamp(wheelAngle+d,-2.35,2.35);applyWheel();});
    const endWheel=e=>{if(e.pointerId===wheelPointer)wheelPointer=null;};
    wheelEl.addEventListener('pointerup',endWheel);
    wheelEl.addEventListener('pointercancel',endWheel);
    wheelEl.addEventListener('contextmenu',e=>e.preventDefault());
  }
  // v76 yoke: drag left/right to bank/turn, pull (down) to climb,
  // push (up) to descend; springs back to centre on release.
  const yokeEl=$('yokeControl');
  if(yokeEl){
    let yokePointer=null,yokeStart=null;
    const setYoke=(dx,dy)=>{
      wheelSteer=clamp(-dx/58,-1,1); // drag left = turn left
      yokePitch=clamp(dy/52,-1,1);   // pull down = climb
      const grip=$('yokeGrip');
      if(grip)grip.style.transform=`translate(calc(-50% + ${clamp(dx,-34,34)}px),${clamp(dy,-22,26)}px) rotate(${clamp(dx,-40,40)*.55}deg)`;
    };
    yokeEl.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();
      yokePointer=e.pointerId;yokeStart={x:e.clientX,y:e.clientY};
      try{yokeEl.setPointerCapture(e.pointerId);}catch(err){}});
    yokeEl.addEventListener('pointermove',e=>{if(e.pointerId!==yokePointer||!yokeStart)return;
      e.preventDefault();setYoke(e.clientX-yokeStart.x,e.clientY-yokeStart.y);});
    const endYoke=e=>{if(e.pointerId!==yokePointer)return;yokePointer=null;yokeStart=null;
      wheelSteer=0;yokePitch=0;const grip=$('yokeGrip');if(grip)grip.style.transform='translate(-50%,0)';};
    yokeEl.addEventListener('pointerup',endYoke);
    yokeEl.addEventListener('pointercancel',endYoke);
    yokeEl.addEventListener('contextmenu',e=>e.preventDefault());
  }
}
let callCarCd=0;
function callOwnCar(){
  if(!started||player.dead||!ownCar)return;
  const now=performance.now()/1000;
  if(now<callCarCd){message('自分のスポーツカーは手配中…',1.2);return;}
  if(player.mode==='drive'&&player.car===ownCar){message('自分のスポーツカーに乗ってるよ',1.4);return;}
  if(player.mode==='train'||player.station){message('電車を降りてから呼んで',1.8);return;}
  if(player.mode==='boat'){message('船を降りてから呼んで',1.8);return;}
  callCarCd=now+6;
  const base=player.insideHome?home.entrance:player.insideShop>=0?shops[player.insideShop].returnPos:player.pos;
  // nearest road lane beside the player, facing along the road
  const roadX=ROADS.reduce((p,r)=>Math.abs(r-base.x)<Math.abs(p-base.x)?r:p,0);
  const roadZ=ROADS.reduce((p,r)=>Math.abs(r-base.z)<Math.abs(p-base.z)?r:p,0);
  let x,z,angle;
  if(Math.abs(roadX-base.x)<=Math.abs(roadZ-base.z)){x=roadX+5.2;z=clamp(base.z,-440,440);angle=0;}
  else{x=clamp(base.x,-440,440);z=roadZ-5.2;angle=Math.PI/2;}
  if(isWaterAt(x,z)&&!isBridgeAt(x,z)){x=home.parking.x;z=home.parking.z;angle=Math.PI/2;}
  ownCar.group.position.set(x,groundHeight({x,z},0,false),z);
  ownCar.angle=angle;ownCar.moveAngle=angle;ownCar.speed=0;ownCar.slip=0;
  const wasDamaged=ownCar.dead||ownCar.health<ownCar.maxHealth*.92;repairCar(ownCar);ownCar.ai=false;ownCar.occupied=false;ownCar.elevated=false; // v68: calling it repairs it
  ownCar.group.rotation.set(0,angle,0);ownCar.group.visible=true;
  message(wasDamaged?'自分のスポーツカーを修理して呼んだ':player.insideHome||player.insideShop>=0?'自分のスポーツカーを入口の近くに呼んだ':'自分のスポーツカーを呼んだ。近くの道路に停まってる',2.6);
  beep(740,.10,'sine',.06);setTimeout(()=>beep(990,.12,'sine',.055),110);
  saveProgress();
}
function startGame(){
  // Hide the start screen FIRST and never let audio/voice/save errors
  // trap the player on it: each step is isolated, and a repeat tap
  // re-hides the panel even if an earlier attempt half-failed.
  const panel=$('start');if(panel)panel.style.display='none';
  if(started)return;started=true;
  try{syncRendererSize();}catch(e){} // v75: buffer matches the real viewport at tap time
  try{initAudio();}catch(e){}
  try{const p=audioCtx?.resume();if(p&&p.catch)p.catch(()=>{});}catch(e){}
  try{pickNaviVoice();}catch(e){}
  try{message(savedProgress&&savedProgress.pos?'前回の場所からスタート。右上マップで全体マップ、メニューで家リセット':'家からスタート。玄関から外へ、駐車スペースに自分のスポーツカー。ベッド回復/セーブ、クローゼット着替え',4.2);}catch(e){}
  try{saveProgress();}catch(e){}
}
window.__startGameFn=startGame;
$('startBtn').addEventListener('pointerdown',e=>{e.preventDefault();startGame();});$('startBtn').addEventListener('touchstart',e=>{e.preventDefault();startGame();},{passive:false});
$('startBtn').addEventListener('click',startGame);
addEventListener('keydown',e=>{if(!started&&(e.code==='Enter'||e.code==='Space')){e.preventDefault();startGame();}});
{let at=0;const go=e=>{e.preventDefault();const n=performance.now();if(n-at<500)return;at=n;if(player.arrested)respawnAfterArrest();else location.reload();};$('restartBtn').addEventListener('pointerdown',go);$('restartBtn').addEventListener('touchstart',go,{passive:false});$('restartBtn').addEventListener('click',go);}
addEventListener('resize',syncRendererSize);
addEventListener('orientationchange',()=>setTimeout(syncRendererSize,60));
if(window.visualViewport)visualViewport.addEventListener('resize',syncRendererSize);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started)saveProgress();else if(started)audioCtx?.resume();});
addEventListener('pagehide',()=>{if(started)saveProgress();});
addEventListener('beforeunload',()=>{if(started)saveProgress();});

// Updates
function angleLerp(a,b,t){let d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return a+d*clamp(t,0,1);}
function angleDiff(a,b){let d=a-b;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d;}
function cameraCollide(pos,target){
  if(player.insideShop>=0){const shop=shops[player.insideShop],c=shop.interior,b=shop.bounds;
    pos.x=clamp(pos.x,c.x-b.hx+1.2,c.x+b.hx-1.2);pos.z=clamp(pos.z,c.z-b.hz+1.2,c.z+b.hz-1.2);
    pos.y=clamp(pos.y,.6,Math.max(5.45,(b.height||6)-.7));return pos;}
  if(player.insideHome){const c=home.interior;pos.x=clamp(pos.x,c.x-11.0,c.x+8.7);pos.z=clamp(pos.z,c.z-6.7,c.z+6.7);pos.y=clamp(pos.y,c.y+.55,c.y+2.85);return pos;}
  for(let k=0;k<3;k++)for(const c of colliders){
    if(pos.x>c.minX-.4&&pos.x<c.maxX+.4&&pos.z>c.minZ-.4&&pos.z<c.maxZ+.4&&pos.y<28){
      pos.lerp(target,.38);pos.y+=.7;
    }
  }
  pos.y=Math.max(pos.y,.55);return pos;
}
function updatePlayer(dt,now){
  if(wheelPointer===null&&(wheelAngle!==0)){
    wheelAngle=lerp(wheelAngle,0,1-Math.exp(-9*dt));
    if(Math.abs(wheelAngle)<.002)wheelAngle=0;
    wheelSteer=clamp(-wheelAngle/2.35,-1,1);
    const wheelEl=$('wheelControl');
    if(wheelEl)wheelEl.style.setProperty('--wheel-rot',(wheelAngle*180/Math.PI)+'deg');
  }
  if(player.mode!=='train'){player.cabRoll=lerp(player.cabRoll||0,0,1-Math.exp(-4*dt));player.cabPitch=lerp(player.cabPitch||0,0,1-Math.exp(-4*dt));} // v84
  player.punchT=Math.max(0,(player.punchT||0)-dt*3.4);player.swingT=Math.max(0,(player.swingT||0)-dt*3.0);if(!firing)player.triggerLatched=false;
  player.punchAge=(player.punchAge??9)+dt;
  if(player.combo>0){player.comboTimer-=dt;if(player.comboTimer<=0){player.combo=0;const el=$('combo');if(el)el.style.opacity=0;}}
  if(player.carjack){updateCarjack(dt,now);return;}
  if(parkRide){updateParkRide(dt,now);return;} // v69 theme park ride
  if(player.reloading>0){player.reloading-=dt;if(player.reloading<=0)finishReload();}
  if(firing)shoot(now);
  if(!lookPointer&&document.pointerLockElement!==renderer.domElement){
    player.yaw+=lookVel.x;player.pitch=clamp(player.pitch+lookVel.y,-1.2,1.2);
    lookVel.x*=Math.pow(.001,dt);lookVel.y*=Math.pow(.001,dt);
  }
  const inputX=clamp(joy.x+((keys.KeyD?1:0)-(keys.KeyA?1:0)),-1,1);
  const inputY=clamp(joy.y+((keys.KeyS?1:0)-(keys.KeyW?1:0)),-1,1);
  if(telescope){ // v83: stick/keys pan the scope; body stays at the deck
    const pan=.85/Math.max(1,telescope.zoom*.55);
    player.yaw-=inputX*pan*dt;
    player.pitch=clamp(player.pitch-inputY*pan*.72*dt,-1.0,.55);
    player.vel.set(0,0,0);player.moveAmount=0;player.runAmount=0;firing=false;
    playerAvatar.visible=false;gun.visible=false;fist.visible=false;cockpit.visible=false;
    if(playerRig.handGun)playerRig.handGun.visible=false;
    camera.position.copy(telescope.pos);cameraPos.copy(camera.position);
    const targetFov=72/telescope.zoom;
    if(Math.abs(camera.fov-targetFov)>.02){camera.fov=lerp(camera.fov,targetFov,1-Math.exp(-7*dt));camera.updateProjectionMatrix();}
    camera.rotation.order='YXZ';camera.rotation.set(player.pitch,player.yaw,0);
    updateScopeLabel(false);
    if(engineGain)engineGain.gain.value=0;
    if(skidGain)skidGain.gain.value=0;
    return;
  }
  if(player.mode==='train'&&player.train){
    const train=player.train,line=train.line;
    const run=keys.ShiftLeft||keys.ShiftRight||runHeld;
    const localSpeed=run?2.45:1.45;
    if(player.trainSeated&&Math.hypot(inputX,inputY)>.82&&!firing)toggleTrainSeat();
    // v72: stick is camera-relative like walking (was fixed to the train
    // axis, so looking sideways made up/left move the wrong way).
    let trainMoveX=0,trainMoveZ=0;
    if(player.trainCab){ // v80 seated at the mascon: stick cannot walk you into the desk
      player.trainOffset=train.dir*38.0;player.trainLateral=train.dir*.55;
    }
    if(!player.trainSeated&&!player.trainCab){
      const fwdX=-Math.sin(player.yaw),fwdZ=-Math.cos(player.yaw),rgtX=Math.cos(player.yaw),rgtZ=-Math.sin(player.yaw);
      let mx=fwdX*-inputY+rgtX*inputX,mz=fwdZ*-inputY+rgtZ*inputX;
      const ml=Math.hypot(mx,mz);if(ml>1){mx/=ml;mz/=ml;}
      trainMoveX=mx;trainMoveZ=mz;
      const pt0=pointAtDistance(line,train.s+player.trainOffset);
      player.trainOffset=clamp(player.trainOffset+(mx*pt0.tx+mz*pt0.tz)*localSpeed*dt,-39.3,39.3); // v79 through all 4 cars to the cab
      // Aisle only while standing: bench seats (and the people on them)
      // are not walk-through; sitting uses the seat toggle.
      const latLim=Math.abs(player.trainOffset-train.dir*36.5)<5.5?1.02:.60; // cab is wider than the aisle
      player.trainLateral=clamp(player.trainLateral+(mx*pt0.nx+mz*pt0.nz)*localSpeed*dt,-latLim,latLim);
      // Slide around standing passengers instead of passing through them.
      if(train.passengers)for(const v of train.passengers){
        if(v.dead||!v.trainSeat||v.seated)continue;
        const pOff=train.dir*(30.6-v.trainSeat.car*20.4+v.trainSeat.lz),pLat=train.dir*v.trainSeat.lx;
        const dx=player.trainOffset-pOff,dz=player.trainLateral-pLat,d2=dx*dx+dz*dz;
        if(d2<.20&&d2>.0001){const d=Math.sqrt(d2);player.trainOffset=pOff+dx/d*.45;player.trainLateral=clamp(pLat+dz/d*.45,-.60,.60);}
      }
    }
    const moving=player.trainSeated?0:Math.hypot(inputX,inputY);
    player.moveAmount=lerp(player.moveAmount,moving*(run?.62:.34),1-Math.exp(-8*dt));
    player.runAmount=lerp(player.runAmount,run&&moving>.12?.42:0,1-Math.exp(-5*dt));
    if(moving>.12)bob+=dt*Math.PI*gaitCadence(localSpeed*moving,player.runAmount)*clamp(moving,.45,1);
    const pt=pointAtDistance(line,train.s+player.trainOffset);
    const trackLateral=train.dir>0?2.25:-2.25;
    const sway=Math.sin(now*2.1+train.sway)*.018*clamp(train.speed/18,0,1);
    player.pos.set(
      pt.x+pt.nx*(trackLateral+player.trainLateral),
      line.y+1.05+sway,
      pt.z+pt.nz*(trackLateral+player.trainLateral)
    );
    player.elevated=line.type!=='subway';player.onGround=true;player.vel.set(0,0,0);
    player.faceAngle=player.trainSeated?pt.angle-player.trainSeatSide*Math.PI/2:(Math.hypot(trainMoveX,trainMoveZ)>.12?Math.atan2(trainMoveX,trainMoveZ):player.yaw+Math.PI); // v72 avatar faces the way it walks
    playerAvatar.visible=player.view!=='first'; // v80 third/far are exterior views
    playerAvatar.position.set(player.pos.x,player.pos.y-(player.trainSeated?.14:0),player.pos.z);
    playerAvatar.rotation.set(0,player.faceAngle,Math.sin(now*1.7+train.sway)*.008*clamp(train.speed/16,0,1));
    poseHuman(playerRig,{phase:bob,speed:player.moveAmount,actualSpeed:localSpeed*moving,moving:clamp(player.moveAmount*2.2,0,1),run:player.runAmount,dt,aim:firing?1:.08,idle:now,seated:player.trainSeated?1:0,punchPhase:player.punchAge/player.punchDur,punchSide:player.punchSide,punchGuardFloor:player.punchGuardFloor*(1-clamp(player.punchAge/player.punchDur,0,1))});
    updateWeaponVisibility();
    if(fist.visible)poseFirstPersonFist();
    if(player.trainCab&&player.view==='first'){
      // v82 driver-seat eye: seated IN the seat (offset 38.45, in front
      // of the backrest at 38.32), ~1.6m from the wide windshield.
      // v84: gaze aims at a look-ahead point on the curve and settles
      // gently, with body sway / cant roll / accel pitch, so curves
      // sweep instead of snapping (曲がる時に画面おかしくなる).
      const eyePt=pointAtDistance(line,train.s+train.dir*38.45);
      const speedF=clamp(train.speed/16,0,1);
      const swayLat=Math.sin(now*2.35+train.sway)*.014*speedF; // v85 half sway
      camera.position.set(
        eyePt.x+eyePt.nx*(trackLateral+train.dir*.58+swayLat),
        line.y+2.62+Math.sin(now*3.2+train.sway)*.009*speedF,
        eyePt.z+eyePt.nz*(trackLateral+train.dir*.58+swayLat));
      cameraPos.copy(camera.position);
      const aheadPt=pointAtDistance(line,train.s+train.dir*(38.45+16+train.speed*1.3));
      let curveDiff=aheadPt.angle-eyePt.angle;while(curveDiff>Math.PI)curveDiff-=Math.PI*2;while(curveDiff<-Math.PI)curveDiff+=Math.PI*2;
      player.cabRoll=lerp(player.cabRoll||0,
        clamp(curveDiff*train.dir*speedF*.7,-.028,.028)+Math.sin(now*1.9+train.sway)*.003*speedF,
        1-Math.exp(-3*dt));
      player.cabPitch=lerp(player.cabPitch||0,clamp(-train.accel*.008,-.012,.012),1-Math.exp(-3.5*dt));
      // v85 front-locked cab view (「見えにくい」「ブレーキかけたら
      // 視点バグる」): the gaze can only stray a little from straight
      // ahead through the windshield and always settles back, even
      // while a finger is still on the screen / brake button. The old
      // code only settled when no look-pointer was active, so a held
      // touch left the view facing the cabin wall / backwards.
      lookVel.x=lookVel.y=0;
      const cabLat=trackLateral+train.dir*.58; // aim along our own track, not at the centreline
      const dx=aheadPt.x+aheadPt.nx*cabLat-camera.position.x,dz=aheadPt.z+aheadPt.nz*cabLat-camera.position.z;
      const fwdYaw=Math.atan2(-dx,-dz);
      if(!lookPointer){
        player.yaw=angleLerp(player.yaw,fwdYaw,1-Math.exp(-(3.2+train.speed*.10)*dt));
        player.pitch=lerp(player.pitch,-.01,1-Math.exp(-3.2*dt));
      }
      player.yaw=fwdYaw+clamp(angleDiff(player.yaw,fwdYaw),-.34,.34);
      player.pitch=clamp(player.pitch,-.20,.14);
    }else if(player.trainCab&&(player.view==='third'||player.view==='far')){
      // v80 exterior: whole 4-car train in frame from the side/rear.
      const farView=player.view==='far';
      const back=pointAtDistance(line,train.s-train.dir*(farView?84:50));
      const desired=new THREE.Vector3(
        back.x+back.nx*(trackLateral+(farView?130:95)),
        line.y+(farView?60:40),
        back.z+back.nz*(trackLateral+(farView?130:95)));
      cameraPos.lerp(desired,1-Math.exp(-3.2*dt));camera.position.copy(cameraPos); // v84 smoother exterior chase
      if(!lookPointer){ // aim at the train centre so both ends stay in frame
        const centre=pointAtDistance(line,train.s);
        const dx=centre.x-camera.position.x,dz=centre.z-camera.position.z;
        player.yaw=angleLerp(player.yaw,Math.atan2(-dx,-dz),1-Math.exp(-4*dt));
        player.pitch=lerp(player.pitch,-Math.atan2(camera.position.y-(line.y+2),Math.hypot(dx,dz)),1-Math.exp(-4*dt));
      }
    }else if(player.view==='first'){
      camera.position.set(player.pos.x,player.pos.y+(player.trainSeated?1.18:1.62)+Math.cos(bob*2)*.014*player.moveAmount,player.pos.z);
      cameraPos.copy(camera.position);
    }else if(player.view==='far'){
      // Exterior chase view; third-person stays inside the carriage.
      const back=pointAtDistance(line,train.s+player.trainOffset-train.dir*24);
      const desired=new THREE.Vector3(back.x+back.nx*(trackLateral+13),line.y+8.5,back.z+back.nz*(trackLateral+13));
      cameraPos.lerp(desired,1-Math.exp(-5*dt));camera.position.copy(cameraPos);
      if(!lookPointer){
        const targetYaw=Math.atan2(-(player.pos.x-camera.position.x),-(player.pos.z-camera.position.z));
        player.yaw=angleLerp(player.yaw,targetYaw,1-Math.exp(-4*dt));
        player.pitch=lerp(player.pitch,-.18,dt*3);
      }
    }else{
      const backOffset=player.trainOffset-Math.sin(player.faceAngle)*0; // camera follows avatar heading below
      const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
      const desired=player.pos.clone().addScaledVector(f,-3.1);desired.y+=1.78;
      // Keep the third-person camera inside the carriage envelope.
      const relS=(desired.x-pt.x)*pt.tx+(desired.z-pt.z)*pt.tz;
      const relN=(desired.x-pt.x)*pt.nx+(desired.z-pt.z)*pt.nz;
      const clampedS=clamp(relS,-4.2,4.2),clampedN=clamp(relN,trackLateral-1.18,trackLateral+1.18);
      desired.set(pt.x+pt.tx*clampedS+pt.nx*clampedN,desired.y,pt.z+pt.tz*clampedS+pt.nz*clampedN);
      cameraPos.lerp(desired,1-Math.exp(-12*dt));camera.position.copy(cameraPos);
    }
    if(engineGain)engineGain.gain.value=0;
    if(skidGain)skidGain.gain.value=0;
  }else if(player.mode==='bus'&&player.bus){
    const car=player.bus;
    if(player.busSeated&&Math.hypot(inputX,inputY)>.82&&!firing)toggleBusSeat();
    let busMoveX=0,busMoveZ=0;
    if(!player.busSeated){ // v72 camera-relative, same fix as the train
      const fwdX=-Math.sin(player.yaw),fwdZ=-Math.cos(player.yaw),rgtX=Math.cos(player.yaw),rgtZ=-Math.sin(player.yaw);
      let mx=fwdX*-inputY+rgtX*inputX,mz=fwdZ*-inputY+rgtZ*inputX;
      const ml=Math.hypot(mx,mz);if(ml>1){mx/=ml;mz/=ml;}
      busMoveX=mx;busMoveZ=mz;
      const bfx=Math.sin(car.angle),bfz=Math.cos(car.angle),brx=Math.cos(car.angle),brz=-Math.sin(car.angle);
      player.busLocalZ=clamp(player.busLocalZ+(mx*bfx+mz*bfz)*1.35*dt,-3.55,3.35);
      player.busLocalX=clamp(player.busLocalX+(mx*brx+mz*brz)*1.35*dt,-.60,.60);
    }
    const moving=player.busSeated?0:Math.hypot(inputX,inputY);
    player.moveAmount=lerp(player.moveAmount,moving*.34,1-Math.exp(-8*dt));
    player.runAmount=lerp(player.runAmount,0,1-Math.exp(-5*dt));
    if(moving>.12)bob+=dt*Math.PI*gaitCadence(1.35*moving,0)*clamp(moving,.45,1);
    const fx=Math.sin(car.angle),fz=Math.cos(car.angle);
    const rx=Math.cos(car.angle),rz=-Math.sin(car.angle);
    const swayB=Math.sin(now*2.4)*.006*clamp(Math.abs(car.speed)/12,0,1);
    player.pos.set(
      car.group.position.x+rx*player.busLocalX+fx*player.busLocalZ,
      car.group.position.y+.72+car.bodyGroup.position.y+swayB,
      car.group.position.z+rz*player.busLocalX+fz*player.busLocalZ
    );
    player.elevated=false;player.onGround=true;player.vel.set(0,0,0);
    player.faceAngle=player.busSeated?car.angle:(Math.hypot(busMoveX,busMoveZ)>.12?Math.atan2(busMoveX,busMoveZ):player.yaw+Math.PI);
    playerAvatar.visible=player.view!=='first';
    playerAvatar.position.set(player.pos.x,player.pos.y-(player.busSeated?.17:0),player.pos.z);
    playerAvatar.rotation.set(0,player.faceAngle,car.bodyGroup.rotation.z);
    poseHuman(playerRig,{phase:bob,speed:player.moveAmount,actualSpeed:1.35*moving,moving:clamp(player.moveAmount*2.2,0,1),run:0,dt,aim:firing?1:.08,idle:now,seated:player.busSeated?1:0,punchPhase:player.punchAge/player.punchDur,punchSide:player.punchSide,punchGuardFloor:player.punchGuardFloor*(1-clamp(player.punchAge/player.punchDur,0,1))});
    updateWeaponVisibility();
    if(fist.visible)poseFirstPersonFist();
    if(player.view==='first'){
      camera.position.set(player.pos.x,player.pos.y+(player.busSeated?1.22:1.58),player.pos.z);
      cameraPos.copy(camera.position);
    }else if(player.view==='far'){
      const desired=new THREE.Vector3(car.group.position.x-fx*15,car.group.position.y+7.5,car.group.position.z-fz*15);
      cameraPos.lerp(desired,1-Math.exp(-5*dt));camera.position.copy(cameraPos);
      if(!lookPointer){
        const targetYaw=Math.atan2(-(player.pos.x-camera.position.x),-(player.pos.z-camera.position.z));
        player.yaw=angleLerp(player.yaw,targetYaw,1-Math.exp(-4*dt));
        player.pitch=lerp(player.pitch,-.18,dt*3);
      }
    }else{
      const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
      const desired=player.pos.clone().addScaledVector(f,-2.6);desired.y+=1.72;
      // keep the camera inside the bus body
      const relX=(desired.x-car.group.position.x)*rx+(desired.z-car.group.position.z)*rz;
      const relZ=(desired.x-car.group.position.x)*fx+(desired.z-car.group.position.z)*fz;
      const cx=clamp(relX,-1.0,1.0),cz=clamp(relZ,-4.0,4.0);
      desired.set(car.group.position.x+rx*cx+fx*cz,desired.y,car.group.position.z+rz*cx+fz*cz);
      cameraPos.lerp(desired,1-Math.exp(-12*dt));camera.position.copy(cameraPos);
    }
    if(engineGain)engineGain.gain.value=0;
    if(skidGain)skidGain.gain.value=0;
  }else if(player.mode==='walk'){
    const wantRun=keys.ShiftLeft||keys.ShiftRight||runHeld;
    const run=wantRun&&player.stamina>2;
    player.stamina=clamp(player.stamina+(run&&player.vel.length()>2.75?-8*dt:9*dt),0,100);
    if(wantRun&&!run&&Math.random()<dt*.8)message('疲れた。少し歩いて回復',1.2);
    const swimming=player.insideShop<0&&!player.insideHome&&!player.station&&isWaterAt(player.pos.x,player.pos.z)&&!isBridgeAt(player.pos.x,player.pos.z)&&!isPierAt(player.pos.x,player.pos.z);
    player.swimming=swimming;
    const speed=swimming?(run?3.55:2.55):(run?5.45:2.2); // v76 real swimming pace
    const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
    const r=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));
    const move=new THREE.Vector3().addScaledVector(f,-inputY).addScaledVector(r,inputX);
    if(move.lengthSq()>1)move.normalize();
    const moving=move.length();
    const dirFactor=inputY>.25?.72:Math.abs(inputX)>.55&&Math.abs(inputY)<.35?.88:1;
    const desiredVel=move.clone().multiplyScalar(speed*dirFactor);
    const reversing=moving>.05&&player.vel.lengthSq()>.4&&player.vel.dot(desiredVel)<0;
    const wetGrip=(worldState.rainAmount>.35||worldState.wetness>.55)&&player.insideShop<0?.90:1;
    const accel=(reversing?12:moving>.05?(run?5.4:8.6):11.5)*wetGrip; // v67 snappier start/stop/reverse // run builds up; stopping/reversing stays planted
    const prevVelX=player.vel.x,prevVelZ=player.vel.z;
    player.vel.lerp(desiredVel,1-Math.exp(-accel*dt));
    const faceDirX=Math.sin(player.faceAngle),faceDirZ=Math.cos(player.faceAngle);
    const accelNow=clamp(((player.vel.x-prevVelX)*faceDirX+(player.vel.z-prevVelZ)*faceDirZ)/Math.max(dt,.001)/5.5,-1,1);
    player.accelLean=lerp(player.accelLean||0,player.vel.length()>.25?accelNow:0,1-Math.exp(-6*dt));
    if(player.vel.lengthSq()<.002&&moving<.05)player.vel.set(0,0,0);
    // Punch step-in: body weight travels forward with the strike beat
    // (phase .30-.50), then plants. Distance was set in meleeAttack.
    if(player.punchStepDist>0&&player.punchAge<player.punchDur){
      const ph=player.punchAge/player.punchDur;
      if(ph>=.30&&ph<.52){
        const stepSpeed=player.punchStepDist/(player.punchDur*.22);
        player.pos.x+=player.punchStepX*stepSpeed*dt;
        player.pos.z+=player.punchStepZ*stepSpeed*dt;
      }
    }
    player.moveAmount=clamp(player.vel.length()/5.6,0,1);
    const targetRun=clamp((player.vel.length()-2.55)/2.55,0,1);
    player.runAmount=lerp(player.runAmount,targetRun,1-Math.exp(-4.6*dt));
    player.pos.addScaledVector(player.vel,dt);
    if(player.vel.length()>.35){
      const targetFace=firing?Math.atan2(f.x,f.z):Math.atan2(player.vel.x,player.vel.z);
      const beforeFace=player.faceAngle;
      player.faceAngle=angleLerp(player.faceAngle,targetFace,1-Math.exp(-lerp(13,8,player.runAmount)*dt));
      let faceDelta=player.faceAngle-beforeFace;
      while(faceDelta>Math.PI)faceDelta-=Math.PI*2;while(faceDelta<-Math.PI)faceDelta+=Math.PI*2;
      const desiredLean=clamp(-faceDelta/Math.max(dt,.001)*.028,-.14,.14)*clamp(player.vel.length()/4.5,0,1);
      player.turnLean=lerp(player.turnLean,desiredLean,1-Math.exp(-7*dt));
      const prevBob=bob;
      const cadence=gaitCadence(player.vel.length(),player.runAmount);
      bob+=dt*Math.PI*cadence;stepPhase=bob;
      // Foot contacts occur near phase PI/2 + n*PI; alternate feet/pitch.
      const prevContact=Math.floor((prevBob-Math.PI/2)/Math.PI),nextContact=Math.floor((bob-Math.PI/2)/Math.PI);
      if(nextContact>prevContact&&player.onGround){
        player.stepSide*=-1;
        const wet=(worldState.rainAmount>.35||worldState.wetness>.38)&&player.insideShop<0&&!player.station;
        const vol=lerp(.032,.076,player.runAmount),freq=(wet?900:lerp(430,610,player.runAmount))+(player.stepSide>0?24:-18);
        noiseBurst(wet?.075:.052,vol,freq);beep(lerp(74,96,player.runAmount)+(player.stepSide>0?3:-3),.042,'sine',.013,-16);
        if(player.insideShop<0&&!player.station){if(wet&&player.runAmount>.35)puff(new THREE.Vector3(player.pos.x,player.pos.y+.05,player.pos.z),0xcfe6f2,2,.85);else if(!wet&&player.runAmount>.55)puff(new THREE.Vector3(player.pos.x,player.pos.y+.06,player.pos.z),0xb8b0a0,2,.7);}
      }
    }else{bob=lerp(bob,Math.round(bob/Math.PI)*Math.PI,dt*7);player.turnLean=lerp(player.turnLean,0,1-Math.exp(-7*dt));}
    const gy=player.insideShop>=0?shopFloorY(shops[player.insideShop],player.pos,player.pos.y):player.insideHome?home.interior.y:swimming?-.62:groundHeight(player.pos,player.pos.y,player.elevated);
    if(swimming){
      player.swimPhase=(player.swimPhase||0)+dt*(2.2+player.vel.length()*1.15);
      if(player.vel.length()>0.6){
        if(Math.random()<dt*8){ripple(player.pos.x,-.34,player.pos.z);puff(new THREE.Vector3(player.pos.x,-.25,player.pos.z),0xd7e8f2,2,1.0);}
        // hand-entry splash each stroke, tied to the outdoor slider
        const stroke=Math.floor(player.swimPhase/Math.PI);
        if(stroke!==player.swimStroke){player.swimStroke=stroke;
          noiseBurst(.16,.030*outdoorVol+ .006,760+Math.random()*240);}
      }
      if(!player.wasSwimming){message('泳いでる。岸に近づくと上がれる',2.2);noiseBurst(.25,.05*outdoorVol+.01,620);}
    }else if(player.wasSwimming&&player.insideShop<0&&!player.insideHome){
      message('岸に上がった',1.6);noiseBurst(.2,.04*outdoorVol+.008,540);
    }
    player.wasSwimming=swimming;
    if(player.pos.y>gy+.02||!player.onGround){
      player.vy-=18*dt;player.pos.y+=player.vy*dt;
      if(player.pos.y<=gy){const impact=-player.vy;player.pos.y=gy;player.landDip=clamp(impact/22,0,.32);player.vy=0;player.onGround=true;player.elevated=gy>4;noiseBurst(.07,.06,420);
        if(impact>11&&!swimming){const dmg=clamp((impact-11)*1.1,1,18);damagePlayer(dmg,'高いところから落ちた。');message('着地した（少しダメージ）',1.8);}}
    }else{player.pos.y=gy;player.onGround=true;player.elevated=gy>4;}
    if(player.insideShop>=0){
      const shop=shops[player.insideShop],c=shop.interior,b=shop.bounds;
      player.pos.x=clamp(player.pos.x,c.x-b.hx+.35,c.x+b.hx-.35);
      player.pos.z=clamp(player.pos.z,c.z-b.hz+.35,c.z+b.hz-.35);
      if(shop.mall&&player.pos.y>2.6){
        const lx=player.pos.x-c.x,lz=player.pos.z-c.z;
        const onEscalator=lx>=6.8&&lx<=20.2&&Math.abs(Math.abs(lz)-2.6)<1.55;
        const onBridge=lz>4.4&&lz<10&&Math.abs(lx)<19;
        const balcony=Math.abs(lx)>19||Math.abs(lz)>11;
        if(!onEscalator&&!onBridge&&!balcony){
          // atrium railing: push back to the nearest balcony/bridge edge
          const options=[
            {d:Math.abs(lx+19),x:c.x-19.4,z:player.pos.z},{d:Math.abs(lx-19),x:c.x+19.4,z:player.pos.z},
            {d:Math.abs(lz+11),x:player.pos.x,z:c.z-11.4},{d:Math.abs(lz-11),x:player.pos.x,z:c.z+11.4},
            {d:Math.abs(lz-7.2),x:player.pos.x,z:c.z+7.2}];
          options.sort((a,b2)=>a.d-b2.d);player.pos.x=options[0].x;player.pos.z=options[0].z;
        }
      }else if(shop.landmark){
        const lx=player.pos.x-c.x,lz=player.pos.z-c.z,r=.24;
        for(const bl of shop.blockers||[]){
          if(player.pos.y<bl.y0-.6||player.pos.y>=bl.y1)continue;
          if(lx>bl.x1-r&&lx<bl.x2+r&&lz>bl.z1-r&&lz<bl.z2+r){
            const pushes=[
              {d:Math.abs(lx-(bl.x1-r)),x:c.x+bl.x1-r,z:player.pos.z},
              {d:Math.abs(lx-(bl.x2+r)),x:c.x+bl.x2+r,z:player.pos.z},
              {d:Math.abs(lz-(bl.z1-r)),x:player.pos.x,z:c.z+bl.z1-r},
              {d:Math.abs(lz-(bl.z2+r)),x:player.pos.x,z:c.z+bl.z2+r}];
            pushes.sort((a,b2)=>a.d-b2.d);player.pos.x=pushes[0].x;player.pos.z=pushes[0].z;
          }
        }
      }else if(!shop.mall&&Math.abs(player.pos.x-c.x)<5.4&&player.pos.z>c.z+5.35&&player.pos.z<c.z+7.4)player.pos.z=c.z+5.35;
    }else if(player.insideHome){
      const c=home.interior;
      // Walking into the entrance door leaves the home (no button required).
      if(player.pos.x>c.x+8.35&&player.pos.z>c.z+3.45&&player.pos.z<c.z+5.15){
        player.insideHome=false;player.vel.set(0,0,0);player.pos.copy(home.entrance);player.pos.y=0;
        player.yaw=-Math.PI/2;player.faceAngle=Math.PI/2;message('家を出た。駐車スペースは南側',2.4);beep(300,.07,'sine',.05);saveProgress();
      }
      player.pos.x=clamp(player.pos.x,c.x-11.05,c.x+8.75);
      player.pos.z=clamp(player.pos.z,c.z-6.75,c.z+6.75);
      // simple partition/furniture blockers (relative AABBs, door gaps preserved)
      const blockers=[
        [-1.45,-.95,-7.2,-2.0],[-9.2,-1.2,-2.15,-1.65], // western room walls
        [2.15,2.65,-7.2,-2.6],[2.4,9.2,-2.15,-1.65],     // wash/bath walls
        [2.15,2.65,3.8,7.2],[3.2,9.2,5.95,7.2],          // kitchen wall/counter
        [-5.9,-1.7,4.45,6.0],[-5.7,-1.9,-1.25,-.25],     // sofa / TV stand
        [-8.85,-6.45,-6.95,-3.35],[-6.75,-3.65,-2.75,-1.95], // bed / closet
        [6.15,8.95,-4.45,-2.65],[7.9,9.0,5.9,7.0],       // bath / fridge
        [8.05,9.0,.2,2.9],                                // shoe storage
      ];
      for(const [minX,maxX,minZ,maxZ] of blockers){
        const lx=player.pos.x-c.x,lz=player.pos.z-c.z,r=.24;
        if(lx>minX-r&&lx<maxX+r&&lz>minZ-r&&lz<maxZ+r){
          const pushes=[
            {d:Math.abs(lx-(minX-r)),x:c.x+minX-r,z:player.pos.z},
            {d:Math.abs(lx-(maxX+r)),x:c.x+maxX+r,z:player.pos.z},
            {d:Math.abs(lz-(minZ-r)),x:player.pos.x,z:c.z+minZ-r},
            {d:Math.abs(lz-(maxZ+r)),x:player.pos.x,z:c.z+maxZ+r}];
          pushes.sort((a,b2)=>a.d-b2.d);player.pos.x=pushes[0].x;player.pos.z=pushes[0].z;
        }
      }
    }else{
      if(player.station){
        const st=player.station,{along,across}=stationLocal(st,player.pos);
        if(st.line.type==='subway'&&Math.abs(along)<=34){
          // tunnel walls: keep the player inside the station box
          const lim=8.4;
          if(Math.abs(across)>lim){const d=(Math.abs(across)-lim)*Math.sign(across);
            player.pos.x-=st.nx*d;player.pos.z-=st.nz*d;}
        }else if(player.pos.y<st.platformY-2.5&&(Math.abs(across)>9.2||Math.abs(along)>33)){
          // Jumped off the platform / deck: leave station mode mid-fall and
          // land on the street where you jumped (light fall damage).
          player.station=null;player.queuedBoard=null;$('btnEnter').textContent='乗る';
          message(`${st.name}駅ホームから飛び降りた`,2.2);
        }else if(Math.abs(along)>110){
          // Walked far along the tracks: just leave station mode in place;
          // the deck still holds you and you can walk back or jump off.
          player.station=null;player.queuedBoard=null;$('btnEnter').textContent='乗る';
        }
      }
      resolveCollisions(player.pos,.38,player.elevated&&(onExpressway(player.pos.x,player.pos.z)||onRamp(player.pos.x,player.pos.z)),true);
      for(const car of cars){
        const d=car.group.position.distanceTo(player.pos);
        if(d<1.65&&Math.abs(car.group.position.y-player.pos.y)<2){
          const away=player.pos.clone().sub(car.group.position);away.y=0;
          if(away.lengthSq()<.01)away.set(1,0,0);away.normalize();
          player.pos.addScaledVector(away,(1.65-d));
          if(Math.abs(car.speed)>8&&car.police){car.speed*=.35;message('警察車両が進路をふさいだ',1.4);}
        }
      }
    }
    // Avatar + articulated walk/run cycle
    playerAvatar.visible=player.view!=='first';
    // Standing still but looking far to the side: shuffle-turn the body toward the camera heading.
    player.turnStepAmt=lerp(player.turnStepAmt||0,0,1-Math.exp(-6*dt));
    if(player.vel.length()<.35&&!firing&&player.onGround){
      let rel=(player.yaw+Math.PI)-player.faceAngle;
      while(rel>Math.PI)rel-=Math.PI*2;while(rel<-Math.PI)rel+=Math.PI*2;
      if(Math.abs(rel)>.55){
        const step=clamp(rel,-2.1*dt,2.1*dt);player.faceAngle+=step;
        player.turnStepAmt=clamp(Math.abs(step)/Math.max(dt,.001)/1.6,0,1);
      }
    }
    player.landDip=lerp(player.landDip,0,1-Math.exp(-9*dt));
    playerAvatar.position.set(player.pos.x,player.pos.y-player.landDip*.45+(swimming?.62:0),player.pos.z);
    playerAvatar.rotation.set(swimming?1.18:0,player.faceAngle,0); // v76 horizontal swim body
    let lookYaw=(player.yaw+Math.PI)-player.faceAngle;
    while(lookYaw>Math.PI)lookYaw-=Math.PI*2;while(lookYaw<-Math.PI)lookYaw+=Math.PI*2;
    poseHuman(playerRig,{
      phase:bob,speed:clamp(player.vel.length()/5.35,0,1.12),actualSpeed:player.vel.length(),moving:clamp(player.vel.length()/1.35,0,1),
      run:player.runAmount,dt,aim:firing?1:(player.reloading>0?.42:lerp(.20,.045,player.runAmount)),handsUp:(!firing&&player.wanted>0&&player.busted>.10&&player.vel.length()<1.75)?clamp(player.busted*1.6,0,1):0,idle:now,lean:0,
      turn:player.turnLean,accel:player.accelLean||0,fatigue:clamp((38-player.stamina)/38,0,1),lookYaw:firing?0:lookYaw,lookPitch:firing?0:clamp(-player.pitch*.55,-.4,.4),
      air:player.onGround?0:clamp(Math.abs(player.pos.y-(player.insideShop>=0?shopFloorY(shops[player.insideShop],player.pos,player.pos.y):player.insideHome?home.interior.y:groundHeight(player.pos,player.pos.y,player.elevated)))/2.2,0,1),turnStep:player.turnStepAmt||0,land:clamp(player.landDip*3.4,0,1),punchPhase:player.punchAge/player.punchDur,punchSide:player.punchSide,punchGuardFloor:player.punchGuardFloor*(1-clamp(player.punchAge/player.punchDur,0,1))
    });
        if(swimming){ // v76 crawl stroke + flutter kick over the walk pose
      const ph=player.swimPhase||0;
      playerRig.shoulderL.rotation.x=-2.6+Math.sin(ph)*1.9;
      playerRig.shoulderR.rotation.x=-2.6+Math.sin(ph+Math.PI)*1.9;
      playerRig.elbowL.rotation.x=-.5-Math.max(0,Math.cos(ph))*.8;
      playerRig.elbowR.rotation.x=-.5-Math.max(0,Math.cos(ph+Math.PI))*.8;
      playerRig.hipL.rotation.x=Math.sin(ph*2)*.5;
      playerRig.hipR.rotation.x=Math.sin(ph*2+Math.PI)*.5;
      playerRig.kneeL.rotation.x=.25+Math.max(0,Math.sin(ph*2+1))*.5;
      playerRig.kneeR.rotation.x=.25+Math.max(0,Math.sin(ph*2+Math.PI+1))*.5;
      playerRig.neck.rotation.x=-.85;
    }
    updateWeaponVisibility();
    if(fist.visible)poseFirstPersonFist();
    if(player.view==='first'){
      camera.position.set(player.pos.x,player.pos.y+(swimming?1.05:1.68)+Math.cos(bob*2)*lerp(.007,.020,player.runAmount)*clamp(player.vel.length()/2.0,0,1),player.pos.z);
      cameraPos.copy(camera.position);
    }else{
      const dist=player.view==='far'?9.2:4.95;
      const target=player.pos.clone();target.y+=1.55;
      const shoulder=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw)).multiplyScalar(player.view==='far'?.42:.62);
      const desired=target.clone().add(shoulder).add(new THREE.Vector3(Math.sin(player.yaw)*Math.cos(player.pitch)*dist,1.08-Math.sin(player.pitch)*dist*.72,Math.cos(player.yaw)*Math.cos(player.pitch)*dist));
      cameraCollide(desired,target);
      cameraPos.lerp(desired,1-Math.exp(-lerp(12,10,player.runAmount)*dt));
      camera.position.copy(cameraPos);
    }
    if(engineGain)engineGain.gain.value=0;
    if(skidGain)skidGain.gain.value=0;
  }else if(player.mode==='bike'&&player.bike){
    const bike=player.bike;
    const pedal=bike.wrecked?0:clamp((gas||keys.KeyW?1:0)-(brake||keys.KeyS?1:0)-joy.y*1.25,-1,1); // v84 wrecked bike cannot be pedalled
    const sprint=(keys.ShiftLeft||keys.ShiftRight||runHeld)&&player.stamina>2&&pedal>0;
    player.stamina=clamp(player.stamina+(sprint&&Math.abs(player.bikeSpeed)>3?-7*dt:8*dt),0,100);
    const wet=worldState.rainAmount>.35||worldState.wetness>.55;
    const maxSpeed=(sprint?11.2:8.4)*(wet?.88:1)*clamp(.45+.55*clamp((bike.health??60)/(bike.maxHealth||60),0,1),.45,1); // v68 bent bike is heavy
    if(pedal>0)player.bikeSpeed+=pedal*(sprint?6.2:5.0)*(1-Math.max(0,player.bikeSpeed)/(maxSpeed+3.2))*dt;
    else if(pedal<0)player.bikeSpeed+=pedal*(player.bikeSpeed>.4?8.5:2.6)*dt;
    player.bikeSpeed-=player.bikeSpeed*(handbrake?.9:pedal>0?.035:.10)*dt; // coasts easily once rolling
    if(Math.abs(player.bikeSpeed)<.035&&pedal===0)player.bikeSpeed=0;
    player.bikeSpeed=clamp(player.bikeSpeed,-1.4,bike.wrecked?Math.abs(player.bikeSpeed):maxSpeed);
    if(bike.wrecked){player.bikeSpeed=lerp(player.bikeSpeed,0,1-Math.exp(-2.4*dt));if(Math.abs(player.bikeSpeed)<.05)player.bikeSpeed=0;} // v84 rolls to a stop
    const steerTarget=clamp(((steerLeft?1:0)-(steerRight?1:0))-inputX,-1,1);player.bikeSteer=lerp(player.bikeSteer||0,steerTarget,1-Math.exp(-13*dt));const steer=player.bikeSteer;
    if(Math.abs(player.bikeSpeed)>.25)
      player.bikeAngle+=steer*dt*clamp(Math.abs(player.bikeSpeed)/3.2,.55,1.75)*Math.sign(player.bikeSpeed)*(wet?.88:1);
    player.bikeLean=lerp(player.bikeLean,-steer*clamp(Math.abs(player.bikeSpeed)/9,0,1)*.20+Math.sin(now*2.2)*.008*clamp(Math.abs(player.bikeSpeed)/5,0,1),1-Math.exp(-7*dt));
    const forward=new THREE.Vector3(Math.sin(player.bikeAngle),0,Math.cos(player.bikeAngle));
    const before=player.pos.clone();
    player.pos.addScaledVector(forward,player.bikeSpeed*dt);
    const gy=groundHeight(player.pos,player.pos.y,false);
    player.pos.y=lerp(player.pos.y,gy,1-Math.pow(.001,dt));player.elevated=gy>4;player.onGround=true;
    resolveCollisions(player.pos,.40,false);
    if(before.distanceTo(player.pos)<Math.abs(player.bikeSpeed)*dt*.25&&Math.abs(player.bikeSpeed)>5){
      damagePlayer(Math.abs(player.bikeSpeed)*.55,'自転車でぶつかった。');noiseBurst(.18,.2,620);shake=Math.min(1,shake+.35);damageBike(bike,Math.abs(player.bikeSpeed)*1.8,player.pos.clone().add(new THREE.Vector3(0,.5,0)),'crash');player.bikeSpeed*=.25; // v68
    }
    for(const car of cars){
      const d=car.group.position.distanceTo(player.pos);
      if(d<2.15&&Math.abs(car.group.position.y-player.pos.y)<2){
        const away=player.pos.clone().sub(car.group.position);away.y=0;
        if(away.lengthSq()<.01)away.set(1,0,0);away.normalize();
        player.pos.addScaledVector(away,2.15-d);
        if(Math.abs(player.bikeSpeed)>5){damagePlayer(4,'車にぶつかった。');noiseBurst(.16,.18,560);damageBike(bike,12,player.pos.clone().add(new THREE.Vector3(0,.5,0)),'crash');player.bikeSpeed*=.35;} // v68
      }
    }
    player.vel.copy(forward).multiplyScalar(player.bikeSpeed);
    player.faceAngle=player.bikeAngle;
    player.moveAmount=clamp(Math.abs(player.bikeSpeed)/8.4,0,1);
    player.runAmount=lerp(player.runAmount,sprint?clamp(Math.abs(player.bikeSpeed)/11,0,1):0,1-Math.exp(-5*dt));
    bike.g.position.copy(player.pos);bike.g.rotation.set(0,player.bikeAngle,player.bikeLean);bike.g.visible=true;
    const prevPhase=player.bikePhase;
    player.bikePhase+=dt*player.bikeSpeed*2.05;
    for(const w of bike.wheels)w.rotation.x+=dt*player.bikeSpeed/.34;
    bike.pedals.forEach((pedalMesh,i)=>{const a=player.bikePhase+i*Math.PI;pedalMesh.position.y=.30+Math.sin(a)*.17;pedalMesh.position.z=.02+Math.cos(a)*.17;if(bike.cranks?.[i])bike.cranks[i].rotation.x=-a;});
    if(Math.floor(prevPhase/Math.PI)!==Math.floor(player.bikePhase/Math.PI)&&Math.abs(player.bikeSpeed)>1.2)
      noiseBurst(.025,.012+Math.abs(player.bikeSpeed)*.0015,1500);
    // chain / freewheel ratchet / tyre hum / brake squeal
    if(Math.abs(player.bikeSpeed)>2&&Math.random()<dt*(pedal>0?7:11))noiseAt(player.pos,.03,.020,2600,16,0,'bandpass');
    if(Math.abs(player.bikeSpeed)>4&&Math.random()<dt*3)noiseAt(player.pos,.35,.016,900,18,0,'bandpass');
    if(pedal<0&&player.bikeSpeed>4&&Math.random()<dt*2.2)toneAt(player.pos,rand(2600,3400),.16,'sine',.014,-500,20);
    if(wet&&Math.abs(player.bikeSpeed)>5&&Math.random()<dt*10)
      puff(player.pos.clone().add(new THREE.Vector3(rand(-.2,.2),.08,rand(-.2,.2))),0xd7e8f2,1,.8);
    // Seated pedalling avatar, matching the NPC cyclists.
    playerAvatar.visible=player.view!=='first';
    const seatOffset=new THREE.Vector3(0,.04,-.16).applyAxisAngle(new THREE.Vector3(0,1,0),player.bikeAngle);
    playerAvatar.position.copy(player.pos).add(seatOffset);
    playerAvatar.rotation.set(0,player.bikeAngle,player.bikeLean);
    poseHuman(playerRig,{phase:player.bikePhase,speed:0,moving:0,run:0,dt,aim:0,idle:now,lookYaw:clamp(-steer*.18,-.25,.25)});
    playerRig.hips.position.y=playerRig.baseHipY-.17+Math.abs(Math.sin(player.bikePhase))*.012;
    playerRig.hips.position.z=-.05;
    playerRig.spine.rotation.x+=.16;playerRig.chest.rotation.x+=.10;playerRig.neck.rotation.x-=.12;
    for(const side of[-1,1]){
      const key=side<0?'L':'R',a=player.bikePhase+(side<0?0:Math.PI);
      playerRig['hip'+key].rotation.set(-.88-Math.sin(a)*.34,0,side*.07);
      playerRig['knee'+key].rotation.x=.82+Math.max(0,-Math.cos(a))*.62;
      playerRig['ankle'+key].rotation.x=.18+Math.sin(a+.6)*.22;
      playerRig['shoulder'+key].rotation.set(-.78,side*.06,side*.16);
      playerRig['elbow'+key].rotation.set(-.28,0,side*.05);
    }
    gun.visible=false;fist.visible=false;cockpit.visible=false;if(playerRig.handGun)playerRig.handGun.visible=false;
    const behindYaw=player.bikeAngle+Math.PI;
    if(!lookPointer&&Math.abs(player.bikeSpeed)>1.2)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.01,dt));
    if(player.view==='first'){
      camera.position.copy(player.pos).addScaledVector(forward,.08);camera.position.y+=1.58+Math.sin(player.bikePhase*2)*.008*player.moveAmount;
      cameraPos.copy(camera.position);
      if(!lookPointer)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.00001,dt));
      player.pitch=lerp(player.pitch,-.03,dt*3);
    }else{
      const dist=player.view==='far'?9.5:6.1;
      const target=player.pos.clone();target.y+=1.25;
      const desired=target.clone().add(new THREE.Vector3(Math.sin(player.yaw)*Math.cos(player.pitch)*dist,1.35-Math.sin(player.pitch)*dist*.55,Math.cos(player.yaw)*Math.cos(player.pitch)*dist));
      cameraCollide(desired,target);
      cameraPos.lerp(desired,1-Math.exp(-9*dt));camera.position.copy(cameraPos);
    }
    if(engineGain)engineGain.gain.value=0;
    if(skidGain)skidGain.gain.value=0;
  }else if(player.mode==='fly'&&player.aircraft){
    const air=player.aircraft,g=air.group;
    if(!Number.isFinite(air.speed))air.speed=0;
    if(!Number.isFinite(air.vy))air.vy=0;
    const throttle=clamp((gas||keys.KeyW?1:0)-(brake||keys.KeyS?1:0),-1,1);
    const steerTarget=clamp(wheelSteer+(steerLeft?1:0)-(steerRight?1:0)+((keys.KeyA?1:0)-(keys.KeyD?1:0)),-1,1); // steer+ = left
    air.steerInput=lerp(air.steerInput||0,steerTarget,1-Math.exp(-8*dt));
    const steer=air.steerInput,up=flyUp||keys.Space||yokePitch>.35,down=flyDown||keys.KeyC||yokePitch<-.35; // v76 yoke pull=climb, push=descend
    const baseY=air.kind==='plane'?1.55:1.35;
    const groundY=baseY+Math.max(0,groundHeight(g.position,g.position.y,false));
    const airborne=g.position.y>groundY+.35;
    if(air.dead){ // v84 wreck: no power, falls if airborne, stops dead on the ground
      air.speed=lerp(air.speed,0,dt*(airborne?.5:2.6));if(!airborne&&Math.abs(air.speed)<.2)air.speed=0;
      air.vy=airborne?Math.max(air.vy-14*dt,-16):0;
      air.roll=lerp(air.roll,airborne?.5:.12,dt*.8);
    }else if(air.kind==='plane'){
      if(throttle>0)air.speed+=throttle*13.5*(1-Math.max(0,air.speed)/74)*dt;
      else if(throttle<0)air.speed+=throttle*(air.speed>1?17:5.5)*dt;
      air.speed-=air.speed*(airborne?.035:.16)*dt;
      air.speed=clamp(air.speed,-6,68*clamp(.5+.5*clamp(air.health/air.maxHealth,0,1),.5,1)); // v68
      if(Math.abs(air.speed)>.4)
        air.angle+=steer*dt*(airborne?.52:clamp(Math.abs(air.speed)/16,.12,.62))*Math.sign(air.speed);
      let targetVy=0;
      if(airborne||air.speed>23){
        targetVy=up&&air.speed>21?10.5:down?-9.5:clamp((air.speed-28)*.24,-7.5,4.5);
        if(air.speed<19&&airborne)targetVy=Math.min(targetVy,-6); // stall sink
      }
      air.vy=lerp(air.vy,targetVy,1-Math.exp(-2.6*dt));
      air.pitch=lerp(air.pitch,up&&air.speed>21?-.27:down?.20:airborne?-.045:.02,1-Math.exp(-3.2*dt));
      air.roll=lerp(air.roll,airborne?-steer*.62:0,1-Math.exp(-3.4*dt));
    }else{ // helicopter: hover, vertical lift, tilt to move
      if(air.rotor)air.rotor.rotation.y+=dt*26;
      if(air.tailRotor)air.tailRotor.rotation.x+=dt*34;
      const targetVy=(up?8.5:down?-7:0)-clamp(1-air.health/air.maxHealth,0,1)*2.2; // v68 damaged heli sinks
      air.vy=lerp(air.vy,targetVy,1-Math.exp(-3.4*dt));
      if(throttle>0)air.speed+=throttle*11*(1-Math.max(0,air.speed)/40)*dt;
      else if(throttle<0)air.speed+=throttle*(air.speed>1?13:5)*dt;
      air.speed-=air.speed*.22*dt;
      air.speed=clamp(air.speed,-8,36*clamp(.5+.5*clamp(air.health/air.maxHealth,0,1),.5,1)); // v68
      air.angle+=steer*dt*1.12;
      air.pitch=lerp(air.pitch,throttle*.26+(air.speed>4?.10:0),1-Math.exp(-3*dt));
      air.roll=lerp(air.roll,-steer*.34+Math.sin(now*1.7)*.012,1-Math.exp(-3.4*dt));
    }
    const forward=new THREE.Vector3(Math.sin(air.angle),0,Math.cos(air.angle));
    const before=g.position.clone();
    g.position.addScaledVector(forward,air.speed*dt);
    g.position.y+=air.vy*dt;
    g.position.x=clamp(g.position.x,-WORLD-40,WORLD+40);
    g.position.z=clamp(g.position.z,-WORLD-40,WORLD+40);
    if(g.position.y>150){g.position.y=150;air.vy=Math.min(air.vy,0);}
    // Low-altitude building collision; high flight passes over the city.
    if(g.position.y<30){
      const preX=g.position.x,preZ=g.position.z;
      resolveCollisions(g.position,air.kind==='plane'?3.0:1.9,false,true);
      const pushed=Math.hypot(g.position.x-preX,g.position.z-preZ);
      if(pushed>.3&&Math.abs(air.speed)>11&&now>(air.crashCd||0)){
        air.crashCd=now+1.2;
        damageAircraft(air,Math.abs(air.speed)*.9,g.position.clone(),'crash');
        damagePlayer(4,'機体がぶつかった。');shake=Math.min(1,shake+.5);
        noiseBurst(.3,.3,520);air.speed*=.35;
      }
    }
    if(g.position.y<=groundY){
      const impactVy=air.vy;
      g.position.y=groundY;
      if(impactVy<-11&&now>(air.crashCd||0)){
        air.crashCd=now+1.2;
        damageAircraft(air,Math.abs(impactVy)*6,g.position.clone(),'crash');
        damagePlayer(clamp(Math.abs(impactVy)*.8,4,22),'着陸に失敗した。');
        shake=Math.min(1,shake+.65);noiseBurst(.4,.34,420);
        puff(g.position.clone().add(new THREE.Vector3(0,.6,0)),0x777777,16,3);
        message('強く着陸した！機体が傷んだ',2.4);
      }else if(airborne&&impactVy<-2.5){
        noiseBurst(.16,.16,480);shake=Math.min(1,shake+.18);
        puff(g.position.clone().add(new THREE.Vector3(0,.3,0)),0xcccccc,7,1.6);
        message(air.kind==='plane'?'着陸した':'着陸した。「降りる」で外へ',2);
      }
      air.vy=0;air.pitch=lerp(air.pitch,0,dt*5);air.roll=lerp(air.roll,0,dt*5);
      if(air.kind==='heli'&&throttle===0)air.speed=lerp(air.speed,0,dt*3);
    }
    g.rotation.set(air.pitch,air.angle,air.roll);
    player.pos.copy(g.position);player.faceAngle=air.angle;player.elevated=g.position.y>5;
    player.vel.copy(forward).multiplyScalar(air.speed);player.vel.y=air.vy;
    playerAvatar.visible=false;gun.visible=false;fist.visible=false;cockpit.visible=false;
    if(playerRig.handGun)playerRig.handGun.visible=false;
    const behindYaw=air.angle+Math.PI;
    if(!lookPointer&&Math.abs(air.speed)>2)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.01,dt));
    // v76: first person sits above the nose with the cockpit glass hidden
    // (it filled the whole screen); third person carries the camera with
    // the aircraft delta so the plane can never be left behind.
    if(air.cockpitGlass)air.cockpitGlass.visible=player.view!=='first';
    if(player.view==='first'){
      // v78 eye sits at the cockpit, above the fuselage line; the old
      // spot was inside the nose sphere (giant white blob on screen).
      const eye=g.position.clone().addScaledVector(forward,air.kind==='plane'?4.55:1.55);
      eye.y+=air.kind==='plane'?1.92:1.52;camera.position.copy(eye);cameraPos.copy(eye);
      if(!lookPointer)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.00001,dt));
      player.pitch=lerp(player.pitch,air.pitch*.55,dt*3);
    }else{
      const dist=player.view==='far'?(air.kind==='plane'?30:22):(air.kind==='plane'?21:15);
      const target=g.position.clone();target.y+=1.2;
      const desired=target.clone().add(new THREE.Vector3(
        Math.sin(player.yaw)*Math.cos(player.pitch)*dist,
        (air.kind==='plane'?4.6:3.4)-Math.sin(player.pitch)*dist*.5,
        Math.cos(player.yaw)*Math.cos(player.pitch)*dist));
      cameraPos.add(g.position.clone().sub(before)); // ride with the aircraft
      if(air.camSnap||cameraPos.distanceTo(desired)>dist*1.6){cameraPos.copy(desired);air.camSnap=false;}
      else cameraPos.lerp(desired,1-Math.exp(-10*dt));
      camera.position.copy(cameraPos);
    }
    if(engineOsc){engineOsc.frequency.value=(air.kind==='plane'?68:92)+Math.abs(air.speed)*2.6+Math.max(0,throttle)*22;
      if(engineOsc2)engineOsc2.frequency.value=engineOsc.frequency.value*2.02;
      engineGain.gain.value=.020+Math.abs(air.speed)*.0007;
      if(engineFilter)engineFilter.frequency.value=420+Math.abs(air.speed)*16;}
    if(skidGain)skidGain.gain.value=0;

  }else if(player.mode==='boat'&&player.boat){
    const boat=player.boat,g=boat.group;
    if(!Number.isFinite(boat.speed))boat.speed=0;
    const throttle=boat.wrecked?0:clamp((gas||keys.KeyW?1:0)-(brake||keys.KeyS?1:0),-1,1); // v84 wrecked boat: no power
    const steerTarget=clamp(wheelSteer+(steerLeft?1:0)-(steerRight?1:0)+((keys.KeyA?1:0)-(keys.KeyD?1:0)),-1,1); // steer+ = left
    boat.steerInput=lerp(boat.steerInput||0,steerTarget,1-Math.exp(-7*dt));const steer=boat.steerInput;
    if(throttle>0)boat.speed+=throttle*5.2*(1-Math.max(0,boat.speed)/17)*dt;
    else if(throttle<0)boat.speed+=throttle*(boat.speed>.5?6.5:3.2)*dt;
    boat.speed-=boat.speed*.16*dt;
    boat.speed=clamp(boat.speed,-4.2,15.5*clamp(.4+.6*clamp((boat.health??170)/(boat.maxHealth||170),0,1),.4,1)); // v68 holed boats are slow
    if(boat.wrecked){boat.speed=lerp(boat.speed,0,1-Math.exp(-1.3*dt));if(Math.abs(boat.speed)<.05)boat.speed=0;} // v84 wreck drifts to a stop
    if(Math.abs(boat.speed)>.25||throttle!==0)
      boat.angle+=steer*dt*clamp(Math.abs(boat.speed)/6,.16,.78)*(boat.speed<-.2?-1:1);
    const forward=new THREE.Vector3(Math.sin(boat.angle),0,Math.cos(boat.angle));
    const beforeBoat=g.position.clone();
    const nx=clamp(g.position.x+forward.x*boat.speed*dt,-452,452);
    const nz=clamp(g.position.z+forward.z*boat.speed*dt,-452,452);
    if(boatHullClear(nx,nz,boat.angle)){g.position.x=nx;g.position.z=nz;}
    else{
      // slide along the bank instead of sticking; never onto land
      if(boatHullClear(nx,g.position.z,boat.angle))g.position.x=nx;
      else if(boatHullClear(g.position.x,nz,boat.angle))g.position.z=nz;
      else if(Math.abs(boat.speed)>2&&now>(boat.bumpCd||0)){boat.bumpCd=now+2.5;message('岸に当たった。バックで離れて',1.8);noiseBurst(.18,.12,300);shake=Math.min(1,shake+.25);damageBoat(boat,Math.abs(boat.speed)*1.6,g.position.clone().add(new THREE.Vector3(0,.5,0)),'crash');} // v68
      boat.speed*=.45;
    }
    const wave=Math.sin(now*1.15+boat.phase)*.055+Math.sin(now*1.9+boat.phase*2.1)*.03;
    g.position.y=-.16+wave+clamp(Math.abs(boat.speed)/15,0,1)*.10;
    g.rotation.set(-clamp(boat.speed/15,0,1)*.055+Math.sin(now*1.3+boat.phase)*.018,boat.angle,
      -steer*clamp(Math.abs(boat.speed)/13,0,1)*.10+Math.sin(now*1.05+boat.phase*1.6)*.028+(boat.list||0)); // v68
    if(boat.wheel)boat.wheel.rotation.z=-steer*1.7;
    if(boat.wakeMat)boat.wakeMat.opacity=.06+.20*clamp(Math.abs(boat.speed)/13,0,1);
    if(boat.wake)boat.wake.scale.set(1+Math.abs(boat.speed)*.05,1+Math.abs(boat.speed)*.11,1);
    if(Math.abs(boat.speed)>2.5&&Math.random()<dt*9){
      const back=g.position.clone().addScaledVector(forward,-3.4);back.y=-.28;
      ripple(back.x,-.34,back.z);
      if(Math.abs(boat.speed)>7)puff(back.clone().setY(-.05),0xd7e8f2,2,1.15);
    }
    player.pos.copy(g.position);player.pos.y=.55;player.faceAngle=boat.angle;player.elevated=false;
    player.vel.copy(forward).multiplyScalar(boat.speed);
    playerAvatar.visible=player.view!=='first';gun.visible=false;fist.visible=false;cockpit.visible=false;
    if(playerRig.handGun)playerRig.handGun.visible=false;
    if(playerAvatar.visible){
      const seat=g.position.clone().addScaledVector(forward,-.55);
      playerAvatar.position.set(seat.x,g.position.y+.62,seat.z);playerAvatar.rotation.set(0,boat.angle,0);
      poseHuman(playerRig,{phase:0,speed:0,moving:0,run:0,dt,aim:.18,idle:now,seated:1,lookYaw:clamp(-steer*.2,-.3,.3)});
    }
    const behindYaw=boat.angle+Math.PI;
    if(!lookPointer&&Math.abs(boat.speed)>1.5)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.01,dt));
    if(boat.shield)boat.shield.visible=player.view!=='first';
    if(player.view==='first'){
      const eye=g.position.clone().addScaledVector(forward,1.05);eye.y+=1.98+wave*.6; // v78 above console/shield
      camera.position.copy(eye);cameraPos.copy(eye);
      if(!lookPointer)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.00001,dt));
      player.pitch=lerp(player.pitch,-.03,dt*3);
    }else{
      const dist=player.view==='far'?17:11.5,target=g.position.clone();target.y+=1.1;
      const desired=target.clone().add(new THREE.Vector3(Math.sin(player.yaw)*Math.cos(player.pitch)*dist,2.6-Math.sin(player.pitch)*dist*.5,Math.cos(player.yaw)*Math.cos(player.pitch)*dist));
      cameraPos.add(g.position.clone().sub(beforeBoat)); // v76 ride with the boat
      if(boat.camSnap||cameraPos.distanceTo(desired)>dist*1.7){cameraPos.copy(desired);boat.camSnap=false;}
      else cameraPos.lerp(desired,1-Math.exp(-10*dt));
      camera.position.copy(cameraPos);
    }
    if(engineOsc){engineOsc.frequency.value=44+Math.abs(boat.speed)*6.5+Math.max(0,throttle)*14;
      if(engineOsc2)engineOsc2.frequency.value=engineOsc.frequency.value*1.98;
      engineGain.gain.value=.013+Math.abs(boat.speed)*.0011;
      if(engineFilter)engineFilter.frequency.value=300+Math.abs(boat.speed)*26;}
    if(skidGain)skidGain.gain.value=0;
  }else if(player.car){
    const car=player.car;
    if(!Number.isFinite(car.speed))car.speed=0;
    if(!Number.isFinite(car.angle))car.angle=car.group.rotation.y||0;
    const throttle=clamp((gas||keys.KeyW?1:0)-(brake||keys.KeyS?1:0),-1,1); // buttons only: stick is for walking
    const steerTarget=clamp(wheelSteer+(steerLeft?1:0)-(steerRight?1:0)+((keys.KeyA?1:0)-(keys.KeyD?1:0)),-1,1); // steer+ = left
    car.steerInput=lerp(car.steerInput||0,steerTarget,1-Math.exp(-14*dt));const steer=car.steerInput;
    const hand=handbrake||keys.Space;
    let boosting=false;
    if(!car.dead){
      const rainGrip=worldState.rainAmount>.35?.84:worldState.wetness>.55?.92:1;
      boosting=car.type!=='bus'&&(boostHeld||keys.ShiftLeft||keys.ShiftRight)&&throttle>0&&player.boost>1;
      player.boost=clamp(player.boost+(boosting?-34*dt:8*dt),0,100);
      const perf=car.perf||CAR_PERF.sedan;
      // v63: accel tapers toward the type's top speed but can actually reach
      // it (old drag capped every car near 70km/h). Brake/reverse/engine
      // braking also differ by type: sports stops hard, bus/truck lumber.
      const dmgF=carPerfFactor(car); // v68: damage slows the car
      const topNow=(boosting?perf.top*1.09:perf.top)*dmgF.top;
      if(throttle>0){
        const taper=1-.78*Math.pow(clamp(Math.max(0,car.speed)/topNow,0,1),2);
        car.speed+=perf.accel*dmgF.accel*(boosting?1.3:1.1)*taper*rainGrip*dt; // v67 brisker launch, same top speed
      }else if(throttle<0){
        car.speed-=(car.speed>.5?perf.brake:perf.accel*.55)*rainGrip*dt;
      }else if(Math.abs(car.speed)>.05){
        car.speed-=Math.sign(car.speed)*Math.min(Math.abs(car.speed),(2.2+Math.abs(car.speed)*.08)*dt); // engine braking
      }
      car.speed-=car.speed*(hand?.018:.032)*dt; // aero drag
      if(hand)car.speed-=car.speed*(Math.abs(car.slip||0)>.20?.16:.30)*dt; // v75 retain speed once sliding so drift can complete
      car.speed=clamp(car.speed,-(perf.rev||8),topNow);if(car.tailMat)car.tailMat.color.setHex(brake||keys.KeyS||throttle<-.15?0xffffff:0x8a8a8a);
      const steerPower=clamp(Math.abs(car.speed)/10,.18,1.26)*(car.perf?.steer||1)*dmgF.steer/(1+Math.abs(car.speed)/58)*(hand?1.55:1)*(worldState.rainAmount>.35?.90:1); // v68
      if(Math.abs(car.speed)>.35)car.angle+=(steer*steerPower+dmgF.pull*clamp(Math.abs(car.speed)/12,0,1)+Math.sin(now*9)*carFlatTires(car)*.012*clamp(Math.abs(car.speed)/14,0,1))*dt*Math.sign(car.speed); // v68 alignment pull / flat wobble
      const wetSlip=worldState.rainAmount>.35?1.18:worldState.wetness>.55?1.08:1;
      const counterSteer=(car.slip||0)*steer>0; // steering into the slide
      const targetSlip=hand?-Math.sign(steer)*clamp(Math.abs(steer)*1.35,0,1)*clamp(Math.abs(car.speed)/24,0,1)*.72*wetSlip:-steer*clamp(Math.abs(car.speed)/55,0,.14)*wetSlip; // v75 modest wheel input still breaks traction
      car.slip=lerp(car.slip||0,counterSteer&&!hand?targetSlip*.25:targetSlip,1-Math.exp(-dt*(hand?5.2:counterSteer?7.5:3.2)));
      if(counterSteer&&Math.abs(car.slip)>.22&&Math.abs(car.speed)>14)player.boost=clamp(player.boost+dt*7,0,100);
    }else{car.speed=0;car.slip=0;}
    const moveAngle=car.angle+(car.slip||0);
    const dir=new THREE.Vector3(Math.sin(moveAngle),0,Math.cos(moveAngle));
    const forward=new THREE.Vector3(Math.sin(car.angle),0,Math.cos(car.angle));
    car.group.position.addScaledVector(dir,car.speed*dt);
    const gy=groundHeight(car.group.position,car.group.position.y,car.elevated);
    car.group.position.y=lerp(car.group.position.y,gy,1-Math.pow(.001,dt));
    car.elevated=gy>4;
    const before=car.group.position.clone();
    resolveCollisions(car.group.position,car.type==='bus'?1.38:car.type==='truck'?1.28:1.12,car.elevated&&(onExpressway(car.group.position.x,car.group.position.z)||onRamp(car.group.position.x,car.group.position.z)));
    if(before.distanceTo(car.group.position)>.25&&Math.abs(car.speed)>7){
      const impact=car.group.position.clone();impact.y+=.8;
      damagePlayer(Math.abs(car.speed)*.12,'車が大破した。');
      puff(impact,0xffd27a,14,3.2);puff(impact,0xdddddd,16,2.6);puff(impact,0x555555,8,1.8);
      impactRing(impact,forward,0xffd27a,.6);noiseBurst(.28,.28,650);noiseBurst(.12,.16,1800);
      shake=Math.min(1,shake+.55);const crashSpeed=Math.abs(car.speed);car.speed*=-.22;damageCar(car,crashSpeed*1.15+8,impact,'crash');car.slip=clamp((car.slip||0)+rand(-.24,.24),-.65,.65); // v68
    }
    car.bounce=(car.bounce||0)+dt*(2+Math.abs(car.speed)*.55);
    car.group.rotation.y=car.angle;car.group.rotation.x=0;car.group.rotation.z=0;
    const roadInput=Math.sin(car.bounce)*.012*clamp(Math.abs(car.speed)/24,0,1)+(hand?.012:0);
    car.suspensionVel+=((roadInput-car.suspension)*42-car.suspensionVel*7.5)*dt;
    car.suspension+=car.suspensionVel*dt;
    if(car.bodyGroup){
      car.bodyGroup.position.y=car.suspension;
      car.bodyGroup.rotation.z=lerp(car.bodyGroup.rotation.z,-steer*clamp(Math.abs(car.speed)/42,0,1)*.055,dt*6);
      car.bodyGroup.rotation.x=lerp(car.bodyGroup.rotation.x,clamp(-throttle*.020,-.034,.034)+Math.sin(car.bounce)*.004*clamp(Math.abs(car.speed)/20,0,1),dt*7);
    }
    car.steerVisual=lerp(car.steerVisual||0,steer*clamp(1.05-Math.abs(car.speed)/70,.28,1.05),1-Math.exp(-9*dt));
    for(const fg of car.frontWheelGroups||[])fg.rotation.y=car.steerVisual*.48;
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/(car.wheelRadius||.39);
    if(car.reverseMat)car.reverseMat.color.setHex(car.speed<-0.4?0xffffff:0x9fb4bd);
    setIndicators(car,Math.abs(steer)>.45?Math.sign(steer):0,hand&&Math.abs(car.speed)<1,now);
    if(car.steering)car.steering.rotation.z=lerp(car.steering.rotation.z,-steer*1.9,dt*10);
    player.pos.copy(car.group.position);player.elevated=car.elevated;
    if(Math.abs(car.speed)>9&&!car.elevated){
      const phase=signalPhase(now),nearX=ROADS.some(r=>Math.abs(car.group.position.x-r)<7),nearZ=ROADS.some(r=>Math.abs(car.group.position.z-r)<7);
      const headingNS=Math.abs(Math.sin(car.angle))<.5;
      if(nearX&&nearZ&&((headingNS&&phase.ns==='red')||(!headingNS&&phase.ew==='red')))trafficWarning('信号無視！');
      else if(Math.abs(car.speed)>29)trafficWarning('速度超過！');
    }
    playerAvatar.visible=false;gun.visible=false;fist.visible=false;cockpit.visible=player.view==='first';
    // First person: hide own body/glass/interior so nothing clips across the
    // view (the pink/black slab); the low dashboard overlay remains.
    if(car.bodyGroup)car.bodyGroup.visible=player.view!=='first';
    for(const fg of car.frontWheelGroups||[])fg.visible=player.view!=='first';
    if(cockpit.visible){if(cockpitNeedle)cockpitNeedle.rotation.z=lerp(.85,-.85,clamp(Math.abs(car.speed)/38,0,1));
      // v82 bus cab sits lower/smaller so the dash stays in the bottom
      // of frame (own body/seat are already hidden in first person).
      const busCab=car.type==='bus';cockpit.scale.setScalar(busCab?.80:.88);
      cockpit.position.y=(busCab?-.19:-.10)+Math.sin(car.bounce)*.006*clamp(Math.abs(car.speed)/24,0,1);}
    const behindYaw=car.angle+Math.PI;
    if(!lookPointer&&Math.abs(car.speed)>2)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.01,dt));
    if(player.view==='first'){
      const side=new THREE.Vector3(Math.cos(car.angle),0,-Math.sin(car.angle));
      const isBus=car.type==='bus';
      const eye=car.group.position.clone().addScaledVector(forward,isBus?2.95:.18).addScaledVector(side,isBus?.68:.45);
      eye.y+=(isBus?1.98:1.34)+Math.sin(car.bounce)*.008;camera.position.copy(eye);cameraPos.copy(eye);
      if(!lookPointer)player.yaw=angleLerp(player.yaw,behindYaw,1-Math.pow(.00001,dt));
      player.pitch=lerp(player.pitch,-.025,dt*3);
    }else{
      const dist=car.type==='bus'?(player.view==='far'?19.5:14.2):(player.view==='far'?15.5:10.6);
      const target=car.group.position.clone();target.y+=1.35;
      const desired=target.clone().add(new THREE.Vector3(Math.sin(player.yaw)*Math.cos(player.pitch)*dist,2.15-Math.sin(player.pitch)*dist*.55,Math.cos(player.yaw)*Math.cos(player.pitch)*dist));
      cameraCollide(desired,target);
      cameraPos.lerp(desired,1-Math.pow(.0000001,dt));
      camera.position.copy(cameraPos);
    }
    if(engineOsc){const diesel=car.type==='bus'||car.type==='truck';engineOsc.frequency.value=(diesel?38:52)+Math.abs(car.speed)*(diesel?3.1:4.4)+Math.max(0,throttle)*(diesel?11:16);if(engineOsc2)engineOsc2.frequency.value=engineOsc.frequency.value*2.02;engineGain.gain.value=.016+Math.abs(car.speed)*.00095;if(engineFilter)engineFilter.frequency.value=(diesel?260:360)+Math.abs(car.speed)*22+Math.max(0,throttle)*180;}
    if(skidGain)skidGain.gain.value=(Math.abs(car.slip||0)>.16&&Math.abs(car.speed)>9)?.055:0;
    if(Math.abs(car.slip||0)>.2&&Math.abs(car.speed)>12&&Math.random()<dt*26){
      const wetRoad=worldState.rainAmount>.3||worldState.wetness>.5;
      puff(car.group.position.clone().add(new THREE.Vector3(rand(-1,1),.22,rand(-1.6,1.6))),wetRoad?0xd7e8f2:0xe8e8e8,1,wetRoad?1.55:1.1);
      if(!wetRoad&&Math.random()<.30)addGroundDecal(car.group.position.clone().add(new THREE.Vector3(rand(-.8,.8),.035,rand(-1.5,1.5))),'scorch',rand(.65,1.05));
    }
    if(Math.abs(car.slip||0)>.18&&Math.abs(car.speed)>10&&(hand||Math.abs(car.slip||0)>.30)){car.driftTime=(car.driftTime||0)+dt;player.boost=clamp(player.boost+dt*16,0,100);
      if(car.driftTime>.55){car.driftTime=0;addCombo('ドリフト！',350);noteMissionEvent('drift');}}
    else car.driftTime=Math.max(0,(car.driftTime||0)-dt*2); // brief straightening does not wipe progress
    if(boosting&&Math.random()<dt*30){const back=car.group.position.clone().addScaledVector(forward,-2.45);back.y+=.42;puff(back,Math.random()<.5?0xff7a18:0x38c8ff,2,1.6);}
    if((worldState.rainAmount>.3||worldState.wetness>.5)&&Math.abs(car.speed)>11&&Math.random()<dt*16){const back=car.group.position.clone().addScaledVector(forward,-2.1);back.y+=.22;back.x+=rand(-.75,.75);back.z+=rand(-.75,.75);puff(back,0xd7e8f2,1,1.25);}
  }
  const sniperZoom=currentWeapon().zoom&&(player.mode==='walk'||player.mode==='train'||player.mode==='bus');
  const targetFov=sniperZoom?(player.view==='first'?36:60):(player.mode==='train'&&player.trainCab?74+clamp((player.train?player.train.speed:0)/16,0,1)*3:72)+(player.mode==='drive'&&player.car?clamp(Math.abs(player.car.speed)/36,0,1)*6:player.mode==='fly'&&player.aircraft?clamp(Math.abs(player.aircraft.speed)/62,0,1)*11:player.mode==='boat'&&player.boat?clamp(Math.abs(player.boat.speed)/16,0,1)*4:player.mode==='bike'?clamp(Math.abs(player.bikeSpeed)/11,0,1)*4:player.runAmount*2.4);
  if(Math.abs(camera.fov-targetFov)>.05){camera.fov=lerp(camera.fov,targetFov,dt*4);camera.updateProjectionMatrix();}
  recoil=Math.max(0,recoil-dt*(currentWeapon().id==='shotgun'||currentWeapon().id==='sniper'?3.4:6.2));recoilPitch=lerp(recoilPitch,0,1-Math.exp(-dt*7.5));recoilYaw=lerp(recoilYaw,0,1-Math.exp(-dt*8));muzzle.intensity=Math.max(0,muzzle.intensity-dt*300);
  shake=Math.max(0,shake-dt*2.4);
  camera.rotation.order='YXZ';
  camera.rotation.y=player.yaw+recoilYaw+rand(-shake,shake)*.025;
  camera.rotation.x=player.pitch+recoil*.035+recoilPitch+rand(-shake,shake)*.02+(player.cabPitch||0); // v84 accel/brake pitch feel
  camera.rotation.z=rand(-shake,shake)*.012+(player.cabRoll||0)+(player.mode==='bike'?player.bikeLean*.35:0)+(player.mode==='walk'&&player.view==='first'?Math.sin(bob)*lerp(.004,.011,player.runAmount)*clamp(player.vel.length()/2.4,0,1):0);
  {const wp=currentWeapon(),pose=wp.pose||[.34,-.34,-.72],rot=wp.rot||[0,-.04,0];
   const meleePose=wp.type==='melee'||wp.type==='blade';
   const pc=meleePose?punchCurve(player.punchAge,player.punchDur):{guard:0,windup:0,extend:0};
   const reloadDip=player.reloading>0?Math.sin(clamp(player.reloading,0,1)*Math.PI)*.13:0;
   // Windup lifts/pulls the weapon back; the strike drives it forward and
   // across; recovery returns along the same arc (no sine snap).
   gun.position.set(
     pose[0]+pc.windup*.10*player.punchSide-pc.extend*.16*player.punchSide,
     pose[1]+Math.sin(bob*.7)*.009-reloadDip+pc.windup*.13-pc.extend*.05,
     pose[2]+recoil*.09+pc.windup*.12-pc.extend*.36);
   gun.rotation.set(
     rot[0]+recoil*.16-pc.windup*.55-pc.extend*.95+(meleePose?0:reloadDip*1.4),
     rot[1]+pc.windup*.30*player.punchSide-pc.extend*.38*player.punchSide,
     rot[2]+pc.windup*.35-pc.extend*.55);}
  player.health=clamp(player.health+dt*.45,0,100);
  if(player.wanted>0){
    if(player.seenByPolice)player.escapeTimer=0;
    else{
      player.escapeTimer+=dt;
      if(player.escapeTimer>6+player.wanted*2.5){
        player.wanted--;player.escapeTimer=0;player.lastCrime=now;
        message(player.wanted?'警察をまきつつある':'手配が解除された');if(player.wanted===0)clearPolice();
      }
    }
  }
}

let trafficTick=0;let ambientTick=0;
function updateTraffic(dt){
  trafficTick++;
  // v68: near lists built once per frame; pair checks (ped gap, car
  // following) iterate these instead of all 280 peds / all cars per car.
  const nearPeds=peds.filter(p=>!p.dead&&p.active&&p.group.position.distanceToSquared(player.pos)<19600);
  const nearCars=cars.filter(c=>!c.dead&&c.group.position.distanceToSquared(player.pos)<19600);
  for(let carIndex=0;carIndex<cars.length;carIndex++){
    const car=cars[carIndex];
    if(car.dead||car.wrecked){car.speed=0;continue;} // v84 wrecked/dead cars never move (far update included)
    const farCar=car.group.position.distanceToSquared(player.pos)>8100; // v72 >90m simplified 4-frame update
    if(farCar&&car.ai&&!car.police&&(trafficTick+carIndex)%4!==0){car.group.position.x+=Math.sin(car.moveAngle??car.angle)*car.speed*dt*4;car.group.position.z+=Math.cos(car.moveAngle??car.angle)*car.speed*dt*4;continue;}
    if(car===player.car||car.police||car.routeBus)continue;
    if(!car.ai){car.speed=lerp(car.speed,0,dt*2);continue;}
let targetSpeed=(car.cruise||(car.cruise=(car.perf?.cruise||11)*rand(.88,1.08))) // v63: cruise differs by type*(worldState.rainAmount>.35?.78:worldState.wetness>.55?.90:1)*(worldState.hour<6||worldState.hour>18?.9:1);
    // v62 congestion: centre arterials crawl at peak hours, easing off-peak.
    {const hr=worldState.hour,peak=(hr>7.4&&hr<9.6)||(hr>16.8&&hr<19.6);
     if(Math.abs(car.group.position.x)<280&&Math.abs(car.group.position.z)<280)targetSpeed*=peak?.66:.88;}
    targetSpeed*=carPerfFactor(car).top; // v68 damaged cars crawl
    if(car.moveAngle===undefined)car.moveAngle=car.angle;
    const aheadDist=6+Math.abs(car.speed)*.55,ahead={x:car.group.position.x+Math.sin(car.moveAngle)*aheadDist,z:car.group.position.z+Math.cos(car.moveAngle)*aheadDist,distanceToSquared(v){const dx=v.x-this.x,dz=v.z-this.z;return dx*dx+dz*dz;}};
    if(car.group.position.distanceToSquared(player.pos)<14400){
      const gapSpeed=d2=>d2<10?0:d2<20?1.6:d2<42?3.4:99;
      for(const ped of nearPeds)targetSpeed=Math.min(targetSpeed,gapSpeed(ped.group.position.distanceToSquared(ahead)));
      if(player.mode==='walk'||player.mode==='bike')targetSpeed=Math.min(targetSpeed,gapSpeed(player.pos.distanceToSquared(ahead)));
      // v62 car-following: queue behind the leader in the same lane, brake
      // lights on, creep forward as the gap opens. Near-player cars only,
      // so the pair checks stay cheap; far queues use the 4-frame update.
      {const fx=Math.sin(car.moveAngle),fz=Math.cos(car.moveAngle);let leaderGap=1e9,leaderSpeed=0;
       for(const other of nearCars){
         if(other===car)continue;
         const dx=other.group.position.x-car.group.position.x,dz=other.group.position.z-car.group.position.z;
         const fwd=dx*fx+dz*fz;if(fwd<2||fwd>24)continue;
         if(Math.abs(dx*fz-dz*fx)>2.3)continue; // different lane
         const gap=fwd-4.8;if(gap<leaderGap){leaderGap=gap;leaderSpeed=Math.abs(other.speed||0);}
       }
       if(leaderGap<20){
         let follow=clamp((leaderGap-2.1)*.55,0,leaderSpeed+(leaderGap>9?2.6:.4));
         if(follow<.7&&leaderGap>5.2)follow=.7; // creep: queues never fully deadlock
         targetSpeed=Math.min(targetSpeed,follow);
         car.queued=targetSpeed<1.2;
         if(car.queued&&car.group.position.distanceTo(player.pos)<46&&Math.random()<dt*.018)hornSound(car.group.position,.028,.24); // v71 impatient horn, quiet
       }else car.queued=false;}
    }
    const phase=signalPhase();
    const axisSignal=car.axis==='z'?phase.ns:phase.ew;
    if(axisSignal!=='green'){
      const coord=car.axis==='z'?car.group.position.z:car.group.position.x;
      const next=ROADS.map(r=>(r-coord)*car.dir).filter(d=>d>5&&d<24).sort((a,b)=>a-b)[0];
      if(next!==undefined)targetSpeed=next<10?0:Math.min(targetSpeed,3.2);
    }
    const prevSpeed=car.speed;const maxDelta=(targetSpeed<car.speed?clamp((car.perf?.brake||20)*.22,2.4,5.6):clamp((car.perf?.accel||11)*.16,.9,2.6))*dt;car.speed=clamp(car.speed+clamp(targetSpeed-car.speed,-maxDelta,maxDelta),0,car.perf?.top||14);
    if(car.tailMat)car.tailMat.color.setHex(targetSpeed<prevSpeed-1.5||(targetSpeed===0&&car.speed<.4)?0xffffff:0x8a8a8a);
    if(targetSpeed===0&&prevSpeed>3&&car.group.position.distanceTo(player.pos)<42&&Math.random()<dt*.09)hornSound(car.group.position,.034,.28); // v71
    car.moveAngle=angleLerp(car.moveAngle,car.angle,1-Math.exp(-2.6*dt));
    car.group.position.x+=Math.sin(car.moveAngle)*car.speed*dt;
    car.group.position.z+=Math.cos(car.moveAngle)*car.speed*dt;
    // Ease into the correct lane after turning (no sideways teleport).
    const lane=car.dir>0?5.2:-5.2,roadLine=ROADS.reduce((p,r)=>Math.abs(r-(car.axis==='z'?car.group.position.x:car.group.position.z))<Math.abs(p-(car.axis==='z'?car.group.position.x:car.group.position.z))?r:p,0);
    if(car.axis==='z')car.group.position.x=lerp(car.group.position.x,roadLine+lane,1-Math.exp(-1.7*dt));
    else car.group.position.z=lerp(car.group.position.z,roadLine-lane,1-Math.exp(-1.7*dt));
    car.turnCd=(car.turnCd||0)-dt;
    const p=car.group.position;
    if(car.turnCd<=0){
      const cross=car.axis==='z'?ROADS.find(r=>Math.abs(p.z-r)<1.4):ROADS.find(r=>Math.abs(p.x-r)<1.4);
      if(cross!==undefined&&Math.random()<.34){
        const oldAxis=car.axis,oldAngle=car.angle;car.axis=oldAxis==='z'?'x':'z';car.dir=Math.random()<.5?1:-1;car.turnCd=3.4;car.speed=Math.min(car.speed,5.2);
        if(car.axis==='z')car.angle=car.dir>0?0:Math.PI;
        else car.angle=car.dir>0?Math.PI/2:-Math.PI/2;
        let turnDiff=car.angle-oldAngle;while(turnDiff>Math.PI)turnDiff-=Math.PI*2;while(turnDiff<-Math.PI)turnDiff+=Math.PI*2;
        car.turnSignal=Math.sign(turnDiff);
      }
    }
    if(Math.abs(p.x)>445||Math.abs(p.z)>445){car.dir*=-1;car.angle+=Math.PI;car.axis=car.axis;p.x=clamp(p.x,-440,440);p.z=clamp(p.z,-440,440);}
    car.group.rotation.y=angleLerp(car.group.rotation.y,car.moveAngle,1-Math.exp(-7*dt));
    if(car.lightMat&&(car.damage?.head||0)<=26)car.lightMat.color.setHex(worldState.hour<6.2||worldState.hour>17.6?0xfff3bd:0xd8d8c8); // v68
    car.bounce=(car.bounce||0)+dt*(2+Math.abs(car.speed)*.5);
    if(car.bodyGroup){
      car.bodyGroup.position.y=Math.sin(car.bounce)*.008*clamp(Math.abs(car.speed)/14,0,1);
      car.bodyGroup.rotation.x=lerp(car.bodyGroup.rotation.x,clamp((prevSpeed-car.speed)*.006,-.025,.025),dt*5);
      car.bodyGroup.rotation.z=lerp(car.bodyGroup.rotation.z,clamp(((car.angle-car.moveAngle+Math.PI*3)%(Math.PI*2))-Math.PI,-.6,.6)*clamp(Math.abs(car.speed)/16,0,1)*.045,dt*4);
    }
    for(const fg of car.frontWheelGroups||[])fg.rotation.y=lerp(fg.rotation.y,clamp(((car.angle-car.moveAngle+Math.PI*3)%(Math.PI*2))-Math.PI,-.55,.55),dt*6);
    setIndicators(car,car.turnCd>2.2?(car.turnSignal||0):0,targetSpeed===0&&car.speed<.3,performance.now()/1000); // correct-side turn signal; hazards while held at a light/queue
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/(car.wheelRadius||.39);
  }
}
let policeHitCd=0,sirenCd=0;
function flashBeacon(car,now){
  if(!car.beacon)return;
  const red=Math.sin(now*11)>0;
  car.beacon.intensity=22;car.beacon.color.setHex(red?0xff2222:0x2266ff);
  if(car.beaconMats){car.beaconMats[0].color.setHex(red?0xff3333:0x661111);car.beaconMats[1].color.setHex(red?0x112266:0x3377ff);}
}
function updatePolice(dt,now){
  spawnPolice();ensureOfficers();policeHitCd-=dt;sirenCd-=dt;
  const sheltered=player.insideShop>=0||player.station||player.mode==='train'||inBusCover()||player.insideHome; // v78 bus cover
  const playerVel=player.mode==='drive'&&player.car
    ?new THREE.Vector3(Math.sin(player.car.angle),0,Math.cos(player.car.angle)).multiplyScalar(player.car.speed)
    :player.mode==='boat'&&player.boat?new THREE.Vector3(Math.sin(player.boat.angle),0,Math.cos(player.boat.angle)).multiplyScalar(player.boat.speed):player.mode==='bike'?new THREE.Vector3(Math.sin(player.bikeAngle),0,Math.cos(player.bikeAngle)).multiplyScalar(player.bikeSpeed):player.vel;
  const playerSpeed=playerVel.length();
  const policeCars=cars.filter(c=>c.police&&!c.stolen&&!c.dead&&c!==player.car);
  let nearestCar=999,nearestOfficer=999,officersNear=0;
  // --- Police cars: pursue, then take surround / blocking slots. They do
  // not shoot and deliberately brake before ramming the player.
  policeCars.forEach((car,idx)=>{
    const p=car.group.position,to=player.pos.clone().sub(p);to.y=0;
    const dist=to.length();nearestCar=Math.min(nearestCar,dist);
    if(car.roadblock>0){
      car.roadblock-=dt;car.speed=0;flashBeacon(car,now);
      if(car.checkpoint)car.checkpoint.visible=true;
      if(car.roadblock<=0&&car.checkpoint){scene.remove(car.checkpoint);car.checkpoint=null;}
      return;
    }
    const slotCount=Math.max(3,policeCars.length);
    const baseAngle=playerSpeed>3?Math.atan2(playerVel.x,playerVel.z):player.faceAngle;
    const rawSlotAngle=baseAngle+(idx-(slotCount-1)/2)*.78+(idx%2?.28:-.28);
    car.slotAngle=car.slotAngle===undefined?rawSlotAngle:angleLerp(car.slotAngle,rawSlotAngle,1-Math.exp(-1.6*dt));
    const slotAngle=car.slotAngle;
    const ringRadius=player.mode==='drive'?(playerSpeed>16?27:15):11.5;
    const slot=player.pos.clone().add(new THREE.Vector3(Math.sin(slotAngle)*ringRadius,0,Math.cos(slotAngle)*ringRadius));
    const intercept=player.pos.clone().addScaledVector(playerVel,clamp(dist/80,0,.7));
    const target=dist>46?intercept:slot;
    const toT=target.clone().sub(p);toT.y=0;
    const ahead=p.clone().add(new THREE.Vector3(Math.sin(car.angle),0,Math.cos(car.angle)).multiplyScalar(9));
    let avoid=0;for(const c of colliders){if(ahead.x>c.minX-1&&ahead.x<c.maxX+1&&ahead.z>c.minZ-1&&ahead.z<c.maxZ+1){avoid=(p.x<(c.minX+c.maxX)/2?-1:1)*.85;break;}}
    const desired=Math.atan2(toT.x,toT.z)+avoid;
    let diff=desired-car.angle;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
    car.angle+=clamp(diff,-(player.wanted>=4?1.55:1.25)*dt,(player.wanted>=4?1.55:1.25)*dt);
    const moved=p.distanceTo(car.lastPos);car.lastPos.copy(p);
    if(dist>15&&moved<dt*1.1&&Math.abs(car.speed)>5)car.stuck+=dt;else car.stuck=Math.max(0,car.stuck-dt*2);
    if(car.stuck>.8){car.reverseT=.7;car.stuck=0;}
    car.reverseT=Math.max(0,(car.reverseT||0)-dt);
    const weatherFactor=worldState.rainAmount>.35?.88:worldState.wetness>.55?.94:1;
    let maxSpeed=sheltered?4:(player.mode==='drive'?Math.min(car.perf.top,25.5+player.wanted*1.0):12.5+player.wanted*.8)*weatherFactor; // v63: pursues hard, never matches the sports car
    if(dist<22)maxSpeed=Math.min(maxSpeed,player.mode==='drive'?Math.max(7,playerSpeed+4):8.5);
    if(dist<10)maxSpeed=Math.min(maxSpeed,player.mode==='drive'?Math.max(3.5,playerSpeed+1.5):3.2);
    if(dist<6&&player.mode!=='drive')maxSpeed=Math.min(maxSpeed,1.4);
    const slotDist=p.distanceTo(slot);
    if(dist<=46&&slotDist<4.5)maxSpeed=Math.min(maxSpeed,2.2);
    car.speed=lerp(car.speed,car.reverseT>0?-6.5:maxSpeed,1-Math.exp(-dt*(car.reverseT>0?3:(maxSpeed>car.speed?clamp(car.perf.accel/9,1.1,1.6):2.2))));
    if(car.tailMat)car.tailMat.color.setHex(car.reverseT>0||dist<11?0xffffff:0x8a8a8a);
    p.x+=Math.sin(car.angle)*car.speed*dt;p.z+=Math.cos(car.angle)*car.speed*dt;
    resolveCollisions(p,1.5,false);
    car.group.rotation.y=angleLerp(car.group.rotation.y,car.angle,1-Math.exp(-8*dt));car.group.rotation.z=0;
    car.bounce=(car.bounce||0)+dt*(2+Math.abs(car.speed)*.55);
    if(car.bodyGroup){
      car.bodyGroup.position.y=Math.sin(car.bounce)*.009*clamp(Math.abs(car.speed)/22,0,1);
      car.bodyGroup.rotation.z=lerp(car.bodyGroup.rotation.z,clamp(-diff,-1,1)*clamp(Math.abs(car.speed)/42,0,1)*.05,dt*5);
      car.bodyGroup.rotation.x=lerp(car.bodyGroup.rotation.x,clamp(-car.speed*.0006,-.022,.01),dt*5);
    }
    car.steerVisual=lerp(car.steerVisual||0,clamp(diff,-.8,.8),1-Math.exp(-8*dt));
    for(const fg of car.frontWheelGroups||[])fg.rotation.y=car.steerVisual*.48;
    if(car.reverseMat)car.reverseMat.color.setHex(car.speed<-0.4?0xffffff:0x9fb4bd);
    for(const w of car.wheels)w.rotation.x+=car.speed*dt/(car.wheelRadius||.39);
    setIndicators(car,Math.abs(diff)>.38?Math.sign(diff):0,dist<13&&Math.abs(car.speed)<2,now);
    flashBeacon(car,now);
    // Gentle blocking contact only: no police ram damage, no shooting.
    if(dist<3.5&&!sheltered){
      const away=player.pos.clone().sub(p);away.y=0;
      if(away.lengthSq()>.01){away.normalize();
        if(player.mode==='drive'&&player.car){player.car.group.position.addScaledVector(away,(3.5-dist)*.45);player.car.speed*=.82;}
        else player.pos.addScaledVector(away,(3.5-dist)*.55);
      }
      car.speed=Math.min(car.speed,2.2);
      if(policeHitCd<=0){policeHitCd=1.8;noiseBurst(.12,.12,620);message('警察車両に進路をふさがれた',1.6);}
    }
  });
  // --- Officers on foot: fan out around the player, warn, then close in.
  for(const officer of[...officers]){
    const g=officer.group;
    if(officer.dead){
      officer.fall=Math.min(1,officer.fall+dt*2.1);officer.removeT-=dt;
      poseHuman(officer.rig,{phase:officer.phase,speed:0,moving:0,fall:officer.fall,idle:0});
      if(officer.removeT<=0)removeOfficer(officer);
      continue;
    }
    officer.stumble=Math.max(0,officer.stumble-dt);
    officer.warnPose=Math.max(0,officer.warnPose-dt*.7);
    const toPlayer=player.pos.clone().sub(g.position);toPlayer.y=0;
    const dist=toPlayer.length();nearestOfficer=Math.min(nearestOfficer,dist);
    if(dist<8)officersNear++;
    const alive=officers.filter(o=>!o.dead);
    const slotIndex=Math.max(0,alive.indexOf(officer));
    const baseAngle=playerSpeed>3?Math.atan2(playerVel.x,playerVel.z):player.faceAngle;
    const rawSlotAngle=baseAngle+(slotIndex-(alive.length-1)/2)*.92;
    officer.slotAngle=officer.slotAngle===undefined?rawSlotAngle:angleLerp(officer.slotAngle,rawSlotAngle,1-Math.exp(-2.2*dt));
    const slotAngle=officer.slotAngle;
    const closing=player.wanted>=4||playerSpeed<2.6||dist<12;
    const ringRadius=sheltered?13:closing?(player.mode==='drive'?4.6:2.35):6.8;
    const slot=player.pos.clone().add(new THREE.Vector3(Math.sin(slotAngle)*ringRadius,0,Math.cos(slotAngle)*ringRadius));
    const toSlot=slot.clone().sub(g.position);toSlot.y=0;
    const slotDist=toSlot.length();
    let targetSpeed=0;
    if(!sheltered&&slotDist>.35){
      targetSpeed=slotDist>18?4.35:slotDist>7?3.7:slotDist>2.5?2.3:slotDist>1.1?1.15:.5;
      if(worldState.rainAmount>.35)targetSpeed*=.92;
    }
    if(officer.stumble>0)targetSpeed*=.25;
    officer.speed=lerp(officer.speed,targetSpeed,1-Math.exp(-5.2*dt));
    g.position.x+=(officer.kbX||0)*dt;g.position.z+=(officer.kbZ||0)*dt;
    const okbDecay=Math.exp(-6.5*dt);officer.kbX=(officer.kbX||0)*okbDecay;officer.kbZ=(officer.kbZ||0)*okbDecay;
    if(slotDist>.05&&officer.speed>.03){
      const dir=toSlot.normalize();
      g.position.addScaledVector(dir,officer.speed*dt);
      officer.angle=angleLerp(officer.angle,dist<7?Math.atan2(toPlayer.x,toPlayer.z):Math.atan2(dir.x,dir.z),1-Math.exp(-9*dt));
    }else{
      officer.angle=angleLerp(officer.angle,Math.atan2(toPlayer.x,toPlayer.z),1-Math.exp(-8*dt));
    }
    // Keep officers separated and out of buildings/water.
    for(const other of officers){
      if(other===officer||other.dead)continue;
      const dx=g.position.x-other.group.position.x,dz=g.position.z-other.group.position.z,d2=dx*dx+dz*dz;
      if(d2>.0001&&d2<1.7){const d=Math.sqrt(d2),push=(1.3-d)*dt*2.2;g.position.x+=dx/d*push;g.position.z+=dz/d*push;}
    }
    resolveCollisions(g.position,.55,false);
    g.position.y=groundHeight(g.position,g.position.y,false);
    g.rotation.set(0,officer.angle,0);
    const runAmt=clamp((officer.speed-2.02)/2.58,0,1);
    officer.phase+=dt*Math.PI*gaitCadence(officer.speed,runAmt);
    const warn=dist<19&&!sheltered?1:officer.warnPose;
    poseHuman(officer.rig,{phase:officer.phase,speed:clamp(officer.speed/4.85,0,1.1),actualSpeed:officer.speed,
      moving:clamp(officer.speed/1.3,0,1),run:runAmt,dt,idle:now+officer.phase,aim:warn*.28,
      stumble:officer.stumble>0?clamp(officer.stumble,0,1):0,
      lookYaw:clamp(((Math.atan2(toPlayer.x,toPlayer.z)-officer.angle+Math.PI*3)%(Math.PI*2))-Math.PI,-.55,.55)});
    if(warn>0&&officer.speed<1.2&&officer.stumble<=0){
      // One palm-out warning gesture while the other hand stays low.
      officer.rig.shoulderR.rotation.set(-1.28,0,.18);
      officer.rig.elbowR.rotation.set(-.12,0,.05);
      officer.rig.wristR.rotation.set(-.35,0,0);
    }
    if(player.mode==='drive'&&player.car&&Math.abs(player.car.speed)>4.5&&dist<1.9&&Math.abs(g.position.y-player.car.group.position.y)<2){
      puff(g.position.clone().add(new THREE.Vector3(0,.8,0)),0x9e2a2a,12,2.4);noiseBurst(.2,.24,520);shake=Math.min(1,shake+.35);
      hitOfficer(officer,150,'car',player.car.group.position);player.car.speed*=.72;
    }
  }
  const nearest=Math.min(nearestCar,nearestOfficer);
  player.seenByPolice=player.wanted>0&&!sheltered&&player.pos.y<26&&(
    officers.some(o=>!o.dead&&o.group.position.distanceTo(player.pos)<66&&
      (o.group.position.distanceTo(player.pos)<13||losClear(o.group.position,player.pos)))||
    policeCars.some(c=>c.occupied&&c.group.position.distanceTo(player.pos)<72&&
      (c.group.position.distanceTo(player.pos)<15||losClear(c.group.position,player.pos))));
  // Stage + warnings.
  let stage='none';
  if(player.wanted>0){
    stage=nearest>44?'pursuit':nearest>20?'surround':'warn';
    if(player.busted>.08)stage='arrest';
  }
  player.policeStage=stage;
  player.policeWarnCd-=dt;
  if(stage==='warn'||stage==='arrest'){
    player.policeWarned=true;
    if(player.policeWarnCd<=0){
      player.policeWarnCd=4.2;
      message(player.mode==='drive'?'警察：車を止めなさい！逃げると手配度が上がる':'警察：止まりなさい！抵抗・逃走で手配度が上がる',2.6);
      beep(740,.13,'square',.045);setTimeout(()=>beep(740,.13,'square',.04),190);
    }
  }
  // Continued flight after a warning raises the wanted level, with a
  // cooldown so it escalates in steps rather than instantly maxing out.
  const fleeing=player.policeWarned&&!sheltered&&(
    (player.mode==='walk'&&playerSpeed>3.7)||(player.mode==='bike'&&playerSpeed>7)||(player.mode==='drive'&&playerSpeed>13));
  if(fleeing&&nearest<44){
    player.resistTimer+=dt;
    if(player.resistTimer>7){player.resistTimer=0;noteResistance('警告を無視して逃走した');}
  }else player.resistTimer=Math.max(0,player.resistTimer-dt*1.6);
  // Arrest progress: officers must actually reach the player. Stopping
  // surrenders; moving away slows or reverses the capture.
  const captureRange=player.mode==='drive'?4.4:2.7;
  const inCapture=!sheltered&&player.wanted>0&&(nearestOfficer<captureRange||(nearestOfficer<5&&officersNear>=3));
  const slowEnough=player.mode==='drive'?playerSpeed<2.6:player.mode==='bike'?playerSpeed<2.2:playerSpeed<1.75;
  const partlySlow=player.mode==='drive'?playerSpeed<5.5:playerSpeed<3.1;
  if(anyPanelOpen()){/* choosing a weapon/ward: arrest meter holds still */}
  else if(inCapture&&slowEnough){
    const rate=(.30+Math.min(.20,officersNear*.06)+player.wanted*.02)*(nearestOfficer<2.2?1.1:.82);
    player.busted+=dt*rate;
    if(player.busted>=1){arrestPlayer();return;}
  }else if(inCapture&&partlySlow){
    player.busted+=dt*.08;
    if(player.busted>=1){arrestPlayer();return;}
  }else{
    player.busted=Math.max(0,player.busted-dt*(fleeing?.8:.5));
  }
  const alertText=stage==='arrest'?`逮捕まで ${Math.max(0,(1-player.busted)*3.4).toFixed(1)}秒`:stage==='warn'?(player.mode==='drive'?'車を止めなさい。逃走・抵抗で手配度アップ':'止まりなさい。逃走・抵抗で手配度アップ'):stage==='surround'?'警察車両と警官が包囲している':stage==='pursuit'?'警察が追跡している。視界を切れば逃げ切れる':'';
  updatePoliceAlert(stage,player.busted,alertText);
  if(player.wanted>0&&nearest<88&&sirenCd<=0){
    sirenCd=.68;const sv=clamp(1-nearest/88,.10,1)*.034;
    sirenSound(sv);
  }
}

// v65: time-of-day pedestrian mix. There was NO time-based reduction before
// (fixed 200 people); a quiet street was just distribution + culling. Now
// the active count and where people gather follow the hour, changing only
// for people far from the player, a few at a time, so nobody pops in/out:
// morning = station fronts / bus stops / arterials, noon = shopping
// streets / centre / food shops, evening = station + shopping + home
// streets, night = entertainment centre / eateries (residential thins),
// late night = fewer overall but centre / station / convenience stores
// stay populated (v68 floor ~185 of 280, centre ~97 + station ~26).
const PED_TIME_KEYS=[ // v76 hour, centre, landmark, station, residential, other
  // Night: people are in their home wards (residential high, centre lower
  // but entertainment streets stay alive). Day: centre/station/landmark
  // gather, residential streets thin out.
  [0,.55,.30,.65,.85,.60],[5,.55,.30,.65,.85,.60],[6.5,.75,.45,.95,.80,.72],
  [8,.95,.70,1,.72,.85],[10,1,1,.92,.62,.90],[16,1,1,.92,.62,.90],
  [18,.98,.92,1,.80,.92],[20,.92,.80,.90,.62,.75],[22,.78,.55,.80,.72,.65],
  [24,.55,.30,.65,.85,.60]];
const PED_ZONES=['centre','landmark','station','residential','other'];
function pedActiveFraction(zone,hour){
  const zi=PED_ZONES.indexOf(zone)+1;
  for(let i=0;i<PED_TIME_KEYS.length-1;i++){
    const a=PED_TIME_KEYS[i],b=PED_TIME_KEYS[i+1];
    if(hour>=a[0]&&hour<=b[0])return lerp(a[zi],b[zi],(hour-a[0])/Math.max(.01,b[0]-a[0]));
  }
  return 1;
}
function pedAnchorPoint(hour){
  const late=hour>=23||hour<5,night=hour>=19.5||hour<5,morning=hour>=5&&hour<9.5,
        noon=hour>=9.5&&hour<16.5,evening=hour>=16.5&&hour<19.5;
  // weights: station / bus stop / shop front / centre street / landmark / residential
  const w=late?[.26,.06,.30,.30,.04,.04]:night?[.16,.06,.26,.36,.10,.06]:
          morning?[.34,.22,.06,.26,.04,.08]:noon?[.10,.06,.34,.30,.14,.06]:
          evening?[.28,.12,.24,.18,.06,.12]:[.18,.10,.20,.28,.10,.14];
  let r=Math.random(),kind=0;while(kind<5&&r>w[kind]){r-=w[kind];kind++;}
  for(let tries=0;tries<8;tries++){
    let x,z;
    if(kind===0){const st=choice(railStations);x=st.entrance.x+rand(-14,14);z=st.entrance.z+rand(-14,14);}
    else if(kind===1&&busStops.length){const bs=choice(busStops);x=bs.shelterX+rand(-7,7);z=bs.shelterZ+rand(-7,7);}
    else if(kind===2){const pool=shops.filter(sh=>sh.returnPos&&(late?sh.type==='convenience':
        night?['izakaya','food','cafe','convenience'].includes(sh.type):
        noon?['food','cafe','bakery','supermarket','convenience','bookstore'].includes(sh.type):true));
      const sh=choice(pool.length?pool:shops.filter(sh2=>sh2.returnPos));
      x=sh.returnPos.x+rand(-9,9);z=sh.returnPos.z+rand(-9,9);}
    else if(kind===3){ // centre streets; at night the entertainment blocks
      if(night){const c=choice([[0,62],[45,196],[-45,62],[90,132],[0,-22]]);x=c[0]+rand(-34,34);z=c[1]+rand(-26,26);}
      else{const road=choice(ROADS.filter(v=>Math.abs(v)<=180)),side=Math.random()<.5?-14.5:14.5,p=rand(-260,260);
        if(Math.random()<.5){x=road+side;z=p;}else{x=p;z=road+side;}}}
    else if(kind===4){const lm=choice(LANDMARKS),a=rand(Math.PI*2),rr=rand(lm.r*.5,lm.r+24);
      x=lm.x+Math.cos(a)*rr;z=lm.z+Math.sin(a)*rr;}
    else if(Math.random()<.5){x=rand(-235,-165);z=rand(-260,-165);} // west residential
    else{x=rand(195,355);z=rand(195,355);} // danchi south-east
    if(!isWaterAt(x,z)&&x>GEO.bayX+18&&Math.abs(x)<445&&Math.abs(z)<445)return [x,z];
  }
  return randomSidewalkPoint();
}
let pedTimeTimer=0;
function updatePedTimeMix(dt){
  pedTimeTimer-=dt;if(pedTimeTimer>0)return;pedTimeTimer=2.2;
  const hour=worldState.hour;
  let budget=4; // gradual: at most 4 activate/deactivate per tick
  for(const zone of PED_ZONES){
    const members=peds.filter(p=>p.zone===zone);
    const target=Math.round(members.length*pedActiveFraction(zone,hour));
    let active=members.filter(p=>p.active).length;
    if(active>target){
      for(const ped of members){
        if(budget<=0||active<=target)break;
        if(!ped.active||ped.dead||ped.hasDog||ped.flee>0)continue;
        if(ped.group.position.distanceToSquared(player.pos)<7225)continue; // never vanish near the player
        ped.active=false;ped.group.visible=false;
        ped.group.position.set(2400+peds.indexOf(ped)*3,-5,2400); // parked off-map
        active--;budget--;
      }
    }else if(active<target){
      for(const ped of members){
        if(budget<=0||active>=target)break;
        if(ped.active||ped.dead)continue;
        let placed=false;
        for(let tries=0;tries<6&&!placed;tries++){
          const [x,z]=ped.zone==='residential'&&ped.ward?wardSidewalkPoint(DISTRICT_BY_ID[ped.ward]):pedAnchorPoint(hour);
          if(Math.hypot(x-player.pos.x,z-player.pos.z)<55)continue; // no pop-in
          ped.group.position.set(x,0,z);placed=true;
        }
        if(!placed)continue;
        ped.active=true;ped.hp=100;ped.fall=0;ped.flee=0;ped.panic=0;ped.currentSpeed=0;
        active++;budget--;
      }
    }
  }
  // Drift: one far-away person per tick relocates to a time-appropriate
  // anchor, so the distribution itself follows the hour (station fronts in
  // the morning, shopping streets at noon, entertainment centre at night).
  const far=peds.filter(p=>p.active&&!p.dead&&p.flee<=0&&!p.hasDog&&
    p.group.position.distanceToSquared(player.pos)>12100);
  if(far.length){
    const ped=choice(far);
    const [x,z]=ped.zone==='residential'&&ped.ward?wardSidewalkPoint(DISTRICT_BY_ID[ped.ward]):pedAnchorPoint(hour);
    if(Math.hypot(x-player.pos.x,z-player.pos.z)>70)ped.group.position.set(x,0,z);
  }
  cityStats.pedActive=peds.filter(p=>p.active).length;
}
window.__pedStats=()=>({total:peds.length,active:peds.filter(p=>p.active).length,
  byZone:Object.fromEntries(PED_ZONES.map(z=>[z,peds.filter(p=>p.zone===z&&p.active).length+'/'+peds.filter(p=>p.zone===z).length]))});
let pedFrame=0;
function updatePeds(dt){
  updatePedTimeMix(dt);
  pedFrame++;
  const nowSec=performance.now()/1000;reportCd=Math.max(0,reportCd-dt);recordCd=Math.max(0,recordCd-dt);
  for(const person of stationPeople){
    if(person.victim?.dead)continue; // updateVictims owns the fallen/gone state
    const near=person.rig.group.position.distanceToSquared(player.pos)<14400||player.station===person.station;
    person.rig.group.visible=near;
    if(near&&!(person.victim&&person.victim.panic>0)){
      // Waiting passengers glance down the platform for the train, or at a phone.
      const trainNear=trains.some(t=>t.line===person.station.line&&t.cars[0].group.position.distanceToSquared(person.rig.group.position)<19600);
      poseHuman(person.rig,{phase:person.phase,speed:0,moving:0,idle:nowSec+person.phase,lookYaw:trainNear?Math.sin(nowSec*.9+person.phase)*.45:Math.sin(nowSec*.45+person.phase)*.22,lookPitch:person.phone&&!trainNear?.28:0});
      if(person.phone){person.phone.visible=!trainNear;
        if(!trainNear){person.rig.shoulderL.rotation.set(-.48,.10,-.16);person.rig.elbowL.rotation.set(-1.18,0,-.06);person.rig.wristL.rotation.set(-.25,0,0);}}
    }
  }
  let pedIndex=0;
  const nearPeds=peds.filter(p=>p.active&&!p.dead&&p.group.position.distanceToSquared(player.pos)<900); // v68 separation pair checks
  for(const ped of peds){
    pedIndex++;
    const g=ped.group;
    const distSq=g.position.distanceToSquared(player.pos);
    const lod=distSq<2025?2:distSq<8100?1:0; // detail <45m, medium <90m, silhouette beyond
    if(!ped.active){g.visible=false;continue;} // v65: off-duty at this hour (parked off-map)
    g.visible=distSq<[28900,19600,13225,8100][qualityLevel]||ped.dead; // v71: visible 170/140/115/90m by quality (fog covers the pop)
    if(lod!==ped.detail){ped.detail=lod;ped.rig.setDetail(lod===2,lod>=1);}
    const wantShadow=distSq<2025; // v71 real cast shadows within ~45m; contact blob beyond
    if(wantShadow!==ped.shadowCast){ped.shadowCast=wantShadow;ped.rig.setCastShadow(wantShadow);}
    if(ped.dead){
      if(ped.umbrella)ped.umbrella.visible=false;
      if(ped.phone)ped.phone.visible=false;
      ped.fall=Math.min(1,ped.fall+dt*2.15);g.rotation.x=0;g.rotation.z=0;
      ped.deadT=(ped.deadT??45)-dt;
      if(ped.deadT>2.2)g.position.y=0;
      else if(ped.deadT>0)g.position.y=-(2.2-ped.deadT)*.55; // body is taken away / fades out
      else{
        // A new person spawns far from the player, never the same body
        // getting back up where it fell.
        let rx=0,rz=0;
        for(let tries=0;tries<10;tries++){[rx,rz]=randomSidewalkPoint();
          if(Math.hypot(rx-player.pos.x,rz-player.pos.z)>130)break;}
        g.position.set(rx,0,rz);g.rotation.set(0,ped.angle,0);
        ped.dead=false;ped.gone=false;ped.hp=100;ped.fall=0;ped.flee=0;ped.panic=0;ped.crouch=0;ped.stumble=0;ped.currentSpeed=0;
        poseHuman(ped.rig,{phase:ped.phase,speed:.4,moving:1,idle:0});
        continue;
      }
      poseHuman(ped.rig,{phase:ped.phase,speed:0,moving:0,fall:ped.fall,idle:0});continue;
    }
    // v72 load guard: beyond ~110m, alternate frames only advance
    // position (double step); the other frame runs the full update.
    if(distSq>12100&&ped.flee<=0&&(pedFrame+pedIndex)%2!==0){
      g.position.x+=Math.sin(ped.moveAngle??ped.angle)*(ped.currentSpeed||ped.speed)*dt*2;
      g.position.z+=Math.cos(ped.moveAngle??ped.angle)*(ped.currentSpeed||ped.speed)*dt*2;
      if(Math.abs(g.position.x)>445||Math.abs(g.position.z)>445){ped.dir*=-1;ped.angle+=Math.PI;ped.moveAngle=ped.angle;g.position.x=clamp(g.position.x,-442,442);g.position.z=clamp(g.position.z,-442,442);}
      continue;
    }
    ped.flee=Math.max(0,ped.flee-dt);ped.panic=Math.max(0,(ped.panic||0)-dt);ped.crouch=Math.max(0,(ped.crouch||0)-dt);ped.stumble=Math.max(0,(ped.stumble||0)-dt);ped.recordT=Math.max(0,(ped.recordT||0)-dt);ped.reportT=Math.max(0,(ped.reportT||0)-dt);
    let speed=ped.speed*(worldState.rainAmount>.35&&ped.flee<=0?1.16:1),angle=ped.angle;
    if(ped.recordT>0||ped.reportT>0){speed=0;angle=Math.atan2(player.pos.x-g.position.x,player.pos.z-g.position.z);ped.angle=angle;if(distSq<144&&(ped.recordT>0||ped.reportT>0)){ped.recordT=0;ped.reportT=0;ped.flee=rand(2.5,4);ped.fleeAngle=Math.atan2(g.position.x-player.pos.x,g.position.z-player.pos.z);}}
    if(ped.crouch>0)speed=0;
    else if(ped.flee>0)speed=4.85;
    // dodge the player's car / nearby fast traffic
    if(player.mode==='drive'&&player.car&&Math.abs(player.car.speed)>7){
      const d=g.position.distanceTo(player.car.group.position);
      if(d<16&&d>2.2){ped.flee=Math.max(ped.flee,1.4);ped.panic=Math.max(ped.panic,1.6);
        ped.fleeAngle=Math.atan2(g.position.x-player.car.group.position.x,g.position.z-player.car.group.position.z)+choice([-1,1])*rand(.5,1.05);ped.angle=ped.fleeAngle;angle=ped.angle;}
      else if(d<=2.2&&Math.abs(player.car.speed)<=12&&ped.stumble<=0){ped.stumble=1.1;ped.crouch=.55;}
    }
    else if(ped.flee>0&&ped.fleeAngle!==undefined){
      // Keep running away from the threat instead of snapping back to a sidewalk axis.
      angle=ped.fleeAngle;ped.angle=angle;
    }else{
      // Walk along sidewalks, occasionally turn at crossings
      if(Math.random()<dt*.025){ped.axis=ped.axis==='x'?'z':'x';ped.dir=Math.random()<.5?1:-1;}
      angle=ped.axis==='z'?(ped.dir>0?0:Math.PI):(ped.dir>0?Math.PI/2:-Math.PI/2);
      ped.angle=angle;
    }
    // Wait at the kerb while cross traffic has green, looking left/right.
    ped.waiting=false;
    if(ped.flee<=0&&ped.panic<=0&&ped.crouch<=0&&distSq<40000){
      const phase=signalPhase(nowSec);
      const crossAxis=ped.axis==='z'?'ew':'ns';
      const coord=ped.axis==='z'?g.position.z:g.position.x;
      let nearestRoad=1e9,roadDiff=0;for(const r of ROADS){const d=r-coord;if(Math.abs(d)<nearestRoad){nearestRoad=Math.abs(d);roadDiff=d;}}
      const headingToRoad=roadDiff*ped.dir>0;
      if(nearestRoad>11.5&&nearestRoad<16.5&&phase[crossAxis]!=='red'&&headingToRoad){speed=0;ped.waiting=true;}
    }
    ped.pause=Math.max(0,(ped.pause||0)-dt);ped.pauseCd=Math.max(0,(ped.pauseCd||0)-dt);if(ped.recordT>0||ped.reportT>0)ped.pause=0;
    if(ped.flee>0||ped.panic>0)ped.pause=0;
    else if(ped.crouch<=0&&!ped.waiting&&ped.pause<=0&&ped.pauseCd<=0&&distSq<40000&&Math.random()<dt*.014){ped.pause=rand(1.6,3.6);ped.pauseCd=rand(9,22);}
    if(ped.pause>0&&ped.flee<=0)speed=0;
    const prevPedSpeed=ped.currentSpeed||0;
    const accelRate=speed>prevPedSpeed?(ped.flee>0?4.6:2.4):6.5;
    ped.currentSpeed=lerp(prevPedSpeed,speed,1-Math.exp(-accelRate*dt));
    ped.accelLean=lerp(ped.accelLean||0,clamp((ped.currentSpeed-prevPedSpeed)/Math.max(dt,.001)/5,-1,1),1-Math.exp(-6*dt));
    if(speed===0&&ped.currentSpeed<.04)ped.currentSpeed=0;
    speed=ped.currentSpeed;
    ped.moveAngle=angleLerp(ped.moveAngle??angle,angle,1-Math.exp(-(ped.flee>0?7:3.6)*dt));
    // Just punched: stagger in place for a beat, then flee. Knockback
    // velocity carries the body back smoothly and decays.
    const reactAge=ped.rig.hitReactAt!==undefined?performance.now()/1000-ped.rig.hitReactAt:9;
    const stagger=reactAge<.38?clamp(reactAge/.38,0,1):1;
    g.position.x+=Math.sin(ped.moveAngle)*speed*stagger*dt+(ped.kbX||0)*dt;
    g.position.z+=Math.cos(ped.moveAngle)*speed*stagger*dt+(ped.kbZ||0)*dt;
    const kbDecay=Math.exp(-6.5*dt);ped.kbX=(ped.kbX||0)*kbDecay;ped.kbZ=(ped.kbZ||0)*kbDecay;
    // Gentle separation so pedestrians do not walk through each other/player.
    if(distSq<625){
      for(const other of nearPeds){
        if(other===ped)continue;
        const dx=g.position.x-other.group.position.x,dz=g.position.z-other.group.position.z,d2=dx*dx+dz*dz;
        if(d2>.0001&&d2<1.25){const d=Math.sqrt(d2),push=(1.12-d)*dt*1.45;g.position.x+=dx/d*push;g.position.z+=dz/d*push;}
      }
      const pdx=g.position.x-player.pos.x,pdz=g.position.z-player.pos.z,pd2=pdx*pdx+pdz*pdz;
      if(player.mode==='walk'&&pd2>.0001&&pd2<1.1){const d=Math.sqrt(pd2),push=(1.05-d)*dt*2.1;g.position.x+=pdx/d*push;g.position.z+=pdz/d*push;}
    }
    if(Math.abs(g.position.x)>445||Math.abs(g.position.z)>445){ped.dir*=-1;ped.angle+=Math.PI;g.position.x=clamp(g.position.x,-442,442);g.position.z=clamp(g.position.z,-442,442);}
    if(distSq>19600&&ped.flee<=0){continue;} // simplified far update beyond ~140m (no posing/collision)
    resolveCollisions(g.position,.55,false);
    g.rotation.y=angleLerp(g.rotation.y,ped.moveAngle,1-Math.exp(-(ped.flee>0?10:5)*dt));
    g.rotation.x=0;g.rotation.z=0;g.position.y=0;
    const pedRun=clamp((speed-2.02)/2.58,0,1);ped.phase+=dt*Math.PI*gaitCadence(speed,pedRun)*(ped.stride||1);
    ped.rig.crouchAmt=lerp(ped.rig.crouchAmt,ped.crouch>0?1:0,1-Math.exp(-8*dt));
    const handsUp=ped.panic>0&&ped.crouch>0?1:0;
    // Pose throttling: near people every frame, mid every 3rd, far every 6th.
    const poseEvery=distSq<625?1:distSq<3600?3:6; // v71 pose throttling starts closer
    if((pedFrame+pedIndex)%poseEvery===0)poseHuman(ped.rig,{
      phase:ped.phase,speed:clamp(speed/4.85,0,1.10),actualSpeed:speed,moving:clamp(speed/1.25,0,1),run:pedRun,dt,
      crouch:ped.rig.crouchAmt,handsUp,lean:ped.lean||0,accel:ped.accelLean||0,fatigue:ped.flee>0?.35:ped.panic>0?.18:0,lookYaw:(ped.waiting||ped.pause>0)?Math.sin(nowSec*1.7+ped.phase)*.55:(ped.panic>0||(player.mode==='walk'&&distSq<72))?clamp(((Math.atan2(player.pos.x-g.position.x,player.pos.z-g.position.z)-ped.moveAngle+Math.PI*3)%(Math.PI*2))-Math.PI,-.65,.65):0,
      stumble:ped.stumble>0?clamp(ped.stumble,0,1):0,idle:performance.now()/1000,talk:(ped.talkT||0)>0?1:0
    });
    ped.talkT=Math.max(0,(ped.talkT||0)-dt);
    if(ped.phone){
      const filming=ped.recordT>0,calling=ped.reportT>0;const looking=(filming||calling||(ped.flee<=0&&ped.panic<=0&&ped.crouch<=0))&&lod>=1&&!(ped.umbrella&&ped.umbrella.visible&&!filming);
      ped.phone.visible=looking;
      if(looking){
        if(filming){ // both hands up, phone horizontal, facing the incident
          ped.rig.shoulderL.rotation.set(-1.18,.12,-.22);ped.rig.elbowL.rotation.set(-.34,0,-.08);ped.rig.wristL.rotation.set(-.18,0,0);
          ped.rig.shoulderR.rotation.set(-1.18,-.12,.22);ped.rig.elbowR.rotation.set(-.34,0,.08);ped.rig.wristR.rotation.set(-.18,0,0);
          if(recordCd<=0&&distSq<3600){recordCd=7;message('通行人がスマホで動画を撮っている',1.8);}
        }else if(calling){ // phone to ear, other hand gesturing
          ped.rig.shoulderL.rotation.set(-.62,.34,-.72);ped.rig.elbowL.rotation.set(-2.18,0,-.18);ped.rig.wristL.rotation.set(-.2,0,0);
          ped.rig.shoulderR.rotation.set(-.55+Math.sin(nowSec*7+ped.phase)*.18,0,.28);ped.rig.elbowR.rotation.set(-.75,0,.06);
        }else{ // left hand holds the phone up, head tilts down
          ped.rig.shoulderL.rotation.set(-.48,.10,-.16);ped.rig.elbowL.rotation.set(-1.18,0,-.06);ped.rig.wristL.rotation.set(-.25,0,0);
          ped.rig.neck.rotation.x+=.30;ped.rig.head.rotation.x+=.22;
        }
      }
    }
    if(ped.umbrella){
      const open=worldState.rainAmount>.32&&ped.crouch<=0&&ped.panic<=0&&lod>=1;
      ped.umbrella.visible=open;
      if(open){ // right arm holds the shaft instead of swinging
        ped.rig.shoulderR.rotation.set(-.52,.06,.30);
        ped.rig.elbowR.rotation.set(-.78,0,.05);
        ped.rig.wristR.rotation.set(-.12,0,.04);
        ped.umbrella.rotation.z=-.10-worldState.windGust*.22+Math.sin(ped.phase)*.035;ped.umbrella.rotation.x=.14*worldState.rainAmount+worldState.wind*.10+Math.sin(ped.phase*.7)*.02;
      }
    }
    // Run over by player's car / knocked down by player's bicycle
    if(player.mode==='drive'&&player.car&&Math.abs(player.car.speed)>4.5&&g.position.distanceTo(player.car.group.position)<1.85&&Math.abs(g.position.y-player.car.group.position.y)<2){
      puff(g.position.clone().add(new THREE.Vector3(0,.8,0)),0x9e2a2a,12,2.4);noiseBurst(.2,.24,520);shake=Math.min(1,shake+.35);
      killPed(ped,'car');player.car.speed*=.82;
    }else if(player.mode==='bike'&&Math.abs(player.bikeSpeed)>5.5&&g.position.distanceTo(player.pos)<1.15&&Math.abs(g.position.y-player.pos.y)<2){
      puff(g.position.clone().add(new THREE.Vector3(0,.8,0)),0x9e2a2a,8,1.8);noiseBurst(.16,.18,520);shake=Math.min(1,shake+.25);
      killPed(ped,'bike');player.bikeSpeed*=.55;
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
      pc.group.position.addScaledVector(away,(3.6-d)*(car.wrecked?1:.65));
      if(!car.wrecked)car.group.position.addScaledVector(away,-(3.6-d)*.35); // v84 wreck stays put
      if(Math.abs(pc.speed)>9){
        const impact=pc.group.position.clone().add(car.group.position).multiplyScalar(.5);impact.y+=.75;
        puff(impact,0xffd27a,16,3.6);puff(impact,0xdddddd,12,2.4);puff(impact,0x333333,7,1.7);
        impactRing(impact,away,0xffd27a,.55);addGroundDecal(new THREE.Vector3(impact.x,.04,impact.z),'scorch',1.15);
        noiseBurst(.26,.30,600);noiseBurst(.14,.18,1900);shake=Math.min(1,shake+.55);
        const hitAmt=8+Math.abs(pc.speed)*1.05;damageCar(car,hitAmt,impact,'crash');damageCar(pc,hitAmt*.8,impact,'crash');damagePlayer(3,'車が大破した。'); // v68
        if(!car.wrecked){car.speed=(car.speed||0)-pc.speed*.28;car.angle+=rand(-.22,.22);}else car.speed=0; // v84
        if(car.police){if(player.wanted>0)noteResistance('警察車両にぶつけた');
          else witnessCrime(impact,{key:'policeCar',stars:1,cap:3,sound:48,label:'パトカーにぶつかるところ',victimDriver:car.occupied,driverCar:car,excludeCar:car});}
        else if(Math.abs(pc.speed)>24)witnessCrime(impact,{key:'severeCrash',stars:1,cap:2,sound:50,label:'大事故',victimDriver:car.occupied,driverCar:car,excludeCar:car});
        else trafficWarning('接触事故！気をつけて');
        pc.speed*=.45;pc.slip=clamp((pc.slip||0)+rand(-.28,.28),-.65,.65);
        addCombo('衝突！',120);
      }
    }
  }
  // burning / smoke / explosion handled by updateVehicleDamage + damageCar
}

let hornCd=8,audioBedT=0; // v71 audio bed sampling throttle
// Animals are not invincible: cats, dogs, pigeons and gulls share one
// hit/flee/fall/respawn system with invisible raycast proxies.
// Declared before the birds block below, which registers gulls at load:
// registering before this const initialized threw a TDZ ReferenceError,
// aborting module load before animate() (HUD only, black screen).
const animals=[];
// Gulls/pigeons circling the bay and rivers; simple two-triangle wings, no textures.
const birds=[];
{
  const birdMat=new THREE.MeshBasicMaterial({color:0xf2f4f2,side:THREE.DoubleSide});
  const wingGeo=new THREE.BufferGeometry();
  wingGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array([0,0,.28, 1.15,0,-.18, 0,0,-.30]),3));
  wingGeo.computeVertexNormals();
  const centers=[[-405,42,-120],[-398,52,150],[40,46,-382],[-160,40,398],[292,44,-40]];
  for(let i=0;i<22;i++){
    const g=new THREE.Group();
    const wl=new THREE.Mesh(wingGeo,birdMat),wr=new THREE.Mesh(wingGeo,birdMat);
    wr.scale.x=-1;g.add(wl,wr);scene.add(g);
    const c=centers[i%centers.length];
    const bird={g,wl,wr,cx:c[0]+rand(-25,25),cy:c[1]+rand(-7,9),cz:c[2]+rand(-25,25),r:rand(24,68),a:rand(Math.PI*2),speed:rand(.10,.22)*(Math.random()<.5?1:-1),flap:rand(7,10),phase:rand(10)};birds.push(bird);registerAnimal(bird,'bird',20,.30);
  }
}
function updateBirds(dt,now,day){
  const visible=day>.28&&worldState.rainAmount<.45;
  for(const b of birds){
    if(b.animal&&b.animal.dead)continue;
    b.g.visible=visible;if(!visible)continue;
    b.a+=dt*b.speed;
    const x=b.cx+Math.cos(b.a)*b.r,z=b.cz+Math.sin(b.a)*b.r;
    b.g.position.set(x,b.cy+Math.sin(now*.7+b.phase)*2.2,z);
    b.g.rotation.y=Math.atan2(-Math.sin(b.a)*Math.sign(b.speed),Math.cos(b.a)*Math.sign(b.speed))+Math.PI/2;
    const flap=Math.sin(now*b.flap+b.phase)*.62;
    b.wl.rotation.z=flap;b.wr.rotation.z=-flap;
  }
}
function registerAnimal(obj,kind,hp,height,home){
  const proxyMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});proxyMat.colorWrite=false;
  const proxy=new THREE.Mesh(new THREE.BoxGeometry(height*1.5,height*1.7,height*2.1),proxyMat);
  proxy.position.y=height*.85;proxy.castShadow=false;proxy.receiveShadow=false;obj.g.add(proxy);
  const a={obj,kind,hp,maxHp:hp,height,dead:false,deadT:0,gone:false,fall:0,panic:0,home:home||obj.g.position.clone()};
  proxy.userData.animal=a;shootables.push(proxy);animals.push(a);obj.animal=a;return a;
}
function hitAnimal(a,amount,cause='gun'){
  if(!a||a.dead)return false;
  a.hp-=amount;a.panic=4;
  const pos=a.obj.g.position.clone();pos.y+=a.height;
  puff(pos,0x9e2a2a,cause==='punch'?4:9,1.8);noiseBurst(.09,.14,700);
  if(a.kind==='cat')beep(880,.22,'sine',.05,-420);
  else if(a.kind==='dog'){beep(420,.12,'sine',.06,-180);setTimeout(()=>beep(380,.1,'sine',.05,-160),140);}
  else beep(1150,.1,'sine',.035,-500);
  if(a.hp<=0){
    a.dead=true;a.deadT=rand(35,50);a.gone=false;a.fall=0;
    witnessCrime(pos,{key:'animal',stars:1,cap:2,sound:cause==='gun'?62:22,label:'動物を倒すところ'});
    message(a.kind==='cat'?'猫を倒した':a.kind==='dog'?'犬を倒した':'鳥を倒した');
    showHitmarker(true);addCombo('倒した！',250);panicAround(pos,26,cause);return true;
  }
  showHitmarker(false);addCombo('命中！',80);
  witnessCrime(pos,{key:'animal',stars:1,cap:2,sound:cause==='gun'?62:22,label:'動物を襲うところ'});
  panicAround(pos,24,cause);return false;
}
function updateAnimals(dt){
  for(const a of animals){
    const g=a.obj.g;
    if(a.dead){
      a.fall=Math.min(1,a.fall+dt*2.6);
      g.rotation.z=a.fall*1.45; // falls on its side, stays down
      if(a.kind==='bird')g.position.y=Math.max(0,g.position.y-dt*7);
      a.deadT-=dt;
      if(a.deadT<=0&&!a.gone){a.gone=true;g.visible=false;}
      if(a.gone&&g.position.distanceToSquared(player.pos)>19600){
        a.dead=false;a.gone=false;a.hp=a.maxHp;a.fall=0;a.panic=0;g.rotation.z=0;
        if(a.kind==='cat'||a.kind==='pigeon'){g.position.copy(a.home);g.position.y=0;}
        g.visible=true;
      }
      continue;
    }
    a.panic=Math.max(0,a.panic-dt);
    // run over by car / bicycle
    if(player.mode==='drive'&&player.car&&Math.abs(player.car.speed)>4.5&&g.position.distanceTo(player.car.group.position)<1.7&&Math.abs(g.position.y-player.car.group.position.y)<2){
      hitAnimal(a,999,'car');player.car.speed*=.94;
    }else if(player.mode==='bike'&&Math.abs(player.bikeSpeed)>5.5&&g.position.distanceTo(player.pos)<1.05){
      hitAnimal(a,999,'bike');player.bikeSpeed*=.7;
    }
  }
}
// Street cats wandering the sidewalks; they sit and watch, then trot off if rushed.
const cats=[];
{
  const coats=[0x8a6a4a,0x3a3a3e,0xd8d2c4,0xb07a3e,0x6e6e72,0xe8e4da,0x54443a,0xc9a06a];
  const darkMatC=stdMat(0x1c1a18,.55);
  const pinkMatC=stdMat(0xc98a8a,.6);
  for(let i=0;i<8;i++){
    const coat=new THREE.MeshStandardMaterial({color:coats[i%coats.length],roughness:.92});
    const g=new THREE.Group();
    const body=new THREE.Group();body.position.y=.27;g.add(body);
    const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.105,.30,6,12),coat);
    torso.rotation.x=Math.PI/2;torso.scale.set(.92,1,1.08);torso.castShadow=true;body.add(torso);
    const chest=new THREE.Mesh(new THREE.SphereGeometry(.105,12,10),coat);
    chest.position.set(0,.015,.17);chest.scale.set(.95,1,1.1);body.add(chest);
    for(let s=0;s<3;s++){ // tabby patches along the back
      const patch=new THREE.Mesh(new THREE.SphereGeometry(.085,10,8),darkMatC);
      patch.position.set((s%2?.035:-.035),.075,.10-s*.13);patch.scale.set(.9,.38,1.15);body.add(patch);
    }
    const headG=new THREE.Group();headG.position.set(0,.10,.32);body.add(headG);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.098,14,12),coat);
    head.scale.set(1,.92,.95);head.castShadow=true;headG.add(head);
    const muzzle=new THREE.Mesh(new THREE.SphereGeometry(.052,10,8),coat);
    muzzle.position.set(0,-.028,.075);muzzle.scale.set(1.15,.72,.9);headG.add(muzzle);
    const nose=new THREE.Mesh(new THREE.SphereGeometry(.013,8,6),pinkMatC);
    nose.position.set(0,-.018,.122);nose.scale.set(1.3,.7,.6);headG.add(nose);
    for(const side of[-1,1]){
      const ear=new THREE.Mesh(new THREE.ConeGeometry(.038,.085,4),coat);
      ear.position.set(side*.058,.095,-.012);ear.rotation.z=-side*.22;ear.rotation.y=Math.PI/4;headG.add(ear);
      const inner=new THREE.Mesh(new THREE.ConeGeometry(.020,.05,4),pinkMatC);
      inner.position.set(side*.058,.088,.012);inner.rotation.z=-side*.22;inner.rotation.y=Math.PI/4;headG.add(inner);
      const eye=new THREE.Mesh(new THREE.SphereGeometry(.0145,8,8),darkMatC);
      eye.position.set(side*.040,.018,.082);eye.scale.set(.75,1.25,.55);headG.add(eye);
    }
    const legs=[];
    for(const [lx,lz] of [[-.065,.16],[.065,.16],[-.07,-.17],[.07,-.17]]){
      const hip=new THREE.Group();hip.position.set(lx,-.05,lz);body.add(hip);
      const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.027,.13,4,8),coat);
      leg.position.y=-.10;leg.castShadow=true;hip.add(leg);
      const paw=new THREE.Mesh(new THREE.SphereGeometry(.032,8,6),coat);
      paw.position.set(0,-.205,.018);paw.scale.set(1,.55,1.35);hip.add(paw);
      legs.push(hip);
    }
    const tailBase=new THREE.Group();tailBase.position.set(0,.045,-.27);body.add(tailBase);
    let tailParent=tailBase;const tailSegs=[];
    for(let s=0;s<3;s++){
      const seg=new THREE.Group();seg.position.set(0,s? .11:0,s?0:-.02);tailParent.add(seg);
      const m=new THREE.Mesh(new THREE.CapsuleGeometry(.024-s*.004,.09,4,8),s===2?darkMatC:coat);
      m.position.y=.055;seg.add(m);tailSegs.push(seg);tailParent=seg;
    }
    tailBase.rotation.x=-.55;
    const [x,z]=randomSidewalkPoint();g.position.set(x,0,z);scene.add(g);
    const cat={g,body,headG,legs,tailBase,tailSegs,angle:rand(Math.PI*2),phase:rand(10),
      tx:x,tz:z,state:'sit',timer:rand(1,5),speed:0,meowCd:rand(4,14)};
    cats.push(cat);registerAnimal(cat,'cat',42,.34);
  }
}
function updateCats(dt,now){
  for(const cat of cats){
    if(cat.animal&&cat.animal.dead)continue;
    if(!cat.g.visible)continue;
    const p=cat.g.position;
    const dxp=p.x-player.pos.x,dzp=p.z-player.pos.z,distP=Math.hypot(dxp,dzp);
    const threat=(cat.animal&&cat.animal.panic>0)||(started&&((distP<7&&((player.mode==='drive'||(player.mode==='bike'&&Math.abs(player.bikeSpeed)>5))||player.runAmount>.45||now-lastShot<1.2))||(distP<13&&now-lastHorn<1.0)));
    cat.timer-=dt;cat.meowCd-=dt;
    let targetSpeed=0;
    if(threat){cat.state='flee';cat.timer=Math.max(cat.timer,.9);
      cat.tx=p.x+dxp/(distP||1)*26;cat.tz=p.z+dzp/(distP||1)*26;}
    else if(cat.timer<=0){
      if(cat.state==='sit'||cat.state==='flee'){
        cat.state='walk';cat.timer=rand(5,11);
        for(let tries=0;tries<10;tries++){
          const a=rand(Math.PI*2),d=rand(9,30);
          const nx=clamp(p.x+Math.cos(a)*d,-430,430),nz=clamp(p.z+Math.sin(a)*d,-430,430);
          if(!isWaterAt(nx,nz)&&nx>GEO.bayX+18){cat.tx=nx;cat.tz=nz;break;}
        }
      }else{cat.state='sit';cat.timer=rand(3,8);}
    }
    if(cat.state!=='sit'){
      const dx=cat.tx-p.x,dz=cat.tz-p.z,dist=Math.hypot(dx,dz);
      if(dist<1.2&&cat.state==='walk'){cat.state='sit';cat.timer=rand(3,8);}
      else{
        const want=Math.atan2(dx,dz);
        let diff=want-cat.angle;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
        cat.angle+=clamp(diff,-dt*3.4,dt*3.4);
        targetSpeed=cat.state==='flee'?3.4:1.0;
      }
    }
    cat.speed=lerp(cat.speed,targetSpeed,dt*4.5);
    p.x+=Math.sin(cat.angle)*cat.speed*dt;p.z+=Math.cos(cat.angle)*cat.speed*dt;
    if(isWaterAt(p.x,p.z)){p.x-=Math.sin(cat.angle)*cat.speed*dt*2;p.z-=Math.cos(cat.angle)*cat.speed*dt*2;cat.angle+=Math.PI*.8;}
    cat.g.rotation.y=cat.angle;
    const moving=clamp(cat.speed/1.0,0,1),trot=clamp((cat.speed-1.2)/2.2,0,1);
    cat.phase+=dt*(4.5+cat.speed*3.4);
    const swing=Math.sin(cat.phase)*(.5+.25*trot)*moving;
    cat.legs[0].rotation.x=swing;cat.legs[3].rotation.x=swing;
    cat.legs[1].rotation.x=-swing;cat.legs[2].rotation.x=-swing;
    const sitAmt=cat.state==='sit'?1:0;
    cat.body.position.y=lerp(cat.body.position.y,.27-sitAmt*.055+Math.abs(Math.sin(cat.phase))*.018*moving,dt*6);
    cat.body.rotation.x=lerp(cat.body.rotation.x,-sitAmt*.42,dt*5);
    if(sitAmt){cat.legs[2].rotation.x=1.15;cat.legs[3].rotation.x=1.15;cat.legs[0].rotation.x=.12;cat.legs[1].rotation.x=.12;}
    // Watch the player when sitting nearby; otherwise look around idly.
    let lookYaw=Math.sin(now*.35+cat.phase)*.35*(1-moving);
    if(started&&distP<11){
      let rel=Math.atan2(player.pos.x-p.x,player.pos.z-p.z)-cat.angle;
      while(rel>Math.PI)rel-=Math.PI*2;while(rel<-Math.PI)rel+=Math.PI*2;
      lookYaw=clamp(rel,-.85,.85);
    }
    cat.headG.rotation.y=lerp(cat.headG.rotation.y,lookYaw,dt*5);
    cat.headG.rotation.x=lerp(cat.headG.rotation.x,sitAmt*.30+Math.sin(cat.phase*2)*.03*moving,dt*5);
    cat.tailBase.rotation.z=Math.sin(now*1.6+cat.phase)*(sitAmt?.5:.22);
    cat.tailSegs[1].rotation.z=Math.sin(now*1.6+cat.phase-.7)*.35;
    cat.tailSegs[2].rotation.z=Math.sin(now*1.6+cat.phase-1.4)*.4;
    if(started&&cat.state==='sit'&&distP<3.2&&player.mode==='walk'&&cat.meowCd<=0){
      cat.meowCd=rand(9,20);beep(720,.28,'sine',.035,-260);
    }
  }
}

// Dogs on leashes with a few pedestrians: trot beside their owner, sniff when
// the owner pauses, wag, and bark once if the player rushes past.
const dogs=[];
{
  const coats=[0xb98a56,0x4a3a2c,0xe3dccb,0x8a5a34,0x2e2e33,0xc7a06a];
  const darkD=stdMat(0x1c1a18,.55);
  const pinkD=stdMat(0xc98a8a,.6);
  const collarMats=[0xc62828,0x1565c0,0x2e7d52,0xef6c00].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.6}));
  const owners=peds.filter((_,i)=>i%9===3).slice(0,6);owners.forEach(o=>o.hasDog=true); // v65: owners stay active
  owners.forEach((owner,i)=>{
    const coat=new THREE.MeshStandardMaterial({color:coats[i%coats.length],roughness:.94});
    const g=new THREE.Group();const body=new THREE.Group();body.position.y=.40;g.add(body);
    const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.145,.34,6,12),coat);
    torso.rotation.x=Math.PI/2;torso.scale.set(.9,1,1.05);torso.castShadow=true;body.add(torso);
    const chest=new THREE.Mesh(new THREE.SphereGeometry(.145,12,10),coat);
    chest.position.set(0,.01,.20);chest.scale.set(.92,1,1.05);body.add(chest);
    const headG=new THREE.Group();headG.position.set(0,.14,.38);body.add(headG);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.125,14,12),coat);
    head.scale.set(.92,.95,1);head.castShadow=true;headG.add(head);
    const snout=new THREE.Mesh(new THREE.CapsuleGeometry(.052,.075,5,10),coat);
    snout.position.set(0,-.035,.13);snout.rotation.x=Math.PI/2;headG.add(snout);
    const nose=new THREE.Mesh(new THREE.SphereGeometry(.026,9,7),darkD);
    nose.position.set(0,-.025,.20);nose.scale.set(1.15,.8,.7);headG.add(nose);
    const tongue=new THREE.Mesh(new THREE.BoxGeometry(.045,.012,.09),pinkD);
    tongue.position.set(0,-.095,.14);tongue.rotation.x=.35;headG.add(tongue);
    for(const side of[-1,1]){
      const ear=new THREE.Mesh(new THREE.CapsuleGeometry(.038,.10,4,8),coat);
      ear.position.set(side*.105,.035,-.015);ear.rotation.z=side*.38;headG.add(ear);
      const eye=new THREE.Mesh(new THREE.SphereGeometry(.017,8,8),darkD);
      eye.position.set(side*.052,.028,.098);headG.add(eye);
    }
    const collar=new THREE.Mesh(new THREE.TorusGeometry(.105,.020,8,18),collarMats[i%collarMats.length]);
    collar.position.set(0,.075,.30);collar.rotation.x=.5;body.add(collar);
    const legs=[];
    for(const [lx,lz] of [[-.085,.20],[.085,.20],[-.09,-.21],[.09,-.21]]){
      const hip=new THREE.Group();hip.position.set(lx,-.07,lz);body.add(hip);
      const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.034,.20,4,8),coat);
      leg.position.y=-.15;leg.castShadow=true;hip.add(leg);
      const paw=new THREE.Mesh(new THREE.SphereGeometry(.042,8,6),coat);
      paw.position.set(0,-.305,.025);paw.scale.set(1,.55,1.35);hip.add(paw);
      legs.push(hip);
    }
    const tailBase=new THREE.Group();tailBase.position.set(0,.08,-.34);body.add(tailBase);
    const tail=new THREE.Mesh(new THREE.CapsuleGeometry(.028,.17,4,8),coat);
    tail.position.y=.10;tailBase.add(tail);tailBase.rotation.x=-.75;
    const leashGeo=new THREE.BufferGeometry();
    leashGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
    const leash=new THREE.Line(leashGeo,new THREE.LineBasicMaterial({color:0x333333}));
    leash.frustumCulled=false;scene.add(leash);
    g.position.copy(owner.group.position);scene.add(g);
    const dog={g,body,headG,legs,tailBase,leash,owner,phase:rand(10),barkCd:rand(5,15),sniff:0};dogs.push(dog);registerAnimal(dog,'dog',65,.48);
  });
}
function updateDogs(dt,now){
  for(const dog of dogs){
    if(dog.animal&&dog.animal.dead){dog.leash.visible=false;continue;}
    const owner=dog.owner,op=owner.group.position;
    const near=op.distanceToSquared(player.pos)<40000;
    dog.g.visible=near;dog.leash.visible=near&&!owner.dead;
    if(!near)continue;
    const heading=owner.moveAngle??owner.angle;
    const sideX=Math.cos(heading),sideZ=-Math.sin(heading);
    const paused=(owner.currentSpeed||0)<.25&&owner.flee<=0;
    dog.sniff=lerp(dog.sniff,paused?1:0,1-Math.exp(-3*dt));
    const ahead=paused?.55:1.05,side=.85;
    const tx=op.x+Math.sin(heading)*ahead+sideX*side;
    const tz=op.z+Math.cos(heading)*ahead+sideZ*side;
    const p=dog.g.position;
    const k=1-Math.exp(-(owner.flee>0?7:4.2)*dt);
    p.x=lerp(p.x,tx,k);p.z=lerp(p.z,tz,k);p.y=0;
    dog.g.rotation.y=angleLerp(dog.g.rotation.y,heading,1-Math.exp(-6*dt));
    const speed=owner.currentSpeed||0,moving=clamp(speed/1.4,0,1);
    dog.phase+=dt*(5+speed*3.6);
    const swing=Math.sin(dog.phase)*.55*moving;
    dog.legs[0].rotation.x=swing;dog.legs[3].rotation.x=swing;
    dog.legs[1].rotation.x=-swing;dog.legs[2].rotation.x=-swing;
    dog.body.position.y=.40+Math.abs(Math.sin(dog.phase))*.022*moving;
    dog.body.rotation.x=dog.sniff*.16;
    dog.headG.rotation.x=dog.sniff*.72+Math.sin(now*2.2+dog.phase)*.05*dog.sniff;
    dog.headG.rotation.y=Math.sin(now*.8+dog.phase)*.18*(1-moving*.6);
    dog.tailBase.rotation.z=Math.sin(now*(owner.flee>0?13:8)+dog.phase)*(owner.flee>0?.25:.55);
    if(!owner.dead&&owner.flee<=0&&!(owner.umbrella&&owner.umbrella.visible)){
      owner.rig.shoulderR.rotation.set(-.42,.05,.22);
      owner.rig.elbowR.rotation.set(-.55,0,.04);
      owner.rig.wristR.rotation.set(-.15,0,.03);
    }
    // Leash from the owner's right hand area to the collar, with a slight sag.
    const pos=dog.leash.geometry.attributes.position;
    const hx=op.x+sideX*.34,hz=op.z+sideZ*.34;
    pos.setXYZ(0,hx,.92,hz);
    pos.setXYZ(1,p.x+Math.sin(heading)*.34,.58,p.z+Math.cos(heading)*.34);
    pos.needsUpdate=true;
    dog.barkCd-=dt;
    const distP=p.distanceTo(player.pos);
    if(started&&dog.barkCd<=0&&distP<4.2&&(player.runAmount>.45||player.mode==='bike'||now-lastHorn<1)){
      dog.barkCd=rand(10,22);
      beep(340,.10,'square',.045,-140);setTimeout(()=>beep(320,.09,'square',.04,-120),150);
    }
  }
}

// Pigeons pecking around the sidewalks; they burst into flight if rushed.
const pigeons=[];
{
  const bodyMats=[0x8d9299,0x6f757d,0xa8adb3,0x5d646e].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.92}));
  const neckMat=stdMat(0x2e7d6b,.55,.25);
  const darkP=stdMat(0x22242a,.6);
  const legMat=stdMat(0xb04a4a,.7);
  for(let i=0;i<16;i++){
    const mat=bodyMats[i%bodyMats.length];
    const g=new THREE.Group();
    const body=new THREE.Group();body.position.y=.17;g.add(body);
    const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.062,.11,5,10),mat);
    torso.rotation.x=Math.PI/2-.35;torso.castShadow=true;body.add(torso);
    const tail=new THREE.Mesh(new THREE.BoxGeometry(.085,.016,.13),darkP);
    tail.position.set(0,.035,-.14);tail.rotation.x=.38;body.add(tail);
    const headG=new THREE.Group();headG.position.set(0,.075,.10);body.add(headG);
    const neck=new THREE.Mesh(new THREE.CapsuleGeometry(.032,.045,4,8),neckMat);neck.position.y=.01;headG.add(neck);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.040,11,9),mat);head.position.set(0,.055,.018);headG.add(head);
    const beak=new THREE.Mesh(new THREE.ConeGeometry(.011,.04,7),darkP);
    beak.position.set(0,.048,.062);beak.rotation.x=Math.PI/2;headG.add(beak);
    for(const side of[-1,1]){
      const eye=new THREE.Mesh(new THREE.SphereGeometry(.007,7,6),basicMat(0xd84a2a));
      eye.position.set(side*.030,.066,.038);headG.add(eye);
    }
    const wings=[];
    for(const side of[-1,1]){
      const wing=new THREE.Group();wing.position.set(side*.045,.045,-.01);body.add(wing);
      const wm=new THREE.Mesh(new THREE.BoxGeometry(.17,.012,.13),mat);
      wm.position.set(side*.085,0,-.015);wm.castShadow=true;wing.add(wm);wings.push(wing);
      const leg=new THREE.Mesh(new THREE.CylinderGeometry(.006,.006,.15,5),legMat);
      leg.position.set(side*.028,-.10,.01);body.add(leg);
    }
    const [x,z]=randomSidewalkPoint();g.position.set(x,0,z);scene.add(g);
    const pg={g,body,headG,wings,angle:rand(Math.PI*2),phase:rand(10),state:'peck',timer:rand(1,5),
      tx:x,tz:z,vy:0,flyT:0,homeX:x,homeZ:z};
    pigeons.push(pg);registerAnimal(pg,'pigeon',24,.20);
  }
}
function updatePigeons(dt,now){
  for(const pg of pigeons){
    if(pg.animal&&pg.animal.dead)continue;
    if(!pg.g.visible)continue;
    const p=pg.g.position;
    const dxp=p.x-player.pos.x,dzp=p.z-player.pos.z,distP=Math.hypot(dxp,dzp);
    pg.timer-=dt;
    const rushed=pg.state!=='fly'&&((pg.animal&&pg.animal.panic>0)||(started&&((distP<5.5&&((player.mode==='drive'||(player.mode==='bike'&&Math.abs(player.bikeSpeed)>5))||player.runAmount>.4||now-lastShot<1.4||distP<1.6))||(distP<12&&now-lastHorn<1.0))));
    if(rushed){
      pg.state='fly';pg.flyT=rand(2.6,4.2);pg.vy=rand(2.6,3.6);
      pg.angle=Math.atan2(dxp,dzp)+rand(-.7,.7);
      if(Math.random()<.6)beep(rand(900,1250),.09,'sine',.018,-320); // wing flutter chirp
    }
    if(pg.state==='fly'){
      pg.flyT-=dt;
      const speed=7.5;
      p.x+=Math.sin(pg.angle)*speed*dt;p.z+=Math.cos(pg.angle)*speed*dt;
      pg.vy=lerp(pg.vy,pg.flyT>1.1?.4:-1.5,dt*1.6);
      p.y=Math.max(0,p.y+pg.vy*dt);
      const flap=Math.sin(now*26+pg.phase)*.95;
      pg.wings[0].rotation.z=flap;pg.wings[1].rotation.z=-flap;
      pg.body.rotation.x=-.18;
      if(pg.flyT<=0&&p.y<=.02){
        p.y=0;pg.state='peck';pg.timer=rand(2,6);
        pg.homeX=p.x;pg.homeZ=p.z;
        if(isWaterAt(p.x,p.z)||p.x<GEO.bayX+18){const [x,z]=randomSidewalkPoint();p.x=x;p.z=z;pg.homeX=x;pg.homeZ=z;}
      }
    }else{
      pg.wings[0].rotation.z=lerp(pg.wings[0].rotation.z,.12,dt*8);
      pg.wings[1].rotation.z=lerp(pg.wings[1].rotation.z,-.12,dt*8);
      pg.body.rotation.x=lerp(pg.body.rotation.x,0,dt*8);
      if(pg.timer<=0){
        if(pg.state==='peck'){pg.state='walk';pg.timer=rand(1.5,4);
          const a=rand(Math.PI*2),d=rand(1.5,5);
          pg.tx=clamp(pg.homeX+Math.cos(a)*d,-430,430);pg.tz=clamp(pg.homeZ+Math.sin(a)*d,-430,430);
          if(isWaterAt(pg.tx,pg.tz)){pg.tx=pg.homeX;pg.tz=pg.homeZ;}
        }else{pg.state='peck';pg.timer=rand(1.5,5);}
      }
      if(pg.state==='walk'){
        const dx=pg.tx-p.x,dz=pg.tz-p.z,dist=Math.hypot(dx,dz);
        if(dist<.25){pg.state='peck';pg.timer=rand(1.5,5);}
        else{
          const want=Math.atan2(dx,dz);
          let diff=want-pg.angle;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
          pg.angle+=clamp(diff,-dt*5,dt*5);
          const sp=.55;
          p.x+=Math.sin(pg.angle)*sp*dt;p.z+=Math.cos(pg.angle)*sp*dt;
        }
      }
      // Head bob while walking, pecking dips while feeding.
      const bob=pg.state==='walk'?Math.sin(now*11+pg.phase)*.35:0;
      const peck=pg.state==='peck'?Math.max(0,Math.sin(now*2.6+pg.phase))**6*.85:0;
      pg.headG.position.z=.10+bob*.028;
      pg.headG.rotation.x=peck+bob*.12;
      pg.body.position.y=.17+Math.abs(Math.sin(now*11+pg.phase))*.008*(pg.state==='walk'?1:0);
    }
    pg.g.rotation.y=pg.angle;
  }
}

// Police helicopter: arrives at wanted level 3+, circles with a searchlight.
// The light sweeps on/off the player, so breaking line of sight still works.
const heli={amount:0,angle:rand(Math.PI*2),announced:false,soundCd:0,spotTarget:new THREE.Vector3(),health:220,maxHealth:220,dead:false,wrecked:false,wreckT:0,vy:0,rotorSpeed:0}; // v84 police heli can be wrecked too
{
  const g=new THREE.Group();g.position.set(-520,95,-520);g.visible=false;scene.add(g);
  const bodyMat=new THREE.MeshStandardMaterial({color:0xf2f4f6,roughness:.38,metalness:.22,envMapIntensity:.7});
  const blueMat=stdMat(0x14457e,.42,.2);
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(1.55,3.6,6,14),bodyMat);
  body.rotation.x=Math.PI/2;body.scale.set(.92,1,1.02);body.castShadow=true;g.add(body);
  body.userData.kind='policeHeli';shootables.push(body); // v84
  const cockpit=new THREE.Mesh(new THREE.SphereGeometry(1.28,16,12),glassMat);
  cockpit.position.set(0,.28,2.35);cockpit.scale.set(.95,.82,1.05);g.add(cockpit);
  cockpit.userData.kind='policeHeli';shootables.push(cockpit); // v84
  box(2.95,.62,4.6,blueMat,0,-.42,-.2,g,false); // police stripe band
  const boom=cyl(.30,.16,6.4,bodyMat,0,.42,-5.6,g,10);boom.rotation.x=Math.PI/2-.06;
  box(.14,1.7,1.15,blueMat,0,.95,-8.55,g,false); // tail fin
  box(2.3,.12,.8,blueMat,0,.55,-8.2,g,false); // tailplane
  for(const side of[-1,1]){
    const skid=cyl(.07,.07,4.6,darkMat,side*1.15,-1.85,.2,g,8);skid.rotation.x=Math.PI/2;
    for(const zz of[-1.3,1.5]){const leg=cyl(.055,.055,1.05,darkMat,side*1.05,-1.32,zz,g,6);leg.rotation.z=side*.22;}
  }
  cyl(.16,.22,.85,darkMat,0,1.75,0,g,10); // rotor mast
  const rotor=new THREE.Group();rotor.position.y=2.22;g.add(rotor);
  box(15.5,.06,.55,darkMat,0,0,0,rotor,false);
  box(.55,.06,15.5,darkMat,0,0,0,rotor,false);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(7.8,36),
    new THREE.MeshBasicMaterial({color:0x22262c,transparent:true,opacity:.15,side:THREE.DoubleSide,depthWrite:false}));
  disc.rotation.x=-Math.PI/2;rotor.add(disc);
  const tailRotor=new THREE.Group();tailRotor.position.set(.34,.95,-8.55);g.add(tailRotor);
  box(.07,2.3,.30,darkMat,0,0,0,tailRotor,false);
  box(.07,.30,2.3,darkMat,0,0,0,tailRotor,false);
  const beaconMats=[new THREE.MeshBasicMaterial({color:0x661111}),new THREE.MeshBasicMaterial({color:0x112266})];
  const b1=new THREE.Mesh(new THREE.SphereGeometry(.17,8,8),beaconMats[0]);b1.position.set(-1.35,-.9,1.2);g.add(b1);
  const b2=new THREE.Mesh(new THREE.SphereGeometry(.17,8,8),beaconMats[1]);b2.position.set(1.35,-.9,1.2);g.add(b2);
  const spot=new THREE.SpotLight(0xfff6d8,0,190,.30,.55,1.15);
  scene.add(spot,spot.target);
  const cone=new THREE.Mesh(new THREE.ConeGeometry(10.5,46,24,1,true),
    new THREE.MeshBasicMaterial({color:0xfff2c0,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
  cone.visible=false;scene.add(cone);
  Object.assign(heli,{g,rotor,tailRotor,beaconMats,spot,cone});
}
function damagePoliceHeli(amount,point=null,cause='gun'){ // v84
  if(!heli.g||heli.wrecked||!(amount>0))return;
  heli.health-=amount;showHitmarker(heli.health<=0);
  if(point)puff(point.clone(),heli.health<70?0xff7a18:0x333333,6,1.8);
  if(heli.health<=0){
    heli.health=0;heli.dead=true;heli.vy=0;
    markWrecked(heli,'aircraft','警察ヘリ');
    explodeAt(heli.g.position.clone(),8.5);addCombo('警察ヘリを大破させた！',1600);
    message('警察ヘリが大破した！落ちる。しばらくすると撤去されて新しいヘリが来る',3.6);
    panicAround(heli.g.position,60,'explosion');
  }
}
function updateHeli(dt,now){
  if(heli.wrecked){ // v84 wreck falls, rotor winds down, no searchlight / no spotting
    heli.amount=lerp(heli.amount,0,1-Math.exp(-dt*.8));
    heli.g.visible=true;
    const floorY=1.9+Math.max(0,groundHeight(heli.g.position,heli.g.position.y,false));
    if(heli.g.position.y>floorY){heli.vy=Math.max(heli.vy-13*dt,-17);heli.g.position.y=Math.max(floorY,heli.g.position.y+heli.vy*dt);
      heli.g.rotation.z=lerp(heli.g.rotation.z,.42,dt*1.4);heli.g.rotation.x=lerp(heli.g.rotation.x,.18,dt*1.2);}
    else{heli.vy=0;heli.g.position.y=floorY;}
    heli.rotorSpeed=lerp(heli.rotorSpeed||0,0,1-Math.exp(-dt*.9));
    if(heli.rotor)heli.rotor.rotation.y+=dt*heli.rotorSpeed;
    if(heli.tailRotor)heli.tailRotor.rotation.x+=dt*heli.rotorSpeed*1.2;
    if(heli.spot)heli.spot.intensity=0;
    if(heli.cone)heli.cone.visible=false;
    return;
  }
  const active=started&&!player.dead&&player.wanted>=4;
  heli.amount=lerp(heli.amount,active?1:0,1-Math.exp(-dt*.45));
  heli.g.visible=heli.amount>.02;
  if(player.wanted<4)heli.announced=false;
  if(!heli.g.visible){heli.spot.intensity=0;heli.cone.visible=false;return;}
  if(active&&heli.amount>.45&&!heli.announced){heli.announced=true;message('警察ヘリ：下の車両・人物、止まりなさい！',3);beep(620,.16,'square',.05);setTimeout(()=>beep(620,.16,'square',.045),220);}
  heli.angle+=dt*.21;
  const desired=active
    ?new THREE.Vector3(player.pos.x+Math.cos(heli.angle)*40,44+Math.sin(now*.7)*2.6,player.pos.z+Math.sin(heli.angle)*40)
    :new THREE.Vector3(player.pos.x-260,98,player.pos.z-260);
  const prev=heli.g.position.clone();
  heli.g.position.lerp(desired,1-Math.exp(-dt*(active?.55:.32)));
  const vx=heli.g.position.x-prev.x,vz=heli.g.position.z-prev.z;
  if(Math.hypot(vx,vz)>.01)heli.g.rotation.y=angleLerp(heli.g.rotation.y,Math.atan2(vx,vz),1-Math.exp(-dt*2.2));
  heli.g.rotation.z=lerp(heli.g.rotation.z,active?.17:0,dt*2);
  heli.g.rotation.x=lerp(heli.g.rotation.x,active?.10:-.04,dt*2);
  heli.rotorSpeed=5+27*heli.amount;heli.rotor.rotation.y+=dt*heli.rotorSpeed;
  heli.tailRotor.rotation.x+=dt*38*heli.amount;
  const red=Math.sin(now*9)>0;
  heli.beaconMats[0].color.setHex(red?0xff3333:0x661111);
  heli.beaconMats[1].color.setHex(red?0x112266:0x3377ff);
  // Searchlight sweeps around the player; only sometimes centred on them.
  const sweepR=19+11*Math.sin(now*.23),sweepA=now*.5;
  const target=new THREE.Vector3(player.pos.x+Math.cos(sweepA)*sweepR,player.pos.y,player.pos.z+Math.sin(sweepA)*sweepR);
  heli.spotTarget.lerp(target,1-Math.exp(-dt*2.4));
  const hour=worldState.hour;
  const darkness=(hour<6.5||hour>17.5)?1:(hour<8||hour>16)?.45:.08;
  heli.spot.position.copy(heli.g.position);
  heli.spot.target.position.copy(heli.spotTarget);
  heli.spot.intensity=heli.amount*darkness*1500;
  heli.cone.visible=darkness>.12&&heli.amount>.25;
  if(heli.cone.visible){
    heli.cone.position.lerpVectors(heli.g.position,heli.spotTarget,.5);
    heli.cone.rotation.set(-(heli.spotTarget.z-heli.g.position.z)/46,0,(heli.spotTarget.x-heli.g.position.x)/46);
    heli.cone.material.opacity=.10*darkness*heli.amount;
  }
  if(active&&heli.amount>.6&&player.insideShop<0&&!player.station&&player.mode!=='train'&&!player.insideHome&&
     heli.spotTarget.distanceTo(player.pos)<15)player.seenByPolice=true;
  heli.soundCd-=dt;
  const dist=heli.g.position.distanceTo(player.pos);
  if(started&&heli.amount>.5&&dist<135&&heli.soundCd<=0){
    heli.soundCd=.14;noiseBurst(.075,clamp(1-dist/135,0,1)*.05,235);
  }
}
// Boats working the bay and rivers, with wakes and a gentle roll.
const boats=[];
function makeBoat(route){
  const g=new THREE.Group();scene.add(g);
  const hullMat=new THREE.MeshStandardMaterial({color:route.color,roughness:.55,metalness:.18});
  const hull=box(4.6,1.7,13,hullMat,0,.42,0,g);
  const bow=new THREE.Mesh(new THREE.ConeGeometry(2.3,4.6,4),hullMat);
  bow.rotation.x=Math.PI/2;bow.rotation.y=Math.PI/4;bow.position.set(0,.42,8.6);bow.scale.set(1,1,.62);bow.castShadow=true;g.add(bow);
  box(4.2,.28,12.6,whiteMat,0,1.36,0,g,false); // deck
  box(3.4,2.0,4.6,whiteMat,0,2.45,-1.2,g); // cabin
  box(3.5,.75,4.7,glassMat,0,2.95,-1.2,g,false); // cabin windows band
  if(route.cargo){
    const cols=[0xc0392b,0x2471a3,0x229954,0xd4ac0d];
    for(let i=0;i<2;i++)box(3.6,1.7,2.6,new THREE.MeshStandardMaterial({color:cols[i],roughness:.7}),0,2.3,3.0+i*2.9,g); // containers fwd
    box(3.6,1.7,2.6,new THREE.MeshStandardMaterial({color:cols[2],roughness:.7}),0,4.0,3.0,g);
    cyl(.42,.5,2.6,darkMat,0,4.6,-3.6,g,10); // funnel
  }else{
    cyl(.06,.08,5.6,steelMat,0,4.2,2.6,g,8); // mast
    box(1.7,.09,.09,steelMat,0,5.6,2.6,g,false);
  }
  const wakeMat=new THREE.MeshBasicMaterial({color:0xeaf6ff,transparent:true,opacity:.15,depthWrite:false});
  const wake=new THREE.Mesh(planeGeo(6.5,20),wakeMat);
  wake.rotation.x=-Math.PI/2;wake.position.set(0,-.30,-16);g.add(wake);
  const foam=new THREE.Mesh(planeGeo(5.4,5),wakeMat.clone());
  foam.rotation.x=-Math.PI/2;foam.position.set(0,-.29,7.5);foam.material.opacity=.20;g.add(foam);
  g.scale.setScalar(route.scale||1);
  const boat={g,wake,wakeMat,...route,pos:route.start,homePos:route.start,homeDir:route.dir,angle:0,phase:rand(10),health:340,maxHealth:340,hullMat,hullBase:route.color,baseSpeed:route.speed,list:0};
  hull.userData.kind='boat';hull.userData.boat=boat;hull.userData.decalParent=g;shootables.push(hull);
  bow.userData.kind='boat';bow.userData.boat=boat;bow.userData.decalParent=g;shootables.push(bow);
  boats.push(boat);return boat;
}
makeBoat({axis:'z',fixed:-428,min:-420,max:420,start:-260,dir:1,speed:6.2,color:0x37474f,scale:1.65,cargo:true});
makeBoat({axis:'x',fixed:GEO.yodo.center,min:-430,max:430,start:180,dir:-1,speed:4.6,color:0x1565c0,scale:.92});
makeBoat({axis:'x',fixed:GEO.yamato.center,min:-430,max:430,start:-140,dir:1,speed:4.2,color:0x2e7d6b,scale:.92});
makeBoat({axis:'z',fixed:GEO.canal.center,min:-420,max:420,start:240,dir:-1,speed:3.8,color:0xb7791f,scale:.78});
function updateBoats(dt,now){
  for(const b of boats){
    if(b.wrecked){ // v84 wrecked ship: no way on, lists, wake gone; removed later
      b.g.position.y=-.30+Math.sin(now*.8+b.phase)*.06;
      b.g.rotation.set(Math.sin(now*.62+b.phase)*.02,b.angle,(b.list||.22)+Math.sin(now*.74+b.phase*1.7)*.03);
      b.wakeMat.opacity=0;continue;
    }
    if(b.health<b.maxHealth)b.health=Math.min(b.maxHealth,b.health+dt*.8); // v68 slow repair
    b.pos+=b.dir*b.speed*clamp(.35+.65*clamp(b.health/b.maxHealth,0,1),.35,1)*dt;
    if(b.pos>b.max){b.pos=b.max;b.dir=-1;}
    if(b.pos<b.min){b.pos=b.min;b.dir=1;}
    const x=b.axis==='x'?b.pos:b.fixed,z=b.axis==='x'?b.fixed:b.pos;
    const targetAngle=b.axis==='x'?(b.dir>0?Math.PI/2:-Math.PI/2):(b.dir>0?0:Math.PI);
    b.angle=angleLerp(b.angle,targetAngle,1-Math.exp(-dt*.55));
    b.g.position.set(x,-.18+Math.sin(now*.8+b.phase)*.10,z);
    b.g.rotation.set(Math.sin(now*.62+b.phase)*.016,b.angle,Math.sin(now*.74+b.phase*1.7)*.022+(b.list||0)); // v68 list
    b.wakeMat.opacity=.10+.07*clamp(b.speed/6,0,1);
    b.wake.scale.y=1+Math.sin(now*1.3+b.phase)*.06;
  }
  if(typeof rideableBoats!=='undefined')for(const b of rideableBoats){
    if(typeof player!=='undefined'&&player.boat===b)continue;
    b.group.position.y=(b.wrecked?-.30:-.16)+Math.sin(now*1.1+b.phase)*.05; // v84 wreck sits lower
    if(!b.wrecked&&b.health<b.maxHealth&&player.boat!==b)b.health=Math.min(b.maxHealth,b.health+dt*1.2);
    b.group.rotation.set(Math.sin(now*.9+b.phase)*.015,b.angle,Math.sin(now*1.0+b.phase*1.7)*.022+(b.list||0)); // v68
    if(b.wakeMat)b.wakeMat.opacity=b.wrecked?0:.05+.03*Math.sin(now*1.4+b.phase); // v84
  }
}

// Piers + rideable boats (detailed small motorboats, light LOD by distance in updateBoats).
const rideableBoats=[];
{
  const pierMat=stdMat(0x8a6f4d,.92);
  const pierEdge=stdMat(0x5d4a33,.95);
  for(const r of BOAT_PIERS){
    const w=r.maxX-r.minX,d=r.maxZ-r.minZ,cx=(r.minX+r.maxX)/2,cz=(r.minZ+r.maxZ)/2;
    const deck=box(w,.32,d,pierMat,cx,.18,cz,scene,false);markShootable(deck,'structure');
    box(w,.10,.28,pierEdge,cx,.38,r.minZ+.14,scene,false);box(w,.10,.28,pierEdge,cx,.38,r.maxZ-.14,scene,false);
    const posts=Math.max(2,Math.round(Math.max(w,d)/9));
    for(let i=0;i<=posts;i++){
      const t=i/posts,px=w>=d?lerp(r.minX+1,r.maxX-1,t):cx,pz=w>=d?cz:lerp(r.minZ+1,r.maxZ-1,t);
      cyl(.14,.17,1.5,pierEdge,px,-.35,pz+(w>=d?(d/2-.4):0),scene,7);
      cyl(.14,.17,1.5,pierEdge,px,-.35,pz-(w>=d?(d/2-.4):0),scene,7);
    }
    for(const [bx,bz] of[[r.minX+1.2,cz],[r.maxX-1.2,cz],[cx,r.minZ+1.2],[cx,r.maxZ-1.2]])
      cyl(.16,.20,.55,steelMat,bx,.55,bz,scene,9); // bollards
    const sign=new THREE.Mesh(planeGeo(4.0,1.15),
      new THREE.MeshBasicMaterial({map:signTexture(r.name+' ボート','#0277bd'),side:THREE.DoubleSide}));
    sign.position.set(cx,2.15,cz);scene.add(sign);
    cyl(.06,.08,2.1,steelMat,cx,1.05,cz,scene,7);
  }
  const hullCols=[0x1565c0,0xc62828,0x2e7d6b,0xef6c00,0x6a1b9a];let boatShieldRef=null;
  const spots=[
    {name:'うみべボート',x:-402,z:198,angle:-Math.PI/2},
    {name:'淀川ボート',x:-84,z:-382,angle:Math.PI/2},
    {name:'大和川ボート',x:84,z:398,angle:-Math.PI/2},
    {name:'どうとん川ボート',x:7,z:45,angle:Math.PI/2},
    {name:'東部運河ボート',x:292,z:83,angle:0},
  ];
  spots.forEach((spot,i)=>{
    const g=new THREE.Group();g.position.set(spot.x,-.16,spot.z);g.rotation.y=spot.angle;scene.add(g);
    const hullMat=new THREE.MeshPhysicalMaterial({color:hullCols[i],roughness:.32,metalness:.08,clearcoat:.6,clearcoatRoughness:.25,envMapIntensity:.9});
    const hull=box(2.25,.78,6.4,hullMat,0,.18,-.35,g);
    const bow=new THREE.Mesh(new THREE.ConeGeometry(1.12,2.3,4),hullMat);
    bow.rotation.x=Math.PI/2;bow.rotation.y=Math.PI/4;bow.position.set(0,.18,3.95);bow.scale.set(1,1,.55);bow.castShadow=true;g.add(bow);
    box(2.32,.16,6.5,whiteMat,0,.60,-.35,g,false); // gunwale/deck rim
    box(1.95,.10,5.9,stdMat(0xd8cfbc,.9),0,.55,-.35,g,false);
    box(2.28,.20,.5,hullMat,0,.42,-3.55,g,false); // stern
    // console + windshield + wheel (right side)
    box(.95,.78,.55,whiteMat,.38,.95,.75,g);
    const shield=box(1.75,.62,.06,glassMat,0,1.48,1.12,g,false);shield.rotation.x=-.28;boatShieldRef=shield;
    const wheel=new THREE.Group();wheel.position.set(.38,1.28,.42);wheel.rotation.x=-.5;g.add(wheel);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(.21,.028,8,24),darkMat);wheel.add(rim);
    box(.38,.04,.03,steelMat,0,0,0,wheel,false);box(.04,.34,.03,steelMat,0,-.05,0,wheel,false);
    box(.34,.20,.03,darkMat,.38,1.22,.99,g,false); // gauges
    // seats / bench / rails / lights / fenders
    for(const sx of[-.48,.48]){box(.72,.16,.62,stdMat(0x37474f,.85),sx,.78,-.55,g,false);
      box(.72,.62,.14,stdMat(0x37474f,.85),sx,1.05,-.92,g,false);}
    box(1.8,.16,.55,stdMat(0x37474f,.85),0,.78,-2.35,g,false);
    for(const side of[-1,1]){
      const rail=cyl(.025,.025,4.8,chromeMat,side*1.02,1.02,1.35,g,6);rail.rotation.x=Math.PI/2;
      for(const rz of[-.8,1.35,3.2])cyl(.022,.022,.48,chromeMat,side*1.02,.82,rz,g,6);
      for(const fz of[-2.2,.2,2.4]){const f=cyl(.13,.13,.52,darkMat,side*1.20,.28,fz,g,9);}
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(.07,9,7),
        new THREE.MeshBasicMaterial({color:side<0?0xff3333:0x33ff77}));
      lamp.position.set(side*.92,.78,3.35);g.add(lamp);
    }
    // outboard motor
    box(.52,.85,.42,darkMat,0,.72,-3.95,g);
    box(.56,.28,.46,hullMat,0,1.22,-3.95,g,false);
    box(.10,.75,.30,steelMat,0,.02,-4.02,g,false);
    const wakeMat=new THREE.MeshBasicMaterial({color:0xeaf6ff,transparent:true,opacity:.07,depthWrite:false});
    const wake=new THREE.Mesh(planeGeo(3.4,11),wakeMat);
    wake.rotation.x=-Math.PI/2;wake.position.set(0,-.24,-8.6);g.add(wake);
    const foam=new THREE.Mesh(planeGeo(2.7,3.2),wakeMat.clone());
    foam.rotation.x=-Math.PI/2;foam.position.set(0,-.23,3.9);foam.material.opacity=.14;g.add(foam);
    const boatObj={group:g,name:spot.name,angle:spot.angle,speed:0,steerInput:0,phase:rand(10),wheel,wake,wakeMat,bumpCd:0,
      health:170,maxHealth:170,hullMat,hullBase:hullCols[i],list:0,rideable:true,shield:boatShieldRef,homeX:spot.x,homeZ:spot.z,homeAngle:spot.angle};
    hull.userData.kind='boat';hull.userData.boat=boatObj;hull.userData.decalParent=g;shootables.push(hull);
    bow.userData.kind='boat';bow.userData.boat=boatObj;bow.userData.decalParent=g;shootables.push(bow);
    rideableBoats.push(boatObj);
  });
}
// Fishermen on the river and canal banks, rods out over the water.
const fishermen=[];
{
  const spots=[
    [-225,GEO.yodo.max+8,Math.PI],[-45,GEO.yodo.max+8,Math.PI],[135,GEO.yodo.max+8,Math.PI],
    [-135,GEO.yamato.min-7,0],[45,GEO.yamato.min-7,0],[225,GEO.yamato.min-7,0],
    [GEO.canal.min-7,-135,Math.PI/2],[GEO.canal.min-7,135,Math.PI/2]
  ];
  const rodMat=stdMat(0x3a3f45,.45,.4);
  const lineMat=new THREE.LineBasicMaterial({color:0xe8f2f8,transparent:true,opacity:.65});
  for(const [x,z,angle] of spots){
    const rig=makeHuman({bag:false});
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=angle;scene.add(g);
    g.add(rig.group);rig.setDetail(false,true);rig.setCastShadow(false);
    const rod=new THREE.Group();rod.position.set(.12,1.02,.34);rod.rotation.x=1.32;g.add(rod);
    const pole=cyl(.012,.02,3.3,rodMat,0,1.65,0,rod,6);pole.castShadow=false;
    const lineGeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,1.78,3.42),new THREE.Vector3(0,-.34,4.65)]);
    g.add(new THREE.Line(lineGeo,lineMat));
    const bobber=new THREE.Mesh(new THREE.SphereGeometry(.055,8,8),basicMat(0xff5533));
    bobber.position.set(0,-.32,4.65);g.add(bobber);
    cyl(.20,.16,.42,stdMat(0x2f7fd0,.6),.55,.21,-.15,g,10); // bucket
    box(.62,.42,.40,whiteMat,-.62,.21,-.1,g,false); // cooler
    const fv=registerVictim(rig,rig.group,'fisherman');fishermen.push({g,rig,rod,bobber,victim:fv,phase:rand(10),castCd:rand(4,14),castT:0});
  }
}
function updateFishermen(dt,now){
  for(const f of fishermen){
    const near=f.g.position.distanceToSquared(player.pos)<36100;
    f.g.visible=near&&!(f.victim&&f.victim.gone);if(!near)continue;
    if(f.victim&&(f.victim.dead||f.victim.panic>0)){f.rod.rotation.x=lerp(f.rod.rotation.x,.25,dt*6);f.bobber.visible=false;continue;} // hit: rod drops, victim system poses fall/panic
    poseHuman(f.rig,{phase:f.phase,speed:0,moving:0,idle:now+f.phase,lookPitch:.16,lookYaw:Math.sin(now*.3+f.phase)*.18});
    // Both hands forward holding the rod.
    f.rig.shoulderR.rotation.set(-.72,.08,.18);f.rig.elbowR.rotation.set(-.55,0,0);
    f.rig.shoulderL.rotation.set(-.62,-.08,-.22);f.rig.elbowL.rotation.set(-.75,0,0);
    f.castCd-=dt;f.castT=Math.max(0,f.castT-dt);
    if(f.castCd<=0){f.castCd=rand(8,18);f.castT=1.1;}
    const swing=f.castT>0?Math.sin((1.1-f.castT)/1.1*Math.PI):0;
    f.rod.rotation.x=1.32-swing*.55+Math.sin(now*1.1+f.phase)*.012;
    f.bobber.visible=f.castT<.55;
    f.bobber.position.y=-.32+Math.sin(now*2.1+f.phase)*.05;
    f.bobber.position.z=4.65-swing*1.3;
  }
}

// Bicycles: parked rows near stations/shops and riders cruising the avenues.
const bikeFrameMats=[0x315a8c,0xb03a48,0x3d7a52,0xd8d5cc,0x2b2f36,0xc96a2c].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.38,metalness:.55}));
const bikeTireMat=stdMat(0x1b1e22,.9);
function bikeTube(parent,mat,ax,ay,az,bx,by,bz,r=.022){
  const a=new THREE.Vector3(ax,ay,az),b=new THREE.Vector3(bx,by,bz),d=b.clone().sub(a),len=d.length();
  const m=cyl(r,r,1,mat,0,0,0,parent,8);m.scale.y=len;m.position.copy(a).addScaledVector(d,.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;
}
function makeBicycle(){
  const g=new THREE.Group(),frame=choice(bikeFrameMats).clone(),wheels=[]; // v68 clone so damage tint is per-bike
  for(const z of[.52,-.52]){
    const wheel=new THREE.Group();wheel.position.set(0,.34,z);g.add(wheel);
    const tire=new THREE.Mesh(cachedGeo('bikeTire',()=>new THREE.TorusGeometry(.33,.028,8,28)),bikeTireMat);
    tire.rotation.y=Math.PI/2;tire.castShadow=true;wheel.add(tire);
    for(let i=0;i<6;i++){const spoke=box(.012,.62,.012,steelMat,0,0,0,wheel,false);spoke.rotation.x=i*Math.PI/6;}
    wheels.push(wheel);
  }
  bikeTube(g,frame,0,.30,.02,0,.80,-.20);            // seat tube
  bikeTube(g,frame,0,.80,-.20,0,.92,.40);            // top tube
  bikeTube(g,frame,0,.30,.02,0,.88,.44);             // down tube
  bikeTube(g,frame,0,.88,.44,0,.34,.52);             // fork
  bikeTube(g,frame,0,.78,-.20,0,.34,-.52,.016);      // seat stay
  bikeTube(g,frame,0,.30,.02,0,.34,-.52,.016);       // chain stay
  bikeTube(g,steelMat,0,.92,.40,0,1.0,.38,.018);     // stem
  const bar=cyl(.016,.016,.52,steelMat,0,1.0,.38,g,8);bar.rotation.z=Math.PI/2;
  for(const side of[-1,1]){ // swept city-bike grips, brake levers and bell
    const grip=cyl(.025,.025,.14,darkMat,side*.29,1.0,.34,g,8);grip.rotation.z=Math.PI/2;grip.rotation.y=side*.35;
    const lever=box(.025,.025,.17,steelMat,side*.22,.96,.46,g,false);lever.rotation.x=.55;
  }
  const bell=new THREE.Mesh(cachedGeo('bikeBell',()=>new THREE.SphereGeometry(.045,12,8,0,Math.PI*2,0,Math.PI/2)),chromeMat);bell.position.set(.14,1.035,.38);g.add(bell);
  const saddle=box(.20,.055,.28,darkMat,0,.84,-.22,g);saddle.rotation.x=-.05;
  box(.34,.26,.30,steelMat,0,.62,.58,g,false);       // front basket
  for(let i=-2;i<=2;i++){box(.018,.24,.018,darkMat,i*.07,.62,.735,g,false);box(.34,.018,.018,darkMat,0,.55+i*.055,.735,g,false);}
  // chain, chainring, mudguards, rear rack, dynamo light and kickstand
  bikeTube(g,darkMat,.045,.30,.02,.045,.34,-.52,.012);bikeTube(g,darkMat,.045,.36,.02,.045,.40,-.52,.012);
  const ring=new THREE.Mesh(cachedGeo('chainring',()=>new THREE.TorusGeometry(.105,.014,6,24)),steelMat);ring.position.set(.045,.30,.02);ring.rotation.y=Math.PI/2;g.add(ring);
  for(const z of[.52,-.52]){const guard=new THREE.Mesh(cachedGeo('mudguard',()=>new THREE.TorusGeometry(.375,.022,6,24,Math.PI*.92)),frame);guard.position.set(0,.34,z);guard.rotation.y=Math.PI/2;guard.rotation.x=.12;g.add(guard);}
  box(.34,.035,.42,steelMat,0,.76,-.48,g,false);
  const lamp=box(.11,.11,.09,chromeMat,0,.78,.66,g,false);box(.085,.085,.018,basicMat(0xfff3bd),0,.78,.71,g,false);
  const stand=bikeTube(g,steelMat,-.04,.30,-.34,-.22,.02,-.42,.014);
  const pedals=[],cranks=[];
  for(const side of[-1,1]){const p=box(.16,.03,.10,darkMat,side*.13,.30,.02,g,false);pedals.push(p);
    const crank=box(.025,.34,.025,steelMat,side*.075,.30,.02,g,false);cranks.push(crank);}
  const bike={g,wheels,pedals,cranks,frameMat:frame,frameBase:frame.color.getHex(),health:60,maxHealth:60,bent:0};
  const proxy=new THREE.Mesh(new THREE.BoxGeometry(.55,1.15,1.75),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
  proxy.material.colorWrite=false;proxy.position.set(0,.55,0);proxy.castShadow=false;proxy.receiveShadow=false;g.add(proxy);
  proxy.userData.kind='bike';proxy.userData.bike=bike;proxy.userData.decalParent=g;shootables.push(proxy);
  return bike;
}
const parkedBikes=[];
{
  const spots=[];
  for(const st of railStations.filter(st=>Math.hypot(st.x,st.z)<300).slice(0,10))
    for(let i=0;i<4;i++)spots.push([st.entrance.x+4.6+i*.85,st.entrance.z+3.6,rand(-.15,.15)]);
  for(const shop of shops)for(let i=0;i<3;i++)spots.push([shop.returnPos.x+(shop.x>0?1.2:-1.2),shop.z-4.6+i*.9,Math.PI/2+rand(-.12,.12)]);
  for(const [x,z,rot] of spots){
    if(isWaterAt(x,z)||!propClear(x,z,.7))continue; // v64
    const bike=makeBicycle();bike.g.position.set(x,0,z);bike.g.rotation.y=rot;bike.g.rotation.z=.07;bike.homeX=x;bike.homeZ=z;bike.homeAngle=rot;
    bike.g.userData.bike=bike;scene.add(bike.g);parkedBikes.push(bike.g);
  }
}
const cyclists=[];
for(let i=0;i<14;i++){
  const bike=makeBicycle();scene.add(bike.g);
  const rig=makeHuman({bag:Math.random()<.4,backpack:Math.random()<.25});
  rig.group.position.set(0,.04,-.16);bike.g.add(rig.group);rig.setDetail(false,true);
  const vertical=i<9,road=choice(vertical?[-360,-270,-180,-90,0,90,180]:[-270,-180,-90,0,90,180]),dir=Math.random()<.5?1:-1;
  const cy={bike,rig,vertical,road,dir,pos:rand(-400,400),speed:rand(4.0,5.8),phase:rand(10),bellCd:rand(4,14),lateral:0};
  cy.victim=registerVictim(rig,rig.group,'cyclist',{seated:true}); // v76 not invincible
  cyclists.push(cy);
}
function updateCyclists(dt,now){
  for(const c of cyclists){
    const g=c.bike.g;
    if(c.bike.wrecked){c.cur=0;g.rotation.z=lerp(g.rotation.z,1.32,1-Math.exp(-5*dt));continue;} // v84 wrecked bike topples and stops
    if(c.victim&&(c.victim.dead||c.victim.panic>0)){
      // shot/punched/run over: bike topples and stops, rider falls
      c.cur=0;g.rotation.z=lerp(g.rotation.z,1.32,1-Math.exp(-5*dt));
      if(c.victim.dead&&c.victim.gone){ // respawn far away later
        c.victim.dead=false;c.victim.gone=false;c.victim.hp=100;c.victim.fall=0;c.victim.panic=0;
        c.pos=rand(-400,400);g.rotation.z=0;
      }
      continue;
    }
    if(player.mode==='drive'&&player.car&&Math.abs(player.car.speed)>3&&
       g.position.distanceTo(player.car.group.position)<2.3){
      hitVictim(c.victim,Math.abs(player.car.speed)*4.2,'car');
      player.car.speed*=.82;shake=Math.min(1,shake+.3);
      continue;
    }
    const lane=c.vertical?c.road+(c.dir>0?8.5:-8.5):c.road+(c.dir>0?-8.5:8.5);
    // Slow down and ring the bell when the player is just ahead.
    const ahead=c.vertical?(player.pos.z-g.position.z)*c.dir:(player.pos.x-g.position.x)*c.dir;
    const side=c.vertical?Math.abs(player.pos.x-g.position.x):Math.abs(player.pos.z-g.position.z);
    let target=c.speed*(worldState.rainAmount>.35?.78:1);
    if(ahead>0&&ahead<9&&side<2.4&&(player.mode==='walk'||player.mode==='bike')){
      target=Math.min(target,1.6);c.bellCd-=dt;
      if(c.bellCd<=0&&started){c.bellCd=rand(5,11);bellSound(c.bike?.g?.position||player.pos,.045,2);}
      c.lateral=lerp(c.lateral,(c.vertical?Math.sign(g.position.x-player.pos.x||1):Math.sign(g.position.z-player.pos.z||1))*1.6,1-Math.exp(-3*dt));
    }else c.lateral=lerp(c.lateral,0,1-Math.exp(-2*dt));
    c.cur=lerp(c.cur??target,target,1-Math.exp(-2.2*dt));
    c.pos+=c.dir*c.cur*dt;
    if(c.pos>438){c.pos=438;c.dir=-1;}else if(c.pos<-438){c.pos=-438;c.dir=1;}
    if(!c.vertical&&c.pos>258&&c.dir>0)c.dir=-1; // turn back before the eastern canal
    if(c.vertical)g.position.set(lane+c.lateral,0,c.pos);else g.position.set(c.pos,0,lane+c.lateral);
    const heading=c.vertical?(c.dir>0?0:Math.PI):(c.dir>0?Math.PI/2:-Math.PI/2);
    g.rotation.y=angleLerp(g.rotation.y,heading,1-Math.exp(-4*dt));
    g.rotation.z=Math.sin(now*2.1+c.phase)*.018; // gentle balance sway
    const near=g.position.distanceToSquared(player.pos)<25600;
    g.visible=near;if(!near)continue;
    c.phase+=dt*c.cur*2.05;
    for(const w of c.bike.wheels)w.rotation.x+=dt*c.cur/.34;
    c.bike.pedals.forEach((p,i)=>{const a=c.phase+i*Math.PI;p.position.y=.30+Math.sin(a)*.17;p.position.z=.02+Math.cos(a)*.17;if(c.bike.cranks?.[i])c.bike.cranks[i].rotation.x=-a;});
    poseHuman(c.rig,{phase:c.phase,speed:0,moving:0,idle:now+c.phase,lookYaw:Math.sin(now*.5+c.phase)*.14});
    // Seated pedalling pose over the idle base.
    c.rig.hips.position.y=c.rig.baseHipY-.17+Math.abs(Math.sin(c.phase))*.012;
    c.rig.hips.position.z=-.05;
    c.rig.spine.rotation.x+=.16;c.rig.chest.rotation.x+=.10;c.rig.neck.rotation.x-=.12;
    for(const side of[-1,1]){
      const key=side<0?'L':'R',a=c.phase+(side<0?0:Math.PI);
      c.rig['hip'+key].rotation.set(-.88-Math.sin(a)*.34,0,side*.07);
      c.rig['knee'+key].rotation.x=.82+Math.max(0,-Math.cos(a))*.62;
      c.rig['ankle'+key].rotation.x=.18+Math.sin(a+.6)*.22;
      c.rig['shoulder'+key].rotation.set(-.78,side*.06,side*.16);
      c.rig['elbow'+key].rotation.set(-.28,0,side*.05);
    }
  }
}

const ENV_C={nightTop:new THREE.Color(0x071426),dayTop:new THREE.Color(0x3f7fbd),cloudTop:new THREE.Color(0x71879a),nightMid:new THREE.Color(0x16263e),dayMid:new THREE.Color(0x9db8c8),duskMid:new THREE.Color(0xf2a56b),nightBot:new THREE.Color(0x1b2433),dayBot:new THREE.Color(0xe3ddcb),duskBot:new THREE.Color(0xffc38a),sunWarm:new THREE.Color(0xffb36b),sunDay:new THREE.Color(0xfff2d5),tmpTop:new THREE.Color(),tmpMid:new THREE.Color(),tmpBot:new THREE.Color(),hemiNight:new THREE.Color(0x2c3e5c),hemiDay:new THREE.Color(0xe6edf0),hemiDusk:new THREE.Color(0xffc9a0),groundNight:new THREE.Color(0x1c1f26),groundDay:new THREE.Color(0x776c5c),glowDusk:new THREE.Color(0xff9a4e),glowDay:new THREE.Color(0xfff0d0),cloudNight:new THREE.Color(0x5a6a82),cloudDay:new THREE.Color(0xffffff),cloudDusk:new THREE.Color(0xffc4a0)};
function updateEnvironment(dt,now){
  worldState.hour=(worldState.hour+dt/150)%24; // automatic cycle: 1 game day = 1 real hour (no toggle button)
  worldState.weatherTimer-=dt;
  if(worldState.weatherTimer<=0){
    worldState.weatherTimer=rand(150,300);worldState.rainIntensity=rand(.55,1);
    const roll=Math.random();worldState.weather=roll<.52?'clear':roll<.8?'cloud':'rain';
    if(started)message(worldState.weather==='rain'?'雨が降ってきた':worldState.weather==='cloud'?'曇ってきた':'晴れてきた',2);
  }
  const rainTarget=worldState.weather==='rain'?1:0;
  worldState.rainAmount=lerp(worldState.rainAmount,rainTarget*worldState.rainIntensity,1-Math.exp(-dt*.55));
  const cloudTarget=worldState.weather==='clear'?.06:worldState.weather==='cloud'?.58:.88;
  worldState.cloudAmount=lerp(worldState.cloudAmount,cloudTarget,1-Math.exp(-dt*.28));
  worldState.wind=lerp(worldState.wind,worldState.weather==='rain'?.72:worldState.weather==='cloud'?.42:.22,1-Math.exp(-dt*.18));
  worldState.windGust=Math.max(0,Math.sin(now*.37)+Math.sin(now*.91+1.7))*.5*worldState.wind;
  // Roads stay wet for a while after the rain stops, then dry gradually.
  worldState.wetness=clamp(worldState.wetness+(worldState.rainAmount>.25?dt*.05:-dt*.006),0,1);
  const wet=Math.max(worldState.rainAmount,worldState.wetness*.85);
  const sunArc=Math.sin((worldState.hour-6)/12*Math.PI);
  const day=clamp(sunArc*1.7+.18,0,1),dusk=clamp(1-Math.abs(sunArc)*2.6,0,1)*(worldState.hour>5&&worldState.hour<20?1:0);
  const cloud=worldState.cloudAmount;
  const top=ENV_C.tmpTop.copy(ENV_C.nightTop).lerp(ENV_C.dayTop,day).lerp(ENV_C.cloudTop,cloud*.55);
  const mid=ENV_C.tmpMid.copy(ENV_C.nightMid).lerp(ENV_C.dayMid,day).lerp(ENV_C.duskMid,dusk*.45);
  const bot=ENV_C.tmpBot.copy(ENV_C.nightBot).lerp(ENV_C.dayBot,day).lerp(ENV_C.duskBot,dusk*.35);
  skyUniforms.top.value.copy(top);skyUniforms.mid.value.copy(mid);skyUniforms.bot.value.copy(bot);
  scene.background.copy(mid);scene.fog.color.copy(bot).lerp(mid,.55); // warm horizon haze, not a blue wash
  const rainFog=worldState.rainAmount;
  const highView=player.deck||telescope||player.pos.y>42; // v83 telescope too
  scene.fog.near=highView?300:lerp(120,250,day)*(1-cloud*.30)*(1-rainFog*.38);
  scene.fog.far=highView?1180*(1-cloud*.22)*(1-rainFog*.35)
    :Math.min(lerp(460,780,day)*(1-cloud*.34)*(1-rainFog*.44),[620,460,340,280][qualityLevel]);
  if(skyDome)skyDome.position.copy(camera.position);
  if(cloudGroup)cloudGroup.position.set(player.pos.x,0,player.pos.z);
  if(starField)starField.position.copy(camera.position);
  hemi.intensity=lerp(.38,1.30,day)*(1-cloud*.24); // v73 more contrast: less flat fill, stronger sun
  hemi.color.copy(ENV_C.hemiNight).lerp(ENV_C.hemiDay,day).lerp(ENV_C.hemiDusk,dusk*.35);
  hemi.groundColor.copy(ENV_C.groundNight).lerp(ENV_C.groundDay,day);
  fillLight.intensity=lerp(.34,.05,day)+dusk*.12;fillLight.position.set(player.pos.x-140,150,player.pos.z-90);fillLight.target.position.copy(player.pos);
  renderer.toneMappingExposure=lerp(1.01,1.10,day)*(1-cloud*.06); // v77
  sun.intensity=lerp(.06,3.65,day)*(1-cloud*.62);
  sun.color.copy(ENV_C.sunWarm).lerp(ENV_C.sunDay,clamp(day,0,1));
  const sunAngle=(worldState.hour-6)/12*Math.PI;
  {const sx=Math.round(player.pos.x/2)*2,sz=Math.round(player.pos.z/2)*2; // texel-snapped shadow follow: less crawling/shimmer
  sun.position.set(sx+Math.cos(sunAngle)*260,Math.max(28,Math.sin(sunAngle)*300),sz+120);
  sun.target.position.set(sx,0,sz);}
  moon.visible=day<.55;moon.position.set(player.pos.x-110,140,player.pos.z-165);
  sunSprite.position.set(player.pos.x+Math.cos(sunAngle)*195,Math.max(24,Math.sin(sunAngle)*165),player.pos.z+85);
  sunSprite.material.opacity=clamp(day+.25,0,1)*(1-cloud*.82);
  skyUniforms.sunDir.value.set(Math.cos(sunAngle)*255,Math.max(20,Math.sin(sunAngle)*210),110).normalize(); // v69
  skyUniforms.glowAmt.value=clamp(day+.3,0,1)*(1-cloud*.85);
  skyUniforms.sunGlow.value.copy(ENV_C.glowDusk).lerp(ENV_C.glowDay,clamp(day,0,1));
  if(cloudGroup)cloudGroup.rotation.y+=dt*(.004+worldState.wind*.01); // clouds drift with the wind
  if(window.__cloudMat)window.__cloudMat.color.copy(ENV_C.cloudNight).lerp(ENV_C.cloudDay,day).lerp(ENV_C.cloudDusk,dusk*.4).multiplyScalar(1-cloud*.18);
  if(window.__waterMat){window.__waterMat.envMapIntensity=lerp(.6,1.45,day)*(1-cloud*.4);window.__waterMat.roughness=lerp(.13,.06,day)+worldState.rainAmount*.08;}
  waterTex.offset.y=(now*.014)%1;waterTex.offset.x=Math.sin(now*.05)*.02; // v76 flowing surface
  starMat.opacity=clamp(.75-day,0,.8)*(1-cloud*.85);
  { // rainbow: strongest just after rain, sun low-ish, sky clearing
    const strength=clamp(worldState.wetness*1.15,0,1)*clamp(day*1.25,0,1)*(1-cloud*.72)*(worldState.weather==='rain'?.25:1);
    rainbow.visible=strength>.03;
    if(rainbow.visible){
      // v78: the old placement put an arc segment right through the
      // camera (a rainbow pillar blocking the plane/boat view). Keep the
      // whole arc far away, centred opposite the sun, facing the player.
      const rx=-Math.cos(sunAngle),rz=-.43,rl=Math.hypot(rx,rz)||1;
      rainbow.position.set(player.pos.x+rx/rl*285,-26,player.pos.z+rz/rl*285);
      rainbow.rotation.y=Math.atan2(player.pos.x-rainbow.position.x,player.pos.z-rainbow.position.z);
      rainbowMats.forEach((m,i)=>m.opacity=strength*(.20-i*.018));
    }
  }
  if(window.__cloudMat)window.__cloudMat.opacity=lerp(.88,.45,cloud);
  if(window.__puddleMat)window.__puddleMat.opacity=wet*.44;
  updateBirds(dt,now,day);
  const night=clamp(1-day*1.35,0,1);
  const lampNeed=clamp(night+worldState.rainAmount*.55+dusk*.45,0,1);headlight.intensity=started?lampNeed*(player.mode==='drive'?300:65):0;
  if(player.mode==='drive'&&player.car){const c=player.car.group.position,f=new THREE.Vector3(Math.sin(player.car.angle),0,Math.cos(player.car.angle));
    headlight.position.copy(c).addScaledVector(f,2.2);headlight.position.y+=1.05;
    headlight.target.position.copy(c).addScaledVector(f,42);headlight.target.position.y=.4;
    if(player.car.lightMat)player.car.lightMat.color.setHex(night>.25?0xfff8d8:0xfff6c9);
  }else{headlight.position.copy(camera.position);const d=new THREE.Vector3();camera.getWorldDirection(d);headlight.target.position.copy(camera.position).addScaledVector(d,32);}
  for(const mat of buildingMats)mat.emissiveIntensity=lerp(.52,0,day);
  document.body.classList.toggle('night',night>.45);
  for(const mat of nightGlowMats)mat.emissiveIntensity=lerp(mat.userData.nightBase,mat.userData.nightPeak,lampNeed);
  for(const mat of signMats)mat.color.setScalar(lerp(1.35,.82,day));
  roadMat.roughness=lerp(.985,.58,wet);if(roadMat.color)roadMat.color.setScalar(lerp(1,.72,wet));
  roadMat.metalness=lerp(.002,.035,wet);roadMat.envMapIntensity=lerp(.13,.72,wet);
  for(const m of segmentRoadMats){m.roughness=roadMat.roughness;m.metalness=roadMat.metalness;m.envMapIntensity=roadMat.envMapIntensity;if(m.color)m.color.copy(roadMat.color);}
  trainGlassMat.emissiveIntensity=night*.16; // v84 keep windows clear at night
  groundMat.roughness=lerp(.995,.90,wet);groundMat.envMapIntensity=lerp(.08,.16,wet);
  concreteMat.roughness=lerp(.95,.86,wet);
  rain.material.opacity=worldState.rainAmount*.72;rain.visible=worldState.rainAmount>.02;
  if(started&&worldState.rainAmount>.25&&player.insideShop<0&&!player.station&&player.mode!=='train'&&Math.random()<dt*17*worldState.rainAmount){
    const a=rand(0,Math.PI*2),r=rand(2.5,26);
    ripple(player.pos.x+Math.cos(a)*r,Math.max(.14,player.pos.y+.14),player.pos.z+Math.sin(a)*r);
  }
  if(rain.visible){
    const arr=rainGeo.attributes.position.array;
    for(let i=0;i<rainCount;i++){
      arr[i*3+1]-=dt*(28+worldState.rainIntensity*12);arr[i*3]+=dt*(2+worldState.wind*7+worldState.windGust*5);arr[i*3+2]+=dt*worldState.wind*2.2;
      if(arr[i*3+1]<0){arr[i*3]=camera.position.x+rand(-58,58);arr[i*3+1]=camera.position.y+rand(22,48);arr[i*3+2]=camera.position.z+rand(-58,58);}
    }
    rainGeo.attributes.position.needsUpdate=true;
  }
  if(ambienceGain)ambienceGain.gain.value=started?(.003+day*.003+worldState.rainAmount*.001)*outdoorVol*((player.insideShop>=0||player.insideHome)?.35:1):0; // v71
  { // crowd / shop / traffic / water / insect beds, sampled cheaply
    const inShop=player.insideShop>=0,inHome=player.insideHome,inTrain=player.mode==='train';
    audioBedT-=dt;
    if(audioBedT<=0){audioBedT=.25; // v71 sample crowd/traffic beds 4x/s (was every frame over 280 peds + 104 cars)
    let nearPeds=0,trafficLevel=0;
    if(started&&!inShop&&!inHome){for(const p of peds){if(p.dead)continue;const d2=p.group.position.distanceToSquared(player.pos);if(d2<1600)nearPeds+=1-Math.sqrt(d2)/40;}}
    if(started&&!inHome){for(const c of cars){if(c===player.car||c.dead)continue;const d=c.group.position.distanceTo(player.pos);if(d<55)trafficLevel=Math.max(trafficLevel,(1-d/55)*clamp(Math.abs(c.speed||0)/16,0,1));}}
    const smooth=(g,v)=>{if(g)g.gain.value=lerp(g.gain.value,v,.55);};
    const ov=outdoorVol; // v71 outdoor beds roughly halved and slider-controlled
    smooth(crowdGain,started&&!inHome?clamp(nearPeds*.003,0,.014)*ov*(inShop?.5:inTrain?.35:1):0);
    smooth(shopGain,inShop?.016:inHome?.003:0);
    smooth(trafficGain,started&&!inShop&&!inHome?trafficLevel*.020*ov*(player.mode==='drive'?.5:1):0);
    const nearWater=player.pos.x<GEO.bayX+70||Math.abs(player.pos.z-GEO.yodo.center)<80||Math.abs(player.pos.z-GEO.yamato.center)<80
      ||Math.abs(player.pos.x-GEO.canal.center)<60||Math.abs(player.pos.z-GEO.doton.center)<45||player.swimming||player.mode==='boat';
    smooth(waterGain,started&&nearWater&&!inShop&&!inHome?(player.swimming||player.mode==='boat'?.011:.0075)*ov:0); // v76 waves
    smooth(insectGain,started&&day<.28&&worldState.rainAmount<.2&&!inShop&&!inHome?.003*ov:0);}
    safe('talk',()=>updateConversations(dt));safe('ambSnd',()=>updateAmbientSounds(dt,day));
  }
  const indoors=player.insideShop>=0||player.station||player.mode==='train'||player.insideHome;if(rainGain)rainGain.gain.value=worldState.rainAmount*(indoors?.004:.014*outdoorVol+.004);if(rainGain2)rainGain2.gain.value=worldState.rainAmount*(indoors?.001:.005*outdoorVol+.001); /* v71 */ if(engineNoiseFilter&&engineOsc)engineNoiseFilter.frequency.value=clamp(engineOsc.frequency.value*7.5,520,3200);
  if(windGain){const spd=player.mode==='drive'&&player.car?Math.abs(player.car.speed):player.mode==='train'&&player.train?player.train.speed*.55:player.vel.length();windGain.gain.value=started?clamp((spd-4.2)/38,0,1)*.008*outdoorVol:0; /* v71 */ }
  if(trainGain){
    let trainLevel=0;
    if(player.mode==='train'&&player.train)trainLevel=.012+clamp(player.train.speed/25,0,1)*.05; // v71
    else{
      let nearestTrain=999;for(const t of trains)for(const c of t.cars)nearestTrain=Math.min(nearestTrain,c.group.position.distanceTo(player.pos));
      if(nearestTrain<85)trainLevel=(1-nearestTrain/85)*.022*outdoorVol; // v71 passing trains quieter outdoors
    }
    trainGain.gain.value=lerp(trainGain.gain.value,trainLevel,dt*4);
    trainClackCd-=dt;
    const clackSpeed=player.mode==='train'&&player.train?player.train.speed:0;
    if(clackSpeed>4&&trainClackCd<=0){trainClackCd=clamp(18/clackSpeed,.42,2.2);noiseBurst(.045,.055,720);setTimeout(()=>noiseBurst(.04,.045,640),95);}
  }
  hornCd-=dt;
  if(started&&worldState.weather==='rain'&&Math.random()<dt*.018){noiseBurst(1.4,.16,180);shake=Math.min(1,shake+.12);}
  if(started&&hornCd<=0){hornCd=rand(16,34);{const hc=cars.find(c=>!c.police&&c.group.position.distanceTo(player.pos)<45);if(hc)hornSound(hc.group.position,.032,.3);} /* v71 ambient horns rare + quiet */ }
}
function updateHomeDoors(dt){
  if(!home.doors)return;
  for(const door of home.doors){
    const near=player.insideHome&&player.pos.distanceTo(door.world)<2.35;
    door.open=lerp(door.open,near?1:0,1-Math.exp(-7*dt));
    door.pivot.rotation.y=door.open*door.openDir*1.72;
  }
}
function updateShopDoors(dt,now){
  shops.forEach((shop,i)=>{
    const near=player.insideShop<0&&player.pos.distanceTo(shop.returnPos)<6;
    if(near&&!shop.wasNear&&started){beep(1175,.14,'sine',.035);setTimeout(()=>beep(1568,.18,'sine',.030),110);}
    shop.wasNear=near;
    shop.doorOpen=lerp(shop.doorOpen||0,near?1:0,1-Math.exp(-7*dt));
    if(shop.door)shop.door.position.z=shop.doorBaseZ+shop.doorOpen*2.55;
    if(shop.entryRing){shop.entryRing.rotation.z+=dt*1.6;const sc=1+Math.sin(now*3.2+i)*.07;shop.entryRing.scale.set(sc,sc,1);}
  });
}
function placeName(){
  const ward=districtAt(player.pos.x,player.pos.z).name;
  if(player.mode==='train'&&player.train)return `${ward}・${player.train.line.name}・${trainCarIndex(player.train,player.trainOffset)+1}号車${player.trainCab?'（運転室）':''}・次は${player.train.nextStation.name}`;
  if(player.mode==='bus'&&player.bus)return `${ward}・なにわバス${player.bus.route.name}・次は${nextBusStop(player.bus.route,player.bus.routeS).name}`;
  if(player.station)return `${ward}・${player.station.line.name} ${player.station.name}駅`;
  if(player.insideHome)return `此花区・川沿い住宅街・${home.name} ${home.unit}`;
  if(player.insideShop>=0){const sh=shops[player.insideShop];return `${districtAt(sh.returnPos.x,sh.returnPos.z).name}・${sh.name}${sh.landmark&&player.pos.y>4?'・上階/展望':''}`;}
  if(player.mode==='boat'&&player.boat)return `${ward}・${player.boat.name}で航行中`;
  if(player.deck)return player.deck.name;
  if(player.mode==='fly'&&player.aircraft)return `${ward}・${player.aircraft.name}・高度${Math.max(0,Math.round(player.aircraft.group.position.y))}m`;
  if(Math.hypot(player.pos.x-AIRPORT.x,player.pos.z-AIRPORT.z)<100)return `${ward}・うみべ空港`;
  if(player.pos.distanceTo(home.entrance)<42)return `此花区・川沿い住宅街・${home.name}付近`;
  const {x,z}=player.pos;
  if(player.elevated){const info=expresswayInfo(x,z);return `${ward}・${info.inner.dist<info.outer.dist?'環状高速':x<0?'湾岸高速':'近畿外環高速'}`;}
  let nearestStation=null,stationDist=95;
  for(const st of railStations){const d=Math.hypot(x-st.entrance.x,z-st.entrance.z);if(d<stationDist){stationDist=d;nearestStation=st;}}
  if(nearestStation&&player.pos.y<3)return `${ward}・${nearestStation.name}駅付近`;
  if(x<GEO.bayX+24)return `${ward}・大阪湾・港`;
  if(z>GEO.yodo.min-18&&z<GEO.yodo.max+18)return `${ward}・淀川沿い`;
  if(z>GEO.yamato.min-18&&z<GEO.yamato.max+18)return `${ward}・大和川沿い`;
  if(x>GEO.canal.min-18&&x<GEO.canal.max+18)return `${ward}・東部運河沿い`;
  for(const lm of LANDMARKS)if(Math.hypot(x-lm.x,z-lm.z)<lm.r+14)return `${ward}・${lm.name}付近`;
  if(Math.abs(z-GEO.doton.center)<30&&Math.abs(x)<230)return `${ward}・どうとん川沿い`;
  if(Math.hypot(x-0,z-122)<46)return `${ward}・なんば駅前`;
  if(ward==='西成区'&&Math.hypot(x,z-196)<62)return `${ward}・あいりん地区`;
  { // nearest suji/toori avenue (Osaka grid names)
    let best=null,bd=17;
    for(const [ax,name] of OSAKA_NS){const d=Math.abs(x-ax);if(d<bd){bd=d;best=name;}}
    for(const [az,name] of OSAKA_EW){const d=Math.abs(z-az);if(d<bd){bd=d;best=name;}}
    if(best)return `${ward}・${best}`;
  }
  if(Math.hypot(x,z)<150)return `${ward}・ミナミ通り`;
  if(z<-220)return `${ward}・キタ方面`;
  if(z>220)return `${ward}・南港方面`;
  if(x<-220)return `${ward}・湾岸通り`;
  if(x>220)return `${ward}・東部市街`;
  return `${ward}・なにわ市街`;
}

// ---- v55 car navigation: road route + banner + spoken guidance ----
// Route follows the Osaka suji/toori grid (ROADS intersections) with
// Dijkstra; connectors join the player/destination to the grid in an L so
// the line stays road-like. Voice uses the device Japanese TTS (actual
// car-navi style phrasing), with subtitle + soft chime as fallback.
const navi={route:[],turns:[],targetKey:'',remaining:0,total:0,nextTurn:null,distToTurn:0,
  announced:new Set(),timer:0,rerouteCd:0,offTime:0,voiceFor:'',arrivedFor:'',mapRedraw:0,bannerText:''};
function naviOrigin(){return player.insideHome?home.entrance:player.insideShop>=0?shops[player.insideShop].returnPos:player.pos;}
function naviTargetKey(){const t=missionTarget();return `${missionIndex}:${missionCheckpoint}:${currentMission().kind}:${Math.round(t.x)}:${Math.round(t.z)}`;}
function naviRoadName(a,b){
  if(Math.abs(a.x-b.x)<Math.abs(a.z-b.z)){const n=OSAKA_NS.find(([x])=>Math.abs(x-a.x)<3);return n?n[1]:'';}
  const n=OSAKA_EW.find(([z])=>Math.abs(z-a.z)<3);return n?n[1]:'';
}
function buildNaviRoute(from,to){
  const nodes=[];for(const x of ROADS)for(const z of ROADS)nodes.push({x,z});
  const nearestRoad=v=>ROADS.reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a,ROADS[0]);
  // Access points: project onto the nearest suji/toori so only the short
  // hop from the player/destination to that road leaves the road network.
  const access=pt=>[{x:nearestRoad(pt.x),z:pt.z},{x:pt.x,z:nearestRoad(pt.z)}];
  const startProj=access(from),targetProj=access(to);
  const all=[...nodes,{x:from.x,z:from.z},{x:to.x,z:to.z},...startProj,...targetProj];
  const start=nodes.length,target=nodes.length+1;
  const adj=all.map(()=>[]);
  const idx=(ix,iz)=>ix*ROADS.length+iz;
  const edge=(a,b,cost)=>{adj[a].push([b,cost]);adj[b].push([a,cost]);};
  for(let ix=0;ix<ROADS.length;ix++)for(let iz=0;iz<ROADS.length;iz++){
    const a=idx(ix,iz);
    if(ix+1<ROADS.length){const b=idx(ix+1,iz);let c=Math.abs(ROADS[ix+1]-ROADS[ix]);
      if(ROADS[iz]===-360)c*=3.2; // Yodo-river row: prefer bridges/avenues
      edge(a,b,c);}
    if(iz+1<ROADS.length){const b=idx(ix,iz+1);edge(a,b,Math.abs(ROADS[iz+1]-ROADS[iz]));}
  }
  const connectAccess=(node,pt,projBase)=>{
    for(let k=0;k<2;k++){
      const pi=projBase+k,proj=all[pi];
      edge(node,pi,Math.hypot(proj.x-pt.x,proj.z-pt.z)+2);
      // join every intersection on the same road line
      nodes.forEach((n,i)=>{
        if(Math.abs(n.x-proj.x)<.01||Math.abs(n.z-proj.z)<.01)
          edge(pi,i,Math.abs(n.x-proj.x)+Math.abs(n.z-proj.z));
      });
    }
  };
  connectAccess(start,from,nodes.length+2);
  connectAccess(target,to,nodes.length+4);
  const dist=new Array(all.length).fill(Infinity),prev=new Array(all.length).fill(-1),done=new Array(all.length).fill(false);
  dist[start]=0;
  for(let iter=0;iter<all.length;iter++){
    let u=-1,best=Infinity;
    for(let i=0;i<all.length;i++)if(!done[i]&&dist[i]<best){best=dist[i];u=i;}
    if(u<0||u===target)break;done[u]=true;
    for(const [v,c] of adj[u])if(dist[u]+c<dist[v]){dist[v]=dist[u]+c;prev[v]=u;}
  }
  if(!Number.isFinite(dist[target]))return[{x:from.x,z:from.z},{x:to.x,z:to.z}];
  const chain=[];for(let u=target;u>=0;u=prev[u])chain.unshift(all[u]);
  const pts=[];
  for(const n of chain){
    const last=pts[pts.length-1];
    if(!last||Math.hypot(n.x-last.x,n.z-last.z)>2.5)pts.push({x:n.x,z:n.z});
  }
  if(Math.hypot(pts[pts.length-1].x-to.x,pts[pts.length-1].z-to.z)>.01)pts.push({x:to.x,z:to.z});
  // simplify collinear points
  const simple=[pts[0]];
  for(let i=1;i<pts.length-1;i++){
    const a=simple[simple.length-1],b=pts[i],c=pts[i+1];
    const cross=(b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x);
    if(Math.abs(cross)>1.5)simple.push(b);
  }
  simple.push(pts[pts.length-1]);
  return simple;
}
function naviTurnsOf(route){
  const turns=[];let along=0;
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i];along+=Math.hypot(b.x-a.x,b.z-a.z);
    if(i>=route.length-1)break;
    const c=route[i+1];
    const d1={x:b.x-a.x,z:b.z-a.z},d2={x:c.x-b.x,z:c.z-b.z};
    const l1=Math.hypot(d1.x,d1.z)||1,l2=Math.hypot(d2.x,d2.z)||1;
    const cross=(d1.x*d2.z-d1.z*d2.x)/(l1*l2),dot=(d1.x*d2.x+d1.z*d2.z)/(l1*l2);
    if(dot<-.55)turns.push({index:i,along,dir:'uturn',road:naviRoadName(b,c)});
    else if(Math.abs(cross)>.45)turns.push({index:i,along,dir:cross>0?'right':'left',road:naviRoadName(b,c)});
  }
  return turns;
}
function naviProgress(route,pos){
  let best={dist:Infinity,along:0},along=0,total=0;
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);total+=len;
    const t=len?clamp(((pos.x-a.x)*dx+(pos.z-a.z)*dz)/(len*len),0,1):0;
    const px=a.x+dx*t,pz=a.z+dz*t,d=Math.hypot(pos.x-px,pos.z-pz);
    if(d<best.dist)best={dist:d,along:along+len*t};
    along+=len;
  }
  return{...best,total,remaining:Math.max(0,total-best.along)};
}
let naviVoiceObj=null,naviSpeaking=false;
function pickNaviVoice(){
  try{const vs=speechSynthesis.getVoices()||[];
    naviVoiceObj=vs.find(v=>/ja[-_]JP/i.test(v.lang)&&/Kyoko|O-Ren|Google 日本語|Microsoft.*Japanese|Nanami/i.test(v.name))
      ||vs.find(v=>/^ja/i.test(v.lang))||null;
  }catch(e){}
}
try{if('speechSynthesis' in window){pickNaviVoice();speechSynthesis.onvoiceschanged=pickNaviVoice;}}catch(e){}
function speakNavi(text){
  showSubtitle(`ナビ「${text}」`,3.4);
  beep(880,.09,'sine',.028);setTimeout(()=>beep(1174.7,.11,'sine',.024),105);
  try{
    if(!('speechSynthesis' in window))return;
    if(naviSpeaking)speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text);
    u.lang='ja-JP';u.rate=1.02;u.pitch=1.0;u.volume=1;
    if(naviVoiceObj)u.voice=naviVoiceObj;
    naviSpeaking=true;u.onend=u.onerror=()=>{naviSpeaking=false;};
    speechSynthesis.speak(u);
  }catch(e){naviSpeaking=false;}
}
function naviDistText(m){return m>=1000?`${(m/1000).toFixed(1)}キロメートル`:m>=180?`${Math.round(m/50)*50}メートル`:m>=55?`${Math.round(m/10)*10}メートル`:`${Math.max(10,Math.round(m/5)*5)}メートル`;}
function setNaviBanner(arrow,text){
  const el=$('naviBanner');if(!el)return;
  const key=arrow+'|'+text;
  if(navi.bannerText===key)return;navi.bannerText=key;
  el.classList.toggle('hidden',!text);
  if(text){$('naviArrow').textContent=arrow;$('naviText').textContent=text;}
}
function updateNavi(dt){
  navi.timer-=dt;navi.rerouteCd-=dt;
  if(!started||player.dead||currentMission().kind==='escape'){setNaviBanner('','');return;}
  const key=naviTargetKey(),origin=naviOrigin(),target=missionTarget();
  const inVehicle=player.mode==='drive'||player.mode==='bike'||player.mode==='boat';
  if(key!==navi.targetKey||!navi.route.length){
    navi.targetKey=key;navi.route=buildNaviRoute(origin,target);
    navi.turns=naviTurnsOf(navi.route);navi.announced.clear();navi.offTime=0;
    const p=naviProgress(navi.route,origin);navi.remaining=p.remaining;navi.total=p.total;
    if(inVehicle&&navi.voiceFor!==key){navi.voiceFor=key;
      speakNavi(`ルート案内を開始します。目的地まで、約${naviDistText(navi.remaining)}です。`);}
  }
  if(navi.timer>0)return;navi.timer=.25;
  const p=naviProgress(navi.route,origin);
  navi.remaining=p.remaining;navi.total=p.total;
  navi.nextTurn=navi.turns.find(t=>t.along>p.along+7)||null;
  navi.distToTurn=navi.nextTurn?Math.max(0,navi.nextTurn.along-p.along):0;
  // reroute when clearly off the route (not indoors / train / flying)
  const canReroute=!player.insideHome&&player.insideShop<0&&player.mode!=='train'&&player.mode!=='fly';
  if(canReroute&&p.dist>44&&navi.remaining>35){navi.offTime+=.25;}else navi.offTime=0;
  if(navi.offTime>2&&navi.rerouteCd<=0){
    navi.rerouteCd=9;navi.offTime=0;
    navi.route=buildNaviRoute(origin,target);navi.turns=naviTurnsOf(navi.route);navi.announced.clear();
    const p2=naviProgress(navi.route,origin);navi.remaining=p2.remaining;navi.total=p2.total;
    navi.nextTurn=navi.turns.find(t=>t.along>p2.along+7)||null;
    navi.distToTurn=navi.nextTurn?Math.max(0,navi.nextTurn.along-p2.along):0;
    if(inVehicle)speakNavi('ルートを再検索しました。');
  }
  // banner
  if(navi.remaining<18)setNaviBanner('◎','目的地付近です');
  else if(navi.nextTurn){
    const arrow=navi.nextTurn.dir==='right'?'↱':navi.nextTurn.dir==='left'?'↰':'↩';
    const dirText=navi.nextTurn.dir==='right'?'右折':navi.nextTurn.dir==='left'?'左折':'ユーターン';
    setNaviBanner(arrow,`${Math.round(navi.distToTurn)}m先 ${dirText}${navi.nextTurn.road?'・'+navi.nextTurn.road:''}（残り${Math.round(navi.remaining)}m）`);
  }else setNaviBanner('↑',`目的地まで ${Math.round(navi.remaining)}m`);
  // spoken guidance (vehicle / bicycle / boat)
  if(inVehicle&&navi.voiceFor!==key){navi.voiceFor=key;
    speakNavi(`ルート案内を開始します。目的地まで、約${naviDistText(navi.remaining)}です。`);}
  if(inVehicle&&navi.nextTurn){
    const speed=player.mode==='drive'&&player.car?Math.abs(player.car.speed):player.mode==='bike'?Math.abs(player.bikeSpeed):player.boat?Math.abs(player.boat.speed):0;
    const thresholds=speed>14?[300,150,60,18]:[220,100,40,14];
    for(const th of thresholds){
      const id=`${navi.nextTurn.index}:${th}`;
      if(navi.distToTurn<=th&&!navi.announced.has(id)){
        navi.announced.add(id);
        const dirText=navi.nextTurn.dir==='right'?'右方向':navi.nextTurn.dir==='left'?'左方向':'ユーターン';
        if(th<=18)speakNavi(`まもなく、${dirText}です。`);
        else speakNavi(`${naviDistText(navi.distToTurn)}先、${dirText}です。${navi.nextTurn.road?navi.nextTurn.road+'へ進みます。':''}`);
        break;
      }
    }
  }
  if(navi.remaining<16&&navi.arrivedFor!==key){
    navi.arrivedFor=key;
    if(inVehicle)speakNavi('目的地に到着しました。お疲れさまでした。');
  }
  navi.mapRedraw-=dt;
  if(navi.mapRedraw<=0){navi.mapRedraw=1;
    const panel=$('mapPanel');
    if(panel&&!panel.classList.contains('hidden'))drawFullMap();}
}
function drawNaviRoute(x,px,pz,width){
  if(!navi.route||navi.route.length<2||currentMission().kind==='escape')return;
  const trace=()=>{x.beginPath();navi.route.forEach((pt,i)=>{const X=px(pt.x),Y=pz(pt.z);if(i===0)x.moveTo(X,Y);else x.lineTo(X,Y);});};
  x.lineCap='round';x.lineJoin='round';
  x.strokeStyle='rgba(255,255,255,.95)';x.lineWidth=width+2.6;trace();x.stroke();
  x.strokeStyle='#1597ff';x.lineWidth=width;trace();x.stroke();
  x.fillStyle='#fff';
  for(const t of navi.turns){const pt=navi.route[t.index];if(!pt)continue;
    x.beginPath();x.arc(px(pt.x),pz(pt.z),width*.62,0,7);x.fill();
    x.strokeStyle='#0b5fa5';x.lineWidth=1.4;x.stroke();}
}

function drawMinimap(){
  const c=$('minimap'),x=c.getContext('2d'),S=c.width,range=640,scale=S/range;
  x.clearRect(0,0,S,S);
  const grad=x.createRadialGradient(S/2,S/2,10,S/2,S/2,S/2);grad.addColorStop(0,'rgba(54,82,62,.96)');grad.addColorStop(1,'rgba(22,38,34,.96)');
  x.fillStyle=grad;x.fillRect(0,0,S,S);
  const center=player.insideHome?home.entrance:player.insideShop>=0?shops[player.insideShop].returnPos:player.pos;
  const px=v=>S/2+(v-center.x)*scale,pz=v=>S/2+(v-center.z)*scale;
  // Bay and rivers
  x.fillStyle='rgba(62,145,205,.92)';
  x.fillRect(0,0,clamp(px(GEO.bayX),0,S),S);
  x.fillRect(0,pz(GEO.yodo.min),S,(GEO.yodo.max-GEO.yodo.min)*scale);
  x.fillRect(0,pz(GEO.yamato.min),S,(GEO.yamato.max-GEO.yamato.min)*scale);
  x.fillRect(px(GEO.canal.min),0,(GEO.canal.max-GEO.canal.min)*scale,S);
  x.fillRect(px(GEO.doton.minX),pz(GEO.doton.minZ),(GEO.doton.maxX-GEO.doton.minX)*scale,(GEO.doton.maxZ-GEO.doton.minZ)*scale);
  x.fillStyle='rgba(255,255,255,.82)';x.font='700 9px sans-serif';x.textAlign='left';
  if(px(GEO.bayX)>18)x.fillText('大阪湾',5,S-8);
  if(pz(GEO.yodo.center)>8&&pz(GEO.yodo.center)<S-4)x.fillText('淀川',S-34,pz(GEO.yodo.center)+3);
  if(pz(GEO.yamato.center)>8&&pz(GEO.yamato.center)<S-4)x.fillText('大和川',S-40,pz(GEO.yamato.center)+3);
  if(px(GEO.canal.center)>14&&px(GEO.canal.center)<S-14){x.save();x.translate(px(GEO.canal.center)+3,S-8);x.rotate(-Math.PI/2);x.fillText('東部運河',0,0);x.restore();}
  // Grid + radial roads
  x.strokeStyle='rgba(255,255,255,.50)';x.lineWidth=4;x.lineCap='round';
  for(const r of ROADS){
    x.beginPath();x.moveTo(px(r),0);x.lineTo(px(r),S);x.stroke();
    x.beginPath();x.moveTo(0,pz(r));x.lineTo(S,pz(r));x.stroke();
  }
  x.lineWidth=3;
  for(const road of RADIAL_ROADS){
    x.beginPath();x.moveTo(px(road[0][0]),pz(road[0][1]));x.lineTo(px(road[1][0]),pz(road[1][1]));x.stroke();
  }
  // Expressway rings
  const drawPolyline=(points,color,width,loop=false)=>{
    x.strokeStyle=color;x.lineWidth=width;x.beginPath();
    points.forEach((pt,i)=>{const X=px(pt[0]),Y=pz(pt[1]);if(i===0)x.moveTo(X,Y);else x.lineTo(X,Y);});
    if(loop)x.closePath();x.stroke();
  };
  drawPolyline(OUTER_EXPRESSWAY,'rgba(255,210,63,.72)',3.2,true);
  drawPolyline(INNER_EXPRESSWAY,'#ffd23f',3.6,true);
  for(const route of OSAKA_ROUTES)drawPolyline(route.pts,'rgba(255,170,60,.8)',2.6);
  // Rail lines in their colours, stations and trains
  for(const line of railLines){
    drawPolyline(line.points,line.css,line.type==='subway'?2.2:2.8,!!line.loop);
    for(const st of line.stations){
      const X=px(st.x),Y=pz(st.z);if(X<-6||X>S+6||Y<-6||Y>S+6)continue;
      x.fillStyle='#fff';x.beginPath();x.arc(X,Y,3.6,0,7);x.fill();
      x.strokeStyle=line.css;x.lineWidth=1.6;x.stroke();
    }
  }
  const blip=(wx,wz,color,r=3)=>{const bx=clamp(px(wx),8,S-8),by=clamp(pz(wz),8,S-8);x.fillStyle=color;x.beginPath();x.arc(bx,by,r,0,7);x.fill();x.strokeStyle='rgba(0,0,0,.65)';x.lineWidth=1;x.stroke();};
  for(const train of trains){
    const pt=pointAtDistance(train.line,train.s);
    blip(pt.x,pt.z,train.line.css,3.4);
  }
  for(const stop of busStops)blip(stop.shelterX,stop.shelterZ,'#2e9e5b',3.2);
  for(const car of routeBuses)blip(car.group.position.x,car.group.position.z,'#7be495',4.6);
  for(const shop of shops){
    if(shop.type==='police'||shop.type==='koban'){ // v84 navy badge blip
      const bx=clamp(px(shop.returnPos.x),9,S-9),by=clamp(pz(shop.returnPos.z),9,S-9);
      x.fillStyle='#1b3a6b';x.beginPath();x.arc(bx,by,7,0,7);x.fill();
      x.strokeStyle='#fff';x.lineWidth=1.6;x.stroke();
      x.fillStyle='#fff';x.font='900 9px sans-serif';x.textAlign='center';x.fillText('警',bx,by+3.2);
    }else blip(shop.returnPos.x,shop.returnPos.z,shop.landmark?'#ff8ac2':shop.mall?'#7fd0ff':'#55e58a',shop.mall?6:4);
  }
  blip(home.entrance.x,home.entrance.z,'#ffd23f',5.5);
  for(const lm of LANDMARKS)blip(lm.x,lm.z,'#ff8ac2',4.2);
  blip(AIRPORT.x,AIRPORT.z,'#7fd0ff',5.5);
  for(const air of aircraft)if(!air.dead)blip(air.group.position.x,air.group.position.z,'#ffffff',4.6);
  for(const b of rideableBoats)blip(b.group.position.x,b.group.position.z,'#35d3f4',4.4);
  for(const stall of foodStalls)blip(stall.pos.x,stall.pos.z,'#ff9d45',3.6);
  // v84 police are unmistakable: flashing red/blue patrol blips with a
  // white ring (edge-clamped = direction when off-screen), navy officer
  // dots, pulsing while wanted.
  const policeBlip=(wx,wz,r)=>{
    const bx=clamp(px(wx),9,S-9),by=clamp(pz(wz),9,S-9);
    const flash=Math.sin(performance.now()/160)>0;
    if(player.wanted>0){x.strokeStyle=flash?'rgba(255,51,51,.85)':'rgba(51,119,255,.85)';
      x.lineWidth=2;x.beginPath();x.arc(bx,by,r+3.5+Math.sin(performance.now()/160)*1.2,0,7);x.stroke();}
    x.fillStyle=flash?'#ff3333':'#3377ff';x.beginPath();x.arc(bx,by,r,0,7);x.fill();
    x.strokeStyle='#fff';x.lineWidth=1.8;x.stroke();
    x.fillStyle='#fff';x.font=`900 ${Math.round(r*1.5)}px sans-serif`;x.textAlign='center';
    x.fillText('警',bx,by+r*.55);
  };
  for(const car of cars){if(car.dead)continue;if(car.police)policeBlip(car.group.position.x,car.group.position.z,6);}
  for(const officer of officers)if(!officer.dead){
    const bx=clamp(px(officer.group.position.x),8,S-8),by=clamp(pz(officer.group.position.z),8,S-8);
    x.fillStyle='#1b3a6b';x.beginPath();x.arc(bx,by,4.6,0,7);x.fill();
    x.strokeStyle='#fff';x.lineWidth=1.6;x.stroke();
    x.fillStyle='#ffd23f';x.beginPath();x.arc(bx,by,1.7,0,7);x.fill();
  }
  if(heli.g.visible)policeBlip(heli.g.position.x,heli.g.position.z,6.5);
  const mt=missionTarget();
  if(currentMission().kind!=='escape'){
    drawNaviRoute(x,px,pz,4.2);
    blip(mt.x,mt.z,'#ffd23f',6);
  }
  x.fillStyle='#fff';x.font='900 13px sans-serif';x.textAlign='center';x.fillText('N',S/2,16);x.fillStyle='rgba(0,0,0,.55)';x.fillRect(6,6,76,18);x.fillStyle='#fff';x.font='800 11px sans-serif';x.textAlign='left';x.fillText(districtAt(center.x,center.z).name,10,19);
  { // view cone toward camera facing
    const viewHeading=player.mode==='drive'&&player.car?player.car.angle:player.mode==='boat'&&player.boat?player.boat.angle:player.mode==='bike'?player.bikeAngle:player.yaw+Math.PI;
    x.save();x.translate(S/2,S/2);x.rotate(Math.atan2(Math.sin(viewHeading),-Math.cos(viewHeading)));
    x.fillStyle='rgba(255,255,255,.16)';x.beginPath();x.moveTo(0,0);x.arc(0,0,34,-Math.PI/2-.42,-Math.PI/2+.42);x.closePath();x.fill();x.restore();
  }
  x.save();x.translate(S/2,S/2);
  const heading=player.mode==='drive'&&player.car?player.car.angle:player.mode==='boat'&&player.boat?player.boat.angle:player.mode==='bike'?player.bikeAngle:player.faceAngle;
  x.rotate(Math.atan2(Math.sin(heading),-Math.cos(heading)));
  x.fillStyle='#fff';x.strokeStyle='#111';x.lineWidth=1.5;x.beginPath();x.moveTo(0,-9);x.lineTo(6,7);x.lineTo(0,3.5);x.lineTo(-6,7);x.closePath();x.fill();x.stroke();x.restore();
}
const fullMapView={zoom:1,cx:0,cz:0};
function clampFullMapView(){fullMapView.zoom=clamp(fullMapView.zoom,1,5);const lim=580*(1-1/fullMapView.zoom);fullMapView.cx=clamp(fullMapView.cx,-lim,lim);fullMapView.cz=clamp(fullMapView.cz,-lim,lim);}
function drawFullMap(){
  const c=$('fullMap');if(!c)return;const x=c.getContext('2d'),S=c.width;clampFullMapView();
  const min=-580,max=580,scale=S/(max-min)*fullMapView.zoom,px=v=>S/2+(v-fullMapView.cx)*scale,pz=v=>S/2+(v-fullMapView.cz)*scale;
  x.fillStyle='#2c4636';x.fillRect(0,0,S,S);
  // districts
  const regions=DISTRICTS.map(d=>[d,...d.rect]);
  for(const [d,rx,rz,rw,rh] of regions){x.fillStyle=d.accent+'2e';x.fillRect(px(rx),pz(rz),rw*scale,rh*scale);
    x.strokeStyle='rgba(255,255,255,.22)';x.lineWidth=1.6;x.strokeRect(px(rx),pz(rz),rw*scale,rh*scale);
    if(rw*scale>64&&rh*scale>34){x.fillStyle='rgba(255,255,255,.92)';x.font='900 21px sans-serif';x.textAlign='center';
    x.fillText(d.name,px(rx+rw/2),pz(rz+28));}}
  // water
  x.fillStyle='rgba(62,145,205,.95)';
  x.fillRect(0,0,px(GEO.bayX),S);x.fillRect(0,pz(GEO.yodo.min),S,(GEO.yodo.max-GEO.yodo.min)*scale);
  x.fillRect(0,pz(GEO.yamato.min),S,(GEO.yamato.max-GEO.yamato.min)*scale);
  x.fillRect(px(GEO.canal.min),0,(GEO.canal.max-GEO.canal.min)*scale,S);
  x.fillRect(px(GEO.doton.minX),pz(GEO.doton.minZ),(GEO.doton.maxX-GEO.doton.minX)*scale,(GEO.doton.maxZ-GEO.doton.minZ)*scale);
  x.fillStyle='#fff';x.font='900 24px sans-serif';x.textAlign='left';
  x.fillText('大阪湾',18,S-24);x.fillText('淀川',S-92,pz(GEO.yodo.center)+8);x.fillText('大和川',S-112,pz(GEO.yamato.center)+8);
  // roads / expressways / rail
  x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=5;x.lineCap='round';
  for(const r of ROADS){x.beginPath();x.moveTo(px(r),0);x.lineTo(px(r),S);x.stroke();x.beginPath();x.moveTo(0,pz(r));x.lineTo(S,pz(r));x.stroke();}
  const line=(pts,color,w,loop=false)=>{x.strokeStyle=color;x.lineWidth=w;x.beginPath();pts.forEach((pt,i)=>i?x.lineTo(px(pt[0]),pz(pt[1])):x.moveTo(px(pt[0]),pz(pt[1])));if(loop)x.closePath();x.stroke();};
  line(OUTER_EXPRESSWAY,'rgba(255,210,63,.75)',7,true);line(INNER_EXPRESSWAY,'#ffd23f',8,true);
  for(const route of OSAKA_ROUTES)line(route.pts,'rgba(255,170,60,.85)',6);
  x.font='900 19px sans-serif';x.textAlign='center';
  const mapLabel=(t,wx,wz,rot=0)=>{x.save();x.translate(px(wx),pz(wz));x.rotate(rot);
    x.fillStyle='rgba(0,0,0,.55)';const w=x.measureText(t).width+12;x.fillRect(-w/2,-14,w,26);
    x.fillStyle='#fff';x.fillText(t,0,5);x.restore();};
  mapLabel('御堂筋',0,-150,-Math.PI/2);mapLabel('中央大通り',-150,-14);
  mapLabel('国道2号',-330,-286);mapLabel('国道43号',-330,-104);
  mapLabel('環状高速',0,-158);mapLabel('近畿外環',398,30,-Math.PI/2);mapLabel('湾岸高速',-398,30,-Math.PI/2);
  mapLabel('なんば駅前',0,150);mapLabel('あいりん地区',0,214);mapLabel('大阪城公園',225,-62);
  if(fullMapView.zoom>1.4){for(const [ax,name] of OSAKA_NS)mapLabel(name,ax,318,-Math.PI/2);
    for(const [az,name] of OSAKA_EW)mapLabel(name,318,az);}
  for(const rail of railLines){line(rail.points,rail.css,rail.type==='subway'?4:5,!!rail.loop);
    for(const st of rail.stations){x.fillStyle='#fff';x.beginPath();x.arc(px(st.x),pz(st.z),5,0,7);x.fill();x.strokeStyle=rail.css;x.lineWidth=3;x.stroke();}}
  const dot=(wx,wz,color,r,label)=>{x.fillStyle=color;x.beginPath();x.arc(px(wx),pz(wz),r,0,7);x.fill();x.strokeStyle='rgba(0,0,0,.7)';x.lineWidth=2;x.stroke();
    if(label){x.font='900 21px sans-serif';x.textAlign='center';x.fillStyle='rgba(0,0,0,.55)';const w=x.measureText(label).width+14;x.fillRect(px(wx)-w/2,pz(wz)-r-30,w,27);x.fillStyle='#fff';x.fillText(label,px(wx),pz(wz)-r-9);}};
  for(const shop of shops){
    if(shop.type==='police'||shop.type==='koban')dot(shop.returnPos.x,shop.returnPos.z,'#1b3a6b',11,shop.name); // v84
    else dot(shop.returnPos.x,shop.returnPos.z,shop.landmark?'#ff8ac2':shop.mall?'#7fd0ff':'#55e58a',shop.mall?11:7,shop.mall?shop.name:null);
  }
  // v84 police units on the full map too
  for(const car of cars)if(car.police&&!car.dead)
    dot(car.group.position.x,car.group.position.z,Math.sin(performance.now()/160)>0?'#ff3333':'#3377ff',10,fullMapView.zoom>1.4?'パトカー':null);
  for(const officer of officers)if(!officer.dead)
    dot(officer.group.position.x,officer.group.position.z,'#1b3a6b',8,fullMapView.zoom>2?'警官':null);
  if(heli.g.visible)dot(heli.g.position.x,heli.g.position.z,'#ff3333',11,'警察ヘリ');
  for(const lm of LANDMARKS)dot(lm.x,lm.z,'#ff8ac2',10,lm.name);
  dot(AIRPORT.x,AIRPORT.z,'#7fd0ff',12,'うみべ空港');
  for(const air of aircraft)if(!air.dead)dot(air.group.position.x,air.group.position.z,'#ffffff',9,air.kind==='plane'?'飛行機':'ヘリ');
  for(const b of rideableBoats)dot(b.group.position.x,b.group.position.z,'#35d3f4',9,'ボート');
  for(const route of busRoutes)line(route.points,'rgba(46,158,91,.85)',5,true);
  for(const stop of busStops)dot(stop.shelterX,stop.shelterZ,'#2e9e5b',6,fullMapView.zoom>1.7?stop.name+'バス停':null);
  for(const car of routeBuses)dot(car.group.position.x,car.group.position.z,'#7be495',8,'バス');
  for(const st of railStations)dot(st.entrance.x,st.entrance.z,'#ffffff',6,fullMapView.zoom>1.7?st.name+'駅':null);
  dot(home.entrance.x,home.entrance.z,'#ffd23f',11,'家');
  const mt=missionTarget();
  if(currentMission().kind!=='escape'){
    drawNaviRoute(x,px,pz,9);
    dot(mt.x,mt.z,'#ffd23f',13,'目的地');
  }
  // player arrow (home/shop interiors map back to their entrances)
  const here=player.insideHome?home.entrance:player.insideShop>=0?shops[player.insideShop].returnPos:player.pos;
  x.save();x.translate(px(here.x),pz(here.z));
  const heading=player.mode==='drive'&&player.car?player.car.angle:player.mode==='boat'&&player.boat?player.boat.angle:player.mode==='bike'?player.bikeAngle:player.faceAngle;
  x.rotate(Math.atan2(Math.sin(heading),-Math.cos(heading)));
  x.fillStyle='#fff';x.strokeStyle='#111';x.lineWidth=3;x.beginPath();x.moveTo(0,-24);x.lineTo(15,18);x.lineTo(0,8);x.lineTo(-15,18);x.closePath();x.fill();x.stroke();x.restore();
  x.fillStyle='#fff';x.font='1000 34px sans-serif';x.textAlign='center';x.fillText('N',S/2,42);
}
function toggleMapPanel(force){
  const panel=$('mapPanel');if(!panel)return;
  const show=force!==undefined?force:panel.classList.contains('hidden');
  if(show){drawFullMap();$('weaponWheel')?.classList.add('hidden');$('areaPanel')?.classList.add('hidden');$('menuPanel')?.classList.add('hidden');}
  panel.classList.toggle('hidden',!show);
}
{ // Full-map pinch zoom, drag pan, buttons and wheel
  const c=$('fullMap'),pointers=new Map();let pinchDist=0,lastMid=null;
  const redraw=()=>{if(!$('mapPanel').classList.contains('hidden'))drawFullMap();};
  const zoomAt=(factor,clientX,clientY)=>{
    const r=c.getBoundingClientRect(),mx=((clientX??(r.left+r.width/2))-r.left)/r.width-.5,mz=((clientY??(r.top+r.height/2))-r.top)/r.height-.5;
    const before={x:fullMapView.cx+mx*1000/fullMapView.zoom,z:fullMapView.cz+mz*1000/fullMapView.zoom};
    fullMapView.zoom=clamp(fullMapView.zoom*factor,1,5);
    fullMapView.cx=before.x-mx*1000/fullMapView.zoom;fullMapView.cz=before.z-mz*1000/fullMapView.zoom;
    clampFullMapView();redraw();
  };
  c?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();try{c.setPointerCapture(e.pointerId);}catch(err){}pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){const p=[...pointers.values()];pinchDist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);lastMid={x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2};}});
  c?.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;e.preventDefault();e.stopPropagation();
    const prev=pointers.get(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const r=c.getBoundingClientRect(),worldPerPx=1000/fullMapView.zoom/r.width;
    if(pointers.size===1){fullMapView.cx-=(e.clientX-prev.x)*worldPerPx;fullMapView.cz-=(e.clientY-prev.y)*worldPerPx;clampFullMapView();redraw();}
    else if(pointers.size===2){const p=[...pointers.values()],d=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),mid={x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2};
      if(lastMid){fullMapView.cx-=(mid.x-lastMid.x)*worldPerPx;fullMapView.cz-=(mid.y-lastMid.y)*worldPerPx;}
      if(pinchDist>0&&d>0)zoomAt(d/pinchDist,mid.x,mid.y);else redraw();
      pinchDist=d;lastMid=mid;}
  });
  const endPointer=e=>{pointers.delete(e.pointerId);if(pointers.size<2){pinchDist=0;lastMid=null;}};
  c?.addEventListener('pointerup',endPointer);c?.addEventListener('pointercancel',endPointer);
  c?.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();zoomAt(e.deltaY<0?1.18:1/1.18,e.clientX,e.clientY);},{passive:false});
  {let at=0;const go=e=>{e.preventDefault();e.stopPropagation();const n=performance.now();if(n-at<300)return;at=n;zoomAt(1.45);};$('mapZoomIn')?.addEventListener('pointerdown',go);$('mapZoomIn')?.addEventListener('touchstart',go,{passive:false});$('mapZoomIn')?.addEventListener('click',go);}
  {let at=0;const go=e=>{e.preventDefault();e.stopPropagation();const n=performance.now();if(n-at<300)return;at=n;zoomAt(1/1.45);};$('mapZoomOut')?.addEventListener('pointerdown',go);$('mapZoomOut')?.addEventListener('touchstart',go,{passive:false});$('mapZoomOut')?.addEventListener('click',go);}
  {let at=0;const go=e=>{e.preventDefault();e.stopPropagation();const n=performance.now();if(n-at<300)return;at=n;fullMapView.zoom=1;fullMapView.cx=0;fullMapView.cz=0;redraw();};$('mapZoomReset')?.addEventListener('pointerdown',go);$('mapZoomReset')?.addEventListener('touchstart',go,{passive:false});$('mapZoomReset')?.addEventListener('click',go);}
}
let hudCd=0,minimapTick=0;
function updateHUD(dt){
  hudCd-=dt;if(hudCd>0)return;hudCd=.30;
  $('stars').textContent='★'.repeat(player.wanted)+'☆'.repeat(5-player.wanted);
  $('stars').style.color=player.wanted?'#ffd23f':'#fff';
  $('health').style.width=player.health+'%';
  $('armor').style.width=player.armor+'%';
  const staminaEl=$('stamina');if(staminaEl){staminaEl.style.width=player.stamina+'%';staminaEl.parentElement.style.opacity=player.stamina<96?1:.35;}
  $('btnRun').classList.toggle('on',runHeld||player.runAmount>.55);
  const hh=Math.floor(worldState.hour),mm=Math.floor((worldState.hour-hh)*60);
  const duskLabel=(worldState.hour>=16.6&&worldState.hour<19.2)?'夕方・':'';$('clock').textContent=`${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')} ${duskLabel}${worldState.weather==='rain'?'雨':worldState.wetness>.45?'雨上がり':worldState.weather==='cloud'?'曇り':'晴れ'}`;
  const mission=currentMission();
  $('objectiveText').textContent=mission.title;
  const timeLeft=missionTimeLeft();
  $('objectiveDist').textContent=player.insideHome?'家の中（拠点）':player.insideShop>=0?(shops[player.insideShop].landmark?shops[player.insideShop].name+'の中':shops[player.insideShop].mall?'モールの中':'店の中'):mission.kind==='escape'?(player.wanted?'警察の視界を切ろう':'手配度が付いたら逃げ切ろう'):`目的地まで ${Math.round(navi.route.length&&mission.kind!=='escape'?navi.remaining:player.pos.distanceTo(missionTarget()))}m${mission.needCar&&player.mode!=='drive'?'（車で）':mission.needBike&&player.mode!=='bike'?'（自転車で）':mission.kind==='train'?'（駅入口へ）':''} ${(()=>{const t=missionTarget(),a=Math.atan2(-(t.x-player.pos.x),-(t.z-player.pos.z))-player.yaw;const n=((a+Math.PI*3)%(Math.PI*2))-Math.PI;return ['↑','↗','→','↘','↓','↙','←','↖'][Math.round(n/(Math.PI/4)+8)%8];})()}${timeLeft!==null?` ／ 残り${Math.ceil(timeLeft)}秒`:''}${mission.need?` ／ 進捗 ${missionProgress}/${mission.need}`:''}${mission.kind==='collect'?` ／ ${missionCheckpoint}/${mission.targets.length}`:''}${mission.reward?` ／ 報酬¥${mission.reward.toLocaleString('ja-JP')}`:''}`;
  const interactText=interactLabel();$('btnInteract').textContent=interactText;
  if(player.mode==='walk'&&player.station){const bt=stoppedTrainAt(player.station);
    $('btnEnter').textContent=player.queuedBoard&&!bt?'乗車予約中':'電車に乗る';
    $('btnEnter').classList.toggle('actionable',!!bt);}
  else if(player.mode==='walk'&&rideTarget()){const rt=rideTarget();$('btnEnter').textContent=rt.label;$('btnEnter').classList.add('actionable');}
  else if(player.mode==='walk'&&nearestStationEntrance()&&!stationExitGrace(nearestStationEntrance()))$('btnEnter').textContent='駅に入る'; // v72
  else if(player.mode==='bus'&&player.bus){const canAlight=player.bus.dwell>0||player.bus.stolen||(busDriverDown(player.bus)&&Math.abs(player.bus.speed)<1.2);$('btnEnter').textContent=canAlight?'バスを降りる':player.bus.stopRequest?'降車ボタン済':'降車ボタン';$('btnEnter').classList.toggle('actionable',canAlight);}
  else if(player.mode==='walk'){$('btnEnter').textContent='乗る';$('btnEnter').classList.remove('actionable');}$('btnInteract').classList.toggle('actionable',interactText!=='調べる'&&(player.mode==='walk'||player.mode==='train'||player.mode==='bus'));
  $('money').textContent='¥'+player.money.toLocaleString('ja-JP');
  $('place').textContent=placeName();
  $('weapon').textContent=player.mode==='boat'?'ボート':player.mode==='bike'?'自転車':player.mode==='drive'?'運転中':player.mode==='fly'&&player.aircraft?player.aircraft.name:currentWeapon().name;
  $('ammo').textContent=player.mode==='boat'?'航行中':player.mode==='bike'?'漕いで移動':player.mode==='drive'?'運転中':player.mode==='fly'&&player.aircraft?`高度 ${Math.max(0,Math.round(player.aircraft.group.position.y))}m`:player.reloading>0?'装填中…':`${weaponAmmoText()}${player.mode==='train'&&player.train?` ／ 次は ${player.train.nextStation.name}`:player.mode==='bus'&&player.bus?` ／ 次は ${nextBusStop(player.bus.route,player.bus.routeS).name}`:''}`;
  document.body.classList.toggle('train-drive',player.mode==='train'&&!!(player.train&&player.train.playerDrive));
  document.body.classList.toggle('train-cab',player.mode==='train'&&!!(player.train&&player.train.playerDrive&&player.trainCab));
  {const mn=$('masconNotch');if(mn&&player.train)mn.textContent=(player.train.notch||0)>0?'力行'+player.train.notch:(player.train.notch||0)<0?'ブレーキ'+(-player.train.notch):'惰行';
   // v84 notch bar + stopping guide (target speed for a service stop)
   const bar=$('masconBar'),guide=$('masconGuide');
   if(bar&&player.train){const idx=(player.train.notch||0)+5;
     if(bar.dataset.idx!==String(idx)){bar.dataset.idx=String(idx);
       [...bar.children].forEach((el,i)=>el.classList.toggle('on',i===idx));}}
   if(guide&&player.train&&player.train.playerDrive){
     const sd=trainStationSignedDistance(player.train);
     const kmh=Math.round(player.train.speed*3.6);
     const target=Math.round(Math.sqrt(2*.55*Math.max(0,sd))*3.6);
     const advice=sd<-3?'過ぎてる！止めてドア':(sd<12&&player.train.speed<1)?'停車位置！ドアを開けよう'
       :kmh>target+8?'ブレーキ開始！':kmh>target+2?'そろそろブレーキ':sd>60?'力行OK':'そのまま';
     guide.textContent=`${player.train.nextStation.name}まで${sd>=0?Math.round(sd)+'m':'過ぎ'+Math.round(-sd)+'m'}・目安${target}km/h・${advice}`;
     guide.classList.toggle('warn',advice.includes('ブレーキ開始')||advice.includes('過ぎてる'));
   }}
  $('speed').textContent=player.mode==='boat'&&player.boat?`${Math.round(Math.abs(player.boat.speed)*3.6)} km/h`:player.mode==='bike'?`${Math.round(Math.abs(player.bikeSpeed)*3.6)} km/h`:player.mode==='fly'&&player.aircraft?`${Math.round(Math.abs(player.aircraft.speed)*3.6)} km/h　高度${Math.max(0,Math.round(player.aircraft.group.position.y))}m`:player.mode==='drive'&&player.car?`${Math.round(Math.abs(player.car.speed)*3.6)} km/h　${player.car.own?'自分の':''}${CAR_LABELS[player.car.police?'police':player.car.type]||''}　ブースト${Math.round(player.boost)}%${player.car.health<player.car.maxHealth*.92?`　損傷${Math.round((1-player.car.health/player.car.maxHealth)*100)}%`:''}`:player.mode==='train'&&player.train?`${Math.round(player.train.speed*3.6)} km/h${player.train.playerDrive&&player.trainCab?`　マスコン${(player.train.notch||0)>0?'力行'+player.train.notch:(player.train.notch||0)<0?'ブレーキ'+(-player.train.notch):'惰行'}　${player.train.nextStation.name}まで${(()=>{const sd=Math.round(trainStationSignedDistance(player.train));return sd>=0?sd+'m':'過ぎ'+(-sd)+'m';})()}　評価${player.trainRating??100}・クレーム${player.trainComplaints||0}`:''}${player.train.health<(player.train.maxHealth||650)*.92?`　損傷${Math.round((1-player.train.health/(player.train.maxHealth||650))*100)}%`:''}`:player.mode==='bus'&&player.bus?`${Math.round(Math.abs(player.bus.speed)*3.6)} km/h`:(player.stamina<96?`スタミナ ${Math.round(player.stamina)}`:'');
  if((minimapTick++%3)===0)drawMinimap();
}
// GTA-style compass strip: cardinal ticks scroll with heading, ◆ marks the mission bearing.
{const strip=$('compassStrip'),labels=['北','北東','東','南東','南','南西','西','北西'];
 for(let rep=-1;rep<=1;rep++)for(let d=0;d<360;d+=15){
   const x=(rep*360+d)*2;
   if(d%45===0){const s=document.createElement('span');s.textContent=labels[d/45];s.style.left=x+'px';if(d===0)s.style.color='#ffd23f';strip.appendChild(s);}
   else{const t=document.createElement('i');t.style.left=x+'px';strip.appendChild(t);}
 }}
const compassStripEl=$('compassStrip'),compassMarkerEl=$('compassMarker');
function updateCompass(){
  let heading=-player.yaw;while(heading>Math.PI)heading-=Math.PI*2;while(heading<-Math.PI)heading+=Math.PI*2; // 0 = north (-z), clockwise
  compassStripEl.style.transform=`translateX(${-heading*180/Math.PI*2}px)`;
  const t=missionTarget(),bearing=Math.atan2(t.x-player.pos.x,-(t.z-player.pos.z));
  let rel=bearing-heading;while(rel>Math.PI)rel-=Math.PI*2;while(rel<-Math.PI)rel+=Math.PI*2;
  const marker=compassMarkerEl,px=clamp(rel*180/Math.PI*2,-(innerWidth<700?96:136),innerWidth<700?96:136);
  marker.style.transform=`translateX(calc(-50% + ${px}px))`;
  marker.style.opacity=Math.abs(rel)>2.4?.35:1;
}

// v74/v75: black-screen / heaviness root causes measured in the harness:
// 241,694 meshes, 113 point lights, 10,067 materials. Every point light
// is compiled into every lit shader on iPhone, and three.js walks the
// whole graph each frame. Fix: (1) only the nearest 8 point lights are
// ever enabled (constant count, so no shader recompiles when they swap),
// (2) static top-level objects are bucketed into 100m cells and whole
// cells hide beyond view distance, (3) a lost WebGL context or a render
// exception is shown on screen and recovered, never silent black.
const _dynamicRoots=new Set();
try{const addRoot=o=>{if(o&&o.isObject3D)_dynamicRoots.add(o);};
  const scan=a=>{for(const it of a||[]){addRoot(it?.group);addRoot(it?.g);addRoot(it?.rig?.group);addRoot(it?.bike?.g);
    for(const c of it?.cars||[])addRoot(c?.group);}};
  scan(peds);scan(cars);scan(routeBuses);scan(victims);scan(cats);scan(dogs);scan(pigeons);
  scan(boats);scan(fishermen);scan(cyclists);scan(parkedBikes);
  try{scan(trains);}catch(e){}
  addRoot(playerAvatar);addRoot(skyDome);addRoot(cloudGroup);addRoot(starField);addRoot(rainbow);
  addRoot(sunSprite);addRoot(moon);addRoot(ferris);addRoot(camera);
}catch(e){console.warn('[cull-setup]',e);}
const _pointLights=[];
scene.traverse(o=>{if(o.isPointLight&&o.parent!==camera)_pointLights.push(o);});
const _lightPos=new THREE.Vector3();
function updateLightPool(center){
  if(_pointLights.length<=8)return;
  const scored=_pointLights.map(l=>{l.getWorldPosition(_lightPos);
    return{l,d:_lightPos.distanceToSquared(center)-(l.intensity>0?400:0)};});
  scored.sort((a,b)=>a.d-b.d);
  scored.forEach((e,i)=>{e.l.visible=i<8;});
}
const _cells=new Map();let _cellList=[];
try{scene.updateMatrixWorld(true);
  const box3=new THREE.Box3(),center=new THREE.Vector3(),size=new THREE.Vector3();
  for(const o of [...scene.children]){
    if(_dynamicRoots.has(o)||o.isLight||o.isCamera||o===skyDome)continue;
    if(!o.isMesh&&!o.isGroup&&!o.isSprite&&!o.isLine&&!o.isPoints)continue;
    box3.setFromObject(o);if(box3.isEmpty())continue;
    box3.getCenter(center);box3.getSize(size);
    const radius=Math.max(size.x,size.z)/2;
    if(!Number.isFinite(center.x)||radius>95)continue; // ground/roads/rivers stay
    const key=Math.floor(center.x/100)+','+Math.floor(center.z/100);
    if(!_cells.has(key))_cells.set(key,{x:Math.floor(center.x/100)*100+50,z:Math.floor(center.z/100)*100+50,items:[]});
    if(LANDMARKS.some(l=>Math.hypot(center.x-l.x,center.z-l.z)<l.r+34))o.userData.farKeep=true; // v76 deck panorama
    _cells.get(key).items.push(o);
  }
  _cellList=[..._cells.values()];
}catch(e){console.warn('[cell-setup]',e);_cellList=[];}
// v75: freeze static matrices. updateMatrixWorld walked ~292k
// objects every frame even when cell-culled; that was the main CPU
// cost. Dynamic roots and known animated objects keep auto-updating;
// anything spawned later (effects/decals/projectiles) is unaffected.
try{
  const keepAuto=new Set();
  const keep=root=>{if(root&&root.isObject3D)root.traverse(o=>keepAuto.add(o));};
  for(const r of _dynamicRoots)keep(r);
  try{for(const b of birds)keep(b.g);}catch(e){}
  try{for(const person of PARK.staff)keep(person.rig&&person.rig.group);}catch(e){}
  keep(PARK.globe);keep(PARK.globeRing);keep(PARK.parkWheel);keep(PARK.carousel);keep(PARK.waterBoat);
  for(const f of PARK.flags||[])keep(f.obj);
  for(const c of PARK.coasterTrain||[])keep(c);
  for(const f of PARK.floats||[]){keep(f.g);keep(f.star);}
  try{for(const shop of shops){keep(shop.door);for(const a of shop.anim||[])keep(a.obj);
    if(shop.clerkRig)keep(shop.clerkRig.group);}}catch(e){}
  try{for(const d of home.doors||[])keep(d.pivot);}catch(e){}
  try{for(const item of breakables)keep(item.group);}catch(e){}
  try{for(const st of railStations)keep(st.ring);}catch(e){}
  keep(missionMarker);keep(rain);keep(headlight);keep(headlight.target);
  scene.updateMatrixWorld(true);
  let frozen=0;
  scene.traverse(o=>{
    if(o===scene||o.isLight||keepAuto.has(o))return;
    o.updateMatrix();o.matrixAutoUpdate=false;frozen++;
  });
  window.__frozenCount=frozen;
}catch(e){console.warn('[freeze-static]',e);}
function updateCellCulling(center){
  const view=telescope?Math.max(360,[330,285,228,192][qualityLevel]):[330,285,228,192][qualityLevel]; // v83 wider city while zoomed
  const high=player.deck||telescope||player.pos.y>42; // v83
  for(const cell of _cellList){
    const vis=Math.hypot(cell.x-center.x,cell.z-center.z)<view;
    for(const o of cell.items){
      const v=vis||(high&&o.userData.farKeep);
      if(o.visible!==v)o.visible=v;
    }
  }
}
let _renderFails=0,_contextLost=false;
function showRenderProblem(text){
  try{const m=$('message');if(m){m.textContent=text;m.style.opacity=1;messageTimer=6;}}catch(e){}
}
renderer.domElement.addEventListener('webglcontextlost',e=>{
  e.preventDefault();_contextLost=true;
  showRenderProblem('描画が止まったため、軽い設定で再読み込みします');
  try{if(!sessionStorage.getItem('osakaCtxReload')){sessionStorage.setItem('osakaCtxReload','1');
    setTimeout(()=>location.reload(),900);}}catch(err){}
});
renderer.domElement.addEventListener('webglcontextrestored',()=>{
  _contextLost=false;showRenderProblem('描画が復帰しました');
});
let _blackChecks=0,_blackStep=0;
function checkBlackFrame(){
  // v75: sample the drawing buffer right after render. An all-zero
  // buffer means shaders/context failed silently; recover in stages
  // and say so on screen instead of leaving a black canvas.
  try{
    const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    if(!w||!h)return;
    const px=new Uint8Array(4);let lit=0;
    for(let i=1;i<=5;i++)for(let j=1;j<=5;j++){
      gl.readPixels(Math.floor(w*i/6),Math.floor(h*j/6),1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
      if(px[0]+px[1]+px[2]>12)lit++;
    }
    if(lit>0){_blackChecks=0;return;}
    if(++_blackChecks<2)return;
    _blackChecks=0;_blackStep++;
    if(_blackStep===1){syncRendererSize();pixelRatioCap=Math.min(pixelRatioCap,1.2);syncRendererSize();
      showRenderProblem('描画が黒いため、画面サイズを合わせ直しました');}
    else if(_blackStep===2){if(skyDome)skyDome.visible=false;scene.environment=null;
      scene.background=new THREE.Color(0x8fb6d4);renderer.setClearColor(0x8fb6d4,1);
      showRenderProblem('描画が黒いため、空と反射を切って続けます');}
    else if(_blackStep===3){showRenderProblem('3D描画ができません。ブラウザを再読み込みするか、別のブラウザで開いてください');}
  }catch(e){}
}
function renderFrame(){
  if(_contextLost)return;
  {const wantFar=(player.deck||telescope||player.pos.y>42)?1500:[620,460,340,280][qualityLevel];
   if(camera.far!==wantFar){camera.far=wantFar;camera.updateProjectionMatrix();}}
  try{renderer.render(scene,camera);_renderFails=0;
    if(frameCount%90===30)checkBlackFrame();}
  catch(err){
    _renderFails++;console.warn('[render]',err);
    // staged recovery instead of silent black: shed the expensive parts
    if(_renderFails===1){sun.castShadow=false;renderer.shadowMap.enabled=false;
      showRenderProblem('描画エラーのため影を切って続けます');}
    else if(_renderFails===2){scene.environment=null;pixelRatioCap=.8;renderer.setPixelRatio(.8);
      showRenderProblem('描画エラーのため軽い設定で続けます');}
    else if(_renderFails===3){showRenderProblem('描画できません: '+(err&&err.message?err.message:err));}
  }
}
const clock=new THREE.Clock();let qualityTimer=0,qualityFrames=0,qualityLongFrames=0,qualityCooldown=0,cullTimer=0,stableFrames=0,frameCount=0;
const _errSeen=new Set();
function safe(name,fn){try{fn();}catch(err){if(!_errSeen.has(name)){_errSeen.add(name);console.warn('[safe]',name,err);}}}
function animate(){
  requestAnimationFrame(animate);
  // A stray exception in one subsystem must never leave a black screen:
  // HUD + render still run for that frame.
  try{animateFrame();}
  catch(err){if(!_errSeen.has('frame')){_errSeen.add('frame');console.warn('[safe] frame',err);}
    safe('hud',()=>updateHUD(0));renderFrame();}
}
function animateFrame(){
  const dt=Math.min(clock.getDelta(),.05),now=performance.now()/1000;
  if(![player.pos.x,player.pos.y,player.pos.z].every(Number.isFinite)||player.pos.y<-14||(player.insideShop<0&&!player.insideHome&&(Math.abs(player.pos.x)>WORLD+40||Math.abs(player.pos.z)>WORLD+40))){
    player.station=null;player.train=null;player.trainSeated=false;player.bus=null;player.busSeated=false;player.mode='walk';player.insideShop=-1;player.insideHome=false;
    document.body.classList.remove('driving','busdrive','cycling','train','bus','flying','boating');
    player.pos.copy(home.entrance);player.pos.y=0;player.vel.set(0,0,0);player.vy=0;player.onGround=true;player.elevated=false;
    if(started)message('家の前に戻った',2.2);
  }
  if(started&&!player.dead){
    safe('trains',()=>updateTrains(dt,now));safe('player',()=>updatePlayer(dt,now));safe('landmarks',()=>updateLandmarks(dt,now));safe('park',()=>updatePark(dt,now));
    if(player.mode==='walk'&&player.station&&Math.abs(stationLocal(player.station,player.pos).across)<4.2){
      const nearTrain=trains.find(t=>t.line===player.station.line&&Math.abs(t.speed)>3&&t.cars?.[0]&&t.cars[0].group.position.distanceTo(player.pos)<55);
      if(nearTrain&&now>(player.trackWarnCd||0)){player.trackWarnCd=now+3.5;message('電車が来る！線路からホームへ戻って（「調べる」で戻れる）',2.8);beep(988,.16,'square',.06);setTimeout(()=>beep(988,.16,'square',.055),210);}
    }
    safe('traffic',()=>updateTraffic(dt));safe('buses',()=>{updateRouteBuses(dt,now);updateBusFun(dt,now);});safe('police',()=>updatePolice(dt,now));
    safe('heli',()=>updateHeli(dt,now));safe('peds',()=>updatePeds(dt));
    ambientTick++;const adt=dt*2;
    if(ambientTick%2===0){safe('cats',()=>updateCats(adt,now));safe('dogs',()=>updateDogs(adt,now));safe('pigeons',()=>updatePigeons(adt,now));safe('boats',()=>updateBoats(adt,now));}
    else{safe('fishermen',()=>updateFishermen(adt,now));safe('cyclists',()=>updateCyclists(adt,now));safe('stalls',()=>updateFoodStalls(adt,now));}
    safe('victims',()=>updateVictims(dt,now));safe('animals',()=>updateAnimals(dt));safe('breakables',()=>updateBreakables(dt));
    safe('reports',()=>updateReports(dt));safe('vehicleDamage',()=>updateVehicleDamage(dt));safe('wrecks',()=>updateWrecks(dt));safe('decals',()=>updateDecals(dt,now)); // v84 wreck removal/respawn
    safe('carCollisions',()=>updateCarCollisions(dt));safe('mission',()=>updateMission(dt));safe('navi',()=>updateNavi(dt));
  }else{
    const t=now*.045;camera.position.set(Math.sin(t)*95,42,Math.cos(t)*95+35);camera.lookAt(0,18,0);gun.visible=false;playerAvatar.visible=false;
    safe('trains',()=>updateTrains(dt,now));safe('traffic',()=>updateTraffic(dt));safe('buses',()=>{updateRouteBuses(dt,now);updateBusFun(dt,now);});safe('heli',()=>updateHeli(dt,now));
    safe('peds',()=>updatePeds(dt));safe('cats',()=>updateCats(dt,now));safe('dogs',()=>updateDogs(dt,now));
    safe('pigeons',()=>updatePigeons(dt,now));safe('boats',()=>updateBoats(dt,now));
    safe('fishermen',()=>updateFishermen(dt,now));safe('cyclists',()=>updateCyclists(dt,now));
    safe('stalls',()=>updateFoodStalls(dt,now));safe('victims',()=>updateVictims(dt,now));safe('animals',()=>updateAnimals(dt));safe('breakables',()=>updateBreakables(dt));safe('park',()=>updatePark(dt,now));
  }
  if(messageTimer>0){messageTimer-=dt;if(messageTimer<=0)$('message').style.opacity=0;}
  for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;
    if(e.vel){e.obj.position.addScaledVector(e.vel,dt);e.vel.y-=5*dt;}
    if(e.grow){const k=1+e.grow*dt;e.obj.scale.x*=k;e.obj.scale.y*=k;e.obj.scale.z*=k;}
    if(e.baseScale){const k=e.baseScale*clamp(e.life/e.maxLife,0,1);e.obj.scale.set(k,k,k);}
    else if(e.obj.material&&e.obj.material.transparent)e.obj.material.opacity=e.baseOpacity!==undefined?e.baseOpacity*clamp(e.life/e.maxLife,0,1):Math.max(0,e.life*1.6);
    if(e.life<=0){e.obj.parent?.remove(e.obj);if(e.disposeGeo)e.obj.geometry.dispose();if(e.disposeMat)e.obj.material.dispose();effects.splice(i,1);}}
  safe('projectiles',()=>updateProjectiles(dt));safe('fire',()=>updateFirePatches(dt));
  if(ferris)ferris.rotation.z+=dt*.12;safe('signals',()=>updateSignals(dt,now));safe('env',()=>updateEnvironment(dt,now));safe('shopDoors',()=>updateShopDoors(dt,now));safe('homeDoors',()=>updateHomeDoors(dt));
  if(player.insideShop>=0&&shops[player.insideShop].clerkRig){const cv=shops[player.insideShop].clerkVictim;
    if(cv&&cv.dead)poseHuman(shops[player.insideShop].clerkRig,{phase:0,speed:0,moving:0,fall:cv.fall,idle:0});
    else poseHuman(shops[player.insideShop].clerkRig,{phase:0,speed:0,moving:0,idle:now,aim:.07,talk:(talkSpeaker&&talkSpeaker.rig===shops[player.insideShop].clerkRig&&(talkSpeaker.talkT||0)>0)?1:0,crouch:cv&&cv.crouch>0?.72:0,handsUp:cv&&cv.panic>0?1:0,stumble:cv&&cv.stumble>0?clamp(cv.stumble,0,1):0});}
  qualityTimer+=dt;qualityFrames++;if(dt>.034)qualityLongFrames++; // v73 long-frame guard: avg fps can hide stutter
  if(started&&Math.random()<dt*.2)safe('save',saveProgress);
  if(qualityTimer>.3){
    const fps=qualityFrames/qualityTimer,longRatio=qualityLongFrames/Math.max(1,qualityFrames);
    qualityTimer=0;qualityFrames=0;qualityLongFrames=0;
    const applyQuality=()=>{syncRendererSize();
      camera.far=(typeof player!=='undefined'&&(player.deck||telescope||player.pos.y>42))?1500:[620,460,340,280][qualityLevel];camera.updateProjectionMatrix();
      sun.castShadow=qualityLevel<2;renderer.shadowMap.needsUpdate=true;
      const sr=qualityLevel>=1?44:58;sun.shadow.camera.left=-sr;sun.shadow.camera.right=sr;sun.shadow.camera.top=sr;sun.shadow.camera.bottom=-sr;sun.shadow.camera.updateProjectionMatrix();
      rainGeo.setDrawRange(0,Math.floor(rainCount*[1,.6,.35,.18][qualityLevel]));};
    // v73 governor: shed load fast (fps or long frames), recover slowly
    // with a cooldown so it never oscillates; resolution floor .8 and it
    // always recovers (the v55 permanent-blur bug stays fixed). Phones
    // trade the shadow pass for sharpness (contact shadows remain).
    const beforeQ=qualityLevel,beforeP=pixelRatioCap;
    if(fps<50||longRatio>.25){
      if(qualityLevel<3)qualityLevel=Math.min(3,qualityLevel+(fps<36||longRatio>.5?2:1));
      else pixelRatioCap=Math.max(fps<30?.8:1.0,pixelRatioCap-.08); // v75: below 1.0 reads as pixelated; only under real load
      stableFrames=0;qualityCooldown=4; // ~1.2s before any step back up
    }else if(fps>57&&longRatio<.08){
      if(qualityCooldown>0)qualityCooldown--;
      else if(++stableFrames>=6){stableFrames=0; // ~1.8s truly smooth
        if(qualityLevel>(innerWidth<900?2:0))qualityLevel--;
        else if(pixelRatioCap<pixelRatioMax)pixelRatioCap=Math.min(pixelRatioMax,pixelRatioCap+.08);
        else if(qualityLevel>0)qualityLevel--;
      }
    }else stableFrames=0;
    if(qualityLevel!==beforeQ||pixelRatioCap!==beforeP)applyQuality(); // no realloc when nothing changed
  }
  if(frameCount%60===0){const{w,h}=viewSize();
    if(Math.abs(camera.aspect-w/h)>.01)syncRendererSize();} // v75 in-app browser chrome show/hide
  cullTimer-=dt;
  if(cullTimer<=0){cullTimer=.5;const _cc=telescope?telescope.pos:started?player.pos:camera.position; // v83 cull around the scope
    safe('cells',()=>updateCellCulling(_cc));safe('lights',()=>updateLightPool(_cc));const cullScale=[1,.5,.28,.18][qualityLevel]; // v77 far people/cars culled sooner; near detail kept
    const _vc=telescope?telescope.pos:player.pos,_vr=telescope?4:1; // v83 see traffic/people in the zoomed view
    for(const ped of peds)ped.group.visible=ped.active!==false&&ped.group.position.distanceToSquared(_vc)<25600*cullScale*_vr;
    for(const cat of cats)cat.g.visible=cat.g.position.distanceToSquared(_vc)<25600*cullScale*_vr;
    for(const pg of pigeons)pg.g.visible=pg.g.position.distanceToSquared(_vc)<25600*_vr||pg.state==='fly';
    for(const pb of parkedBikes)pb.visible=pb===player.bike?.g||pb.position.distanceToSquared(_vc)<12100*_vr;
    for(const dog of dogs)dog.g.visible=dog.g.position.distanceToSquared(_vc)<25600*cullScale*_vr;
    for(const cy of cyclists)if(cy.bike?.g)cy.bike.g.visible=cy.bike.g.position.distanceToSquared(_vc)<36100*cullScale*_vr;
    for(const f of fishermen)f.g.visible=f.g.position.distanceToSquared(_vc)<36100*cullScale*_vr;
    for(const car of cars){
      const d2=car.group.position.distanceToSquared(_vc);
      car.group.visible=car===player.car||car.police||d2<36100*cullScale*_vr; // v83
      setCarDetail(car,car===player.car||d2<1225); // v71 detail <35m
    }
  }
  if(window.__water)window.__water.material.map.offset.y=(now*.012)%1;
  frameCount++;
  if(qualityLevel<2&&frameCount%(qualityLevel>=1?4:3)===0)renderer.shadowMap.needsUpdate=true; // shadows at 1/2-1/3 rate
  safe('hud',()=>updateHUD(dt));if(frameCount%3===0)safe('compass',()=>updateCompass());
  renderFrame();
}
let _restored=false;
try{_restored=restoreSavedPosition();}catch(e){console.warn('[restore]',e);_restored=false;}
if(!_restored){
  player.insideHome=true;player.insideShop=-1;player.mode='walk';player.station=null;player.train=null;
  player.pos.copy(home.startPos);player.yaw=Math.PI/2;player.faceAngle=-Math.PI/2;player.pitch=-.06;
}
try{syncLegacyAmmo();refreshWeaponUI();}catch(e){console.warn('[init-ui]',e);}
playerAvatar.position.copy(player.pos);playerAvatar.rotation.set(0,player.faceAngle,0);
camera.position.set(player.pos.x+Math.sin(player.yaw)*4.6,player.pos.y+2.1,player.pos.z+Math.cos(player.yaw)*4.6);cameraPos.copy(camera.position);
animate();
// v57/v58: tell the inline bootstrap in index.html that loading
// finished. A tap made while the module/world was still loading is
// queued there and starts the game now instead of being silently
// lost. Clear any earlier failure flag so the button is スタート.
window.__gameReady=true;window.__loadFailed=false;
{const b=$('startBtn');if(b&&!started)b.textContent='スタート';}
if(window.__startQueued){window.__startQueued=false;startGame();}
