/* ============================================================
 * NEON MINER · 主程序（状态机 / 物理 / HUD / 商店 / 自动演示）
 * ============================================================ */
const Game = (() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const K = canvas.width / CFG.W;
  const $ = (id) => document.getElementById(id);

  /* ---------------- 状态 ---------------- */
  const state = {
    screen: 'title',
    paused: false,
    levelIndex: 0,
    layout: null,
    items: [],
    hook: { mode: 'swing', phase: 0, angle: 0, len: CFG.hookRestLen, x: 0, y: 0, dirX: 0, dirY: 1, carried: null },
    quota: 0,
    quotaReached: false,
    timeLeft: 0,
    earnings: 0,
    wallet: 0,
    runTotal: 0,
    collected: 0,
    emp: 1,
    upgrades: { winch: 0, stabilizer: 0, capacitor: 0, lucky: 0 },
    particles: new Entities.Particles(),
    floats: new Entities.FloatTexts(),
    shake: 0,
    flash: 0,
    t: 0,
    tickAcc: 0,
    lastResult: null,
    auto: false,
    autoWait: 1.0,
    maxLevel: 1,
    muted: false,
    best: null,
    runSeed: 0,
    shopSeedOverride: null,
    shop: { seed: 0, offers: [] },
  };

  const ui = {};
  const PANELS = ['panel-title', 'panel-clear', 'panel-shop', 'panel-pause', 'panel-gameover', 'panel-victory'];

  /* ---------------- 工具 ---------------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function fmt(n) { return '₵' + Math.floor(n); }

  function rankOf(ratio) { return ratio >= 1.5 ? 'S' : ratio >= 1.2 ? 'A' : 'B'; }

  function rollDatapack() {
    const table = state.upgrades.lucky > 0 ? DATAPACK_VALUES.lucky : DATAPACK_VALUES.base;
    const r = Math.random();
    let acc = 0;
    for (let i = 0; i < table.values.length; i++) {
      acc += table.weights[i];
      if (r <= acc) return table.values[i];
    }
    return table.values[table.values.length - 1];
  }

  /* ---------------- 存档 ---------------- */
  function loadBest() {
    try { return JSON.parse(localStorage.getItem(CFG.bestKey) || 'null'); } catch (e) { return null; }
  }
  function saveBest() {
    const cur = state.best || { total: 0, level: 0 };
    const rec = { total: Math.max(cur.total, state.runTotal), level: Math.max(cur.level, state.levelIndex + 1) };
    if (!state.best || rec.total > cur.total || rec.level > cur.level) {
      state.best = rec;
      try { localStorage.setItem(CFG.bestKey, JSON.stringify(rec)); } catch (e) {}
    }
    renderBest();
  }
  function renderBest() {
    const el = $('title-best');
    if (!el) return;
    const b = state.best;
    el.textContent = (b && (b.total > 0 || b.level > 0))
      ? '最佳纪录：' + fmt(b.total) + ' · 抵达 LV ' + String(b.level).padStart(2, '0')
      : '尚无纪录 · 第一批回收员数据待上传';
  }

  /* ---------------- 屏幕切换 ---------------- */
  function showPanel(id, on) {
    const el = $(id);
    if (el) el.classList.toggle('hidden', !on);
  }
  function showScreen(name) {
    state.screen = name;
    for (const p of PANELS) showPanel(p, false);
    $('hud').classList.toggle('hidden', !(name === 'playing' || name === 'paused'));
    $('stage').dataset.screen = name;
    if (name === 'title') showPanel('panel-title', true);
    if (name === 'levelclear') showPanel('panel-clear', true);
    if (name === 'shop') showPanel('panel-shop', true);
    if (name === 'gameover') showPanel('panel-gameover', true);
    if (name === 'victory') showPanel('panel-victory', true);
    if (name === 'paused') showPanel('panel-pause', true);
  }

  /* ---------------- 关卡装载 ---------------- */
  function buildItems(layout) {
    return layout.items.map((it, i) => ({
      id: i, type: it.type, def: ITEMS[it.type], x: it.x, y: it.y, r: it.r,
      seed: it.seed, rot: it.rot || 0, vx: it.vx || 0,
      minX: it.minX, maxX: it.maxX, alive: true,
    }));
  }

  function setBackdrop(levelIndex) {
    state.layout = Levels.generate(levelIndex);
    state.items = buildItems(state.layout);
  }

  function startLevel(i) {
    state.levelIndex = clamp(i, 0, LEVELS.length - 1);
    setBackdrop(state.levelIndex);
    const def = LEVELS[state.levelIndex];
    state.quota = def.quota;
    state.quotaReached = false;
    state.timeLeft = def.time + CFG.capacitorSeconds * state.upgrades.capacitor;
    state.earnings = 0;
    state.collected = 0;
    state.paused = false;
    state.tickAcc = 0;
    const h = state.hook;
    h.mode = 'swing'; h.carried = null; h.len = CFG.hookRestLen;
    state.particles.clear();
    state.floats.clear();
    showScreen('playing');
    updateHUD();
  }

  function resetRun() {
    state.wallet = 0;
    state.runTotal = 0;
    state.emp = 1;
    state.upgrades = { winch: 0, stabilizer: 0, capacitor: 0, lucky: 0 };
    state.levelIndex = 0;
    state.maxLevel = 1;
    state.runSeed = (Math.random() * 0x100000000) >>> 0;
    state.shop = { seed: 0, offers: [] };
  }

  function startRun() {
    resetRun();
    GameAudio.unlock();
    GameAudio.startBgm();
    startLevel(0);
  }

  /* ---------------- 钩爪 ---------------- */
  function swingRate() {
    return CFG.swingSpeed * Math.pow(CFG.stabilizerFactor, state.upgrades.stabilizer);
  }

  function shoot() {
    if (state.screen !== 'playing' || state.paused) return;
    const h = state.hook;
    if (h.mode !== 'swing') return;
    h.mode = 'extend';
    GameAudio.play('shoot');
  }

  function updateHook(dt) {
    const h = state.hook;
    const ax = CFG.anchor.x, ay = CFG.anchor.y;

    if (h.mode === 'swing') {
      h.phase += dt * swingRate();
      h.angle = CFG.swingAmp * Math.sin(h.phase);
      h.dirX = Math.sin(h.angle); h.dirY = Math.cos(h.angle);
      h.len = CFG.hookRestLen;
      h.x = ax + h.dirX * h.len; h.y = ay + h.dirY * h.len;
      return;
    }

    if (h.mode === 'extend') {
      h.len += CFG.hookExtendSpeed * dt;
      h.x = ax + h.dirX * h.len; h.y = ay + h.dirY * h.len;
      for (const it of state.items) {
        if (!it.alive) continue;
        if (Math.hypot(it.x - h.x, it.y - h.y) <= it.r + CFG.hookRadius) {
          h.carried = it;
          h.mode = 'retract';
          GameAudio.play('grab');
          state.particles.burst(h.x, h.y, it.def.color, 8, 150, { life: 0.35, size: 2.2 });
          return;
        }
      }
      if (h.len >= CFG.hookMaxLen || h.x <= CFG.hookMinX || h.x >= CFG.hookMaxX || h.y >= CFG.hookMaxY) {
        h.mode = 'retract';
        GameAudio.play('miss');
      }
      return;
    }

    // retract
    const sp = h.carried
      ? CFG.hookRetractBase * h.carried.def.pull * (1 + CFG.winchBonus * state.upgrades.winch)
      : CFG.hookEmptyRetract;
    h.len -= sp * dt;
    if (h.len <= CFG.hookRestLen) {
      h.len = CFG.hookRestLen;
      h.x = ax + h.dirX * h.len; h.y = ay + h.dirY * h.len;
      const item = h.carried;
      h.carried = null;
      h.mode = 'swing';
      if (item) collectItem(item);
      return;
    }
    h.x = ax + h.dirX * h.len; h.y = ay + h.dirY * h.len;
    if (h.carried) {
      h.carried.x = h.x + h.dirX * (h.carried.r * 0.35);
      h.carried.y = h.y + h.dirY * (h.carried.r * 0.35);
    }
  }

  /* ---------------- 爆炸 / 收成 ---------------- */
  function explode(x, y, radius, virus) {
    let destroyed = 0;
    for (const it of state.items) {
      if (!it.alive) continue;
      if (it === state.hook.carried) continue;
      if (Math.hypot(it.x - x, it.y - y) <= radius + it.r * 0.5) {
        it.alive = false; destroyed++;
        state.particles.burst(it.x, it.y, it.def.color, 12, 230, { life: 0.6, size: 3 });
      }
    }
    state.particles.burst(x, y, virus ? '#ff3b5c' : '#00f0ff', virus ? 64 : 28, virus ? 540 : 300, { life: virus ? 0.9 : 0.5, size: virus ? 4.2 : 3 });
    state.shake = Math.max(state.shake, virus ? 26 : 10);
    if (virus) state.flash = Math.max(state.flash, 0.7);
    GameAudio.play(virus ? 'explode' : 'emp');
    return destroyed;
  }

  function collectItem(it) {
    it.alive = false;
    const ax = CFG.anchor.x, ay = CFG.anchor.y;
    if (it.type === 'virus') {
      state.floats.add(ax, ay + 54, '病毒引爆！', '#ff3b5c', 22);
      explode(ax, ay, CFG.virusTopRadius, true);
      checkLevelDone();
      return;
    }
    let value = it.def.value;
    if (it.type === 'datapack') value = rollDatapack();
    state.earnings += value;
    state.wallet += value;
    state.runTotal += value;
    state.collected++;
    const big = value >= 250;
    state.floats.add(ax + (Math.random() * 90 - 45), ay + 58, '+₵' + value, big ? '#ffe14a' : '#00f0ff', big ? 27 : 20);
    state.particles.burst(ax, ay + 36, it.def.color, big ? 22 : 12, big ? 300 : 200, { life: 0.6, size: 3 });
    if (big) state.shake = Math.max(state.shake, 6);
    if (it.type === 'datapack') GameAudio.play('datapack');
    else if (value <= 15) GameAudio.play('junk');
    else GameAudio.play('collect', value);
    if (!state.quotaReached && state.earnings >= state.quota) {
      state.quotaReached = true;
      state.floats.add(ax, ay + 96, '配额达成 · ENTER 收工', '#39ff88', 20);
      GameAudio.play('buy');
    }
    updateHUD();
    checkLevelDone();
  }

  function tryEmp() {
    if (state.screen !== 'playing' || state.paused) return;
    const h = state.hook;
    if (h.mode !== 'retract' || !h.carried) return;
    if (state.emp <= 0) { GameAudio.play('deny'); state.floats.add(CFG.anchor.x, CFG.anchor.y + 70, 'EMP 已耗尽', '#ff3b5c', 18); return; }
    state.emp--;
    const item = h.carried;
    h.carried = null;
    item.alive = false;
    state.floats.add(item.x, item.y - 22, 'EMP 脉冲！', '#00f0ff', 22);
    explode(item.x, item.y, CFG.empRadius, false);
    updateHUD();
    checkLevelDone();
  }

  /* ---------------- 结束判定 ---------------- */
  function checkLevelDone() {
    if (state.screen !== 'playing') return;
    let remaining = 0;
    for (const it of state.items) if (it.alive) remaining++;
    if (remaining === 0) finishLevel();
  }

  function finishLevel() {
    if (state.screen !== 'playing') return;
    const earned = Math.floor(state.earnings);
    const quota = state.quota;
    const ratio = quota > 0 ? earned / quota : 0;
    const cleared = earned >= quota;
    state.lastResult = { earned, quota, ratio, rank: rankOf(ratio), timeLeft: state.timeLeft, cleared, level: state.levelIndex };
    if (cleared) {
      state.maxLevel = Math.max(state.maxLevel, state.levelIndex + 1);
      GameAudio.play('win');
      fillClearPanel();
      showScreen('levelclear');
    } else {
      GameAudio.play('lose');
      fillGameoverPanel();
      showScreen('gameover');
    }
    saveBest();
  }

  function fillClearPanel() {
    const r = state.lastResult;
    $('clear-title').textContent = 'LV ' + String(r.level + 1).padStart(2, '0') + ' · ' + LEVELS[r.level].name + ' 回收完成';
    $('clear-rank').textContent = r.rank;
    $('clear-rank').dataset.rank = r.rank;
    $('clear-earn').textContent = fmt(r.earned);
    $('clear-quota').textContent = fmt(r.quota);
    $('clear-time').textContent = Math.max(0, r.timeLeft).toFixed(1) + 's';
    $('clear-ratio').textContent = r.ratio.toFixed(2) + '×';
    $('clear-wallet').textContent = fmt(state.wallet);
    const last = r.level >= LEVELS.length - 1;
    $('btn-clear-next').textContent = last ? '查看最终结算 →' : '前往补给站 →';
  }

  function fillGameoverPanel() {
    $('go-earn').textContent = fmt(state.earnings);
    $('go-quota').textContent = fmt(state.quota);
    $('go-level').textContent = 'LV ' + String(state.levelIndex + 1).padStart(2, '0');
    $('go-total').textContent = fmt(state.runTotal);
  }

  function fillVictoryPanel() {
    $('vic-total').textContent = fmt(state.runTotal);
    $('vic-best').textContent = state.best ? fmt(state.best.total) : fmt(state.runTotal);
  }

  function afterClearNext() {
    if (state.screen !== 'levelclear') return;
    const r = state.lastResult;
    if (r.level >= LEVELS.length - 1) {
      GameAudio.play('victory');
      fillVictoryPanel();
      showScreen('victory');
    } else {
      openShop();
    }
  }

  function openShop() {
    rollShop();
    renderShop();
    showScreen('shop');
  }

  /* ---------------- 商店（每站随机到货 + 浮动价格） ---------------- */
  function shopDef(id) { return SHOP.find(s => s.id === id); }

  function upgradeLevel(id) {
    if (id === 'emp') return state.emp;
    return state.upgrades[id] || 0;
  }
  function upgradeMax(id) {
    const s = shopDef(id);
    return s.unit ? s.max : s.prices.length;
  }
  function offerOf(id) {
    return state.shop.offers.find(o => o.id === id) || null;
  }
  /* 当前可买价：不在本次到货里、或已售出 → null */
  function upgradeCost(id) {
    const o = offerOf(id);
    return !o || o.sold ? null : o.price;
  }

  /* 抽本店到货：种子 = runSeed + 关卡号（?shopseed= / ?screen=shop 可指定固定种子） */
  function rollShop() {
    const seed = state.shopSeedOverride != null
      ? (state.shopSeedOverride >>> 0)
      : ((state.runSeed + Math.imul(0x9e3779b9, state.levelIndex + 1)) >>> 0);
    const levels = { emp: state.emp, winch: state.upgrades.winch, stabilizer: state.upgrades.stabilizer, capacitor: state.upgrades.capacitor, lucky: state.upgrades.lucky };
    state.shop = { seed, offers: rollShopOffers(Levels.mulberry32(seed), { levels, wallet: state.wallet }) };
  }

  function renderShop() {
    $('shop-wallet').textContent = fmt(state.wallet);
    const grid = $('shop-grid');
    grid.innerHTML = state.shop.offers.map(o => {
      const s = shopDef(o.id);
      const lv = upgradeLevel(o.id);
      const max = upgradeMax(o.id);
      const sold = o.sold;
      const afford = !sold && state.wallet >= o.price;
      const cls = 'shop-card' + (sold ? ' sold' : afford ? ' afford' : '') + (o.hot ? ' surge' : '') + (!sold && o.mult < 1 ? ' deal' : '');
      const tag = o.tag ? '<span class="card-tag ' + (o.hot ? 'tag-hot' : 'tag-cold') + '">' + o.tag + ' ' + o.label + '</span>' : '';
      const was = o.mult !== 1 ? '<s class="card-was">' + fmt(o.base) + '</s>' : '';
      return '<button class="' + cls + '" data-buy="' + o.id + '"' + (sold ? ' disabled' : '') + '>' +
        '<div class="card-top"><span class="card-icon">' + s.icon + '</span>' +
        '<span class="card-name">' + s.name + '</span>' +
        '<span class="card-lv">Lv ' + lv + '/' + max + '</span></div>' +
        '<p class="card-desc">' + s.desc + '</p>' +
        '<div class="card-price-row">' + tag +
        '<span class="card-nums">' + was +
        '<span class="card-price">' + (sold ? '已售出' : fmt(o.price)) + '</span></span></div>' +
        '</button>';
    }).join('') || '<div class="shop-empty">本次到货已被扫空 · 下一站再见</div>';
    $('shop-level').textContent = 'LV ' + String(state.levelIndex + 1).padStart(2, '0') + ' 完成 → 下一站 LV ' + String(Math.min(LEVELS.length, state.levelIndex + 2)).padStart(2, '0');
  }

  function buyUpgrade(id) {
    const o = offerOf(id);
    if (!o || o.sold) { GameAudio.play('deny'); return false; }
    if (state.wallet < o.price) { GameAudio.play('deny'); return false; }
    state.wallet -= o.price;
    o.sold = true;
    if (id === 'emp') state.emp++;
    else state.upgrades[id] = (state.upgrades[id] || 0) + 1;
    GameAudio.play('buy');
    renderShop();
    updateHUD();
    return true;
  }

  function afterShopNext() {
    if (state.screen !== 'shop') return;
    startLevel(state.levelIndex + 1);
  }

  /* ---------------- HUD ---------------- */
  function updateHUD() {
    const lv = LEVELS[state.levelIndex];
    $('hud-level-no').textContent = 'LV ' + String(state.levelIndex + 1).padStart(2, '0');
    $('hud-level-name').textContent = lv.name;
    $('hud-quota-text').textContent = fmt(state.earnings) + ' / ' + fmt(state.quota);
    const qp = state.quota > 0 ? clamp(state.earnings / state.quota, 0, 1) : 0;
    $('hud-quota-fill').style.width = (qp * 100).toFixed(1) + '%';
    $('hud-quota-wrap').classList.toggle('done', qp >= 1);
    const tl = Math.max(0, state.timeLeft);
    $('hud-time-text').textContent = tl.toFixed(1) + 's';
    $('hud-time-wrap').classList.toggle('low', tl <= 10);
    $('hud-wallet-text').textContent = fmt(state.wallet);
    $('hud-emp-text').textContent = '×' + state.emp;
    $('hud-hint').classList.toggle('hidden', !state.quotaReached);
  }

  /* ---------------- 无人机 / 计时 ---------------- */
  function updateDrones(dt) {
    for (const it of state.items) {
      if (!it.alive || it.type !== 'drone' || it === state.hook.carried) continue;
      it.x += it.vx * dt;
      if (it.x <= it.minX) { it.x = it.minX; it.vx = Math.abs(it.vx); }
      if (it.x >= it.maxX) { it.x = it.maxX; it.vx = -Math.abs(it.vx); }
    }
  }

  function updateTimer(dt) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 10 && state.timeLeft > 0) {
      state.tickAcc += dt;
      if (state.tickAcc >= 1) { state.tickAcc -= 1; GameAudio.play('tick'); }
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      finishLevel();
      return false;
    }
    return true;
  }

  /* ---------------- 自动演示 AI ---------------- */
  function autoPickTarget() {
    const h = state.hook;
    let best = null, bestScore = -Infinity;
    for (const it of state.items) {
      if (!it.alive) continue;
      const dx = it.x - CFG.anchor.x, dy = it.y - CFG.anchor.y;
      const ang = Math.atan2(dx, dy);
      if (Math.abs(ang) > CFG.swingAmp - 0.03) continue;
      const dist = Math.hypot(dx, dy);
      let val = it.def.value;
      if (it.type === 'datapack') val = 300;
      if (it.type === 'virus') val = -600;
      if (it.type === 'scrap') val = 4;
      const score = val / (dist * 0.7 + 160);
      if (score > bestScore) { bestScore = score; best = { it, ang }; }
    }
    return best;
  }

  function updateAutoPlay(dt) {
    const h = state.hook;
    if (h.mode === 'swing') {
      const t = autoPickTarget();
      if (t) {
        const cur = CFG.swingAmp * Math.sin(h.phase);
        if (Math.abs(cur - t.ang) < 0.055) shoot();
      }
    } else if (h.mode === 'extend') {
      // 什么也不做
    } else if (h.mode === 'retract' && h.carried && h.carried.type === 'virus' && state.emp > 0) {
      tryEmp();
    }
    if (state.quotaReached && h.mode === 'swing') finishLevel();
  }

  function autoTryBuy() {
    for (const o of state.shop.offers) {
      if (o.sold) continue;
      if (state.wallet >= o.price) return buyUpgrade(o.id);
    }
    return false;
  }

  function updateAutoScreens(dt) {
    state.autoWait -= dt;
    if (state.autoWait > 0) return;
    state.autoWait = 0.7;
    if (state.screen === 'title') startRun();
    else if (state.screen === 'levelclear') afterClearNext();
    else if (state.screen === 'shop') { if (autoTryBuy() !== true) afterShopNext(); state.autoWait = 0.25; }
    else if (state.screen === 'gameover') { state.autoWait = 0.7; startRun(); }
    else if (state.screen === 'victory') { state.autoWait = 5; }
  }

  /* ---------------- 每帧更新 ---------------- */
  function update(dt) {
    state.t += dt;

    if (state.screen === 'playing' && !state.paused) {
      updateDrones(dt);
      if (updateTimer(dt)) {
        updateHook(dt);
        if (state.screen === 'playing') {
          if (state.auto) updateAutoPlay(dt);
        }
      }
      if (state.screen === 'playing') updateHUD();
    } else if (state.screen === 'title') {
      const h = state.hook;
      h.phase += dt * CFG.swingSpeed * 0.75;
      h.angle = CFG.swingAmp * Math.sin(h.phase);
      h.dirX = Math.sin(h.angle); h.dirY = Math.cos(h.angle);
      h.len = CFG.hookRestLen;
      h.x = CFG.anchor.x + h.dirX * h.len;
      h.y = CFG.anchor.y + h.dirY * h.len;
    }

    if (state.auto) updateAutoScreens(dt);

    state.particles.update(dt);
    state.floats.update(dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 42);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.4);
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.clearRect(0, 0, CFG.W, CFG.H);
    ctx.save();
    if (state.shake > 0.2) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);

    Entities.drawSky(ctx, state.t);
    Entities.drawGround(ctx, state.layout, state.t);

    const carried = state.hook.carried;
    for (const it of state.items) {
      if (!it.alive || it === carried) continue;
      Entities.drawItem(ctx, it, state.t);
    }

    if (carried && carried.type === 'virus') {
      Entities.drawVirusWarning(ctx, state.t, 0.55 + 0.4 * Math.abs(Math.sin(state.t * 6)));
    }

    Entities.drawHook(ctx, state.hook, state.t, carried);
    if (carried) Entities.drawItem(ctx, carried, state.t);

    state.particles.draw(ctx);
    state.floats.draw(ctx);

    if (state.flash > 0.01) {
      ctx.fillStyle = `rgba(255,60,90,${(state.flash * 0.32).toFixed(3)})`;
      ctx.fillRect(0, 0, CFG.W, CFG.H);
    }

    ctx.restore();
  }

  /* ---------------- 输入 ---------------- */
  function togglePause() {
    if (state.screen !== 'playing' && state.screen !== 'paused') return;
    if (state.screen === 'playing') {
      state.paused = true;
      showScreen('paused');
    } else {
      state.paused = false;
      showScreen('playing');
    }
    GameAudio.play('click');
  }

  function toggleMute() {
    state.muted = !state.muted;
    GameAudio.setMuted(state.muted);
    try { localStorage.setItem(CFG.muteKey, state.muted ? '1' : '0'); } catch (e) {}
    $('btn-mute-title').textContent = state.muted ? '音效：关' : '音效：开';
    $('btn-mute-pause').textContent = state.muted ? '音效：关' : '音效：开';
  }

  function bindInput() {
    const stage = $('stage');
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    stage.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || e.target.closest('.panel')) return;
      if (e.button === 0) shoot();
      else if (e.button === 2) tryEmp();
    });
    stage.addEventListener('touchstart', (e) => {
      if (e.target.closest('button') || e.target.closest('.panel')) return;
      shoot();
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key;
      if (k === ' ' || k === 'ArrowDown' || k === 'Spacebar') {
        e.preventDefault();
        if (state.screen === 'title') startRun();
        else shoot();
        return;
      }
      if (k === 'e' || k === 'E') { tryEmp(); return; }
      if (k === 'Escape' || k === 'p' || k === 'P') { togglePause(); return; }
      if (k === 'm' || k === 'M') { toggleMute(); return; }
      if (k === 'Enter') {
        if (state.screen === 'title') startRun();
        else if (state.screen === 'playing' && state.quotaReached) finishLevel();
        else if (state.screen === 'levelclear') afterClearNext();
        else if (state.screen === 'shop') afterShopNext();
        else if (state.screen === 'gameover') startRun();
        return;
      }
    });

    $('btn-start').addEventListener('click', () => { GameAudio.unlock(); startRun(); });
    $('btn-clear-next').addEventListener('click', () => { GameAudio.play('click'); afterClearNext(); });
    $('btn-shop-next').addEventListener('click', () => { GameAudio.play('click'); afterShopNext(); });
    $('btn-pause-resume').addEventListener('click', togglePause);
    $('btn-pause-restart').addEventListener('click', () => { state.paused = false; startRun(); });
    $('btn-mute-pause').addEventListener('click', toggleMute);
    $('btn-mute-title').addEventListener('click', toggleMute);
    $('btn-go-restart').addEventListener('click', () => { GameAudio.play('click'); startRun(); });
    $('btn-vic-restart').addEventListener('click', () => { GameAudio.play('click'); startRun(); });
    $('shop-grid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-buy]');
      if (!card || card.disabled) return;
      buyUpgrade(card.dataset.buy);
    });
  }

  /* ---------------- 舞台缩放 ---------------- */
  function fitStage() {
    const stage = $('stage');
    const s = Math.min(window.innerWidth / CFG.W, window.innerHeight / CFG.H);
    stage.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }

  /* ---------------- 调试参数 ---------------- */
  function applyParams() {
    const params = new URLSearchParams(location.search);
    state.auto = params.get('auto') === '1';
    const ss = params.get('shopseed');
    if (ss != null && ss !== '' && isFinite(+ss)) state.shopSeedOverride = (+ss) >>> 0;
    const want = params.get('screen');
    if (!want || want === 'title') return;

    if (want === 'play') {
      resetRun();
      state.wallet = 0;
      startLevel(0);
      // 预先演一点进度，方便截图观察
      state.earnings = 240; state.wallet = 240; state.runTotal = 240; state.timeLeft = 41.5;
      const h = state.hook;
      h.mode = 'retract';
      h.phase = 0.62; h.angle = CFG.swingAmp * Math.sin(0.62);
      h.dirX = Math.sin(h.angle); h.dirY = Math.cos(h.angle);
      const pickItem = state.items.find(it => it.type === 'crystal') || state.items[0];
      if (pickItem) {
        pickItem.x = CFG.anchor.x + h.dirX * 300; pickItem.y = CFG.anchor.y + h.dirY * 300;
        h.carried = pickItem; h.len = 300;
        h.x = CFG.anchor.x + h.dirX * h.len; h.y = CFG.anchor.y + h.dirY * h.len;
        pickItem.x = h.x + h.dirX * pickItem.r * 0.35; pickItem.y = h.y + h.dirY * pickItem.r * 0.35;
      }
      updateHUD();
      return;
    }
    if (want === 'shop') {
      resetRun();
      if (state.shopSeedOverride == null) state.shopSeedOverride = 20261224;
      state.wallet = 1640; state.runTotal = 1640; state.levelIndex = 2;
      state.upgrades.winch = 1; state.emp = 2;
      state.quota = 750; state.earnings = 750;
      setBackdrop(2);
      openShop();
      return;
    }
    if (want === 'result') {
      resetRun();
      state.levelIndex = 3; state.wallet = 2380; state.runTotal = 2380;
      setBackdrop(3);
      state.lastResult = { earned: 1180, quota: 950, ratio: 1180 / 950, rank: rankOf(1180 / 950), timeLeft: 12.4, cleared: true, level: 3 };
      fillClearPanel();
      showScreen('levelclear');
      return;
    }
    if (want === 'gameover') {
      resetRun();
      state.levelIndex = 4; state.wallet = 1150; state.runTotal = 1150;
      setBackdrop(4);
      state.quota = 1100; state.earnings = 720;
      fillGameoverPanel();
      showScreen('gameover');
      return;
    }
    if (want === 'victory') {
      resetRun();
      state.runTotal = 18460; state.wallet = 18460; state.levelIndex = 11;
      setBackdrop(11);
      fillVictoryPanel();
      showScreen('victory');
      return;
    }
  }

  /* ---------------- 初始化 ---------------- */
  function initUI() {
    const ids = ['hud', 'hud-level-no', 'hud-level-name', 'hud-quota-text', 'hud-quota-fill', 'hud-quota-wrap',
      'hud-time-text', 'hud-time-wrap', 'hud-wallet-text', 'hud-emp-text', 'hud-hint',
      'title-best', 'btn-start', 'btn-mute-title', 'btn-clear-next', 'btn-shop-next', 'btn-pause-resume',
      'btn-pause-restart', 'btn-mute-pause', 'btn-go-restart', 'btn-vic-restart', 'shop-grid', 'shop-wallet',
      'shop-level', 'clear-title', 'clear-rank', 'clear-earn', 'clear-quota', 'clear-time', 'clear-ratio',
      'clear-wallet', 'go-earn', 'go-quota', 'go-level', 'go-total', 'vic-total', 'vic-best'];
    for (const id of ids) ui[id] = $(id);
  }

  let last = 0;
  function frame(ts) {
    if (!last) last = ts;
    let dt = (ts - last) / 1000;
    last = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function init() {
    initUI();
    state.best = loadBest();
    try { state.muted = localStorage.getItem(CFG.muteKey) === '1'; } catch (e) { state.muted = false; }
    GameAudio.setMuted(state.muted);
    $('btn-mute-title').textContent = state.muted ? '音效：关' : '音效：开';
    $('btn-mute-pause').textContent = state.muted ? '音效：关' : '音效：开';
    renderBest();
    setBackdrop(0);
    state.hook.x = CFG.anchor.x; state.hook.y = CFG.anchor.y + CFG.hookRestLen;
    bindInput();
    window.addEventListener('resize', fitStage);
    fitStage();
    showScreen('title');
    applyParams();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 调试用：暴露内部状态 */
  window.NeonMiner = { state, startRun, startLevel, shoot, tryEmp, finishLevel, afterClearNext, afterShopNext, buyUpgrade, openShop, upgradeCost, togglePause };

  return { state };
})();
