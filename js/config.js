/* ============================================================
 * NEON MINER · 配置表（调色板 / 物理 / 物品 / 关卡 / 商店）
 * ============================================================ */

const CFG = {
  W: 1280,
  H: 720,
  SURFACE_Y: 150,
  anchor: { x: 640, y: 112 },

  // 钩爪
  swingAmp: 76 * Math.PI / 180,
  swingSpeed: 1.6,            // rad/s（摆幅相位速度）
  hookExtendSpeed: 980,       // 伸出速度 px/s
  hookEmptyRetract: 900,      // 空钩回收速度
  hookRetractBase: 640,       // 带物回收基准速度（× 物品 pull 系数）
  hookMaxLen: 880,
  hookRadius: 16,             // 爪尖碰撞半径
  hookRestLen: 30,
  hookMinX: 12,
  hookMaxX: 1268,
  hookMaxY: 708,

  // 地下可放置区域
  field: { left: 64, right: 1216, top: 210, bottom: 682 },

  // 爆炸 / 装备
  virusTopRadius: 250,        // 病毒在出口引爆的半径
  empRadius: 160,

  // 升级系数
  stabilizerFactor: 0.84,     // 磁力稳定器：每级摆速 ×0.84
  winchBonus: 0.15,           // 绞盘超频：每级回收 +15%
  capacitorSeconds: 5,        // 延时电容：每级 +5 秒

  bestKey: 'neon-miner-best-v1',
  muteKey: 'neon-miner-muted-v1',
};

/* 物品定义：value 价值、radius 碰撞半径、pull 回收速度系数（越小越重） */
const ITEMS = {
  shard:      { name: '碎片晶体',   value: 50,  radius: 15, pull: 1.18, color: '#5ef2ff', glow: '#00e0ff' },
  crystal:    { name: '数据晶体',   value: 100, radius: 23, pull: 1.00, color: '#00b8ff', glow: '#0088ff' },
  bigcrystal: { name: '巨型晶体',   value: 250, radius: 37, pull: 0.60, color: '#ffe14a', glow: '#ffb300' },
  quantum:    { name: '量子核心',   value: 500, radius: 26, pull: 0.92, color: '#ff2bd6', glow: '#ff2bd6' },
  scrap:      { name: '废旧机柜',   value: 15,  radius: 42, pull: 0.27, color: '#7b8aa8', glow: '#5a7cff' },
  drone:      { name: '巡逻无人机', value: 200, radius: 28, pull: 0.95, color: '#ff7a3c', glow: '#ff5a3c' },
  virus:      { name: '病毒炸弹',   value: 0,   radius: 24, pull: 0.85, color: '#ff3b5c', glow: '#ff3b5c' },
  datapack:   { name: '加密数据包', value: 0,   radius: 22, pull: 0.92, color: '#39ff88', glow: '#39ff88' },
};

/* 加密数据包解密价值表（加权随机） */
const DATAPACK_VALUES = {
  base:  { values: [100, 150, 250, 400, 600],  weights: [0.30, 0.30, 0.20, 0.14, 0.06] },
  lucky: { values: [200, 300, 500, 800, 1000], weights: [0.20, 0.30, 0.26, 0.16, 0.08] },
};

/* 12 关：每关独立配额 + 倒计时 */
const LEVELS = [
  { name: '垃圾带 · 入口', time: 60, quota: 550,  seed: 1101,  pool: { shard: 6, crystal: 4, bigcrystal: 1, scrap: 3, datapack: 1 } },
  { name: '冷凝管废区',     time: 60, quota: 750,  seed: 2202,  pool: { shard: 5, crystal: 5, bigcrystal: 2, scrap: 3, datapack: 1 } },
  { name: '霓虹暗渠',       time: 58, quota: 850,  seed: 3303,  pool: { shard: 4, crystal: 5, bigcrystal: 2, drone: 1, scrap: 4, datapack: 1 } },
  { name: '数据焚化场',     time: 56, quota: 950,  seed: 4404,  pool: { shard: 4, crystal: 6, bigcrystal: 2, drone: 1, scrap: 4, virus: 1, datapack: 1 } },
  { name: '旧城机房',       time: 56, quota: 1100, seed: 5505,  pool: { crystal: 6, bigcrystal: 3, quantum: 1, drone: 1, scrap: 4, datapack: 1 } },
  { name: '黑冰回廊',       time: 55, quota: 1300, seed: 6606,  pool: { shard: 4, crystal: 4, bigcrystal: 3, quantum: 1, drone: 2, scrap: 5, virus: 1, datapack: 2 } },
  { name: '无人机巢',       time: 53, quota: 1500, seed: 7707,  pool: { crystal: 5, bigcrystal: 3, quantum: 2, drone: 2, scrap: 5, virus: 1, datapack: 1 } },
  { name: '量子坟场',       time: 52, quota: 1650, seed: 8808,  pool: { shard: 4, crystal: 5, bigcrystal: 4, quantum: 2, drone: 2, scrap: 5, virus: 2, datapack: 2 } },
  { name: '中央缓存井',     time: 50, quota: 1800, seed: 9909,  pool: { crystal: 4, bigcrystal: 4, quantum: 2, drone: 3, scrap: 6, virus: 2, datapack: 2 } },
  { name: '防火墙残骸',     time: 50, quota: 2050, seed: 10110, pool: { crystal: 5, bigcrystal: 4, quantum: 3, drone: 3, scrap: 6, virus: 2, datapack: 2 } },
  { name: '零日深井',       time: 48, quota: 2300, seed: 11111, pool: { crystal: 4, bigcrystal: 5, quantum: 3, drone: 3, scrap: 6, virus: 3, datapack: 2 } },
  { name: '核心数据库',     time: 48, quota: 2600, seed: 12112, pool: { crystal: 5, bigcrystal: 5, quantum: 4, drone: 4, scrap: 6, virus: 2, datapack: 2 } },
];

/* 关卡间商店（upgrade terminal） */
const SHOP = [
  { id: 'emp',        name: 'EMP 脉冲弹', icon: '⚡', price: 180, max: 3, unit: true,
    desc: '回拉途中按 E / 右键引爆所抓目标，并清除周围 160 范围内的物体（最多携带 3 枚）' },
  { id: 'winch',      name: '绞盘超频',   icon: '⟳', prices: [320, 640],
    desc: '磁轨绞盘功率 +15% / 级：吊着东西也能拉得更快' },
  { id: 'stabilizer', name: '磁力稳定器', icon: '◎', prices: [260, 500],
    desc: '钩爪摆速 −16% / 级：晃得更慢，瞄准更容易' },
  { id: 'capacitor',  name: '延时电容',   icon: '◷', prices: [380, 700],
    desc: '每关倒计时 +5 秒 / 级' },
  { id: 'lucky',      name: '幸运芯片',   icon: '✦', prices: [300],
    desc: '加密数据包的解密价值大幅提升（100→200 起步，最高 1000）' },
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CFG, ITEMS, DATAPACK_VALUES, LEVELS, SHOP };
}
