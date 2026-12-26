/* NEON MINER · 纯逻辑自检：node tests/check.mjs */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { CFG, ITEMS, LEVELS, SHOP, DATAPACK_VALUES, SHOP_ROLL, shopMaxOf, shopBasePrice, shopRoundPrice, shopPctLabel, rollShopOffers } = require('../js/config.js');
const { Levels } = require('../js/levels.js');

let pass = 0;
function ok(cond, msg) { if (!cond) throw new Error('FAIL: ' + msg); pass++; }

// ---- 关卡表结构 ----
ok(LEVELS.length === 12, '应有 12 关');
ok(new Set(LEVELS.map(l => l.seed)).size === LEVELS.length, '种子唯一');

LEVELS.forEach((lv, i) => {
  const layout = Levels.generate(i);
  const total = Levels.totalValue(lv.pool);
  const ratio = lv.quota / total;
  ok(lv.quota <= total * 0.62, `L${i + 1} 配额 ${lv.quota} 应 ≤ 可得分总量 ${total} 的 62%（当前 ${(ratio * 100).toFixed(1)}%）`);
  ok(lv.quota >= total * 0.35, `L${i + 1} 配额不应过低（当前 ${(ratio * 100).toFixed(1)}%）`);
  ok(lv.time >= 40 && lv.time <= 90, `L${i + 1} 时间 ${lv.time} 合理`);
  ok(lv.name && lv.name.length > 0, `L${i + 1} 有名字`);

  const wantCount = Object.values(lv.pool).reduce((a, b) => a + b, 0);
  ok(layout.items.length === wantCount, `L${i + 1} 物品数量 ${layout.items.length} != ${wantCount}`);
  const byType = {};
  for (const it of layout.items) byType[it.type] = (byType[it.type] || 0) + 1;
  for (const k of Object.keys(lv.pool)) ok(byType[k] === lv.pool[k], `L${i + 1} ${k} 数量一致`);

  // 边界
  for (const it of layout.items) {
    ok(it.x - it.r >= CFG.field.left - 1 && it.x + it.r <= CFG.field.right + 1, `L${i + 1} ${it.type} x 越界 ${it.x.toFixed(1)}`);
    ok(it.y - it.r >= CFG.field.top - 1 && it.y + it.r <= CFG.field.bottom + 1, `L${i + 1} ${it.type} y 越界 ${it.y.toFixed(1)}`);
  }

  // 静态物品互不重叠（含间距）
  const statics = layout.items.filter(it => it.type !== 'drone');
  for (let a = 0; a < statics.length; a++) {
    for (let b = a + 1; b < statics.length; b++) {
      const A = statics[a], B = statics[b];
      const d = Math.hypot(A.x - B.x, A.y - B.y);
      ok(d >= A.r + B.r + 8, `L${i + 1} ${A.type} 与 ${B.type} 重叠过近 d=${d.toFixed(1)}`);
    }
  }

  // 无人机区段合法性
  ok(layout.lanes.length === (lv.pool.drone || 0), `L${i + 1} 区段数 = 无人机数`);
  for (const s of layout.lanes) {
    ok(s.minX >= CFG.field.left + 10 && s.maxX <= CFG.field.right - 10 && s.maxX - s.minX >= 150, `L${i + 1} 巡逻区段合法`);
    ok(s.y >= CFG.field.top + 20 && s.y <= CFG.field.bottom - 10, `L${i + 1} 巡逻高度合法`);
  }
  for (let a = 0; a < layout.lanes.length; a++) {
    for (let b = a + 1; b < layout.lanes.length; b++) {
      const A = layout.lanes[a], B = layout.lanes[b];
      const xo = !(A.maxX + 40 < B.minX || A.minX - 40 > B.maxX);
      ok(!(Math.abs(A.y - B.y) < 50 && xo), `L${i + 1} 无人机区段互不打架`);
    }
  }
  // 静态物避开无人机巡逻区段
  const dRad = ITEMS.drone.radius;
  for (const it of statics) {
    for (const s of layout.lanes) {
      const yHit = Math.abs(it.y - s.y) < it.r + dRad + 8;
      const xHit = it.x + it.r + 8 > s.minX && it.x - it.r - 8 < s.maxX;
      ok(!(yHit && xHit), `L${i + 1} ${it.type} 侵入无人机巡逻区段`);
    }
  }
  for (const d of layout.items.filter(it => it.type === 'drone')) {
    ok(d.minX + d.r <= d.x + 30 && d.x - 30 <= d.maxX - d.r, `L${i + 1} 无人机初始位置在区段内`);
    ok(Math.abs(d.vx) >= 50, `L${i + 1} 无人机速度合法`);
    const lane = layout.lanes.find(s => s.y === d.y);
    ok(lane && d.minX === lane.minX && d.maxX === lane.maxX, `L${i + 1} 无人机绑定区段`);
  }
  // 全部物品离锚点足够远
  for (const it of layout.items) {
    ok(Math.hypot(it.x - CFG.anchor.x, it.y - CFG.anchor.y) >= 200, `L${i + 1} ${it.type} 离锚点太近`);
  }
  // 确定性
  const again = Levels.generate(i);
  const sig = l => JSON.stringify(l.items.map(it => [it.type, Math.round(it.x * 100), Math.round(it.y * 100)]));
  ok(sig(again) === sig(layout), `L${i + 1} 布局确定性`);
  ok(layout.traces.length === 7, `L${i + 1} 电路装饰 7 条`);
});

// ---- 物品表 ----
for (const k of Object.keys(ITEMS)) {
  const d = ITEMS[k];
  ok(d.name && d.radius > 0 && d.radius < 60, `物品 ${k} 半径合法`);
  ok(d.pull > 0 && d.pull <= 1.5, `物品 ${k} 回收系数合法`);
  ok(/^#[0-9a-f]{6}$/i.test(d.color), `物品 ${k} 颜色合法`);
}
ok(ITEMS.quantum.value === 500 && ITEMS.scrap.value < ITEMS.shard.value, '价值梯度合理');
ok(ITEMS.scrap.pull < ITEMS.crystal.pull, '废旧机柜比晶体更重');

// ---- 数据包价值表 ----
for (const key of ['base', 'lucky']) {
  const t = DATAPACK_VALUES[key];
  ok(t.values.length === t.weights.length, `数据包表 ${key} 长度一致`);
  const sw = t.weights.reduce((a, b) => a + b, 0);
  ok(Math.abs(sw - 1) < 1e-9, `数据包表 ${key} 权重和为 1`);
}

// ---- 商店 ----
for (const s of SHOP) {
  ok(s.name && s.desc && s.icon, `商店条目 ${s.id} 完整`);
  if (s.prices) ok(s.prices.length >= 1 && s.prices.every(p => p > 0), `商店 ${s.id} 价格合法`);
  else ok(s.price > 0 && s.max > 0, `商店 ${s.id} 单价合法`);
}

// ---- 商店随机到货（rollShopOffers） ----
{
  const mults = SHOP_ROLL.multipliers.map(m => m.mult);
  const wsum = SHOP_ROLL.multipliers.reduce((a, m) => a + m.weight, 0);
  ok(wsum === 100, '价格倍率权重合计 100');
  ok(mults.includes(0.55) && mults.includes(0.75) && mults.includes(1) && mults.includes(1.3) && mults.includes(1.75), '价格档位齐全（清仓/特价/原价/涨价/黑市）');
  ok(shopPctLabel(1) === '' && shopPctLabel(0.55) === '−45%' && shopPctLabel(0.75) === '−25%' && shopPctLabel(1.3) === '+30%' && shopPctLabel(1.75) === '+75%', '折扣标签文本正确');
  ok(shopRoundPrice(99) === 100 && shopRoundPrice(315) === 315 && shopRoundPrice(10) === 50, '价格取整到 5 且不低于下限');
  ok(shopMaxOf(SHOP.find(s => s.id === 'emp')) === 3 && shopMaxOf(SHOP.find(s => s.id === 'winch')) === 2, 'shopMaxOf 正确');
  ok(shopBasePrice(SHOP.find(s => s.id === 'winch'), 0) === 320 && shopBasePrice(SHOP.find(s => s.id === 'winch'), 1) === 640 && shopBasePrice(SHOP.find(s => s.id === 'lucky'), 0) === 300, 'shopBasePrice 取下一级原价');

  const lv0 = { emp: 0, winch: 0, stabilizer: 0, capacitor: 0, lucky: 0 };
  const r1 = rollShopOffers(Levels.mulberry32(12345), { levels: lv0, wallet: 0 });
  const r2 = rollShopOffers(Levels.mulberry32(12345), { levels: lv0, wallet: 0 });
  ok(JSON.stringify(r1) === JSON.stringify(r2), '同种子到货完全一致（可复现）');

  const defOf = (id) => SHOP.find(s => s.id === id);
  const sigs = new Set();
  const tierSeen = new Set();
  const sizeSeen = new Set();
  let empHits = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const offers = rollShopOffers(Levels.mulberry32(seed), { levels: lv0, wallet: 0 });
    ok(offers.length === 3 || offers.length === 4, `种子 ${seed} 到货 3~4 件`);
    ok(new Set(offers.map(o => o.id)).size === offers.length, `种子 ${seed} 到货不重复`);
    ok(offers.some(o => o.mult < 1), `种子 ${seed} 至少一张折扣卡`);
    ok(offers.filter(o => o.mult > 1).length <= SHOP_ROLL.maxSurge, `种子 ${seed} 加价卡不超过 ${SHOP_ROLL.maxSurge} 张`);
    for (const o of offers) {
      ok(!!defOf(o.id), `种子 ${seed} 到货 id 合法`);
      ok(mults.includes(o.mult), `种子 ${seed} 倍率来自档位表`);
      ok(o.price % SHOP_ROLL.roundTo === 0 && o.price >= SHOP_ROLL.minPrice, `种子 ${seed} 价格取整且不低于下限`);
      ok(o.price === shopRoundPrice(o.base * o.mult), `种子 ${seed} 价格 = 基价 × 倍率`);
      ok(o.base === shopBasePrice(defOf(o.id), 0), `种子 ${seed} 基价正确`);
      ok(o.sold === false && o.lv === 0, `种子 ${seed} 初始未售出且等级为 0`);
      ok(typeof o.tag === 'string' && typeof o.label === 'string' && typeof o.tier === 'string', `种子 ${seed} 标签字段齐全`);
      tierSeen.add(o.tier);
      if (o.id === 'emp') empHits++;
    }
    sizeSeen.add(offers.length);
    sigs.add(offers.map(o => o.id + ':' + o.price).join('|'));
  }
  ok(sigs.size > 400, `不同种子到货应各不相同（${sigs.size}/500 种）`);
  ok(tierSeen.size === 5, '五个价格档位都会出现：' + [...tierSeen].join(','));
  ok(sizeSeen.has(3) && sizeSeen.has(4), '3 件与 4 件到货都会出现');
  const empRate = empHits / 500;
  ok(empRate > 0.72, `EMP 权重更高，上架率 ${(empRate * 100).toFixed(1)}% 应高于其他项目`);

  // 满级剔除
  ok(rollShopOffers(Levels.mulberry32(1), { levels: { emp: 3, winch: 2, stabilizer: 2, capacitor: 2, lucky: 1 }, wallet: 9999 }).length === 0, '全部满级时到货为空');
  const onlyLucky = rollShopOffers(Levels.mulberry32(1), { levels: { emp: 3, winch: 2, stabilizer: 2, capacitor: 2, lucky: 0 }, wallet: 9999 });
  ok(onlyLucky.length === 1 && onlyLucky[0].id === 'lucky' && onlyLucky[0].lv === 0, '满级项目被剔除，只剩未满级项目');
  const lvUp = { emp: 1, winch: 1, stabilizer: 0, capacitor: 2, lucky: 1 };
  for (let seed = 1; seed <= 30; seed++) {
    const offers = rollShopOffers(Levels.mulberry32(seed), { levels: lvUp, wallet: 0 });
    ok(offers.length === 3, `种子 ${seed} 只剩 3 个未满级项目`);
    for (const o of offers) {
      ok(o.id !== 'capacitor' && o.id !== 'lucky', `种子 ${seed} 不带满级项目`);
      ok(o.lv === lvUp[o.id], `种子 ${seed} 等级取当前等级`);
      ok(o.base === shopBasePrice(defOf(o.id), lvUp[o.id]), `种子 ${seed} 基价按当前等级取下一级`);
    }
  }

  // 保底：钱包 >= 100 时至少一件买得起
  let forcedSeen = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const offers = rollShopOffers(Levels.mulberry32(seed + 900), { levels: lv0, wallet: 100 });
    ok(Math.min(...offers.map(o => o.price)) <= 100, `种子 ${seed} 钱包 100 时至少一件买得起`);
    ok(offers.some(o => o.mult < 1), `种子 ${seed} 保底后仍有折扣卡`);
    for (const o of offers) {
      if (o.forced) {
        forcedSeen++;
        ok(o.price <= 100 && o.mult <= 1, `种子 ${seed} 买得起的保底卡不是加价卡`);
        ok(o.price === o.base ? o.tag === '' : o.tag === '清仓', `种子 ${seed} 保底卡标签与价格一致`);
      }
    }
  }
  ok(forcedSeen > 0, '钱包紧张时确实触发了买得起保底');
  for (let seed = 1; seed <= 30; seed++) {
    const offers = rollShopOffers(Levels.mulberry32(seed + 1900), { levels: lv0, wallet: 0 });
    ok(offers.every(o => o.price >= SHOP_ROLL.minPrice) && offers.some(o => o.mult < 1), '钱包 0 时到货照常且仍保底折扣');
  }
}

// ---- 可玩性粗算：L1 全清耗时上限不应离谱 ----
{
  const lv = LEVELS[0];
  const layout = Levels.generate(0);
  let t = 0;
  for (const it of layout.items) {
    const d = Math.hypot(it.x - CFG.anchor.x, it.y - CFG.anchor.y);
    t += d / CFG.hookExtendSpeed + d / (CFG.hookRetractBase * ITEMS[it.type].pull) + 0.5;
  }
  ok(t < lv.time * 2.4, `L1 全清理论耗时 ${t.toFixed(1)}s 不应离谱（时限 ${lv.time}s）`);
}

console.log(`✔ 全部 ${pass} 项检查通过`);
