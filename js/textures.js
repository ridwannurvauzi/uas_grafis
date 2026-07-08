/* ============================================================
   TEXTURES.JS
   Semua tekstur dibuat secara PROSEDURAL memakai <canvas> lalu
   dikonversi menjadi THREE.CanvasTexture. Ini memenuhi poin
   spesifikasi "Menerapkan tekstur (texture mapping) pada objek"
   tanpa bergantung pada file gambar eksternal.
   ============================================================ */

const TextureFactory = {

  // Tekstur rumput lapangan dengan garis strip mowing pattern
  grass(size = 1024, stripes = 10) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const stripeH = size / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f7d3c' : '#286b33';
      ctx.fillRect(0, i * stripeH, size, stripeH);
    }
    // noise bintik rumput
    for (let i = 0; i < 6000; i++) {
      const x = Math.random() * size, y = Math.random() * size;
      ctx.fillStyle = `rgba(0,${40 + Math.random() * 40},0,${Math.random() * 0.25})`;
      ctx.fillRect(x, y, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 9);
    tex.anisotropy = 8;
    return tex;
  },

  // Garis lapangan putih di atas alpha transparan (dipakai sbg overlay decal sederhana)
  fieldLines(w = 1024, h = 1536, fieldW, fieldH) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 6;
    const pad = 40;
    // garis luar
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    // garis tengah
    ctx.beginPath();
    ctx.moveTo(pad, h / 2); ctx.lineTo(w - pad, h / 2); ctx.stroke();
    // lingkaran tengah
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 130, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 6, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    // kotak penalti atas & bawah
    const boxW = 420, boxH = 180;
    ctx.strokeRect(w / 2 - boxW / 2, pad, boxW, boxH);
    ctx.strokeRect(w / 2 - boxW / 2, h - pad - boxH, boxW, boxH);
    const smallW = 220, smallH = 70;
    ctx.strokeRect(w / 2 - smallW / 2, pad, smallW, smallH);
    ctx.strokeRect(w / 2 - smallW / 2, h - pad - smallH, smallW, smallH);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    return tex;
  },

  // Tekstur bola khas heksagon/pentagon hitam-putih
  soccerBall(size = 512) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size / 2;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f4f4f4';
    ctx.fillRect(0, 0, size, size / 2);
    ctx.fillStyle = '#141414';
    const rows = 2, cols = 6;
    for (let r = 0; r < rows; r++) {
      for (let cIdx = 0; cIdx < cols; cIdx++) {
        if ((r + cIdx) % 2 === 0) continue;
        const x = (cIdx / cols) * size + (size / cols) / 2;
        const y = (r / rows) * (size / 2) + (size / 4) / 2;
        drawPentagon(ctx, x, y, size / 14);
      }
    }
    function drawPentagon(ctx, cx, cy, r) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
        const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  },

  // Tekstur jaring gawang (net) berbentuk grid transparan
  net(size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.4;
    const step = size / 12;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
    tex.transparent = true;
    return tex;
  },

  // Tekstur dinding stadion / tribun bergaya blok penonton
  crowd(w = 1024, h = 256) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1a2436';
    ctx.fillRect(0, 0, w, h);
    const colors = ['#3a4a66', '#4c5f82', '#2e3a52', '#5a6c8c', '#22304a'];
    const cell = 10;
    for (let x = 0; x < w; x += cell) {
      for (let y = h * 0.35; y < h; y += cell) {
        if (Math.random() > 0.55) {
          ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
          ctx.fillRect(x, y, cell - 1, cell - 1);
        }
      }
    }
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(0, 0, w, h * 0.35);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    return tex;
  },

  // Tekstur logam untuk tiang gawang
  pole(size = 64) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, '#d8d8d8');
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  },

  // Tekstur jersey untuk pemain (garis nomor punggung sederhana)
  jersey(colorHex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 122);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }
};
