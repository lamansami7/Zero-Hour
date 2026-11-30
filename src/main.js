import * as THREE from 'three';
import './style.css';

const $ = (s) => document.querySelector(s);
const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101a22);
scene.fog = new THREE.FogExp2(0x101a22, 0.012);
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.08, 240);
camera.rotation.order = 'YXZ';
camera.position.set(0,1.7,9);
camera.rotation.set(-0.035,0,0);
scene.add(camera);

const mats = {};
const mat = (name, color, roughness=.8, metalness=.05, extra={}) => mats[name] = new THREE.MeshStandardMaterial({color, roughness, metalness, ...extra});
mat('road',0x202a30,.28,.35); mat('concrete',0x555c5e,.92); mat('dark',0x111a20,.55,.45); mat('steel',0x687a7e,.34,.72); mat('glass',0x16282e,.18,.7,{emissive:0x10212a,emissiveIntensity:.5});
mat('blue',0x33d9ff,.25,.25,{emissive:0x16bce8,emissiveIntensity:2.2}); mat('orange',0xff7138,.35,.2,{emissive:0xe74c22,emissiveIntensity:1.6}); mat('yellow',0xd7af5d,.65,.1); mat('robot',0x333e42,.42,.68); mat('robotLight',0xb5c4c4,.25,.75); mat('red',0xff343c,.25,.25,{emissive:0xf31326,emissiveIntensity:2.8}); mat('foliage',0x34483e,.95); mat('rain',0x89c8e1,.15,.1,{transparent:true,opacity:.45});
const boxGeo=new THREE.BoxGeometry(1,1,1), sphereGeo=new THREE.SphereGeometry(1,12,8), cylGeo=new THREE.CylinderGeometry(.5,.5,1,12);
const addBox=(parent, material, x,y,z,sx,sy,sz, cast=true)=>{const o=new THREE.Mesh(boxGeo,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o;};
const addLight=(color,intensity,distance,x,y,z)=>{const l=new THREE.PointLight(color,intensity,distance,2);l.position.set(x,y,z);scene.add(l);return l;};
// Detailed first-person energy weapon silhouettes are attached to the camera, not UI sprites.
const weaponRigs=[];
function buildWeaponRig(kind){const rig=new THREE.Group();camera.add(rig);rig.position.set(.39,-.34,-.58);rig.rotation.set(-.04,-.04,0);const accent=kind===1?mats.orange:mats.blue;addBox(rig,mats.dark,0,0,0,.17,.17,.62,false);addBox(rig,mats.robot,0,.035,-.05,.22,.22,.39,false);addBox(rig,mats.dark,0,-.15,.12,.18,.19,.25,false);addBox(rig,accent,0,.075,-.24,.12,.025,.17,false);const barrel=new THREE.Mesh(cylGeo,mats.steel);barrel.rotation.x=Math.PI/2;barrel.scale.set(.045,.28,.045);barrel.position.set(0,.01,-.38);rig.add(barrel);const muzzle=new THREE.Mesh(cylGeo,accent);muzzle.rotation.x=Math.PI/2;muzzle.scale.set(.075,.075,.075);muzzle.position.set(0,.01,-.52);rig.add(muzzle);for(let x of [-.13,.13])addBox(rig,mats.robotLight,x,.09,-.09,.035,.035,.34,false);const sight=addBox(rig,mats.dark,0,.16,-.08,.09,.11,.14,false);addBox(rig,accent,0,.22,-.08,.035,.02,.045,false);if(kind===1){for(let i=0;i<3;i++){const coil=new THREE.Mesh(new THREE.TorusGeometry(.09,.018,6,16),accent);coil.rotation.x=Math.PI/2;coil.position.set(0,.04,-.19-i*.1);rig.add(coil);}rig.scale.set(1.08,1.08,1.1);}if(kind===2){addBox(rig,mats.robot,0,-.03,-.24,.3,.25,.18,false);addBox(rig,mats.orange,0,.08,-.3,.1,.025,.08,false);rig.scale.set(1.15,1.15,.9);}rig.visible=false;weaponRigs.push(rig);return rig;}
buildWeaponRig(0);buildWeaponRig(1);buildWeaponRig(2);

// A deliberately handcrafted, compact district assembled from reusable procedural architecture.
const hemiLight=new THREE.HemisphereLight(0x6c91aa,0x101319,1.25);scene.add(hemiLight);
const moon=new THREE.DirectionalLight(0x9acbdf,2.1);moon.position.set(-16,30,12);moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);moon.shadow.camera.left=-38;moon.shadow.camera.right=38;moon.shadow.camera.top=42;moon.shadow.camera.bottom=-42;moon.shadow.bias=-.0005;scene.add(moon);
const ground=addBox(scene,mats.road,0,-.18,-35,42,.35,150,false);
const windowSets={glass:[],blue:[],orange:[]};
for(let side of [-1,1]){
 addBox(scene,mats.concrete,side*5.9,.02,-34,2,.2,150,false);
 for(let i=0;i<15;i++){
  const z=15-i*9.4, x=side*(10.5+Math.random()*5), w=7+Math.random()*5, d=8+Math.random()*5, h=12+Math.random()*35;
  const b=addBox(scene, i%4===0?mats.dark:mats.concrete,x,h/2-.05,z,w,h,d); b.rotation.y=(Math.random()-.5)*.08;
  addBox(scene,mats.dark,x,h+.12,z,w+.25,.25,d+.25,false);
  // Lit and dark window bays make the towers read at a distance without a texture download.
  const rows=Math.min(12,Math.floor(h/2.5));
  for(let r=0;r<rows;r++) for(let c=0;c<Math.floor(d/1.7);c++){
   if(Math.random()>.67) continue;
   const wx=x-side*(w/2+.028), wy=1.25+r*2.15, wz=z-d/2+.8+c*1.65;
   const tint=Math.random()>.92?'orange':Math.random()>.83?'blue':'glass';
   windowSets[tint].push([wx,wy,wz]);
  }
  // Broken silhouettes and facade ribs.
  for(let c=-1;c<=1;c++) addBox(scene,mats.dark,x+c*w*.32,h*.52,z-d*.505,.13,h*.94,.18,false);
  if(i%3===1){const neon=addBox(scene,i%2?mats.blue:mats.orange,x+side*(w*.51),h*.32,z-d*.52,.12,3.2,.22,false);}
 }
}
// Batched emissive facade windows keep a rich skyline inexpensive to draw.
for(const [tint,locations] of Object.entries(windowSets)){
 if(!locations.length)continue;
 const material=tint==='orange'?mats.orange:tint==='blue'?mats.blue:mats.glass;
 const instances=new THREE.InstancedMesh(boxGeo,material,locations.length),dummy=new THREE.Object3D();
 for(let i=0;i<locations.length;i++){const [x,y,z]=locations[i];dummy.position.set(x,y,z);dummy.scale.set(.035,1.05,.72);dummy.updateMatrix();instances.setMatrixAt(i,dummy.matrix);}
 instances.castShadow=false;instances.receiveShadow=true;scene.add(instances);
}
// Road lines, puddle-like reflective plates, scattered debris, street furniture.
for(let z=15;z>-115;z-=8){addBox(scene,mats.yellow,0,-.001,z,.09,.015,3.4,false);}
for(let i=0;i<34;i++){
 const side=Math.random()>.5?1:-1, x=side*(4.8+Math.random()*3.8), z=12-Math.random()*115;
 const slab=addBox(scene,i%3===0?mats.steel:mats.concrete,x,.07,z,.3+Math.random()*1.4,.12,.3+Math.random()*1.2);slab.rotation.y=Math.random()*2;
 if(i%5===0){const post=addBox(scene,mats.dark,x,.95,z,.13,1.8,.13);post.rotation.z=.15;}
 if(i%7===0){ // overgrown planter
  addBox(scene,mats.dark,x,.35,z,1.7,.65,.9);for(let j=0;j<4;j++){const leaf=new THREE.Mesh(sphereGeo,mats.foliage);leaf.position.set(x+(Math.random()-.5),.8+Math.random()*.4,z+(Math.random()-.5));leaf.scale.set(.22,.7,.22);scene.add(leaf);}
 }
}
// Abandoned vehicles with body shell, windscreen, lights and wheels.
const carColliders=[];
function makeCar(x,z,rot=0){const g=new THREE.Group();g.position.set(x,.1,z);g.rotation.y=rot;scene.add(g);addBox(g,mats.dark,0,.55,0,2.1,.75,4.2);addBox(g,mats.steel,0,1.05,-.2,1.65,.68,1.8);addBox(g,mats.glass,0,1.12,-.24,1.48,.45,1.55,false);for(const sx of [-1,1])for(const sz of [-1,1]){const w=new THREE.Mesh(cylGeo,mats.dark);w.rotation.z=Math.PI/2;w.scale.set(.42,.22,.42);w.position.set(sx*1.08,.32,sz*1.25);g.add(w);}for(let sx of [-.72,.72])addBox(g,mats.orange,sx,.52,2.1,.32,.16,.08,false);carColliders.push({x,z,r:1.55});return g;}
makeCar(-2.7,-15,-.15);makeCar(2.6,-42,.32);makeCar(-2.7,-75,.1);
const lootCaches=[];
function makeLoot(x,z){const g=new THREE.Group();g.position.set(x,.08,z);scene.add(g);addBox(g,mats.dark,0,.35,0,.72,.65,.55);addBox(g,mats.steel,0,.69,0,.76,.08,.58);addBox(g,mats.orange,0,.42,.29,.22,.08,.025,false);const beacon=new THREE.Mesh(new THREE.SphereGeometry(.07,8,6),mats.orange);beacon.position.set(0,.83,0);g.add(beacon);lootCaches.push({group:g,beacon,x,z,claimed:false});}
makeLoot(-1.9,-30);makeLoot(2.1,-58);makeLoot(-1.8,-91);
// Street lamps and hanging cables.
for(let z=10;z>-100;z-=18) for(let side of [-1,1]){const x=side*5.15;addBox(scene,mats.dark,x,3.1,z,.12,6.2,.12);const arm=addBox(scene,mats.dark,x-side*.82,6.1,z,.1,.1,1.65);const bulb=addBox(scene,mats.blue,x-side*1.55,6,z,.28,.12,.3,false);addLight(0x62cfff,1.7,11,x-side*1.5,5.8,z);}
// Distant skyline silhouettes
for(let i=0;i<24;i++){const x=(Math.random()-.5)*110,z=-95-Math.random()*38,h=25+Math.random()*40;addBox(scene,mats.dark,x,h/2,z,5+Math.random()*10,h,5+Math.random()*10,false);}

// Rain streak field: animated local rain is cheap and remains visible at all presets.
const rainCount=900, rainPositions=new Float32Array(rainCount*3);for(let i=0;i<rainCount;i++){rainPositions[i*3]=(Math.random()-.5)*42;rainPositions[i*3+1]=Math.random()*18;rainPositions[i*3+2]=Math.random()*90-48;}
const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPositions,3));const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0x8ab4c9,size:.045,transparent:true,opacity:.55,depthWrite:false}));scene.add(rain);

const world={active:false,mode:'campaign',mission:0,stage:0,player:{health:100,armor:60,stamina:100,ammo:24,reserve:96,weapon:0},yaw:0,pitch:0,aim:false,crouch:false,move:new THREE.Vector3(),lastDamage:0,score:0,wave:1,spawnTimer:0, enemies:[], interactable:null, shots:[], lastSave:0,jump:0,jumpOffset:0,bob:0};
const missionData=[
 {area:'NOVA-7 / DOWNTOWN',name:'SIGNAL IN THE STATIC',objectives:['Reach the relay beacon','Purge the sentinel patrol','Access the emergency uplink'],points:[[0,0,-27],[0,0,-42],[0,0,-53]],story:'A dead city has started transmitting. The signal is coming from below.'},
 {area:'NOVA-7 / CHECKPOINT 09',name:'GHOSTS AT THE GATE',objectives:['Find the checkpoint access key','Neutralize the security units','Open the blast door'],points:[[5,0,-35],[-2,0,-43],[0,0,-58]],story:'ZERO has repurposed the old military perimeter. Someone made it inside.'},
 {area:'NOVA-7 / BLACKSITE',name:'SHADOW PROTOCOL',objectives:['Locate the buried control core','Disable the defense network','Confront the source'],points:[[-4,0,-47],[3,0,-57],[0,0,-70]],story:'The blackout was not a failure. It was a choice.'}
];
let objectiveMarker, audioCtx, masterGain, humOsc;
function createBeacon(){if(objectiveMarker)scene.remove(objectiveMarker);const g=new THREE.Group();const ring=new THREE.Mesh(new THREE.TorusGeometry(1.1,.045,8,40),mats.blue);ring.rotation.x=Math.PI/2;ring.position.y=.12;g.add(ring);const p=new THREE.Mesh(new THREE.CylinderGeometry(.04,.22,2.1,12,1,true),new THREE.MeshBasicMaterial({color:0x48dfff,transparent:true,opacity:.15,side:THREE.DoubleSide}));p.position.y=1.25;g.add(p);const core=new THREE.Mesh(new THREE.SphereGeometry(.16,12,8),mats.blue);core.position.y=2.3;g.add(core);g.position.set(...missionData[world.mission].points[world.stage]);scene.add(g);objectiveMarker=g;}
function makeEnemy(x,z,training=false){const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);const torso=addBox(g,mats.robot,0,1.25,0,.82,1.05,.45);addBox(g,mats.robotLight,0,1.98,0,.54,.55,.48);addBox(g,mats.red,0,2,.255,.23,.11,.05,false);for(let sx of [-1,1]){addBox(g,mats.robot,sx*.52,1.25,0,.2,.82,.22);addBox(g,mats.robot,sx*.27,.48,0,.25,.95,.3);}const gun=addBox(g,mats.dark,.55,1.1,-.42,.16,.18,.72);g.userData={hp:training?1:100,training,mode:'patrol',timer:Math.random()*2,shot:1+Math.random()*1.5,baseX:x,phase:Math.random()*8,torso,gun};world.enemies.push(g);return g;}
function clearEnemies(){for(const e of world.enemies)scene.remove(e);world.enemies=[];}
function syncObjective(){const m=missionData[world.mission];$('#area-name').textContent=m.area;$('#mission-label').textContent=m.name;$('#objective-text').textContent=m.objectives[world.stage]||'Mission complete';$('#objective-kicker').textContent=`PRIMARY OBJECTIVE // 0${world.stage+1}`;createBeacon();}
function populateEnemies(count=4){clearEnemies();for(let i=0;i<count;i++){let z=-18-i*7-Math.random()*5,x=(Math.random()>.5?1:-1)*(2.6+Math.random()*3);makeEnemy(x,z);}}
function begin(mode='campaign',mission=world.mission,resumeStage=0){world.mode=mode;world.mission=mission%missionData.length;world.stage=resumeStage;for(const c of lootCaches){c.claimed=false;c.group.visible=true;}const moods=[{sky:0x101a22,fog:0x101a22,density:.012,light:0x9acbdf},{sky:0x1b1719,fog:0x21191a,density:.014,light:0xffbd91},{sky:0x10131e,fog:0x111321,density:.017,light:0x9aabff}];const mood=moods[world.mission];scene.background.setHex(mood.sky);scene.fog.color.setHex(mood.fog);scene.fog.density=mood.density;moon.color.setHex(mood.light);hemiLight.color.setHex(mood.light);world.active=true;world.player={health:100,armor:60,stamina:100,ammo:24,reserve:96,weapon:0};world.score=0;world.wave=1;world.yaw=0;world.pitch=0;world.move.set(0,0,0);world.jump=0;world.jumpOffset=0;for(const s of world.shots)scene.remove(s);world.shots=[];camera.position.set(0,1.7,8);camera.rotation.set(0,0,0);$('#menu').classList.add('hidden');$('#hud').classList.remove('hidden');$('#pause').classList.add('hidden');$('#death').classList.add('hidden');$('#mission-complete').classList.add('hidden');syncObjective();populateEnemies(mode==='training'?3:4);if(mode==='survival')$('#objective-text').textContent='Survive the incoming hostiles';if(mode==='training'){$('#objective-text').textContent='Practice movement and neutralize the training targets';toast('TRAINING SIMULATION // Targets are non-lethal. Move, aim, and fire.');}updateHUD();startAudio();canvas.requestPointerLock?.();saveGame();}
function stopGame(){world.active=false;weaponRigs.forEach(r=>r.visible=false);document.exitPointerLock?.();$('#hud').classList.add('hidden');$('#menu').classList.remove('hidden');$('#pause').classList.add('hidden');$('#mission-complete').classList.add('hidden');$('#death').classList.add('hidden');}
function pauseGame(){if(!world.active)return;$('#pause').classList.remove('hidden');document.exitPointerLock?.();}
function resume(){ $('#pause').classList.add('hidden');canvas.requestPointerLock?.(); }
const keys={};window.addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();if(e.code==='Escape'){if(world.active){if($('#pause').classList.contains('hidden'))pauseGame();else resume();}}if(e.code==='Enter'&&!world.active)begin('campaign');if(e.code==='KeyR'&&world.active)reload();if(e.code==='KeyE'&&world.active)interact();if(e.code==='KeyG'&&world.active)decoy();if(e.code==='KeyF'&&world.active)collectLoot();if(e.code==='Digit1')selectWeapon(0);if(e.code==='Digit2')selectWeapon(1);if(e.code==='Digit3')selectWeapon(2);});window.addEventListener('keyup',e=>keys[e.code]=false);
let pointerDown=false;canvas.addEventListener('mousedown',e=>{if(!world.active)return;if(document.pointerLockElement!==canvas){canvas.requestPointerLock?.();return;}if(e.button===0)fire();if(e.button===2)world.aim=true;});window.addEventListener('mouseup',e=>{if(e.button===2)world.aim=false;});window.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('pointerlockchange',()=>{if(world.active&&!document.pointerLockElement&&!$('#pause').classList.contains('hidden'))return;});document.addEventListener('mousemove',e=>{if(!world.active||document.pointerLockElement!==canvas)return;const sens=Number($('#sensitivity').value)*.0017;world.yaw-=e.movementX*sens;world.pitch-=e.movementY*sens;world.pitch=THREE.MathUtils.clamp(world.pitch,-1.35,1.35);});
function updateHUD(){const p=world.player;$('#health-number').textContent=Math.ceil(p.health);$('#armor-number').textContent=Math.ceil(p.armor);$('#health-bar').style.width=`${p.health}%`;$('#armor-bar').style.width=`${p.armor/60*100}%`;$('#stamina-number').textContent=Math.ceil(p.stamina);$('#stamina-bar').style.width=`${p.stamina}%`;$('#ammo').textContent=String(p.ammo).padStart(2,'0');$('#reserve').textContent=String(p.reserve).padStart(3,'0');$('#heading').textContent=String(Math.round((THREE.MathUtils.radToDeg(world.yaw)+360)%360)).padStart(3,'0')+'°';const names=[['FIELD ISSUE // PULSE','K-17','ARC RIFLE'],['FIELD ISSUE // ENERGY','LX-4','LUMEN DRIVER'],['FIELD ISSUE // PRECISION','S-90','SABLE LANCE']][p.weapon];$('#weapon-type').textContent=names[0];$('#weapon-name').innerHTML=`${names[1]} <span>${names[2]}</span>`;weaponRigs.forEach((r,i)=>r.visible=world.active&&i===p.weapon);}
function selectWeapon(i){if(!world.player)return;world.player.weapon=i;updateHUD();toast(['K-17 ARC RIFLE SELECTED','LX-4 LUMEN DRIVER SELECTED','S-90 SABLE LANCE SELECTED'][i]);}
let toastTimer;function toast(text){const el=$('#toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2500);}
function sound(type='shot'){try{if(!audioCtx){audioCtx=new (window.AudioContext||window.webkitAudioContext)();masterGain=audioCtx.createGain();masterGain.gain.value=Number($('#volume').value);masterGain.connect(audioCtx.destination);const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sine';o.frequency.value=49;g.gain.value=.012;o.connect(g);g.connect(masterGain);o.start();humOsc=o;}const now=audioCtx.currentTime;const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.connect(g);g.connect(masterGain);if(type==='shot'){o.type='sawtooth';o.frequency.setValueAtTime(180,now);o.frequency.exponentialRampToValueAtTime(48,now+.15);g.gain.setValueAtTime(.17,now);g.gain.exponentialRampToValueAtTime(.001,now+.22);o.start();o.stop(now+.23);}else if(type==='hit'){o.type='triangle';o.frequency.setValueAtTime(840,now);o.frequency.exponentialRampToValueAtTime(180,now+.1);g.gain.setValueAtTime(.09,now);g.gain.exponentialRampToValueAtTime(.001,now+.13);o.start();o.stop(now+.14);}else{o.type='sine';o.frequency.setValueAtTime(440,now);o.frequency.exponentialRampToValueAtTime(780,now+.12);g.gain.setValueAtTime(.08,now);g.gain.exponentialRampToValueAtTime(.001,now+.25);o.start();o.stop(now+.27);}}catch{}}
$('#volume').addEventListener('input',e=>{if(masterGain)masterGain.gain.value=Number(e.target.value);e.target.nextElementSibling.value=Math.round(e.target.value*100)+'%';});$('#sensitivity').addEventListener('input',e=>e.target.nextElementSibling.value=Number(e.target.value).toFixed(1));
function fire(){if(!world.active||world.player.ammo<=0){if(world.player.ammo<=0)toast('ENERGY CELL EMPTY // PRESS R');return;}world.player.ammo--;updateHUD();sound('shot');const flash=new THREE.PointLight(0x4adfff,3,5);flash.position.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(.5));scene.add(flash);setTimeout(()=>scene.remove(flash),45);
 const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(0,0),camera);let hitEnemy=null,dist=Infinity;for(const e of world.enemies){if(e.userData.hp<=0)continue;const box=new THREE.Box3().setFromObject(e);const h=ray.ray.intersectBox(box,new THREE.Vector3());if(h){const d=h.distanceTo(camera.position);if(d<dist){dist=d;hitEnemy=e;}}}
 if(hitEnemy&&dist<48){hitEnemy.userData.hp-=world.player.weapon===1?60:world.player.weapon===2?88:42;sound('hit');$('#hud').classList.add('hit');setTimeout(()=>$('#hud').classList.remove('hit'),120);if(hitEnemy.userData.hp<=0){scene.remove(hitEnemy);world.enemies=world.enemies.filter(e=>e!==hitEnemy);world.score+=100;toast('SENTINEL DISABLED // +100');if(world.mode==='campaign'&&world.stage===1&&world.enemies.length===0)setTimeout(()=>advanceStage(),500);if(world.mode==='survival'&&world.enemies.length===0)setTimeout(nextWave,700);}}
 const dir=camera.getWorldDirection(new THREE.Vector3());const bolt=new THREE.Mesh(new THREE.SphereGeometry(.045,8,6),mats.blue);bolt.position.copy(camera.position).addScaledVector(dir,.7);bolt.userData={vel:dir.multiplyScalar(55),life:.34};scene.add(bolt);world.shots.push(bolt);
}
function reload(){if(world.player.ammo===24||world.player.reserve===0)return;const n=Math.min(24-world.player.ammo,world.player.reserve);world.player.ammo+=n;world.player.reserve-=n;updateHUD();toast('ARC CELL RESEATED');sound('ui');}
function interact(){if(!objectiveMarker)return;const p=objectiveMarker.position,d=new THREE.Vector2(camera.position.x-p.x,camera.position.z-p.z).length();if(d<3.1){sound('ui');if(world.mode==='campaign'&&world.stage===1){if(world.enemies.length){toast('HOSTILES ACTIVE // CLEAR THE AREA');return;}}advanceStage();}else toast(`RELAY ${Math.max(0,Math.round(d-2))}M // MOVE CLOSER`);}
function collectLoot(){const cache=lootCaches.find(c=>!c.claimed&&Math.hypot(camera.position.x-c.x,camera.position.z-c.z)<2.2);if(!cache){toast('NO SUPPLY CACHE IN RANGE');return;}cache.claimed=true;cache.group.visible=false;world.player.reserve=Math.min(180,world.player.reserve+24);world.player.armor=Math.min(60,world.player.armor+20);world.player.health=Math.min(100,world.player.health+12);updateHUD();sound('ui');toast('FIELD CACHE SECURED // +24 CHARGE · ARMOR RESTORED');}
function advanceStage(){world.stage++;if(world.mode==='survival'){nextWave();return;}if(world.stage>=3){if(world.mission<2){$('#mission-complete').classList.remove('hidden');document.exitPointerLock?.();localStorage.setItem('shadow-mission',String(Math.max(world.mission+1,Number(localStorage.getItem('shadow-mission')||0))));localStorage.setItem('shadow-checkpoint',JSON.stringify({mission:world.mission+1,stage:0}));}else{$('#mission-complete').classList.remove('hidden');document.exitPointerLock?.();localStorage.setItem('shadow-mission','0');localStorage.setItem('shadow-checkpoint',JSON.stringify({mission:0,stage:0}));}return;}syncObjective();populateEnemies(world.stage===1?5:3);toast(['','HOSTILE SIGNATURES // PURGE THE PATROL','UPLINK ACCESS // INTERACT WITH THE BEACON'][world.stage]);saveGame();}
function nextWave(){world.wave++;$('#objective-text').textContent=`Survive wave ${world.wave} // ${world.enemies.length} hostiles`;$('#objective-kicker').textContent=`SURVIVAL // WAVE ${String(world.wave).padStart(2,'0')}`;populateEnemies(Math.min(3+world.wave,9));world.player.ammo=24;world.player.reserve=Math.min(180,world.player.reserve+24);world.player.health=Math.min(100,world.player.health+12);updateHUD();toast(`WAVE ${world.wave} INBOUND`);}
function decoy(){if(world.decoyCooldown>0){toast('SONIC DECOY RECHARGING');return;}world.decoyCooldown=15;toast('DECOY DEPLOYED // SIGNATURE MASKED');sound('ui');for(const e of world.enemies)e.userData.mode='search';setTimeout(()=>world.decoyCooldown=0,15000);}
function saveGame(){localStorage.setItem('shadow-checkpoint',JSON.stringify({mission:world.mission,stage:world.stage}));}
function loadCheckpoint(){try{const s=JSON.parse(localStorage.getItem('shadow-checkpoint'));if(s&&s.mission<3){world.mission=s.mission;world.stage=s.stage||0;}}catch{}}
$('#continue-campaign').onclick=()=>{const next=Math.min(2,world.mission+1);$('#mission-complete').classList.add('hidden');begin('campaign',next);};$('#resume').onclick=resume;$('#restart').onclick=()=>begin(world.mode,world.mission);$('#retry').onclick=()=>begin(world.mode,world.mission);$('#return-menu').onclick=stopGame;$('#return-menu-complete').onclick=stopGame;$('#return-menu-death').onclick=stopGame;
$('#settings-open').onclick=()=>$('#settings-panel').classList.add('open');$('#settings-close').onclick=()=>$('#settings-panel').classList.remove('open');$('#credits-open').onclick=()=>$('#credits-panel').classList.add('open');$('#credits-close').onclick=()=>$('#credits-panel').classList.remove('open');$('#exit-game').onclick=()=>{window.alert('This browser build runs in a tab. Close the tab to exit.');};
$('#quality').addEventListener('change',e=>{const q=e.target.value;const ratios={LOW:1,MEDIUM:1.2,HIGH:1.5,ULTRA:1.8,CINEMATIC:2};renderer.setPixelRatio(Math.min(devicePixelRatio,ratios[q]));renderer.shadowMap.enabled=q!=='LOW';renderer.shadowMap.type=q==='CINEMATIC'?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;rain.material.opacity=q==='LOW'?.28:.55;scene.fog.density=q==='LOW'?.009:.012;});
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{if(b.dataset.mode==='campaign'){loadCheckpoint();begin('campaign',world.mission,world.stage);}else begin(b.dataset.mode,world.mission,0);});

function updateEnemies(dt){for(const e of [...world.enemies]){const u=e.userData;u.timer-=dt;u.shot-=dt;const dx=camera.position.x-e.position.x,dz=camera.position.z-e.position.z,dist=Math.hypot(dx,dz);if(u.training){e.position.x=u.baseX+Math.sin(performance.now()*.0005+u.phase)*1.3;continue;}
 if(dist<27){u.mode=dist<10?'attack':'search';}else if(u.timer<0){u.mode='patrol';u.timer=2+Math.random()*3;}
 if(u.mode==='patrol'){e.position.x=u.baseX+Math.sin(performance.now()*.00055+u.phase)*.8;e.position.z+=Math.sin(performance.now()*.0003+u.phase)*dt*.25;}
 if(u.mode==='search'&&dist>7){const step=Math.min(dt*.75,dist-6);e.position.x+=dx/dist*step;e.position.z+=dz/dist*step;}
 if(u.mode==='attack'){const toward=new THREE.Vector3(dx,0,dz).normalize();e.rotation.y=Math.atan2(toward.x,toward.z);if(dist>8){e.position.addScaledVector(toward,dt*.6);}if(u.shot<=0&&dist<23){u.shot=1.6+Math.random()*1.2;enemyFire(e);}}
 }}
function enemyFire(e){if(world.mode==='training')return;const start=e.position.clone().add(new THREE.Vector3(0,1.5,0)),target=camera.position.clone();const d=target.clone().sub(start),travelTime=d.length()/22;const beam=new THREE.Mesh(new THREE.SphereGeometry(.09,8,6),mats.red);beam.position.copy(start);beam.userData={vel:d.normalize().multiplyScalar(22),life:travelTime+.2,enemy:true};scene.add(beam);world.shots.push(beam);}
function updateShots(dt){for(let i=world.shots.length-1;i>=0;i--){const s=world.shots[i];s.position.addScaledVector(s.userData.vel,dt);s.userData.life-=dt;if(s.userData.life<=0){scene.remove(s);world.shots.splice(i,1);continue;}if(s.userData.enemy&&s.position.distanceTo(camera.position)<.65){scene.remove(s);world.shots.splice(i,1);damagePlayer(8+Math.random()*5);}}}
function damagePlayer(n){if(world.mode==='training')return;const p=world.player;const absorbed=Math.min(p.armor,n*.75);p.armor-=absorbed;p.health-=n-absorbed;p.health=Math.max(0,p.health);p.lastDamage=performance.now();updateHUD();$('#hud').classList.add('damaged');setTimeout(()=>$('#hud').classList.remove('damaged'),200);sound('hit');if(p.health<=0){$('#death').classList.remove('hidden');document.exitPointerLock?.();}}
function updatePlayer(dt){const p=world.player;camera.rotation.set(world.pitch,world.yaw,0,'YXZ');const fwd=new THREE.Vector3(-Math.sin(world.yaw),0,-Math.cos(world.yaw)),right=new THREE.Vector3(Math.cos(world.yaw),0,-Math.sin(world.yaw));const wish=new THREE.Vector3();if(keys.KeyW||keys.ArrowUp)wish.add(fwd);if(keys.KeyS||keys.ArrowDown)wish.sub(fwd);if(keys.KeyD)wish.add(right);if(keys.KeyA)wish.sub(right);if(wish.lengthSq())wish.normalize();const sprint=(keys.ShiftLeft||keys.ShiftRight)&&p.stamina>0&&wish.lengthSq()>0;world.crouch=keys.ControlLeft||keys.ControlRight;const speed=world.crouch?2.3:sprint?8.5:5.2;if(sprint)p.stamina=Math.max(0,p.stamina-dt*20);else p.stamina=Math.min(100,p.stamina+dt*13);world.move.lerp(wish.multiplyScalar(speed),Math.min(1,dt*9));const old=camera.position.clone();camera.position.addScaledVector(world.move,dt);const baseY=world.crouch?1.15:1.7;if(keys.Space&&world.jumpOffset<=.001)world.jump=5.2;if(world.jump>0||world.jumpOffset>0){world.jumpOffset+=world.jump*dt;world.jump-=14*dt;if(world.jumpOffset<0){world.jumpOffset=0;world.jump=0;}}world.bob+=(wish.lengthSq()>0?dt*(sprint?13:9):dt*2);camera.position.y=baseY+world.jumpOffset+(wish.lengthSq()>0?Math.sin(world.bob)*.025:0);camera.position.x=THREE.MathUtils.clamp(camera.position.x,-4.4,4.4);camera.position.z=THREE.MathUtils.clamp(camera.position.z,-112,13);if(Math.abs(camera.position.x)>4.35)camera.position.x=old.x;for(const c of carColliders){if(Math.hypot(camera.position.x-c.x,camera.position.z-c.z)<c.r){camera.position.x=old.x;camera.position.z=old.z;break;}}
 const targetFov=world.aim?52:sprint?79:74;camera.fov=THREE.MathUtils.lerp(camera.fov,targetFov,dt*7);camera.updateProjectionMatrix();}
function updateRain(dt){const a=rainGeo.attributes.position;for(let i=0;i<rainCount;i++){a.array[i*3+1]-=dt*17;if(a.array[i*3+1]<0){a.array[i*3+1]=18;a.array[i*3+2]=camera.position.z-45+Math.random()*75;a.array[i*3]=camera.position.x+(Math.random()-.5)*42;}}a.needsUpdate=true;rain.position.x=0;}
const clock=new THREE.Clock();function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04),t=clock.elapsedTime;updateRain(dt);if(objectiveMarker){objectiveMarker.position.y=.04+Math.sin(t*2)*.09;objectiveMarker.rotation.y=t*.5;}for(const s of world.shots){if(!s.userData.enemy){s.material=mats.blue;}}
 if(world.active&&$('#pause').classList.contains('hidden')&&$('#death').classList.contains('hidden')&&$('#mission-complete').classList.contains('hidden')){updatePlayer(dt);updateEnemies(dt);updateShots(dt);if(world.mode==='survival'&&!world.enemies.length){world.spawnTimer+=dt;if(world.spawnTimer>1){world.spawnTimer=0;nextWave();}}if(performance.now()-world.player.lastDamage>4500){world.player.health=Math.min(100,world.player.health+dt*2.2);world.player.armor=Math.min(60,world.player.armor+dt*1.2);}updateHUD();}
 renderer.render(scene,camera);}
animate();
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));});
// Ambient city tone is intentionally low and generated locally; no bundled audio required.
