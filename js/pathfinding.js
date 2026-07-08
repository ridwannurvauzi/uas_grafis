/* ============================================================
   PATHFINDING.JS
   Implementasi algoritma A* (A-Star) di atas grid 2D yang
   merepresentasikan lapangan. Memenuhi spesifikasi opsional
   "Menerapkan algoritma pencarian jalur (pathfinding)".

   Grid dibangun ulang tiap beberapa frame dengan menandai sel di
   sekitar rintangan statis (tiang gawang) sebagai blocked, lalu
   AI striker mencari rute teraman menuju target (bola / gawang)
   sambil menghindari rintangan tersebut.
   ============================================================ */

class PathGrid {
  constructor(fieldWidth, fieldLength, cellSize = 1) {
    this.fieldWidth = fieldWidth;
    this.fieldLength = fieldLength;
    this.cellSize = cellSize;
    this.cols = Math.ceil(fieldWidth / cellSize);
    this.rows = Math.ceil(fieldLength / cellSize);
    this.blocked = new Set();
  }

  worldToGrid(x, z) {
    const gx = Math.floor((x + this.fieldWidth / 2) / this.cellSize);
    const gz = Math.floor((z + this.fieldLength / 2) / this.cellSize);
    return { gx, gz };
  }

  gridToWorld(gx, gz) {
    const x = gx * this.cellSize - this.fieldWidth / 2 + this.cellSize / 2;
    const z = gz * this.cellSize - this.fieldLength / 2 + this.cellSize / 2;
    return { x, z };
  }

  key(gx, gz) { return `${gx},${gz}`; }

  clearObstacles() { this.blocked.clear(); }

  /** Tandai lingkaran radius r (dalam sel) di sekitar posisi world sebagai blocked */
  addCircleObstacle(x, z, radius) {
    const center = this.worldToGrid(x, z);
    const cellRadius = Math.ceil(radius / this.cellSize);
    for (let dx = -cellRadius; dx <= cellRadius; dx++) {
      for (let dz = -cellRadius; dz <= cellRadius; dz++) {
        if (dx * dx + dz * dz <= cellRadius * cellRadius) {
          this.blocked.add(this.key(center.gx + dx, center.gz + dz));
        }
      }
    }
  }

  inBounds(gx, gz) {
    return gx >= 0 && gx < this.cols && gz >= 0 && gz < this.rows;
  }

  isBlocked(gx, gz) {
    return this.blocked.has(this.key(gx, gz));
  }

  /**
   * A* search dari start (world x,z) ke goal (world x,z).
   * Mengembalikan array titik world {x,z} dari langkah berikutnya
   * hingga goal, atau [] jika tidak ditemukan jalur.
   */
  findPath(startX, startZ, goalX, goalZ) {
    const start = this.worldToGrid(startX, startZ);
    const goal = this.worldToGrid(goalX, goalZ);

    if (!this.inBounds(goal.gx, goal.gz)) return [];

    const startKey = this.key(start.gx, start.gz);
    const goalKey = this.key(goal.gx, goal.gz);

    const openSet = new Map();
    openSet.set(startKey, { gx: start.gx, gz: start.gz, g: 0, f: heuristic(start, goal) });

    const cameFrom = new Map();
    const gScore = new Map([[startKey, 0]]);
    const closed = new Set();

    const neighbors8 = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1]
    ];

    let iterations = 0;
    const maxIterations = 1200; // batas aman agar tidak membekukan frame

    while (openSet.size > 0 && iterations < maxIterations) {
      iterations++;
      // ambil node dengan f terkecil
      let currentKey = null, current = null, bestF = Infinity;
      for (const [k, node] of openSet) {
        if (node.f < bestF) { bestF = node.f; currentKey = k; current = node; }
      }
      if (currentKey === goalKey) {
        return reconstruct(cameFrom, currentKey, this);
      }
      openSet.delete(currentKey);
      closed.add(currentKey);

      for (const [dx, dz] of neighbors8) {
        const nx = current.gx + dx, nz = current.gz + dz;
        if (!this.inBounds(nx, nz)) continue;
        const nKey = this.key(nx, nz);
        if (closed.has(nKey) || this.isBlocked(nx, nz)) continue;

        const stepCost = (dx !== 0 && dz !== 0) ? Math.SQRT2 : 1;
        const tentativeG = current.g + stepCost;

        if (!gScore.has(nKey) || tentativeG < gScore.get(nKey)) {
          gScore.set(nKey, tentativeG);
          cameFrom.set(nKey, currentKey);
          const f = tentativeG + heuristic({ gx: nx, gz: nz }, goal);
          openSet.set(nKey, { gx: nx, gz: nz, g: tentativeG, f });
        }
      }
    }
    return []; // tidak ditemukan / batas iterasi tercapai -> caller pakai fallback steering
  }
}

function heuristic(a, b) {
  const dx = a.gx - b.gx, dz = a.gz - b.gz;
  return Math.sqrt(dx * dx + dz * dz);
}

function reconstruct(cameFrom, currentKey, grid) {
  const path = [];
  let key = currentKey;
  while (cameFrom.has(key)) {
    const [gx, gz] = key.split(',').map(Number);
    path.unshift(grid.gridToWorld(gx, gz));
    key = cameFrom.get(key);
  }
  return path;
}
