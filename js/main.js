/* ============================================================
   MAIN.JS — Mini Soccer 3D
   Tugas Simulasi Grafika Komputer
   Stack: Three.js (render 3D) + Cannon-es (physics engine)

   Spesifikasi yang dipenuhi:
   a. Objek 3D (lapangan, gawang, bola, pemain, tribun)         -> ya
   b. Texture mapping (rumput, garis, bola, jersey, net, tribun)-> textures.js
   c. Pencahayaan (ambient, hemisphere, directional+shadow,
      point light lampu stadion)                                -> ya
   d. Kontrol keyboard (WASD, spasi, shift, P) + mouse (orbit,
      zoom, drag)                                                -> ya
   e. GUI pengaturan (lil-gui)                                   -> ya
   f. Particle system (confetti gol, debu tendangan)             -> particles.js
   g. Physics engine (cannon-es: gravitasi, benturan, gesekan)   -> ya
   h. Pathfinding (A* di pathfinding.js untuk AI lawan)          -> ya
   ============================================================ */

(() => {
'use strict';

/* ----------------------------------------------------------
   KONSTANTA LAPANGAN
---------------------------------------------------------- */
const FIELD_W = 26;     // lebar (x)
const FIELD_L = 44;     // panjang (z)
const GOAL_W  = 6.2;
const GOAL_H  = 2.6;
const GOAL_DEPTH = 1.6;
const BALL_R  = 0.35;
const PLAYER_R = 0.5;
const MATCH_SECONDS_DEFAULT = 5 * 60;

/* ----------------------------------------------------------
   STATE GLOBAL
---------------------------------------------------------- */
const State = {
  running: false,
  paused: false,
  score: { home: 0, away: 0 },
  timeLeft: MATCH_SECONDS_DEFAULT,
  matchOver: false,
  goalLocked: false,
};

const Settings = {
  aiCount: 2,  ballRestitution: 0.34,
  ballFriction: 0.55,
  matchMinutes: 5,
  sfxVolume: 0.5,
  dayNight: 'Langit Biru',
  cameraDistance: 10.5,
};

/* ----------------------------------------------------------
   THREE.JS SETUP DASAR
---------------------------------------------------------- */
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding; // three.js r150 API (outputColorSpace arrived in later releases)

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x74cfff);
scene.fog = new THREE.Fog(0x74cfff, 45, 110);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(0, 10, 16);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ----------------------------------------------------------
   CANNON-ES WORLD (PHYSICS ENGINE)
---------------------------------------------------------- */
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = false;

const groundMaterial = new CANNON.Material('ground');
const ballMaterial = new CANNON.Material('ball');
const playerMaterial = new CANNON.Material('player');

world.addContactMaterial(new CANNON.ContactMaterial(groundMaterial, ballMaterial, {
  friction: Settings.ballFriction, restitution: Settings.ballRestitution
}));
world.addContactMaterial(new CANNON.ContactMaterial(playerMaterial, ballMaterial, {
  friction: 0.4, restitution: 0.3
}));
world.addContactMaterial(new CANNON.ContactMaterial(groundMaterial, playerMaterial, {
  friction: 0.9, restitution: 0.0
}));

const groundBody = new CANNON.Body({ mass: 0, material: groundMaterial });
groundBody.addShape(new CANNON.Plane());
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

// Dinding pembatas lapangan: satu lapis biru, lebih tinggi, dan mencegah keluar lapangan.
// Area gawang tetap diberi celah depan untuk skor, tetapi ada backstop di belakang gawang
// supaya bola/karakter tidak kabur keluar arena.
const wallMat = new THREE.MeshStandardMaterial({
  color: 0x0077ff,
  roughness: 0.62,
  metalness: 0.02
});

function addWall(x, z, w, d, h = 1.55, visible = true) {
  const body = new CANNON.Body({ mass: 0, material: groundMaterial });
  body.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)));
  body.position.set(x, h / 2, z);
  world.addBody(body);

  if (visible) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

const wallT = 0.34;
const wallH = 1.55;

// Sisi kiri/kanan rapat sepanjang garis lapangan.
const sideWallX = FIELD_W / 2 + wallT / 2;
addWall(sideWallX, 0, wallT, FIELD_L, wallH);
addWall(-sideWallX, 0, wallT, FIELD_L, wallH);

// Sisi atas/bawah dibelah agar mulut gawang tetap terbuka untuk gol.
const endWallZ = FIELD_L / 2 + wallT / 2;
const goalGapW = GOAL_W + 1.15;
const endSegmentW = (FIELD_W - goalGapW) / 2;
const endSegmentX = goalGapW / 2 + endSegmentW / 2;
addWall(-endSegmentX, endWallZ, endSegmentW, wallT, wallH);
addWall(endSegmentX, endWallZ, endSegmentW, wallT, wallH);
addWall(-endSegmentX, -endWallZ, endSegmentW, wallT, wallH);
addWall(endSegmentX, -endWallZ, endSegmentW, wallT, wallH);

// Tembok belakang gawang dihapus agar area belakang gawang terbuka.

// Invisible safety boundary tambahan, untuk memastikan pemain/bola tidak kabur dari arena.
const safetyH = 3.0;
const safetyOffset = 2.2;
addWall(FIELD_W / 2 + safetyOffset, 0, 0.45, FIELD_L + 6, safetyH, false);
addWall(-FIELD_W / 2 - safetyOffset, 0, 0.45, FIELD_L + 6, safetyH, false);

/* ----------------------------------------------------------
   PENCAHAYAAN
---------------------------------------------------------- */
const hemi = new THREE.HemisphereLight(0x9fd7ff, 0x11351d, 0.55);
scene.add(hemi);

const ambient = new THREE.AmbientLight(0xffffff, 0.18);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff2d8, 0.9);
sun.position.set(20, 30, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
sun.shadow.camera.far = 80;
sun.shadow.bias = -0.0015;
scene.add(sun);
scene.add(sun.target);

// Hiasan lampu stadion dihapus sesuai permintaan.
// Array ini tetap ada agar fungsi applyDayNight tidak error.
const floodlights = [];

/* ----------------------------------------------------------
   LAPANGAN (FIELD)
---------------------------------------------------------- */
const grassTex = TextureFactory.grass();
const fieldGeo = new THREE.PlaneGeometry(FIELD_W + 6, FIELD_L + 6);
const fieldMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95, metalness: 0.0 });
const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat);
fieldMesh.rotation.x = -Math.PI / 2;
fieldMesh.receiveShadow = true;
scene.add(fieldMesh);

const linesTex = TextureFactory.fieldLines(1024, Math.round(1024 * (FIELD_L / FIELD_W)));
const linesMat = new THREE.MeshBasicMaterial({ map: linesTex, transparent: true, depthWrite: false });
const linesMesh = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_W, FIELD_L), linesMat);
linesMesh.rotation.x = -Math.PI / 2;
linesMesh.position.y = 0.01;
scene.add(linesMesh);

// Tribun/stand dihapus agar tembok tidak terlihat dobel.
// Batas lapangan cukup memakai satu dinding biru dari addWall().

/* ----------------------------------------------------------
   GAWANG (GOALS)
---------------------------------------------------------- */
const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.15, roughness: 0.28 });
const netTex = TextureFactory.net();
const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, opacity: 0.62, side: THREE.DoubleSide });

function makePoleBetween(start, end, radius = 0.105) {
  const dir = new THREE.Vector3().subVectors(end, start);
  const length = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, 16),
    poleMat
  );
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  mesh.castShadow = true;
  return mesh;
}

function buildGoal(zSide) {
  // zSide = 1 untuk gawang sisi +Z, zSide = -1 untuk gawang sisi -Z.
  // Gawang dibuat simetris: dua tiang depan, mistar atas, rangka belakang, dan jaring.
  const group = new THREE.Group();
  const backZ = zSide * GOAL_DEPTH;
  const leftX = -GOAL_W / 2;
  const rightX = GOAL_W / 2;

  // Tiang depan dan mistar depan
  group.add(makePoleBetween(new THREE.Vector3(leftX, 0, 0), new THREE.Vector3(leftX, GOAL_H, 0)));
  group.add(makePoleBetween(new THREE.Vector3(rightX, 0, 0), new THREE.Vector3(rightX, GOAL_H, 0)));
  group.add(makePoleBetween(new THREE.Vector3(leftX, GOAL_H, 0), new THREE.Vector3(rightX, GOAL_H, 0)));

  // Rangka belakang agar bentuk gawang jelas dan tidak terlihat patah/miring.
  group.add(makePoleBetween(new THREE.Vector3(leftX, 0, backZ), new THREE.Vector3(leftX, GOAL_H, backZ), 0.075));
  group.add(makePoleBetween(new THREE.Vector3(rightX, 0, backZ), new THREE.Vector3(rightX, GOAL_H, backZ), 0.075));
  group.add(makePoleBetween(new THREE.Vector3(leftX, GOAL_H, backZ), new THREE.Vector3(rightX, GOAL_H, backZ), 0.075));
  group.add(makePoleBetween(new THREE.Vector3(leftX, GOAL_H, 0), new THREE.Vector3(leftX, GOAL_H, backZ), 0.075));
  group.add(makePoleBetween(new THREE.Vector3(rightX, GOAL_H, 0), new THREE.Vector3(rightX, GOAL_H, backZ), 0.075));
  group.add(makePoleBetween(new THREE.Vector3(leftX, 0.08, 0), new THREE.Vector3(leftX, 0.08, backZ), 0.055));
  group.add(makePoleBetween(new THREE.Vector3(rightX, 0.08, 0), new THREE.Vector3(rightX, 0.08, backZ), 0.055));

  // Jaring belakang, samping, dan atas.
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_W, GOAL_H), netMat);
  backNet.position.set(0, GOAL_H / 2, backZ);

  const sideNetL = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(GOAL_DEPTH), GOAL_H), netMat);
  sideNetL.position.set(leftX, GOAL_H / 2, backZ / 2);
  sideNetL.rotation.y = Math.PI / 2;

  const sideNetR = sideNetL.clone();
  sideNetR.position.x = rightX;

  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_W, Math.abs(GOAL_DEPTH)), netMat);
  topNet.rotation.x = Math.PI / 2;
  topNet.position.set(0, GOAL_H, backZ / 2);

  group.add(backNet, sideNetL, sideNetR, topNet);
  group.position.set(0, 0, zSide * (FIELD_L / 2));
  scene.add(group);
  return group;
}

buildGoal(1);
buildGoal(-1);

// Goal sensor zones (deteksi gol berbasis bounding box, bukan mesh fisik agar bola tetap bisa lewat)
const goalZoneHome = new THREE.Box3( // gawang di z negatif = kebobolan tim biru diserang -> gol untuk away jika bola disana? kita definisikan di bawah
  new THREE.Vector3(-GOAL_W / 2, 0, -FIELD_L / 2 - GOAL_DEPTH),
  new THREE.Vector3(GOAL_W / 2, GOAL_H, -FIELD_L / 2 + 0.3)
);
const goalZoneAway = new THREE.Box3(
  new THREE.Vector3(-GOAL_W / 2, 0, FIELD_L / 2 - 0.3),
  new THREE.Vector3(GOAL_W / 2, GOAL_H, FIELD_L / 2 + GOAL_DEPTH)
);

/* ----------------------------------------------------------
   BOLA
---------------------------------------------------------- */
const ballTex = TextureFactory.soccerBall();
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_R, 24, 24),
  new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.5, metalness: 0.05 })
);
ballMesh.castShadow = true;
ballMesh.receiveShadow = true;
scene.add(ballMesh);

const ballBody = new CANNON.Body({
  mass: 0.43,
  shape: new CANNON.Sphere(BALL_R),
  material: ballMaterial,
  linearDamping: 0.58,
  angularDamping: 0.4,
});
world.addBody(ballBody);

function resetBall() {
  ballBody.position.set(0, BALL_R + 0.05, 0);
  ballBody.velocity.set(0, 0, 0);
  ballBody.angularVelocity.set(0, 0, 0);
}
resetBall();

/* ----------------------------------------------------------
   PEMAIN (Player-controlled + AI)
---------------------------------------------------------- */
function makePlayerMesh(colorHex, isCaptain = false) {
  const group = new THREE.Group();
  const jerseyTex = TextureFactory.jersey(colorHex);
  const bodyMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0a978, roughness: 0.8 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.5, 4, 8), bodyMat);
  torso.position.y = 0.75;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), skinMat);
  head.position.y = 1.25;
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.4, 4, 8), shortsMat);
  legs.position.y = 0.28;

  torso.castShadow = head.castShadow = legs.castShadow = true;
  group.add(torso, head, legs);

  if (isCaptain) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 12), new THREE.MeshStandardMaterial({ color: 0xffd700 }));
    band.position.set(0.28, 0.85, 0);
    band.rotation.y = Math.PI / 2;
    group.add(band);
  }
  return group;
}

class Character {
  constructor({ color, isPlayer = false, isCaptain = false, spawn }) {
    this.mesh = makePlayerMesh(color, isCaptain);
    this.mesh.castShadow = true;
    scene.add(this.mesh);

    this.body = new CANNON.Body({
      mass: 4,
      shape: new CANNON.Sphere(PLAYER_R),
      material: playerMaterial,
      linearDamping: 0.28,
      fixedRotation: true,
    });
    this.body.position.set(spawn.x, PLAYER_R, spawn.z);
    world.addBody(this.body);

    this.isPlayer = isPlayer;
    this.speed = isPlayer ? 10.8 : 7.6;
    this.facing = new THREE.Vector3(0, 0, isPlayer ? -1 : 1);
    this.kickCooldown = 0;
    this.aiState = 'chase';
    this.aiPathRecalc = 0;
    this.aiPath = [];
  }

  syncMesh() {
    this.mesh.position.set(this.body.position.x, 0, this.body.position.z);
    if (this.facing.lengthSq() > 0.0001) {
      const angle = Math.atan2(this.facing.x, this.facing.z);
      this.mesh.rotation.y = angle;
    }
  }

  moveTowards(targetX, targetZ, dt, speedMul = 1) {
    const dx = targetX - this.body.position.x;
    const dz = targetZ - this.body.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.05) {
      const nx = dx / dist, nz = dz / dist;
      this.body.velocity.x = nx * this.speed * speedMul;
      this.body.velocity.z = nz * this.speed * speedMul;
      this.facing.set(nx, 0, nz);
    } else {
      this.body.velocity.x *= 0.8;
      this.body.velocity.z *= 0.8;
    }
  }
}

const homePlayer = new Character({ color: '#2e6bff', isPlayer: true, isCaptain: true, spawn: { x: 0, z: 8 } });
let aiTeam = [];

function rebuildAiTeam() {
  aiTeam.forEach(a => { scene.remove(a.mesh); world.removeBody(a.body); });
  aiTeam = [];

  // Musuh dibuat fixed 2 karakter. Tidak ada opsi tambah AI.
  const spawnSpots = [
    { x: -3.2, z: -8 },
    { x:  3.2, z: -8 }
  ];

  spawnSpots.forEach((spot, i) => {
    aiTeam.push(new Character({
      color: '#ff4d4d',
      isPlayer: false,
      isCaptain: i === 0,
      spawn: spot
    }));
  });
}
rebuildAiTeam();

/* ----------------------------------------------------------
   PATHFINDING GRID (A*) — dipakai AI untuk menghindari tiang gawang
---------------------------------------------------------- */
const grid = new PathGrid(FIELD_W + 4, FIELD_L + 4, 1);
function rebuildObstacles() {
  grid.clearObstacles();
  // tiang gawang sebagai rintangan statis
  [1, -1].forEach(side => {
    grid.addCircleObstacle(-GOAL_W / 2, side * FIELD_L / 2, 1.1);
    grid.addCircleObstacle(GOAL_W / 2, side * FIELD_L / 2, 1.1);
  });
}
rebuildObstacles();

/* ----------------------------------------------------------
   PARTICLE SYSTEM & SFX
---------------------------------------------------------- */
const particles = new ParticleSystem(scene);

function simpleGoalEffect(position) {
  // Efek gol sederhana: ring putih tipis yang cepat membesar lalu hilang.
  const geometry = new THREE.RingGeometry(0.45, 0.52, 48);
  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ring = new THREE.Mesh(geometry, material);
  ring.position.set(position.x, 0.08, position.z);
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);

  const startTime = performance.now();
  function animateRing() {
    const t = (performance.now() - startTime) / 520;
    if (t >= 1) {
      scene.remove(ring);
      geometry.dispose();
      material.dispose();
      return;
    }
    const scale = 1 + t * 3.2;
    ring.scale.set(scale, scale, scale);
    material.opacity = 0.85 * (1 - t);
    requestAnimationFrame(animateRing);
  }
  animateRing();
}
let lastBallY = ballBody.position.y;

/* ----------------------------------------------------------
   INPUT: KEYBOARD
---------------------------------------------------------- */
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyP') togglePause();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

/* ----------------------------------------------------------
   INPUT: MOUSE (orbit kamera + zoom)
---------------------------------------------------------- */
const camState = { yaw: 0, pitch: 0.42, dragging: false, lastX: 0, lastY: 0 };
canvas.addEventListener('mousedown', (e) => { camState.dragging = true; camState.lastX = e.clientX; camState.lastY = e.clientY; });
window.addEventListener('mouseup', () => { camState.dragging = false; });
window.addEventListener('mousemove', (e) => {
  if (!camState.dragging) return;
  const dx = e.clientX - camState.lastX;
  const dy = e.clientY - camState.lastY;
  camState.lastX = e.clientX; camState.lastY = e.clientY;
  camState.yaw -= dx * 0.006;
  camState.pitch = THREE.MathUtils.clamp(camState.pitch - dy * 0.005, 0.15, 1.2);
});
canvas.addEventListener('wheel', (e) => {
  Settings.cameraDistance = THREE.MathUtils.clamp(Settings.cameraDistance + e.deltaY * 0.01, 4, 20);
}, { passive: true });

// touch support dasar (mobile drag)
let touchId = null;
canvas.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0]; touchId = t.identifier;
  camState.dragging = true; camState.lastX = t.clientX; camState.lastY = t.clientY;
});
canvas.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === touchId) {
      const dx = t.clientX - camState.lastX, dy = t.clientY - camState.lastY;
      camState.lastX = t.clientX; camState.lastY = t.clientY;
      camState.yaw -= dx * 0.006;
      camState.pitch = THREE.MathUtils.clamp(camState.pitch - dy * 0.005, 0.15, 1.2);
    }
  }
});
canvas.addEventListener('touchend', () => { camState.dragging = false; });

/* ----------------------------------------------------------
   GUI (lil-gui) — pengaturan / konfigurasi aplikasi
---------------------------------------------------------- */
let gui;
function buildGUI() {
  gui = new lil.GUI({ title: 'Pengaturan Simulasi' });
  gui.add(Settings, 'ballRestitution', 0.1, 0.95, 0.01).name('Pantulan Bola').onChange(updateBallPhysicsMaterial);
  gui.add(Settings, 'ballFriction', 0.0, 1.0, 0.01).name('Gesekan Bola').onChange(updateBallPhysicsMaterial);
  gui.add(Settings, 'sfxVolume', 0, 1, 0.05).name('Volume SFX').onChange(v => Sfx.volume = v);
  gui.add({ reset: () => resetKickoff(true) }, 'reset').name('⟲ Reset Posisi');

  // Panduan permainan ditampilkan langsung di menu Pengaturan
  const help = {
    'W A S D': 'Gerakkan pemain',
    'SHIFT': 'Sprint / lari cepat',
    'SPACE': 'Tendang bola',
    'Mouse': 'Putar arah kamera',
    'P': 'Pause permainan',
    'Tujuan': 'Cetak gol lewati musuh'
  };
  const helpFolder = gui.addFolder('CARA MEMAINKAN');
  Object.keys(help).forEach(key => {
    helpFolder.add(help, key).name(key).listen();
  });
  helpFolder.open();

  gui.domElement.style.display = 'none';
  document.body.appendChild(gui.domElement);
}

function updateBallPhysicsMaterial() {
  world.contactmaterials.length = 0;
  world.addContactMaterial(new CANNON.ContactMaterial(groundMaterial, ballMaterial, {
    friction: Settings.ballFriction, restitution: Settings.ballRestitution
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(playerMaterial, ballMaterial, { friction: 0.4, restitution: 0.3 }));
  world.addContactMaterial(new CANNON.ContactMaterial(groundMaterial, playerMaterial, { friction: 0.9, restitution: 0.0 }));
}

function applyDayNight() {
  // Langit dibuat satu warna saja, tanpa mode siang/malam.
  scene.background = new THREE.Color(0x74cfff);
  scene.fog.color = new THREE.Color(0x74cfff);
  hemi.intensity = 0.85;
  sun.intensity = 1.05;
}

/* ----------------------------------------------------------
   LOGIKA PERTANDINGAN: skor, waktu, kickoff
---------------------------------------------------------- */
function resetKickoff(fullReset = false) {
  State.goalLocked = false;
  resetBall();
  homePlayer.body.position.set(0, PLAYER_R, 8);
  homePlayer.body.velocity.set(0, 0, 0);
  aiTeam.forEach((a, i) => {
    const spots = [{ x: 0, z: -8 }, { x: -5, z: -4 }, { x: 5, z: -4 }];
    const s = spots[i] || { x: 0, z: -8 };
    a.body.position.set(s.x, PLAYER_R, s.z);
    a.body.velocity.set(0, 0, 0);
  });
  if (fullReset) {
    State.score.home = 0; State.score.away = 0;
    State.timeLeft = Settings.matchMinutes * 60;
    State.matchOver = false;
    updateScoreUI();
  }
}

function updateScoreUI() {
  document.getElementById('score-home').textContent = State.score.home;
  document.getElementById('score-away').textContent = State.score.away;
}

function showBanner(text) {
  const el = document.getElementById('msg-banner');
  el.textContent = text;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 1800);
}

// Home (biru) start di z positif & menyerang ke gawang z negatif.
// AI (merah) start di z negatif & menyerang ke gawang z positif.
function checkGoal() {
  const p = ballBody.position;
  const pointVec = new THREE.Vector3(p.x, p.y, p.z);
  if (goalZoneHome.containsPoint(pointVec)) {   // bola masuk gawang sisi z negatif -> HOME mencetak gol
    onGoal('home');
  } else if (goalZoneAway.containsPoint(pointVec)) { // bola masuk gawang sisi z positif -> AWAY (AI) mencetak gol
    onGoal('away');
  }
}

function onGoal(scorer) {
  // Lock supaya satu bola masuk hanya dihitung satu skor.
  // Sebelumnya checkGoal terpanggil tiap frame sehingga skor bisa loncat 1 -> 10.
  if (State.matchOver || State.goalLocked) return;
  State.goalLocked = true;

  State.score[scorer] += 1;
  updateScoreUI();
  Sfx.goal();
  simpleGoalEffect(new THREE.Vector3(ballBody.position.x, ballBody.position.y, ballBody.position.z));
  particles.burstConfetti(new THREE.Vector3(ballBody.position.x, ballBody.position.y, ballBody.position.z), 12);
  showBanner(scorer === 'home' ? 'GOL! TIM BIRU' : 'GOL! TIM MERAH');
  setTimeout(() => resetKickoff(false), 650);
}

/* ----------------------------------------------------------
   KONTROL PEMAIN ABSOLUT + TENDANGAN
---------------------------------------------------------- */
function updatePlayerControl(dt) {
  let moveX = 0, moveZ = 0;
  if (keys['KeyW']) moveZ -= 1;
  if (keys['KeyS']) moveZ += 1;
  if (keys['KeyA']) moveX -= 1;
  if (keys['KeyD']) moveX += 1;

  // WASD mengikuti arah kamera/orbit.
  // W = maju ke arah kamera melihat, S = mundur,
  // A = kiri layar, D = kanan layar.
  const camForward = new THREE.Vector3(
    -Math.sin(camState.yaw),
    0,
    -Math.cos(camState.yaw)
  ).normalize();

  const camRight = new THREE.Vector3(
    Math.cos(camState.yaw),
    0,
    -Math.sin(camState.yaw)
  ).normalize();

  const move = new THREE.Vector3();
  move.addScaledVector(camForward, -moveZ);
  move.addScaledVector(camRight, moveX);

  const sprint = keys['ShiftLeft'] || keys['ShiftRight'] ? 1.35 : 1;

  if (move.lengthSq() > 0.0001) {
    move.normalize();
    homePlayer.body.velocity.x = move.x * homePlayer.speed * sprint;
    homePlayer.body.velocity.z = move.z * homePlayer.speed * sprint;
    homePlayer.facing.set(move.x, 0, move.z);
  } else {
    homePlayer.body.velocity.x *= 0.82;
    homePlayer.body.velocity.z *= 0.82;
  }

  if (homePlayer.kickCooldown > 0) homePlayer.kickCooldown -= dt;

  if (keys['Space'] && homePlayer.kickCooldown <= 0) {
    const dx = ballBody.position.x - homePlayer.body.position.x;
    const dz = ballBody.position.z - homePlayer.body.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < PLAYER_R + BALL_R + 0.35) {
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      const power = 11.5 + (sprint > 1 ? 1.7 : 0);
      ballBody.velocity.x = dir.x * power;
      ballBody.velocity.z = dir.z * power;
      ballBody.velocity.y = 2.4;
      homePlayer.kickCooldown = 0.28;
      Sfx.kick();
      particles.burstDust(new THREE.Vector3(ballBody.position.x, 0, ballBody.position.z));
    }
  }
}

function applyDribbleAssist() {
  const px = homePlayer.body.position.x;
  const pz = homePlayer.body.position.z;
  const bx = ballBody.position.x;
  const bz = ballBody.position.z;

  const dx = bx - px;
  const dz = bz - pz;
  const dist = Math.hypot(dx, dz);

  const vx = homePlayer.body.velocity.x;
  const vz = homePlayer.body.velocity.z;
  const playerSpeed = Math.hypot(vx, vz);

  // Hanya aktif kalau bola benar-benar dekat kaki pemain.
  // Jadi bola tidak terlihat jauh / tidak menyentuh karakter.
  const controlRadius = PLAYER_R + BALL_R + 0.18;
  if (dist > controlRadius || playerSpeed < 0.45) return;

  const dir = new THREE.Vector3(vx, 0, vz).normalize();

  // Target bola tepat di depan kaki karakter.
  const touchDistance = PLAYER_R + BALL_R + 0.035;
  const targetX = px + dir.x * touchDistance;
  const targetZ = pz + dir.z * touchDistance;

  // Dekatkan posisi bola secara halus agar terlihat sedang didribble.
  ballBody.position.x += (targetX - ballBody.position.x) * 0.32;
  ballBody.position.z += (targetZ - ballBody.position.z) * 0.32;
  ballBody.position.y = Math.max(ballBody.position.y, BALL_R + 0.02);

  // Ikuti kecepatan pemain, tapi tetap sedikit bebas agar tidak terasa kaku.
  ballBody.velocity.x = ballBody.velocity.x * 0.45 + vx * 0.82;
  ballBody.velocity.z = ballBody.velocity.z * 0.45 + vz * 0.82;

  // Bola jangan meloncat saat dibawa.
  if (ballBody.velocity.y > 0.6) ballBody.velocity.y *= 0.35;
}

/* ----------------------------------------------------------
   AI LAWAN — state machine + A* pathfinding
---------------------------------------------------------- */
const diffFactor = { Mudah: 0.75, Sedang: 1.0, Sulit: 1.3 };

function updateAI(dt) {
  const diff = 1.0;
  const targetGoalZ = FIELD_L / 2 - 1;
  const ballActivationDistance = 11.5;

  aiTeam.forEach((ai) => {
    ai.aiPathRecalc -= dt;

    const bx = ballBody.position.x;
    const bz = ballBody.position.z;
    const distBall = Math.hypot(bx - ai.body.position.x, bz - ai.body.position.z);

    // Musuh diam dulu. Baru aktif kalau bola mendekat ke musuh tersebut.
    // Target AI selalu bola, tujuannya merebut bola.
    if (distBall > ballActivationDistance) {
      ai.body.velocity.x *= 0.72;
      ai.body.velocity.z *= 0.72;
      return;
    }

    let targetX = bx;
    let targetZ = bz;

    if (ai.aiPathRecalc <= 0) {
      ai.aiPath = grid.findPath(ai.body.position.x, ai.body.position.z, targetX, targetZ);
      ai.aiPathRecalc = 0.32;
    }

    let moveX = targetX;
    let moveZ = targetZ;
    if (ai.aiPath && ai.aiPath.length > 0) {
      const wp = ai.aiPath[0];
      moveX = wp.x;
      moveZ = wp.z;
      if (Math.hypot(wp.x - ai.body.position.x, wp.z - ai.body.position.z) < 0.7) {
        ai.aiPath.shift();
      }
    }

    ai.moveTowards(moveX, moveZ, dt, diff);

    if (distBall < PLAYER_R + BALL_R + 0.65 && ai.kickCooldown <= 0) {
      const aimX = (Math.random() - 0.5) * GOAL_W * 0.55;
      const dir = new THREE.Vector3(aimX - ai.body.position.x, 0, targetGoalZ - ai.body.position.z).normalize();
      const power = 9.8 * diff + Math.random() * 1.1;
      ballBody.velocity.x = dir.x * power;
      ballBody.velocity.z = dir.z * power;
      ballBody.velocity.y = 1.6;
      ai.kickCooldown = 0.55 / diff;
      Sfx.kick();
      particles.burstDust(new THREE.Vector3(ballBody.position.x, 0, ballBody.position.z));
    }

    if (ai.kickCooldown > 0) ai.kickCooldown -= dt;
  });
}

/* ----------------------------------------------------------
   KAMERA AWAL DI BELAKANG + BEBAS DIPUTAR
---------------------------------------------------------- */
function updateCamera() {
  // Saat mulai, yaw = 0 sehingga kamera berada di belakang karakter biru.
  // Setelah mouse drag, kamera bebas diputar. Kontrol WASD mengikuti tampilan kamera.
  const target = new THREE.Vector3(homePlayer.body.position.x, 1.35, homePlayer.body.position.z);
  const dist = Settings.cameraDistance;
  const x = target.x + dist * Math.sin(camState.yaw) * Math.cos(camState.pitch);
  const y = target.y + dist * Math.sin(camState.pitch) + 2.2;
  const z = target.z + dist * Math.cos(camState.yaw) * Math.cos(camState.pitch);

  camera.position.lerp(new THREE.Vector3(x, y, z), 0.20);
  camera.lookAt(target.x, target.y + 0.25, target.z);
}

/* ----------------------------------------------------------
   SINKRONISASI MESH <-> BODY & EFEK ROLLING BOLA
---------------------------------------------------------- */
function syncBall(dt) {
  ballMesh.position.copy(ballBody.position);
  ballMesh.quaternion.copy(ballBody.quaternion);

  if (ballBody.position.y < 0.05 && Math.abs(lastBallY - ballBody.position.y) > 0.02 && ballBody.velocity.y < -1.5) {
    Sfx.bounce();
  }
  lastBallY = ballBody.position.y;
}

/* ----------------------------------------------------------
   LOOP UTAMA
---------------------------------------------------------- */
const clock = new THREE.Clock();
let uiTimerAccum = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 1 / 30);

  if (State.running && !State.paused && !State.matchOver) {
    world.step(1 / 60, dt, 5);

    updatePlayerControl(dt);
    applyDribbleAssist();
    updateAI(dt);

    homePlayer.syncMesh();
    aiTeam.forEach(a => a.syncMesh());
    syncBall(dt);
    particles.update(dt);
    checkGoal();
    updateCamera();

    uiTimerAccum += dt;
    if (uiTimerAccum >= 1) {
      uiTimerAccum = 0;
      State.timeLeft = Math.max(0, State.timeLeft - 1);
      updateTimerUI();
      if (State.timeLeft <= 0) endMatch();
    }
  }

  renderer.render(scene, camera);
}
animate();

function updateTimerUI() {
  const m = Math.floor(State.timeLeft / 60).toString().padStart(2, '0');
  const s = Math.floor(State.timeLeft % 60).toString().padStart(2, '0');
  document.getElementById('timer').textContent = `${m}:${s}`;
}

function endMatch() {
  State.matchOver = true;
  State.running = false;
  Sfx.whistle();
  const home = State.score.home, away = State.score.away;
  const title = home === away ? 'PERTANDINGAN SERI' : (home > away ? 'TIM BIRU MENANG!' : 'TIM MERAH MENANG!');
  document.getElementById('ft-title').textContent = title;
  document.getElementById('ft-score').textContent = `Skor Akhir: ${home} - ${away}`;
  document.getElementById('fulltime-overlay').classList.remove('hidden');
}

/* ----------------------------------------------------------
   UI FLOW: menu, pause, restart
---------------------------------------------------------- */
function togglePause() {
  if (!State.running || State.matchOver) return;
  State.paused = !State.paused;
  document.getElementById('pause-overlay').classList.toggle('hidden', !State.paused);
}

function startMatch() {
  document.getElementById('hud')?.classList.remove('hidden');
  Settings.matchMinutes = Settings.matchMinutes || 5;
  resetKickoff(true);
  State.running = true;
  State.paused = false;
  document.getElementById('pause-overlay')?.classList.add('hidden');
  document.getElementById('fulltime-overlay')?.classList.add('hidden');
  Sfx.whistle();
}

function backToMenu() {
  // Menu awal sudah dihapus; tombol menu dipakai sebagai restart.
  startMatch();
}

document.getElementById('btn-pause')?.addEventListener('click', togglePause);
document.getElementById('btn-resume')?.addEventListener('click', togglePause);
document.getElementById('btn-restart')?.addEventListener('click', () => { State.paused = false; startMatch(); });
document.getElementById('btn-menu')?.addEventListener('click', () => startMatch());
document.getElementById('btn-again')?.addEventListener('click', startMatch);
document.getElementById('btn-menu2')?.addEventListener('click', () => startMatch());
document.getElementById('btn-gui-toggle')?.addEventListener('click', () => {
  gui.domElement.style.display = gui.domElement.style.display === 'none' ? '' : 'none';
});

/* ----------------------------------------------------------
   INISIALISASI
---------------------------------------------------------- */
function init() {
  buildGUI();
  applyDayNight();
  updateScoreUI();
  updateTimerUI();

  // Langsung mulai game tanpa loading screen dan tanpa menu awal.
  startMatch();

  // periodically refresh AI pathfinding obstacle grid (posts are static, but kept for extensibility)
  setInterval(rebuildObstacles, 3000);
}

init();

})();
