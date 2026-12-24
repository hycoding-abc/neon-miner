/* ============================================================
 * NEON MINER · 关卡布局生成（确定性随机，可复现）
 * 无人机在各自的巡逻区段（lane）内水平往返，静态物品避开这些区段。
 * ============================================================ */
const Levels = (() => {
  const cfg = (typeof CFG !== 'undefined') ? CFG : require('./config.js').CFG;
  const itemsDef = (typeof ITEMS !== 'undefined') ? ITEMS : require('./config.js').ITEMS;
  const levelsDef = (typeof LEVELS !== 'undefined') ? LEVELS : require('./config.js').LEVELS;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const DATAPACK_AVG = 250; // 数据包期望价值（用于可达性校验）

  function itemValue(type) {
    if (type === 'datapack') return DATAPACK_AVG;
    return itemsDef[type] ? itemsDef[type].value : 0;
  }

  function totalValue(pool) {
    let sum = 0;
    for (const k in pool) sum += itemValue(k) * pool[k];
    return sum;
  }

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  const PLACE_ORDER = { bigcrystal: 0, scrap: 1, quantum: 2, virus: 3, crystal: 4, datapack: 5, shard: 6 };

  function generate(levelIndex) {
    const def = levelsDef[levelIndex];
    const rng = mulberry32(((def.seed || 1) * 2654435761) >>> 0);
    const F = cfg.field;
    const A = cfg.anchor;
    const r = (min, max) => min + rng() * (max - min);

    // ---- 展开物品清单，大件优先放置 ----
    const plan = [];
    for (const type in def.pool) {
      for (let i = 0; i < def.pool[type]; i++) plan.push(type);
    }
    shuffle(plan, rng);
    plan.sort((a, b) => (PLACE_ORDER[a] ?? 9) - (PLACE_ORDER[b] ?? 9));

    // ---- 无人机巡逻区段 ----
    const droneCount = def.pool.drone || 0;
    const dRad = itemsDef.drone.radius;
    const lanes = [];
    for (let i = 0; i < droneCount; i++) {
      let lane = null;
      for (let t = 0; t < 260 && !lane; t++) {
        const w = 170 + rng() * 230;
        const minX = r(F.left + dRad + 22, F.right - dRad - 22 - w);
        const maxX = minX + w;
        const y = r(F.top + dRad + 70, F.bottom - dRad - 34);
        let ok = true;
        for (const s of lanes) {
          const yGap = Math.abs(y - s.y);
          const xOverlap = !(maxX + 70 < s.minX || minX - 70 > s.maxX);
          if (yGap < 78 && xOverlap) { ok = false; break; }
        }
        if (ok) lane = { y, minX, maxX };
      }
      if (!lane) lane = { y: F.bottom - dRad - 40, minX: F.left + dRad + 30, maxX: F.right - dRad - 30 };
      lanes.push(lane);
    }

    const placed = [];
    const items = [];

    function valid(x, y, rad, clear, overlap) {
      if (x - rad < F.left || x + rad > F.right) return false;
      if (y - rad < F.top || y + rad > F.bottom) return false;
      if (Math.hypot(x - A.x, y - A.y) < 205 + rad) return false;
      for (const s of lanes) {
        if (Math.abs(y - s.y) < rad + dRad + clear && x + rad + clear > s.minX && x - rad - clear < s.maxX) return false;
      }
      for (const p of placed) {
        if (Math.hypot(x - p.x, y - p.y) < rad + p.rad + overlap) return false;
      }
      return true;
    }

    function sample(type, rad) {
      const x = r(F.left + rad, F.right - rad);
      let y = r(F.top + rad, F.bottom - rad);
      if (type === 'bigcrystal' || type === 'quantum') {
        y = F.top + rad + (F.bottom - F.top - 2 * rad) * (0.15 + 0.85 * Math.pow(rng(), 0.7));
      }
      return { x, y };
    }

    function gridFallback(rad, clear, overlap) {
      const step = 14;
      let best = null, bestScore = -1;
      for (let y = F.top + rad; y <= F.bottom - rad; y += step) {
        for (let x = F.left + rad; x <= F.right - rad; x += step) {
          if (!valid(x, y, rad, clear, overlap)) continue;
          let minD = 9999;
          for (const p of placed) minD = Math.min(minD, Math.hypot(x - p.x, y - p.y) - rad - p.rad);
          const score = Math.min(minD, 90) + rng() * 10;
          if (score > bestScore) { bestScore = score; best = { x, y }; }
        }
      }
      return best;
    }

    let droneCursor = 0;
    for (const type of plan) {
      const idef = itemsDef[type];
      const rad = idef.radius;

      if (type === 'drone') {
        const lane = lanes[droneCursor++ % lanes.length];
        const x0 = r(lane.minX + 30, lane.maxX - 30);
        const speed = 54 + rng() * 38;
        const dir = rng() < 0.5 ? -1 : 1;
        items.push({ type, x: x0, y: lane.y, r: rad, vx: speed * dir, minX: lane.minX, maxX: lane.maxX, seed: rng(), rot: 0 });
        placed.push({ x: x0, y: lane.y, rad, type });
        continue;
      }

      let pos = null;
      const attempts = [
        { clear: 30, overlap: 22, tries: 320 },
        { clear: 18, overlap: 16, tries: 320 },
        { clear: 12, overlap: 12, tries: 320 },
      ];
      for (const a of attempts) {
        for (let t = 0; t < a.tries; t++) {
          const c = sample(type, rad);
          if (valid(c.x, c.y, rad, a.clear, a.overlap)) { pos = c; break; }
        }
        if (pos) break;
      }
      if (!pos) pos = gridFallback(rad, 12, 10);
      if (!pos) pos = { x: F.left + rad + ((placed.length * 53) % Math.max(1, F.right - F.left - 2 * rad)), y: F.bottom - rad - 4 };

      items.push({ type, x: pos.x, y: pos.y, r: rad, seed: rng(), rot: rng() * Math.PI * 2 });
      placed.push({ x: pos.x, y: pos.y, rad, type });
    }

    // ---- 电路装饰线（纯视觉） ----
    const traces = [];
    for (let i = 0; i < 7; i++) {
      let x = r(F.left, F.right);
      let y = r(F.top + 20, F.bottom - 20);
      const pts = [[x, y]];
      const segs = 4 + Math.floor(rng() * 3);
      for (let s = 0; s < segs; s++) {
        if (rng() < 0.5) x += (rng() < 0.5 ? -1 : 1) * r(60, 190);
        else y += (rng() < 0.5 ? -1 : 1) * r(40, 110);
        x = Math.max(F.left, Math.min(F.right, x));
        y = Math.max(F.top + 10, Math.min(F.bottom - 10, y));
        pts.push([x, y]);
      }
      traces.push({ pts, tone: rng() < 0.3 ? 'magenta' : 'cyan' });
    }

    return { def, items, lanes, traces, totalValue: totalValue(def.pool) };
  }

  return { generate, totalValue, itemValue, mulberry32, DATAPACK_AVG };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Levels };
}
