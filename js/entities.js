/* ============================================================
 * NEON MINER · 程序化美术（场景 / 物品 / 钩爪 / 粒子）
 * 全部 Canvas 2D 手绘，无任何图片资源。
 * ============================================================ */
const Entities = (() => {
  const C = {
    bg0: '#03040c', bg1: '#070a1c', bg2: '#101033',
    cyan: '#00f0ff', magenta: '#ff2bd6', yellow: '#ffe14a',
    purple: '#7a5cff', red: '#ff3b5c', green: '#39ff88', dim: '#4a5a8a',
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rrect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function poly(ctx, pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]); else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
  }

  /* ---------------- 预制城市天际线 ---------------- */
  const SIGNS = ['数据坟场', 'NEON', '夜城', '0x1F', 'SYNTH', '赛博', '24H', '磁力回收'];
  const CITY = (() => {
    const rng = mulberry32(778899);
    const far = [];
    let x = -50;
    while (x < 1330) {
      const w = 34 + rng() * 62;
      const h = 30 + rng() * 70;
      far.push({ x, w, h, lit: rng() });
      x += w + 3 + rng() * 16;
    }
    const near = [];
    x = -70;
    while (x < 1330) {
      const w = 56 + rng() * 92;
      const h = 54 + rng() * 104;
      const cols = Math.max(2, Math.floor(w / 13));
      const rows = Math.max(2, Math.floor(h / 15));
      const wins = [];
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (rng() < 0.34) {
            const tone = rng();
            wins.push({
              x: x + 5 + c * ((w - 10) / cols),
              y: 150 - h + 7 + r * ((h - 12) / rows),
              w: Math.max(2, (w - 10) / cols - 3),
              h: Math.max(2, (h - 12) / rows - 4),
              color: tone < 0.45 ? C.cyan : tone < 0.75 ? C.magenta : C.yellow,
              ph: rng() * 6.28,
            });
          }
        }
      }
      near.push({
        x, w, h, wins,
        antenna: rng() < 0.4 ? 12 + rng() * 26 : 0,
        sign: rng() < 0.42 ? { text: SIGNS[Math.floor(rng() * SIGNS.length)], color: rng() < 0.5 ? C.magenta : C.cyan, y: 150 - h + 8 + rng() * 20 } : null,
        top: rng(),
      });
      x += w + 6 + rng() * 34;
    }
    return { far, near };
  })();

  const STARS = (() => {
    const rng = mulberry32(4242);
    const s = [];
    for (let i = 0; i < 90; i++) s.push({ x: rng() * 1280, y: rng() * 140, r: rng() * 1.3 + 0.3, ph: rng() * 6.28 });
    return s;
  })();

  /* ---------------- 天空 + 天际线 + 合成太阳 ---------------- */
  function drawSky(ctx, t) {
    // 渐变夜空
    const g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, '#04050f');
    g.addColorStop(0.55, '#0b0a24');
    g.addColorStop(0.85, '#25103f');
    g.addColorStop(1, '#4a1440');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 200);

    // 星星
    for (const s of STARS) {
      const a = 0.35 + 0.45 * Math.abs(Math.sin(t * 1.4 + s.ph));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#cfe9ff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 合成太阳（带横向镂空条）
    const cx = 640, cy = 118, R = 86;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.clip();
    const sg = ctx.createLinearGradient(0, cy - R, 0, cy + R);
    sg.addColorStop(0, '#fff3a0');
    sg.addColorStop(0.35, '#ffb300');
    sg.addColorStop(0.7, '#ff2bd6');
    sg.addColorStop(1, '#7a5cff');
    ctx.fillStyle = sg;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    // 横条镂空（越靠下越粗）
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {
      const yy = cy + 6 + i * 9.5;
      ctx.fillRect(cx - R, yy, R * 2, 1.2 + i * 0.9);
    }
    ctx.restore();

    // 光晕
    const halo = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 3.4);
    halo.addColorStop(0, 'rgba(255,90,200,0.28)');
    halo.addColorStop(0.5, 'rgba(122,92,255,0.12)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - 420, 0, 840, 220);

    // 远景楼群
    ctx.fillStyle = '#0a0b22';
    for (const b of CITY.far) ctx.fillRect(b.x, 150 - b.h, b.w, b.h);
    ctx.fillStyle = 'rgba(0,240,255,0.05)';
    for (const b of CITY.far) ctx.fillRect(b.x, 150 - b.h, b.w, 2);

    // 近景楼群
    for (const b of CITY.near) {
      const gb = ctx.createLinearGradient(0, 150 - b.h, 0, 150);
      gb.addColorStop(0, '#0d0e26');
      gb.addColorStop(1, '#05060f');
      ctx.fillStyle = gb;
      ctx.fillRect(b.x, 150 - b.h, b.w, b.h);
      // 霓虹描边
      ctx.strokeStyle = b.top < 0.5 ? 'rgba(0,240,255,0.22)' : 'rgba(255,43,214,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(b.x, 150 - b.h + 0.5); ctx.lineTo(b.x + b.w, 150 - b.h + 0.5); ctx.stroke();
      // 窗灯
      for (const w of b.wins) {
        const pulse = 0.55 + 0.45 * Math.sin(t * 0.9 + w.ph);
        ctx.globalAlpha = 0.35 + 0.4 * pulse;
        ctx.fillStyle = w.color;
        ctx.fillRect(w.x, w.y, w.w, w.h);
      }
      ctx.globalAlpha = 1;
      // 天线
      if (b.antenna) {
        ctx.strokeStyle = 'rgba(120,140,200,0.5)';
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.5, 150 - b.h);
        ctx.lineTo(b.x + b.w * 0.5, 150 - b.h - b.antenna);
        ctx.stroke();
        if (Math.sin(t * 3 + b.x) > 0.6) {
          ctx.fillStyle = C.red;
          ctx.beginPath(); ctx.arc(b.x + b.w * 0.5, 150 - b.h - b.antenna, 1.8, 0, 6.2832); ctx.fill();
        }
      }
      // 霓虹招牌
      if (b.sign && b.w > 60) {
        const flick = (Math.sin(t * 11 + b.x) > -0.82) ? 1 : 0.25;
        ctx.save();
        ctx.globalAlpha = 0.9 * flick;
        ctx.shadowColor = b.sign.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = b.sign.color;
        ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.sign.text, b.x + b.w / 2, b.sign.y);
        ctx.restore();
      }
    }

    // 地平线雾光
    const hz = ctx.createLinearGradient(0, 108, 0, 156);
    hz.addColorStop(0, 'rgba(0,240,255,0)');
    hz.addColorStop(1, 'rgba(0,240,255,0.20)');
    ctx.fillStyle = hz;
    ctx.fillRect(0, 108, 1280, 48);
  }

  /* ---------------- 地表 + 地下数据岩层 ---------------- */
  function drawGround(ctx, level, t) {
    const S = 150;

    // 地下底色
    const ug = ctx.createLinearGradient(0, S, 0, 720);
    ug.addColorStop(0, '#0a1030');
    ug.addColorStop(0.35, '#070b20');
    ug.addColorStop(1, '#02030a');
    ctx.fillStyle = ug;
    ctx.fillRect(0, S, 1280, 720 - S);

    // 网格
    ctx.save();
    ctx.beginPath(); ctx.rect(0, S, 1280, 720 - S); ctx.clip();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,240,255,0.055)';
    ctx.beginPath();
    for (let x = 0; x <= 1280; x += 64) { ctx.moveTo(x + 0.5, S); ctx.lineTo(x + 0.5, 720); }
    for (let y = S; y <= 720; y += 64) { ctx.moveTo(0, y + 0.5); ctx.lineTo(1280, y + 0.5); }
    ctx.stroke();

    // 岩层横纹（数据地层）
    for (let i = 0; i < 12; i++) {
      const y = S + 26 + i * 48;
      const a = 0.05 + 0.035 * Math.sin(i * 1.7 + t * 0.4);
      ctx.strokeStyle = `rgba(122,92,255,${a.toFixed(3)})`;
      ctx.lineWidth = 1 + (i % 3) * 0.5;
      ctx.beginPath();
      for (let x = 0; x <= 1280; x += 32) {
        const yy = y + Math.sin(x * 0.012 + i * 2.1) * 5;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // 电路装饰（每关不同）
    if (level && level.traces) {
      for (const tr of level.traces) {
        const col = tr.tone === 'magenta' ? '255,43,214' : '0,240,255';
        ctx.strokeStyle = `rgba(${col},0.16)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        tr.pts.forEach((p, i) => i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]));
        ctx.stroke();
        // 端点焊盘
        for (const p of [tr.pts[0], tr.pts[tr.pts.length - 1]]) {
          ctx.fillStyle = `rgba(${col},0.28)`;
          ctx.beginPath(); ctx.arc(p[0], p[1], 3.4, 0, 6.2832); ctx.fill();
        }
      }
    }

    // 深度刻度
    ctx.fillStyle = 'rgba(120,160,220,0.35)';
    ctx.font = '10px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (let y = S + 60, d = 100; y < 720; y += 50, d += 100) {
      ctx.strokeStyle = 'rgba(120,160,220,0.25)';
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(10, y + 0.5); ctx.stroke();
      ctx.fillText('-' + d + 'm', 13, y);
      ctx.textAlign = 'right';
      ctx.fillText('-' + d + 'm', 1267, y);
      ctx.textAlign = 'left';
    }
    ctx.restore();

    // 地表霓虹线
    ctx.save();
    ctx.shadowColor = C.cyan; ctx.shadowBlur = 18;
    ctx.strokeStyle = 'rgba(0,240,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, S + 0.5); ctx.lineTo(1280, S + 0.5); ctx.stroke();
    ctx.restore();
    // 地表下沿金属带
    const mg = ctx.createLinearGradient(0, S, 0, S + 16);
    mg.addColorStop(0, 'rgba(60,90,150,0.55)');
    mg.addColorStop(1, 'rgba(10,16,40,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(0, S, 1280, 16);
    // 地表刻度小方块
    ctx.fillStyle = 'rgba(0,240,255,0.35)';
    for (let x = 16; x < 1280; x += 48) ctx.fillRect(x, S + 4, 14, 2);

    // 场地边框（发光框）
    ctx.save();
    ctx.strokeStyle = 'rgba(0,240,255,0.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 8]);
    ctx.strokeRect(64, 210, 1280 - 128, 682 - 210);
    ctx.restore();

    // 四角准星
    ctx.strokeStyle = 'rgba(255,43,214,0.5)';
    ctx.lineWidth = 2;
    const corners = [[64, 210, 1, 1], [1216, 210, -1, 1], [64, 682, 1, -1], [1216, 682, -1, -1]];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + 22 * sx, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + 22 * sy);
      ctx.stroke();
    }

    // 顶部吊臂（锚点支架）
    drawGantry(ctx, t);
  }

  function drawGantry(ctx, t) {
    const ax = 640;
    // 桁架横梁
    ctx.strokeStyle = 'rgba(90,120,190,0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(ax - 150, 46); ctx.lineTo(ax + 150, 46); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(70,95,150,0.5)';
    for (let i = -150; i < 150; i += 30) {
      ctx.beginPath(); ctx.moveTo(ax + i, 40); ctx.lineTo(ax + i + 15, 46); ctx.lineTo(ax + i, 52); ctx.stroke();
    }
    // 立柱
    ctx.strokeStyle = 'rgba(90,120,190,0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ax - 150, 46); ctx.lineTo(ax - 168, 150);
    ctx.moveTo(ax + 150, 46); ctx.lineTo(ax + 168, 150);
    ctx.stroke();
    // 锚点吊座
    ctx.save();
    ctx.shadowColor = C.cyan; ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(10,20,40,0.95)';
    rrect(ctx, ax - 26, 46, 52, 26, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,240,255,0.8)'; ctx.lineWidth = 2;
    rrect(ctx, ax - 26, 46, 52, 26, 6); ctx.stroke();
    ctx.restore();
    // 锚点核心
    const pulse = 0.6 + 0.4 * Math.sin(t * 3.2);
    ctx.save();
    ctx.shadowColor = C.cyan; ctx.shadowBlur = 20 * pulse;
    ctx.fillStyle = C.cyan;
    ctx.beginPath(); ctx.arc(ax, 112, 5.5, 0, 6.2832); ctx.fill();
    ctx.restore();
    // 锚点环形刻度（摆动幅度参考）
    ctx.strokeStyle = 'rgba(0,240,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(ax, 112, 96, -Math.PI * 0.5 - 0.62, -Math.PI * 0.5 + 0.62);
    // 画在锚点下方 ±76° 的扇形：以向下方向为基准
    ctx.stroke();
    ctx.beginPath(); ctx.arc(ax, 112, 96, Math.PI * 0.5 - 1.326, Math.PI * 0.5 + 1.326);
    ctx.setLineDash([3, 9]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* ---------------- 物品绘制 ---------------- */
  function drawItem(ctx, it, t) {
    const def = ITEMS[it.type];
    if (!def) return;
    const r = it.r;
    const pulse = 0.72 + 0.28 * Math.sin(t * 2.6 + it.seed * 8);
    ctx.save();
    ctx.translate(it.x, it.y);

    // 外发光光晕
    const halo = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.1);
    halo.addColorStop(0, hexA(def.glow, 0.30 * pulse));
    halo.addColorStop(1, hexA(def.glow, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, 6.2832); ctx.fill();

    ctx.shadowColor = def.glow;
    ctx.shadowBlur = 14 * pulse;

    switch (it.type) {
      case 'shard': {
        const rot = it.rot + Math.sin(t * 1.3 + it.seed * 6) * 0.25;
        ctx.rotate(rot);
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#d8fbff'); g.addColorStop(1, '#22c8e8');
        ctx.fillStyle = g;
        poly(ctx, [[0, -r], [r * 0.72, 0], [0, r], [-r * 0.72, 0]]); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
        break;
      }
      case 'crystal': {
        ctx.rotate(it.rot * 0.3 + Math.sin(t * 0.8 + it.seed * 6) * 0.12);
        const hex = [];
        for (let i = 0; i < 6; i++) hex.push([Math.cos(i * Math.PI / 3 + 0.5) * r, Math.sin(i * Math.PI / 3 + 0.5) * r]);
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#9ff0ff'); g.addColorStop(0.5, '#00b8ff'); g.addColorStop(1, '#0f5cff');
        ctx.fillStyle = g; poly(ctx, hex); ctx.fill();
        ctx.strokeStyle = 'rgba(190,245,255,0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hex[0][0] * 0.5, hex[0][1] * 0.5); ctx.lineTo(hex[3][0], hex[3][1]);
        ctx.moveTo(hex[1][0] * 0.5, hex[1][1] * 0.5); ctx.lineTo(hex[4][0], hex[4][1]);
        ctx.stroke();
        break;
      }
      case 'bigcrystal': {
        ctx.rotate(Math.sin(t * 0.5 + it.seed * 5) * 0.06);
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#fff6b0'); g.addColorStop(0.5, '#ffe14a'); g.addColorStop(1, '#ff9a00');
        ctx.fillStyle = g;
        poly(ctx, [[0, -r], [r * 0.62, -r * 0.35], [r * 0.62, r * 0.5], [0, r], [-r * 0.62, r * 0.5], [-r * 0.62, -r * 0.35]]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,220,0.85)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.moveTo(-r * 0.62, -r * 0.35); ctx.lineTo(r * 0.62, -r * 0.35); ctx.stroke();
        // 侧生小晶
        ctx.fillStyle = 'rgba(255,220,90,0.75)';
        poly(ctx, [[r * 0.62, -r * 0.1], [r * 0.95, r * 0.18], [r * 0.62, r * 0.5]]); ctx.fill();
        poly(ctx, [[-r * 0.62, -r * 0.1], [-r * 0.95, r * 0.18], [-r * 0.62, r * 0.5]]); ctx.fill();
        break;
      }
      case 'quantum': {
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#ff8ae8'); g.addColorStop(1, '#b400a8');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, 6.2832); ctx.fill();
        // 轨道环
        ctx.strokeStyle = 'rgba(255,120,235,0.85)'; ctx.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          const a = t * (1.3 + k * 0.5) + k * 1.1;
          ctx.save(); ctx.rotate(a);
          ctx.beginPath(); ctx.ellipse(0, 0, r * 1.18, r * 0.44, 0, 0, 6.2832); ctx.stroke();
          ctx.restore();
        }
        // 核心呼吸
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.24 * (0.8 + 0.2 * pulse), 0, 6.2832); ctx.fill();
        break;
      }
      case 'scrap': {
        ctx.rotate(it.rot * 0.1);
        const w = r * 1.75, h = r * 1.45;
        const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
        g.addColorStop(0, '#59627d'); g.addColorStop(0.5, '#343c56'); g.addColorStop(1, '#1b2032');
        ctx.fillStyle = g;
        rrect(ctx, -w / 2, -h / 2, w, h, 6); ctx.fill();
        ctx.strokeStyle = 'rgba(120,150,200,0.6)'; ctx.lineWidth = 2;
        rrect(ctx, -w / 2, -h / 2, w, h, 6); ctx.stroke();
        // 散热栅格
        ctx.strokeStyle = 'rgba(10,14,26,0.9)'; ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
          const yy = -h * 0.28 + i * h * 0.15;
          ctx.beginPath(); ctx.moveTo(-w * 0.34, yy); ctx.lineTo(w * 0.12, yy); ctx.stroke();
        }
        // 警示灯
        ctx.fillStyle = (Math.sin(t * 4 + it.seed * 7) > 0) ? '#ff3b5c' : '#5a1a24';
        ctx.beginPath(); ctx.arc(w * 0.3, -h * 0.28, 3.4, 0, 6.2832); ctx.fill();
        // 螺丝
        ctx.fillStyle = 'rgba(150,175,220,0.6)';
        for (const [sx, sy] of [[-w * 0.42, -h * 0.38], [w * 0.42, h * 0.38]]) {
          ctx.beginPath(); ctx.arc(sx, sy, 2, 0, 6.2832); ctx.fill();
        }
        break;
      }
      case 'drone': {
        const bob = Math.sin(t * 5 + it.seed * 6) * 2;
        ctx.translate(0, bob);
        ctx.rotate(Math.sin(t * 2.4 + it.seed * 5) * 0.08);
        // 机身
        const g = ctx.createLinearGradient(0, -r * 0.6, 0, r * 0.6);
        g.addColorStop(0, '#ffd08a'); g.addColorStop(0.5, '#ff7a3c'); g.addColorStop(1, '#7a2a0c');
        ctx.fillStyle = g;
        rrect(ctx, -r * 0.85, -r * 0.42, r * 1.7, r * 0.84, r * 0.42); ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,160,0.8)'; ctx.lineWidth = 1.5;
        rrect(ctx, -r * 0.85, -r * 0.42, r * 1.7, r * 0.84, r * 0.42); ctx.stroke();
        // 旋翼臂
        ctx.strokeStyle = 'rgba(220,190,150,0.75)'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-r * 0.7, -r * 0.35); ctx.lineTo(-r * 1.25, -r * 0.65);
        ctx.moveTo(r * 0.7, -r * 0.35); ctx.lineTo(r * 1.25, -r * 0.65);
        ctx.stroke();
        // 旋翼闪光
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(sx * r * 1.25, -r * 0.68, r * 0.42, r * 0.12, 0, 0, 6.2832);
          ctx.stroke();
        }
        // 单眼扫描
        ctx.fillStyle = '#22e6ff';
        ctx.beginPath(); ctx.arc(r * 0.18, 0, r * 0.2, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(34,230,255,0.35)';
        ctx.beginPath(); ctx.arc(r * 0.18, 0, r * 0.34, 0, 6.2832); ctx.fill();
        // 尾灯
        ctx.fillStyle = (Math.sin(t * 9) > 0) ? '#ff2b4a' : '#4a0d16';
        ctx.beginPath(); ctx.arc(-r * 0.62, 0, 3, 0, 6.2832); ctx.fill();
        break;
      }
      case 'virus': {
        const beat = 1 + 0.07 * Math.sin(t * 7 + it.seed * 6);
        ctx.scale(beat, beat);
        // 尖刺
        ctx.fillStyle = '#ff3b5c';
        for (let i = 0; i < 10; i++) {
          const a = i * Math.PI / 5 + t * 0.6;
          const r1 = r * 0.78, r2 = r * 1.12;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a - 0.16) * r1, Math.sin(a - 0.16) * r1);
          ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
          ctx.lineTo(Math.cos(a + 0.16) * r1, Math.sin(a + 0.16) * r1);
          ctx.closePath(); ctx.fill();
        }
        const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r * 0.85);
        g.addColorStop(0, '#ff9aab'); g.addColorStop(0.55, '#ff2b48'); g.addColorStop(1, '#6d0012');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, 6.2832); ctx.fill();
        // X 眼
        ctx.strokeStyle = '#0b0208'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sx * r * 0.34 - r * 0.13, -r * 0.2 - r * 0.13);
          ctx.lineTo(sx * r * 0.34 + r * 0.13, -r * 0.2 + r * 0.13);
          ctx.moveTo(sx * r * 0.34 + r * 0.13, -r * 0.2 - r * 0.13);
          ctx.lineTo(sx * r * 0.34 - r * 0.13, -r * 0.2 + r * 0.13);
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
        break;
      }
      case 'datapack': {
        const rot = Math.sin(t * 1.6 + it.seed * 6) * 0.18;
        ctx.rotate(rot);
        const s = r * 1.5;
        const g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
        g.addColorStop(0, '#c8ffe0'); g.addColorStop(0.55, '#2fe884'); g.addColorStop(1, '#0b7a44');
        ctx.fillStyle = g;
        rrect(ctx, -s / 2, -s / 2, s, s, 5); ctx.fill();
        ctx.strokeStyle = 'rgba(200,255,225,0.9)'; ctx.lineWidth = 1.6;
        rrect(ctx, -s / 2, -s / 2, s, s, 5); ctx.stroke();
        // 锁
        ctx.strokeStyle = 'rgba(4,40,22,0.95)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, -s * 0.06, s * 0.17, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = 'rgba(4,40,22,0.95)';
        rrect(ctx, -s * 0.22, -s * 0.06, s * 0.44, s * 0.32, 2); ctx.fill();
        // 数据灯
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = (Math.sin(t * 6 + i * 1.6 + it.seed * 5) > 0) ? '#ffffff' : 'rgba(255,255,255,0.25)';
          ctx.fillRect(-s * 0.3 + i * s * 0.22, s * 0.3, s * 0.14, 2.5);
        }
        break;
      }
      default: {
        ctx.fillStyle = def.color;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.fill();
      }
    }

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return `rgba(${r},${g},${b},${a})`;
  }

  /* ---------------- 钩爪 ---------------- */
  function drawHook(ctx, hook, t, carried) {
    const ax = CFG.anchor.x, ay = CFG.anchor.y;
    const dx = hook.x - ax, dy = hook.y - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;

    // 缆绳
    ctx.save();
    ctx.shadowColor = C.cyan; ctx.shadowBlur = 10;
    ctx.strokeStyle = 'rgba(0,240,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hook.x, hook.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hook.x, hook.y); ctx.stroke();
    // 绳上数据脉冲
    const pulses = 3;
    for (let i = 0; i < pulses; i++) {
      const u = ((t * 0.85 + i / pulses) % 1);
      const px = ax + dx * u, py = ay + dy * u;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(px, py, 2.2, 0, 6.2832); ctx.fill();
    }
    ctx.restore();

    // 爪头
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(hook.x, hook.y);
    ctx.rotate(ang);
    ctx.shadowColor = C.cyan; ctx.shadowBlur = 16;
    // 爪尖套环
    ctx.strokeStyle = 'rgba(0,240,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, 6.2832); ctx.stroke();
    // 双爪
    const open = carried ? 2 : 9;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -5); ctx.lineTo(10, -open - 4); ctx.lineTo(20, -open + 2);
    ctx.moveTo(-2, 5); ctx.lineTo(10, open + 4); ctx.lineTo(20, open - 2);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // 中心能量**
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  /* ---------------- 病毒炸弹预警圈 ---------------- */
  function drawVirusWarning(ctx, t, alpha) {
    if (alpha <= 0.01) return;
    const ax = CFG.anchor.x, ay = CFG.anchor.y;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(255,59,92,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -t * 40;
    ctx.shadowColor = C.red; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.arc(ax, ay, CFG.virusTopRadius, 0, 6.2832); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,59,92,0.06)';
    ctx.beginPath(); ctx.arc(ax, ay, CFG.virusTopRadius, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  /* ---------------- 粒子系统 ---------------- */
  class Particles {
    constructor() { this.list = []; }
    burst(x, y, color, count, speed, opts) {
      const o = opts || {};
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = speed * (0.35 + Math.random() * 0.9);
        this.list.push({
          x, y,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: (o.life || 0.7) * (0.6 + Math.random() * 0.8),
          maxLife: o.life || 0.7,
          color: color,
          size: (o.size || 3) * (0.5 + Math.random()),
          grav: o.grav == null ? 180 : o.grav,
          drag: o.drag == null ? 0.96 : o.drag,
        });
      }
    }
    update(dt) {
      const l = this.list;
      for (let i = l.length - 1; i >= 0; i--) {
        const p = l[i];
        p.life -= dt;
        if (p.life <= 0) { l.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
    }
    draw(ctx) {
      ctx.save();
      for (const p of this.list) {
        const a = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 0.6, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }
    clear() { this.list.length = 0; }
  }

  /* ---------------- 飘字 ---------------- */
  class FloatTexts {
    constructor() { this.list = []; }
    add(x, y, text, color, size) {
      this.list.push({ x, y, text, color: color || C.cyan, size: size || 20, life: 1.05, max: 1.05, vy: -52 });
    }
    update(dt) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const f = this.list[i];
        f.life -= dt;
        if (f.life <= 0) { this.list.splice(i, 1); continue; }
        f.y += f.vy * dt; f.vy *= 0.94;
      }
    }
    draw(ctx) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const f of this.list) {
        const a = Math.min(1, f.life / f.max * 1.4);
        ctx.globalAlpha = a;
        ctx.font = `bold ${f.size}px "Segoe UI", system-ui, sans-serif`;
        ctx.shadowColor = f.color; ctx.shadowBlur = 12;
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }
    clear() { this.list.length = 0; }
  }

  return {
    C, hexA, rrect, poly,
    drawSky, drawGround, drawItem, drawHook, drawVirusWarning,
    Particles, FloatTexts,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { Entities };
