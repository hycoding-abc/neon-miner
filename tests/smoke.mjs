// 冒烟测试：零依赖，在 Node 里用极简 DOM 垫片跑真实的 game.js
// 运行：node tests/smoke.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SCRIPTS = ['js/config.js', 'js/audio.js', 'js/levels.js', 'js/entities.js', 'js/game.js'];

let checks = 0;
const fails = [];
function ok(cond, msg) {
  checks++;
  if (!cond) fails.push(msg);
}

/* ---- 极简 Canvas 2D 上下文垫片（只记录调用，不真正绘制） ---- */
function makeCtx() {
  const gradient = { addColorStop() {} };
  const stats = { calls: 0 };
  const target = {
    canvas: { width: 1920, height: 1080 },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({}),
    measureText: (t) => ({ width: String(t).length * 8 }),
  };
  const proxy = new Proxy(target, {
    get(t, p) {
      if (p in t) return t[p];
      return (..._a) => { stats.calls++; return undefined; };
    },
    set(t, p, v) { t[p] = v; return true; },
  });
  return { ctx: proxy, stats };
}

function makeEl(id, classes) {
  const cls = new Set(classes || []);
  const listeners = {};
  return {
    id, textContent: '', innerHTML: '', disabled: false, dataset: {}, style: {},
    classList: {
      add: (c) => cls.add(c),
      remove: (c) => cls.delete(c),
      toggle: (c, on) => { if (on === undefined) { cls.has(c) ? cls.delete(c) : cls.add(c); } else if (on) cls.add(c); else cls.delete(c); },
      contains: (c) => cls.has(c),
    },
    addEventListener: (type, fn) => { (listeners[type] || (listeners[type] = [])).push(fn); },
    closest: () => null,
    _cls: cls, _l: listeners,
  };
}

/* ---- 启动一个独立的游戏实例 ---- */
function boot(query = '') {
  const els = new Map();
  const tagRe = /<(\w+)([^>]*?)\/?>/g;
  let m;
  while ((m = tagRe.exec(HTML))) {
    const attrs = m[2];
    const idm = /\bid="([^"]+)"/.exec(attrs);
    if (!idm) continue;
    const clsm = /\bclass="([^"]*)"/.exec(attrs);
    els.set(idm[1], makeEl(idm[1], clsm ? clsm[1].split(/\s+/).filter(Boolean) : []));
  }
  const { ctx, stats } = makeCtx();
  const canvasEl = els.get('game');
  canvasEl.width = 1920; canvasEl.height = 1080;
  canvasEl.getContext = () => ctx;

  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const winListeners = {};
  let pending = null;
  const document = {
    readyState: 'complete',
    getElementById: (id) => els.get(id) || makeEl(id, []),
    addEventListener: () => {},
    body: makeEl('body', []),
  };
  const win = {
    innerWidth: 1440, innerHeight: 900,
    addEventListener: (t, fn) => { (winListeners[t] || (winListeners[t] = [])).push(fn); },
    removeEventListener: () => {},
    location: { search: query },
    localStorage,
  };
  const sandbox = {
    console, Math, JSON, Date, Array, Object, String, Number, Boolean, Map, Set, Error,
    URLSearchParams,
    document, window: win, location: win.location, localStorage,
    requestAnimationFrame: (fn) => { pending = fn; return 1; },
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    innerWidth: 1440, innerHeight: 900,
  };
  sandbox.globalThis = sandbox;
  const ctxVm = vm.createContext(sandbox);
  for (const s of SCRIPTS) vm.runInContext(fs.readFileSync(path.join(ROOT, s), 'utf8'), ctxVm, { filename: s });

  const api = {
    els, store, ctxVm,
    get G() { return ctxVm.window.NeonMiner; },
    get state() { return ctxVm.window.NeonMiner.state; },
    step(ms) { const fn = pending; pending = null; if (!fn) throw new Error('no pending frame'); fn(ms); },
    clock: 0,
    run(frames, dtMs = 1000 / 60) { for (let i = 0; i < frames; i++) { this.clock += dtMs; this.step(this.clock); } return this.clock; },
    key(k) { for (const fn of (winListeners.keydown || [])) fn({ key: k, preventDefault() {}, repeat: false }); },
    click(id) { const el = els.get(id); const fns = el._l.click || []; for (const fn of fns) fn({ target: { closest: () => null } }); },
    visible(id) { const e = els.get(id); return !!e && !e._cls.has('hidden'); },
    text(id) { return els.get(id).textContent; },
    drawCalls() { return stats.calls; },
  };
  return api;
}

/* ================= 场景 1：标题 → 开始 → 发射 → 暂停 → 静音 ================= */
{
  const g = boot('');
  ok(g.state.screen === 'title', '初始应为 title 画面，实际 ' + g.state.screen);
  ok(g.visible('panel-title'), '标题面板应可见');
  ok(!g.visible('hud'), '标题画面不应显示 HUD');

  g.run(10);
  ok(g.state.hook.mode === 'swing', '标题画面钩爪应处于摆动状态');
  ok(g.drawCalls() > 200, '标题画面应产生绘制调用，实际 ' + g.drawCalls());

  g.click('btn-start');
  ok(g.state.screen === 'playing', '点击开始后应进入 playing，实际 ' + g.state.screen);
  ok(g.visible('hud'), 'playing 应显示 HUD');
  ok(g.state.hook.mode === 'swing' && g.state.hook.carried === null, '开局钩爪应空手摆动');

  g.key(' ');
  ok(g.state.hook.mode === 'extend', '空格应发射钩爪，实际 ' + g.state.hook.mode);
  const before = g.state.hook.len;
  g.run(5);
  ok(g.state.hook.len > before, '发射后缆绳应伸长');

  // 一路跑到钩爪回到摆动（不管有没有抓到东西）
  let guard = 0;
  while (g.state.hook.mode !== 'swing' && guard < 1000) { g.run(1); guard++; }
  ok(g.state.hook.mode === 'swing', '钩爪应能回到摆动状态');
  ok(guard < 1000, '钩爪循环耗时异常');

  g.key('Escape');
  ok(g.state.screen === 'paused' && g.visible('panel-pause'), 'Esc 应进入暂停覆盖层');
  ok(g.visible('hud'), '暂停时 HUD 仍可见');
  g.key('Escape');
  ok(g.state.screen === 'playing' && !g.visible('panel-pause'), '再按 Esc 应恢复');

  ok(!g.store.has('neon-miner-muted-v1'), '初始不应写入静音键');
  g.key('m');
  ok(g.store.get('neon-miner-muted-v1') === '1', 'M 应静音并持久化');
  g.key('m');
  ok(g.store.get('neon-miner-muted-v1') === '0', '再按 M 应取消静音');

  // 右键 / E 在摆动时不应报错也不应改动状态
  g.key('e');
  ok(g.state.emp === 1, '摆动时按 E 不应消耗 EMP');
}

/* ================= 场景 2：?screen= 调试参数 ================= */
{
  const play = boot('?screen=play');
  ok(play.state.screen === 'playing', '?screen=play 应直接进入游戏');
  ok(play.state.hook.carried !== null, '?screen=play 应预置一个被拖回的物品');
  ok(play.text('hud-quota-text').includes('₵'), '?screen=play 应刷新 HUD 配额文本');
  ok(play.text('hud-level-no') === 'LV 01', '?screen=play 关卡号应为 LV 01');

  const shop = boot('?screen=shop');
  ok(shop.state.screen === 'shop' && shop.visible('panel-shop'), '?screen=shop 应显示商店');
  const offers = shop.state.shop.offers;
  const shopHtml = shop.els.get('shop-grid').innerHTML;
  ok(shopHtml.split('data-buy').length - 1 === offers.length, '商店渲染的卡片数应等于本次到货数（' + offers.length + '）');
  ok(offers.length >= 1 && offers.length <= 4, '到货应为 1~4 件，实际 ' + offers.length);
  ok(offers.every(o => o.sold === false), '新到货应全部未售出');
  ok(offers.some(o => o.mult < 1), '?screen=shop 固定种子的到货应至少有一张折扣卡');
  ok(shop.state.shop.seed === 20261224, '?screen=shop 默认固定种子应为 20261224，实际 ' + shop.state.shop.seed);
  ok(shopHtml.includes('绞盘超频'), '商店卡片应包含升级项名称');
  ok(offers.every(o => shopHtml.includes('₵' + o.price)), '每张卡都应显示本次到货价');
  const disc = offers.find(o => o.mult < 1);
  ok(shopHtml.includes('card-was') && shopHtml.includes('₵' + disc.base), '折扣卡应显示划线原价');
  ok(shopHtml.includes('card-tag') && shopHtml.includes(disc.tag), '折扣卡应显示价格标签');
  ok(offers.some(o => o.id === 'winch' && o.price < 640), '固定种子下绞盘特价应低于原价 640');
  ok(shop.state.upgrades.winch === 1, '?screen=shop 预置绞盘超频 Lv1');

  // 每张卡每次到货限购 1 次，扣本次到货价
  const wallet0 = shop.state.wallet;
  const winOffer = offers.find(o => o.id === 'winch');
  ok(shop.G.upgradeCost('winch') === winOffer.price, 'upgradeCost 应返回本次到货价');
  ok(shop.G.buyUpgrade('winch') === true, '钱包充足时应能购买绞盘超频');
  ok(shop.state.wallet === wallet0 - winOffer.price, '购买应扣除到货价 ' + winOffer.price + '，实际扣了 ' + (wallet0 - shop.state.wallet));
  ok(shop.state.upgrades.winch === 2, '绞盘超频应升到 Lv2');
  ok(winOffer.sold === true && shop.G.upgradeCost('winch') === null, '买过的卡片应变为已售出且不可再买');
  ok(shop.els.get('shop-grid').innerHTML.includes('已售出'), '已售出卡片应显示“已售出”');
  ok(shop.G.buyUpgrade('winch') === false && shop.state.wallet === wallet0 - winOffer.price, '同一张卡不能买第二次，也不应再扣款');
  ok(shop.state.upgrades.winch === 2, '重复购买失败不应改变等级');

  // 余额不足
  shop.state.wallet = 100;
  const capOffer = offers.find(o => o.id === 'capacitor');
  const snap = JSON.stringify(shop.state.upgrades) + '|' + shop.state.emp;
  ok(shop.G.buyUpgrade('capacitor') === false, '余额不足时购买应失败');
  ok(shop.state.wallet === 100 && (JSON.stringify(shop.state.upgrades) + '|' + shop.state.emp) === snap, '购买失败不应扣款或升级');
  ok(capOffer.sold === false, '购买失败不应把卡片标成已售出');

  // EMP：到货价购买 + 上限 3
  shop.state.wallet = 1000; shop.state.emp = 2;
  const empOffer = offers.find(o => o.id === 'emp');
  ok(!!empOffer && shop.G.buyUpgrade('emp') === true && shop.state.emp === 3, 'EMP 应可买到 3 枚');
  ok(shop.state.wallet === 1000 - empOffer.price, 'EMP 应扣除到货价 ' + empOffer.price);
  ok(shop.G.buyUpgrade('emp') === false && shop.state.emp === 3, '同一张 EMP 到货不能买第二次');

  // 满级剔除：EMP 已满 3、绞盘已满 2，再开一次店不应再出现它们
  shop.G.openShop();
  const offers2 = shop.state.shop.offers;
  ok(offers2.length >= 1 && offers2.every(o => o.id !== 'emp' && o.id !== 'winch'), '满级项目应被剔除，不再出现在到货里：' + offers2.map(o => o.id).join(','));
  ok(offers2.every(o => !o.sold), '重新到货应刷新为未售出');
  ok(offers2.every(o => o.lv === (o.id === 'emp' ? shop.state.emp : shop.state.upgrades[o.id])), '到货等级应取当前等级');

  // 种子：runSeed + 关卡号，下一站重抽
  shop.state.shopSeedOverride = null; shop.state.runSeed = 12345;
  shop.G.openShop();
  ok(shop.state.shop.seed === ((12345 + Math.imul(0x9e3779b9, shop.state.levelIndex + 1)) >>> 0), '种子应为 (runSeed + 0x9E3779B9×(关卡+1)) 取 32 位，实际 ' + shop.state.shop.seed);

  shop.G.afterShopNext();
  ok(shop.state.screen === 'playing', '商店“下一关”应进入 playing');
  ok(shop.state.levelIndex === 3, '?screen=shop 预置 lv3 → 下一关应到 lv4，实际 ' + (shop.state.levelIndex + 1));
  ok(shop.text('hud-level-no') === 'LV 04', 'HUD 应刷新到 LV 04');

  const res = boot('?screen=result');
  ok(res.state.screen === 'levelclear' && res.visible('panel-clear'), '?screen=result 应显示结算');
  ok(['S', 'A', 'B'].includes(res.text('clear-rank')), '评级应为 S/A/B，实际 ' + res.text('clear-rank'));
  ok(res.text('clear-rank') === 'A', '1.24× 应评为 A，实际 ' + res.text('clear-rank'));
  ok(res.text('clear-earn') === '₵1180', '结算收入文本应为 ₵1180，实际 ' + res.text('clear-earn'));
  res.G.afterClearNext();
  ok(res.state.screen === 'shop', '非最终关结算后应进入商店，实际 ' + res.state.screen);

  const go = boot('?screen=gameover');
  ok(go.state.screen === 'gameover' && go.visible('panel-gameover'), '?screen=gameover 应显示失败面板');
  ok(go.text('go-earn') === '₵720' && go.text('go-quota') === '₵1100', '失败面板应显示本关收入/配额');
  go.G.state.auto = false;
  go.click('btn-go-restart');
  ok(go.state.screen === 'playing' && go.state.levelIndex === 0, '重新下井应回到 LV 01');
  ok(go.state.earnings === 0 && go.state.wallet === 0, '重开应清空本关收入与钱包');
  ok(go.state.upgrades.winch === 0 && go.state.emp === 1, '重开应重置升级与 EMP');

  const vic = boot('?screen=victory');
  ok(vic.state.screen === 'victory' && vic.visible('panel-victory'), '?screen=victory 应显示通关面板');
  ok(vic.text('vic-total') === '₵18460', '通关面板应显示总收入');
}

/* ================= 场景 2b：?shopseed= 指定到货种子 ================= */
{
  const sd = boot('?shopseed=777');
  ok(sd.state.shopSeedOverride === 777, '?shopseed=777 应写入 state.shopSeedOverride，实际 ' + sd.state.shopSeedOverride);
  const a = boot('?screen=shop&shopseed=777');
  ok(a.state.shop.seed === 777, '?screen=shop&shopseed=777 的到货种子应为 777');
  ok(a.state.shop.offers.length === 3, '?shopseed=777 到货应为 3 件，实际 ' + a.state.shop.offers.length);
  ok(a.state.shop.offers.some(o => o.id === 'stabilizer' && o.price === 195 && o.tag === '特价'), '?shopseed=777 应给出特价 195 的磁力稳定器');
  const b = boot('?screen=shop&shopseed=777');
  ok(JSON.stringify(a.state.shop.offers) === JSON.stringify(b.state.shop.offers), '同一种子两次进店到货完全一致');
  const c = boot('?screen=shop&shopseed=778');
  ok(c.state.shop.seed === 778 && JSON.stringify(c.state.shop.offers) !== JSON.stringify(a.state.shop.offers), '换种子应得到不同到货');
}

/* ================= 场景 3：第 12 关达标 → 通关 ================= */
{
  const g = boot('?screen=result');
  g.state.levelIndex = 11;
  g.state.lastResult = { earned: 2800, quota: 2600, ratio: 2800 / 2600, rank: 'B', timeLeft: 3.2, cleared: true, level: 11 };
  g.G.afterClearNext();
  ok(g.state.screen === 'victory', '第 12 关达标后应进入 victory，实际 ' + g.state.screen);
  ok(g.visible('panel-victory'), '通关面板应可见');
}

/* ================= 场景 4：自动演示 AI 连打多关 ================= */
{
  const g = boot('?auto=1');
  ok(g.state.auto === true, '?auto=1 应开启自动演示');
  const seen = new Set([g.state.screen]);
  let t = 0;
  for (let i = 0; i < 2400; i++) { t += 1000 / 30; g.step(t); seen.add(g.state.screen); if (g.state.screen === 'victory') break; }
  ok(seen.has('playing'), '自动演示应进入 playing');
  ok(seen.has('levelclear'), '自动演示应能达成配额进入结算，已见画面：' + [...seen].join(','));
  ok(seen.has('shop'), '自动演示应进入商店');
  ok(g.state.levelIndex >= 2, '自动演示 80s 内应通过至少 2 关，实际到 LV ' + (g.state.levelIndex + 1));
  ok(g.state.wallet > 0 && g.state.runTotal > 0, '自动演示应产生收入');
  ok(g.state.upgrades.winch + g.state.upgrades.stabilizer + g.state.upgrades.capacitor + g.state.upgrades.lucky > 0, '自动演示应在商店买到升级');
  const best = JSON.parse(g.store.get('neon-miner-best-v1') || 'null');
  ok(best && best.level >= 2 && best.total > 0, '应写入最佳纪录到 localStorage');
  ok(g.state.emp <= 3, 'EMP 携带上限应为 3，实际 ' + g.state.emp);
  ok(g.state.quota === g.state.layout.def.quota, '配额应来自关卡定义');
}

/* ================= 场景 5：SOAK=1 时自动演示打通 12 关 ================= */
if (process.env.SOAK === '1') {
  const g = boot('?auto=1');
  const seen = new Set([g.state.screen]);
  let t = 0;
  for (let i = 0; i < 60000; i++) {
    t += 1000 / 30; g.step(t); seen.add(g.state.screen);
    if (g.state.screen === 'victory') break;
  }
  ok(seen.has('victory'), 'SOAK：自动演示应能打通全部 12 关，停在 ' + g.state.screen + ' LV ' + (g.state.levelIndex + 1));
  ok(g.state.levelIndex === 11, 'SOAK：应到达第 12 关，实际 LV ' + (g.state.levelIndex + 1));
  ok(g.state.best && g.state.best.level === 12, 'SOAK：最佳纪录应记为 12 关');
  ok(g.state.wallet > 0 && g.state.runTotal > 0, 'SOAK：全程应有收入');
  ok(g.state.emp <= 3, 'SOAK：EMP 不应超过 3 枚，实际 ' + g.state.emp);
}

/* ================= 汇总 ================= */
if (fails.length) {
  console.error('✘ 冒烟测试失败 ' + fails.length + ' / ' + checks + ' 项：');
  for (const f of fails) console.error('  - ' + f);
  process.exit(1);
}
console.log('✔ 冒烟测试全部 ' + checks + ' 项检查通过');
