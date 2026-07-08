/* ============================================================
   PARTICLES.JS
   Sistem partikel sederhana berbasis THREE.Points, memenuhi
   spesifikasi "Menggunakan sistem partikel (particle system)".
   Dipakai untuk: efek gol (confetti) & efek debu saat tendangan.
   ============================================================ */

class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.emitters = [];
  }

  /** Confetti burst yang muncul ketika terjadi gol */
  burstConfetti(position, count = 220) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    const colors = new Float32Array(count * 3);
    const palette = [
      [1, 0.7, 0.1], [0.2, 0.5, 1], [1, 0.3, 0.3],
      [0.3, 1, 0.4], [1, 1, 1]
    ];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y + 1;
      positions[i * 3 + 2] = position.z;

      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 8,
        Math.random() * 7 + 4,
        (Math.random() - 0.5) * 8
      ));

      const col = palette[Math.floor(Math.random() * palette.length)];
      colors[i * 3] = col[0]; colors[i * 3 + 1] = col[1]; colors[i * 3 + 2] = col[2];
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      depthWrite: false
    });

    const points = new THREE.Points(geometry, material);
    this.scene.add(points);

    this.emitters.push({
      points, velocities, life: 0, maxLife: 2.4, gravity: -9.8
    });
  }

  /** Debu kecil saat bola ditendang / berbenturan tanah */
  burstDust(position, count = 14) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y + 0.05;
      positions[i * 3 + 2] = position.z;
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 2.2,
        Math.random() * 1.6,
        (Math.random() - 0.5) * 2.2
      ));
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xd8cfa8, size: 0.08, transparent: true, opacity: 0.7, depthWrite: false
    });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    this.emitters.push({ points, velocities, life: 0, maxLife: 0.6, gravity: -6 });
  }

  update(dt) {
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i];
      e.life += dt;
      const posAttr = e.points.geometry.attributes.position;
      for (let p = 0; p < e.velocities.length; p++) {
        e.velocities[p].y += e.gravity * dt;
        posAttr.array[p * 3] += e.velocities[p].x * dt;
        posAttr.array[p * 3 + 1] += e.velocities[p].y * dt;
        posAttr.array[p * 3 + 2] += e.velocities[p].z * dt;
      }
      posAttr.needsUpdate = true;
      e.points.material.opacity = Math.max(0, 1 - e.life / e.maxLife);

      if (e.life >= e.maxLife) {
        this.scene.remove(e.points);
        e.points.geometry.dispose();
        e.points.material.dispose();
        this.emitters.splice(i, 1);
      }
    }
  }
}
