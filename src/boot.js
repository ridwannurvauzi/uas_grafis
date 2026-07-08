import * as THREE from 'three';
import { GUI } from 'lil-gui';
import * as CANNON from 'cannon-es';

window.THREE = THREE;
window.lil = { GUI };
window.CANNON = CANNON;

function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Gagal memuat ' + src));
    document.body.appendChild(script);
  });
}

// File lama memakai global variable antar-script, jadi harus dimuat sebagai classic script.
// Kalau di-import sebagai module, TextureFactory/ParticleSystem/PathGrid/Sfx tidak terlihat oleh main.js.
await loadClassicScript('/js/textures.js');
await loadClassicScript('/js/particles.js');
await loadClassicScript('/js/pathfinding.js');
await loadClassicScript('/js/audio.js');
await loadClassicScript('/js/main.js');
