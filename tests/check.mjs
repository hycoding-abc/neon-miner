/* NEON MINER · 纯逻辑自检：node tests/check.mjs */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { CFG, ITEMS, LEVELS, SHOP, DATAPACK_VALUES } = require('../js/config.js');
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
