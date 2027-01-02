(() => {
  'use strict';

  let WORLD_W = 1600;
  let WORLD_H = 1000;
  let GRID_COLS = 16;
  let GRID_ROWS = 10;
  let VIS_COLS = 32;
  let VIS_ROWS = 20;
  const BLUE = 'blue';
  const RED = 'red';
  const OP_MAX_SECONDS = 28;
  const MANUAL_OVERRIDE_SECONDS = 14;
  const ASSAULT_ROLES = new Set(['vanguard', 'flank', 'overwatch', 'mech', 'armor_support', 'support_tail']);

  const MAP_SIZES = {
    small:    { id: 'small',    name: '小型', w: 1280, h: 820,  gridCols: 16, gridRows: 10, visCols: 32, visRows: 20, sectorCount: 3, tickets: 120, airdropInterval: 40, hillCount: 4, extraBldgs: 2, treeClusters: 6 },
    standard: { id: 'standard', name: '标准', w: 1600, h: 1000, gridCols: 16, gridRows: 10, visCols: 32, visRows: 20, sectorCount: 3, tickets: 150, airdropInterval: 48, hillCount: 5, extraBldgs: 4, treeClusters: 9 },
    large:    { id: 'large',    name: '大型', w: 2160, h: 1320, gridCols: 22, gridRows: 14, visCols: 44, visRows: 28, sectorCount: 5, tickets: 180, airdropInterval: 56, hillCount: 7, extraBldgs: 6, treeClusters: 13 }
  };

  const LANE_MAP_SIZES = {
    small:    { id: 'small',    name: '短走廊', w: 1400, h: 420, gridCols: 18, gridRows: 5, visCols: 36, visRows: 10, sectorCount: 3, tickets: 120, airdropInterval: 42, hillCount: 0, extraBldgs: 2, treeClusters: 4 },
    standard: { id: 'standard', name: '标准线', w: 1800, h: 440, gridCols: 22, gridRows: 6, visCols: 44, visRows: 12, sectorCount: 3, tickets: 150, airdropInterval: 48, hillCount: 0, extraBldgs: 3, treeClusters: 5 },
    large:    { id: 'large',    name: '长走廊', w: 2240, h: 480, gridCols: 28, gridRows: 6, visCols: 56, visRows: 12, sectorCount: 5, tickets: 180, airdropInterval: 54, hillCount: 0, extraBldgs: 5, treeClusters: 7 }
  };

  const MODE_BRIEFS = {
    frontlines: {
      name: '前线争夺',
      summary: '多路争夺据点和空投。控制的据点越多，敌军战力票消耗越快。',
      chips: ['编制 10', '票数 120–180', '支持迂回包抄'],
      sizeLabels: { small: '小型 · 3点', standard: '标准 · 3点', large: '大型 · 5点' }
    },
    lane: {
      name: '单线走廊',
      summary: '沿平面直道走廊逐点推进。夺取全部据点后，攻破敌方指挥部即可获胜。',
      chips: ['编制 10', '逐点解锁', '全占后敌票消耗 ×1.8'],
      sizeLabels: { small: '短走廊 · 3点', standard: '标准线 · 3点', large: '长走廊 · 5点' }
    },
    defense: {
      name: '阵地死守',
      summary: '利用开局的 15 秒筑壕建堡，坚守我方据点，击退敌军的 6 波攻势。',
      chips: ['编制 10', '筹备 15 秒', '抵御 6 波'],
      sizeLabels: { small: '小型 · 3点', standard: '标准 · 3点', large: '大型 · 5点' }
    },
    grand: {
      name: '大兵团作战',
      summary: '指挥多达 30 支小队，利用加速补给，组织坦克和空中支援协同进攻。',
      chips: ['编制 30', '补给 ×2.4', '票数 ×2.5'],
      sizeLabels: { small: '小型 · 3点', standard: '标准 · 3点', large: '大型 · 5点' }
    }
  };

  function getPresetForMode(sizeId = 'standard', mode = 'frontlines') {
    const table = mode === 'lane' ? LANE_MAP_SIZES : MAP_SIZES;
    return table[sizeId] || table.standard;
  }

  function applyMapDimensions(sizeId = 'standard', mode = 'frontlines') {
    const preset = getPresetForMode(sizeId, mode);
    WORLD_W = preset.w;
    WORLD_H = preset.h;
    GRID_COLS = preset.gridCols;
    GRID_ROWS = preset.gridRows;
    VIS_COLS = preset.visCols;
    VIS_ROWS = preset.visRows;
    return preset;
  }

  function hashSeed(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }

  function createRng(seedStr) {
    let a = hashSeed(String(seedStr || 'CLASSIC'))();
    const next = () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      next,
      range: (min, max) => min + next() * (max - min),
      int: (min, max) => Math.floor(min + next() * (max - min + 1)),
      pick: (arr) => arr[Math.floor(next() * arr.length)],
      chance: (p) => next() < p
    };
  }

  function generateRandomSeed() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = 'DF-';
    for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function normalizeSeed(raw) {
    const cleaned = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
    return cleaned || generateRandomSeed();
  }

  function worldToGridCode(x, y) {
    const col = clamp(Math.floor(x / 160), 0, 25);
    const row = clamp(Math.floor(y / 166), 0, 19);
    return `${String.fromCharCode(65 + col)}${row + 1}`;
  }

  const COLORS = {
    paper: '#f2ead7',
    ink: '#23201b',
    inkSoft: 'rgba(35, 32, 27, 0.56)',
    inkGrid: 'rgba(92, 78, 56, 0.16)',
    contour: 'rgba(82, 102, 62, 0.36)',
    contourMajor: 'rgba(73, 89, 51, 0.53)',
    road: '#e8d8b2',
    roadEdge: 'rgba(96, 80, 56, 0.35)',
    blue: '#1e5a96',
    red: '#b53328',
    olive: '#3a6b48',
    rust: '#a65e1a',
    amber: '#c78b20',
    trenchEarth: '#7a6244',
    trenchDark: '#4a3a26'
  };

  // --- Factions & Unit Definitions (v1.3) ---
  const FACTIONS = {
    west: {
      id: 'west',
      name: '西方联军',
      support: { id: 'mortar', name: '校准迫击炮', cost: 55, cooldown: 16, desc: '3发精准弹·侦察校准' },
      airSupport: { id: 'cas_airstrike', name: '精确制导空袭', cost: 110, cooldown: 32, desc: '拖动划航线·扫射+2枚攻顶航弹' },
      roster: [
        { type: 'rifle', name: '步兵班', cost: 40, cat: 'infantry', desc: '5人·交替推进/烟雾' },
        { type: 'engineer', name: '战斗工兵', cost: 42, cat: 'infantry', desc: '3人·抢修装甲/速壕/排雷' },
        { type: 'medic', name: '担架医疗', cost: 35, cat: 'infantry', desc: '2人·高速担架后送' },
        { type: 'recon', name: '无人机班', cost: 45, cat: 'infantry', desc: '2人·双模：开雾15s/FPV自爆' },
        { type: 'at', name: '标枪反甲', cost: 55, cat: 'infantry', desc: '3人·攻顶高穿反坦克' },
        { type: 'manpads', name: '毒刺防空', cost: 50, cat: 'infantry', desc: '2人·拦截FPV与干扰空袭' },
        { type: 'ifv', name: '斯特赖克', cost: 95, cat: 'armor', desc: '装甲车·载1支步兵+车载防空' },
        { type: 'abrams', name: 'M1A2坦克', cost: 165, cat: 'armor', desc: '正面重甲·主炮拆房·高耗弹' }
      ],
      initial: ['rifle', 'rifle', 'medic', 'recon']
    },
    east: {
      id: 'east',
      name: '东方重装',
      support: { id: 'barrage', name: '重炮弹幕', cost: 60, cooldown: 18, desc: '5发拆房造坑覆盖' },
      airSupport: { id: 'missile_salvo', name: '伊斯坎德尔齐射', cost: 115, cooldown: 34, desc: '1发战术导弹+3发火箭·毁坦拆楼' },
      roster: [
        { type: 'rifle', name: '摩步班', cost: 38, cat: 'infantry', desc: '5人·稳健推进' },
        { type: 'engineer', name: '突击工兵', cost: 42, cat: 'infantry', desc: '3人·抢修装甲/速壕/排IED' },
        { type: 'medic', name: '野战救护', cost: 34, cat: 'infantry', desc: '2人·前线担架后送' },
        { type: 'mg', name: '重机枪组', cost: 48, cat: 'infantry', desc: '3人·持续火力压制' },
        { type: 'recon', name: '无人机班', cost: 45, cat: 'infantry', desc: '2人·双模：开雾校准/FPV自爆' },
        { type: 'rpg', name: 'RPG反甲', cost: 46, cat: 'infantry', desc: '3人·步兵破甲反坦克' },
        { type: 'manpads', name: '针式防空', cost: 48, cat: 'infantry', desc: '2人·拦截FPV与火箭弹' },
        { type: 'bmp', name: 'BMP步战', cost: 100, cat: 'armor', desc: '步战车·载1支步兵+高爆拆楼' },
        { type: 't90', name: 'T-90M坦克', cost: 160, cat: 'armor', desc: '正面重甲·高爆主炮·高耗弹' }
      ],
      initial: ['rifle', 'engineer', 'mg', 'medic']
    },
    rebels: {
      id: 'rebels',
      name: '叛军游击',
      support: { id: 'rebel_mortar', name: '骚扰迫击炮', cost: 48, cooldown: 15, desc: '3发快速压制弹' },
      airSupport: { id: 'fpv_swarm', name: 'FPV 蜂群突袭', cost: 90, cooldown: 28, desc: '4架自爆FPV扇形猎杀坦克装甲' },
      tunnelAction: { id: 'tunnel', name: '挖地道口', cost: 45, desc: '上限2处·渗透/后送' },
      roster: [
        { type: 'guerrilla', name: '游击小队', cost: 30, cat: 'infantry', desc: '6人·隐蔽/低耗弹' },
        { type: 'medic', name: '战地救护', cost: 32, cat: 'infantry', desc: '2人·地道短距后送' },
        { type: 'sapper', name: '爆破工兵', cost: 40, cat: 'infantry', desc: '3人·埋公路IED/抢修载具' },
        { type: 'rpg', name: 'RPG伏击', cost: 42, cat: 'infantry', desc: '3人·侧后破甲反坦克' },
        { type: 'recon', name: '改装无人机', cost: 38, cat: 'infantry', desc: '2人·双模：开雾/廉价FPV' },
        { type: 'manpads', name: '便携防空', cost: 44, cat: 'infantry', desc: '2人·伏击拦截无人机与战机' },
        { type: 'technical', name: '武装皮卡', cost: 68, cat: 'armor', desc: '高速突击车·载1支步兵+车载防空' },
        { type: 't62', name: '改装T-62', cost: 135, cat: 'armor', desc: '老式重坦·正面重甲·高耗弹' }
      ],
      initial: ['guerrilla', 'guerrilla', 'sapper', 'medic']
    }
  };

  const UNIT_SPECS = {
    rifle:     { name: '步兵班', nato: '✕', count: 5, hp: 100, speed: 44, range: 185, vision: 245, dmg: 9.5, fireRate: 1.18, supDmg: 11, ammoPerShot: 3.4, role: 'infantry', grenades: 3, smokes: 2, digRate: 1.0 },
    guerrilla: { name: '游击小队', nato: '╱', count: 6, hp: 90, speed: 49, range: 170, vision: 235, dmg: 8.8, fireRate: 1.12, supDmg: 9.5, ammoPerShot: 2.7, role: 'infantry', stealth: 0.72, grenades: 3, smokes: 2, digRate: 0.9 },
    engineer:  { name: '突击工兵', nato: 'E', count: 3, hp: 98, speed: 43, range: 145, vision: 235, dmg: 8, fireRate: 1.28, supDmg: 9, ammoPerShot: 3.2, role: 'engineer', canRepair: true, grenades: 2, smokes: 2, digRate: 2.3 },
    sapper:    { name: '爆破工兵', nato: 'B', count: 3, hp: 86, speed: 46, range: 145, vision: 240, dmg: 8, fireRate: 1.28, supDmg: 7, ammoPerShot: 2.8, role: 'sapper', canRepair: true, stealth: 0.78, grenades: 2, smokes: 2, ieds: 2, digRate: 1.1 },
    medic:     { name: '担架医疗', nato: '+', count: 2, hp: 95, speed: 49, range: 115, vision: 225, dmg: 5.5, fireRate: 1.4, supDmg: 4, ammoPerShot: 3.0, role: 'medic', grenades: 0, smokes: 3, digRate: 0.5 },
    mg:        { name: '重机枪组', nato: 'H', count: 3, hp: 105, speed: 33, range: 235, vision: 255, dmg: 8.6, fireRate: 0.70, supDmg: 18, ammoPerShot: 4.4, role: 'infantry', grenades: 1, smokes: 1, digRate: 0.7 },
    at:        { name: '标枪反甲', nato: '△', count: 3, hp: 92, speed: 37, range: 260, vision: 265, dmg: 9, atDmg: 56, topAttack: true, fireRate: 1.65, atCooldown: 5.4, supDmg: 7, ammoPerShot: 4.0, role: 'at', grenades: 1, smokes: 1, digRate: 0.6 },
    rpg:       { name: 'RPG伏击', nato: '∠', count: 3, hp: 85, speed: 44, range: 195, vision: 240, dmg: 8, atDmg: 45, fireRate: 1.42, atCooldown: 4.2, supDmg: 7, ammoPerShot: 3.6, role: 'at', stealth: 0.78, grenades: 2, smokes: 1, digRate: 0.7 },
    recon:     { name: '无人机班', nato: '◇', count: 2, hp: 80, speed: 44, range: 140, vision: 300, dmg: 6, fireRate: 1.45, supDmg: 4, ammoPerShot: 3.0, role: 'recon', droneStock: 3, droneCd: 12, digRate: 0.5 },
    manpads:   { name: '便携防空', nato: '⊥', count: 2, hp: 86, speed: 39, range: 150, vision: 275, dmg: 7, fireRate: 1.45, supDmg: 5, ammoPerShot: 3.5, role: 'aa', aaRange: 340, aaChance: 0.62, aaCooldown: 2.5, smokes: 1, digRate: 0.6 },
    ifv:       { name: '斯特赖克', nato: '▭', count: 1, hp: 420, speed: 80, range: 255, vision: 280, dmg: 19, atDmg: 28, fireRate: 0.70, supDmg: 18, ammoPerShot: 2.9, role: 'vehicle', armor: true, armorTier: 1, canCarry: true, aaRange: 215, aaChance: 0.28, aaCooldown: 2.8, smokes: 2, radius: 17 },
    bmp:       { name: 'BMP步战', nato: '▭', count: 1, hp: 460, speed: 70, range: 245, vision: 270, dmg: 22, atDmg: 34, heBlast: 26, fireRate: 0.85, supDmg: 20, ammoPerShot: 3.2, role: 'vehicle', armor: true, armorTier: 1, canCarry: true, aaRange: 205, aaChance: 0.24, aaCooldown: 3.0, radius: 18 },
    technical: { name: '武装皮卡', nato: 'T', count: 1, hp: 260, speed: 94, range: 210, vision: 255, dmg: 15, atDmg: 30, fireRate: 0.64, atCooldown: 4.5, supDmg: 12, ammoPerShot: 3.1, role: 'vehicle', armor: false, armorTier: 0, canCarry: true, aaRange: 200, aaChance: 0.22, aaCooldown: 2.8, radius: 14 },
    abrams:    { name: 'M1A2坦克', nato: '⬭', count: 1, hp: 780, speed: 60, range: 295, vision: 290, dmg: 42, atDmg: 88, atCooldown: 4.1, heBlast: 36, fireRate: 1.95, supDmg: 32, ammoPerShot: 8.6, role: 'vehicle', armor: true, armorTier: 2, isTank: true, aaRange: 195, aaChance: 0.22, aaCooldown: 3.2, smokes: 2, radius: 20 },
    t90:       { name: 'T-90M坦克', nato: '⬭', count: 1, hp: 740, speed: 62, range: 285, vision: 280, dmg: 44, atDmg: 84, atCooldown: 4.0, heBlast: 38, fireRate: 1.90, supDmg: 34, ammoPerShot: 9.0, role: 'vehicle', armor: true, armorTier: 2, isTank: true, aaRange: 195, aaChance: 0.24, aaCooldown: 3.1, smokes: 2, radius: 20 },
    t62:       { name: '改装T-62', nato: '⬭', count: 1, hp: 620, speed: 54, range: 265, vision: 260, dmg: 38, atDmg: 72, atCooldown: 4.5, heBlast: 34, fireRate: 2.15, supDmg: 30, ammoPerShot: 9.4, role: 'vehicle', armor: true, armorTier: 2, isTank: true, aaRange: 185, aaChance: 0.18, aaCooldown: 3.4, smokes: 1, radius: 19 }
  };

  // v1.8.1 Ballistic accuracy & faction morale profiles
  const UNIT_BASE_ACC = {
    rifle: 0.66, guerrilla: 0.60, engineer: 0.62, sapper: 0.60, medic: 0.52,
    mg: 0.54, at: 0.88, rpg: 0.72, recon: 0.64, manpads: 0.62,
    ifv: 0.78, bmp: 0.76, technical: 0.56,
    abrams: 0.90, t90: 0.88, t62: 0.82
  };
  const FACTION_MORALE = {
    west:   { lossMult: 0.92, recovMult: 1.15, routThresh: 18, rallyThresh: 44 },
    east:   { lossMult: 0.82, recovMult: 0.95, routThresh: 14, rallyThresh: 40 },
    rebels: { lossMult: 1.18, recovMult: 1.32, routThresh: 24, rallyThresh: 42 }
  };

  // --- WARNO C2 Role Palette, Short Labels & Dual-Mode Vector Icons (v1.4) ---
  const ROLE_COLORS = {
    inf: '#4ea1e8',
    armor: '#6db85a',
    anti: '#f0a830',
    util: '#3ec2a8',
    fpv: '#e85445'
  };

  const UNIT_SHORT_LABELS = {
    rifle: '步兵',
    guerrilla: '游击',
    engineer: '工兵',
    sapper: '爆破',
    medic: '医疗',
    mg: '机枪',
    at: '标枪',
    rpg: 'RPG',
    recon: '无人机',
    manpads: '防空',
    ifv: '斯特赖克',
    bmp: 'BMP',
    technical: '皮卡',
    abrams: 'M1A2',
    t90: 'T-90M',
    t62: 'T-62'
  };

  function getUnitRoleCat(type, droneMode = 'recon') {
    if (type === 'recon' && droneMode === 'fpv') return 'fpv';
    if (type === 'abrams' || type === 't90' || type === 't62' || type === 'ifv' || type === 'bmp' || type === 'technical') return 'armor';
    if (type === 'at' || type === 'rpg' || type === 'manpads') return 'anti';
    if (type === 'recon' || type === 'medic' || type === 'engineer' || type === 'sapper') return 'util';
    return 'inf';
  }

  function getUnitSvg(type, iconMode = 'silhouette', droneMode = 'recon', color = '#f8f5ec') {
    const c = color;
    if (iconMode === 'nato') {
      let inner = '';
      if (type === 'rifle') inner = `<line x1="3" y1="3" x2="33" y2="19" stroke="${c}" stroke-width="2"/><line x1="33" y1="3" x2="3" y2="19" stroke="${c}" stroke-width="2"/>`;
      else if (type === 'guerrilla') inner = `<line x1="3" y1="19" x2="33" y2="3" stroke="${c}" stroke-width="2"/><circle cx="18" cy="11" r="2.6" fill="${c}"/>`;
      else if (type === 'engineer') inner = `<path d="M8 15 V7 H28 V15 M18 7 V15" fill="none" stroke="${c}" stroke-width="2.1"/>`;
      else if (type === 'sapper') inner = `<path d="M8 15 V7 H28 V15 M18 7 V15" fill="none" stroke="${c}" stroke-width="1.8"/><circle cx="18" cy="11" r="2.3" fill="${c}"/>`;
      else if (type === 'medic') inner = `<line x1="18" y1="3" x2="18" y2="19" stroke="${c}" stroke-width="2.6"/><line x1="3" y1="11" x2="33" y2="11" stroke="${c}" stroke-width="2.6"/>`;
      else if (type === 'mg') inner = `<line x1="18" y1="18" x2="18" y2="5" stroke="${c}" stroke-width="2.2"/><polyline points="12,10 18,4 24,10" fill="none" stroke="${c}" stroke-width="2.1"/><line x1="11" y1="16" x2="25" y2="16" stroke="${c}" stroke-width="1.8"/>`;
      else if (type === 'at' || type === 'rpg') inner = `<polyline points="4,18 18,4 32,18" fill="none" stroke="${c}" stroke-width="2.3"/>`;
      else if (type === 'manpads') inner = `<path d="M4 18 Q18 6 32 18" fill="none" stroke="${c}" stroke-width="2.2"/><line x1="18" y1="11" x2="18" y2="4" stroke="${c}" stroke-width="2"/>`;
      else if (type === 'recon') inner = droneMode === 'fpv'
        ? `<line x1="4" y1="18" x2="32" y2="4" stroke="${c}" stroke-width="2.1"/><polygon points="18,6 24,14 12,14" fill="${c}"/>`
        : `<line x1="4" y1="18" x2="32" y2="4" stroke="${c}" stroke-width="2.1"/><circle cx="18" cy="11" r="3" fill="${c}"/>`;
      else if (type === 'ifv') inner = `<rect x="7" y="6" width="22" height="10" rx="5" fill="none" stroke="${c}" stroke-width="2"/><line x1="3" y1="3" x2="33" y2="19" stroke="${c}" stroke-width="1.6"/>`;
      else if (type === 'bmp') inner = `<rect x="7" y="6" width="22" height="10" rx="5" fill="none" stroke="${c}" stroke-width="2"/><line x1="3" y1="19" x2="33" y2="3" stroke="${c}" stroke-width="1.6"/>`;
      else if (type === 'technical') inner = `<line x1="5" y1="17" x2="31" y2="17" stroke="${c}" stroke-width="1.8"/><circle cx="11" cy="17" r="2.2" fill="${c}"/><circle cx="25" cy="17" r="2.2" fill="${c}"/><polygon points="14,13 18,5 22,13" fill="${c}"/>`;
      else inner = `<rect x="6" y="6" width="24" height="10" rx="5" fill="none" stroke="${c}" stroke-width="2.6"/>`;
      return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="2" width="32" height="18" rx="1.5" fill="none" stroke="${c}" stroke-width="1.7"/>${inner}</svg>`;
    }

    // Bespoke crisp vector silhouettes (all 16 units)
    switch (type) {
      case 'abrams':
      case 't90':
      case 't62':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <rect x="2" y="13" width="25" height="6" rx="3" fill="${c}"/>
          <circle cx="6.5" cy="16" r="1.4" fill="#193856"/><circle cx="11.5" cy="16" r="1.4" fill="#193856"/><circle cx="16.5" cy="16" r="1.4" fill="#193856"/><circle cx="22" cy="16" r="1.4" fill="#193856"/>
          <polygon points="4,13 6,9 23,9 26,13" fill="${c}"/>
          <polygon points="9,9 11,5 19,5 21,9" fill="${c}"/>
          <rect x="20" y="6" width="14" height="2.4" rx="0.8" fill="${c}"/>
        </svg>`;
      case 'ifv':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <polygon points="3,14 6,8 27,8 30,14" fill="${c}"/>
          <rect x="12" y="5" width="9" height="3.2" fill="${c}"/>
          <rect x="21" y="5.7" width="8" height="1.6" fill="${c}"/>
          <circle cx="7.5" cy="16.2" r="2.7" fill="${c}"/><circle cx="13.8" cy="16.2" r="2.7" fill="${c}"/>
          <circle cx="20.2" cy="16.2" r="2.7" fill="${c}"/><circle cx="26.5" cy="16.2" r="2.7" fill="${c}"/>
        </svg>`;
      case 'bmp':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <rect x="3" y="13.5" width="26" height="5" rx="2.5" fill="${c}"/>
          <polygon points="3,13.5 6,9 22,8.5 30,13.5" fill="${c}"/>
          <polygon points="10,9 12,5.5 18,5.5 20,8.8" fill="${c}"/>
          <rect x="19" y="6.2" width="12" height="1.8" fill="${c}"/>
        </svg>`;
      case 'technical':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <path d="M3,14 V10 H16 V6 H25 L29,10 H32 V14 Z" fill="${c}"/>
          <rect x="9" y="6.5" width="2" height="3.5" fill="${c}"/>
          <rect x="9" y="5.6" width="8" height="1.6" fill="${c}"/>
          <circle cx="9" cy="16.2" r="2.8" fill="${c}"/><circle cx="26" cy="16.2" r="2.8" fill="${c}"/>
        </svg>`;
      case 'rifle':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <path d="M5,17 L29,5 L30.5,6.8 L6.5,18.8 Z" fill="${c}"/>
          <path d="M31,17 L7,5 L5.5,6.8 L29.5,18.8 Z" fill="${c}"/>
          <circle cx="18" cy="11.5" r="2.1" fill="${c}"/>
        </svg>`;
      case 'guerrilla':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <path d="M4,13 L30,7 L31,9.5 L5,15.5 Z" fill="${c}"/>
          <path d="M16,13 Q18,19 22,19 L21,16.5 Q19,16.5 18.2,12.5 Z" fill="${c}"/>
          <polygon points="10,4 11.4,7 14.5,7 12,8.8 13,11.6 10,9.8 7,11.6 8,8.8 5.5,7 8.6,7" fill="${c}"/>
        </svg>`;
      case 'mg':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <rect x="7" y="7" width="16" height="4.2" rx="1" fill="${c}"/>
          <rect x="23" y="8" width="10" height="2" fill="${c}"/>
          <rect x="9" y="11" width="5" height="4" fill="${c}"/>
          <line x1="17" y1="11" x2="10" y2="19.5" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="17" y1="11" x2="25" y2="19.5" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`;
      case 'at':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <rect x="3" y="12" width="22" height="4.5" rx="1.5" fill="${c}"/>
          <path d="M14,11 Q21,2 30,8" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
          <polygon points="33,10 26.5,5.2 28.2,11.5" fill="${c}"/>
        </svg>`;
      case 'rpg':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <rect x="3" y="10" width="20" height="3.2" rx="1" fill="${c}"/>
          <polygon points="22,8 33,11.6 22,15.2 24,11.6" fill="${c}"/>
          <rect x="11" y="13" width="2.4" height="5" fill="${c}"/>
        </svg>`;
      case 'manpads':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <path d="M6,17 L20,9 L21.5,11.6 L7.5,19.6 Z" fill="${c}"/>
          <path d="M22,9 L28.5,5" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
          <polygon points="32,3 24.5,4.2 28.2,9.2" fill="${c}"/>
          <path d="M4,10 Q11,3 20,6" fill="none" stroke="${c}" stroke-width="1.3" stroke-dasharray="2,2"/>
        </svg>`;
      case 'recon':
        if (droneMode === 'fpv') {
          return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
            <polygon points="32,11 10,3 14,11 10,19" fill="${c}"/>
            <circle cx="8" cy="11" r="2.2" fill="${c}"/>
            <line x1="2" y1="6" x2="7" y2="9" stroke="${c}" stroke-width="1.6"/>
            <line x1="2" y1="16" x2="7" y2="13" stroke="${c}" stroke-width="1.6"/>
          </svg>`;
        }
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <line x1="8" y1="5" x2="28" y2="17" stroke="${c}" stroke-width="2"/>
          <line x1="28" y1="5" x2="8" y2="17" stroke="${c}" stroke-width="2"/>
          <circle cx="8" cy="5" r="3.2" fill="none" stroke="${c}" stroke-width="1.8"/>
          <circle cx="28" cy="5" r="3.2" fill="none" stroke="${c}" stroke-width="1.8"/>
          <circle cx="8" cy="17" r="3.2" fill="none" stroke="${c}" stroke-width="1.8"/>
          <circle cx="28" cy="17" r="3.2" fill="none" stroke="${c}" stroke-width="1.8"/>
          <circle cx="18" cy="11" r="3.1" fill="${c}"/>
        </svg>`;
      case 'medic':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <rect x="14.5" y="2.5" width="7" height="17" rx="1" fill="${c}"/>
          <rect x="9.5" y="7.5" width="17" height="7" rx="1" fill="${c}"/>
        </svg>`;
      case 'engineer':
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <path d="M9,18 L22,5 A4.5,4.5 0 1,1 27,10 L14,20 Z" fill="none" stroke="${c}" stroke-width="2.1"/>
          <circle cx="24" cy="7.5" r="1.4" fill="${c}"/>
        </svg>`;
      case 'sapper':
      default:
        return `<svg viewBox="0 0 36 22" xmlns="http://www.w3.org/2000/svg">
          <polygon points="18,2 21,8 28,6 23,11.5 29,16 21.5,15.5 18,20.5 14.5,15.5 7,16 13,11.5 8,6 15,8" fill="${c}"/>
        </svg>`;
    }
  }

  function drawUnitVectorIcon(ctx, type, x, y, w, h, color, iconMode = 'silhouette', droneMode = 'recon') {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w / 36, h / 22);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (iconMode === 'nato') {
      ctx.lineWidth = 1.9;
      ctx.strokeRect(2, 2, 32, 18);
      if (type === 'rifle') {
        ctx.beginPath(); ctx.moveTo(3, 3); ctx.lineTo(33, 19); ctx.moveTo(33, 3); ctx.lineTo(3, 19); ctx.stroke();
      } else if (type === 'guerrilla') {
        ctx.beginPath(); ctx.moveTo(3, 19); ctx.lineTo(33, 3); ctx.stroke();
        ctx.beginPath(); ctx.arc(18, 11, 2.8, 0, Math.PI * 2); ctx.fill();
      } else if (type === 'engineer' || type === 'sapper') {
        ctx.beginPath(); ctx.moveTo(8, 15); ctx.lineTo(8, 7); ctx.lineTo(28, 7); ctx.lineTo(28, 15); ctx.moveTo(18, 7); ctx.lineTo(18, 15); ctx.stroke();
        if (type === 'sapper') { ctx.beginPath(); ctx.arc(18, 11, 2.3, 0, Math.PI * 2); ctx.fill(); }
      } else if (type === 'medic') {
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(18, 3); ctx.lineTo(18, 19); ctx.moveTo(4, 11); ctx.lineTo(32, 11); ctx.stroke();
      } else if (type === 'mg') {
        ctx.beginPath(); ctx.moveTo(18, 18); ctx.lineTo(18, 5); ctx.moveTo(12, 10); ctx.lineTo(18, 4); ctx.lineTo(24, 10); ctx.moveTo(11, 16); ctx.lineTo(25, 16); ctx.stroke();
      } else if (type === 'at' || type === 'rpg') {
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(4, 18); ctx.lineTo(18, 4); ctx.lineTo(32, 18); ctx.stroke();
      } else if (type === 'manpads') {
        ctx.lineWidth = 2.3;
        ctx.beginPath(); ctx.moveTo(4, 18); ctx.quadraticCurveTo(18, 5, 32, 18); ctx.moveTo(18, 11); ctx.lineTo(18, 4); ctx.stroke();
      } else if (type === 'recon') {
        ctx.beginPath(); ctx.moveTo(4, 18); ctx.lineTo(32, 4); ctx.stroke();
        if (droneMode === 'fpv') { ctx.beginPath(); ctx.moveTo(18, 5); ctx.lineTo(24, 15); ctx.lineTo(12, 15); ctx.closePath(); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(18, 11, 3.2, 0, Math.PI * 2); ctx.fill(); }
      } else if (type === 'ifv' || type === 'bmp') {
        ctx.lineWidth = 2.1;
        ctx.beginPath(); ctx.roundRect(7, 6, 22, 10, 5); ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (type === 'ifv') { ctx.moveTo(3, 3); ctx.lineTo(33, 19); }
        else { ctx.moveTo(3, 19); ctx.lineTo(33, 3); }
        ctx.stroke();
      } else if (type === 'technical') {
        ctx.beginPath(); ctx.moveTo(5, 17); ctx.lineTo(31, 17); ctx.stroke();
        ctx.beginPath(); ctx.arc(11, 17, 2.2, 0, Math.PI * 2); ctx.arc(25, 17, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(14, 13); ctx.lineTo(18, 5); ctx.lineTo(22, 13); ctx.closePath(); ctx.fill();
      } else {
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(6, 6, 24, 10, 5); ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Silhouette mode
    switch (type) {
      case 'abrams':
      case 't90':
      case 't62':
        ctx.beginPath(); ctx.roundRect(2, 13, 25, 6, 3); ctx.fill();
        ctx.beginPath(); ctx.moveTo(4, 13); ctx.lineTo(6, 9); ctx.lineTo(23, 9); ctx.lineTo(26, 13); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(9, 9); ctx.lineTo(11, 5); ctx.lineTo(19, 5); ctx.lineTo(21, 9); ctx.closePath(); ctx.fill();
        ctx.fillRect(20, 6, 14, 2.5);
        break;
      case 'ifv':
        ctx.beginPath(); ctx.moveTo(3, 14); ctx.lineTo(6, 8); ctx.lineTo(27, 8); ctx.lineTo(30, 14); ctx.closePath(); ctx.fill();
        ctx.fillRect(12, 4.8, 9, 3.2); ctx.fillRect(21, 5.6, 8, 1.8);
        for (const cx of [7.5, 13.8, 20.2, 26.5]) { ctx.beginPath(); ctx.arc(cx, 16.2, 2.7, 0, Math.PI * 2); ctx.fill(); }
        break;
      case 'bmp':
        ctx.beginPath(); ctx.roundRect(3, 13.5, 26, 5, 2.5); ctx.fill();
        ctx.beginPath(); ctx.moveTo(3, 13.5); ctx.lineTo(6, 9); ctx.lineTo(22, 8.5); ctx.lineTo(30, 13.5); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(10, 9); ctx.lineTo(12, 5.5); ctx.lineTo(18, 5.5); ctx.lineTo(20, 8.8); ctx.closePath(); ctx.fill();
        ctx.fillRect(19, 6.1, 12, 1.9);
        break;
      case 'technical':
        ctx.beginPath(); ctx.moveTo(3, 14); ctx.lineTo(3, 10); ctx.lineTo(16, 10); ctx.lineTo(16, 6); ctx.lineTo(25, 6); ctx.lineTo(29, 10); ctx.lineTo(32, 10); ctx.lineTo(32, 14); ctx.closePath(); ctx.fill();
        ctx.fillRect(9, 6.5, 2, 3.5); ctx.fillRect(9, 5.5, 8, 1.7);
        ctx.beginPath(); ctx.arc(9, 16.2, 2.8, 0, Math.PI * 2); ctx.arc(26, 16.2, 2.8, 0, Math.PI * 2); ctx.fill();
        break;
      case 'rifle':
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(5, 17); ctx.lineTo(30, 5); ctx.moveTo(31, 17); ctx.lineTo(6, 5); ctx.stroke();
        ctx.beginPath(); ctx.arc(18, 11.5, 2.2, 0, Math.PI * 2); ctx.fill();
        break;
      case 'guerrilla':
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(4, 14); ctx.lineTo(31, 8); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(16, 12); ctx.quadraticCurveTo(18, 19, 22, 18.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(10, 7, 3.2, 0, Math.PI * 2); ctx.fill();
        break;
      case 'mg':
        ctx.fillRect(6, 6.8, 17, 4.4); ctx.fillRect(23, 8, 10, 2); ctx.fillRect(9, 11, 5, 4);
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(17, 11); ctx.lineTo(10, 19.5); ctx.moveTo(17, 11); ctx.lineTo(25, 19.5); ctx.stroke();
        break;
      case 'at':
        ctx.fillRect(3, 12, 21, 4.5);
        ctx.lineWidth = 2.3;
        ctx.beginPath(); ctx.moveTo(13, 11); ctx.quadraticCurveTo(21, 2, 29, 8); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(33, 10); ctx.lineTo(26, 5); ctx.lineTo(28, 12); ctx.closePath(); ctx.fill();
        break;
      case 'rpg':
        ctx.fillRect(3, 10, 20, 3.2);
        ctx.beginPath(); ctx.moveTo(22, 7.5); ctx.lineTo(33, 11.6); ctx.lineTo(22, 15.7); ctx.lineTo(24.5, 11.6); ctx.closePath(); ctx.fill();
        ctx.fillRect(11, 13, 2.5, 5);
        break;
      case 'manpads':
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(6, 18); ctx.lineTo(21, 10); ctx.stroke();
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(22, 9); ctx.lineTo(29, 4.5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(33, 2.5); ctx.lineTo(25, 3.8); ctx.lineTo(28.5, 9.2); ctx.closePath(); ctx.fill();
        break;
      case 'recon':
        if (droneMode === 'fpv') {
          ctx.beginPath(); ctx.moveTo(32, 11); ctx.lineTo(10, 3); ctx.lineTo(14, 11); ctx.lineTo(10, 19); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.arc(8, 11, 2.3, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(8, 5); ctx.lineTo(28, 17); ctx.moveTo(28, 5); ctx.lineTo(8, 17); ctx.stroke();
          for (const [cx, cy] of [[8, 5], [28, 5], [8, 17], [28, 17]]) {
            ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.beginPath(); ctx.arc(18, 11, 3.2, 0, Math.PI * 2); ctx.fill();
        }
        break;
      case 'medic':
        ctx.fillRect(14.5, 2.5, 7, 17);
        ctx.fillRect(9.5, 7.5, 17, 7);
        break;
      case 'engineer':
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(8, 18); ctx.lineTo(22, 6); ctx.stroke();
        ctx.beginPath(); ctx.arc(24, 7.5, 4.2, 0, Math.PI * 2); ctx.stroke();
        break;
      case 'sapper':
      default:
        ctx.beginPath();
        ctx.moveTo(18, 2); ctx.lineTo(21, 8); ctx.lineTo(28, 6); ctx.lineTo(23, 11.5);
        ctx.lineTo(29, 16); ctx.lineTo(21.5, 15.5); ctx.lineTo(18, 20.5); ctx.lineTo(14.5, 15.5);
        ctx.lineTo(7, 16); ctx.lineTo(13, 11.5); ctx.lineTo(8, 6); ctx.lineTo(15, 8);
        ctx.closePath(); ctx.fill();
        break;
    }
    ctx.restore();
  }

  function drawArrowhead(ctx, fromX, fromY, toX, toY, size, color) {
    const a = angleTo(fromX, fromY, toX, toY);
    ctx.save();
    ctx.translate(toX, toY);
    ctx.rotate(a);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, -size * 0.55);
    ctx.lineTo(-size * 0.72, 0);
    ctx.lineTo(-size, size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // --- Utilities ---
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const angleTo = (x1, y1, x2, y2) => Math.atan2(y2 - y1, x2 - x1);

  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  }

  function normalizeAngleDiff(target, current) {
    let d = target - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function segPointClosest(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - x1) * dx + (py - y1) * dy) / lenSq : 0;
    t = clamp(t, 0, 1);
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return { x: cx, y: cy, d: Math.hypot(px - cx, py - cy), t };
  }

  function segIntersectsCircle(x1, y1, x2, y2, cx, cy, r) {
    return segPointClosest(cx, cy, x1, y1, x2, y2).d <= r;
  }

  function segIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return true;
    }
    return false;
  }

  function createPaperPatternCanvas() {
    const c = document.createElement('canvas');
    c.width = 180;
    c.height = 180;
    const g = c.getContext('2d');
    g.fillStyle = COLORS.paper;
    g.fillRect(0, 0, 180, 180);
    for (let i = 0; i < 650; i++) {
      const a = 0.02 + Math.random() * 0.04;
      g.fillStyle = Math.random() > 0.45 ? `rgba(115, 92, 58, ${a})` : `rgba(255, 250, 238, ${a * 1.4})`;
      g.fillRect(Math.random() * 180, Math.random() * 180, Math.random() * 2.2, Math.random() * 1.8);
    }
    g.strokeStyle = 'rgba(120, 98, 65, 0.045)';
    g.lineWidth = 0.8;
    for (let i = 0; i < 24; i++) {
      const x = Math.random() * 180, y = Math.random() * 180;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-18, 18), y + rand(-10, 10)); g.stroke();
    }
    return c;
  }

  // --- Map Generation with Seeded PRNG, 3 Map Sizes, Flat Lane Corridor & Road Graph ---
  function generateMap(seed = 'CLASSIC', sizeId = 'standard', mode = 'frontlines') {
    const preset = applyMapDimensions(sizeId, mode);
    const normSeed = String(seed || 'CLASSIC').trim().toUpperCase() || 'CLASSIC';

    // Flat single-lane corridor map (v1.5.10): no hills, inline sectors, straight central road
    if (mode === 'lane') {
      const rng = createRng(`${normSeed}:lane:${preset.id}`);
      const laneThemes = [
        { id: 'highway',    name: '直道走廊', sectorNames: ['西哨卡口', '公路桥头', '中央街口', '东段工事', '前线货站'] },
        { id: 'trenchline', name: '堑壕平线', sectorNames: ['一号防线', '前沿壕沟', '焦土中央', '反斜面阵地', '东翼掩体'] },
        { id: 'rail',       name: '铁道直廊', sectorNames: ['西信号所', '调车咽喉', '中央站台', '机务段', '东道口'] }
      ];
      const theme = rng.pick(laneThemes);
      const midY = Math.round(WORLD_H / 2);
      const margin = 46;
      const hqs = {
        blue: { id: 'HQ_B', x: 96, y: midY },
        red:  { id: 'HQ_R', x: WORLD_W - 96, y: midY }
      };

      const fracs = preset.sectorCount === 5 ? [0.22, 0.36, 0.50, 0.64, 0.78] : [0.28, 0.50, 0.72];
      const ids = preset.sectorCount === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C'];
      const greeks = preset.sectorCount === 5 ? ['α', 'β', 'γ', 'δ', 'ε'] : ['α', 'β', 'γ'];
      const capR = preset.id === 'small' ? 76 : 82;
      const sectors = fracs.map((fx, i) => ({
        id: ids[i],
        name: `${greeks[i]} ${theme.sectorNames[i] || `防线${i + 1}`}`,
        x: Math.round(WORLD_W * fx),
        y: midY,
        radius: capR,
        owner: null,
        capture: 0,
        connected: { blue: false, red: false }
      }));

      const roadEdges = [];
      const chainNodes = [
        { id: 'HQ_B', x: hqs.blue.x, y: midY },
        ...sectors.map((s) => ({ id: s.id, x: s.x, y: midY })),
        { id: 'HQ_R', x: hqs.red.x, y: midY }
      ];
      for (let i = 0; i < chainNodes.length - 1; i++) {
        const a = chainNodes[i], b = chainNodes[i + 1];
        roadEdges.push({
          id: `${a.id.toLowerCase()}_${b.id.toLowerCase()}`,
          from: a.id,
          to: b.id,
          width: 32,
          pts: [
            { x: a.x, y: midY },
            { x: Math.round((a.x + b.x) / 2), y: midY + Math.round(rng.range(-5, 5)) },
            { x: b.x, y: midY }
          ]
        });
      }

      const bldgLabels = ['路哨', '值班室', '砖房', '仓库', '门房', '变电站', '修理间', '调度亭', '营房', '车库'];
      const buildings = [];
      let bid = 1;
      const isClear = (x, y, w, h) => {
        if (x < 170 || x + w > WORLD_W - 170) return false;
        if (y < margin + 10 || y + h > WORLD_H - margin - 10) return false;
        // Keep central highway clear for armor & trucks
        if (y < midY + 34 && y + h > midY - 34) return false;
        return !buildings.some((b) => !(x + w + 24 < b.x || x > b.x + b.w + 24 || y + h + 18 < b.y || y > b.y + b.h + 18));
      };
      const addBldg = (x, y, w, h, hp, kind = 'house', label = null) => {
        buildings.push({
          id: bid++, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h),
          hp, maxHp: hp, kind, owner: null, label: label || rng.pick(bldgLabels), state: 'intact', occupants: []
        });
      };

      // Roadside flank buildings along north & south shoulders of sectors
      for (const sec of sectors) {
        const sides = rng.chance(0.5) ? [-1, 1] : [1, -1];
        for (let k = 0; k < 2; k++) {
          const w = rng.range(52, 66);
          const h = rng.range(34, 42);
          const side = sides[k];
          const x = sec.x + rng.range(-58, 58) - w / 2;
          const y = side < 0 ? midY - rng.range(48, 72) - h : midY + rng.range(46, 68);
          if (isClear(x, y, w, h)) addBldg(x, y, w, h, rng.int(135, 180));
        }
      }
      for (let t = 0; t < preset.extraBldgs * 10; t++) {
        if (buildings.length >= sectors.length * 2 + preset.extraBldgs) break;
        const w = rng.range(48, 64), h = rng.range(34, 40);
        const side = rng.chance(0.5) ? -1 : 1;
        const x = rng.range(210, WORLD_W - 210) - w / 2;
        const y = side < 0 ? midY - rng.range(48, 76) - h : midY + rng.range(46, 70);
        if (isClear(x, y, w, h)) addBldg(x, y, w, h, rng.int(130, 170));
      }

      // Permanent flank bunkers near key corridor sectors (1 on small, 2 on standard/large)
      const bunkerTarget = preset.id === 'small' ? 1 : 2;
      const bunkerLabels = ['1号廊道堡垒', '2号咽喉堡垒'];
      const bAnchors = preset.sectorCount === 5 ? [sectors[1], sectors[3]] : [sectors[1], sectors[0]];
      let bp = 0;
      for (let i = 0; i < bunkerTarget; i++) {
        const anc = bAnchors[i % bAnchors.length];
        for (let t = 0; t < 20; t++) {
          const w = 44, h = 34;
          const side = (i + t) % 2 === 0 ? -1 : 1;
          const bx = anc.x + (i % 2 === 0 ? -1 : 1) * rng.range(32, 86) - w / 2;
          const by = side < 0 ? midY - 42 - h - rng.range(0, 22) : midY + 42 + rng.range(0, 22);
          if (isClear(bx, by, w, h)) {
            addBldg(bx, by, w, h, 340, 'bunker_perm', bunkerLabels[bp] || `永备堡垒${bp + 1}`);
            bp++;
            break;
          }
        }
      }

      // Transverse frontal cover walls perpendicular to the push axis
      const walls = [];
      let wid = 1;
      for (const sec of sectors) {
        for (const side of [-1, 1]) {
          const wx = Math.round(sec.x + rng.range(-78, 78));
          const len = Math.round(rng.range(44, 62));
          const y1 = side < 0 ? Math.max(margin + 14, midY - 38 - len) : Math.min(WORLD_H - margin - 14 - len, midY + 38);
          const y2 = y1 + len;
          if (buildings.some((b) => wx > b.x - 14 && wx < b.x + b.w + 14 && y2 > b.y - 8 && y1 < b.y + b.h + 8)) continue;
          walls.push({ id: wid++, x1: wx, y1, x2: wx, y2 });
        }
      }

      // Small edge groves hugging top & bottom corridor borders
      const trees = [];
      let tid = 1;
      for (let c = 0; c < preset.treeClusters; c++) {
        const ax = rng.range(180, WORLD_W - 180);
        const topEdge = c % 2 === 0;
        const n = rng.int(3, 5);
        for (let i = 0; i < n; i++) {
          const tx = clamp(ax + rng.range(-65, 65), 140, WORLD_W - 140);
          const ty = topEdge ? rng.range(margin + 14, margin + 46) : rng.range(WORLD_H - margin - 46, WORLD_H - margin - 14);
          if (buildings.some((b) => tx > b.x - 16 && tx < b.x + b.w + 16 && ty > b.y - 16 && ty < b.y + b.h + 16)) continue;
          trees.push({ id: tid++, x: Math.round(tx), y: Math.round(ty), r: 10 + (tid % 5), fallen: false, fallAngle: (tid * 1.1) % Math.PI });
        }
      }

      return {
        seed: normSeed, sizeId: preset.id, isLane: true, corridorMargin: margin,
        themeName: theme.name, width: WORLD_W, height: WORLD_H,
        hills: [], roadEdges, sectors, buildings, walls, trees, hqs
      };
    }

    // Preserve exact original classic map for legacy v1.2/v1.3/v1.4 saves
    if (normSeed === 'CLASSIC' && preset.id === 'standard') {
      const hills = [
        { x: 460, y: 245, rx: 195, ry: 120, rings: 3, elev: 138, rot: -0.25 },
        { x: 1120, y: 230, rx: 170, ry: 110, rings: 3, elev: 128, rot: 0.3 },
        { x: 350, y: 740, rx: 185, ry: 115, rings: 2, elev: 120, rot: 0.18 },
        { x: 1090, y: 750, rx: 210, ry: 125, rings: 3, elev: 134, rot: -0.15 },
        { x: 800, y: 500, rx: 150, ry: 95, rings: 2, elev: 114, rot: 0.05 }
      ];
      const hqs = {
        blue: { id: 'HQ_B', x: 115, y: 500 },
        red: { id: 'HQ_R', x: 1485, y: 500 }
      };
      const sectors = [
        { id: 'A', name: 'α 农庄高地', x: 540, y: 290, radius: 92, owner: null, capture: 0, connected: { blue: false, red: false } },
        { id: 'B', name: 'β 十字街区', x: 800, y: 500, radius: 98, owner: null, capture: 0, connected: { blue: false, red: false } },
        { id: 'C', name: 'γ 铁路货场', x: 1060, y: 710, radius: 92, owner: null, capture: 0, connected: { blue: false, red: false } }
      ];
      const roadEdges = [
        { id: 'hb_b', from: 'HQ_B', to: 'B', width: 30, pts: [{ x: 115, y: 500 }, { x: 420, y: 495 }, { x: 800, y: 500 }] },
        { id: 'hb_a', from: 'HQ_B', to: 'A', width: 20, pts: [{ x: 115, y: 500 }, { x: 310, y: 390 }, { x: 540, y: 290 }] },
        { id: 'a_b',  from: 'A', to: 'B', width: 18, pts: [{ x: 540, y: 290 }, { x: 745, y: 375 }, { x: 800, y: 500 }] },
        { id: 'b_c',  from: 'B', to: 'C', width: 18, pts: [{ x: 800, y: 500 }, { x: 895, y: 635 }, { x: 1060, y: 710 }] },
        { id: 'b_hr', from: 'B', to: 'HQ_R', width: 30, pts: [{ x: 800, y: 500 }, { x: 1180, y: 506 }, { x: 1485, y: 500 }] },
        { id: 'c_hr', from: 'C', to: 'HQ_R', width: 20, pts: [{ x: 1060, y: 710 }, { x: 1280, y: 625 }, { x: 1485, y: 500 }] },
        { id: 'a_hr', from: 'A', to: 'HQ_R', width: 16, pts: [{ x: 540, y: 290 }, { x: 980, y: 270 }, { x: 1310, y: 380 }, { x: 1485, y: 500 }] }
      ];
      const buildings = [
        { id: 1, x: 470, y: 235, w: 62, h: 38, hp: 160, maxHp: 160, label: '粮仓' },
        { id: 2, x: 585, y: 245, w: 54, h: 34, hp: 140, maxHp: 140, label: '农舍' },
        { id: 3, x: 718, y: 416, w: 58, h: 42, hp: 180, maxHp: 180, label: '北楼' },
        { id: 4, x: 828, y: 418, w: 64, h: 40, hp: 190, maxHp: 190, label: '邮政' },
        { id: 5, x: 716, y: 544, w: 62, h: 44, hp: 185, maxHp: 185, label: '诊所' },
        { id: 6, x: 830, y: 546, w: 60, h: 42, hp: 180, maxHp: 180, label: '百货' },
        { id: 7, x: 990, y: 640, w: 72, h: 36, hp: 180, maxHp: 180, label: '仓库' },
        { id: 8, x: 1096, y: 730, w: 66, h: 38, hp: 170, maxHp: 170, label: '调度' },
        { id: 9, x: 360, y: 535, w: 52, h: 36, hp: 140, maxHp: 140, label: '门房' },
        { id: 10, x: 1190, y: 425, w: 56, h: 38, hp: 150, maxHp: 150, label: '水泵' },
        { id: 11, x: 615, y: 690, w: 54, h: 36, hp: 140, maxHp: 140, label: '工棚' },
        { id: 12, x: 955, y: 270, w: 52, h: 34, hp: 140, maxHp: 140, label: '哨屋' },
        { id: 13, x: 560, y: 478, w: 44, h: 36, hp: 340, maxHp: 340, kind: 'bunker_perm', label: '1号永备堡垒' },
        { id: 14, x: 996, y: 478, w: 44, h: 36, hp: 340, maxHp: 340, kind: 'bunker_perm', label: '2号咽喉堡垒' }
      ].map((b) => ({ kind: 'house', owner: null, ...b, state: 'intact', occupants: [] }));
      const walls = [
        { x1: 635, y1: 455, x2: 635, y2: 550 },
        { x1: 965, y1: 450, x2: 965, y2: 548 },
        { x1: 495, y1: 370, x2: 575, y2: 370 },
        { x1: 1020, y1: 572, x2: 1110, y2: 572 },
        { x1: 450, y1: 605, x2: 450, y2: 680 },
        { x1: 1150, y1: 295, x2: 1150, y2: 365 },
        { x1: 690, y1: 330, x2: 765, y2: 330 },
        { x1: 830, y1: 665, x2: 910, y2: 665 }
      ].map((w, i) => ({ ...w, id: i + 1 }));
      const trees = [];
      const anchors = [
        { x: 250, y: 220, n: 6, r: 95 }, { x: 320, y: 760, n: 6, r: 105 },
        { x: 650, y: 185, n: 5, r: 85 }, { x: 890, y: 205, n: 5, r: 85 },
        { x: 1320, y: 245, n: 6, r: 95 }, { x: 1290, y: 785, n: 6, r: 105 },
        { x: 755, y: 780, n: 5, r: 95 }, { x: 460, y: 425, n: 4, r: 58 },
        { x: 1125, y: 555, n: 4, r: 58 }
      ];
      let tid = 1;
      for (const a of anchors) {
        for (let i = 0; i < a.n; i++) {
          const ang = (i / a.n) * Math.PI * 2 + (tid * 0.7);
          const rad = 18 + ((tid * 37) % Math.max(20, a.r - 18));
          const x = clamp(a.x + Math.cos(ang) * rad, 70, WORLD_W - 70);
          const y = clamp(a.y + Math.sin(ang) * rad, 70, WORLD_H - 70);
          if (Math.abs(y - 500) < 42) continue;
          if (buildings.some((b) => x > b.x - 20 && x < b.x + b.w + 20 && y > b.y - 20 && y < b.y + b.h + 20)) continue;
          trees.push({ id: tid++, x, y, r: 12 + (tid % 7), fallen: false, fallAngle: (tid * 1.1) % Math.PI });
        }
      }
      return { seed: 'CLASSIC', sizeId: 'standard', themeName: '经典十字街区', width: WORLD_W, height: WORLD_H, hills, roadEdges, sectors, buildings, walls, trees, hqs };
    }

    // Seeded Procedural Generation (supports small / standard / large)
    const rng = createRng(`${normSeed}:${preset.id}`);
    const themes = [
      { id: 'valley',   name: '谷地公路', elevBias: 0,  treeMult: 1.0,  bldgBonus: 0, sectorNames: ['农庄高地', '十字街区', '河谷村落', '桥头隘口', '林间道口'] },
      { id: 'ridge',    name: '高地脊线', elevBias: 14, treeMult: 0.85, bldgBonus: 0, sectorNames: ['北岭哨所', '中央鞍部', '南坡阵地', '雷达高地', '烽火台'] },
      { id: 'woodland', name: '林间村落', elevBias: -4, treeMult: 1.35, bldgBonus: 1, sectorNames: ['林场木屋', '溪边小镇', '猎人营地', '锯木厂', '护林站'] },
      { id: 'railyard', name: '铁路枢纽', elevBias: 2,  treeMult: 0.72, bldgBonus: 2, sectorNames: ['北货运场', '枢纽站台', '编组仓库', '信号塔', '南维修库'] }
    ];
    const theme = rng.pick(themes);
    const scaleX = WORLD_W / 1600;
    const scaleY = WORLD_H / 1000;

    // 1. HQs
    const hqShift = rng.range(-0.07, 0.07);
    const hqs = {
      blue: { id: 'HQ_B', x: Math.round(WORLD_W * 0.072), y: Math.round(WORLD_H * (0.50 + hqShift)) },
      red:  { id: 'HQ_R', x: Math.round(WORLD_W * 0.928), y: Math.round(WORLD_H * (0.50 - hqShift)) }
    };

    // 2. Sectors (3 for small/standard, 5 for large)
    const namePool = theme.sectorNames.slice();
    const pickSecName = (greek) => {
      const idx = Math.floor(rng.next() * namePool.length);
      return `${greek} ${namePool.splice(idx, 1)[0] || '要点'}`;
    };
    const sectors = [];
    const capR = preset.id === 'small' ? 84 : (preset.id === 'large' ? 98 : 92);
    if (preset.sectorCount === 5) {
      const j = (v, r) => Math.round(clamp(v + rng.range(-r, r), 160, WORLD_H - 160));
      const jx = (v, r) => Math.round(clamp(v + rng.range(-r, r), 340, WORLD_W - 340));
      sectors.push(
        { id: 'A', name: pickSecName('α'), x: jx(WORLD_W * 0.30, 55), y: j(WORLD_H * 0.25, 45), radius: capR - 6, owner: null, capture: 0, connected: { blue: false, red: false } },
        { id: 'C', name: pickSecName('γ'), x: jx(WORLD_W * 0.31, 55), y: j(WORLD_H * 0.75, 45), radius: capR - 6, owner: null, capture: 0, connected: { blue: false, red: false } },
        { id: 'B', name: pickSecName('β'), x: jx(WORLD_W * 0.50, 60), y: j(WORLD_H * 0.50, 55), radius: capR + 4, owner: null, capture: 0, connected: { blue: false, red: false } },
        { id: 'D', name: pickSecName('δ'), x: jx(WORLD_W * 0.69, 55), y: j(WORLD_H * 0.26, 45), radius: capR - 6, owner: null, capture: 0, connected: { blue: false, red: false } },
        { id: 'E', name: pickSecName('ε'), x: jx(WORLD_W * 0.70, 55), y: j(WORLD_H * 0.74, 45), radius: capR - 6, owner: null, capture: 0, connected: { blue: false, red: false } }
      );
    } else {
      const flip = rng.chance(0.5);
      const ay = flip ? rng.range(0.66, 0.77) : rng.range(0.23, 0.34);
      const cy = flip ? rng.range(0.23, 0.34) : rng.range(0.66, 0.77);
      sectors.push(
        { id: 'A', name: pickSecName('α'), x: Math.round(WORLD_W * rng.range(0.30, 0.38)), y: Math.round(WORLD_H * ay), radius: capR, owner: null, capture: 0, connected: { blue: false, red: false } },
        { id: 'B', name: pickSecName('β'), x: Math.round(WORLD_W * rng.range(0.46, 0.54)), y: Math.round(WORLD_H * rng.range(0.42, 0.58)), radius: capR + 6, owner: null, capture: 0, connected: { blue: false, red: false } },
        { id: 'C', name: pickSecName('γ'), x: Math.round(WORLD_W * rng.range(0.62, 0.70)), y: Math.round(WORLD_H * cy), radius: capR, owner: null, capture: 0, connected: { blue: false, red: false } }
      );
    }

    // 3. Connected Supply Road Graph
    const nodePos = { HQ_B: hqs.blue, HQ_R: hqs.red };
    sectors.forEach((s) => { nodePos[s.id] = { x: s.x, y: s.y }; });
    const makeRoad = (id, from, to, width) => {
      const p1 = nodePos[from], p2 = nodePos[to];
      const ang = angleTo(p1.x, p1.y, p2.x, p2.y);
      const perp = ang + Math.PI / 2;
      const curve = rng.range(-52, 52) * Math.min(scaleX, scaleY);
      const mx = clamp(lerp(p1.x, p2.x, rng.range(0.40, 0.60)) + Math.cos(perp) * curve, 90, WORLD_W - 90);
      const my = clamp(lerp(p1.y, p2.y, rng.range(0.40, 0.60)) + Math.sin(perp) * curve, 80, WORLD_H - 80);
      return { id, from, to, width, pts: [{ x: p1.x, y: p1.y }, { x: Math.round(mx), y: Math.round(my) }, { x: p2.x, y: p2.y }] };
    };
    const roadEdges = [];
    if (preset.sectorCount === 5) {
      roadEdges.push(
        makeRoad('hb_a', 'HQ_B', 'A', 20),
        makeRoad('hb_b', 'HQ_B', 'B', 28),
        makeRoad('hb_c', 'HQ_B', 'C', 20),
        makeRoad('a_b', 'A', 'B', 18),
        makeRoad('c_b', 'C', 'B', 18),
        makeRoad('a_d', 'A', 'D', 18),
        makeRoad('c_e', 'C', 'E', 18),
        makeRoad('b_d', 'B', 'D', 18),
        makeRoad('b_e', 'B', 'E', 18),
        makeRoad('d_hr', 'D', 'HQ_R', 20),
        makeRoad('b_hr', 'B', 'HQ_R', 28),
        makeRoad('e_hr', 'E', 'HQ_R', 20)
      );
    } else {
      roadEdges.push(
        makeRoad('hb_b', 'HQ_B', 'B', 28),
        makeRoad('hb_a', 'HQ_B', 'A', 20),
        makeRoad('a_b',  'A', 'B', 18),
        makeRoad('b_c',  'B', 'C', 18),
        makeRoad('b_hr', 'B', 'HQ_R', 28),
        makeRoad('c_hr', 'C', 'HQ_R', 20),
        rng.chance(0.5) ? makeRoad('a_hr', 'A', 'HQ_R', 16) : makeRoad('hb_c', 'HQ_B', 'C', 16)
      );
    }

    // 4. Hills (elevations biased by terrain theme)
    const hills = [];
    for (let i = 0; i < preset.hillCount; i++) {
      const cx = i === 0 ? sectors[0].x : (i === 1 && sectors.length > 2 ? sectors[2].x : rng.range(WORLD_W * 0.17, WORLD_W * 0.83));
      const cy = i === 0 ? sectors[0].y : (i === 1 && sectors.length > 2 ? sectors[2].y : rng.range(WORLD_H * 0.16, WORLD_H * 0.84));
      const isMid = Math.abs(cx - WORLD_W / 2) < WORLD_W * 0.22;
      const baseElev = theme.id === 'ridge' && isMid ? rng.int(132, 148) : rng.int(114, 140) + theme.elevBias;
      hills.push({
        x: Math.round(clamp(cx + rng.range(-75, 75), 110, WORLD_W - 110)),
        y: Math.round(clamp(cy + rng.range(-60, 60), 100, WORLD_H - 100)),
        rx: Math.round(rng.range(135, 225) * clamp(scaleX, 0.8, 1.25)),
        ry: Math.round(rng.range(85, 132) * clamp(scaleY, 0.8, 1.25)),
        rings: rng.int(2, 3),
        elev: clamp(baseElev, 110, 152),
        rot: rng.range(-0.55, 0.55)
      });
    }

    // 5. Buildings (around each sector + roadside outposts, strictly non-overlapping)
    const bldgLabels = ['粮仓', '农舍', '北楼', '邮政', '诊所', '百货', '仓库', '调度', '门房', '水泵', '工棚', '哨屋', '变电站', '修理厂', '信号塔', '营房', '砖窑', '车库'];
    const buildings = [];
    let bid = 1;
    const isBldgClear = (x, y, w, h) => {
      if (x < 75 || y < 65 || x + w > WORLD_W - 75 || y + h > WORLD_H - 65) return false;
      const cx = x + w / 2, cy = y + h / 2;
      if (dist(cx, cy, hqs.blue.x, hqs.blue.y) < 120 || dist(cx, cy, hqs.red.x, hqs.red.y) < 120) return false;
      if (sectors.some((s) => dist(cx, cy, s.x, s.y) < 42)) return false;
      return !buildings.some((b) => !(x + w + 22 < b.x || x > b.x + b.w + 22 || y + h + 22 < b.y || y > b.y + b.h + 22));
    };
    const addBuilding = (x, y, w, h, hp, kind = 'house', customLabel = null) => {
      buildings.push({
        id: bid++,
        x: Math.round(x), y: Math.round(y),
        w: Math.round(w), h: Math.round(h),
        hp, maxHp: hp,
        kind,
        owner: null,
        label: customLabel || rng.pick(bldgLabels),
        state: 'intact',
        occupants: []
      });
    };
    for (const sec of sectors) {
      const want = (sec.id === 'B' ? 3 : 2) + (theme.bldgBonus > 0 && rng.chance(0.55) ? 1 : 0);
      let placed = 0;
      for (let t = 0; t < 24 && placed < want; t++) {
        const w = rng.range(52, theme.id === 'railyard' ? 76 : 66);
        const h = rng.range(34, 46);
        const ang = (placed / want) * Math.PI * 2 + rng.range(-0.6, 0.6);
        const d = rng.range(58, sec.radius + 14);
        const bx = sec.x + Math.cos(ang) * d - w / 2;
        const by = sec.y + Math.sin(ang) * d - h / 2;
        if (isBldgClear(bx, by, w, h)) {
          addBuilding(bx, by, w, h, rng.int(140, 195));
          placed++;
        }
      }
    }
    const extraTarget = preset.extraBldgs + theme.bldgBonus;
    for (let t = 0; t < extraTarget * 10 && buildings.length < sectors.length * 2 + extraTarget + 2; t++) {
      const rd = rng.pick(roadEdges);
      const mid = rd.pts[1];
      const w = rng.range(50, 68);
      const h = rng.range(34, 44);
      const bx = mid.x + rng.range(-85, 85) - w / 2;
      const by = mid.y + rng.range(-75, 75) - h / 2;
      if (isBldgClear(bx, by, w, h)) {
        addBuilding(bx, by, w, h, rng.int(135, 175));
      }
    }

    // Permanent concrete bunkers at key hubs / chokepoints (v1.5.4)
    const bunkerTarget = preset.id === 'small' ? 1 : (preset.id === 'large' ? 3 : 2);
    const bunkerLabels = ['1号永备堡垒', '2号咽喉堡垒', '3号高地碉堡'];
    const secOrdered = sectors.slice().sort((a, b) => (b.id === 'B' ? 1 : 0) - (a.id === 'B' ? 1 : 0));
    let bunkersPlaced = 0;
    for (let i = 0; i < bunkerTarget; i++) {
      const anchor = secOrdered[i % secOrdered.length];
      let placed = false;
      for (let t = 0; t < 28 && !placed; t++) {
        const w = 44, h = 36;
        const ang = (i * 2.1) + rng.range(-0.9, 0.9) + t * 0.45;
        const rad = rng.range(64, anchor.radius + 48);
        const bx = anchor.x + Math.cos(ang) * rad - w / 2;
        const by = anchor.y + Math.sin(ang) * rad - h / 2;
        if (isBldgClear(bx, by, w, h)) {
          addBuilding(bx, by, w, h, 340, 'bunker_perm', bunkerLabels[bunkersPlaced] || `永备堡垒${bunkersPlaced + 1}`);
          bunkersPlaced++;
          placed = true;
        }
      }
    }

    // 6. Directional Cover Walls
    const walls = [];
    const wallTarget = preset.id === 'small' ? 6 : (preset.id === 'large' ? 12 : 8);
    let wid = 1;
    for (let t = 0; t < wallTarget * 8 && walls.length < wallTarget; t++) {
      const sec = rng.pick(sectors);
      const ang = rng.range(0, Math.PI * 2);
      const distOut = sec.radius + rng.range(18, 72);
      const mx = clamp(sec.x + Math.cos(ang) * distOut, 110, WORLD_W - 110);
      const my = clamp(sec.y + Math.sin(ang) * distOut, 95, WORLD_H - 95);
      const vert = Math.abs(Math.cos(ang)) > 0.55;
      const len = rng.range(65, 96);
      const x1 = Math.round(vert ? mx : mx - len / 2);
      const y1 = Math.round(vert ? my - len / 2 : my);
      const x2 = Math.round(vert ? mx : mx + len / 2);
      const y2 = Math.round(vert ? my + len / 2 : my);
      if (buildings.some((b) => mx > b.x - 16 && mx < b.x + b.w + 16 && my > b.y - 16 && my < b.y + b.h + 16)) continue;
      if (dist(mx, my, hqs.blue.x, hqs.blue.y) < 120 || dist(mx, my, hqs.red.x, hqs.red.y) < 120) continue;
      walls.push({ id: wid++, x1, y1, x2, y2 });
    }

    // 7. Tree Groves
    const trees = [];
    const clusters = Math.max(4, Math.round(preset.treeClusters * theme.treeMult));
    let tid = 1;
    for (let c = 0; c < clusters; c++) {
      const ax = rng.range(140, WORLD_W - 140);
      const ay = rng.range(110, WORLD_H - 110);
      if (dist(ax, ay, hqs.blue.x, hqs.blue.y) < 130 || dist(ax, ay, hqs.red.x, hqs.red.y) < 130) continue;
      const n = rng.int(4, 6);
      const spread = rng.range(58, 102);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + rng.range(-0.35, 0.35);
        const rad = rng.range(18, spread);
        const x = clamp(ax + Math.cos(ang) * rad, 65, WORLD_W - 65);
        const y = clamp(ay + Math.sin(ang) * rad, 65, WORLD_H - 65);
        if (sectors.some((s) => dist(x, y, s.x, s.y) < 42)) continue;
        if (buildings.some((b) => x > b.x - 20 && x < b.x + b.w + 20 && y > b.y - 20 && y < b.y + b.h + 20)) continue;
        trees.push({ id: tid++, x: Math.round(x), y: Math.round(y), r: Math.round(rng.range(12, 18)), fallen: false, fallAngle: rng.range(0, Math.PI) });
      }
    }

    return { seed: normSeed, sizeId: preset.id, themeName: theme.name, width: WORLD_W, height: WORLD_H, hills, roadEdges, sectors, buildings, walls, trees, hqs };
  }

  // --- Macro AI Commander Profiles & Labels ---
  const DIFFICULTY_PROFILES = {
    recruit: { name: '新兵', tick: 2.8, incomeMult: 0.82, flankChance: 0.20, fortifyBias: 0.35, reconSync: 0.45 },
    veteran: { name: '老练', tick: 1.9, incomeMult: 0.96, flankChance: 0.55, fortifyBias: 0.70, reconSync: 0.80 },
    elite:   { name: '精锐', tick: 1.3, incomeMult: 1.08, flankChance: 0.80, fortifyBias: 0.92, reconSync: 0.98 }
  };

  const POSTURE_LABELS = {
    EXPAND: '开局抢点',
    ASSAULT: '集结突破',
    FLANK_CUT: '迂回断补',
    DEFEND_FORTIFY: '固守反击',
    REGROUP_RESUPPLY: '休整补弹'
  };

  const SAVE_PREFIX = 'defilade_paper_save_v1_';
  const SAVE_SLOTS = [
    { key: 'auto', name: '自动存档', isAuto: true },
    { key: 'slot1', name: '手动槽位 1', isAuto: false },
    { key: 'slot2', name: '手动槽位 2', isAuto: false },
    { key: 'slot3', name: '手动槽位 3', isAuto: false }
  ];

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stripStealthEmoji(str) {
    return String(str ?? '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
      .replace(/[⤳↥◈✈◉✹⌖◎]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // Faction-authentic first-person soldier & commander radio chatter
  const RADIO_LINES = {
    west: {
      cmd_EXPAND: ['各班按战术间隔推进，先控关键路口。', 'Bravo、Charlie 分头前压，侦察跟进。'],
      cmd_ASSAULT: ['火力组压制正面，突击组沿侧翼切入！', '目标确认，准备交替掩护强推。'],
      cmd_FLANK_CUT: ['派机动组绕侧翼，切断对方补给公路！', '避免正面硬耗，从外环抄他们后路。'],
      cmd_DEFEND_FORTIFY: ['转入防御，依托建筑窗口和散兵坑卡住通道。', '守住当前连通线，医疗组靠前待命。'],
      cmd_REGROUP_RESUPPLY: ['弹药偏低，各班有序后撤至连通据点补给。', '暂停推进，等补给车到位后再打！'],
      move: ['Alpha 收到，正在转移！', '明白，按路线交替推进。'],
      attack: ['已锁定目标，火力覆盖！', '收到，压制那组敌军！'],
      flanked: ['侧翼暴露！快转掩体方向！', '侧面来子弹了，重新找掩蔽！'],
      low_ammo: ['主弹药见底，申请补给车支援！', '快没子弹了，转节约点射！'],
      empty_ammo: ['卡膛无弹！掩护我后撤装弹！', '打空了！立刻往补给点退！'],
      smoke: ['烟雾弹出膛，掩护转移！', '放烟断视线，快动起来！'],
      foxhole: ['工兵铲就绪，原地挖散兵坑！', '正在掘坑加固防御角度。'],
      rope: ['抓紧绳子！把你拖回掩体！', '别慌，拉你进来包扎！'],
      evac: ['伤员送抵安全区，申请票数核销！', '担架交接完成，保住兄弟了！'],
      recon: ['侦察机升空，正在扫描目标扇区。', '空中视角就位，可以校准迫击炮！'],
      garrison: ['已进楼占领射击窗口！', '窗口架枪完毕，视野良好。'],
      tank_contact: ['前方目视重型坦克！呼叫反甲和 FPV！', '发现敌方主战坦克，注意隐蔽正面！'],
      fpv_launch: ['FPV 穿越机升空！锁定敌军目标俯冲！', '已切自爆模式，盯紧对方坦克顶甲！'],
      fpv_intercept: ['防空锁定！成功凌空拦截敌方 FPV！', '毒刺击落来袭无人机，空域暂安全！'],
      airstrike_call: ['空袭航线已上传，请求精确制导航弹！', 'CAS 攻击机已起飞，注意低空规避！'],
      airstrike_in: ['⚠️ 发现敌方空袭/导弹预警，防空就位！', '快找掩体！敌方空中打击来袭！'],
      repair: ['战地抢修完成，车辆装甲已恢复！', '扳手焊枪搞定，坦克可以重新前压！'],
      embark: ['全班登车完毕，装甲突击就绪！', '上车了！送我们切进侧翼！'],
      armor_flank: ['侧后装甲被打了！快调转车头！', '侧甲告警！注意保护车体侧面！']
    },
    east: {
      cmd_EXPAND: ['各排全速展开，抢占高地与交通枢纽！', '先期控制要点，确保补给公路畅通。'],
      cmd_ASSAULT: ['重机枪压制，步战车前压，全线突破！', '坚决拿下目标据点，不给敌喘息！'],
      cmd_FLANK_CUT: ['突击组侧翼穿插，截断敌军后勤线！', '迂回包抄敌侧，砸掉他们的补给车！'],
      cmd_DEFEND_FORTIFY: ['全员就地转守，工兵立刻掘壕加固！', '死守当前防线，炮火随时准备覆盖。'],
      cmd_REGROUP_RESUPPLY: ['前线弹药告急，后撤补弹整编！', '注意保持补给连通，重机枪控速点射！'],
      move: ['收到，坚决执行！', '明白，全速向目标开进！'],
      attack: ['开火压制！打掉他们！', '锁定敌军，集中火力！'],
      flanked: ['侧翼受敌！立即调整射界！', '被绕后了，向右翼撤掩体！'],
      low_ammo: ['弹药告急，请求补给车抵近！', '重火力太吃弹了，快送补给！'],
      empty_ammo: ['弹药耗尽！请求撤回补弹！', '打光了，无法继续压制！'],
      smoke: ['施放烟雾，遮蔽敌观察哨！', '拉起烟幕，准备换位！'],
      foxhole: ['工兵抵近掘壕，马上加固完成！', '原地挖坑，架好射击方向！'],
      rope: ['抓住绳索，老子拉你回来！', '顶住火力，把伤员拖进坑里！'],
      evac: ['重伤员已后送交接，归队待命！', '救护组完成任务，伤员安全！'],
      recon: ['侦察机就位，准备引导重炮覆盖！', '空中回传目标坐标，请炮兵校准！'],
      garrison: ['已占领建筑，依托墙体设防！', '楼内阵地构筑完毕！'],
      defuse: ['发现路边炸弹，排雷小组上！', 'IED 已安全拆除，道路恢复通行！'],
      tank_contact: ['目视敌方坦克！请求重炮与导弹锁定！', '敌坦抵近，准备打侧面装甲！'],
      fpv_launch: ['自爆 FPV 已起飞，扑向敌方装甲！', '穿越机直奔目标，等待起爆！'],
      fpv_intercept: ['针式防空发射！凌空打爆敌 FPV！', '防空网生效，敌无人机已击落！'],
      airstrike_call: ['伊斯坎德尔战术导弹点火！附带火箭齐射！', '导弹坐标已确认，准备夷平目标！'],
      airstrike_in: ['⚠️ 敌方空袭警报！全员疏散防空！', '防空哨报警，拦截敌方空中打击！'],
      repair: ['工兵焊补完毕，装甲重新满状态！', '履带与装甲修复，继续推进！'],
      embark: ['摩步班全员上车，关舱门开进！', '步战车载人完毕，准备突破！'],
      armor_flank: ['侧翼中弹！立刻旋转正面装甲对敌！', '后部装甲受击，工兵跟上抢修！']
    },
    rebels: {
      cmd_EXPAND: ['弟兄们散开走林子，先摸过去占点！', '动起来，趁对面没站稳先占高地！'],
      cmd_ASSAULT: ['别管那么多了，绕侧面冲一波！', '压过去！手雷和 RPG 都准备好！'],
      cmd_FLANK_CUT: ['钻小路抄他们后路，专砸补给卡车！', '爆破组把公路 IED 埋上，等肥羊上门！'],
      cmd_DEFEND_FORTIFY: ['进屋子躲好，等他们靠近再打冷枪！', '依托废墟卡路口，省着点子弹！'],
      cmd_REGROUP_RESUPPLY: ['子弹快见底了，退回地道口歇口气！', '先撤下来拿弹药，别白给！'],
      move: ['行，绕林子摸过去！', '收到，脚步放轻！'],
      attack: ['开打！打完就换地方！', '瞄准那个家伙，干他！'],
      flanked: ['糟了，侧面有人摸过来了！', '快滚到墙另一边！'],
      low_ammo: ['没剩几发了，省着点打！', '快送点弹药过来，要哑火了！'],
      empty_ammo: ['空枪了！快溜回去拿子弹！', '一颗都不剩了，掩护我撤！'],
      smoke: ['丢烟！趁乱换个窝！', '烟起来了，赶紧钻过去！'],
      foxhole: ['快刨个坑趴着，炮火要来了！', '随便挖个掩体先顶着！'],
      rope: ['快拉老李进来，别丢下人！', '接着绳子，使劲往回爬！'],
      evac: ['人拉回地道口了，总算保住命！', '送回去了，弟兄安全！'],
      ied: ['货车快过来了，IED 埋好了！', '公路上埋了份大礼，坐等炸响！'],
      tunnel: ['地道口通了，等会直接从后面钻出来！', '暗道挖好，随时能偷家！'],
      garrison: ['钻进这栋破楼里伏击！', '窗台架好 RPG，等车队进来！'],
      tank_contact: ['大铁罐子来了！快放 FPV 和 RPG！', '躲开坦克正面，钻林子绕它屁股！'],
      fpv_launch: ['便宜改装机挂上炸药飞出去了！', '看我一发 FPV 掀翻对面炮塔！'],
      fpv_intercept: ['哼，打下来一架嗡嗡叫的小东西！', '防空筒子立功，干掉敌机了！'],
      airstrike_call: ['四架 FPV 蜂群一起放！扑烂他们坦克！', '无人机全军出击，给我狠狠砸！'],
      airstrike_in: ['⚠️ 头顶有飞机/导弹声！快钻屋子和地道！', '警报！对面大杀器过来了！'],
      repair: ['铁皮焊上了，这破车还能继续冲！', '敲敲打打修好了，省了辆车！'],
      embark: ['全挤上皮卡后斗，走起！', '坐稳了，冲过去就把人甩下来！'],
      armor_flank: ['哎哟侧面挨炸了！快调车头！', '侧甲破了，快躲进烟里！']
    }
  };

  // --- v1.5.3 Active Frontline Resupply Constants ---
  const RESUPPLY_COST = 35;
  const RESUPPLY_CD = 14;
  const SUPPLY_CRATE_LIFE = 45;
  const SUPPLY_CRATE_CHARGES = 3;
  const SUPPLY_CRATE_RADIUS = 95;

  // --- v1.5.4 Fortification & Doctrine Constants ---
  const BUNKER_COST = 50;
  const BUNKER_BUILD_TIME = 6.0;
  const MAX_FIELD_BUNKERS = 2;
  const TRENCH_LINK_DIST = 98;
  const DOCTRINE_LABELS = {
    west: '精确合成协同',
    east: '重炮装甲纵深',
    rebels: '游击破袭地道'
  };

  // --- v1.5.3–v1.5.4 Individual Soldier Identities & Rich Dialogue Banks ---
  const SOLDIER_NAMES = {
    west: {
      ranks: ['列兵', '上等兵', '下士', '中士'],
      names: ['米勒', '科尔', '雷耶斯', '沃克', '哈珀', '卡特', '布鲁克斯', '迪亚兹', '格雷', '帕克', '贝内特', '摩根', '弗罗斯特', '汉森', '凯利', '斯通']
    },
    east: {
      ranks: ['列兵', '上等兵', '下士', '军士长'],
      names: ['伊万诺夫', '沃尔科夫', '索科洛夫', '彼得罗夫', '莫罗佐夫', '库兹涅佐夫', '诺维科夫', '科兹洛夫', '奥尔洛夫', '格罗莫夫', '瓦西里耶夫', '费多罗夫', '扎哈罗夫', '马卡罗夫']
    },
    rebels: {
      ranks: ['', '', '', ''],
      names: ['老陈', '阿勇', '阿米尔', '巴沙尔', '老周', '铁柱', '哈桑', '塔里克', '阿强', '小马', '萨米', '凯末尔', '老李', '大刘', '法里德', '纳赛尔']
    }
  };

  function assignSoldierIdentity(factionId, isVehicle, slot = 0) {
    const pool = SOLDIER_NAMES[factionId] || SOLDIER_NAMES.west;
    const name = pick(pool.names);
    const rank = isVehicle ? '车长' : (slot === 0 ? (pool.ranks[3] || pool.ranks[0]) : pick(pool.ranks));
    const fullName = rank ? `${rank}${name}` : name;
    return { name, rank, fullName };
  }

  const SOLDIER_DIALOGUE = {
    west: {
      wounded_light: ['擦伤！我还能打！', '嘶——腿划开了，谁递下绷带！', '我中弹了！不算重，先压制对面！', '肩膀挨了一下，掩护我包扎！', '该死，碎屑崩脸上了！'],
      wounded_crit: ['医疗兵！我动不了了！', '别丢下我……血止不住了！', '腿断了！拉我回掩体！', '帮帮我，我想回家……', '快叫担架！我快看不清了！'],
      buddy_rescue_reply: ['撑住，{name}！抓紧我，这就拉你进来！', '别闭眼 {name}！我冲过来了，压制火力！', '{name} 别怕，烟雾遮上了，马上拖你走！', '坚持住 {name}，医疗包就在手里！', '抓稳绳子 {name}，一二三——拉！'],
      buddy_down: ['{name} 倒下了！妈的，给我打回去！', '不……{name}！医疗兵快看他！', '{name} 没回应了！全班提高警惕！', '该死，我们丢了 {name}……', '替 {name} 报仇，集中火力！'],
      near_miss: ['炮弹擦过去了！趴下！', '耳朵嗡嗡响！全员低头！', '靠，差点被掀飞！', '冲击波！检查有没有人挂彩！', '下一发要落这了，快换掩体！'],
      near_miss_reply: ['还喘气呢 {name}！别露头，等这轮过去！', '我没事 {name}，满嘴都是土！', '活着呢 {name}！靠紧墙根！', '耳鸣了 {name}，但这坑真结实！', '都别抬头 {name}，后面还有一发！'],
      panic_suppressed: ['压制太狠了，根本抬不起头！', '子弹全打在头顶上！发烟发烟！', '动不了！对面火力网封死了！', '我不敢探头，弹雨没停过！', '谁来打掉那个机枪手！'],
      fpv_warning: ['头顶！是 FPV 嗡嗡声！散开！', '无人机！快躲进屋子/散兵坑！', '听到桨叶声了，抬头看天！', '别扎堆！穿越机盯上我们了！', '防空！防空！上面有东西俯冲！'],
      fpv_reply: ['听见了 {name}！毒刺正在锁定！', '别慌 {name}，防空哨盯着空域！', '散开跑 {name}，我来打掉它！', '收到 {name}，准备拦截来袭目标！', '交给我 {name}，盯死那架铁苍蝇！'],
      tank_spotted: ['坦克！前方听到履带声了！', '目视重型坦克！别露正面！', '大铁块压过来了，呼叫标枪！', '敌坦抵近！大家贴紧掩体！', '坦克主炮转过来了，快卧倒！'],
      tank_reply: ['收到 {name}！反甲已锁定，等它露侧甲！', '交给我了 {name}，标枪准备攻顶！', '别硬拼 {name}，引它进反甲射界！', '看到了 {name}，呼叫 FPV 和空袭！', '盯紧炮塔 {name}，准备破甲！'],
      kill_infantry: ['倒了一个！继续压制！', '干净利落，目标清除！', '漂亮，那伙人缩回去了！', '打中了！换弹准备下个！', '少一个麻烦，保持阵型！'],
      kill_tank: ['打穿了！坦克冒烟殉爆了！', '炮塔飞天了！干得漂亮！', '敌坦报销，推进推进！', '好球！正面压制解除了！', '炸烂那个铁罐子了！'],
      last_mag: ['最后一个满弹匣了，省着点打！', '主弹药见底，急需前线补给车！', '快打空了，谁还有备用弹匣？', '转单发射击，等补给到位！', '弹药告急！请求指挥部派补给！'],
      resupply_thanks: ['弹药到了！这下终于能喘口气了！', '谢了补给车！弹匣装满继续打！', '好及时！快把手雷也领上！', '绷带子弹全齐了，全班恢复战斗力！', '补给箱到位，兄弟们满血满弹！'],
      lull_banter: ['你听，刚才是不是有无人机经过？', '这破咖啡凉透了，等会能歇会不？', '检查好止血带和备用弹匣。', '希望指挥部别忘了咱们的补给车。', '这片墙看着结实，总比光秃秃强。'],
      lull_reply: ['别瞎想了 {name}，先盯紧对面窗口。', '行了 {name}，打完这仗请你喝热的。', '收到 {name}，我这边弹匣刚压满。', '安静点 {name}，留神对面动静。', '放心 {name}，补给线还通着呢。'],
      bunker_enter: ['已进入堡垒！射击孔视野极佳！', '混凝土墙够厚，架好武器守死这儿！', '进掩体了，轻武器拿咱们没办法！', '占住这座碉堡，留神对面手雷和重炮！', '堡垒阵地稳了，全班进入战斗位！'],
      bunker_evac: ['堡垒要塌了！快撤出去！', '顶板在掉渣，全员立刻撤离！', '有重炮锁定这里，快跳出去！', '撑不住了，撤向外面战壕！', '快跑，别被埋在里头！'],
      supply_ambush: ['发现敌军补给车！集中火力打断它！', '公路上有补给卡车，别让它过去！', '截击车队！先打引擎和车厢！', '后勤车队遇袭，急需护航！', '盯紧那条公路，截断对面弹药线！'],
      trench_dug: ['战壕连通完毕，全员下坑！', '防线挖好了，头顶留神手雷！', '土堤堆好了，能扛正面火力了！', '这截壕沟挺扎实，守住这条线！', '工兵镐没白挥，阵地成型了！'],
      panic_morale: ['顶不住了！先让我缓口气！', '太惨烈了……手在发抖瞄不准！', '伤亡太重，谁来支援一下！'],
      rout_flee: ['防线崩了！撤回安全区！', '顶不住了！全班往后退！', '快撤！别全折在这儿！'],
      rally_back: ['稳住阵脚！重新建立射击线！', '深呼吸，回位！咱们还能打！', '重整完毕，随时听令再上！'],
      friendly_fire: ['停火！打到自己人了！', '小心射界！前方是友军！', '看路！差点被自己人压过去！']
    },
    east: {
      wounded_light: ['擦破皮了，不妨碍开火！', '挨了一枪，快帮我裹一下！', '妈的，胳膊挂彩了！', '轻伤！还能端枪顶住！', '有破片！帮我按住伤口！'],
      wounded_crit: ['卫生员！快过来，我快撑不住了！', '拉我一把！血淌一地了！', '腿被打穿了，动不了！', '别管阵地了，先拖我进坑！', '好冷……我还不想死在这里！'],
      buddy_rescue_reply: ['咬牙顶住，{name}！老子来拉你了！', '别怂 {name}，卫生员就在后头！', '抓住我 {name}！带你回防线后头！', '稳住呼吸 {name}，止血带立刻上！', '掩护我！我去把 {name} 拽回来！'],
      buddy_down: ['{name} 牺牲了！全班给我狠狠打！', '该死！{name} 没气了……', '{name} 倒了，记住那扇窗户！', '替 {name} 报仇，炮火别停！', '少了个好弟兄，{name} 走好。'],
      near_miss: ['炮弹贴脸炸了！全员趴稳！', '咳咳，一嘴泥巴！有没有受伤的？', '这发真近！头盔差点震掉！', '低头！瓦片掉下来了！', '对面校准挺准，准备挪位置！'],
      near_miss_reply: ['还活着 {name}！耳朵响得像敲钟！', '没事 {name}，就是吓出一身冷汗！', '全须全尾 {name}，继续盯着前方！', '皮实得很 {name}，这坑挖得值！', '收到 {name}，等炮火停了立刻还击！'],
      panic_suppressed: ['对面火力太猛，头都抬不起来！', '重机枪咬死我们了，快拉烟！', '压得喘不过气，快请求炮火反压制！', '别硬抬头！找死角躲一下！', '弹雨跟冰雹一样，没法瞄准！'],
      fpv_warning: ['头顶嗡嗡叫！敌军自爆无人机！', '快散开！FPV 俯冲下来了！', '盯紧天上，有铁苍蝇！', '进屋躲顶！别站在开阔地！', '防空组注意，低空来袭！'],
      fpv_reply: ['锁定中 {name}，针式导弹马上发！', '交给我 {name}，打爆那玩意！', '看见了 {name}，别挤一块！', '防空哨收到 {name}，准备拦截！', '跑远点 {name}，我来揍它！'],
      tank_spotted: ['前方重装坦克！快隐蔽！', '听到履带碾地声了，是敌坦！', '重甲压上来了，准备破甲弹！', '别从正面硬打，绕侧翼找机会！', '呼叫导弹和重炮，有坦克！'],
      tank_reply: ['明白 {name}，反甲就位盯它侧面！', '稳住 {name}，等它露出弱点！', '收到 {name}，已经向指挥部报坐标了！', '别怕铁罐子 {name}，看我怎么开罐头！', '知道了 {name}，重火力准备招呼！'],
      kill_infantry: ['撂倒一个！', '打得准，对面不敢露头了！', '收拾掉了，继续前压！', '漂亮，再送他们一梭子！', '火力压制见效了！'],
      kill_tank: ['炸飞炮塔了！乌拉！', '敌坦击毁！干得漂亮！', '正面威胁拔掉了，全班前进！', '铁疙瘩变废铁了！', '命中弹药架，大烟花！'],
      last_mag: ['只剩最后一个弹匣了！省着打！', '子弹快打光了，快派补给车！', '重火力太费弹，快见底了！', '点射点射，等后勤送弹！', '弹药告急！谁还有多余的子弹？'],
      resupply_thanks: ['补给车到了，满弹复活！', '太及时了，差点只能扔石头了！', '子弹手雷装满，准备反推！', '好伙计，把前线弹药箱卸这儿！', '后勤给力，兄弟们继续顶！'],
      lull_banter: ['这阵安静得有点渗人啊。', '把铲子擦擦，待会可能还得掘坑。', '不知道补给卡车有没有绕过雷区。', '等会儿能抽根烟不？手还在抖。', '这天气灰蒙蒙的，无人机不好发现。'],
      lull_reply: ['少废话 {name}，盯着自己那面墙。', '忍着点 {name}，打退这波再歇。', '放心 {name}，有工兵排雷呢。', '我刚压完子弹 {name}，随时能开火。', '精神点 {name}，对面指不定啥时候摸过来。'],
      bunker_enter: ['占住堡垒了！射击口架枪！', '钢筋混凝土就是踏实，死守这里！', '进入碉堡阵地，准备迎接敌军进攻！', '窗口视野不错，重火力全覆盖！', '留意敌军炮火和重坦，其它不用怕！'],
      bunker_evac: ['堡垒快震塌了！撤！', '快冲出去，炮弹直瞄打这儿呢！', '墙壁开裂了，全体紧急疏散！', '别死待在里面，滚进外面战壕！', '顶盖撑不住了，快撤！'],
      supply_ambush: ['敌方补给车进射界了！开火！', '打爆卡车，断他们的炮弹供应！', '卡车在公路上，给我拦下来！', '后勤车遭伏击！请求支援清剿！', '咬住那条补给线，绝不放过！'],
      trench_dug: ['战壕连成了，这下能稳住阵脚！', '堑壕构筑完毕，全班进位！', '胸墙垫厚了，防弹片一流！', '工兵干得漂亮，防线拉起来了！', '进战壕隐蔽，等对面撞枪口！'],
      panic_morale: ['伤亡太大，弟兄们咬牙稳住！', '顶不住了……盲射压回去！', '阵线快晃了，快请求炮火掩护！'],
      rout_flee: ['撤退！退回二线重整！', '这里守不住了，快往后撤！', '先保住建制，回安全区集合！'],
      rally_back: ['重整完毕！回到战位！', '伙计们没丢人，重新列阵！', '喘过气了，听口令准备反击！'],
      friendly_fire: ['别开火！这边是自己人！', '注意射界，友军在前面！', '长点眼！装甲车别往步兵身上碾！']
    },
    rebels: {
      wounded_light: ['哎哟，擦着皮了，不算啥！', '嘶——真疼，谁有破布帮我绑下！', '挨了一颗流弹，还能跑！', '没事没事，先打完再包！', '妈的，衣服都打穿了！'],
      wounded_crit: ['救命啊！我肚子挨了一枪！', '别丢下我……拉我进地道！', '疼死我了，我想我妈了……', '流了好多血，快喊老陈过来！', '拽我一把，爬不动了！'],
      buddy_rescue_reply: ['别嚎了 {name}，我这不是来拉你了吗！', '抓紧绳子 {name}，死也不能丢在这！', '撑住 {name}！带你回暗道包扎！', '闭嘴省点力气 {name}，马上把你拖进去！', '兄弟们掩护，我去把 {name} 拽回来！'],
      buddy_down: ['{name} 没了……妈的，跟他们拼了！', '糟了，{name} 倒下了！', '{name} 别死啊！快救他！', '血债血偿，给 {name} 报仇！', '又折了个弟兄，{name} 一路走好。'],
      near_miss: ['我靠！炮弹就在旁边炸的！', '快趴下！房子都要震塌了！', '妈呀，灰全灌领子里了！', '快钻地道/墙角！要挨炸了！', '真悬，差点直接去见阎王！'],
      near_miss_reply: ['没死就行 {name}！拍拍土继续干！', '还喘气呢 {name}，就是嗓子呛住了！', '吓死我了 {name}，赶紧换个窝！', '没事 {name}，破墙替咱们挡了一命！', '都别露头 {name}，这波过去咱再偷袭！'],
      panic_suppressed: ['子弹贴头皮飞啊！根本不敢起！', '丢烟雾！对面机枪盯死我们了！', '太狠了太狠了，先趴一会儿！', '快绕后面去，正面出不去！', '别露脑袋，露一个挨一个！'],
      fpv_warning: ['头顶嗡嗡响！对面的穿越机！', '快散开钻林子！无人机俯冲了！', '哎呀天上有小飞机！跑！', '别挤一块，一炸一窝！', '快拿筒子和枪对着天打！'],
      fpv_reply: ['看见了 {name}，我防空筒子瞄着呢！', '躲进墙根 {name}，别站路口！', '听到声儿了 {name}，打掉它！', '收到 {name}，准备凌空敲下来！', '跑啊 {name}，我帮你扫两枪！'],
      tank_spotted: ['大铁罐子来了！快藏好！', '听到铁链子响了，坦克压过来了！', '别挡正面，钻林子绕它屁股！', '快放便宜 FPV 和 RPG 干它！', '好家伙，主战坦克，准备打侧甲！'],
      tank_reply: ['收到 {name}！RPG 蹲好等它拐弯！', '交给我 {name}，改装机挂好炸药了！', '别急 {name}，放近点再掀它顶甲！', '看见了 {name}，埋的 IED 正好在它路上！', '盯紧侧面 {name}，一发入魂！'],
      kill_infantry: ['哈哈，干翻一个！', '打完快换地方，别让人摸回来！', '准头可以啊，又省了几发子弹！', '跑啊，怎么不继续冲了？', '漂亮，打掉对面一个！'],
      kill_tank: ['炸冒烟了！大铁罐子也会烧！', '哈哈！咱们土办法照样掀炮塔！', '值了！这波亏死对面！', '爽！全军士气拉满！', '铁疙瘩趴窝啦！'],
      last_mag: ['枪里没几颗子弹了，省着点搂！', '快打空了，谁还有剩的？', '要哑火了！快叫补给车送货！', '别连发了，一颗一颗点！', '弹药见底，不行就退地道歇口气！'],
      resupply_thanks: ['嘿，货到了！满血满弹继续干！', '这波补给真及时，手雷全补上了！', '好兄弟，弹药箱放这儿正顺手！', '家伙齐了，继续去恶心对面！', '有子弹有药包，咱还能再磨半小时！'],
      lull_banter: ['哎，你说对面卡车啥时候再路过？', '这破鞋进沙子了，待会抖抖。', '炸药包检查好了没？别潮了。', '地道口挺凉快，比外面强多了。', '打完这票咱是不是能加餐？'],
      lull_reply: ['别做梦了 {name}，先把这仗熬过去。', '放心 {name}，我干布包得严严实实。', '小声点 {name}，别把对面招来了。', '行 {name}，等会抢空投就能吃好的。', '眼神放亮 {name}，有情况立马吹哨。'],
      bunker_enter: ['嘿，这破碉堡现在归咱了！', '钻进水泥壳子里，对面拿咱没辙！', '把枪架射击孔里，来一个放一个！', '好地段，记得留神别让人扔雷进来！', '先占着喘口气，回头再绕他们屁股！'],
      bunker_evac: ['要塌啦！赶紧往外钻！', '对面拿大炮轰碉堡了，快溜！', '灰都掉下来了，别被活埋！', '撤撤撤，钻地道和草沟！', '快闪开，屋顶撑不住了！'],
      supply_ambush: ['嘿！对面大货车送肉上门了！', '快打司机和油箱，截了这车货！', '卡车过来了，埋的雷该响了！', '糟了，咱运货的车挨黑枪了！', '断了他们的补给线，看他们拿啥打！'],
      trench_dug: ['壕沟刨好了，打伏击绝配！', '连成一线了，来回溜达着打！', '趴坑里对面连咱影都看不着！', '土坎子挺挡子弹，歇口再干！', '不错不错，正经阵地也有模样了！'],
      panic_morale: ['不行了不行了，手都在抖！', '先瞎打几枪压压惊！', '兄弟们撑不住了，要散了！'],
      rout_flee: ['快溜！留得青山在不怕没柴烧！', '顶不住啦，先钻后头喘口气！', '撤！回头找机会再绕他们！'],
      rally_back: ['嘿嘿，喘过气了，回来找场子！', '刚才只是战略撤退，继续干！', '别怂，抄家伙再上！'],
      friendly_fire: ['喂！别往自己兄弟身上搂火！', '瞎打啥呢，前头是咱自己人！', '开车看着点，差点把弟兄撞飞！']
    }
  };

  // --- Macro-Layer Fair Fog-of-War AI Commander (v1.5.4) ---
  class StrategicCommander {
    constructor(game, team, factionId, difficulty = 'veteran') {
      this.game = game;
      this.team = team;
      this.enemyTeam = team === BLUE ? RED : BLUE;
      this.factionId = factionId;
      this.difficulty = difficulty;
      this.profile = DIFFICULTY_PROFILES[difficulty] || DIFFICULTY_PROFILES.veteran;
      this.timer = team === RED ? 0.9 : 1.1;
      this.advisoryTimer = 0.25;
      this.assaultWaveCd = 0;
      this.posture = 'EXPAND';
      this.postureAge = 0;
      this.focusSector = null;
      this.intelMemory = new Map(); // enemySoldierId -> { x, y, type, armor, isTank, squadId, power, t }
      this.dangerZones = []; // [{ x, y, weight, t }]
      this.lastPostureAnnounce = '';
      this.attackSide = team === BLUE ? -1 : 1;
      this.thought = {
        team,
        factionId,
        doctrine: DOCTRINE_LABELS[factionId] || '通用合成',
        posture: 'EXPAND',
        postureLabel: POSTURE_LABELS.EXPAND,
        focusName: '—',
        intelNote: '等待接触敌情',
        supplyNote: '补给正常',
        deployment: [],
        steps: ['正在汇总战场态势与迷雾情报…'],
        arrows: [],
        updatedAt: 0
      };
    }

    recordDanger(x, y, weight = 1.0) {
      const existing = this.dangerZones.find((z) => dist(z.x, z.y, x, y) < 88);
      if (existing) {
        existing.weight = Math.min(4.0, existing.weight + weight * 0.65);
        existing.t = 35;
      } else {
        this.dangerZones.push({ x: Math.round(x), y: Math.round(y), weight, t: 35 });
        if (this.dangerZones.length > 8) this.dangerZones.shift();
      }
    }

    decayMemory(dt) {
      this.postureAge += dt;
      if (this.assaultWaveCd > 0) this.assaultWaveCd = Math.max(0, this.assaultWaveCd - dt);
      for (const [id, m] of [...this.intelMemory.entries()]) {
        m.t -= dt;
        if (m.t <= 0) this.intelMemory.delete(id);
      }
      for (let i = this.dangerZones.length - 1; i >= 0; i--) {
        this.dangerZones[i].t -= dt;
        if (this.dangerZones[i].t <= 0) this.dangerZones.splice(i, 1);
      }
    }

    tick(dt) {
      this.decayMemory(dt);
      this.timer -= dt;
      if (this.timer > 0) return;
      this.timer = this.profile.tick;

      // 5-Stage Strategic OODA Loop + Commander Thought Snapshot
      const intel = this.assessTheater();
      this.selectPosture(intel);
      this.decideRecruitment(intel);
      const plan = this.assignSquadOrders(intel);
      const fireNote = this.decideFireSupport(intel);
      this.computeThoughtSnapshot(intel, plan, fireNote, false);
    }

    // Read-only staff/commander advisory pass (used for Blue when player is in manual control)
    tickAdvisory(dt) {
      this.decayMemory(dt);
      this.advisoryTimer -= dt;
      if (this.advisoryTimer > 0) return;
      this.advisoryTimer = 2.0;
      const intel = this.assessTheater();
      const preview = this.previewDeployment(intel);
      this.computeThoughtSnapshot(intel, preview, '等待手动下令', true);
    }

    getPower(s) {
      if (s.spec.isTank) return 5.5;
      if (s.spec.armor) return 3.2;
      if (s.type === 'technical') return 1.8;
      if (s.type === 'mg' || s.type === 'at' || s.type === 'rpg' || s.type === 'manpads') return 1.2;
      if (s.spec.role === 'medic' || s.spec.role === 'recon') return 0.35;
      return 0.75;
    }

    // Stage 1: Fair Fog-of-War Theater Assessment (never reads unspotted enemies)
    assessTheater() {
      const g = this.game;
      const mySquads = g.squads.filter((s) => s.team === this.team && !s.dead);
      const combatSquads = mySquads.filter((s) => s.spec.role !== 'medic' && s.spec.role !== 'recon');

      let spottedArmor = 0;
      let spottedTanks = 0;
      let spottedCount = 0;
      const intelPoints = [];
      for (const e of g.soldiers) {
        if (e.team !== this.enemyTeam || e.state !== 'alive' || e.embarked) continue;
        if (g.isSoldierSpottedByTeam(e, this.team)) {
          this.intelMemory.set(e.id, {
            x: e.x, y: e.y, type: e.type, armor: !!e.spec.armor, isTank: !!e.spec.isTank,
            squadId: e.squadId, power: this.getPower(e), t: 18
          });
          spottedCount++;
          if (e.spec.armor) spottedArmor++;
          if (e.spec.isTank) spottedTanks++;
        }
      }
      for (const m of this.intelMemory.values()) intelPoints.push(m);

      // Spotted enemy-occupied bunkers (fair FOW)
      const spottedBunkers = (g.map.buildings || []).filter((b) =>
        b.state !== 'rubble' && (b.kind === 'bunker_perm' || b.kind === 'bunker_field') &&
        b.owner === this.enemyTeam && b.occupants.length > 0 &&
        g.isWorldPointVisibleToTeam(b.x + b.w / 2, b.y + b.h / 2, this.team)
      );

      // Infer active enemy supply road edges from enemy-owned sectors (never peeks truck coords)
      const enemySectors = g.map.sectors.filter((s) => s.owner === this.enemyTeam);
      const enemySupplyEdges = g.map.roadEdges.filter((e) => {
        const ehq = this.enemyTeam === BLUE ? 'HQ_B' : 'HQ_R';
        const involvesEnemy = e.from === ehq || e.to === ehq ||
          enemySectors.some((s) => s.id === e.from || s.id === e.to);
        return involvesEnemy;
      });

      const enemyAirActive = g.fpvDrones.some((d) => d.team === this.enemyTeam)
        || g.reconDrones.some((d) => d.team === this.enemyTeam)
        || g.airStrikes.some((a) => a.team === this.enemyTeam);

      const ownedSectors = g.map.sectors.filter((s) => s.owner === this.team);
      const neutralSectors = g.map.sectors.filter((s) => s.owner === null);
      const cutOffMine = ownedSectors.some((s) => !s.connected[this.team]);
      const lowAmmoSquads = combatSquads.filter((s) => s.ammo < 22);
      const critWounded = g.soldiers.filter((s) => s.team === this.team && s.state === 'wounded_critical').length;
      const ticketDiff = g.tickets[this.team] - g.tickets[this.enemyTeam];

      const laneState = g.isLaneMode() ? g.getLaneFrontlineState() : null;
      let bestSec = g.map.sectors[Math.min(1, g.map.sectors.length - 1)] || g.map.sectors[0];
      if (laneState) {
        const myTargetIdx = this.team === BLUE ? laneState.blueTargetIdx : laneState.redTargetIdx;
        if (myTargetIdx === -1) {
          const ehq = g.map.hqs[this.enemyTeam];
          bestSec = { id: ehq.id, name: this.enemyTeam === RED ? '敌方HQ' : '我方HQ', x: ehq.x, y: ehq.y, radius: 115, owner: this.enemyTeam, isHqTarget: true };
        } else {
          bestSec = g.map.sectors[myTargetIdx];
        }
      } else {
        let bestScore = -1e9;
        for (const sec of g.map.sectors) {
          let score = 0;
          if (sec.owner === null) score += 42;
          else if (sec.owner === this.enemyTeam) score += 38;
          else score += 16;

          if (ticketDiff <= -12 && sec.owner !== this.team) score *= 1.35;
          if (sec.id === 'B') score += 45;
          else if (cutOffMine && sec.owner !== this.team) score += 28;
          else if (enemySectors.length >= 2 && sec.owner === this.enemyTeam) score += 22;

          // Bonus for intact bunkers near sector
          const nearBunker = (g.map.buildings || []).some((b) =>
            b.state !== 'rubble' && (b.kind === 'bunker_perm' || b.kind === 'bunker_field') &&
            dist(b.x + b.w / 2, b.y + b.h / 2, sec.x, sec.y) < sec.radius + 70
          );
          if (nearBunker) score += 10;

          let myPower = 0;
          for (const sq of combatSquads) {
            const c = g.getSquadCenter(sq);
            if (dist(c.x, c.y, sec.x, sec.y) < 340) myPower += g.getAliveSoldiers(sq).length * 0.8 + (sq.spec.isTank ? 4.2 : (sq.spec.armor ? 2.5 : 0));
          }
          let foePower = 0;
          for (const pt of intelPoints) {
            if (dist(pt.x, pt.y, sec.x, sec.y) < 280) foePower += pt.power;
          }
          score += clamp((myPower - foePower) * 4, -18, 22);
          sec._aiScore = score;
          if (score > bestScore) { bestScore = score; bestSec = sec; }
        }
      }
      this.focusSector = bestSec;

      const avgAmmo = combatSquads.length > 0
        ? combatSquads.reduce((sum, s) => sum + s.ammo, 0) / combatSquads.length
        : 100;
      const activeAirdrops = (g.airdrops || []).filter((d) => d.phase === 'landed' || (d.phase === 'falling' && d.fallTimer <= 5.5));

      return {
        mySquads,
        combatSquads,
        ownedSectors,
        enemySectors,
        neutralSectors,
        enemySupplyEdges,
        spottedBunkers,
        cutOffMine,
        lowAmmoRatio: combatSquads.length > 0 ? lowAmmoSquads.length / combatSquads.length : 0,
        avgAmmo,
        critWounded,
        ticketDiff,
        spottedArmor,
        spottedTanks,
        enemyAirActive,
        spottedCount,
        intelPoints,
        activeAirdrops,
        focusSector: bestSec
      };
    }

    // Stage 2: Strategic Posture Selection (with 8s hysteresis & faction bias)
    selectPosture(intel) {
      const g = this.game;
      let desired = this.posture;

      if (this.team === RED && g.mode === 'defense') {
        desired = intel.lowAmmoRatio >= 0.45 ? 'REGROUP_RESUPPLY' : (Math.random() < this.profile.flankChance ? 'FLANK_CUT' : 'ASSAULT');
      } else if (intel.lowAmmoRatio >= 0.4 || (intel.avgAmmo < 25 && intel.combatSquads.length > 0)) {
        desired = 'REGROUP_RESUPPLY';
      } else if (g.isLaneMode()) {
        if (intel.focusSector?.isHqTarget) desired = 'ASSAULT';
        else if (this.posture === 'DEFEND_FORTIFY' && this.postureAge >= 28 && intel.combatSquads.length >= 2 && intel.avgAmmo >= 45) desired = 'ASSAULT';
        else if (intel.ownedSectors.length >= g.map.sectors.length - 1 && intel.ticketDiff >= 18 && !intel.cutOffMine) desired = 'DEFEND_FORTIFY';
        else desired = 'ASSAULT';
      } else if (g.elapsed < 32 || intel.neutralSectors.length >= 2) {
        desired = 'EXPAND';
      } else if (this.posture === 'DEFEND_FORTIFY' && this.postureAge >= 36 && intel.combatSquads.length >= 3 && intel.avgAmmo >= 50) {
        desired = Math.random() < this.profile.flankChance ? 'FLANK_CUT' : 'ASSAULT';
      } else if (intel.ownedSectors.length >= 2 && intel.ticketDiff >= -8 && !intel.cutOffMine) {
        desired = 'DEFEND_FORTIFY';
      } else if (intel.enemySectors.length >= 2 || intel.cutOffMine || (this.factionId === 'rebels' && Math.random() < Math.min(0.85, this.profile.flankChance + 0.25))) {
        desired = Math.random() < (this.factionId === 'rebels' ? Math.max(0.65, this.profile.flankChance) : this.profile.flankChance) ? 'FLANK_CUT' : 'ASSAULT';
      } else {
        desired = this.factionId === 'east' ? 'ASSAULT' : (Math.random() < 0.4 ? 'FLANK_CUT' : 'ASSAULT');
      }

      if (desired !== this.posture && this.postureAge >= 8) {
        this.posture = desired;
        this.postureAge = 0;
        if (this.team === BLUE && g.copilot) {
          const lbl = POSTURE_LABELS[desired];
          if (lbl !== this.lastPostureAnnounce) {
            this.lastPostureAnnounce = lbl;
            g.emitFactionRadio('commander', '指挥部', `cmd_${desired}`, `【${lbl}·${intel.focusSector.name}】`);
          }
        }
      }
    }

    // Stage 3: Adaptive Counter-Recruitment & Budget Reserve (with faction doctrine bias)
    decideRecruitment(intel) {
      const g = this.game;
      if (this.team === RED && g.mode === 'defense') return;
      const fac = FACTIONS[this.factionId];
      if (!fac) return;
      const grand = g.isGrandMode();
      const maxAi = g.getMaxSquads(this.team, true);
      if (intel.mySquads.length >= maxAi) return;

      const sup = fac.support;
      const reserve = (g.supportCd[this.team] <= 4 && intel.intelPoints.length >= 3) ? sup.cost : 0;
      const maxRecon = grand ? 2 : 1;
      const maxMedic = grand ? 3 : 1;
      const maxAa = grand ? 3 : 1;
      const maxUtility = grand ? 7 : 3;
      const maxTank = grand ? 6 : (this.factionId === 'east' ? 3 : 2);
      const buys = grand ? 2 : 1;

      const pool = intel.mySquads.slice();
      for (let b = 0; b < buys; b++) {
        if (pool.length >= maxAi) break;
        const budget = g.supply[this.team] - reserve;
        if (budget < 30) break;

        const countType = (fn) => pool.filter(fn).length;
        const infantryCount = countType((s) => s.spec.role === 'infantry' || s.spec.role === 'engineer' || s.spec.role === 'sapper');
        const atCount = countType((s) => s.spec.role === 'at');
        const aaCount = countType((s) => s.spec.role === 'aa');
        const medicCount = countType((s) => s.spec.role === 'medic');
        const reconCount = countType((s) => s.spec.role === 'recon');
        const utilityCount = reconCount + medicCount + aaCount;
        const engCount = countType((s) => s.spec.role === 'engineer' || s.spec.role === 'sapper');
        const tankCount = countType((s) => !!s.spec.isTank);
        const carrierCount = countType((s) => !!s.spec.canCarry);
        const hasDamagedArmor = g.soldiers.some((s) => s.team === this.team && s.state === 'alive' && s.spec.role === 'vehicle' && s.hp < s.maxHp * 0.85);
        const tankItem = fac.roster.find((r) => UNIT_SPECS[r.type]?.isTank);

        let desiredType = null;
        if (infantryCount < (grand ? 4 : 2)) {
          desiredType = this.factionId === 'rebels' ? 'guerrilla' : 'rifle';
        } else if ((intel.spottedArmor > 0 || intel.spottedTanks > 0) && atCount < (grand ? 4 : 2) && fac.roster.some((r) => r.type === 'at' || r.type === 'rpg')) {
          desiredType = fac.roster.some((r) => r.type === 'at') ? 'at' : 'rpg';
        } else if (intel.enemyAirActive && aaCount < (grand ? 2 : 1) && utilityCount < maxUtility && fac.roster.some((r) => r.type === 'manpads')) {
          desiredType = 'manpads';
        } else if ((intel.critWounded > 0 || intel.combatSquads.length >= 3) && medicCount < (grand ? 2 : 1) && utilityCount < maxUtility && fac.roster.some((r) => r.type === 'medic')) {
          desiredType = 'medic';
        } else if (reconCount < maxRecon && utilityCount < maxUtility && fac.roster.some((r) => r.type === 'recon') && (intel.spottedCount < 3 || intel.spottedTanks > 0)) {
          desiredType = 'recon';
        } else if (hasDamagedArmor && engCount < (grand ? 2 : 1) && fac.roster.some((r) => r.type === 'engineer' || r.type === 'sapper')) {
          desiredType = this.factionId === 'rebels' ? 'sapper' : 'engineer';
        } else if (this.factionId === 'east' && g.ieds.some((i) => i.team !== this.team) && engCount < 2) {
          desiredType = 'engineer';
        } else if (this.factionId === 'rebels' && carrierCount === 0 && budget >= 68 && this.difficulty !== 'recruit') {
          desiredType = 'technical';
        } else if (this.factionId === 'west' && carrierCount === 0 && budget >= 95 && g.elapsed > 35 && this.difficulty !== 'recruit') {
          desiredType = 'ifv';
        } else if (tankItem && tankCount === 0 && g.elapsed > (grand ? 20 : 45) && budget >= tankItem.cost) {
          desiredType = tankItem.type;
        } else if (tankItem && tankCount === 0 && g.elapsed > (grand ? 24 : 50) && g.supply[this.team] >= tankItem.cost * 0.6) {
          break;
        } else if (this.posture === 'FLANK_CUT' && this.factionId === 'rebels') {
          desiredType = Math.random() < 0.5 ? 'sapper' : 'technical';
        } else {
          const affordable = fac.roster.filter((r) => {
            if (r.cost > budget) return false;
            if ((r.type === 'recon' || r.type === 'medic' || r.type === 'manpads') && utilityCount >= maxUtility) return false;
            if (r.type === 'recon' && reconCount >= maxRecon) return false;
            if (r.type === 'medic' && medicCount >= maxMedic) return false;
            if (r.type === 'manpads' && aaCount >= maxAa) return false;
            if (UNIT_SPECS[r.type]?.isTank && tankCount >= maxTank) return false;
            return true;
          });
          if (affordable.length > 0) desiredType = pick(affordable).type;
        }

        if (!desiredType) break;
        const item = fac.roster.find((r) => r.type === desiredType);
        if (!item || budget < item.cost) break;

        g.supply[this.team] -= item.cost;
        const hq = g.map.hqs[this.team];
        const spawnX = this.team === BLUE ? hq.x + rand(35, 85) : hq.x - rand(35, 85);
        const sq = g.spawnSquad(this.team, item.type, spawnX, g.clampWorldY(hq.y + rand(-WORLD_H * 0.18, WORLD_H * 0.18), 72));
        g.moveSquad(sq, intel.focusSector.x + rand(-40, 40), g.clampWorldY(intel.focusSector.y + rand(-40, 40), 72));
        pool.push(sq);
        if (this.team === BLUE && g.copilot) {
          g.postTicker(`托管反制征兵：${sq.label} 投入前线`);
        }
      }
    }

    // Build curved flanking polyline waypoints avoiding remembered danger zones
    buildFlankWaypoints(fromX, fromY, targetX, targetY, sideSign) {
      const g = this.game;
      const lat = g.isLaneMode() ? 58 : 150;
      const ang = angleTo(fromX, fromY, targetX, targetY);
      let pickSide = sideSign;
      const testMid = (sgn) => {
        const perp = ang + sgn * (Math.PI / 2);
        return {
          x: clamp(lerp(fromX, targetX, 0.52) + Math.cos(perp) * (g.isLaneMode() ? 58 : 165), 110, WORLD_W - 110),
          y: g.clampWorldY(lerp(fromY, targetY, 0.52) + Math.sin(perp) * lat, g.isLaneMode() ? 64 : 95)
        };
      };
      const mA = testMid(sideSign);
      const mB = testMid(-sideSign);
      const risk = (pt) => this.dangerZones.reduce((acc, z) => acc + (dist(pt.x, pt.y, z.x, z.y) < 130 ? z.weight : 0), 0);
      const mid = risk(mB) < risk(mA) ? (pickSide = -sideSign, mB) : mA;
      return [
        mid,
        { x: clamp(targetX + rand(-35, 35), 90, WORLD_W - 90), y: g.clampWorldY(targetY + rand(-35, 35), g.isLaneMode() ? 64 : 90) }
      ];
    }

    // Stage 4: Role-Specialized Squad Tasking (v1.5.4: supply raids, mech assault, tank-infantry pacing, rebel tunnels, bunkers)
    assignSquadOrders(intel) {
      const g = this.game;
      const isLane = g.isLaneMode();
      const focus = intel.focusSector;
      const home = g.map.hqs[this.team];
      const flankersAllowed = !isLane && (this.posture === 'FLANK_CUT' || (this.posture === 'ASSAULT' && Math.random() < this.profile.flankChance));
      const plan = { deployment: [], arrows: [] };

      // Rebel AI digs team-owned flank tunnels (max 2)
      if (this.factionId === 'rebels' && g.supply[this.team] >= 75 && this.difficulty !== 'recruit') {
        const myTunnels = g.tunnels.filter((t) => t.team === this.team);
        if (myTunnels.length < 2) {
          const tx = clamp(lerp(home.x, focus.x, 0.65) + rand(-65, 65), 140, WORLD_W - 140);
          const tOff = isLane ? 92 : 160;
          const ty = g.clampWorldY(focus.y + (myTunnels.length === 0 ? -tOff : tOff), 66);
          if (!myTunnels.some((t) => dist(t.x, t.y, tx, ty) < 140)) {
            g.supply[this.team] -= 45;
            g.tunnels.push({ id: g.nextId++, team: this.team, x: Math.round(tx), y: Math.round(ty) });
            if (this.team === BLUE && g.copilot) g.postTicker(`托管叛军在 (${worldToGridCode(tx, ty)}) 挖通渗透地道口`);
          }
        }
      }

      const available = (sq) => !sq.routed && !g.isManuallyDirected(sq) && !g.isInOperation(sq);
      // Pick up to 2 nearest mobile squads to contest supply airdrops
      const airdropTargets = new Map();
      if (intel.activeAirdrops && intel.activeAirdrops.length > 0) {
        const drop = intel.activeAirdrops[0];
        const candidates = intel.mySquads
          .filter((sq) => available(sq) && !sq.embarkedVehicleId && sq.ammo > 15 && ['technical', 'ifv', 'bmp', 'guerrilla', 'rifle'].includes(sq.type))
          .map((sq) => ({ sq, d: dist(g.getSquadCenter(sq).x, g.getSquadCenter(sq).y, drop.x, drop.y) }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 2);
        for (const it of candidates) airdropTargets.set(it.sq.id, drop);
      }

      // Pick supply-line raiders (veteran: 1, elite: 2, rebels +1) — fair FOW via enemy road network (off in lane mode)
      const raiderMap = new Map();
      if (!isLane && this.difficulty !== 'recruit' && intel.enemySupplyEdges.length > 0) {
        const desiredRaiders = (this.difficulty === 'elite' ? 2 : 1) + (this.factionId === 'rebels' ? 1 : 0);
        const edgePool = intel.enemySupplyEdges.slice().sort((a, b) => {
          const ma = a.pts[Math.floor(a.pts.length / 2)], mb = b.pts[Math.floor(b.pts.length / 2)];
          return dist(ma.x, ma.y, home.x, home.y) - dist(mb.x, mb.y, home.x, home.y);
        });
        const raidCandidates = intel.mySquads.filter((sq) =>
          available(sq) && !sq.embarkedVehicleId && !sq.passengerSquadId && sq.ammo > 30 &&
          ['technical', 'guerrilla', 'sapper', 'rifle'].includes(sq.type)
        );
        const fmtNode = (id) => {
          if (id === 'HQ_B') return '蓝方HQ';
          if (id === 'HQ_R') return '红方HQ';
          const mapG = { A: 'α', B: 'β', C: 'γ', D: 'δ', E: 'ε' };
          return mapG[id] || id;
        };
        for (let r = 0; r < Math.min(desiredRaiders, raidCandidates.length, Math.max(1, intel.combatSquads.length - 1)); r++) {
          const sq = raidCandidates[r];
          const edge = edgePool[r % edgePool.length];
          const mid = edge.pts[Math.floor(edge.pts.length / 2)];
          raiderMap.set(sq.id, { x: clamp(mid.x + rand(-24, 24), 95, WORLD_W - 95), y: clamp(mid.y + rand(-24, 24), 90, WORLD_H - 90), edgeLabel: `${fmtNode(edge.from)}-${fmtNode(edge.to)}公路` });
        }
      }

      // Synchronized coordinated assault wave in ASSAULT posture (v1.5.5)
      if (this.posture === 'ASSAULT' && this.assaultWaveCd <= 0 && intel.combatSquads.length >= 3 && !g.coordinatedOps?.[this.team]) {
        if (g.orderCoordinatedAssault(this.team, focus.x, focus.y, false)) {
          this.assaultWaveCd = 24;
          plan.deployment.push({ label: '主力编队', role: '协同突击', target: focus.name });
          plan.arrows.push({ kind: 'main', x1: home.x, y1: home.y, x2: focus.x, y2: focus.y, label: '协同突击' });
          return plan;
        }
      }

      // Identify front infantry anchor for tank-infantry pacing
      const leadInf = intel.combatSquads
        .filter((sq) => !sq.spec.armor && !sq.embarkedVehicleId && sq.spec.role !== 'aa')
        .sort((a, b) => dist(g.getSquadCenter(a).x, g.getSquadCenter(a).y, focus.x, focus.y) - dist(g.getSquadCenter(b).x, g.getSquadCenter(b).y, focus.x, focus.y))[0];
      const leadInfCenter = leadInf ? g.getSquadCenter(leadInf) : null;

      let combatIdx = 0;
      for (const sq of intel.mySquads) {
        if (sq.embarkedVehicleId) continue;
        const c = g.getSquadCenter(sq);

        if (g.isManuallyDirected(sq)) {
          plan.deployment.push({ label: sq.label, role: '手动指令', target: worldToGridCode(sq.anchorX, sq.anchorY) });
          continue;
        }
        // Keep active retreat_rescue squads focused on extracting wounded
        if (sq.order === 'retreat_rescue') {
          plan.deployment.push({ label: sq.label, role: '掩护撤救', target: '安全区' });
          continue;
        }

        // Auto Retreat-Rescue only when squad actually has downed soldiers under fire (26s cooldown)
        if (!sq.spec.armor && sq.spec.role !== 'vehicle' && sq.spec.role !== 'medic') {
          const aliveSols = g.getAliveSoldiers(sq);
          const downedUnderFire = sq.soldiers.filter((s) => (s.state === 'wounded_light' || s.state === 'wounded_critical') && s.underFireTimer > 0.2).length;
          const curHp = aliveSols.reduce((acc, s) => acc + s.hp, 0);
          const maxHp = Math.max(1, sq.spec.count * sq.spec.hp);
          if (g.elapsed >= (sq.autoRetreatCd || 0) && aliveSols.length > 0 && (downedUnderFire >= 2 || (downedUnderFire >= 1 && curHp / maxHp < 0.36))) {
            sq.autoRetreatCd = g.elapsed + 26;
            g.orderRetreatRescue(this.team, sq, false);
            plan.deployment.push({ label: sq.label, role: '掩护撤救', target: '后送伤员' });
            continue;
          }
        }

        if (g.isInOperation(sq)) {
          const op = g.coordinatedOps[this.team];
          plan.deployment.push({ label: sq.label, role: op.phase === 'staging' ? '集结' : '协同突击', target: worldToGridCode(op.tx, op.ty) });
          continue;
        }

        // Hard ammo discipline
        if (sq.ammo <= (sq.spec.isTank ? 15 : 6) || (this.posture === 'REGROUP_RESUPPLY' && sq.ammo < 42 && sq.spec.role !== 'medic' && sq.spec.role !== 'aa')) {
          const safe = g.findNearestEvacPoint(this.team, c.x, c.y);
          if (dist(c.x, c.y, safe.x, safe.y) > 85) {
            g.moveSquad(sq, safe.x + rand(-25, 25), safe.y + rand(-25, 25));
          }
          plan.deployment.push({ label: sq.label, role: '补弹回撤', target: safe.label || '补给点' });
          continue;
        }

        // Mechanized Carrier auto-disembark when close to target, under AT threat, or damaged
        if (sq.spec.canCarry && sq.passengerSquadId) {
          const vehSol = g.getAliveSoldiers(sq)[0];
          const nearThreat = intel.intelPoints.some((p) => (p.isTank || p.type === 'at' || p.type === 'rpg') && dist(c.x, c.y, p.x, p.y) < 210);
          if (dist(c.x, c.y, focus.x, focus.y) < 165 || nearThreat || (vehSol && vehSol.hp < vehSol.maxHp * 0.55)) {
            g.disembarkSquad(sq, false);
          } else {
            const wps = this.buildFlankWaypoints(c.x, c.y, focus.x, focus.y, combatIdx % 2 === 0 ? -1 : 1);
            g.moveSquad(sq, focus.x, focus.y, 'move', null, null, wps);
            plan.deployment.push({ label: sq.label, role: '机械化突击', target: focus.name });
            plan.arrows.push({ kind: 'flank', x1: c.x, y1: c.y, x2: focus.x, y2: focus.y, mx: wps[0].x, my: wps[0].y, label: '运兵突击' });
            continue;
          }
        }

        // Mechanized Carrier embark nearby idle infantry when far from objective (!recruit)
        if (this.difficulty !== 'recruit' && sq.spec.canCarry && !sq.passengerSquadId && dist(c.x, c.y, focus.x, focus.y) > 290) {
          const pass = intel.mySquads.find((m) =>
            available(m) && !m.spec.armor && m.spec.role !== 'vehicle' && m.spec.role !== 'medic' && m.spec.role !== 'recon' &&
            !m.embarkedVehicleId && m.order !== 'garrison' && m.order !== 'dig_foxhole' && m.order !== 'build_bunker' &&
            dist(c.x, c.y, g.getSquadCenter(m).x, g.getSquadCenter(m).y) < 200
          );
          if (pass) {
            const vc = g.getSquadCenter(sq);
            g.moveSquad(pass, vc.x, vc.y, 'embark');
            pass.embarkTargetId = sq.id;
            plan.deployment.push({ label: pass.label, role: '登车机动', target: sq.label });
          }
        }

        // Contest random supply airdrop
        const dropTarget = airdropTargets.get(sq.id);
        if (dropTarget) {
          if (dist(c.x, c.y, dropTarget.x, dropTarget.y) > 36) {
            g.moveSquad(sq, dropTarget.x + rand(-18, 18), dropTarget.y + rand(-18, 18));
          }
          plan.deployment.push({ label: sq.label, role: '争抢空投', target: dropTarget.grid || '空投点' });
          continue;
        }

        // Supply-line ambush raider!
        const raidTarget = raiderMap.get(sq.id);
        if (raidTarget && sq.order !== 'dig_foxhole' && sq.order !== 'build_bunker') {
          const truckSeen = g.supplyTrucks.find((tr) => tr.team === this.enemyTeam && g.isWorldPointVisibleToTeam(tr.x, tr.y, this.team) && dist(c.x, c.y, tr.x, tr.y) < 280);
          if (truckSeen) {
            g.moveSquad(sq, truckSeen.x, truckSeen.y, 'move');
            plan.deployment.push({ label: sq.label, role: '截击补给车', target: worldToGridCode(truckSeen.x, truckSeen.y) });
            plan.arrows.push({ kind: 'raid', x1: c.x, y1: c.y, x2: truckSeen.x, y2: truckSeen.y, label: '断补截击' });
          } else {
            const wps = this.buildFlankWaypoints(c.x, c.y, raidTarget.x, raidTarget.y, this.attackSide);
            if (dist(c.x, c.y, raidTarget.x, raidTarget.y) > 48) {
              g.moveSquad(sq, raidTarget.x, raidTarget.y, 'move', null, null, wps);
            }
            plan.deployment.push({ label: sq.label, role: '断补潜伏', target: raidTarget.edgeLabel });
            plan.arrows.push({ kind: 'raid', x1: c.x, y1: c.y, x2: raidTarget.x, y2: raidTarget.y, mx: wps[0].x, my: wps[0].y, label: '伏击公路' });
          }
          // Rebel sapper drops hidden IED right on that enemy road edge!
          if (sq.spec.role === 'sapper' && sq.iedsLeft > 0 && g.supply[this.team] >= 25 && dist(c.x, c.y, raidTarget.x, raidTarget.y) < 62 && g.ieds.filter((i) => i.team === this.team).length < 4) {
            sq.iedsLeft--;
            for (const sapper of g.getAliveSoldiers(sq)) sapper.task = { mode: 'plant', until: g.elapsed + 1.2 };
            g.supply[this.team] -= 25;
            g.ieds.push({ id: g.nextId++, team: this.team, x: raidTarget.x + rand(-10, 10), y: raidTarget.y + rand(-10, 10), detected: false });
          }
          continue;
        }

        // Recon / FPV Drone Squad
        if (sq.spec.role === 'recon') {
          if (sq.droneStock > 0 && sq.droneCd <= 0) {
            const armorPt = intel.intelPoints.find((p) => p.isTank) || intel.intelPoints.find((p) => p.armor);
            const truckPt = g.supplyTrucks.find((tr) => tr.team === this.enemyTeam && g.isWorldPointVisibleToTeam(tr.x, tr.y, this.team));
            if (armorPt) {
              sq.droneMode = 'fpv';
              g.launchFpvDrone(sq, armorPt.x, armorPt.y, armorPt.squadId || null, this.team === BLUE);
            } else if (truckPt) {
              sq.droneMode = 'fpv';
              g.launchFpvDrone(sq, truckPt.x, truckPt.y, null, this.team === BLUE);
            } else {
              sq.droneMode = 'recon';
              const targetSec = g.map.sectors.find((s) => s.owner !== this.team) || focus;
              g.launchReconDrone(sq, targetSec.x + rand(-35, 35), targetSec.y + rand(-35, 35), this.team === BLUE);
            }
          }
          const safeX = lerp(home.x, focus.x, 0.45);
          const safeY = g.clampWorldY(focus.y + (this.team === BLUE ? (isLane ? 56 : 90) : (isLane ? -56 : -90)), isLane ? 66 : 110);
          if (dist(c.x, c.y, safeX, safeY) > 95) g.moveSquad(sq, safeX, safeY);
          plan.deployment.push({ label: sq.label, role: '侦察校炮', target: focus.name });
          continue;
        }

        // MANPADS AA Squad
        if (sq.spec.role === 'aa') {
          const myTank = g.soldiers.find((s) => s.team === this.team && s.state === 'alive' && s.spec.isTank);
          const ax = myTank ? lerp(myTank.x, home.x, 0.18) : lerp(focus.x, home.x, 0.25);
          const ay = myTank ? g.clampWorldY(myTank.y + 38, isLane ? 66 : 95) : g.clampWorldY(focus.y - 45, isLane ? 66 : 95);
          if (dist(c.x, c.y, ax, ay) > 90) g.moveSquad(sq, ax, ay);
          plan.deployment.push({ label: sq.label, role: '防空掩护', target: myTank ? '主力坦克' : focus.name });
          continue;
        }

        // Medic Squad
        if (sq.spec.role === 'medic') {
          const hasJob = g.soldiers.some((s) => s.team === this.team && (s.state === 'wounded_light' || s.state === 'wounded_critical'));
          if (!hasJob) {
            const backX = lerp(focus.x, home.x, 0.28);
            const backY = g.clampWorldY(focus.y + 40, isLane ? 66 : 100);
            if (dist(c.x, c.y, backX, backY) > 90) g.moveSquad(sq, backX, backY);
          }
          plan.deployment.push({ label: sq.label, role: '随军救护', target: hasJob ? '抢救伤员' : '前线后方' });
          continue;
        }

        // Engineers/Sappers: repair armor or construct field bunkers near held/contested sectors
        if (sq.spec.canRepair) {
          if (sq.order === 'build_bunker') {
            plan.deployment.push({ label: sq.label, role: '筑建地堡', target: focus.name });
            continue;
          }
          const damaged = g.soldiers.find((v) => v.team === this.team && v.state === 'alive' && v.spec.role === 'vehicle' && v.hp < v.maxHp * 0.85);
          if (damaged && dist(c.x, c.y, damaged.x, damaged.y) > 45 && dist(c.x, c.y, damaged.x, damaged.y) < 360) {
            g.moveSquad(sq, damaged.x, damaged.y);
            plan.deployment.push({ label: sq.label, role: '抢修载具', target: worldToGridCode(damaged.x, damaged.y) });
            continue;
          }
          const myBunkers = (g.map.buildings || []).filter((b) => b.kind === 'bunker_field' && b.owner === this.team && b.state !== 'rubble').length;
          if (this.difficulty !== 'recruit' && (this.posture === 'DEFEND_FORTIFY' || intel.ownedSectors.length > 0) && myBunkers < MAX_FIELD_BUNKERS && g.supply[this.team] >= 95) {
            const holdSec = intel.ownedSectors[0] || focus;
            const bx = clamp(lerp(holdSec.x, this.team === BLUE ? WORLD_W : 0, 0.08) + rand(-35, 35), 110, WORLD_W - 110);
            const by = g.clampWorldY(holdSec.y + (myBunkers === 0 ? -52 : 52), 70);
            if (g.orderFieldBunker(sq, bx, by, false)) {
              plan.deployment.push({ label: sq.label, role: '修筑地堡', target: holdSec.name });
              plan.arrows.push({ kind: 'fortify', x1: c.x, y1: c.y, x2: bx, y2: by, label: '建地堡' });
              continue;
            }
          }
        }

        if (sq.order === 'dig_foxhole' || sq.order === 'build_bunker') continue;
        if (this.posture === 'DEFEND_FORTIFY' && sq.order === 'garrison') {
          plan.deployment.push({ label: sq.label, role: '堡垒驻守', target: focus.name });
          continue;
        }

        // DEFEND_FORTIFY: prioritize permanent/field bunkers, then buildings, then trenches
        if (this.posture === 'DEFEND_FORTIFY' && intel.ownedSectors.length > 0) {
          const laneSt = isLane ? g.getLaneFrontlineState() : null;
          const holdSec = isLane && laneSt
            ? (g.map.sectors[this.team === BLUE ? laneSt.blueDefendIdx : laneSt.redDefendIdx] || intel.ownedSectors[0])
            : intel.ownedSectors[combatIdx % intel.ownedSectors.length];
          if (!sq.spec.armor && sq.type !== 'technical') {
            const bldg = g.map.buildings
              .filter((b) => b.state !== 'rubble' && b.occupants.length === 0 && dist(b.x + b.w / 2, b.y + b.h / 2, holdSec.x, holdSec.y) < 165)
              .sort((a, b) => ((b.kind === 'bunker_perm' ? 3 : (b.kind === 'bunker_field' ? 2 : 1)) - (a.kind === 'bunker_perm' ? 3 : (a.kind === 'bunker_field' ? 2 : 1))))[0];
            if (bldg && Math.random() < this.profile.fortifyBias) {
              g.moveSquad(sq, bldg.x + bldg.w / 2, bldg.y + bldg.h / 2, 'garrison', null, bldg.id);
              bldg.occupants.push(sq.id);
              bldg.owner = this.team;
              plan.deployment.push({ label: sq.label, role: bldg.kind?.startsWith('bunker') ? '进驻堡垒' : '进楼固守', target: bldg.label });
              plan.arrows.push({ kind: 'fortify', x1: c.x, y1: c.y, x2: bldg.x + bldg.w / 2, y2: bldg.y + bldg.h / 2, label: '布防' });
              combatIdx++;
              continue;
            }
            const nearFox = g.foxholes.some((f) => f.owner === this.team && dist(f.x, f.y, c.x, c.y) < 55);
            if (!nearFox && dist(c.x, c.y, holdSec.x, holdSec.y) < 125 && Math.random() < this.profile.fortifyBias) {
              sq.order = 'dig_foxhole';
              sq.foxholeTimer = sq.spec.role === 'engineer' ? 2.2 : 5.0;
              sq.anchorX = c.x; sq.anchorY = c.y;
              plan.deployment.push({ label: sq.label, role: '掘连战壕', target: holdSec.name });
              combatIdx++;
              continue;
            }
          }
          if (dist(c.x, c.y, holdSec.x, holdSec.y) > 125) {
            g.moveSquad(sq, holdSec.x + rand(-40, 40), g.clampWorldY(holdSec.y + rand(-40, 40), 66));
          }
          plan.deployment.push({ label: sq.label, role: '固守据点', target: holdSec.name });
          combatIdx++;
          continue;
        }

        // Tank-Infantry Pacing: hold tanks ~80px behind screening friendly infantry on long approach (>260px)
        if (sq.spec.isTank && leadInfCenter && dist(c.x, c.y, focus.x, focus.y) > 260) {
          const dInfFocus = dist(leadInfCenter.x, leadInfCenter.y, focus.x, focus.y);
          const dTankFocus = dist(c.x, c.y, focus.x, focus.y);
          if (dTankFocus < dInfFocus + 55) {
            const angBack = angleTo(focus.x, focus.y, leadInfCenter.x, leadInfCenter.y);
            const sx = clamp(leadInfCenter.x + Math.cos(angBack) * 82, 80, WORLD_W - 80);
            const sy = g.clampWorldY(leadInfCenter.y + Math.sin(angBack) * 82, 66);
            g.moveSquad(sq, sx, sy, 'move');
            plan.deployment.push({ label: sq.label, role: '步坦协同', target: '跟进先导步兵' });
            plan.arrows.push({ kind: 'main', x1: c.x, y1: c.y, x2: sx, y2: sy, label: '压阵' });
            combatIdx++;
            continue;
          }
        }

        // EXPAND / ASSAULT / FLANK_CUT assignment
        let targetSec = focus;
        if (this.posture === 'EXPAND' && !isLane) {
          const unowned = g.map.sectors.filter((s) => s.owner !== this.team);
          if (unowned.length > 0) targetSec = unowned[combatIdx % unowned.length];
        }
        const shouldFlank = !sq.spec.isTank && flankersAllowed && (combatIdx % 2 === 1 || sq.type === 'technical' || sq.type === 'guerrilla');
        if (dist(c.x, c.y, targetSec.x, targetSec.y) > 118) {
          if (shouldFlank) {
            const side = combatIdx % 4 === 1 ? -1 : 1;
            const wps = this.buildFlankWaypoints(c.x, c.y, targetSec.x, targetSec.y, side);
            g.moveSquad(sq, targetSec.x, targetSec.y, 'move', null, null, wps);
            plan.deployment.push({ label: sq.label, role: '侧翼包抄', target: targetSec.name });
            plan.arrows.push({ kind: 'flank', x1: c.x, y1: c.y, x2: targetSec.x, y2: targetSec.y, mx: wps[0].x, my: wps[0].y, label: '包抄' });
          } else {
            g.moveSquad(sq, targetSec.x + rand(-45, 45), targetSec.y + rand(-45, 45));
            plan.deployment.push({ label: sq.label, role: sq.spec.isTank ? '装甲主攻' : '正面推进', target: targetSec.name });
            plan.arrows.push({ kind: 'main', x1: c.x, y1: c.y, x2: targetSec.x, y2: targetSec.y, label: '主攻' });
          }
        } else {
          plan.deployment.push({ label: sq.label, role: '控制要点', target: targetSec.name });
        }
        combatIdx++;
      }
      return plan;
    }

    previewDeployment(intel) {
      const g = this.game;
      const focus = intel.focusSector;
      const deployment = [];
      const arrows = [];
      for (const sq of intel.mySquads.slice(0, 8)) {
        const c = g.getSquadCenter(sq);
        const role = sq.order === 'garrison' ? '堡垒/楼宇驻守'
          : (sq.order === 'dig_foxhole' ? '挖掘战壕'
            : (sq.order === 'build_bunker' ? '修筑地堡'
              : (sq.spec.isTank ? '建议跟进先导步兵'
                : (sq.spec.role === 'recon' ? '建议前出开雾校炮'
                  : (sq.spec.role === 'aa' ? '建议防空伴随'
                    : (sq.ammo < 25 ? '建议补弹' : `建议推进 ${focus.name}`))))));
        deployment.push({ label: sq.label, role, target: focus.name });
        if (!sq.embarkedVehicleId && dist(c.x, c.y, focus.x, focus.y) > 130 && arrows.length < 4) {
          arrows.push({ kind: sq.spec.isTank ? 'main' : 'flank', x1: c.x, y1: c.y, x2: focus.x, y2: focus.y, label: sq.spec.isTank ? '建议主攻' : '建议迂回' });
        }
      }
      return { deployment, arrows };
    }

    computeThoughtSnapshot(intel, plan, fireNote, advisory = false) {
      const focusName = intel.focusSector ? intel.focusSector.name : '—';
      const intelParts = [`目视${intel.spottedCount}`];
      if (intel.spottedTanks > 0) intelParts.push(`坦克${intel.spottedTanks}`);
      if (intel.spottedBunkers.length > 0) intelParts.push(`敌堡${intel.spottedBunkers.length}`);
      if (intel.activeAirdrops.length > 0) intelParts.push(`空投${intel.activeAirdrops.length}`);
      const steps = [
        `${advisory ? '参谋建议' : '态势判断'}：${POSTURE_LABELS[this.posture] || this.posture}（核心目标：${focusName}），我方占点 ${intel.ownedSectors.length} / 敌方 ${intel.enemySectors.length}，票差 ${intel.ticketDiff >= 0 ? '+' : ''}${Math.round(intel.ticketDiff)}。`,
        `情报评估：${intelParts.join('、')}${this.dangerZones.length ? `；记住 ${this.dangerZones.length} 处高危火力点并主动绕行` : ''}。`,
        `兵力协同：均弹 ${Math.round(intel.avgAmmo)}%，${this.factionId === 'rebels' ? '优先侧翼地道与断补袭扰' : (this.factionId === 'east' ? '重炮拆堡后步坦平推' : '侦察校炮后精确打击与装甲迂回')}。`,
        `支援与后勤：${fireNote || '待命观察'}。`
      ];
      this.thought = {
        team: this.team,
        factionId: this.factionId,
        doctrine: DOCTRINE_LABELS[this.factionId] || '通用合成',
        posture: this.posture,
        postureLabel: advisory ? `参谋:${POSTURE_LABELS[this.posture] || this.posture}` : (POSTURE_LABELS[this.posture] || this.posture),
        focusName,
        intelNote: intelParts.join(' · '),
        supplyNote: `均弹 ${Math.round(intel.avgAmmo)}% · 高危区 ${this.dangerZones.length}`,
        deployment: (plan?.deployment || []).slice(0, 6),
        steps,
        arrows: (plan?.arrows || []).slice(0, 8),
        updatedAt: this.game.elapsed
      };
    }

    // Stage 5: Recon -> Fire Support, Counter-Bunker & Air/Missile/Swarm Kill Chain
    decideFireSupport(intel) {
      const g = this.game;
      const fac = FACTIONS[this.factionId];
      if (!fac) return '无支援可用';

      if (g.resupplyCd && g.resupplyCd[this.team] <= 0 && g.supply[this.team] >= 65) {
        const lowSq = intel.mySquads.find((s) => (s.spec.isTank && s.ammo < 35) || s.ammo < 24);
        const lowCount = intel.mySquads.filter((s) => s.ammo < 28).length;
        if (lowSq && (lowSq.spec.isTank || lowCount >= 2)) {
          const c = g.getSquadCenter(lowSq);
          g.dispatchFrontlineResupply(this.team, c.x, c.y, false);
          return `调度前线补给车 → ${lowSq.label}`;
        }
      }

      if (this.team === RED && g.mode === 'defense' && (g.prepTimer > 0 || g.wave < 2)) return '筹备期保留炮火';

      // Counter-Bunker Priority: shell occupied enemy bunker!
      let best = null, bestScore = -1;
      for (const b of intel.spottedBunkers) {
        best = { x: b.x + b.w / 2, y: b.y + b.h / 2, calibrated: true, hasTank: false, isBunker: true };
        bestScore = 7.5;
      }

      if (intel.intelPoints.length >= 2) {
        for (const p of intel.intelPoints) {
          let clusterScore = p.isTank ? 5.5 : (p.armor ? 3.5 : 1.0);
          for (const o of intel.intelPoints) {
            if (dist(p.x, p.y, o.x, o.y) < 120) clusterScore += o.isTank ? 3.0 : (o.armor ? 2.0 : 1.0);
          }
          const calibrated = g.reconDrones.some((d) => d.team === this.team && dist(d.x, d.y, p.x, p.y) <= d.vision + 40);
          if (calibrated) clusterScore *= 1.5;
          if (clusterScore > bestScore) { bestScore = clusterScore; best = { x: p.x, y: p.y, calibrated, hasTank: !!p.isTank, isBunker: false }; }
        }
      }
      if (!best || bestScore < 2.6) return '情报不足，等待集群/堡垒目标';

      const air = fac.airSupport;
      if (air && g.airCd[this.team] <= 0 && g.supply[this.team] >= air.cost && (best.hasTank || best.isBunker || bestScore >= 5.2)) {
        const sx = this.team === BLUE ? best.x - 110 : best.x + 110;
        const ex = this.team === BLUE ? best.x + 110 : best.x - 110;
        g.triggerAirSupport(this.team, sx, best.y, ex, best.y, false);
        return `呼出${air.name}${best.isBunker ? '（拆堡）' : ''}`;
      }

      const sup = fac.support;
      if (g.supportCd[this.team] > 0 || g.supply[this.team] < sup.cost) return '炮火冷却/攒补给中';

      if (!best.calibrated && Math.random() < this.profile.reconSync) {
        const reconSq = intel.mySquads.find((s) => s.spec.role === 'recon' && s.droneStock > 0 && s.droneCd <= 0);
        if (reconSq) {
          reconSq.droneMode = 'recon';
          g.launchReconDrone(reconSq, best.x, best.y, this.team === BLUE);
          return '先放侦察无人机校准弹着点';
        }
      }

      g.supply[this.team] -= sup.cost;
      g.supportCd[this.team] = sup.cooldown + (this.difficulty === 'recruit' ? 6 : 0);
      const count = sup.id === 'barrage' ? 5 : 3;
      const baseSpread = sup.id === 'barrage' ? 92 : 54;
      const spread = best.calibrated ? baseSpread * 0.65 : baseSpread;
      const fuseBase = this.team === RED ? 2.6 : 2.1;
      for (let i = 0; i < count; i++) {
        g.artillery.push({
          id: g.nextId++,
          team: this.team,
          barrageIdx: i,
          x: clamp(best.x + rand(-spread, spread), 60, WORLD_W - 60),
          y: clamp(best.y + rand(-spread, spread), 60, WORLD_H - 60),
          fuse: fuseBase + i * 0.55,
          maxFuse: fuseBase + i * 0.55,
          radius: (sup.id === 'barrage' ? 68 : 58) * (best.calibrated ? 1.15 : 1),
          dmg: this.team === RED ? 62 : 82
        });
      }
      if (this.team === RED) {
        g.postTicker('远处传来敌炮齐射声，前线注意隐蔽！', 'event', '预警');
      } else {
        g.postTicker(`托管${sup.name}${best.isBunker ? '（拆堡打击！）' : (best.calibrated ? '（侦察校准！）' : '')}已锁定敌军目标`);
      }
      return `已呼出${sup.name}打击 (${worldToGridCode(best.x, best.y)})`;
    }
  }

  // --- Main Game Engine (v1.1) ---
  class DefiladeGame {
    constructor() {
      this.canvas = document.getElementById('battle-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.miniCanvas = document.getElementById('minimap-canvas');
      this.miniCtx = this.miniCanvas.getContext('2d');
      this.paperPattern = this.ctx.createPattern(createPaperPatternCanvas(), 'repeat');

      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = 800;
      this.viewH = 500;
      this.cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 0.75, minZoom: 0.3, maxZoom: 2.3 };

      this.mode = 'frontlines';
      this.playerFactionId = 'west';
      this.enemyFactionId = 'east';
      this.enemyFactionChoice = 'auto';
      this.difficulty = 'veteran';
      this.mapSize = 'standard';
      this.userPickedMapSize = false;
      this.mapSeed = generateRandomSeed();
      this.baseTickets = MAP_SIZES.standard.tickets;
      this.hqAssault = { blue: 0, red: 0 };
      this.tool = 'command'; // command | flank | ied | tunnel
      this.running = false;
      this.gameOver = false;
      this.paused = false;
      this.speed = 1;
      this.copilot = false;
      this.selectedSquadId = null;
      this.sheetOpen = false;
      this.sheetCategory = 'infantry';
      this.iconMode = 'silhouette';
      try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('defilade_icon_mode') === 'nato') {
          this.iconMode = 'nato';
        }
      } catch {}
      this.textMode = false;
      try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('defilade_text_mode') === '1') {
          this.textMode = true;
        }
      } catch {}
      this.nextId = 1;

      this.pointers = new Map();
      this.gesture = null;
      this.flankDraft = null;
      this.airDraft = null;
      this.trenchDraft = null;
      this.coordinatedOps = { blue: null, red: null };
      this.recentExplosions = [];
      this.cmdViewMode = 'off'; // off | blue | red | both
      this.spectateNoFog = false;
      this.miniDragging = false;
      this.lastRosterRender = 0;
      this.rosterOpen = false;
      this.rosterFilter = 'all';
      this.lastHudRender = 0;
      this.lastSheetRender = 0;
      this.lastTextRender = 0;
      this.lastCmdRender = 0;
      this._tsSigs = {};
      this.textLogFilter = 'all';
      this.lastTick = performance.now();

      this.radioOpen = false;
      this.sfx = new window.BattleAudio(this);

      const urlStyle = new URLSearchParams(window.location.search).get('style');
      let savedStyle;
      try { savedStyle = localStorage.getItem('defilade_style'); } catch {}
      const preferred = urlStyle === 'pixel' || urlStyle === 'paper' ? urlStyle : savedStyle;
      this.setMapStyle(preferred || document.documentElement.dataset.defaultStyle, false);
      this.unitPanel = new Arsenal.UnitPanel(this, FACTIONS);
      this.resetWorld();
      this.bindUI();
      this.bindInput();
      this.setTextMode(this.textMode, false);
      this.showBriefing();
      this.handleResize();
      window.addEventListener('resize', () => this.handleResize());
      if (typeof ResizeObserver !== 'undefined') {
        const stageEl = document.getElementById('map-stage');
        if (stageEl) {
          this._stageResizeObs = new ResizeObserver(() => {
            if (!this.textMode) this.handleResize();
          });
          this._stageResizeObs.observe(stageEl);
        }
      }
      window.addEventListener('keydown', (e) => this.handleKeyDown(e));
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.running && !this.gameOver) this.saveToSlot('auto', true);
      });
      window.addEventListener('beforeunload', () => {
        if (this.running && !this.gameOver) this.saveToSlot('auto', true);
      });
      requestAnimationFrame((t) => this.loop(t));
    }

    isGrandMode() {
      return this.mode === 'grand';
    }

    isLaneMode() {
      return this.mode === 'lane';
    }

    isTicketMode() {
      return this.mode !== 'defense';
    }

    getMapPreset(sizeId = this.mapSize, mode = this.mode) {
      return getPresetForMode(sizeId, mode);
    }

    clampWorldY(y, pad = 56) {
      const marginPad = this.isLaneMode() ? Math.max(pad, (this.map?.corridorMargin || 46) + 12) : pad;
      return clamp(y, marginPad, Math.max(marginPad, WORLD_H - marginPad));
    }

    getLaneFrontlineState() {
      if (!this.isLaneMode()) return null;
      const secs = this.map?.sectors || [];
      let blueTargetIdx = -1;
      for (let i = 0; i < secs.length; i++) {
        if (secs[i].owner !== BLUE) { blueTargetIdx = i; break; }
      }
      let redTargetIdx = -1;
      for (let i = secs.length - 1; i >= 0; i--) {
        if (secs[i].owner !== RED) { redTargetIdx = i; break; }
      }
      let blueDefendIdx = -1;
      for (let i = secs.length - 1; i >= 0; i--) {
        if (secs[i].owner === BLUE) { blueDefendIdx = i; break; }
      }
      let redDefendIdx = -1;
      for (let i = 0; i < secs.length; i++) {
        if (secs[i].owner === RED) { redDefendIdx = i; break; }
      }
      return {
        blueTargetIdx,
        redTargetIdx,
        blueDefendIdx,
        redDefendIdx,
        blueCanHitHq: secs.length > 0 && blueTargetIdx === -1,
        redCanHitHq: secs.length > 0 && redTargetIdx === -1
      };
    }

    getMaxSquads(team = BLUE, forAi = false) {
      if (this.isGrandMode()) return forAi ? 26 : 30;
      return forAi ? 8 : 10;
    }

    getMaxSupply() {
      return this.isGrandMode() ? 1800 : 600;
    }

    syncMapMetaUI() {
      const preset = this.getMapPreset();
      const seedEl = document.getElementById('minimap-seed');
      if (seedEl) seedEl.textContent = `${this.mapSeed} · ${preset.name}`;
      const tagEl = document.getElementById('seed-preview-tag');
      if (tagEl) tagEl.textContent = `${preset.name} · ${this.mapSeed}`;
      const manualEl = document.getElementById('manual-map-info');
      if (manualEl) {
        const theme = this.map?.themeName || '随机地形';
        manualEl.textContent = `当前地图：${preset.name}（${WORLD_W}×${WORLD_H}）· ${theme} · 种子 ${this.mapSeed}`;
      }
      const inputEl = document.getElementById('map-seed-input');
      if (inputEl && document.activeElement !== inputEl && !inputEl.value && this.mapSeed !== 'CLASSIC') {
        inputEl.placeholder = `留空随机（如 ${this.mapSeed}）`;
      }
    }

    resetWorld() {
      this.sfx.stop();
      this.sfx.textOptIn = false;
      if (this.rosterOpen) this.setRosterOpen(false);
      this.rosterSelection = null;
      const preset = applyMapDimensions(this.mapSize, this.mode);
      this.map = generateMap(this.mapSeed, preset.id, this.mode);
      this.hqAssault = { blue: 0, red: 0 };
      this.squads = [];
      this.soldiers = [];
      this.foxholes = [];
      this.craters = [];
      this.grenades = [];
      this.reconDrones = [];
      this.fpvDrones = [];
      this.airStrikes = [];
      this.aaMissiles = [];
      this.rounds = [];
      this.ieds = [];
      this.tunnels = [];
      this.smokes = [];
      this.artillery = [];
      this.supplyTrucks = [];
      this.supplyCrates = [];
      this.airdrops = [];
      this.airdropTimer = rand(22, 30);
      this.lastSeen = new Map(); // enemySquadId -> { x, y, nato, label, t, maxT }
      this.soundRipples = [];
      this.radioLog = [];
      this.radioFilter = 'all';
      this.radioUnread = 0;
      this.radioCooldowns = {};
      this.tickerUntil = 0;
      this.tickerPriority = 0;
      this.pendingDialogues = [];
      this._dlgLastIdx = {};
      this._dlgCd = {};
      this.lullBanterTimer = 14;
      this.autoSaveTimer = 10;
      this.tracers = [];
      this.particles = [];
      this.floatingTexts = [];
      this.moveMarkers = [];
      this.frontlineSegments = [];
      this.influenceGrid = new Float32Array(GRID_COLS * GRID_ROWS);
      this.visionGrid = new Uint8Array(VIS_COLS * VIS_ROWS);

      const grand = this.isGrandMode();
      this.baseTickets = grand ? Math.round(preset.tickets * 2.5) : preset.tickets;
      this.supply = { blue: grand ? 420 : (this.mode === 'defense' ? 230 : 150), red: grand ? 380 : 135 };
      this.tickets = { blue: this.baseTickets, red: this.baseTickets };
      this.supportCd = { blue: 0, red: 0 };
      this.airCd = { blue: 0, red: 0 };
      this.resupplyCd = { blue: 0, red: 0 };
      this.blueIncomeRate = grand ? 10.0 : 4.2;
      this.wave = 0;
      this.maxWaves = 6;
      this.prepTimer = this.mode === 'defense' ? 15 : 0;
      this.waveSpawnQueue = 0;
      this.waveCheckTimer = 0;
      this.supplyTruckTimer = 3.2;
      this.frontlineTimer = 0;
      this.visionTimer = 0;
      this.supplyNetTimer = 0;
      this.elapsed = 0;
      this.gameOver = false;
      this.selectedSquadId = null;
      this.tool = 'command';
      this.flankDraft = null;
      this.airDraft = null;
      this.trenchDraft = null;
      this.coordinatedOps = { blue: null, red: null };
      this.recentExplosions = [];

      this._ffRadioCd = 0;
      this.stats = {
        kills: 0,
        losses: 0,
        evacs: 0,
        ropeRescues: 0,
        lightBandages: 0,
        trucksDestroyed: 0,
        iedsTriggered: 0,
        iedsDefused: 0,
        foxholesDug: 0,
        tanksDestroyed: 0,
        fpvsIntercepted: 0,
        airStrikesCalled: 0,
        airdropsCaptured: 0,
        enemyAirdropsCaptured: 0,
        ramHits: 0,
        friendlyFireHits: 0,
        friendlyFireKills: 0
      };

      this.enemyFactionId = this.resolveEnemyFaction();
      this.redCommander = new StrategicCommander(this, RED, this.enemyFactionId, this.difficulty);
      this.blueCommander = new StrategicCommander(this, BLUE, this.playerFactionId, 'veteran');

      const secB = this.map.sectors.find((s) => s.id === 'B') || this.map.sectors[Math.floor(this.map.sectors.length / 2)];
      if (this.mode === 'defense') {
        this.map.sectors.forEach((sec) => {
          if (sec.x <= WORLD_W * 0.56) { sec.owner = BLUE; sec.capture = 100; }
          else { sec.owner = RED; sec.capture = -100; }
        });
        this.foxholes.push(
          { id: this.nextId++, team: BLUE, owner: BLUE, x: clamp(secB.x - 110, 120, WORLD_W - 120), y: clamp(secB.y - 35, 90, WORLD_H - 90), facing: 0, reinforced: true, trench: true, hp: 240, maxHp: 240, progress: 1 },
          { id: this.nextId++, team: BLUE, owner: BLUE, x: clamp(secB.x - 110, 120, WORLD_W - 120), y: clamp(secB.y + 35, 90, WORLD_H - 90), facing: 0, reinforced: true, trench: true, hp: 240, maxHp: 240, progress: 1 }
        );
      } else if (this.isLaneMode()) {
        const secs = this.map.sectors;
        const midIdx = Math.floor(secs.length / 2);
        secs.forEach((sec, idx) => {
          if (idx < midIdx) { sec.owner = BLUE; sec.capture = 100; }
          else if (idx > midIdx) { sec.owner = RED; sec.capture = -100; }
          else { sec.owner = null; sec.capture = 0; }
        });
      }

      const hqB = this.map.hqs.blue;
      const hqR = this.map.hqs.red;
      const blueFac = FACTIONS[this.playerFactionId];
      const blueInit = grand ? blueFac.initial.concat(blueFac.initial) : blueFac.initial;
      const spawnBaseX = this.mode === 'defense' ? clamp(secB.x - 210, hqB.x + 80, WORLD_W * 0.44) : hqB.x + 125;
      blueInit.forEach((uType, idx) => {
        const col = Math.floor(idx / 4);
        const row = idx % 4;
        const y = this.isLaneMode()
          ? this.clampWorldY(hqB.y + (row - 1.5) * 58, 64)
          : clamp(hqB.y - 165 + row * 108 + (col * 36 - (grand ? 18 : 0)), 110, WORLD_H - 110);
        const sq = this.spawnSquad(BLUE, uType, spawnBaseX + (row % 2) * 38 + col * 68, y);
        if (this.isLaneMode()) {
          const midSec = this.map.sectors[Math.floor(this.map.sectors.length / 2)] || secB;
          this.moveSquad(sq, lerp(hqB.x, midSec.x, 0.72) + (row % 2) * 28, this.clampWorldY(midSec.y + (row - 1.5) * 42, 64));
        } else if (this.isTicketMode()) {
          const targetSec = this.map.sectors[idx % this.map.sectors.length] || secB;
          this.moveSquad(sq, lerp(hqB.x, targetSec.x, 0.72) + (row % 2) * 45 + col * 24, clamp(lerp(hqB.y, targetSec.y, 0.75) + (row - 1.5) * 42, 95, WORLD_H - 95));
        } else {
          this.moveSquad(sq, clamp(secB.x - 135, 120, WORLD_W - 120), clamp(secB.y + (idx - 1.5) * 82, 95, WORLD_H - 95));
        }
      });

      if (this.isTicketMode()) {
        const redFac = FACTIONS[this.enemyFactionId];
        const redInit = grand ? redFac.initial.concat(redFac.initial) : redFac.initial;
        redInit.forEach((uType, idx) => {
          const col = Math.floor(idx / 4);
          const row = idx % 4;
          const y = this.isLaneMode()
            ? this.clampWorldY(hqR.y + (row - 1.5) * 58, 64)
            : clamp(hqR.y - 165 + row * 108 + (col * 36 - (grand ? 18 : 0)), 110, WORLD_H - 110);
          const sq = this.spawnSquad(RED, uType, hqR.x - 125 - (row % 2) * 38 - col * 68, y);
          if (this.isLaneMode()) {
            const midSec = this.map.sectors[Math.floor(this.map.sectors.length / 2)] || secB;
            this.moveSquad(sq, lerp(hqR.x, midSec.x, 0.72) - (row % 2) * 28, this.clampWorldY(midSec.y + (row - 1.5) * 42, 64));
          } else {
            const targetSec = this.map.sectors[this.map.sectors.length - 1 - (idx % this.map.sectors.length)] || secB;
            this.moveSquad(sq, lerp(hqR.x, targetSec.x, 0.72) - (row % 2) * 45 - col * 24, clamp(lerp(hqR.y, targetSec.y, 0.75) + (row - 1.5) * 42, 95, WORLD_H - 95));
          }
        });
      } else {
        const redLead = FACTIONS[this.enemyFactionId]?.initial?.[0] || 'rifle';
        this.spawnSquad(RED, redLead, hqR.x - 135, hqR.y);
      }

      if (this.squads.length > 0) this.selectedSquadId = this.squads[0].id;

      this.recomputeSupplyNetwork();
      this.updateVisionGrid();
      this.recomputeFrontline();
      this.fitCameraToBattle();
      this.syncMapMetaUI();
      this.updateSpeedBtn();
      this.setTool('command');
      this.updateSpecialButton();
      this.renderReinforceSheet();
      this.renderRoster();
      this.renderHud();
      this.postTicker(
        this.mode === 'defense'
          ? `阵地死守开始（${preset.name}·${this.map.themeName}）：筹备布防并留意随机空投补给！`
          : (this.isLaneMode()
            ? `单线走廊开始（${preset.name}·${this.map.themeName}）：种子 ${this.mapSeed}，沿单线逐点推进，攻占当前交战点解锁下一防线！`
            : (grand
              ? `大兵团作战开始（${preset.name}·${this.map.themeName}）：编制上限 30 支，种子 ${this.mapSeed}，全线推进抢空投！`
              : `前线争夺开始（${preset.name}·${this.map.themeName}）：种子 ${this.mapSeed}，夺点压线并争抢空投加分！`))
      );
    }

    // --- Elevation & Vision Helpers ---
    getElevation(x, y) {
      let best = 100;
      for (const h of this.map.hills) {
        const dx = x - h.x;
        const dy = y - h.y;
        const c = Math.cos(-h.rot), s = Math.sin(-h.rot);
        const rx = (dx * c - dy * s) / h.rx;
        const ry = (dx * s + dy * c) / h.ry;
        const d2 = rx * rx + ry * ry;
        if (d2 < 1) {
          const e = 100 + (h.elev - 100) * (1 - Math.sqrt(d2));
          if (e > best) best = e;
        }
      }
      return best;
    }

    hasLineOfSight(x1, y1, x2, y2, aerial = false) {
      if (aerial) return true;
      // Smoke blocks ground LOS
      for (const sm of this.smokes) {
        if (segIntersectsCircle(x1, y1, x2, y2, sm.x, sm.y, this.smokeCore(sm) * 0.78)) return false;
      }
      // Intact or damaged buildings block ground LOS (rubble does not!)
      for (const b of this.map.buildings) {
        if (b.state === 'rubble') continue;
        // Don't self-block a unit standing right inside/at the building
        const inside1 = x1 >= b.x - 10 && x1 <= b.x + b.w + 10 && y1 >= b.y - 10 && y1 <= b.y + b.h + 10;
        const inside2 = x2 >= b.x - 10 && x2 <= b.x + b.w + 10 && y2 >= b.y - 10 && y2 <= b.y + b.h + 10;
        if (inside1 || inside2) continue;
        if (segIntersectsRect(x1, y1, x2, y2, b.x, b.y, b.w, b.h)) return false;
      }
      // Reverse slope: tall hill peak between two lower units blocks LOS
      const e1 = this.getElevation(x1, y1);
      const e2 = this.getElevation(x2, y2);
      const maxEnd = Math.max(e1, e2);
      const d = dist(x1, y1, x2, y2);
      if (d > 140) {
        for (const t of [0.35, 0.5, 0.65]) {
          const em = this.getElevation(lerp(x1, x2, t), lerp(y1, y2, t));
          if (em > maxEnd + 11) return false;
        }
      }
      return true;
    }

    isWorldPointVisibleToBlue(x, y) {
      const gx = clamp(Math.floor((x / WORLD_W) * VIS_COLS), 0, VIS_COLS - 1);
      const gy = clamp(Math.floor((y / WORLD_H) * VIS_ROWS), 0, VIS_ROWS - 1);
      return this.visionGrid[gy * VIS_COLS + gx] === 1;
    }

    isWorldPointVisibleToTeam(x, y, viewerTeam) {
      if (viewerTeam === BLUE && this.isWorldPointVisibleToBlue(x, y)) return true;
      const hq = this.map?.hqs?.[viewerTeam];
      if (hq && dist(hq.x, hq.y, x, y) <= 220) return true;
      for (const sec of (this.map?.sectors || [])) {
        if (sec.owner === viewerTeam && dist(sec.x, sec.y, x, y) <= 175) return true;
      }
      for (const dr of this.reconDrones) {
        if (dr.team === viewerTeam && dist(dr.x, dr.y, x, y) <= dr.vision) return true;
      }
      for (const v of this.soldiers) {
        if (v.team !== viewerTeam || v.state !== 'alive' || v.embarked) continue;
        const elevBonus = this.getElevation(v.x, v.y) >= 124 ? 1.2 : 1.0;
        const bunkerBonus = this.isSoldierInBunker(v) ? 1.15 : 1.0;
        if (dist(v.x, v.y, x, y) <= (v.spec.vision || 240) * elevBonus * bunkerBonus && this.hasLineOfSight(v.x, v.y, x, y)) {
          return true;
        }
      }
      return false;
    }

    getSoldierBunker(s) {
      if (!s || !s.garrisoned) return null;
      const sq = this.squads.find((o) => o.id === s.squadId);
      if (!sq || !sq.garrisonBuildingId) return null;
      const b = this.map.buildings.find((it) => it.id === sq.garrisonBuildingId && it.state !== 'rubble');
      return (b && (b.kind === 'bunker_perm' || b.kind === 'bunker_field')) ? b : null;
    }

    isSoldierInBunker(s) {
      return !!this.getSoldierBunker(s);
    }

    resolveEnemyFaction() {
      if (this.enemyFactionChoice && this.enemyFactionChoice !== 'auto' && FACTIONS[this.enemyFactionChoice]) {
        return this.enemyFactionChoice;
      }
      return this.playerFactionId === 'west' ? 'east' : 'west';
    }

    getSoldierMobilityFactor(s) {
      if (!s) return 1.0;
      const ratio = s.hp / Math.max(1, s.maxHp);
      if (s.spec.role === 'vehicle') {
        return ratio < 0.35 ? 0.75 : 1.0;
      }
      if (ratio < 0.45) return 0.74;
      if (ratio < 0.75) return 0.88;
      return 1.0;
    }

    buildRoadRoute(startX, startY, endX, endY, team = BLUE) {
      const edges = this.map?.roadEdges || [];
      if (edges.length === 0) return [{ x: endX, y: endY }];
      const nodes = new Map();
      const registerNode = (id, x, y) => { if (!nodes.has(id)) nodes.set(id, { id, x, y, adj: [] }); };
      registerNode('HQ_B', this.map.hqs.blue.x, this.map.hqs.blue.y);
      registerNode('HQ_R', this.map.hqs.red.x, this.map.hqs.red.y);
      for (const s of (this.map.sectors || [])) registerNode(s.id, s.x, s.y);
      for (const e of edges) {
        const pts = e.pts || [];
        if (pts.length < 2) continue;
        registerNode(e.from, pts[0].x, pts[0].y);
        registerNode(e.to, pts[pts.length - 1].x, pts[pts.length - 1].y);
        let len = 0;
        for (let i = 0; i < pts.length - 1; i++) len += dist(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
        const ownerBonus = ((e.from === (team === BLUE ? 'HQ_B' : 'HQ_R') || this.map.sectors.find((s) => s.id === e.from)?.owner === team) &&
                            (e.to === (team === BLUE ? 'HQ_B' : 'HQ_R') || this.map.sectors.find((s) => s.id === e.to)?.owner === team)) ? 0.85 : 1.15;
        nodes.get(e.from).adj.push({ to: e.to, w: len * ownerBonus, pts: pts.slice() });
        nodes.get(e.to).adj.push({ to: e.from, w: len * ownerBonus, pts: pts.slice().reverse() });
      }
      const nearestNode = (x, y) => {
        let best = null, bestD = 1e9;
        for (const n of nodes.values()) {
          const d = dist(x, y, n.x, n.y);
          if (d < bestD) { bestD = d; best = n.id; }
        }
        return best;
      };
      const startId = nearestNode(startX, startY);
      const endId = nearestNode(endX, endY);
      if (!startId || !endId || startId === endId) return [{ x: endX, y: endY }];
      const dMap = new Map([[startId, 0]]);
      const prev = new Map();
      const visited = new Set();
      while (visited.size < nodes.size) {
        let cur = null, curD = 1e9;
        for (const [id, dVal] of dMap.entries()) {
          if (!visited.has(id) && dVal < curD) { curD = dVal; cur = id; }
        }
        if (!cur || cur === endId) break;
        visited.add(cur);
        for (const nb of nodes.get(cur).adj) {
          if (visited.has(nb.to)) continue;
          const nd = curD + nb.w;
          if (nd < (dMap.get(nb.to) ?? 1e9)) {
            dMap.set(nb.to, nd);
            prev.set(nb.to, { from: cur, pts: nb.pts });
          }
        }
      }
      if (!prev.has(endId)) return [{ x: endX, y: endY }];
      const segments = [];
      let cur = endId;
      while (cur !== startId && prev.has(cur)) {
        const p = prev.get(cur);
        segments.unshift(p.pts);
        cur = p.from;
      }
      const route = [];
      for (const seg of segments) {
        for (const pt of seg) {
          if (route.length === 0 || dist(route[route.length - 1].x, route[route.length - 1].y, pt.x, pt.y) > 22) {
            route.push({ x: pt.x, y: pt.y });
          }
        }
      }
      if (route.length > 0 && dist(route[0].x, route[0].y, startX, startY) < 28) route.shift();
      if (route.length === 0 || dist(route[route.length - 1].x, route[route.length - 1].y, endX, endY) > 20) {
        route.push({ x: endX, y: endY });
      }
      return route;
    }

    isSoldierSpottedByTeam(target, viewerTeam) {
      if (target.embarked) return false;
      if (viewerTeam === target.team) return true;
      for (const dr of this.reconDrones) {
        if (dr.team === viewerTeam && dist(dr.x, dr.y, target.x, target.y) <= dr.vision) return true;
      }
      let stealthMult = target.spec.stealth || 1.0;
      if (target.coverType === 'tree' || target.coverType === 'rubble') stealthMult *= 0.8;
      if ((target.coverType === 'foxhole' || target.coverType === 'foxhole_r') && (this.elapsed - (target.lastCombatTime ?? -99)) > 3.0) {
        stealthMult *= 0.78;
      }
      if (target.underFireTimer > 0.4) stealthMult = 1.2;

      for (const v of this.soldiers) {
        if (v.team !== viewerTeam || v.state !== 'alive' || v.embarked) continue;
        const elevBonus = this.getElevation(v.x, v.y) >= 124 ? 1.2 : 1.0;
        const bunkerBonus = this.isSoldierInBunker(v) ? 1.15 : 1.0;
        const maxR = (v.spec.vision || 240) * elevBonus * bunkerBonus * stealthMult;
        if (dist(v.x, v.y, target.x, target.y) <= maxR && this.hasLineOfSight(v.x, v.y, target.x, target.y)) {
          return true;
        }
      }
      return false;
    }

    updateVisionGrid() {
      this.visionGrid.fill(0);
      const cw = WORLD_W / VIS_COLS;
      const ch = WORLD_H / VIS_ROWS;
      const viewers = [];

      // Blue HQ & owned sectors grant modest perimeter vision
      viewers.push({ x: this.map.hqs.blue.x, y: this.map.hqs.blue.y, r: 220, aerial: false });
      for (const sec of this.map.sectors) {
        if (sec.owner === BLUE) viewers.push({ x: sec.x, y: sec.y, r: 175, aerial: false });
      }
      for (const s of this.soldiers) {
        if (s.team === BLUE && s.state === 'alive' && !s.embarked) {
          const elevBonus = this.getElevation(s.x, s.y) >= 124 ? 1.2 : 1.0;
          const bunkerBonus = this.isSoldierInBunker(s) ? 1.15 : 1.0;
          viewers.push({ x: s.x, y: s.y, r: (s.spec.vision || 240) * elevBonus * bunkerBonus, aerial: false });
        }
      }
      for (const dr of this.reconDrones) {
        if (dr.team === BLUE) viewers.push({ x: dr.x, y: dr.y, r: dr.vision, aerial: true });
      }

      for (let gy = 0; gy < VIS_ROWS; gy++) {
        for (let gx = 0; gx < VIS_COLS; gx++) {
          const px = (gx + 0.5) * cw;
          const py = (gy + 0.5) * ch;
          for (const vw of viewers) {
            if (dist(vw.x, vw.y, px, py) <= vw.r) {
              if (vw.aerial || this.hasLineOfSight(vw.x, vw.y, px, py, false)) {
                this.visionGrid[gy * VIS_COLS + gx] = 1;
                break;
              }
            }
          }
        }
      }

      // Update enemy squad visibility & pencil `?` last-seen ghosts
      for (const sq of this.squads) {
        if (sq.team !== RED || sq.dead) continue;
        const alive = this.getAliveSoldiers(sq);
        const spottedAny = alive.some((s) => this.isSoldierSpottedByTeam(s, BLUE));
        const c = this.getSquadCenter(sq);
        if (spottedAny) {
          sq.spotted = true;
          this.lastSeen.delete(sq.id);
          sq.lastKnownX = c.x;
          sq.lastKnownY = c.y;
        } else {
          if (sq.spotted && sq.lastKnownX !== undefined) {
            this.lastSeen.set(sq.id, {
              x: sq.lastKnownX, y: sq.lastKnownY,
              nato: sq.spec.nato, label: sq.spec.name,
              t: 15, maxT: 15
            });
          }
          sq.spotted = false;
        }
      }
    }

    emitSoundRipple(x, y, maxR = 46, color = COLORS.red) {
      if (this.isWorldPointVisibleToBlue(x, y)) return;
      if (this.soundRipples.length > 18) this.soundRipples.shift();
      this.soundRipples.push({ x, y, r: 6, maxR, color, t: 1.15, maxT: 1.15 });
    }

    // --- Supply Network BFS ---
    recomputeSupplyNetwork() {
      const nodeMap = {
        HQ_B: { id: 'HQ_B', team: BLUE },
        HQ_R: { id: 'HQ_R', team: RED }
      };
      for (const sec of this.map.sectors) {
        nodeMap[sec.id] = { id: sec.id, team: sec.owner };
        sec.connected.blue = false;
        sec.connected.red = false;
      }

      const bfs = (team, startId) => {
        const visited = new Set([startId]);
        const queue = [startId];
        while (queue.length > 0) {
          const cur = queue.shift();
          for (const e of this.map.roadEdges) {
            let nxt = null;
            if (e.from === cur) nxt = e.to;
            else if (e.to === cur) nxt = e.from;
            if (!nxt || visited.has(nxt)) continue;
            const n = nodeMap[nxt];
            if (n && n.team === team) {
              visited.add(nxt);
              queue.push(nxt);
            }
          }
        }
        return visited;
      };

      const blueConn = bfs(BLUE, 'HQ_B');
      const redConn = bfs(RED, 'HQ_R');
      for (const sec of this.map.sectors) {
        sec.connected.blue = blueConn.has(sec.id);
        sec.connected.red = redConn.has(sec.id);
      }
    }

    findNearestEvacPoint(team, x, y) {
      const pts = [{ x: this.map.hqs[team].x, y: this.map.hqs[team].y, label: '指挥部' }];
      for (const sec of this.map.sectors) {
        if (sec.owner === team && sec.connected[team]) {
          pts.push({ x: sec.x, y: sec.y, label: sec.name });
        }
      }
      for (const tn of this.tunnels) {
        if (tn.team === team || (!tn.team && team === BLUE)) {
          pts.push({ x: tn.x, y: tn.y, label: '地道口' });
        }
      }
      pts.sort((a, b) => dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y));
      return pts[0];
    }

    findSafeRescueDest(team, x, y) {
      const evac = this.findNearestEvacPoint(team, x, y);
      const pts = [evac];
      for (const b of this.map?.buildings || []) {
        if (b.state === 'rubble' || b.owner !== team) continue;
        if (b.kind !== 'bunker_perm' && b.kind !== 'bunker_field') continue;
        if (b.lastHitTime !== undefined && (this.elapsed - b.lastHitTime) < 4.0) continue;
        pts.push({
          x: b.x + b.w / 2,
          y: b.y + b.h / 2,
          label: b.label || '堡垒',
          isBunker: true,
          buildingId: b.id
        });
      }
      pts.sort((a, b) => dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y));
      return pts[0];
    }

    // --- Camera & Coordinates ---
    fitCameraToBattle() {
      const aspect = this.viewW / Math.max(1, this.viewH);
      const fitFull = Math.min(this.viewW / WORLD_W, this.viewH / WORLD_H);
      this.cam.minZoom = Math.max(0.24, fitFull * 0.92);
      if (this.isLaneMode()) {
        const fitH = this.viewH / WORLD_H;
        const fitW = this.viewW / WORLD_W;
        // In portrait, open on the deployment area and first outpost.
        const startX = this.map.hqs.blue.x + 125;
        const firstX = this.map.sectors[0].x;
        const portrait = aspect < 1.25;
        this.cam.zoom = portrait
          ? clamp(this.viewW / Math.max(360, firstX - startX + 165), this.cam.minZoom, 1.15)
          : clamp(Math.min(fitW * 1.02, fitH * 0.94), this.cam.minZoom, 1.25);
        this.cam.x = portrait ? (startX + firstX) / 2 : WORLD_W / 2;
        this.cam.y = Math.round(WORLD_H * 0.50);
      } else if (this.pixel && aspect < 1.25) {
        // Frame the deployment column and the nearest objective together on phones.
        const first = this.mode === 'defense' ? this.map.sectors[1] : this.map.sectors[0];
        const deployment = this.mode === 'defense'
          ? clamp(first.x - 210, this.map.hqs.blue.x + 80, WORLD_W * .44)
          : this.map.hqs.blue.x + 125;
        const span = Math.max(410, first.x - deployment + 200);
        this.cam.zoom = clamp(Math.min(this.viewW / span, this.viewH / 510), this.cam.minZoom, 1.15);
        this.cam.x = deployment + span * .31;
        this.cam.y = this.map.hqs.blue.y;
      } else if (aspect < 0.85) {
        this.cam.zoom = clamp(Math.max(fitFull * 1.48, 0.54), this.cam.minZoom, 1.2);
        this.cam.x = Math.round(WORLD_W * (this.mode === 'defense' ? 0.38 : 0.34));
        this.cam.y = Math.round(WORLD_H * 0.50);
      } else {
        this.cam.zoom = clamp(fitFull * 1.04, this.cam.minZoom, 1.25);
        this.cam.x = WORLD_W / 2;
        this.cam.y = WORLD_H / 2;
      }
      this.clampCamera();
    }

    clampCamera() {
      const halfW = this.viewW / (2 * this.cam.zoom);
      const halfH = this.viewH / (2 * this.cam.zoom);
      const minX = halfW - 60, maxX = WORLD_W - halfW + 60;
      const minY = halfH - 50, maxY = WORLD_H - halfH + 50;
      this.cam.x = minX >= maxX ? WORLD_W / 2 : clamp(this.cam.x, minX, maxX);
      this.cam.y = minY >= maxY ? WORLD_H / 2 : clamp(this.cam.y, minY, maxY);
    }

    screenToWorld(sx, sy) {
      return { x: this.cam.x + (sx - this.viewW / 2) / this.cam.zoom, y: this.cam.y + (sy - this.viewH / 2) / this.cam.zoom };
    }

    handleResize() {
      const stage = document.getElementById('map-stage');
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      this.viewW = Math.max(200, Math.floor(rect.width));
      this.viewH = Math.max(180, Math.floor(rect.height));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.viewW * this.dpr);
      this.canvas.height = Math.floor(this.viewH * this.dpr);
      this.canvas.style.width = `${this.viewW}px`;
      this.canvas.style.height = `${this.viewH}px`;
      const fitFull = Math.min(this.viewW / WORLD_W, this.viewH / WORLD_H);
      this.cam.minZoom = Math.max(0.24, fitFull * 0.92);
      this.cam.zoom = clamp(this.cam.zoom, this.cam.minZoom, this.cam.maxZoom);
      this.clampCamera();
    }

    // --- Squad Spawning & Orders ---
    spawnSquad(team, type, x, y) {
      const spec = UNIT_SPECS[type];
      const facId = team === BLUE ? this.playerFactionId : this.enemyFactionId;
      const designation = FACTIONS[facId]?.roster.find(item => item.type === type)?.name || spec.name;
      const sameCount = this.squads.filter((s) => s.team === team && s.type === type).length + 1;
      const squad = {
        id: this.nextId++,
        team,
        type,
        spec,
        label: `${designation}${sameCount > 1 ? sameCount : ''}`,
        anchorX: clamp(x, 60, WORLD_W - 60),
        anchorY: clamp(y, 60, WORLD_H - 60),
        waypoints: [],
        order: 'hold', // hold | move | attack | garrison | dig_foxhole | recon
        targetSquadId: null,
        garrisonBuildingId: null,
        ammo: 100,
        smokesLeft: spec.smokes || 0,
        grenadesLeft: spec.grenades || 0,
        iedsLeft: spec.ieds || 0,
        droneStock: spec.droneStock || 0,
        droneCd: 0,
        droneMode: 'recon', // recon | fpv
        passengerSquadId: null,
        embarkedVehicleId: null,
        embarkTargetId: null,
        foxholeTimer: 0,
        trenchQueue: [],
        idleTime: 0,
        evacBunkerCd: 0,
        bunkerTimer: 0,
        bunkerTarget: null,
        boundingTimer: 0,
        boundingPhase: 0,
        aiStateText: '待命',
        morale: 100,
        routed: false,
        routTimer: 0,
        spotted: team === BLUE,
        lastKnownX: undefined,
        lastKnownY: undefined,
        soldiers: [],
        dead: false,
        tunnelCd: 0
      };

      for (let i = 0; i < spec.count; i++) {
        const ang = (i / Math.max(1, spec.count)) * Math.PI * 2;
        const spread = spec.count === 1 ? 0 : 18;
        const ident = assignSoldierIdentity(facId, spec.role === 'vehicle', i);
        const s = {
          id: this.nextId++,
          squadId: squad.id,
          team,
          type,
          spec,
          slot: i,
          factionId: facId,
          name: ident.name,
          rank: ident.rank,
          fullName: ident.fullName,
          x: clamp(x + Math.cos(ang) * spread, 45, WORLD_W - 45),
          y: clamp(y + Math.sin(ang) * spread, 45, WORLD_H - 45),
          facing: team === BLUE ? 0 : Math.PI,
          turretAngle: team === BLUE ? 0 : Math.PI,
          hp: spec.hp,
          maxHp: spec.hp,
          suppression: 0,
          morale: 100,
          routTimer: 0,
          stationaryTime: 0,
          ramCd: 0,
          ramVehCd: 0,
          ffMsgCd: 0,
          disembarkSafeUntil: 0,
          state: 'alive', // alive | wounded_light | wounded_critical | dead
          bleedTimer: 0,
          healProg: 0,
          ticketEscrowed: false,
          underFireTimer: 0,
          fireTimer: rand(0.1, spec.fireRate || 0.8),
          atTimer: rand(0.4, spec.atCooldown || 4),
          aaTimer: rand(0.2, spec.aaCooldown || 2.5),
          repairTimer: 0,
          armorMsgCd: 0,
          grenadeTimer: 2.0,
          coverType: null, // building | foxhole | wall | rubble | fallen_tree | crater | tree | vehicle | null
          coverArc: 0,
          coverAngle: 0,
          coverProtected: false,
          coverX: null,
          coverY: null,
          coverKey: null,
          coverHoldUntil: 0,
          coverScore: -1e9,
          cautionPhase: 'calm',
          cautionTimer: 0,
          cautionHold: false,
          coverCheckTimer: rand(0, 0.25),
          flankedTimer: 0,
          dodgeTarget: null,
          dodgeTimer: 0,
          rescueTargetId: null,
          rescuerMode: null, // rope | stretcher | drag | bandage
          ropeTimer: 0,
          ropeTargetX: 0,
          ropeTargetY: 0,
          defuseTargetId: null,
          defuseProg: 0,
          flashTimer: 0,
          garrisoned: false,
          embarked: false,
          thought: '',
          thoughtTimer: 0,
          speech: '',
          speechTimer: 0,
          speechTone: 'normal',
          lastCombatTime: -20,
          repositionTarget: null,
          repositionTimer: 0
        };
        squad.soldiers.push(s);
        this.soldiers.push(s);
      }

      this.squads.push(squad);
      return squad;
    }

    setThought(s, text, dur = 1.9) {
      if (!s || !text) return;
      if (s.thought === text && s.thoughtTimer > 0.4) return;
      s.thought = text;
      s.thoughtTimer = dur;
    }

    isOnRoad(x, y) {
      for (const e of (this.map?.roadEdges || [])) {
        const pts = e.pts;
        if (!pts || pts.length < 2) continue;
        const thresh = (e.width || 20) * 0.75 + 14;
        for (let i = 0; i < pts.length - 1; i++) {
          if (segPointClosest(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y).d <= thresh) {
            return true;
          }
        }
      }
      return false;
    }

    pickDialogueLine(factionId, key, vars = {}) {
      const bank = SOLDIER_DIALOGUE[factionId] || SOLDIER_DIALOGUE.west;
      const lines = bank[key] || SOLDIER_DIALOGUE.west[key];
      if (!lines || lines.length === 0) return '';
      if (!this._dlgLastIdx) this._dlgLastIdx = {};
      const lk = `${factionId}:${key}`;
      const prev = this._dlgLastIdx[lk];
      let idx = Math.floor(Math.random() * lines.length);
      if (lines.length > 1 && idx === prev) idx = (idx + 1) % lines.length;
      this._dlgLastIdx[lk] = idx;
      let txt = lines[idx];
      for (const [k, v] of Object.entries(vars)) {
        txt = txt.replaceAll(`{${k}}`, String(v));
      }
      return txt;
    }

    speakSoldier(s, key, opts = {}) {
      if (!s || s.state === 'dead' || s.embarked) return '';
      const { tone = 'normal', dur = 3.5, vars = {}, toRadio = true, cooldown = 0, cdKey = null } = opts;
      if (!this._dlgCd) this._dlgCd = {};
      const ck = cdKey || `${s.team}:${key}`;
      if (cooldown > 0 && (this.elapsed - (this._dlgCd[ck] ?? -999)) < cooldown) return '';
      const facId = s.team === BLUE ? this.playerFactionId : this.enemyFactionId;
      const text = this.pickDialogueLine(facId, key, vars);
      if (!text) return '';
      this._dlgCd[ck] = this.elapsed;
      s.speech = text;
      s.speechTimer = dur;
      s.speechTone = tone;
      if (toRadio && s.team === BLUE) {
        const sq = this.squads.find((o) => o.id === s.squadId);
        const speaker = `${sq ? sq.label : '前线'}·${s.fullName || s.name || '士兵'}`;
        const urgent = key === 'fpv_warning' || key === 'bunker_evac';
        this.addRadio('soldier', speaker, text, { urgent });
      }
      return text;
    }

    scheduleBuddyReply(sourceSoldier, key, opts = {}) {
      if (!sourceSoldier) return false;
      const { preferRole = null, tone = 'normal', toRadio = sourceSoldier.team === BLUE, delayMin = 0.72, delayMax = 1.15 } = opts;
      if (!this.pendingDialogues) this.pendingDialogues = [];
      if (this.pendingDialogues.length >= 12) return false;
      let buddy = null;
      if (preferRole) {
        let bestD = 290;
        for (const cand of this.soldiers) {
          if (cand === sourceSoldier || cand.team !== sourceSoldier.team || cand.state !== 'alive' || cand.embarked) continue;
          if (cand.spec.role !== preferRole) continue;
          const d = dist(sourceSoldier.x, sourceSoldier.y, cand.x, cand.y);
          if (d < bestD) { bestD = d; buddy = cand; }
        }
      }
      if (!buddy) {
        buddy = this.soldiers.find((cand) => cand !== sourceSoldier && cand.squadId === sourceSoldier.squadId && cand.state === 'alive' && !cand.embarked);
      }
      if (!buddy) {
        let bestD = 150;
        for (const cand of this.soldiers) {
          if (cand === sourceSoldier || cand.team !== sourceSoldier.team || cand.state !== 'alive' || cand.embarked) continue;
          const d = dist(sourceSoldier.x, sourceSoldier.y, cand.x, cand.y);
          if (d < bestD) { bestD = d; buddy = cand; }
        }
      }
      if (!buddy) return false;
      this.pendingDialogues.push({
        delay: rand(delayMin, delayMax),
        speakerId: buddy.id,
        targetName: sourceSoldier.name || '兄弟',
        key,
        tone,
        toRadio
      });
      return true;
    }

    updatePendingDialogues(dt) {
      if (!this.pendingDialogues) this.pendingDialogues = [];
      for (let i = this.pendingDialogues.length - 1; i >= 0; i--) {
        const it = this.pendingDialogues[i];
        it.delay -= dt;
        if (it.delay <= 0) {
          this.pendingDialogues.splice(i, 1);
          const spk = this.soldiers.find((s) => s.id === it.speakerId && s.state === 'alive' && !s.embarked);
          if (spk) {
            this.speakSoldier(spk, it.key, {
              tone: it.tone,
              dur: 3.6,
              vars: { name: it.targetName },
              toRadio: it.toRadio,
              cooldown: 0
            });
          }
        }
      }

      // Quiet tactical banter during lulls (every ~16-22s when a BLUE squad is out of combat >= 10s)
      this.lullBanterTimer = (this.lullBanterTimer ?? 14) - dt;
      if (this.lullBanterTimer <= 0) {
        this.lullBanterTimer = rand(16, 22);
        const quietSquads = this.squads.filter((sq) => {
          if (sq.team !== BLUE || sq.dead || sq.spec.role === 'vehicle' || sq.embarkedVehicleId) return false;
          const alive = this.getAliveSoldiers(sq);
          return alive.length >= 2 && alive.every((s) => (this.elapsed - (s.lastCombatTime ?? -20)) >= 10 && s.underFireTimer <= 0);
        });
        if (quietSquads.length > 0) {
          const sq = pick(quietSquads);
          const a = pick(this.getAliveSoldiers(sq));
          if (this.speakSoldier(a, 'lull_banter', { tone: 'normal', dur: 3.4, toRadio: true, cooldown: 14 })) {
            this.scheduleBuddyReply(a, 'lull_reply', { tone: 'normal', toRadio: true, delayMin: 0.9, delayMax: 1.4 });
          }
        }
      }
    }

    getAliveSoldiers(sq) { return sq.soldiers.filter((s) => s.state === 'alive'); }
    getActiveSoldiers(sq) { return sq.soldiers.filter((s) => s.state !== 'dead'); }
    getSquadCenter(sq) {
      if (sq.embarkedVehicleId) {
        const veh = this.squads.find((v) => v.id === sq.embarkedVehicleId && !v.dead);
        if (veh) return this.getSquadCenter(veh);
      }
      const alive = this.getAliveSoldiers(sq);
      const src = alive.length > 0 ? alive : this.getActiveSoldiers(sq);
      if (src.length === 0) return { x: sq.anchorX, y: sq.anchorY };
      let sx = 0, sy = 0;
      for (const s of src) { sx += s.x; sy += s.y; }
      return { x: sx / src.length, y: sy / src.length };
    }

    disembarkSquad(vehicleSq, forced = false) {
      if (!vehicleSq || !vehicleSq.passengerSquadId) return false;
      const passSq = this.squads.find((s) => s.id === vehicleSq.passengerSquadId && !s.dead);
      vehicleSq.passengerSquadId = null;
      if (!passSq) return false;
      const vc = this.getSquadCenter(vehicleSq);
      passSq.embarkedVehicleId = null;
      passSq.embarkTargetId = null;
      passSq.order = 'hold';
      passSq.anchorX = vc.x;
      passSq.anchorY = vc.y;
      passSq.soldiers.forEach((s, i) => {
        s.embarked = false;
        s.disembarkSafeUntil = this.elapsed + 1.8;
        const ang = (i / Math.max(1, passSq.soldiers.length)) * Math.PI * 2;
        s.x = clamp(vc.x + Math.cos(ang) * 22, 45, WORLD_W - 45);
        s.y = this.clampWorldY(vc.y + Math.sin(ang) * 22, 50);
        if (forced && s.state === 'alive') {
          s.hp = Math.max(15, s.hp - s.maxHp * 0.45);
          s.suppression = Math.max(s.suppression, 75);
        }
      });
      if (forced) {
        this.postTicker(`⚠ ${vehicleSq.label} 被毁，${passSq.label} 紧急跳车受损！`);
      } else if (vehicleSq.team === BLUE) {
        this.postTicker(`⇩ ${passSq.label} 已从 ${vehicleSq.label} 下车展开`);
        this.sfx.play('pencil');
      }
      this.updateContextActionButtons();
      return true;
    }

    // Only a new independent order removes a squad from its current operation.
    overrideSquadOrder(sq, fromPlayer = true) {
      const op = this.coordinatedOps[sq.team];
      if (op) {
        op.squadIds = op.squadIds.filter((id) => id !== sq.id);
        if (!op.squadIds.length) this.coordinatedOps[sq.team] = null;
      }
      sq.tacRole = null;
      if (fromPlayer && sq.team === BLUE) sq.manualUntil = this.elapsed + MANUAL_OVERRIDE_SECONDS;
    }

    isManuallyDirected(sq) {
      return sq.team === BLUE && sq.manualUntil > this.elapsed;
    }

    isInOperation(sq) {
      return !!this.coordinatedOps[sq.team]?.squadIds.includes(sq.id);
    }

    issueSquadMove(sq, ...args) {
      this.overrideSquadOrder(sq);
      this.moveSquad(sq, ...args);
    }

    moveSquad(sq, tx, ty, order = 'move', targetSquadId = null, buildingId = null, waypoints = []) {
      if (sq.embarkedVehicleId) {
        const carrier = this.squads.find((v) => v.id === sq.embarkedVehicleId);
        if (carrier) this.disembarkSquad(carrier, false);
        else sq.embarkedVehicleId = null;
      }
      if (sq.garrisonBuildingId && sq.garrisonBuildingId !== buildingId) this.ungarrisonSquad(sq);
      if (order !== 'embark') sq.embarkTargetId = null;
      sq.waypoints = waypoints.slice();
      if (sq.waypoints.length > 0) {
        sq.anchorX = clamp(sq.waypoints[0].x, 50, WORLD_W - 50);
        sq.anchorY = this.clampWorldY(sq.waypoints[0].y, 50);
      } else {
        sq.anchorX = clamp(tx, 50, WORLD_W - 50);
        sq.anchorY = this.clampWorldY(ty, 50);
      }
      sq.order = order;
      sq.targetSquadId = targetSquadId;
      sq.foxholeTimer = 0;
      sq.idleTime = 0;
      if (order !== 'build_bunker') { sq.bunkerTimer = 0; sq.bunkerTarget = null; }
      if (order !== 'dig_foxhole') sq.trenchQueue = [];
      if (order === 'garrison' && buildingId) sq.garrisonBuildingId = buildingId;
      for (const s of sq.soldiers) {
        if (s.state === 'alive') { s.coverCheckTimer = 0; s.garrisoned = false; }
      }

      if (sq.team === BLUE && !this.copilot) {
        const endPt = sq.waypoints.length > 0 ? sq.waypoints[sq.waypoints.length - 1] : { x: sq.anchorX, y: sq.anchorY };
        this.moveMarkers.push({ x: endPt.x, y: endPt.y, color: order === 'attack' ? COLORS.red : COLORS.blue, t: 0.75 });
      }

      // Rebel Tunnel fast-travel (team-owned for both Blue & Red rebels)
      const facId = sq.team === BLUE ? this.playerFactionId : this.enemyFactionId;
      const myTunnels = this.tunnels.filter((tn) => tn.team === sq.team || (!tn.team && sq.team === BLUE));
      if (facId === 'rebels' && !sq.spec.armor && sq.tunnelCd <= 0 && myTunnels.length > 0) {
        const c = this.getSquadCenter(sq);
        const hq = this.map.hqs[sq.team];
        const nearOrigin = dist(c.x, c.y, hq.x, hq.y) < 160 || myTunnels.some((tn) => dist(c.x, c.y, tn.x, tn.y) < 85);
        const destTunnel = myTunnels.find((tn) => dist(tx, ty, tn.x, tn.y) < 105);
        if (nearOrigin && destTunnel && dist(c.x, c.y, destTunnel.x, destTunnel.y) > 190) {
          for (const s of this.getAliveSoldiers(sq)) {
            s.x = destTunnel.x + rand(-22, 22);
            s.y = destTunnel.y + rand(-22, 22);
          }
          sq.tunnelCd = 15;
          this.spawnSmoke(destTunnel.x, destTunnel.y, 44, 3.2);
          if (sq.team === BLUE) {
            this.postTicker(`地道渗透：${sq.label} 从敌后出口突袭现身`);
            this.sfx.play('pencil');
          }
        }
      }
    }

    ungarrisonSquad(sq) {
      if (!sq.garrisonBuildingId) return;
      const b = this.map.buildings.find((it) => it.id === sq.garrisonBuildingId);
      if (b) b.occupants = b.occupants.filter((id) => id !== sq.id);
      sq.garrisonBuildingId = null;
      for (const s of sq.soldiers) s.garrisoned = false;
    }

    launchReconDrone(sq, tx, ty, announce = true) {
      if (sq.droneStock <= 0) {
        if (announce) this.postTicker(`${sq.label} 无人机备件耗尽，请靠近补给车补装`);
        return false;
      }
      if (sq.droneCd > 0) {
        if (announce) this.postTicker(`${sq.label} 无人机整备中（剩 ${Math.ceil(sq.droneCd)}s）`);
        return false;
      }
      const c = this.getSquadCenter(sq);
      sq.droneStock--;
      for (const operator of this.getAliveSoldiers(sq)) {
        operator.task = { mode: 'drone', until: this.elapsed + 2.4 };
      }
      sq.droneCd = sq.spec.droneCd;
      if (sq.team === BLUE) this.sfx.play('drone', c);
      this.reconDrones.push({
        id: this.nextId++,
        team: sq.team,
        x: c.x, y: c.y,
        tx: clamp(tx, 70, WORLD_W - 70),
        ty: clamp(ty, 70, WORLD_H - 70),
        speed: 165,
        vision: 260,
        life: 15,
        maxLife: 15,
        orbitAng: 0,
        arrived: false
      });
      if (announce) {
        this.emitFactionRadio('soldier', sq.label, 'recon', '（盘旋15s校准炮火）', 6);
        this.sfx.play('pencil');
      }
      return true;
    }

    launchFpvDrone(sq, tx, ty, targetSquadId = null, announce = true) {
      if (sq.droneStock <= 0) {
        if (announce) this.postTicker(`${sq.label} FPV 备件耗尽，请靠近补给车补装`);
        return false;
      }
      if (sq.droneCd > 0) {
        if (announce) this.postTicker(`${sq.label} FPV 整备中（剩 ${Math.ceil(sq.droneCd)}s）`);
        return false;
      }
      const c = this.getSquadCenter(sq);
      sq.droneStock--;
      for (const operator of this.getAliveSoldiers(sq)) {
        operator.task = { mode: 'drone', until: this.elapsed + 2.4 };
      }
      sq.droneCd = Math.max(8, sq.spec.droneCd - 2);
      if (sq.team === BLUE) this.sfx.play('drone', c);
      this.fpvDrones.push({
        id: this.nextId++,
        team: sq.team,
        x: c.x, y: c.y,
        tx: clamp(tx, 60, WORLD_W - 60),
        ty: clamp(ty, 60, WORLD_H - 60),
        targetSquadId,
        speed: 205,
        life: 11,
        dmg: 225,
        radius: 44
      });
      if (announce) {
        this.emitFactionRadio('soldier', sq.label, 'fpv_launch', `（剩${sq.droneStock}架）`, 4);
        this.sfx.play('pencil');
      }
      return true;
    }

    triggerAirSupport(team, sx, sy, ex, ey, fromPlayer = true) {
      const facId = team === BLUE ? this.playerFactionId : this.enemyFactionId;
      const fac = FACTIONS[facId];
      if (!fac || !fac.airSupport) return false;
      const air = fac.airSupport;
      if (this.airCd[team] > 0 || this.supply[team] < air.cost) {
        if (fromPlayer) this.postTicker(`${air.name} 冷却中或补给不足（需 ${air.cost}）`);
        return false;
      }
      this.supply[team] -= air.cost;
      this.airCd[team] = air.cooldown;
      if (team === BLUE) this.stats.airStrikesCalled++;

      const cx = clamp((sx + ex) / 2, 70, WORLD_W - 70);
      const cy = clamp((sy + ey) / 2, 70, WORLD_H - 70);
      const calibrated = this.reconDrones.some((d) => d.team === team && dist(d.x, d.y, cx, cy) <= d.vision + 50);

      if (air.id === 'cas_airstrike') {
        let ang = angleTo(sx, sy, ex, ey);
        let x1 = sx, y1 = sy, x2 = ex, y2 = ey;
        if (dist(x1, y1, x2, y2) < 40) {
          ang = team === BLUE ? 0 : Math.PI;
          x1 = clamp(cx - Math.cos(ang) * 140, 60, WORLD_W - 60);
          y1 = clamp(cy - Math.sin(ang) * 140, 60, WORLD_H - 60);
          x2 = clamp(cx + Math.cos(ang) * 140, 60, WORLD_W - 60);
          y2 = clamp(cy + Math.sin(ang) * 140, 60, WORLD_H - 60);
        }
        this.airStrikes.push({
          id: this.nextId++,
          kind: 'cas',
          team,
          sx: x1, sy: y1, ex: x2, ey: y2,
          angle: ang,
          phase: 'approach',
          timer: 2.6,
          maxTimer: 2.6,
          passProg: 0,
          aaHits: 0,
          aborted: false,
          bombsDropped: 0,
          calibrated,
          playerWarned: team === BLUE
        });
      } else if (air.id === 'missile_salvo') {
        const hq = this.map.hqs[team];
        this.airStrikes.push({
          id: this.nextId++,
          kind: 'missile',
          team,
          x: cx, y: cy,
          fromX: hq.x, fromY: hq.y,
          phase: 'approach',
          timer: 3.1,
          maxTimer: 3.1,
          aaHits: 0,
          aborted: false,
          calibrated,
          playerWarned: team === BLUE
        });
      } else if (air.id === 'fpv_swarm') {
        let origin = this.map.hqs[team];
        if (team === BLUE && this.tunnels.length > 0) {
          origin = this.tunnels.slice().sort((a, b) => dist(cx, cy, a.x, a.y) - dist(cx, cy, b.x, b.y))[0];
        }
        for (let i = 0; i < 4; i++) {
          const offsetAng = (i - 1.5) * 0.45;
          const baseAng = angleTo(origin.x, origin.y, cx, cy);
          this.fpvDrones.push({
            id: this.nextId++,
            team,
            x: clamp(origin.x + Math.cos(baseAng + offsetAng) * 26, 50, WORLD_W - 50),
            y: clamp(origin.y + Math.sin(baseAng + offsetAng) * 26, 50, WORLD_H - 50),
            tx: clamp(cx + rand(-45, 45), 60, WORLD_W - 60),
            ty: clamp(cy + rand(-45, 45), 60, WORLD_H - 60),
            targetSquadId: null,
            speed: 200,
            life: 13,
            dmg: 185,
            radius: 40
          });
        }
      }

      if (team === BLUE) {
        this.emitFactionRadio('commander', '指挥部', 'airstrike_call', `（${air.name}${calibrated ? '·侦察校准' : ''}）`);
        if (air.id === 'fpv_swarm') this.sfx.play('drone');
        if (air.id === 'missile_salvo') this.sfx.play('rocket');
      } else if (air.id === 'fpv_swarm') {
        this.emitFactionRadio('commander', '预警哨', 'airstrike_in', `（防空雷达捕捉敌方${air.name}）`);
      }
      if (fromPlayer) this.setTool('command');
      return true;
    }

    // --- UI Binding ---
    syncIconModeButton() {
      const iconButton = document.getElementById('btn-icon-mode');
      iconButton.textContent = this.iconMode === 'nato' ? '北约' : this.pixel ? '像素' : '剪影';
      iconButton.classList.toggle('active', this.iconMode === 'nato');
    }

    setMapStyle(style, remember = true) {
      const pixel = style === 'pixel';
      const name = pixel ? 'pixel' : 'paper';
      if (pixel && !this.pixelRenderer) this.pixelRenderer = new PixelFront();
      this.pixel = pixel ? this.pixelRenderer : null;
      document.body.classList.toggle('pixel-mode', pixel);
      for (const button of document.querySelectorAll('#style-picker button')) {
        button.setAttribute('aria-pressed', String(button.dataset.style === name));
      }
      document.getElementById('btn-style').textContent = pixel ? '切换到纸面版' : '切换到像素版';
      this.syncIconModeButton();
      if (!remember) return;
      try { localStorage.setItem('defilade_style', name); } catch {}
      // Keep direct links shareable without reloading an active battle.
      try {
        const link = new URL(window.location.href);
        link.searchParams.set('style', name);
        history.replaceState(history.state, '', link);
      } catch {}
      if (this.running && !this.textMode) {
        if (this.sheetOpen) this.renderReinforceSheet();
        this.renderRoster();
        this.renderHud();
        this.render();
        this.renderMinimap();
      }
    }

    showBriefing() {
      const dialog = document.getElementById('start-overlay');
      this.updateContinueButton();
      this.syncModeUI();
      dialog.querySelector('.seed-settings').open = false;
      if (!dialog.open) dialog.showModal();
      dialog.querySelector('.mode-card.active')?.focus({ preventScroll: true });
      dialog.querySelector('.brief-scroll').scrollTop = 0;
    }

    syncModeUI() {
      const dialog = document.getElementById('start-overlay');
      const picks = {
        mode: this.mode, size: this.mapSize, faction: this.playerFactionId,
        enemy: this.enemyFactionChoice, diff: this.difficulty
      };
      for (const [key, value] of Object.entries(picks)) {
        for (const button of dialog.querySelectorAll(`button[data-${key}]`)) {
          const selected = button.dataset[key] === value;
          button.classList.toggle('active', selected);
          button.setAttribute('aria-pressed', String(selected));
        }
      }
      const info = MODE_BRIEFS[this.mode] || MODE_BRIEFS.frontlines;
      const bar = document.getElementById('mode-brief-bar');
      const txt = document.getElementById('mode-brief-text');
      const chips = document.getElementById('mode-brief-chips');
      if (bar) bar.dataset.mode = this.mode;
      if (txt) txt.textContent = info.summary;
      if (chips) {
        chips.innerHTML = info.chips.map((c) => `<span>${escapeHtml(c)}</span>`).join('');
      }
      document.querySelectorAll('#map-size-picker .diff-btn').forEach((b) => {
        const sz = b.dataset.size;
        if (sz && info.sizeLabels?.[sz]) b.textContent = info.sizeLabels[sz];
      });
      this.syncMapMetaUI();
    }

    bindUI() {
      const dialog = document.getElementById('start-overlay');
      dialog.addEventListener('cancel', (event) => event.preventDefault());
      dialog.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') event.preventDefault();
      });
      const seedSettings = dialog.querySelector('.seed-settings');
      seedSettings.addEventListener('toggle', () => {
        if (seedSettings.open) seedSettings.scrollIntoView({ block: 'nearest' });
      });

      dialog.querySelector('.brief-scroll').addEventListener('click', (event) => {
        const button = event.target.closest('.mode-card, .diff-btn, .faction-btn');
        if (!button) return;
        const { mode, size, faction, enemy, diff } = button.dataset;
        if (mode) {
          this.mode = mode;
          if (!this.userPickedMapSize) {
            this.mapSize = mode === 'grand' ? 'large' : 'standard';
          }
        } else if (size) {
          this.userPickedMapSize = true;
          this.mapSize = size;
        } else if (faction) this.playerFactionId = faction;
        else if (enemy) this.enemyFactionChoice = enemy;
        else if (diff) this.difficulty = diff;
        this.syncModeUI();
      });

      for (const button of dialog.querySelectorAll('#style-picker button')) {
        button.addEventListener('click', () => this.setMapStyle(button.dataset.style));
      }
      document.getElementById('btn-style').addEventListener('click', () => {
        this.setMapStyle(this.pixel ? 'paper' : 'pixel');
      });

      const more = document.getElementById('btn-more');
      const menu = document.getElementById('field-menu');
      const setMenu = (open) => {
        menu.classList.toggle('hidden', !open);
        more.setAttribute('aria-expanded', String(open));
      };
      const sound = document.getElementById('btn-sound');
      const narrowHud = window.matchMedia('(max-width: 389px)');
      const placeSoundToggle = () => narrowHud.matches ? menu.prepend(sound) : more.before(sound);
      placeSoundToggle();
      narrowHud.addEventListener('change', placeSoundToggle);
      more.addEventListener('click', () => setMenu(menu.classList.contains('hidden')));
      menu.addEventListener('click', () => setMenu(false));
      document.addEventListener('focusin', (event) => {
        if (event.target !== more && !menu.contains(event.target)) setMenu(false);
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !menu.classList.contains('hidden')) {
          setMenu(false);
          more.focus();
          event.stopPropagation();
        }
      });

      const seedInput = document.getElementById('map-seed-input');
      if (seedInput) {
        seedInput.addEventListener('input', () => {
          const val = seedInput.value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
          if (val) {
            this.mapSeed = val;
            this.syncMapMetaUI();
          }
        });
      }

      const seedRandBtn = document.getElementById('btn-seed-random');
      if (seedRandBtn) {
        seedRandBtn.addEventListener('click', () => {
          this.mapSeed = generateRandomSeed();
          if (seedInput) seedInput.value = this.mapSeed;
          this.syncMapMetaUI();
          this.sfx.play('pencil');
        });
      }

      const launchNewBattle = (useTextMode) => {
        if (seedInput && seedInput.value.trim()) {
          this.mapSeed = normalizeSeed(seedInput.value);
          seedInput.value = this.mapSeed;
        } else if (!this.mapSeed || this.mapSeed === 'CLASSIC') {
          this.mapSeed = generateRandomSeed();
        }
        document.getElementById('start-overlay').close();
        document.getElementById('result-modal').classList.add('hidden');
        this.running = true;
        this.paused = false;
        this.speed = 1;
        this.textMode = useTextMode;
        this.resetWorld();
        this.setTextMode(useTextMode, false);
        this.sfx.play('pencil');
      };

      document.getElementById('btn-launch').addEventListener('click', () => launchNewBattle(false));
      document.getElementById('btn-launch-text')?.addEventListener('click', () => launchNewBattle(true));

      document.getElementById('btn-continue-save').addEventListener('click', () => {
        if (this.loadFromSlot('auto')) {
          document.getElementById('start-overlay').close();
          document.getElementById('result-modal').classList.add('hidden');
          this.sfx.play('pencil');
        }
      });

      document.getElementById('btn-save').addEventListener('click', () => {
        this.renderSaveModal();
        document.getElementById('save-modal').classList.remove('hidden');
      });
      document.getElementById('btn-close-save').addEventListener('click', () => {
        document.getElementById('save-modal').classList.add('hidden');
      });

      document.getElementById('btn-radio-toggle').addEventListener('click', () => this.toggleRadioDrawer());
      document.getElementById('btn-close-radio').addEventListener('click', () => this.toggleRadioDrawer(false));
      document.querySelectorAll('.radio-filters .rf-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.radioFilter = btn.dataset.filter;
          document.getElementById('radio-list').scrollTop = 0;
          this.renderRadioDrawer();
        });
      });

      document.getElementById('btn-cmd-view')?.addEventListener('click', () => {
        this.setCmdViewMode(this.cmdViewMode === 'off' ? 'both' : 'off');
      });
      document.getElementById('btn-close-cmd')?.addEventListener('click', () => this.setCmdViewMode('off'));
      document.getElementById('btn-cmd-nofog')?.addEventListener('click', (e) => {
        this.spectateNoFog = !this.spectateNoFog;
        e.currentTarget.textContent = this.spectateNoFog ? '迷雾:关' : '迷雾:开';
        e.currentTarget.classList.toggle('active', this.spectateNoFog);
        this.render();
      });
      document.querySelectorAll('#commander-drawer .cv-btn').forEach((btn) => {
        btn.addEventListener('click', () => this.setCmdViewMode(btn.dataset.cmdview || 'both'));
      });
      document.getElementById('btn-mode-extra')?.addEventListener('click', () => {
        if (this.tool === 'trench_line') {
          this.triggerSelectedFoxhole();
          this.setTool('command');
        } else if (this.tool === 'assault') {
          const sec = this.map.sectors.find((s) => s.id === 'B' && s.owner !== BLUE)
            || this.map.sectors.find((s) => s.owner !== BLUE)
            || this.map.sectors[0];
          this.orderCoordinatedAssault(BLUE, sec ? sec.x : this.map.hqs.red.x, sec ? sec.y : this.map.hqs.red.y, true);
        }
      });
      document.getElementById('btn-tac-assault')?.addEventListener('click', () => {
        if (!this.running) return;
        if (this.tool === 'assault') {
          const sec = this.map.sectors.find((s) => s.id === 'B' && s.owner !== BLUE)
            || this.map.sectors.find((s) => s.owner !== BLUE)
            || this.map.sectors[0];
          this.orderCoordinatedAssault(BLUE, sec ? sec.x : this.map.hqs.red.x, sec ? sec.y : this.map.hqs.red.y, true);
        } else {
          this.setTool('assault');
        }
      });
      document.getElementById('btn-tac-retreat')?.addEventListener('click', () => {
        if (!this.running) return;
        this.orderRetreatRescue(BLUE, null, true);
      });

      document.getElementById('btn-pause').addEventListener('click', () => {
        if (!this.running) return;
        this.paused = !this.paused;
        this.updateSpeedBtn();
      });

      document.getElementById('btn-speed').addEventListener('click', () => {
        if (!this.running) return;
        if (this.paused) { this.paused = false; this.speed = 1; }
        else if (this.speed === 1) this.speed = 2;
        else this.paused = true;
        this.updateSpeedBtn();
      });

      document.getElementById('btn-copilot').addEventListener('click', (e) => {
        this.copilot = !this.copilot;
        e.currentTarget.classList.toggle('active', this.copilot);
        document.getElementById('ai-posture-pill').classList.toggle('hidden', !this.copilot);
        this.postTicker(this.copilot ? '🤖 已开启 AI 托管：五阶段战略大脑接管指挥（随时可手动介入）' : '✋ 已切换回手动指挥');
        if (this.textMode) this.renderTextView(true);
      });

      const iconModeBtn = document.getElementById('btn-icon-mode');
      if (iconModeBtn) {
        iconModeBtn.addEventListener('click', () => {
          this.iconMode = this.iconMode === 'nato' ? 'silhouette' : 'nato';
          try {
            if (typeof localStorage !== 'undefined') localStorage.setItem('defilade_icon_mode', this.iconMode);
          } catch {}
          this.syncIconModeButton();
          this.renderRoster();
          if (this.sheetOpen) this.renderReinforceSheet();
          this.render();
          this.postTicker(this.iconMode === 'nato' ? '已切换至北约 APP-6 军标模式' : this.pixel ? '已切换至像素兵种图标' : '已切换至全兵种矢量剪影模式');
        });
      }

      document.getElementById('btn-text-mode')?.addEventListener('click', () => {
        this.setTextMode(!this.textMode, true);
        this.sfx.play('pencil');
      });

      const textStage = document.getElementById('text-stage');
      if (textStage) {
        textStage.addEventListener('click', (e) => {
          const el = e.target.closest('[data-act]');
          if (!el || el.disabled) return;
          e.stopPropagation();
          this.handleTextAction(el.dataset.act, el.dataset);
        });
      }

      document.getElementById('btn-manual').addEventListener('click', () => {
        document.getElementById('manual-modal').classList.remove('hidden');
      });
      document.getElementById('btn-close-manual').addEventListener('click', () => document.getElementById('manual-modal').classList.add('hidden'));
      document.getElementById('btn-resume-from-manual').addEventListener('click', () => document.getElementById('manual-modal').classList.add('hidden'));
      document.getElementById('btn-restart-from-manual').addEventListener('click', () => {
        document.getElementById('manual-modal').classList.add('hidden');
        this.running = false;
        this.gameOver = false;
        if (this.rosterOpen) this.setRosterOpen(false);
        this.sfx.stop();
        this.showBriefing();
      });

      const rematchSameBtn = document.getElementById('btn-rematch-same');
      if (rematchSameBtn) {
        rematchSameBtn.addEventListener('click', () => {
          document.getElementById('result-modal').classList.add('hidden');
          this.running = true; this.paused = false; this.resetWorld();
        });
      }
      document.getElementById('btn-rematch').addEventListener('click', () => {
        this.mapSeed = generateRandomSeed();
        const si = document.getElementById('map-seed-input');
        if (si) si.value = this.mapSeed;
        document.getElementById('result-modal').classList.add('hidden');
        this.running = true; this.paused = false; this.resetWorld();
      });
      document.getElementById('btn-switch-faction').addEventListener('click', () => {
        document.getElementById('result-modal').classList.add('hidden');
        this.running = false;
        this.gameOver = false;
        this.sfx.stop();
        this.showBriefing();
      });
      document.getElementById('btn-start-wave-now').addEventListener('click', () => {
        if (this.mode === 'defense' && this.prepTimer > 0) {
          this.prepTimer = 0.05;
          this.supply.blue += 25;
          this.postTicker('提前接敌奖励 +25 补给！');
        }
      });

      document.getElementById('btn-zoom-in').addEventListener('click', () => this.adjustZoom(1.25));
      document.getElementById('btn-zoom-out').addEventListener('click', () => this.adjustZoom(0.8));
      document.getElementById('btn-zoom-reset').addEventListener('click', () => this.fitCameraToBattle());

      // Bottom 5 action buttons
      document.getElementById('act-command').addEventListener('click', () => this.setTool('command'));
      document.getElementById('selection-chip').addEventListener('click', () => {
        const sq = this.squads.find((s) => s.id === this.selectedSquadId && !s.dead);
        if (sq) this.locatePoint(this.getSquadCenter(sq));
      });
      document.getElementById('lane-route').addEventListener('click', () => {
        if (this.isLaneMode()) this.locatePoint(this.laneObjective());
      });
      document.getElementById('act-advance').addEventListener('click', () => {
        if (!this.running || !this.isLaneMode() || this.gameOver) return;
        const sq = this.getOrSelectBlueSquad();
        if (!sq) return this.postTicker('请先增援一支小队');
        const target = this.laneObjective();
        this.setTool('command');
        this.issueSquadMove(sq, target.x, target.y, 'move');
        this.postTicker(`${sq.label} 正在向${target.name || '敌方指挥部'}推进`);
        this.sfx.play('pencil');
      });
      document.getElementById('act-flank').addEventListener('click', () => this.setTool('flank'));
      document.getElementById('act-foxhole').addEventListener('click', () => {
        const sel = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
        if (sel && (sel.spec.role === 'recon' || sel.passengerSquadId)) {
          this.triggerContextAction();
          return;
        }
        if (this.tool === 'trench_line') {
          this.triggerSelectedFoxhole();
          this.setTool('command');
        } else {
          this.setTool('trench_line');
        }
      });
      document.getElementById('act-special').addEventListener('click', () => {
        if (this.playerFactionId === 'rebels') {
          this.setTool(this.tool === 'ied' ? 'command' : 'ied');
        } else {
          this.triggerSelectedSmoke();
        }
      });
      document.getElementById('btn-cancel-mode').addEventListener('click', () => this.setTool('command'));

      document.querySelectorAll('#sheet-tabs .sheet-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          this.sheetCategory = tab.dataset.cat;
          document.querySelectorAll('#sheet-tabs .sheet-tab').forEach((t) => t.classList.toggle('active', t === tab));
          this.renderReinforceSheet();
        });
      });

      document.getElementById('btn-roster').addEventListener('click', () => this.setRosterOpen(true));
      document.getElementById('btn-roster-close').addEventListener('click', () => this.setRosterOpen(false));
      document.getElementById('roster-filters').addEventListener('click', (event) => {
        const group = event.target.closest('button')?.dataset.group;
        if (!group) return;
        this.rosterFilter = group;
        this.renderRoster();
        document.getElementById('squad-roster').scrollTop = 0;
      });
      document.addEventListener('pointerdown', (event) => {
        if (!this.rosterOpen || event.target.closest('#roster-strip')) return;
        this.setRosterOpen(false);
        // A tap dismissing the panel must never send a move order to the map underneath.
        if (event.target === this.canvas) event.stopPropagation();
      }, true);

      document.getElementById('act-reinforce').addEventListener('click', () => {
        this.sheetOpen = !this.sheetOpen;
        document.getElementById('reinforce-sheet').classList.toggle('hidden', !this.sheetOpen);
        document.getElementById('act-reinforce').classList.toggle('open', this.sheetOpen);
        this.renderReinforceSheet();
      });
      document.getElementById('btn-close-sheet').addEventListener('click', () => {
        this.sheetOpen = false;
        document.getElementById('reinforce-sheet').classList.add('hidden');
        document.getElementById('act-reinforce').classList.remove('open');
      });
    }

    updateSpeedBtn() {
      this.sfx.sync();
      const pause = document.getElementById('btn-pause');
      pause.classList.toggle('paused', this.paused);
      pause.setAttribute('aria-label', this.paused ? '继续' : '暂停');
      document.getElementById('speed-label').textContent = `${this.speed}×`;
    }

    updateSpecialButton() {
      const sym = document.getElementById('act-special-sym');
      const lbl = document.getElementById('act-special-lbl');
      if (this.playerFactionId === 'rebels') {
        sym.setAttribute('d', 'M6 12L8 6L11 9L15 3L16 10L22 8L19 14L22 18L15 17L11 21L9 17L3 18L5 15L2 11Z');
        lbl.textContent = '埋IED';
      } else {
        sym.setAttribute('d', 'M7 18H6a4 4 0 1 1 0-8 6 6 0 0 1 12-1 4.5 4.5 0 0 1 0 9H11M8 14H15');
        lbl.textContent = '烟雾';
      }
      this.updateContextActionButtons();
    }

    updateContextActionButtons() {
      const sym = document.getElementById('act-foxhole-sym');
      const lbl = document.getElementById('act-foxhole-lbl');
      if (!sym || !lbl) return;
      const sel = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
      if (sel && sel.spec.role === 'recon') {
        if (sel.droneMode === 'fpv') {
          sym.setAttribute('d', 'M2 12Q12-3 22 12Q12 27 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0');
          lbl.textContent = '切侦察';
        } else {
          sym.setAttribute('d', 'M4 4L20 20M4 20L20 4M2 6V2H6M18 2H22V6M2 18V22H6M18 22H22V18M9 9H15V15H9Z');
          lbl.textContent = '切FPV';
        }
      } else if (sel && sel.passengerSquadId) {
        sym.setAttribute('d', 'M10 4H4V20H10M10 12H22M17 7L22 12L17 17');
        lbl.textContent = '下车';
      } else {
        sym.setAttribute('d', 'M2 8H7L9 17H15L17 8H22M2 13L5 10M3 18L6 15M18 14L21 11M19 19L22 16');
        lbl.textContent = '战壕';
      }
    }

    setCmdViewMode(mode) {
      const valid = ['off', 'blue', 'red', 'both'];
      this.cmdViewMode = valid.includes(mode) ? mode : 'off';
      const open = this.cmdViewMode !== 'off';
      const btn = document.getElementById('btn-cmd-view');
      if (btn) btn.classList.toggle('active', open);
      const drawer = document.getElementById('commander-drawer');
      if (drawer) drawer.classList.toggle('hidden', !open || this.textMode);
      if (open && !this.textMode && this.radioOpen) this.toggleRadioDrawer(false);
      document.querySelectorAll('#commander-drawer .cv-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.cmdview === this.cmdViewMode);
      });
      const tsCard = document.getElementById('ts-commander-card');
      if (tsCard) tsCard.classList.toggle('hidden', !open);
      document.querySelectorAll('#ts-cmd-tabs .ts-fbtn').forEach((b) => {
        b.classList.toggle('active', b.dataset.view === this.cmdViewMode);
      });
      const tsBtn = document.getElementById('ts-btn-cmd');
      if (tsBtn) tsBtn.classList.toggle('primary', open);
      if (open) {
        if (this.blueCommander && this.blueCommander.thought.focusName === '—') {
          const intelB = this.blueCommander.assessTheater();
          this.blueCommander.computeThoughtSnapshot(intelB, this.blueCommander.previewDeployment(intelB), '等待手动下令', !this.copilot);
        }
        if (this.redCommander && this.redCommander.thought.focusName === '—') {
          const intelR = this.redCommander.assessTheater();
          this.redCommander.computeThoughtSnapshot(intelR, this.redCommander.previewDeployment(intelR), '待命', false);
        }
        this.renderCommanderPanels();
      }
      if (this.textMode) this.renderTextView(true);
      else this.handleResize();
    }

    renderCommanderPanels() {
      if (this.cmdViewMode === 'off') return;
      const sides = this.cmdViewMode === 'both' ? [this.blueCommander, this.redCommander]
        : (this.cmdViewMode === 'red' ? [this.redCommander] : [this.blueCommander]);
      const buildCardHtml = (cmd, stealth = false) => {
        if (!cmd) return '';
        const t = cmd.thought || {};
        const isRed = cmd.team === RED;
        const sideName = isRed ? '红方指挥官' : (this.copilot ? '蓝方托管指挥官' : '蓝方参谋视角');
        const facName = FACTIONS[cmd.factionId]?.name || '';
        const deployHtml = (t.deployment || []).map((d) =>
          `<span class="${stealth ? 'ts-tag' : 'cmd-chip'}">${escapeHtml(d.label)}·${escapeHtml(d.role)}→${escapeHtml(d.target)}</span>`
        ).join('') || `<span class="${stealth ? 'ts-sub' : 'cmd-meta'}">暂无编组部署</span>`;
        const stepHtml = (t.steps || []).map((st) => `<li>${escapeHtml(st)}</li>`).join('');
        if (stealth) {
          return `<div class="ts-mind-col${isRed ? ' red' : ''}">
            <div class="ts-mind-head"><span>${sideName} · ${escapeHtml(facName)}</span><span class="ts-tag">${escapeHtml(t.doctrine || '')} · ${escapeHtml(t.postureLabel || '')}</span></div>
            <div class="ts-sub">目标：${escapeHtml(t.focusName || '—')} | ${escapeHtml(t.intelNote || '')} | ${escapeHtml(t.supplyNote || '')}</div>
            <div class="ts-mind-chips">${deployHtml}</div>
            <ul class="ts-mind-steps">${stepHtml}</ul>
          </div>`;
        }
        return `<article class="cmd-card ${isRed ? 'red' : 'blue'}">
          <div class="cmd-card-head">
            <span class="cmd-card-title">${sideName} · ${escapeHtml(facName)}</span>
            <span class="cmd-badge">${escapeHtml(t.doctrine || '')} · ${escapeHtml(t.postureLabel || '')}</span>
          </div>
          <div class="cmd-meta">核心目标：<strong>${escapeHtml(t.focusName || '—')}</strong> · ${escapeHtml(t.intelNote || '')} · ${escapeHtml(t.supplyNote || '')}</div>
          <div class="cmd-sec-label">排兵布阵</div>
          <div class="cmd-deploy-row">${deployHtml}</div>
          <div class="cmd-sec-label">实时思考链</div>
          <ul class="cmd-thought-list">${stepHtml}</ul>
        </article>`;
      };
      const panelEl = document.getElementById('commander-panels');
      if (panelEl) {
        panelEl.classList.toggle('both', this.cmdViewMode === 'both');
        panelEl.innerHTML = sides.map((c) => buildCardHtml(c, false)).join('');
      }
      const tsBody = document.getElementById('ts-commander-body');
      if (tsBody) {
        tsBody.classList.toggle('both', this.cmdViewMode === 'both');
        tsBody.innerHTML = sides.map((c) => buildCardHtml(c, true)).join('');
      }
    }

    triggerContextAction() {
      const sel = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
      if (sel && sel.spec.role === 'recon') {
        sel.droneMode = sel.droneMode === 'fpv' ? 'recon' : 'fpv';
        this.updateContextActionButtons();
        this.postTicker(sel.droneMode === 'fpv'
          ? `✈ ${sel.label} 已切至【FPV自爆】模式（轻点敌军或远方目标俯冲猎坦，剩${sel.droneStock}架）`
          : `◉ ${sel.label} 已切至【侦察开雾】模式（轻点迷雾区放飞盘旋15s，剩${sel.droneStock}架）`);
        this.sfx.play('pencil');
        return;
      }
      if (sel && sel.passengerSquadId) {
        this.disembarkSquad(sel, false);
        return;
      }
      this.triggerSelectedFoxhole();
    }

    setTool(next) {
      if (next === 'flank' && this.isLaneMode()) return;
      this.tool = next;
      this.flankDraft = null;
      this.airDraft = null;
      this.trenchDraft = null;
      document.querySelectorAll('#action-bar .act-btn[data-tool]').forEach((b) => {
        const match = b.dataset.tool === next
          || (b.dataset.tool === 'special' && next === 'ied')
          || (b.dataset.tool === 'foxhole' && next === 'trench_line');
        b.classList.toggle('active', match);
      });
      document.getElementById('btn-tac-assault')?.classList.toggle('active', next === 'assault');
      const banner = document.getElementById('mode-banner');
      const txt = document.getElementById('mode-banner-text');
      const cost = document.getElementById('mode-banner-cost');
      const extraBtn = document.getElementById('btn-mode-extra');
      if (extraBtn) extraBtn.classList.add('hidden');
      if (next === 'flank') {
        banner.classList.remove('hidden');
        txt.textContent = '单指拖动绘制包抄迂回折线';
        cost.textContent = '';
      } else if (next === 'assault') {
        banner.classList.remove('hidden');
        txt.textContent = '轻点目标据点或坐标，发动步坦/侧翼/掩护协同进攻';
        cost.textContent = '免费';
        if (extraBtn) { extraBtn.textContent = '就近强攻'; extraBtn.classList.remove('hidden'); }
      } else if (next === 'trench_line') {
        banner.classList.remove('hidden');
        txt.textContent = '拖动划战壕线（≤5节点连壕），或轻点单点掘壕';
        cost.textContent = '免费';
        if (extraBtn) { extraBtn.textContent = '原地挖'; extraBtn.classList.remove('hidden'); }
      } else if (next === 'bunker') {
        banner.classList.remove('hidden');
        txt.textContent = '轻点空地由工兵修筑野战地堡（HP 220）';
        cost.textContent = `${BUNKER_COST} 补给`;
      } else if (next === 'ied') {
        banner.classList.remove('hidden');
        txt.textContent = '轻点公路埋设自动引爆 IED';
        cost.textContent = '25 补给';
      } else if (next === 'tunnel') {
        banner.classList.remove('hidden');
        txt.textContent = '轻点战场放置叛军地道出口';
        cost.textContent = '45 补给';
      } else if (next === 'resupply') {
        banner.classList.remove('hidden');
        txt.textContent = '轻点战场/前线部队派发前线补给车（满弹+回血+卸弹药箱）';
        cost.textContent = `${RESUPPLY_COST} 补给`;
      } else if (next === 'air_strike') {
        const air = FACTIONS[this.playerFactionId]?.airSupport;
        banner.classList.remove('hidden');
        if (air?.id === 'cas_airstrike') txt.textContent = '拖动划出空袭航线（或轻点目标区）';
        else if (air?.id === 'missile_salvo') txt.textContent = '轻点目标区呼出伊斯坎德尔导弹齐射';
        else txt.textContent = '轻点目标区释放 4 架 FPV 自爆蜂群';
        cost.textContent = air ? `${air.cost} 补给` : '';
      } else {
        banner.classList.add('hidden');
      }
    }

    // --- v1.5.5 Fair Non-Telepathic Strike Detection Helpers ---
    hasTeamAirWarning(team) {
      return this.soldiers.some((s) => s.team === team && s.state === 'alive' && !s.embarked && s.spec.role === 'aa')
        || this.reconDrones.some((d) => d.team === team);
    }

    isArtilleryAudibleTo(ar, team) {
      if (!ar || ar.team === team) return false;
      if (ar.fuse <= 0.65) return true;
      return (ar.barrageIdx || 0) > 0 && (this.recentExplosions || []).some((ex) => ex.team === ar.team && dist(ex.x, ex.y, ar.x, ar.y) <= 135);
    }

    isAirStrikeDetectedBy(st, team) {
      if (!st || st.team === team) return false;
      const hasAA = this.hasTeamAirWarning(team);
      if (st.kind === 'cas') {
        return st.phase === 'pass' || st.timer <= (hasAA ? 1.55 : 0.85);
      }
      if (st.kind === 'missile') {
        return st.timer <= (hasAA ? 1.55 : 0.75);
      }
      return false;
    }

    // --- v1.5.5 Organized Coordinated Assault & Retreat-Rescue ---
    orderCoordinatedAssault(team, tx, ty, fromPlayer = true) {
      const candidates = this.squads.filter((sq) =>
        sq.team === team && !sq.dead && !sq.embarkedVehicleId &&
        sq.order !== 'dig_foxhole' && sq.order !== 'build_bunker' && sq.order !== 'retreat_rescue' &&
        (fromPlayer || !this.isManuallyDirected(sq)) && sq.ammo > 10 &&
        sq.soldiers.some((s) => s.state === 'alive')
      );
      if (candidates.length === 0) {
        if (fromPlayer) this.postTicker('当前无可用参战小队发动协同进攻');
        return false;
      }
      const targetX = clamp(tx, 90, WORLD_W - 90);
      const targetY = this.clampWorldY(ty, this.isLaneMode() ? 66 : 85);
      let sumX = 0, sumY = 0;
      for (const sq of candidates) {
        const c = this.getSquadCenter(sq);
        sumX += c.x; sumY += c.y;
      }
      const avgX = sumX / candidates.length, avgY = sumY / candidates.length;
      const angToTarget = angleTo(avgX, avgY, targetX, targetY);
      const distAvg = dist(avgX, avgY, targetX, targetY);
      const stageDist = Math.min(200, Math.max(95, distAvg * 0.45));
      const stageX = clamp(targetX - Math.cos(angToTarget) * stageDist, 90, WORLD_W - 90);
      const stageY = this.clampWorldY(targetY - Math.sin(angToTarget) * stageDist, this.isLaneMode() ? 66 : 85);
      const perp = angToTarget + Math.PI / 2;
      const latScale = this.isLaneMode() ? 0.5 : 1;

      let infIdx = 0, overwatchIdx = 0;
      const squadIds = [];
      for (const sq of candidates) {
        squadIds.push(sq.id);
        if (fromPlayer) sq.manualUntil = 0;
        this.ungarrisonSquad(sq);
        if (sq.type === 'mg' || sq.spec.role === 'at' || sq.spec.role === 'recon') {
          sq.tacRole = 'overwatch';
          const side = (overwatchIdx++ % 2 === 0) ? -1 : 1;
          const ox = clamp(targetX - Math.cos(angToTarget) * 165 + Math.cos(perp) * 78 * latScale * side, 70, WORLD_W - 70);
          const oy = this.clampWorldY(targetY - Math.sin(angToTarget) * 165 + Math.sin(perp) * 78 * latScale * side, 70);
          this.moveSquad(sq, ox, oy, 'move');
        } else if (sq.spec.isTank) {
          sq.tacRole = 'armor_support';
          const ax = clamp(stageX - Math.cos(angToTarget) * 58, 70, WORLD_W - 70);
          const ay = this.clampWorldY(stageY - Math.sin(angToTarget) * 58, 70);
          this.moveSquad(sq, ax, ay, 'move');
        } else if (sq.spec.canCarry) {
          sq.tacRole = 'mech';
          const mx = clamp(stageX + Math.cos(perp) * 65 * latScale, 70, WORLD_W - 70);
          const my = this.clampWorldY(stageY + Math.sin(perp) * 65 * latScale, 70);
          this.moveSquad(sq, mx, my, 'move');
        } else if (sq.spec.role === 'medic' || sq.spec.role === 'aa') {
          sq.tacRole = 'support_tail';
          const sx = clamp(stageX - Math.cos(angToTarget) * 115, 70, WORLD_W - 70);
          const sy = this.clampWorldY(stageY - Math.sin(angToTarget) * 115, 70);
          this.moveSquad(sq, sx, sy, 'move');
        } else {
          const isFlank = (infIdx % 2 === 1);
          sq.tacRole = isFlank ? 'flank' : 'vanguard';
          const side = infIdx % 4 === 1 ? 1 : -1;
          infIdx++;
          const sx = clamp(stageX + Math.cos(perp) * (isFlank ? 68 * latScale * side : 18 * side), 70, WORLD_W - 70);
          const sy = this.clampWorldY(stageY + Math.sin(perp) * (isFlank ? 68 * latScale * side : 18 * side), 70);
          this.moveSquad(sq, sx, sy, 'move');
        }
      }

      if (!this.coordinatedOps) this.coordinatedOps = { blue: null, red: null };
      this.coordinatedOps[team] = {
        team, tx: targetX, ty: targetY, stageX, stageY, ang: angToTarget,
        phase: 'staging', timer: 3.2, elapsed: 0, squadIds, smokedIds: []
      };
      if (fromPlayer) {
        this.postTicker(`协同进攻：${candidates.length} 支小队正在 (${worldToGridCode(stageX, stageY)}) 集结，准备突击 (${worldToGridCode(targetX, targetY)})！`, 'commander', '指挥部');
        this.setTool('command');
        this.sfx.play('pencil');
      }
      return true;
    }

    isOperationParticipant(sq, team) {
      return sq && sq.team === team && !sq.dead && !sq.embarkedVehicleId &&
        sq.order === 'move' && ASSAULT_ROLES.has(sq.tacRole) && !this.isManuallyDirected(sq) &&
        sq.soldiers.some((s) => s.state === 'alive');
    }

    restoreOperation(team, op, sqMap) {
      if (!op || op.team !== team || !Array.isArray(op.squadIds) ||
          !['staging', 'assaulting'].includes(op.phase) ||
          ![op.tx, op.ty, op.stageX, op.stageY, op.ang, op.timer, op.elapsed].every(Number.isFinite) ||
          op.timer <= 0 || op.elapsed < 0 || op.elapsed > OP_MAX_SECONDS) return null;
      const squadIds = [...new Set(op.squadIds)].filter((id) => this.isOperationParticipant(sqMap.get(id), team));
      const smokedIds = Array.isArray(op.smokedIds) ? op.smokedIds.filter((id) => squadIds.includes(id)) : [];
      return squadIds.length ? { ...op, squadIds, smokedIds } : null;
    }

    updateCoordinatedOps(dt) {
      if (!this.coordinatedOps) return;
      for (const team of [BLUE, RED]) {
        const op = this.coordinatedOps[team];
        if (!op) continue;
        op.elapsed = (op.elapsed || 0) + dt;
        const aliveList = op.squadIds.map((id) => this.squads.find((s) => s.id === id))
          .filter((sq) => this.isOperationParticipant(sq, team));
        if (aliveList.length !== op.squadIds.length) op.squadIds = aliveList.map((sq) => sq.id);
        if (aliveList.length === 0 || op.elapsed > OP_MAX_SECONDS) {
          this.coordinatedOps[team] = null;
          continue;
        }
        const perp = op.ang + Math.PI / 2;
        if (op.phase === 'staging') {
          op.timer -= dt;
          const frontSqs = aliveList.filter((s) => s.tacRole === 'vanguard' || s.tacRole === 'flank' || s.tacRole === 'armor_support');
          const arrived = frontSqs.filter((s) => dist(this.getSquadCenter(s).x, this.getSquadCenter(s).y, op.stageX, op.stageY) <= 115).length;
          if ((frontSqs.length > 0 && arrived / frontSqs.length >= 0.60) || op.timer <= 0) {
            op.phase = 'assaulting';
            op.timer = 22;
            op.smokedIds = op.smokedIds || [];
            let flankSign = 1;
            let smokeCount = 0;
            for (const sq of aliveList) {
              if (sq.tacRole === 'vanguard') {
                const c = this.getSquadCenter(sq);
                if (sq.smokesLeft > 0 && !op.smokedIds.includes(sq.id) && dist(c.x, c.y, op.tx, op.ty) <= 420) {
                  sq.smokesLeft--;
                  op.smokedIds.push(sq.id);
                  const smX = clamp(lerp(c.x, op.tx, 0.52), 55, WORLD_W - 55);
                  const smY = this.clampWorldY(lerp(c.y, op.ty, 0.52), 55);
                  this.spawnSmoke(smX, smY, 64, 9.0);
                  smokeCount++;
                  const spk = this.getAliveSoldiers(sq)[0];
                  if (spk) this.setThought(spk, '掩护发烟', 1.8);
                }
                this.moveSquad(sq, op.tx + rand(-24, 24), this.clampWorldY(op.ty + rand(-24, 24), 66), 'move');
              } else if (sq.tacRole === 'flank' || sq.tacRole === 'mech') {
                const latOff = this.isLaneMode() ? 46 : 115;
                const wp = {
                  x: clamp(lerp(op.stageX, op.tx, 0.55) + Math.cos(perp) * latOff * flankSign, 70, WORLD_W - 70),
                  y: this.clampWorldY(lerp(op.stageY, op.ty, 0.55) + Math.sin(perp) * latOff * flankSign, 70)
                };
                flankSign = -flankSign;
                this.moveSquad(sq, op.tx + rand(-24, 24), this.clampWorldY(op.ty + rand(-24, 24), 66), 'move', null, null, [wp, { x: op.tx, y: op.ty }]);
              } else if (sq.tacRole === 'armor_support') {
                const txA = clamp(op.tx - Math.cos(op.ang) * 80, 70, WORLD_W - 70);
                const tyA = this.clampWorldY(op.ty - Math.sin(op.ang) * 80, 70);
                this.moveSquad(sq, txA, tyA, 'move');
              } else if (sq.tacRole === 'support_tail') {
                const txS = clamp(op.tx - Math.cos(op.ang) * 115, 70, WORLD_W - 70);
                const tyS = this.clampWorldY(op.ty - Math.sin(op.ang) * 115, 70);
                this.moveSquad(sq, txS, tyS, 'move');
              }
            }
            if (team === BLUE) {
              const smoke = smokeCount ? `已投烟 ×${smokeCount}` : '本次未投烟';
              this.postTicker(`协同进攻展开 · ${smoke} · ${aliveList.length} 队执行突击计划 (${worldToGridCode(op.tx, op.ty)})`, 'commander', '指挥部');
              this.sfx.play('pencil');
            }
          }
        } else {
          op.timer -= dt;
          op.smokedIds = op.smokedIds || [];
          for (const sq of aliveList) {
            if (sq.tacRole === 'vanguard' && sq.smokesLeft > 0 && !op.smokedIds.includes(sq.id)) {
              const c = this.getSquadCenter(sq);
              if (dist(c.x, c.y, op.tx, op.ty) <= 220) {
                sq.smokesLeft--;
                op.smokedIds.push(sq.id);
                const smX = clamp(lerp(c.x, op.tx, 0.52), 55, WORLD_W - 55);
                const smY = clamp(lerp(c.y, op.ty, 0.52), 55, WORLD_H - 55);
                this.spawnSmoke(smX, smY, 64, 9.0);
                const spk = this.getAliveSoldiers(sq)[0];
                if (spk) this.setThought(spk, '掩护发烟', 1.8);
              }
            }
          }
          const reached = aliveList.some((s) => (s.tacRole === 'vanguard' || s.tacRole === 'flank') && dist(this.getSquadCenter(s).x, this.getSquadCenter(s).y, op.tx, op.ty) <= 68);
          if (reached || op.timer <= 0) this.coordinatedOps[team] = null;
        }
      }
    }

    orderRetreatRescue(team, targetSquad = null, fromPlayer = true) {
      let targets = [];
      if (targetSquad && !targetSquad.dead && targetSquad.team === team) {
        targets = [targetSquad];
      } else {
        const sel = team === BLUE ? this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead) : null;
        const hasIssues = (sq) => {
          const alive = this.getAliveSoldiers(sq);
          const downed = sq.soldiers.some((s) => s.state === 'wounded_light' || s.state === 'wounded_critical');
          const curHp = alive.reduce((acc, s) => acc + s.hp, 0);
          const maxHp = Math.max(1, sq.spec.count * sq.spec.hp);
          const avgMorale = alive.length > 0 ? alive.reduce((acc, s) => acc + (s.morale ?? 100), 0) / alive.length : 100;
          return downed || sq.routed || avgMorale <= 35 || curHp / maxHp < 0.65 || alive.some((s) => s.underFireTimer > 0.2);
        };
        if (sel && hasIssues(sel)) {
          targets = [sel];
        } else {
          targets = this.squads.filter((sq) => {
            if (sq.team !== team || sq.dead || sq.embarkedVehicleId) return false;
            const alive = this.getAliveSoldiers(sq);
            const downed = sq.soldiers.some((s) => s.state === 'wounded_light' || s.state === 'wounded_critical');
            const curHp = alive.reduce((acc, s) => acc + s.hp, 0);
            const maxHp = Math.max(1, sq.spec.count * sq.spec.hp);
            const avgMorale = alive.length > 0 ? alive.reduce((acc, s) => acc + (s.morale ?? 100), 0) / alive.length : 100;
            return downed || sq.routed || avgMorale <= 35 || curHp / maxHp < 0.48;
          });
          if (targets.length === 0 && sel) targets = [sel];
        }
      }
      if (targets.length === 0) {
        if (fromPlayer) this.postTicker('当前无伤员或危急小队需要撤救');
        return false;
      }

      let smokeCount = 0;
      for (const sq of targets) {
        this.overrideSquadOrder(sq, fromPlayer);
        this.ungarrisonSquad(sq);
        const c = this.getSquadCenter(sq);
        const foe = this.findNearestEnemySoldier(c.x, c.y, team, 420);
        // Covering smoke screen between withdrawing squad and threat
        let smokeThrown = false;
        const smokePos = foe
          ? { x: clamp(lerp(c.x, foe.x, 0.45), 55, WORLD_W - 55), y: clamp(lerp(c.y, foe.y, 0.45), 55, WORLD_H - 55) }
          : { x: clamp(c.x + (team === BLUE ? 36 : -36), 55, WORLD_W - 55), y: c.y };
        if (sq.smokesLeft > 0) {
          sq.smokesLeft--;
          this.spawnSmoke(smokePos.x, smokePos.y, 68, 9.5);
          smokeThrown = true;
        } else {
          const helper = this.squads.find((h) => h !== sq && h.team === team && !h.dead && !h.embarkedVehicleId && h.smokesLeft > 0 && dist(this.getSquadCenter(h).x, this.getSquadCenter(h).y, c.x, c.y) <= 110);
          if (helper) {
            helper.smokesLeft--;
            this.spawnSmoke(smokePos.x, smokePos.y, 68, 9.5);
            smokeThrown = true;
          }
        }
        const dest = this.findSafeRescueDest(team, c.x, c.y);
        sq.order = 'retreat_rescue';
        sq.waypoints = [];
        sq.trenchQueue = [];
        sq.anchorX = dest.x;
        sq.anchorY = dest.y;
        sq.aiStateText = '撤救';
        sq.retreatTimer = 0;
        const aliveList = this.getAliveSoldiers(sq);
        const facId = team === BLUE ? this.playerFactionId : this.enemyFactionId;
        const fm = FACTION_MORALE[facId] || FACTION_MORALE.west;
        for (const sol of aliveList) {
          sol.morale = clamp((sol.morale ?? 100) + 18, 0, 100);
          if (sol.routTimer > 0) sol.routTimer *= 0.5;
        }
        if (sq.routed) {
          sq.routTimer = (sq.routTimer || 0) * 0.5;
          const newAvg = aliveList.length > 0 ? aliveList.reduce((acc, s) => acc + (s.morale ?? 100), 0) / aliveList.length : 100;
          sq.morale = Math.round(newAvg);
          if (newAvg >= fm.rallyThresh || sq.routTimer <= 0.1) {
            sq.routed = false;
            sq.routTimer = 0;
            for (const sol of aliveList) sol.routTimer = 0;
            if (aliveList[0]) this.speakSoldier(aliveList[0], 'rally_back', { tone: 'cheer', cooldown: 6 });
          }
        }
        const spk = aliveList[0];
        if (smokeThrown) smokeCount++;
        if (spk) this.setThought(spk, smokeThrown ? '发烟断后' : '掩护撤退', 2.2);

        // Dispatch nearest idle friendly medic squad toward sq center for stretcher extraction
        const medicSq = this.squads
          .filter((m) => m.team === team && !m.dead && !m.embarkedVehicleId && m.spec.role === 'medic' &&
            !targets.includes(m) && m.order !== 'retreat_rescue' && !this.isManuallyDirected(m))
          .sort((a, b) => dist(this.getSquadCenter(a).x, this.getSquadCenter(a).y, c.x, c.y) - dist(this.getSquadCenter(b).x, this.getSquadCenter(b).y, c.x, c.y))[0];
        if (medicSq) {
          this.overrideSquadOrder(medicSq, fromPlayer);
          this.moveSquad(medicSq, c.x, c.y);
          const ms = this.getAliveSoldiers(medicSq)[0];
          if (ms) this.setThought(ms, '担架接应', 2.2);
        }
      }

      if (fromPlayer) {
        const names = targets.map((s) => s.label).slice(0, 3).join('、');
        this.postTicker(`掩护撤救 · ${smokeCount ? `已投烟 ×${smokeCount}` : '本次未投烟'} · ${names} 向安全区撤离`, 'commander', '指挥部');
        this.sfx.play('pencil');
      }
      return true;
    }

    orderFieldBunker(sq, wx, wy, fromPlayer = true) {
      if (!sq || sq.dead || !sq.spec.canRepair || sq.embarkedVehicleId) {
        if (fromPlayer) this.postTicker('需选中己方工兵/爆破工兵（下车状态）修筑野战地堡');
        return false;
      }
      const existing = (this.map.buildings || []).filter((b) => b.kind === 'bunker_field' && b.owner === sq.team && b.state !== 'rubble').length;
      if (existing >= MAX_FIELD_BUNKERS) {
        if (fromPlayer) this.postTicker(`野战地堡已达上限（${MAX_FIELD_BUNKERS}座）`);
        return false;
      }
      if (this.supply[sq.team] < BUNKER_COST) {
        if (fromPlayer) this.postTicker(`补给不足：修筑野战地堡需 ${BUNKER_COST} 补给`);
        return false;
      }
      const tx = clamp(wx, 85, WORLD_W - 85);
      const ty = this.clampWorldY(wy, 75);
      if (this.map.buildings.some((b) => b.state !== 'rubble' && dist(b.x + b.w / 2, b.y + b.h / 2, tx, ty) < 48)) {
        if (fromPlayer) this.postTicker('目标位置过近其他建筑/堡垒，请换处空地');
        return false;
      }
      this.supply[sq.team] -= BUNKER_COST;
      this.overrideSquadOrder(sq, fromPlayer);
      this.ungarrisonSquad(sq);
      sq.order = 'build_bunker';
      sq.waypoints = [];
      sq.bunkerTarget = { x: Math.round(tx), y: Math.round(ty) };
      sq.bunkerTimer = BUNKER_BUILD_TIME;
      sq.anchorX = tx;
      sq.anchorY = ty;
      if (fromPlayer) {
        this.postTicker(`${sq.label} 前往 (${worldToGridCode(tx, ty)}) 修筑野战地堡（${BUNKER_BUILD_TIME}s）`);
        this.setTool('command');
        this.sfx.play('pencil');
      }
      return true;
    }

    triggerSelectedFoxhole() {
      const sq = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
      if (!sq) { this.postTicker('请先点选一支己方步兵小队'); return; }
      if (sq.spec.armor || sq.type === 'technical') { this.postTicker(`${sq.label} 为载具，无法挖战壕`); return; }
      if (sq.embarkedVehicleId) { this.postTicker(`${sq.label} 在车内，请先下车再挖战壕`); return; }
      if (this.getAliveSoldiers(sq).length === 0) return;
      this.overrideSquadOrder(sq);
      this.ungarrisonSquad(sq);
      sq.order = 'dig_foxhole';
      sq.waypoints = [];
      sq.trenchQueue = [];
      sq.foxholeTimer = sq.spec.role === 'engineer' ? 2.2 : 5.0;
      const c = this.getSquadCenter(sq);
      sq.anchorX = c.x;
      sq.anchorY = c.y;
      this.emitFactionRadio('soldier', sq.label, 'foxhole', `（${sq.spec.role === 'engineer' ? '加固战壕·' : '连线战壕·'}${sq.foxholeTimer.toFixed(1)}s）`);
      this.sfx.play('pencil');
    }

    triggerSelectedSmoke() {
      const sq = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
      if (!sq) { this.postTicker('请先点选一支己方小队'); return; }
      if (sq.smokesLeft <= 0) {
        if (this.supply.blue < 12) { this.postTicker(`${sq.label} 烟雾弹已空（补给不足12）`); return; }
        this.supply.blue -= 12;
      } else sq.smokesLeft--;
      const c = this.getSquadCenter(sq);
      const foe = this.findNearestEnemySoldier(c.x, c.y, BLUE, 360);
      const a = foe ? angleTo(c.x, c.y, foe.x, foe.y) : 0;
      this.spawnSmoke(c.x + Math.cos(a) * 52, c.y + Math.sin(a) * 52, 70, 10);
      this.postTicker(`💨 ${sq.label} 施放烟雾阻断敌方视野`);
      this.sfx.play('pencil');
    }

    renderReinforceSheet() {
      const fac = FACTIONS[this.playerFactionId];
      document.getElementById('sheet-faction-name').textContent = fac.name;
      document.querySelectorAll('#sheet-tabs .sheet-tab').forEach((t) => {
        t.classList.toggle('active', t.dataset.cat === this.sheetCategory);
      });
      const box = document.getElementById('unit-cards');
      box.innerHTML = '';

      const squadCount = this.squads.filter((s) => s.team === BLUE && !s.dead).length;
      const maxSquads = this.getMaxSquads(BLUE, false);
      const capBadge = document.getElementById('sheet-cap-badge');
      if (capBadge) {
        capBadge.textContent = `编制 ${squadCount}/${maxSquads}`;
        capBadge.classList.toggle('full', squadCount >= maxSquads);
      }
      if (this.sheetCategory === 'infantry' || this.sheetCategory === 'armor') {
        fac.roster
          .filter((item) => (item.cat || 'infantry') === this.sheetCategory)
          .forEach((item) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `unit-card${UNIT_SPECS[item.type]?.isTank ? ' tank' : ''}`;
            btn.disabled = this.supply.blue < item.cost || squadCount >= maxSquads;
            btn.innerHTML = `
              <div class="unit-card-top">
                <span class="unit-card-name-wrap">
                  <span class="unit-card-icon">${getUnitSvg(item.type, this.iconMode, 'recon', '#1d2936')}</span>
                  <span class="unit-card-name">${item.name}</span>
                </span>
                <span class="unit-card-cost">${item.cost}</span>
              </div>
              <span class="unit-card-desc">${item.desc}</span>`;
            if (this.pixel && !this.textMode && this.iconMode !== 'nato') {
              btn.querySelector('.unit-card-icon').replaceChildren(this.pixel.copyIcon(item.type, BLUE, this.playerFactionId));
              const card = document.createElement('span');
              card.className = 'unit-card-armament';
              card.textContent = Arsenal.summary(item.type, this.playerFactionId, UNIT_SPECS[item.type]);
              btn.appendChild(card);
            }
            btn.addEventListener('click', () => this.buyUnit(item));
            box.appendChild(btn);
          });
        return;
      }

      // Support tab: Frontline Resupply Truck (v1.5.3)
      const rcd = this.resupplyCd?.blue || 0;
      const rBtn = document.createElement('button');
      rBtn.type = 'button';
      rBtn.className = 'unit-card support';
      rBtn.disabled = this.supply.blue < RESUPPLY_COST || rcd > 0;
      rBtn.innerHTML = `
        <div class="unit-card-top">
          <span class="unit-card-name">前线补给车</span>
          <span class="unit-card-cost">${RESUPPLY_COST}</span>
        </div>
        <span class="unit-card-desc">满弹药/手雷/烟雾/无人机 + 回血 + 卸下3次弹药箱</span>
        ${rcd > 0 ? `<span class="unit-card-cd">冷却 ${Math.ceil(rcd)}s</span>` : ''}`;
      rBtn.addEventListener('click', () => {
        this.sheetOpen = false;
        document.getElementById('reinforce-sheet').classList.add('hidden');
        document.getElementById('act-reinforce').classList.remove('open');
        if (this.textMode) {
          const targetSq = this.getOrSelectBlueSquad() || this.squads.filter((s) => s.team === BLUE && !s.dead).sort((a, b) => a.ammo - b.ammo)[0];
          const c = targetSq ? this.getSquadCenter(targetSq) : { x: this.map.hqs.blue.x + 220, y: this.map.hqs.blue.y };
          this.dispatchFrontlineResupply(BLUE, c.x, c.y, true);
          this.renderTextView(true);
        } else {
          this.setTool('resupply');
        }
      });
      box.appendChild(rBtn);

      // Coordinated Assault & Retreat-Rescue (v1.5.5)
      const caBtn = document.createElement('button');
      caBtn.type = 'button';
      caBtn.className = 'unit-card support';
      caBtn.innerHTML = `
        <div class="unit-card-top">
          <span class="unit-card-name">协同进攻</span>
          <span class="unit-card-cost">免费</span>
        </div>
        <span class="unit-card-desc">集结多兵种·先导发烟·正面/侧翼/坦克同步突击 (A)</span>`;
      caBtn.addEventListener('click', () => {
        this.sheetOpen = false;
        document.getElementById('reinforce-sheet').classList.add('hidden');
        document.getElementById('act-reinforce').classList.remove('open');
        if (this.textMode) {
          this.handleTextAction('coordinated-assault');
        } else {
          this.setTool('assault');
        }
      });
      box.appendChild(caBtn);

      const rrBtn = document.createElement('button');
      rrBtn.type = 'button';
      rrBtn.className = 'unit-card support';
      rrBtn.innerHTML = `
        <div class="unit-card-top">
          <span class="unit-card-name">掩护撤救</span>
          <span class="unit-card-cost">免费</span>
        </div>
        <span class="unit-card-desc">发烟断后·留员压制·步兵/医疗拖拽重伤员后送 (R)</span>`;
      rrBtn.addEventListener('click', () => {
        this.sheetOpen = false;
        document.getElementById('reinforce-sheet').classList.add('hidden');
        document.getElementById('act-reinforce').classList.remove('open');
        this.orderRetreatRescue(BLUE, null, true);
        if (this.textMode) this.renderTextView(true);
      });
      box.appendChild(rrBtn);

      // Trench Line & Field Bunker (v1.5.4)
      const tlBtn = document.createElement('button');
      tlBtn.type = 'button';
      tlBtn.className = 'unit-card support';
      tlBtn.innerHTML = `
        <div class="unit-card-top">
          <span class="unit-card-name">划战壕线</span>
          <span class="unit-card-cost">免费</span>
        </div>
        <span class="unit-card-desc">拖动划出≤5节点连线战壕（抗轻火/压制）</span>`;
      tlBtn.addEventListener('click', () => {
        this.sheetOpen = false;
        document.getElementById('reinforce-sheet').classList.add('hidden');
        document.getElementById('act-reinforce').classList.remove('open');
        if (this.textMode) {
          this.triggerSelectedFoxhole();
          this.renderTextView(true);
        } else {
          this.setTool('trench_line');
        }
      });
      box.appendChild(tlBtn);

      const engSquad = this.squads.find((s) => s.team === BLUE && !s.dead && s.spec.canRepair && !s.embarkedVehicleId);
      const blueBunkers = (this.map.buildings || []).filter((b) => b.kind === 'bunker_field' && b.owner === BLUE && b.state !== 'rubble').length;
      const bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.className = 'unit-card support';
      bBtn.disabled = !engSquad || blueBunkers >= MAX_FIELD_BUNKERS || this.supply.blue < BUNKER_COST;
      bBtn.innerHTML = `
        <div class="unit-card-top">
          <span class="unit-card-name">工兵建地堡</span>
          <span class="unit-card-cost">${BUNKER_COST}</span>
        </div>
        <span class="unit-card-desc">野战地堡 HP220（${blueBunkers}/${MAX_FIELD_BUNKERS}）${engSquad ? '' : '·需工兵'}</span>`;
      bBtn.addEventListener('click', () => {
        this.sheetOpen = false;
        document.getElementById('reinforce-sheet').classList.add('hidden');
        document.getElementById('act-reinforce').classList.remove('open');
        if (this.textMode && engSquad) {
          const ec = this.getSquadCenter(engSquad);
          this.orderFieldBunker(engSquad, ec.x + 28, ec.y, true);
          this.renderTextView(true);
        } else {
          if (engSquad) this.selectedSquadId = engSquad.id;
          this.setTool('bunker');
        }
      });
      box.appendChild(bBtn);

      // Artillery / Mortar support
      const sup = fac.support;
      const cd = this.supportCd.blue;
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'unit-card support';
      sBtn.disabled = this.supply.blue < sup.cost || cd > 0;
      sBtn.innerHTML = `
        <div class="unit-card-top">
          <span class="unit-card-name">${sup.name}</span>
          <span class="unit-card-cost">${sup.cost}</span>
        </div>
        <span class="unit-card-desc">${sup.desc}</span>
        ${cd > 0 ? `<span class="unit-card-cd">冷却 ${Math.ceil(cd)}s</span>` : ''}`;
      sBtn.addEventListener('click', () => this.callSupport(sup));
      box.appendChild(sBtn);

      if (fac.airSupport) {
        const air = fac.airSupport;
        const acd = this.airCd.blue;
        const aBtn = document.createElement('button');
        aBtn.type = 'button';
        aBtn.className = 'unit-card air';
        aBtn.disabled = this.supply.blue < air.cost || acd > 0;
        aBtn.innerHTML = `
          <div class="unit-card-top">
            <span class="unit-card-name">${air.name}</span>
            <span class="unit-card-cost">${air.cost}</span>
          </div>
          <span class="unit-card-desc">${air.desc}</span>
          ${acd > 0 ? `<span class="unit-card-cd">冷却 ${Math.ceil(acd)}s</span>` : ''}`;
        aBtn.addEventListener('click', () => {
          this.sheetOpen = false;
          document.getElementById('reinforce-sheet').classList.add('hidden');
          document.getElementById('act-reinforce').classList.remove('open');
          if (this.textMode) {
            const tgt = this.pickAutoStrikeTarget();
            const sx = clamp(tgt.x - 140, 60, WORLD_W - 60);
            const ex = clamp(tgt.x + 140, 60, WORLD_W - 60);
            this.triggerAirSupport(BLUE, sx, tgt.y, ex, tgt.y, true);
            this.renderTextView(true);
          } else {
            this.setTool('air_strike');
          }
        });
        box.appendChild(aBtn);
      }

      if (fac.tunnelAction) {
        const ta = fac.tunnelAction;
        const blueTunCount = this.tunnels.filter((t) => t.team === BLUE || !t.team).length;
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'unit-card support';
        tBtn.disabled = this.supply.blue < ta.cost || blueTunCount >= 2;
        tBtn.innerHTML = `
          <div class="unit-card-top">
            <span class="unit-card-name">${ta.name}</span>
            <span class="unit-card-cost">${ta.cost}</span>
          </div>
          <span class="unit-card-desc">${ta.desc}（${blueTunCount}/2）</span>`;
        tBtn.addEventListener('click', () => {
          this.sheetOpen = false;
          document.getElementById('reinforce-sheet').classList.add('hidden');
          document.getElementById('act-reinforce').classList.remove('open');
          if (this.textMode) {
            const pt = this.pickAutoTunnelPoint();
            this.tryPlaceTunnel(pt.x, pt.y);
            this.renderTextView(true);
          } else {
            this.setTool('tunnel');
          }
        });
        box.appendChild(tBtn);
      }
    }

    buyUnit(item) {
      if (this.supply.blue < item.cost) return;
      const maxSquads = this.getMaxSquads(BLUE, false);
      if (this.squads.filter((s) => s.team === BLUE && !s.dead).length >= maxSquads) return;
      this.supply.blue -= item.cost;
      const hq = this.map.hqs.blue;
      const sq = this.spawnSquad(BLUE, item.type, hq.x + rand(35, 85), clamp(hq.y + rand(-WORLD_H * 0.14, WORLD_H * 0.14), 85, WORLD_H - 85));
      this.selectedSquadId = sq.id;
      const rallyX = clamp(hq.x + WORLD_W * (this.mode === 'defense' ? 0.30 : 0.22), 120, WORLD_W - 120);
      const rallyY = clamp(hq.y + rand(-WORLD_H * 0.26, WORLD_H * 0.26), 90, WORLD_H - 90);
      this.moveSquad(sq, rallyX, rallyY);
      this.postTicker(`增援抵达：${sq.label} 已从 HQ 出发${item.type === 'recon' ? '（点「切FPV」切换侦察/自爆模式）' : (UNIT_SPECS[item.type]?.isTank ? '（正面重甲·注意补给弹药）' : '')}`);
      if (this.isGrandMode()) {
        this.renderReinforceSheet();
      } else {
        this.sheetOpen = false;
        document.getElementById('reinforce-sheet').classList.add('hidden');
        document.getElementById('act-reinforce').classList.remove('open');
      }
      this.updateContextActionButtons();
      this.renderRoster();
      if (this.textMode) this.renderTextView(true);
      this.sfx.play('pencil');
    }

    callSupport(sup) {
      if (this.supply.blue < sup.cost || this.supportCd.blue > 0) return;
      let tx = WORLD_W * 0.65, ty = WORLD_H * 0.5;
      const spotted = this.soldiers.filter((s) => s.team === RED && s.state === 'alive' && this.isSoldierSpottedByTeam(s, BLUE));
      if (spotted.length > 0) {
        const tgt = pick(spotted);
        tx = tgt.x; ty = tgt.y;
      } else if (this.lastSeen.size > 0) {
        const firstGhost = [...this.lastSeen.values()][0];
        tx = firstGhost.x; ty = firstGhost.y;
      } else {
        const enemies = this.map.sectors.filter((s) => s.owner === RED);
        if (enemies.length > 0) { tx = enemies[0].x; ty = enemies[0].y; }
      }

      // Check if friendly Recon Drone is observing the target area -> +25% precision & blast!
      const calibrated = this.reconDrones.some((d) => d.team === BLUE && dist(d.x, d.y, tx, ty) <= d.vision + 40);
      this.supply.blue -= sup.cost;
      this.supportCd.blue = sup.cooldown;

      const count = sup.id === 'barrage' ? 5 : 3;
      const baseSpread = sup.id === 'barrage' ? 92 : 54;
      const spread = calibrated ? baseSpread * 0.65 : baseSpread;
      for (let i = 0; i < count; i++) {
        this.artillery.push({
          id: this.nextId++,
          team: BLUE,
          barrageIdx: i,
          x: clamp(tx + rand(-spread, spread), 60, WORLD_W - 60),
          y: clamp(ty + rand(-spread, spread), 60, WORLD_H - 60),
          fuse: 2.1 + i * 0.55,
          maxFuse: 2.1 + i * 0.55,
          radius: (sup.id === 'barrage' ? 68 : 58) * (calibrated ? 1.15 : 1),
          dmg: sup.id === 'barrage' ? 86 : 78
        });
      }
      this.postTicker(`💥 ${sup.name}${calibrated ? '（侦察机校准！散布大幅缩小）' : ' 已锁定目标区'}`);
      this.sheetOpen = false;
      document.getElementById('reinforce-sheet').classList.add('hidden');
      document.getElementById('act-reinforce').classList.remove('open');
      if (this.textMode) this.renderTextView(true);
      this.sfx.play('pencil');
    }

    // Field radio: alerts stay readable during bursts of unit chatter.
    postTicker(text, cat = 'event', speaker = '电台', urgent = speaker === '预警') {
      this.addRadio(cat, speaker, text, { urgent, ticker: text });
    }

    emitFactionRadio(cat, speaker, lineKey, suffix = '', cooldownSec = 0) {
      if (cooldownSec > 0) {
        const ck = `${speaker}:${lineKey}`;
        const last = this.radioCooldowns[ck] ?? -999;
        if (this.elapsed - last < cooldownSec) return false;
        this.radioCooldowns[ck] = this.elapsed;
      }
      const bank = RADIO_LINES[this.playerFactionId] || RADIO_LINES.west;
      const lines = bank[lineKey] || RADIO_LINES.west[lineKey];
      if (!lines || lines.length === 0) return false;
      const msg = `${pick(lines)}${suffix ? ' ' + suffix : ''}`;
      this.addRadio(cat, speaker, msg, { urgent: lineKey === 'airstrike_in' });
      return true;
    }

    addRadio(cat, speaker, text, { quiet = false, urgent = false, ticker = `${speaker}：${text}` } = {}) {
      const now = this.elapsed;
      const duplicate = this.radioLog.findIndex((r) => r.cat === cat && r.speaker === speaker &&
        r.text === text && r.urgent === urgent && now - r.at < 6);
      if (urgent && !quiet && duplicate < 0) this.sfx.play('radio');
      const previous = duplicate < 0 ? null : this.radioLog.splice(duplicate, 1)[0];
      this.radioLog.push({
        time: formatClock(now), at: now, cat, speaker, text, fac: this.playerFactionId,
        urgent, unread: urgent && !quiet, count: (previous?.count || 0) + 1
      });

      // Preserve the ten most recent alerts even if the other 40 slots churn.
      if (this.radioLog.length > 50) {
        const reserve = this.radioLog.filter((r) => r.urgent).length <= 10;
        const index = reserve ? this.radioLog.findIndex((r) => !r.urgent) : 0;
        this.radioLog.splice(index, 1);
      }
      const priority = urgent ? 2 : cat === 'soldier' ? 0 : 1;
      if (!quiet && (now >= this.tickerUntil || priority >= this.tickerPriority)) {
        document.getElementById('ticker-text').textContent = ticker;
        document.getElementById('event-ticker').classList.toggle('urgent', urgent);
        this.tickerPriority = priority;
        this.tickerUntil = now + (urgent ? 4 : 1.5);
      }
      if (this.textMode && this._tsSigs) this._tsSigs.log = '';
      if (this.radioOpen) this.renderRadioDrawer();
      else this.updateRadioBadge();
    }

    readRadio(filter) {
      const items = filter === 'all' ? this.radioLog :
        this.radioLog.filter((r) => filter === 'urgent' ? r.urgent : r.cat === filter);
      for (const item of items) item.unread = false;
      this.updateRadioBadge();
      return items;
    }

    updateRadioBadge() {
      this.radioUnread = this.radioLog.filter((r) => r.unread).length;
      const badge = document.getElementById('radio-unread');
      if (!badge) return;
      if (this.radioUnread > 0) {
        badge.setAttribute('aria-label', `${this.radioUnread} 条未读预警`);
        badge.textContent = String(this.radioUnread);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
      const cnt = document.getElementById('radio-count');
      if (cnt) cnt.textContent = `${this.radioLog.length}/50`;
    }

    toggleRadioDrawer(forceState = null) {
      this.radioOpen = forceState !== null ? forceState : !this.radioOpen;
      const drawer = document.getElementById('radio-drawer');
      const toggle = document.getElementById('btn-radio-toggle');
      if (drawer) drawer.classList.toggle('hidden', !this.radioOpen);
      if (toggle) toggle.setAttribute('aria-expanded', String(this.radioOpen));
      if (this.radioOpen) {
        if (this.radioUnread > 0) this.radioFilter = 'urgent';
        this.renderRadioDrawer();
        document.getElementById('radio-list').scrollTop = 0;
      }
      this.updateRadioBadge();
      if (!this.textMode) this.handleResize();
    }

    renderRadioDrawer() {
      const listEl = document.getElementById('radio-list');
      if (!listEl) return;
      const items = this.readRadio(this.radioFilter);
      document.querySelectorAll('.radio-filters .rf-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.filter === this.radioFilter);
      });
      if (items.length === 0) {
        listEl.innerHTML = '<div class="radio-empty">当前筛选下暂无无线电通讯记录…</div>';
        return;
      }
      listEl.innerHTML = '';
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const row = document.createElement('div');
        row.className = `radio-entry cat-${it.cat} fac-${it.fac || this.playerFactionId}`;
        row.classList.toggle('urgent', !!it.urgent);
        const tEl = document.createElement('span');
        tEl.className = 're-time';
        tEl.textContent = it.time;
        const body = document.createElement('div');
        body.className = 're-body';
        const sp = document.createElement('span');
        sp.className = 're-speaker';
        sp.textContent = `[${it.speaker}]`;
        const tx = document.createElement('span');
        tx.className = 're-msg';
        tx.textContent = it.count > 1 ? `${it.text} ×${it.count}` : it.text;
        body.appendChild(sp);
        body.appendChild(tx);
        row.appendChild(tEl);
        row.appendChild(body);
        listEl.appendChild(row);
      }
    }

    // --- Local Browser Save / Load System ---
    serializeState() {
      return {
        version: '1.8.3',
        hqAssault: { ...(this.hqAssault || { blue: 0, red: 0 }) },
        coordinatedOps: Object.fromEntries([BLUE, RED].map((team) => {
          const op = this.coordinatedOps[team];
          return [team, op ? { ...op, squadIds: op.squadIds.slice(), smokedIds: (op.smokedIds || []).slice() } : null];
        })),
        recentExplosions: this.recentExplosions.map((e) => ({ ...e })),
        savedAt: Date.now(),
        mode: this.mode,
        playerFactionId: this.playerFactionId,
        enemyFactionId: this.enemyFactionId,
        enemyFactionChoice: this.enemyFactionChoice,
        difficulty: this.difficulty,
        mapSeed: this.mapSeed,
        mapSize: this.mapSize,
        baseTickets: this.baseTickets,
        copilot: this.copilot,
        iconMode: this.iconMode,
        textMode: this.textMode,
        cmdViewMode: this.cmdViewMode,
        speed: this.speed,
        elapsed: this.elapsed,
        nextId: this.nextId,
        selectedSquadId: this.selectedSquadId,
        cam: { ...this.cam },
        supply: { ...this.supply },
        tickets: { ...this.tickets },
        supportCd: { ...this.supportCd },
        airCd: { ...this.airCd },
        resupplyCd: { ...(this.resupplyCd || { blue: 0, red: 0 }) },
        blueIncomeRate: this.blueIncomeRate,
        wave: this.wave,
        prepTimer: this.prepTimer,
        waveSpawnQueue: this.waveSpawnQueue,
        waveCheckTimer: this.waveCheckTimer,
        supplyTruckTimer: this.supplyTruckTimer,
        airdropTimer: this.airdropTimer,
        stats: { ...this.stats },
        mapState: {
          sectors: this.map.sectors.map((s) => ({
            id: s.id, owner: s.owner, capture: s.capture, connected: { ...s.connected }
          })),
          buildings: this.map.buildings.map((b) => ({
            id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, hp: b.hp, maxHp: b.maxHp,
            kind: b.kind || 'house', owner: b.owner || null, label: b.label,
            state: b.state, occupants: b.occupants.slice()
          })),
          trees: this.map.trees.map((t) => ({
            id: t.id, fallen: t.fallen, fallAngle: t.fallAngle
          }))
        },
        squads: this.squads.map((sq) => {
          const { spec, soldiers, ...rest } = sq;
          return {
            ...rest,
            waypoints: (sq.waypoints || []).map((w) => ({ x: w.x, y: w.y })),
            trenchQueue: (sq.trenchQueue || []).map((w) => ({ x: w.x, y: w.y }))
          };
        }),
        soldiers: this.soldiers.map((s) => {
          const { spec, ...rest } = s;
          if (s.blast) rest.blast = { ...s.blast };
          if (s.shot) rest.shot = { ...s.shot };
          if (s.aaShot) rest.aaShot = { ...s.aaShot };
          if (s.task) rest.task = { ...s.task };
          if (s.bloodTrail) rest.bloodTrail = s.bloodTrail.map(drop => ({ ...drop }));
          return rest;
        }),
        foxholes: this.foxholes.map((f) => ({ ...f })),
        craters: this.craters.map((c) => ({ ...c })),
        grenades: this.grenades.map((g) => ({ ...g })),
        reconDrones: this.reconDrones.map((d) => ({ ...d })),
        fpvDrones: this.fpvDrones.map((d) => ({ ...d })),
        airStrikes: this.airStrikes.map((a) => ({ ...a })),
        rounds: this.rounds.map(r => ({ ...r })),
        aaMissiles: this.aaMissiles.map((m) => ({ ...m })),
        ieds: this.ieds.map((m) => ({ ...m })),
        tunnels: this.tunnels.map((t) => ({ ...t })),
        smokes: this.smokes.map((sm) => ({ ...sm })),
        artillery: this.artillery.map((a) => ({ ...a })),
        supplyTrucks: this.supplyTrucks.map((tr) => ({ ...tr })),
        supplyCrates: (this.supplyCrates || []).map((c) => ({ ...c })),
        airdrops: (this.airdrops || []).map((d) => ({ ...d })),
        lastSeen: [...this.lastSeen.entries()],
        radioLog: this.radioLog.slice(-50),
        redCmd: this.redCommander ? {
          posture: this.redCommander.posture,
          postureAge: this.redCommander.postureAge,
          assaultWaveCd: this.redCommander.assaultWaveCd,
          intelMemory: [...this.redCommander.intelMemory.entries()],
          dangerZones: (this.redCommander.dangerZones || []).map((z) => ({ ...z })),
          lastPostureAnnounce: this.redCommander.lastPostureAnnounce
        } : null,
        blueCmd: this.blueCommander ? {
          posture: this.blueCommander.posture,
          postureAge: this.blueCommander.postureAge,
          assaultWaveCd: this.blueCommander.assaultWaveCd,
          intelMemory: [...this.blueCommander.intelMemory.entries()],
          dangerZones: (this.blueCommander.dangerZones || []).map((z) => ({ ...z })),
          lastPostureAnnounce: this.blueCommander.lastPostureAnnounce
        } : null
      };
    }

    saveToSlot(slotKey, silent = false) {
      try {
        if (typeof localStorage === 'undefined') return false;
        const payload = JSON.stringify(this.serializeState());
        localStorage.setItem(SAVE_PREFIX + slotKey, payload);
        this.updateContinueButton();
        if (!silent) {
          this.postTicker(`💾 已保存至「${SAVE_SLOTS.find((s) => s.key === slotKey)?.name || slotKey}」`, 'event', '存档');
          this.sfx.play('pencil');
        }
        return true;
      } catch (e) {
        if (!silent) this.postTicker('存档失败：浏览器存储空间不足或被禁用', 'event', '存档');
        return false;
      }
    }

    readSlotData(slotKey) {
      try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem(SAVE_PREFIX + slotKey);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || !data.version || !Array.isArray(data.squads)) return null;
        return data;
      } catch {
        return null;
      }
    }

    deleteSlot(slotKey) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.removeItem(SAVE_PREFIX + slotKey);
      } catch {}
      this.updateContinueButton();
      this.renderSaveModal();
    }

    loadFromSlot(slotKey) {
      const data = this.readSlotData(slotKey);
      if (!data) {
        this.postTicker('该存档槽为空或已损坏', 'event', '存档');
        return false;
      }
      this.mode = data.mode || 'frontlines';
      this.mapSize = (data.mapSize && (MAP_SIZES[data.mapSize] || LANE_MAP_SIZES[data.mapSize])) ? data.mapSize : 'standard';
      this.mapSeed = data.mapSeed ? String(data.mapSeed).toUpperCase() : 'CLASSIC';
      const preset = applyMapDimensions(this.mapSize, this.mode);
      this.map = generateMap(this.mapSeed, this.mapSize, this.mode);
      this.hqAssault = { blue: Number(data.hqAssault?.blue) || 0, red: Number(data.hqAssault?.red) || 0 };
      this.influenceGrid = new Float32Array(GRID_COLS * GRID_ROWS);
      this.visionGrid = new Uint8Array(VIS_COLS * VIS_ROWS);
      this.baseTickets = data.baseTickets || preset.tickets;
      this.playerFactionId = data.playerFactionId || 'west';
      this.enemyFactionId = data.enemyFactionId || (this.playerFactionId === 'west' ? 'east' : 'west');
      this.enemyFactionChoice = FACTIONS[data.enemyFactionChoice] ? data.enemyFactionChoice : 'auto';
      this.difficulty = data.difficulty || 'veteran';
      this.copilot = !!data.copilot;
      if (data.iconMode === 'nato' || data.iconMode === 'silhouette') {
        this.iconMode = data.iconMode;
        this.syncIconModeButton();
      }
      this.speed = data.speed || 1;
      this.elapsed = data.elapsed || 0;
      this.nextId = data.nextId || 1000;
      this.selectedSquadId = data.selectedSquadId || null;
      this.supply = { ...(data.supply || { blue: 150, red: 135 }) };
      this.tickets = { ...(data.tickets || { blue: preset.tickets, red: preset.tickets }) };
      this.supportCd = { ...(data.supportCd || { blue: 0, red: 0 }) };
      this.airCd = { ...(data.airCd || { blue: 0, red: 0 }) };
      this.blueIncomeRate = data.blueIncomeRate || 5;
      this.wave = data.wave || 0;
      this.prepTimer = data.prepTimer || 0;
      this.waveSpawnQueue = data.waveSpawnQueue || 0;
      this.waveCheckTimer = data.waveCheckTimer || 0;
      this.supplyTruckTimer = data.supplyTruckTimer || 6;
      this.airdropTimer = data.airdropTimer !== undefined ? data.airdropTimer : rand(18, 24);
      this._ffRadioCd = 0;
      this.stats = {
        kills: 0, losses: 0, evacs: 0, ropeRescues: 0, lightBandages: 0,
        trucksDestroyed: 0, iedsTriggered: 0, iedsDefused: 0, foxholesDug: 0,
        tanksDestroyed: 0, fpvsIntercepted: 0, airStrikesCalled: 0,
        airdropsCaptured: 0, enemyAirdropsCaptured: 0,
        ramHits: 0, friendlyFireHits: 0, friendlyFireKills: 0,
        ...(data.stats || {})
      };
      this.gameOver = false;
      this.running = true;
      this.paused = true; // Pause on load so player can orient safely
      if (this.rosterOpen) this.setRosterOpen(false);
      this.rosterSelection = null;

      if (data.cam) Object.assign(this.cam, data.cam);

      // Restore mutable map states
      if (data.mapState) {
        for (const savedSec of data.mapState.sectors || []) {
          const sec = this.map.sectors.find((s) => s.id === savedSec.id);
          if (sec) { sec.owner = savedSec.owner; sec.capture = savedSec.capture; sec.connected = { ...(savedSec.connected || { blue: false, red: false }) }; }
        }
        for (const savedB of data.mapState.buildings || []) {
          const b = this.map.buildings.find((it) => it.id === savedB.id);
          if (b) {
            b.hp = savedB.hp;
            b.state = savedB.state;
            b.owner = savedB.owner !== undefined ? savedB.owner : (b.owner || null);
            b.kind = savedB.kind || b.kind || 'house';
            if (savedB.maxHp) b.maxHp = savedB.maxHp;
            b.occupants = (savedB.occupants || []).slice();
          } else if (savedB.kind === 'bunker_field' && savedB.x !== undefined) {
            this.map.buildings.push({
              id: savedB.id, x: savedB.x, y: savedB.y, w: savedB.w || 38, h: savedB.h || 32,
              hp: savedB.hp, maxHp: savedB.maxHp || 280, kind: 'bunker_field',
              owner: savedB.owner || null, label: savedB.label || '野战地堡',
              state: savedB.state || 'intact', occupants: (savedB.occupants || []).slice()
            });
          }
        }
        for (const savedT of data.mapState.trees || []) {
          const t = this.map.trees.find((it) => it.id === savedT.id);
          if (t) { t.fallen = savedT.fallen; t.fallAngle = savedT.fallAngle; }
        }
      }

      this.resupplyCd = { ...(data.resupplyCd || { blue: 0, red: 0 }) };
      this.pendingDialogues = [];
      this._dlgLastIdx = {};
      this._dlgCd = {};
      this.lullBanterTimer = 14;

      // Restore squads & soldiers with relinked UNIT_SPECS (safe defaults for v1.2-v1.5.3 saves)
      this.squads = (data.squads || []).map((sq) => ({
        droneMode: 'recon',
        passengerSquadId: null,
        embarkedVehicleId: null,
        embarkTargetId: null,
        trenchQueue: [],
        idleTime: 0,
        evacBunkerCd: 0,
        bunkerTimer: 0,
        bunkerTarget: null,
        morale: 100,
        routed: false,
        routTimer: 0,
        ...sq,
        spec: UNIT_SPECS[sq.type] || UNIT_SPECS.rifle,
        soldiers: []
      }));
      const sqMap = new Map(this.squads.map((sq) => [sq.id, sq]));
      this.soldiers = (data.soldiers || []).map((s) => {
        const spec = UNIT_SPECS[s.type] || UNIT_SPECS.rifle;
        const facId = s.team === BLUE ? this.playerFactionId : this.enemyFactionId;
        const fallbackId = (!s.name || !s.fullName || s.rank == null) ? assignSoldierIdentity(facId, spec.role === 'vehicle', s.slot || 0) : null;
        const sol = {
          embarked: false,
          aaTimer: 0,
          repairTimer: 0,
          armorMsgCd: 0,
          morale: 100,
          routTimer: 0,
          stationaryTime: 0,
          ramCd: 0,
          ramVehCd: 0,
          ffMsgCd: 0,
          disembarkSafeUntil: 0,
          coverKey: null,
          coverHoldUntil: 0,
          coverScore: -1e9,
          cautionPhase: 'calm',
          cautionTimer: 0,
          cautionHold: false,
          thought: '',
          thoughtTimer: 0,
          speech: '',
          speechTimer: 0,
          speechTone: 'normal',
          lastCombatTime: -20,
          repositionTarget: null,
          repositionTimer: 0,
          ...s,
          factionId: facId,
          turretAngle: s.turretAngle !== undefined ? s.turretAngle : (s.facing || 0),
          name: s.name || fallbackId.name,
          rank: s.rank ?? fallbackId.rank,
          fullName: s.fullName || fallbackId.fullName,
          spec
        };
        const owner = sqMap.get(sol.squadId);
        if (owner) owner.soldiers.push(sol);
        return sol;
      });

      this.foxholes = (data.foxholes || []).map((f) => ({
        owner: f.owner || f.team || BLUE,
        trench: true,
        hp: f.hp !== undefined ? f.hp : (f.reinforced ? 240 : 160),
        maxHp: f.maxHp !== undefined ? f.maxHp : (f.reinforced ? 240 : 160),
        ...f
      }));
      this.craters = (data.craters || []).map((c) => ({ ...c }));
      this.grenades = (data.grenades || []).map((g) => ({ ...g }));
      this.reconDrones = (data.reconDrones || []).map((d) => ({ ...d }));
      this.fpvDrones = (data.fpvDrones || []).map((d) => ({ ...d }));
      this.airStrikes = (data.airStrikes || []).map((a) => ({ ...a }));
      this.rounds = (data.rounds || []).map(r => ({ ...r }));
      this.aaMissiles = (data.aaMissiles || []).map((m) => ({ ...m }));
      this.ieds = (data.ieds || []).map((m) => ({ ...m }));
      this.tunnels = (data.tunnels || []).map((t) => ({ team: BLUE, ...t }));
      this.smokes = (data.smokes || []).map((sm) => ({ ...sm }));
      this.artillery = (data.artillery || []).map((a) => ({ ...a }));
      this.supplyTrucks = (data.supplyTrucks || []).map((tr) => ({ ...tr }));
      this.supplyCrates = (data.supplyCrates || []).map((c) => ({ ...c }));
      this.airdrops = (data.airdrops || []).map((d) => ({ ...d }));
      this.lastSeen = new Map(data.lastSeen || []);
      this.recentExplosions = Array.isArray(data.recentExplosions) ? data.recentExplosions : [];
      this.coordinatedOps = {
        blue: this.restoreOperation(BLUE, data.coordinatedOps?.blue, sqMap),
        red: this.restoreOperation(RED, data.coordinatedOps?.red, sqMap)
      };
      this.soundRipples = [];
      this.tracers = [];
      this.particles = [];
      this.floatingTexts = [];
      this.moveMarkers = [];
      this.radioLog = (data.radioLog || []).slice(-50);
      this.autoSaveTimer = 10;
      this.radioCooldowns = {};
      this.tickerUntil = 0;
      this.tickerPriority = 0;

      // Restore StrategicCommanders
      this.redCommander = new StrategicCommander(this, RED, this.enemyFactionId, this.difficulty);
      if (data.redCmd) {
        this.redCommander.posture = data.redCmd.posture || 'EXPAND';
        this.redCommander.postureAge = data.redCmd.postureAge || 0;
        this.redCommander.assaultWaveCd = data.redCmd.assaultWaveCd || 0;
        this.redCommander.intelMemory = new Map(data.redCmd.intelMemory || []);
        this.redCommander.dangerZones = (data.redCmd.dangerZones || []).map((z) => ({ ...z }));
        this.redCommander.lastPostureAnnounce = data.redCmd.lastPostureAnnounce || '';
      }
      this.blueCommander = new StrategicCommander(this, BLUE, this.playerFactionId, 'veteran');
      if (data.blueCmd) {
        this.blueCommander.posture = data.blueCmd.posture || 'EXPAND';
        this.blueCommander.postureAge = data.blueCmd.postureAge || 0;
        this.blueCommander.assaultWaveCd = data.blueCmd.assaultWaveCd || 0;
        this.blueCommander.intelMemory = new Map(data.blueCmd.intelMemory || []);
        this.blueCommander.dangerZones = (data.blueCmd.dangerZones || []).map((z) => ({ ...z }));
        this.blueCommander.lastPostureAnnounce = data.blueCmd.lastPostureAnnounce || '';
      }

      document.getElementById('btn-copilot')?.classList.toggle('active', this.copilot);
      this.recomputeSupplyNetwork();
      this.updateVisionGrid();
      this.recomputeFrontline();
      this.syncMapMetaUI();
      this.updateSpeedBtn();
      this.updateSpecialButton();
      this.setTool('command');
      if (typeof data.textMode === 'boolean') {
        this.setTextMode(data.textMode, false);
      }
      this.setCmdViewMode(data.cmdViewMode || 'off');
      this.renderReinforceSheet();
      this.renderRoster();
      this.renderHud();
      if (this.radioOpen) this.renderRadioDrawer();
      this.clampCamera();
      this.postTicker(`已读取存档（${formatClock(this.elapsed)}），点击右上角「暂停」继续指挥`, 'event', '存档');
      if (this.textMode) this.renderTextView(true);
      return true;
    }

    updateContinueButton() {
      const btn = document.getElementById('btn-continue-save');
      if (!btn) return;
      const auto = this.readSlotData('auto');
      if (auto) {
        const facName = FACTIONS[auto.playerFactionId]?.name || auto.playerFactionId;
        btn.textContent = `继续作战 · ${facName} ${formatClock(auto.elapsed)}`;
        btn.classList.remove('hidden');
      } else {
        btn.classList.add('hidden');
      }
    }

    renderSaveModal() {
      const list = document.getElementById('save-slots-list');
      if (!list) return;
      list.innerHTML = '';
      for (const slot of SAVE_SLOTS) {
        const data = this.readSlotData(slot.key);
        const card = document.createElement('div');
        card.className = `save-slot${slot.isAuto ? ' auto' : ''}`;

        const info = document.createElement('div');
        info.className = 'save-slot-info';
        const title = document.createElement('div');
        title.className = 'save-slot-title';
        title.textContent = slot.name;
        if (slot.isAuto) {
          const b = document.createElement('span');
          b.className = 'save-badge';
          b.textContent = '10s';
          title.appendChild(b);
        }
        const meta = document.createElement('div');
        meta.className = 'save-slot-meta';
        if (data) {
          const facName = FACTIONS[data.playerFactionId]?.name || data.playerFactionId;
          const dtStr = new Date(data.savedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
          const modeInfo = data.mode === 'defense'
            ? `波次${data.wave || 0}/6`
            : `${data.mode === 'grand' ? '大兵团·' : (data.mode === 'lane' ? '单线·' : '')}票${Math.ceil(data.tickets?.blue || 0)}:${Math.ceil(data.tickets?.red || 0)}`;
          const mapTag = `${getPresetForMode(data.mapSize, data.mode).name}/${data.mapSeed || 'CLASSIC'}`;
          meta.textContent = `${facName} · ${modeInfo} · ${mapTag} · ${formatClock(data.elapsed)} · ${dtStr}`;
        } else {
          meta.textContent = '空槽位';
        }
        info.appendChild(title);
        info.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'save-slot-actions';

        if (!slot.isAuto) {
          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'slot-btn primary';
          saveBtn.textContent = data ? '覆盖' : '保存';
          saveBtn.disabled = !this.running || this.gameOver;
          saveBtn.addEventListener('click', () => {
            this.saveToSlot(slot.key, false);
            this.renderSaveModal();
          });
          actions.appendChild(saveBtn);
        }

        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'slot-btn';
        loadBtn.textContent = '读取';
        loadBtn.disabled = !data;
        loadBtn.addEventListener('click', () => {
          if (this.loadFromSlot(slot.key)) {
            document.getElementById('save-modal').classList.add('hidden');
            document.getElementById('start-overlay').close();
            document.getElementById('result-modal').classList.add('hidden');
          }
        });
        actions.appendChild(loadBtn);

        if (data) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'slot-btn danger';
          delBtn.textContent = '删';
          delBtn.addEventListener('click', () => this.deleteSlot(slot.key));
          actions.appendChild(delBtn);
        }

        card.appendChild(info);
        card.appendChild(actions);
        list.appendChild(card);
      }
    }

    // --- Input Handling ---
    getCanvasLocalPoint(e) {
      const rect = this.canvas.getBoundingClientRect();
      const rw = Math.max(1, rect.width || this.viewW);
      const rh = Math.max(1, rect.height || this.viewH);
      return {
        x: (e.clientX - rect.left) * (this.viewW / rw),
        y: (e.clientY - rect.top) * (this.viewH / rh)
      };
    }

    bindInput() {
      this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
      this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
      this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
      this.canvas.addEventListener('pointercancel', (e) => this.onPointerCancel(e));
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const pt = this.getCanvasLocalPoint(e);
        this.adjustZoom(e.deltaY < 0 ? 1.14 : 0.88, pt.x, pt.y);
      }, { passive: false });

      const miniJump = (e) => {
        const rect = this.miniCanvas.getBoundingClientRect();
        this.cam.x = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1) * WORLD_W;
        this.cam.y = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1) * WORLD_H;
        this.clampCamera();
      };
      this.miniCanvas.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.miniDragging = true; this.miniCanvas.setPointerCapture?.(e.pointerId); miniJump(e); });
      this.miniCanvas.addEventListener('pointermove', (e) => { if (this.miniDragging) miniJump(e); });
      this.miniCanvas.addEventListener('pointerup', () => { this.miniDragging = false; });
      this.miniCanvas.addEventListener('pointercancel', () => { this.miniDragging = false; });
    }

    handleKeyDown(e) {
      if (!this.running || document.getElementById('audio-dialog')?.open) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (this.rosterOpen && e.key === 'Escape') {
        this.setRosterOpen(false);
        document.getElementById('btn-roster').focus();
        return;
      }
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        this.setTextMode(!this.textMode, true);
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        this.setCmdViewMode(this.cmdViewMode === 'off' ? 'both' : 'off');
        return;
      }
      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        if (this.textMode) {
          this.handleTextAction('coordinated-assault');
        } else {
          this.setTool(this.tool === 'assault' ? 'command' : 'assault');
        }
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        this.orderRetreatRescue(BLUE, null, true);
        if (this.textMode) this.renderTextView(true);
        return;
      }
      if (e.code === 'Space' && tag === 'BUTTON') return;
      if (e.code === 'Space') { e.preventDefault(); this.paused = !this.paused; this.updateSpeedBtn(); }
      else if (e.key >= '1' && e.key <= '9') {
        const list = this.squads.filter((s) => s.team === BLUE && !s.dead);
        const sq = list[Number(e.key) - 1];
        if (sq) {
          this.selectedSquadId = sq.id;
          this.renderRoster();
          if (this.textMode) this.renderTextView(true);
        }
      } else if (e.key === 'Escape') this.setTool('command');
    }

    adjustZoom(factor, sx = this.viewW / 2, sy = this.viewH / 2) {
      const before = this.screenToWorld(sx, sy);
      this.cam.zoom = clamp(this.cam.zoom * factor, this.cam.minZoom, this.cam.maxZoom);
      this.cam.x = before.x - (sx - this.viewW / 2) / this.cam.zoom;
      this.cam.y = before.y - (sy - this.viewH / 2) / this.cam.zoom;
      this.clampCamera();
    }

    onPointerCancel(e) {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        this.flankDraft = null;
        this.airDraft = null;
        this.trenchDraft = null;
        this.gesture = null;
      } else if (this.pointers.size === 1 && this.gesture?.kind === 'pinch') {
        const rem = [...this.pointers.values()][0];
        this.gesture = { kind: 'tap_or_pan', startX: rem.x, startY: rem.y, startCamX: this.cam.x, startCamY: this.cam.y, moved: true, isTouch: true };
      }
    }

    onPointerDown(e) {
      if (!this.running) return;
      const pt = this.getCanvasLocalPoint(e);
      const sx = pt.x, sy = pt.y;
      try { this.canvas.setPointerCapture?.(e.pointerId); } catch {}
      this.pointers.set(e.pointerId, { x: sx, y: sy });

      if (e.button === 2) {
        const w = this.screenToWorld(sx, sy);
        this.handleCommandTap(w.x, w.y, true);
        return;
      }
      if (this.pointers.size > 2) {
        return;
      }
      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        const startMidX = (pts[0].x + pts[1].x) / 2;
        const startMidY = (pts[0].y + pts[1].y) / 2;
        const startWorld = this.screenToWorld(startMidX, startMidY);
        this.flankDraft = null;
        this.airDraft = null;
        this.trenchDraft = null;
        this.gesture = {
          kind: 'pinch',
          startDist: Math.max(10, dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y)),
          startZoom: this.cam.zoom,
          startMidX,
          startMidY,
          startWorldX: startWorld.x,
          startWorldY: startWorld.y,
          startCamX: this.cam.x,
          startCamY: this.cam.y
        };
        return;
      }
      const w = this.screenToWorld(sx, sy);
      if (this.tool === 'flank') {
        const sq = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
        if (!sq) { this.postTicker('请先点选一支己方小队再画包抄路线'); return; }
        const c = this.getSquadCenter(sq);
        this.flankDraft = { pts: [{ x: c.x, y: c.y }, { x: clamp(w.x, 50, WORLD_W - 50), y: clamp(w.y, 50, WORLD_H - 50) }] };
        this.gesture = { kind: 'flank' };
      } else if (this.tool === 'trench_line') {
        const sq = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
        if (!sq || sq.spec.armor || sq.type === 'technical' || sq.embarkedVehicleId) {
          this.postTicker('请先点选一支下车步兵小队再划战壕线');
          this.setTool('command');
          return;
        }
        this.trenchDraft = { pts: [{ x: clamp(w.x, 60, WORLD_W - 60), y: clamp(w.y, 60, WORLD_H - 60) }] };
        this.gesture = { kind: 'trench' };
      } else if (this.tool === 'air_strike' && FACTIONS[this.playerFactionId]?.airSupport?.id === 'cas_airstrike') {
        this.airDraft = { sx: clamp(w.x, 60, WORLD_W - 60), sy: clamp(w.y, 60, WORLD_H - 60), ex: clamp(w.x, 60, WORLD_W - 60), ey: clamp(w.y, 60, WORLD_H - 60) };
        this.gesture = { kind: 'air' };
      } else {
        this.gesture = { kind: 'tap_or_pan', startX: sx, startY: sy, startCamX: this.cam.x, startCamY: this.cam.y, moved: false, isTouch: e.pointerType === 'touch' };
      }
    }

    onPointerMove(e) {
      if (!this.pointers.has(e.pointerId)) return;
      const pt = this.getCanvasLocalPoint(e);
      const sx = pt.x, sy = pt.y;
      this.pointers.set(e.pointerId, { x: sx, y: sy });

      if (this.gesture && this.gesture.kind === 'pinch' && this.pointers.size >= 2) {
        const pts = [...this.pointers.values()];
        const midX = (pts[0].x + pts[1].x) / 2, midY = (pts[0].y + pts[1].y) / 2;
        const newZoom = clamp(this.gesture.startZoom * (Math.max(10, dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y)) / this.gesture.startDist), this.cam.minZoom, this.cam.maxZoom);
        this.cam.zoom = newZoom;
        // Keep exact initial world coordinate pinned under the live pinch midpoint
        this.cam.x = this.gesture.startWorldX - (midX - this.viewW / 2) / newZoom;
        this.cam.y = this.gesture.startWorldY - (midY - this.viewH / 2) / newZoom;
        this.clampCamera();
        return;
      }
      if (this.gesture && this.gesture.kind === 'flank' && this.flankDraft) {
        const w = this.screenToWorld(sx, sy);
        const last = this.flankDraft.pts[this.flankDraft.pts.length - 1];
        if (this.flankDraft.pts.length < 10 && dist(w.x, w.y, last.x, last.y) >= 48) {
          this.flankDraft.pts.push({ x: clamp(w.x, 50, WORLD_W - 50), y: clamp(w.y, 50, WORLD_H - 50) });
          this.sfx.play('pencil');
        }
        return;
      }
      if (this.gesture && this.gesture.kind === 'trench' && this.trenchDraft) {
        const w = this.screenToWorld(sx, sy);
        const last = this.trenchDraft.pts[this.trenchDraft.pts.length - 1];
        if (this.trenchDraft.pts.length < 5 && dist(w.x, w.y, last.x, last.y) >= 52) {
          this.trenchDraft.pts.push({ x: clamp(w.x, 60, WORLD_W - 60), y: clamp(w.y, 60, WORLD_H - 60) });
          this.sfx.play('pencil');
        }
        return;
      }
      if (this.gesture && this.gesture.kind === 'air' && this.airDraft) {
        const w = this.screenToWorld(sx, sy);
        this.airDraft.ex = clamp(w.x, 60, WORLD_W - 60);
        this.airDraft.ey = clamp(w.y, 60, WORLD_H - 60);
        return;
      }
      if (this.gesture && this.gesture.kind === 'tap_or_pan') {
        const dx = sx - this.gesture.startX, dy = sy - this.gesture.startY;
        const deadzone = this.gesture.isTouch ? 12 : 8;
        if (!this.gesture.moved && Math.hypot(dx, dy) > deadzone) this.gesture.moved = true;
        if (this.gesture.moved) {
          this.cam.x = this.gesture.startCamX - dx / this.cam.zoom;
          this.cam.y = this.gesture.startCamY - dy / this.cam.zoom;
          this.clampCamera();
        }
      }
    }

    onPointerUp(e) {
      this.pointers.delete(e.pointerId);
      if (this.gesture && this.gesture.kind === 'pinch') {
        if (this.pointers.size === 1) {
          const rem = [...this.pointers.values()][0];
          this.gesture = { kind: 'tap_or_pan', startX: rem.x, startY: rem.y, startCamX: this.cam.x, startCamY: this.cam.y, moved: true, isTouch: true };
        } else if (this.pointers.size === 0) {
          this.gesture = null;
        }
        return;
      }
      if (this.gesture && this.gesture.kind === 'flank' && this.flankDraft) {
        const sq = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
        const wps = this.flankDraft.pts.slice(1);
        if (sq && wps.length > 0) {
          const end = wps[wps.length - 1];
          this.issueSquadMove(sq, end.x, end.y, 'move', null, null, wps);
          this.postTicker(`包抄指令：${sq.label} 将沿 ${wps.length} 段折线迂回（接敌自动交替推进）`);
          this.sfx.play('pencil');
        }
        this.flankDraft = null;
        this.gesture = null;
        this.setTool('command');
        return;
      }
      if (this.gesture && this.gesture.kind === 'trench' && this.trenchDraft) {
        const sq = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
        const pts = this.trenchDraft.pts.slice();
        if (sq && pts.length > 0 && !sq.spec.armor && sq.type !== 'technical' && !sq.embarkedVehicleId) {
          this.overrideSquadOrder(sq);
          this.ungarrisonSquad(sq);
          sq.waypoints = [];
          const first = pts[0];
          sq.trenchQueue = pts.slice(1);
          sq.anchorX = first.x;
          sq.anchorY = first.y;
          sq.waypoints = [];
          sq.order = 'dig_foxhole';
          sq.foxholeTimer = sq.spec.role === 'engineer' ? 2.2 : 5.0;
          this.postTicker(`战壕指令：${sq.label} 将连续构筑 ${pts.length} 处连线战壕`);
          this.sfx.play('pencil');
        }
        this.trenchDraft = null;
        this.gesture = null;
        this.setTool('command');
        return;
      }
      if (this.gesture && this.gesture.kind === 'air' && this.airDraft) {
        const { sx, sy, ex, ey } = this.airDraft;
        this.airDraft = null;
        this.gesture = null;
        this.triggerAirSupport(BLUE, sx, sy, ex, ey, true);
        return;
      }
      if (this.gesture && this.gesture.kind === 'tap_or_pan' && !this.gesture.moved) {
        const w = this.screenToWorld(this.gesture.startX, this.gesture.startY);
        if (this.tool === 'ied') this.tryPlaceIED(w.x, w.y);
        else if (this.tool === 'tunnel') this.tryPlaceTunnel(w.x, w.y);
        else if (this.tool === 'assault') this.orderCoordinatedAssault(BLUE, w.x, w.y, true);
        else if (this.tool === 'bunker') {
          const eng = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead && s.spec.canRepair)
            || this.squads.find((s) => s.team === BLUE && !s.dead && s.spec.canRepair && !s.embarkedVehicleId);
          this.orderFieldBunker(eng, w.x, w.y, true);
        }
        else if (this.tool === 'resupply') this.dispatchFrontlineResupply(BLUE, w.x, w.y, true);
        else if (this.tool === 'air_strike') this.triggerAirSupport(BLUE, w.x, w.y, w.x, w.y, true);
        else this.handleCommandTap(w.x, w.y, false);
      }
      if (this.pointers.size === 0) this.gesture = null;
    }

    resupplySquadAt(sq, healPct = 0.25, stabilizeLight = false, announce = true) {
      if (!sq || sq.dead) return false;
      let didWork = sq.ammo < 99;
      sq.ammo = 100;
      if (sq.spec.grenades && sq.grenadesLeft < sq.spec.grenades) { sq.grenadesLeft = sq.spec.grenades; didWork = true; }
      if (sq.spec.smokes && sq.smokesLeft < sq.spec.smokes) { sq.smokesLeft = sq.spec.smokes; didWork = true; }
      if (sq.spec.ieds && sq.iedsLeft < sq.spec.ieds) { sq.iedsLeft = sq.spec.ieds; didWork = true; }
      if (sq.spec.droneStock && sq.droneStock < sq.spec.droneStock) { sq.droneStock = sq.spec.droneStock; didWork = true; }
      for (const sol of sq.soldiers) {
        if (sol.state === 'alive' && sol.hp < sol.maxHp) {
          sol.hp = Math.min(sol.maxHp, sol.hp + Math.round(sol.maxHp * healPct));
          didWork = true;
        } else if (stabilizeLight && sol.state === 'wounded_light') {
          sol.state = 'alive';
          sol.hp = Math.round(sol.maxHp * 0.7);
          sol.healProg = 0;
          didWork = true;
        }
      }
      if (announce && sq.team === BLUE && didWork) {
        const speaker = this.getAliveSoldiers(sq)[0];
        if (speaker) this.speakSoldier(speaker, 'resupply_thanks', { tone: 'cheer', cooldown: 10 });
      }
      return didWork;
    }

    dispatchFrontlineResupply(team, tx, ty, fromPlayer = true) {
      if (!this.resupplyCd) this.resupplyCd = { blue: 0, red: 0 };
      if (this.resupplyCd[team] > 0) {
        if (fromPlayer) this.postTicker(`前线补给车整备中（剩 ${Math.ceil(this.resupplyCd[team])}s）`);
        return false;
      }
      if (this.supply[team] < RESUPPLY_COST) {
        if (fromPlayer) this.postTicker(`补给不足：呼叫前线补给车需 ${RESUPPLY_COST} 补给`);
        return false;
      }
      const dx = clamp(tx, 70, WORLD_W - 70);
      const dy = clamp(ty, 70, WORLD_H - 70);
      let origin = this.map.hqs[team];
      const facId = team === BLUE ? this.playerFactionId : this.enemyFactionId;
      if (facId === 'rebels' && this.tunnels.length > 0) {
        const friendlyTunnels = this.tunnels.filter((t) => t.team === team);
        if (friendlyTunnels.length > 0) {
          const nearestTun = friendlyTunnels.slice().sort((a, b) => dist(dx, dy, a.x, a.y) - dist(dx, dy, b.x, b.y))[0];
          if (dist(dx, dy, nearestTun.x, nearestTun.y) < dist(dx, dy, origin.x, origin.y)) origin = nearestTun;
        }
      }
      this.supply[team] -= RESUPPLY_COST;
      this.resupplyCd[team] = RESUPPLY_CD;
      const grid = worldToGridCode(dx, dy);
      const route = this.buildRoadRoute(origin.x, origin.y, dx, dy, team);
      const firstPt = route?.[0] || { x: dx, y: dy };
      this.supplyTrucks.push({
        id: this.nextId++,
        team,
        manual: true,
        x: origin.x,
        y: origin.y,
        destX: dx,
        destY: dy,
        angle: angleTo(origin.x, origin.y, firstPt.x, firstPt.y),
        waypoints: route,
        speed: 78,
        hp: 95,
        maxHp: 95,
        ambushCd: 0,
        alerted: false,
        grid
      });
      if (team === BLUE) {
        this.postTicker(`前线补给车已发车 → ${grid}（抵达后满弹回血并卸下3次弹药箱）`, 'event', '后勤');
        this.sfx.play('pencil');
      }
      if (fromPlayer) this.setTool('command');
      return true;
    }

    tryPlaceIED(wx, wy) {
      if (this.ieds.filter((i) => i.team === BLUE).length >= 5) {
        this.postTicker('公路 IED 已达上限（5枚）');
        return;
      }
      if (this.supply.blue < 25) {
        this.postTicker('补给不足：埋设公路 IED 需 25 补给');
        return;
      }
      this.supply.blue -= 25;
      for (const s of this.soldiers) {
        if (s.team === BLUE && s.type === 'sapper' && !s.embarked && s.state === 'alive' &&
            dist(s.x, s.y, wx, wy) < 65) s.task = { mode: 'plant', until: this.elapsed + 1.2 };
      }
      this.ieds.push({ id: this.nextId++, team: BLUE, x: clamp(wx, 80, WORLD_W - 80), y: clamp(wy, 80, WORLD_H - 80), detected: false });
      this.emitFactionRadio('soldier', '爆破工兵', 'ied');
      this.sfx.play('pencil');
      this.setTool('command');
    }

    tryPlaceTunnel(wx, wy) {
      if (this.tunnels.filter((t) => t.team === BLUE || !t.team).length >= 2) { this.postTicker('地道出口已达上限（2处）'); return; }
      if (this.supply.blue < 45) { this.postTicker('补给不足：地道出口需 45 补给'); return; }
      this.supply.blue -= 45;
      this.tunnels.push({ id: this.nextId++, x: clamp(wx, WORLD_W * 0.11, WORLD_W * 0.91), y: clamp(wy, 90, WORLD_H - 90), team: BLUE });
      this.emitFactionRadio('soldier', '工兵组', 'tunnel');
      this.sfx.play('pencil');
      this.setTool('command');
    }

    handleCommandTap(wx, wy, forceOrder) {
      const selected = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);

      const hitR = clamp(28 / this.cam.zoom, 16, 48);
      const platePad = clamp(8 / this.cam.zoom, 4, 14);
      const hitPlate = (sq, c, pad = platePad) => {
        const pr = this.getSquadPlateRect(sq, c);
        return wx >= pr.x - pad && wx <= pr.x + pr.w + pad && wy >= pr.y - pad && wy <= pr.y + pr.h + pad;
      };

      // Find spotted enemy squad under tap (center or C2 plate)
      const enemyHit = this.squads.find((sq) => {
        if (sq.team !== RED || sq.dead || !sq.spotted) return false;
        const c = this.getSquadCenter(sq);
        return dist(wx, wy, c.x, c.y) < hitR || hitPlate(sq, c, platePad);
      });

      // Find friendly squad under tap (center or C2 plate) for selecting, embarking, or engineer repairing
      let hitBlue = null;
      if (!forceOrder) {
        let minD = hitR;
        for (const sq of this.squads) {
          if (sq.team !== BLUE || sq.dead || sq.embarkedVehicleId) continue;
          const c = this.getSquadCenter(sq);
          if (hitPlate(sq, c, platePad)) {
            hitBlue = sq;
            break;
          }
          const d = dist(wx, wy, c.x, c.y);
          if (d < minD) { minD = d; hitBlue = sq; }
        }
      }

      if (hitBlue && selected && hitBlue.id !== selected.id) {
        // Infantry taps empty friendly transport -> embark!
        if (!selected.spec.armor && selected.spec.role !== 'vehicle' && !selected.embarkedVehicleId && hitBlue.spec.canCarry && !hitBlue.passengerSquadId) {
          const vc = this.getSquadCenter(hitBlue);
          this.issueSquadMove(selected, vc.x, vc.y, 'embark', null, null, []);
          selected.embarkTargetId = hitBlue.id;
          this.postTicker(`↥ ${selected.label} 正在登乘 ${hitBlue.label}`);
          this.sfx.play('pencil');
          return;
        }
        // Engineer taps damaged friendly vehicle -> move to repair!
        const vehSol = hitBlue.soldiers.find((s) => s.state === 'alive');
        if (selected.spec.canRepair && hitBlue.spec.role === 'vehicle' && vehSol && vehSol.hp < vehSol.maxHp) {
          const vc = this.getSquadCenter(hitBlue);
          this.issueSquadMove(selected, vc.x, vc.y, 'move');
          this.postTicker(`🔧 ${selected.label} 前往抢修 ${hitBlue.label}`);
          this.sfx.play('pencil');
          return;
        }
      }

      if (hitBlue) {
        const c = this.getSquadCenter(hitBlue);
        this.selectedSquadId = hitBlue.id;
        this.moveMarkers.push({ x: c.x, y: c.y, color: '#d49a1a', t: 0.45 });
        this.updateContextActionButtons();
        this.renderRoster();
        return;
      }
      if (!selected) return;
      if (selected.routed) {
        this.postTicker(`⚠ ${selected.label} 溃逃中，无法执行前线指令（可用「掩护撤救」重整）`);
        return;
      }

      // Tap active supply airdrop -> rush to contest!
      const dropHit = (this.airdrops || []).find((d) => dist(wx, wy, d.x, d.y) <= 52);
      if (dropHit && !enemyHit) {
        this.issueSquadMove(selected, dropHit.x, dropHit.y, 'move');
        this.postTicker(`📦 ${selected.label} 全速前去抢占空投（${dropHit.grid}）！`);
        this.sfx.play('pencil');
        return;
      }

      // Tap friendly frontline supply crate -> move to rearm/heal!
      const crateHit = (this.supplyCrates || []).find((c) => c.team === BLUE && dist(wx, wy, c.x, c.y) <= 44);
      if (crateHit && !enemyHit) {
        this.issueSquadMove(selected, crateHit.x, crateHit.y, 'move');
        this.postTicker(`${selected.label} 前往弹药补给箱 (${crateHit.grid}) 补弹`);
        this.sfx.play('pencil');
        return;
      }

      // Dual-mode Drone Squad: FPV attack mode vs Recon mode
      if (selected.spec.role === 'recon') {
        if (selected.droneMode === 'fpv' && (enemyHit || dist(this.getSquadCenter(selected).x, this.getSquadCenter(selected).y, wx, wy) > 90)) {
          if (selected.droneStock > 0 && selected.droneCd <= 0) {
            const tx = enemyHit ? this.getSquadCenter(enemyHit).x : wx;
            const ty = enemyHit ? this.getSquadCenter(enemyHit).y : wy;
            this.launchFpvDrone(selected, tx, ty, enemyHit ? enemyHit.id : null, true);
            return;
          }
        } else if (selected.droneMode !== 'fpv' && (!this.isWorldPointVisibleToBlue(wx, wy) || dist(this.getSquadCenter(selected).x, this.getSquadCenter(selected).y, wx, wy) > 220)) {
          if (selected.droneStock > 0 && selected.droneCd <= 0) {
            this.launchReconDrone(selected, wx, wy);
            return;
          }
        }
      }

      // Click spotted enemy squad to focus attack
      if (enemyHit) {
        const ec = this.getSquadCenter(enemyHit);
        this.issueSquadMove(selected, ec.x, ec.y, 'attack', enemyHit.id);
        this.emitFactionRadio('soldier', selected.label, 'attack', `→ ${enemyHit.label}`, 3);
        this.sfx.play('pencil');
        return;
      }

      // Garrison intact/damaged building (or attack if occupied by enemy)
      if (!selected.spec.armor && selected.type !== 'technical') {
        const bldg = this.map.buildings.find((b) => b.state !== 'rubble' && wx >= b.x - 8 && wx <= b.x + b.w + 8 && wy >= b.y - 8 && wy <= b.y + b.h + 8);
        if (bldg) {
          const enemyOcc = (bldg.occupants || []).map((id) => this.squads.find((q) => q.id === id && !q.dead && q.team !== selected.team)).find(Boolean);
          if (enemyOcc) {
            const ec = this.getSquadCenter(enemyOcc);
            this.issueSquadMove(selected, ec.x, ec.y, 'attack', enemyOcc.id);
            this.emitFactionRadio('soldier', selected.label, 'attack', `→ ${bldg.label}(${enemyOcc.label})`, 3);
            this.sfx.play('pencil');
            return;
          }
          this.issueSquadMove(selected, bldg.x + bldg.w / 2, bldg.y + bldg.h / 2, 'garrison', null, bldg.id);
          if (!bldg.occupants.includes(selected.id)) bldg.occupants.push(selected.id);
          this.emitFactionRadio('soldier', selected.label, 'garrison', `（「${bldg.label}」）`, 3);
          this.sfx.play('pencil');
          return;
        }
      }

      this.issueSquadMove(selected, wx, wy, 'move');
      this.emitFactionRadio('soldier', selected.label, 'move', '', 6);
    }

    // --- Main Loop ---
    loop(now) {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
      this.lastTick = now;
      if (document.getElementById('start-overlay').open) {
        requestAnimationFrame((t) => this.loop(t));
        return;
      }

      if (this.running && !this.paused && !this.gameOver) {
        this.update(rawDt * this.speed);
      }

      if (this.textMode) {
        if (now - this.lastTextRender > 240) {
          this.renderTextView(false);
          this.lastTextRender = now;
        }
      } else {
        this.render();
        this.renderMinimap();
        if (now - this.lastRosterRender > 220) { this.renderRoster(); this.lastRosterRender = now; }
      }
      if (now - this.lastHudRender > 150) { this.renderHud(); this.lastHudRender = now; }
      if (this.cmdViewMode !== 'off' && now - this.lastCmdRender > 420) { this.renderCommanderPanels(); this.lastCmdRender = now; }
      if (this.sheetOpen && now - this.lastSheetRender > 260) { this.renderReinforceSheet(); this.lastSheetRender = now; }
      requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
      this.elapsed += dt;
      if (this.tickerPriority === 2 && this.elapsed >= this.tickerUntil) {
        this.tickerPriority = 0;
        document.getElementById('event-ticker').classList.remove('urgent');
      }
      this.supportCd.blue = Math.max(0, this.supportCd.blue - dt);
      this.supportCd.red = Math.max(0, this.supportCd.red - dt);
      this.airCd.blue = Math.max(0, this.airCd.blue - dt);
      this.airCd.red = Math.max(0, this.airCd.red - dt);
      if (!this.resupplyCd) this.resupplyCd = { blue: 0, red: 0 };
      this.resupplyCd.blue = Math.max(0, this.resupplyCd.blue - dt);
      this.resupplyCd.red = Math.max(0, this.resupplyCd.red - dt);
      this._ffRadioCd = Math.max(0, (this._ffRadioCd || 0) - dt);

      this.autoSaveTimer -= dt;
      if (this.autoSaveTimer <= 0) {
        this.autoSaveTimer = 10;
        this.saveToSlot('auto', true);
      }

      this.updateSectors(dt);
      this.updateModeFlow(dt);
      this.updateSupplyTrucks(dt);
      this.updateSupplyCrates(dt);
      this.updateAirdrops(dt);
      this.updateReconDrones(dt);
      this.updateFpvDrones(dt);
      this.updateAirStrikes(dt);
      this.updateAntiAir(dt);
      this.updateAaMissiles(dt);
      this.updateRounds(dt);
      this.updateIEDs(dt);
      this.updatePendingDialogues(dt);

      this.supplyNetTimer -= dt;
      if (this.supplyNetTimer <= 0) { this.supplyNetTimer = 0.6; this.recomputeSupplyNetwork(); }

      this.visionTimer -= dt;
      if (this.visionTimer <= 0) { this.visionTimer = 0.22; this.updateVisionGrid(); }

      this.redCommander.tick(dt);
      if (this.copilot) {
        this.blueCommander.tick(dt);
      } else {
        this.blueCommander.tickAdvisory(dt);
      }

      this.updateSquads(dt);
      this.updateCoordinatedOps(dt);
      this.updateFortifications(dt);
      for (const s of this.soldiers) {
        if (s.blast && !s.embarked) this.advanceBlast(s);
        if (s.bloodTrail?.length && this.elapsed - s.bloodTrail[s.bloodTrail.length - 1].at >= 15) delete s.bloodTrail;
        if (s.state !== 'dead' && !s.embarked) this.updateSoldier(s, dt);
      }

      this.sfx.updateVehicles(dt);
      this.updateGrenades(dt);
      this.updateArtillery(dt);
      this.updateSmokes(dt);
      this.updateEffects(dt);

      // Decay recent explosions memory (for fair barrage reaction)
      if (this.recentExplosions) {
        for (let i = this.recentExplosions.length - 1; i >= 0; i--) {
          this.recentExplosions[i].t -= dt;
          if (this.recentExplosions[i].t <= 0) this.recentExplosions.splice(i, 1);
        }
      }

      // Decay pencil `?` last-seen markers
      for (const [id, g] of [...this.lastSeen.entries()]) {
        g.t -= dt;
        if (g.t <= 0) this.lastSeen.delete(id);
      }

      // Clean dead squads (force-eject embarked passengers if carrier dies)
      for (const sq of this.squads) {
        if (!sq.dead && this.getActiveSoldiers(sq).length === 0) {
          if (sq.passengerSquadId) this.disembarkSquad(sq, true);
          sq.dead = true;
          this.lastSeen.delete(sq.id);
          this.ungarrisonSquad(sq);
          if (sq.team === BLUE && this.selectedSquadId === sq.id) {
            const next = this.squads.find((o) => o.team === BLUE && !o.dead);
            this.selectedSquadId = next ? next.id : null;
            this.updateContextActionButtons();
          }
        }
      }

      this.frontlineTimer -= dt;
      if (this.frontlineTimer <= 0) { this.frontlineTimer = 0.45; this.recomputeFrontline(); }

      if (this.isTicketMode()) {
        if (this.tickets.red <= 0) this.finishGame(true, '敌军战力耗尽，我方全线突破！');
        else if (this.tickets.blue <= 0) this.finishGame(false, '我方战力耗尽，防线失守。');
      } else {
        if (this.wave >= this.maxWaves && this.waveSpawnQueue === 0 && !this.soldiers.some((s) => s.team === RED && s.state === 'alive')) {
          this.finishGame(true, '成功坚守阵地，击退全部 6 波攻势！');
        } else if (this.map.sectors.filter((s) => s.owner === BLUE).length === 0 && !this.soldiers.some((s) => s.team === BLUE && s.state === 'alive')) {
          this.finishGame(false, '阵地崩溃，据点全部沦陷。');
        }
      }
    }

    updateSectors(dt) {
      let blueHeld = 0, redHeld = 0, blueConnCount = 0;
      const laneInit = this.getLaneFrontlineState();
      const totalSecs = this.map.sectors.length;
      for (let idx = 0; idx < totalSecs; idx++) {
        const sec = this.map.sectors[idx];
        let bCount = 0, rCount = 0;
        for (const s of this.soldiers) {
          if (s.state !== 'alive' || s.embarked) continue;
          if (dist(s.x, s.y, sec.x, sec.y) <= sec.radius) {
            if (s.team === BLUE) bCount += s.spec.armor ? 2 : 1;
            else rCount += s.spec.armor ? 2 : 1;
          }
        }
        const prev = sec.owner;
        if (bCount !== rCount) {
          const bluePushing = bCount > rCount;
          const allowCap = !laneInit
            || (bluePushing && (idx === laneInit.blueTargetIdx || (sec.owner === BLUE && sec.capture < 100)))
            || (!bluePushing && (idx === laneInit.redTargetIdx || (sec.owner === RED && sec.capture > -100)));
          if (allowCap) {
            sec.capture = clamp(sec.capture + Math.sign(bCount - rCount) * Math.min(3.5, Math.abs(bCount - rCount)) * 6.5 * dt, -100, 100);
          }
        }
        if (sec.capture >= 100) sec.owner = BLUE;
        else if (sec.capture <= -100) sec.owner = RED;
        else if (Math.abs(sec.capture) < 20) sec.owner = null;

        if (prev !== sec.owner && sec.owner !== null) {
          this.recomputeSupplyNetwork();
          const cutWarning = sec.owner === BLUE && !sec.connected.blue ? '（⚠ 公路尚未与 HQ 连通）' : '';
          this.postTicker(`🚩 据点易主：「${sec.name}」已被${sec.owner === BLUE ? '我军' : '敌军'}占领${cutWarning}`, 'event', '战况', sec.owner === RED);
          this.sfx.play('pencil');
          if (laneInit) {
            const laneNow = this.getLaneFrontlineState();
            if (sec.owner === BLUE && laneNow.blueCanHitHq) {
              this.postTicker('⚡ 全线突破！已打通单线走廊，立即冲锋夺取敌方HQ！', 'event', '预警');
            } else if (sec.owner === RED && laneNow.redCanHitHq) {
              this.postTicker('⚠️ 危急！敌军打通全部防线，正在直扑我方HQ！', 'event', '预警', true);
            }
          }
        }
        if (sec.owner === BLUE) {
          blueHeld++;
          if (sec.connected.blue) blueConnCount++;
        }
        if (sec.owner === RED) redHeld++;
      }

      const econMult = this.isGrandMode() ? 2.4 : 1.0;
      const maxSup = this.getMaxSupply();
      const disconnectedBlue = blueHeld - blueConnCount;
      this.blueIncomeRate = (4.2 + blueConnCount * 2.4 + disconnectedBlue * 1.4) * econMult;
      const redMult = (DIFFICULTY_PROFILES[this.difficulty] || DIFFICULTY_PROFILES.veteran).incomeMult;
      this.supply.blue = Math.min(maxSup, this.supply.blue + this.blueIncomeRate * dt);
      this.supply.red = Math.min(maxSup, this.supply.red + (4.2 + redHeld * 2.2) * redMult * econMult * dt);

      if (this.isTicketMode()) {
        const blueFullMult = (laneInit && blueHeld === totalSecs) ? 1.8 : 1.0;
        const redFullMult = (laneInit && redHeld === totalSecs) ? 1.8 : 1.0;
        if (blueHeld > redHeld) this.tickets.red = Math.max(0, this.tickets.red - (blueHeld - redHeld) * 0.42 * blueFullMult * dt);
        else if (redHeld > blueHeld) this.tickets.blue = Math.max(0, this.tickets.blue - (redHeld - blueHeld) * 0.38 * redFullMult * dt);
      }

      if (laneInit && !this.gameOver) {
        if (!this.hqAssault) this.hqAssault = { blue: 0, red: 0 };
        const laneNow = this.getLaneFrontlineState();
        const checkHq = (hq, attackerTeam, key) => {
          let att = 0, def = 0;
          for (const s of this.soldiers) {
            if (s.state !== 'alive' || s.embarked) continue;
            if (dist(s.x, s.y, hq.x, hq.y) <= 115) {
              if (s.team === attackerTeam) att += s.spec.armor ? 2 : 1;
              else def += s.spec.armor ? 2 : 1;
            }
          }
          if (att > def) this.hqAssault[key] = clamp(this.hqAssault[key] + Math.min(3.5, att - def) * 7.5 * dt, 0, 100);
          else this.hqAssault[key] = Math.max(0, this.hqAssault[key] - 8 * dt);
        };
        if (laneNow.blueCanHitHq) {
          checkHq(this.map.hqs.red, BLUE, 'red');
          if (this.hqAssault.red >= 100) this.finishGame(true, '沿单线走廊直捣敌方指挥部，全线击溃！');
        } else {
          this.hqAssault.red = Math.max(0, this.hqAssault.red - 10 * dt);
        }
        if (laneNow.redCanHitHq && !this.gameOver) {
          checkHq(this.map.hqs.blue, RED, 'blue');
          if (this.hqAssault.blue >= 100) this.finishGame(false, '单线防线全面失守，我方指挥部沦陷。');
        } else {
          this.hqAssault.blue = Math.max(0, this.hqAssault.blue - 10 * dt);
        }
      }
    }

    updateModeFlow(dt) {
      if (this.mode !== 'defense') return;
      const btn = document.getElementById('btn-start-wave-now');
      if (this.prepTimer > 0) {
        this.prepTimer = Math.max(0, this.prepTimer - dt);
        btn.classList.remove('hidden');
        if (this.prepTimer === 0) { btn.classList.add('hidden'); this.triggerNextWave(); }
        return;
      }
      btn.classList.add('hidden');
      this.waveCheckTimer -= dt;
      if (this.waveCheckTimer <= 0) {
        this.waveCheckTimer = 1.6;
        const aliveRed = this.soldiers.filter((s) => s.team === RED && s.state === 'alive').length;
        if (this.waveSpawnQueue > 0) { this.spawnDefenseWaveUnit(); this.waveSpawnQueue--; }
        else if (aliveRed === 0 && this.wave < this.maxWaves) {
          this.supply.blue += 85;
          this.postTicker(`第 ${this.wave} 波击退！+85 补给，短暂整备`);
          this.prepTimer = 12;
        }
      }
    }

    triggerNextWave() {
      this.wave++;
      this.waveSpawnQueue = 2 + this.wave;
      this.waveCheckTimer = 0.2;
      this.postTicker(`⚠️ 警报：敌军第 ${this.wave}/${this.maxWaves} 波攻势发起！`, 'event', '预警');
    }

    spawnDefenseWaveUnit() {
      const roster = (FACTIONS[this.enemyFactionId]?.roster || []).map((r) => r.type);
      const infPool = roster.filter((t) => {
        const sp = UNIT_SPECS[t];
        return sp && sp.role !== 'vehicle' && sp.role !== 'medic' && sp.role !== 'recon' && sp.role !== 'aa';
      });
      const carrierPool = roster.filter((t) => UNIT_SPECS[t]?.canCarry);
      const aaPool = roster.filter((t) => UNIT_SPECS[t]?.role === 'aa');
      const tankPool = roster.filter((t) => UNIT_SPECS[t]?.isTank);
      let pool;
      if (this.wave <= 2) {
        pool = infPool;
      } else if (this.wave <= 4) {
        pool = [...infPool, ...carrierPool, ...aaPool];
      } else {
        pool = [...infPool, ...carrierPool, ...tankPool];
      }
      if (!pool.length) pool = roster.length ? roster : ['rifle'];
      const sq = this.spawnSquad(RED, pick(pool), WORLD_W - 95, rand(WORLD_H * 0.18, WORLD_H * 0.82));
      const blueSecs = this.map.sectors.filter((s) => s.owner !== RED);
      const sec = pick(blueSecs.length > 0 ? blueSecs : this.map.sectors);
      this.moveSquad(sq, sec.x + rand(-40, 40), sec.y + rand(-40, 40));
    }

    updateSupplyTrucks(dt) {
      this.supplyTruckTimer -= dt;
      if (this.supplyTruckTimer <= 0) {
        this.supplyTruckTimer = this.isGrandMode() ? 9 : 14;
        for (const team of [BLUE, RED]) {
          const targets = this.map.sectors.filter((s) => s.owner === team && s.connected[team]);
          if (targets.length === 0) continue;
          const count = this.isGrandMode() && targets.length >= 2 ? 2 : 1;
          for (let k = 0; k < count; k++) {
            const dest = pick(targets);
            const hq = this.map.hqs[team];
            const route = this.buildRoadRoute(hq.x, hq.y, dest.x, dest.y, team);
            const firstPt = route?.[0] || dest;
            this.supplyTrucks.push({
              id: this.nextId++, team, manual: false,
              x: hq.x, y: hq.y + (k * 18 - 9), destX: dest.x, destY: dest.y,
              angle: angleTo(hq.x, hq.y + (k * 18 - 9), firstPt.x, firstPt.y),
              waypoints: route, speed: 74, hp: 70, maxHp: 70, ambushCd: 0, alerted: false
            });
          }
        }
      }
      for (let i = this.supplyTrucks.length - 1; i >= 0; i--) {
        const tr = this.supplyTrucks[i];
        let navX = tr.destX, navY = tr.destY;
        if (tr.waypoints && tr.waypoints.length > 0) {
          navX = tr.waypoints[0].x; navY = tr.waypoints[0].y;
          if (dist(tr.x, tr.y, navX, navY) < 26 && tr.waypoints.length > 1) {
            tr.waypoints.shift();
            navX = tr.waypoints[0].x; navY = tr.waypoints[0].y;
          }
        }
        const a = angleTo(tr.x, tr.y, navX, navY);
        if (tr.angle === undefined) tr.angle = a;
        const err = normalizeAngleDiff(a, tr.angle);
        tr.angle += clamp(err, -3.2 * dt, 3.2 * dt);
        const alignedErr = Math.abs(normalizeAngleDiff(a, tr.angle));
        const moveFrac = Math.max(0.3, Math.cos(alignedErr));
        const roadBonus = this.isOnRoad(tr.x, tr.y) ? 1.22 : 1.0;
        const prevX = tr.x, prevY = tr.y;
        const trStep = tr.speed * roadBonus * moveFrac * dt;
        tr.x += Math.cos(tr.angle) * trStep;
        tr.y += Math.sin(tr.angle) * trStep;
        tr.ramCd = Math.max(0, (tr.ramCd || 0) - dt);

        // Supply truck infantry ramming (enemy & friendly, protects fresh HQ spawns)
        if (trStep / Math.max(0.001, dt) >= 20) {
          const ownHq = this.map?.hqs?.[tr.team];
          for (const o of this.soldiers) {
            if (o.state === 'dead' || o.embarked || o.garrisoned || o.spec.role === 'vehicle' || (o.ramCd || 0) > 0) continue;
            const isFriendly = o.team === tr.team;
            if (isFriendly && ownHq && dist(o.x, o.y, ownHq.x, ownHq.y) <= 50) continue;
            if (isFriendly && this.elapsed < (o.disembarkSafeUntil || 0)) continue;
            const cl = segPointClosest(o.x, o.y, prevX, prevY, tr.x, tr.y);
            if (cl.d > 16) continue;
            o.ramCd = 0.6;
            const side = ((o.x - tr.x) * -Math.sin(tr.angle) + (o.y - tr.y) * Math.cos(tr.angle)) >= 0 ? 1 : -1;
            const pushAng = tr.angle + side * (Math.PI * 0.42);
            o.x = clamp(tr.x + Math.cos(pushAng) * 20, 40, WORLD_W - 40);
            o.y = this.clampWorldY(tr.y + Math.sin(pushAng) * 20, 50);
            this.applyDamage(o, isFriendly ? 24 : 44, isFriendly ? 28 : 38, false, tr.x, tr.y, false, null, {
              prox: 0.35, force: 48, friendlyFire: isFriendly, kind: 'ram'
            });
            this.launchBlast(o, tr.x, tr.y, 48);
            this.particles.push({ x: o.x, y: o.y, r: 2, maxR: 12, color: COLORS.rust, t: 0.25, maxT: 0.25, ring: false });
            this.stats.ramHits = (this.stats.ramHits || 0) + 1;
            if (!isFriendly && (this.cmdViewMode !== 'off' && this.spectateNoFog || this.isSoldierSpottedByTeam(o, BLUE))) {
              this.floatingTexts.push({ x: o.x, y: o.y - 14, text: '撞击!', color: COLORS.red, t: 1.0 });
            }
          }
        }

        // Active supply-truck ambushing within 210px with LOS
        tr.ambushCd = Math.max(0, (tr.ambushCd || 0) - dt);
        const ambusher = this.findNearestEnemySoldier(tr.x, tr.y, tr.team, 210);
        if (ambusher && this.hasLineOfSight(ambusher.x, ambusher.y, tr.x, tr.y) && tr.ambushCd <= 0) {
          tr.ambushCd = 0.75;
          tr.hp -= ambusher.spec.atDmg ? 28 : 11;
          this.tracers.push({ x1: ambusher.x, y1: ambusher.y, x2: tr.x, y2: tr.y, color: ambusher.team === BLUE ? COLORS.blue : COLORS.red, width: 1.5, t: 0.16, maxT: 0.16 });
          if (!tr.alerted) {
            tr.alerted = true;
            const gCode = worldToGridCode(tr.x, tr.y);
            if (tr.team === BLUE) {
              this.postTicker(`警告：我方补给车在 (${gCode}) 遭敌伏击，请派兵护航！`, 'event', '后勤', true);
              this.redCommander?.recordDanger(tr.x, tr.y, 0.4);
            } else {
              this.speakSoldier(ambusher, 'supply_ambush', { tone: 'cheer', cooldown: 14 });
              this.postTicker(`我军在 (${gCode}) 伏击敌方补给车！`, 'event', '破袭');
            }
          }
        }
        if (tr.hp <= 0) {
          this.explode(tr.x, tr.y, 44, 30, tr.team === BLUE ? RED : BLUE);
          const victimCmd = tr.team === BLUE ? this.blueCommander : this.redCommander;
          victimCmd?.recordDanger(tr.x, tr.y, 1.8);
          if (tr.team === RED) this.stats.trucksDestroyed++;
          this.postTicker(tr.team === BLUE ? '我方补给卡车半路遭伏击被毁！前线弹药告急' : '成功摧毁敌方补给车，重创敌军后勤！', 'event', '后勤', tr.team === BLUE);
          this.supplyTrucks.splice(i, 1);
          continue;
        }
        if (dist(tr.x, tr.y, tr.destX, tr.destY) < (tr.manual ? 32 : 30)) {
          if (tr.manual) {
            let helped = 0;
            for (const sq of this.squads) {
              if (sq.team === tr.team && !sq.dead && dist(this.getSquadCenter(sq).x, this.getSquadCenter(sq).y, tr.x, tr.y) < 185) {
                if (this.resupplySquadAt(sq, 0.35, true, helped === 0)) helped++;
              }
            }
            if (helped === 0) this.supply[tr.team] = Math.min(this.getMaxSupply(), this.supply[tr.team] + 10);
            if (!this.supplyCrates) this.supplyCrates = [];
            const crate = {
              id: this.nextId++,
              team: tr.team,
              x: Math.round(tr.x),
              y: Math.round(tr.y),
              life: SUPPLY_CRATE_LIFE,
              maxLife: SUPPLY_CRATE_LIFE,
              charges: SUPPLY_CRATE_CHARGES,
              radius: SUPPLY_CRATE_RADIUS,
              grid: worldToGridCode(tr.x, tr.y)
            };
            this.supplyCrates.push(crate);
            if (this.supplyCrates.length > 6) this.supplyCrates.shift();
            if (tr.team === BLUE) {
              this.floatingTexts.push({ x: tr.x, y: tr.y - 12, text: `+满弹/弹药箱×${crate.charges}`, color: COLORS.olive, t: 1.9 });
              this.postTicker(`前线补给车已抵达 (${crate.grid})，卸下 ${crate.charges} 次弹药补给箱！`, 'event', '后勤');
              this.sfx.play('pencil');
            }
          } else {
            this.supply[tr.team] = Math.min(this.getMaxSupply(), this.supply[tr.team] + 18);
            for (const sq of this.squads) {
              if (sq.team === tr.team && !sq.dead && dist(this.getSquadCenter(sq).x, this.getSquadCenter(sq).y, tr.x, tr.y) < 190) {
                this.resupplySquadAt(sq, 0.15, false, false);
              }
            }
            if (tr.team === BLUE) this.floatingTexts.push({ x: tr.x, y: tr.y - 10, text: '+弹药/补给', color: COLORS.olive, t: 1.5 });
          }
          this.supplyTrucks.splice(i, 1);
        }
      }
    }

    updateSupplyCrates(dt) {
      if (!this.supplyCrates) this.supplyCrates = [];
      for (let i = this.supplyCrates.length - 1; i >= 0; i--) {
        const c = this.supplyCrates[i];
        c.life -= dt;
        if (c.life <= 0 || c.charges <= 0) {
          this.supplyCrates.splice(i, 1);
          continue;
        }
        for (const sq of this.squads) {
          if (sq.team !== c.team || sq.dead || sq.embarkedVehicleId) continue;
          const sc = this.getSquadCenter(sq);
          if (dist(sc.x, sc.y, c.x, c.y) > c.radius) continue;
          const needsAmmo = sq.ammo < 82;
          const needsGear = (sq.spec.grenades && sq.grenadesLeft < sq.spec.grenades)
            || (sq.spec.smokes && sq.smokesLeft < sq.spec.smokes)
            || (sq.spec.droneStock && sq.droneStock < sq.spec.droneStock);
          const needsHeal = sq.soldiers.some((sol) => (sol.state === 'alive' && sol.hp < sol.maxHp * 0.85) || sol.state === 'wounded_light');
          if (needsAmmo || needsGear || needsHeal) {
            this.resupplySquadAt(sq, 0.22, true, true);
            c.charges--;
            if (c.team === BLUE) {
              this.floatingTexts.push({ x: sc.x, y: sc.y - 14, text: `+补给箱(剩${c.charges})`, color: COLORS.olive, t: 1.6 });
            }
            if (c.charges <= 0) break;
          }
        }
        if (c.charges <= 0) this.supplyCrates.splice(i, 1);
      }
    }

    spawnAirdrop(forcedX = null, forcedY = null) {
      const grand = this.isGrandMode();
      if (this.airdrops.length >= (grand ? 3 : 2)) return null;
      let x = forcedX;
      let y = forcedY;
      if (x === null || y === null) {
        const laneSt = this.getLaneFrontlineState();
        const frontSec = laneSt && laneSt.blueTargetIdx >= 0 ? this.map.sectors[laneSt.blueTargetIdx] : null;
        x = frontSec ? frontSec.x : WORLD_W * 0.5;
        y = WORLD_H * 0.5;
        for (let attempt = 0; attempt < 15; attempt++) {
          const cx = frontSec
            ? clamp(frontSec.x + rand(-180, 180), 220, WORLD_W - 220)
            : rand(WORLD_W * 0.28, WORLD_W * 0.72);
          const cy = this.isLaneMode()
            ? this.clampWorldY(WORLD_H * 0.5 + rand(-90, 90), 70)
            : rand(WORLD_H * 0.16, WORLD_H * 0.84);
          const hitBldg = this.map.buildings.some((b) => cx > b.x - 28 && cx < b.x + b.w + 28 && cy > b.y - 28 && cy < b.y + b.h + 28);
          const nearHq = dist(cx, cy, this.map.hqs.blue.x, this.map.hqs.blue.y) < 160 || dist(cx, cy, this.map.hqs.red.x, this.map.hqs.red.y) < 160;
          const nearDrop = this.airdrops.some((d) => dist(cx, cy, d.x, d.y) < 180);
          if (!hitBldg && !nearHq && !nearDrop) { x = cx; y = cy; break; }
        }
      }
      const drop = {
        id: this.nextId++,
        x: Math.round(x),
        y: Math.round(y),
        phase: 'falling',
        fallTimer: 6.0,
        maxFall: 6.0,
        life: 75,
        capture: 0, // -100 RED ... +100 BLUE
        radius: 58,
        scoreBonus: grand ? 20 : 12,
        supplyBonus: grand ? 140 : (this.mode === 'defense' ? 90 : 70),
        grid: worldToGridCode(x, y)
      };
      this.airdrops.push(drop);
      const rewardTxt = this.mode === 'defense' ? `+${drop.supplyBonus}补给` : `+${drop.scoreBonus}分 / +${drop.supplyBonus}补给`;
      this.postTicker(`📦 空投预警：补给箱正降落于 ${drop.grid}！抢占立即 ${rewardTxt}`, 'event', '空投');
      this.sfx.play('pencil');
      return drop;
    }

    updateAirdrops(dt) {
      const preset = this.getMapPreset();
      this.airdropTimer -= dt;
      if (this.airdropTimer <= 0) {
        this.spawnAirdrop();
        const intervalMult = this.isGrandMode() ? 0.72 : 1.0;
        this.airdropTimer = preset.airdropInterval * intervalMult * rand(0.85, 1.15);
      }

      for (let i = this.airdrops.length - 1; i >= 0; i--) {
        const d = this.airdrops[i];
        if (d.phase === 'falling') {
          d.fallTimer -= dt;
          if (d.fallTimer <= 0) {
            d.fallTimer = 0;
            d.phase = 'landed';
            this.particles.push({ x: d.x, y: d.y, r: 8, maxR: d.radius, color: '#f2b632', ring: true, t: 0.7, maxT: 0.7 });
            const rewardTxt = this.mode === 'defense' ? `+${d.supplyBonus}补给` : `+${d.scoreBonus}分`;
            this.postTicker(`📦 空投箱已落地（${d.grid}）！速派部队抢占 ${rewardTxt}`, 'event', '空投');
            this.sfx.play('pencil');
          }
          continue;
        }

        d.life -= dt;
        if (d.life <= 0) {
          this.postTicker(`📦 空投箱（${d.grid}）已失效撤离`, 'event', '空投');
          this.airdrops.splice(i, 1);
          continue;
        }

        let bCount = 0;
        let rCount = 0;
        for (const s of this.soldiers) {
          if (s.state !== 'alive' || s.embarked) continue;
          if (dist(s.x, s.y, d.x, d.y) <= d.radius) {
            if (s.team === BLUE) bCount += s.spec.armor ? 2 : 1;
            else rCount += s.spec.armor ? 2 : 1;
            if (!s.thought || s.thoughtTimer <= 0.2) {
              this.setThought(s, '抢空投', 1.4);
            }
          }
        }
        if (bCount !== rCount) {
          d.capture = clamp(d.capture + Math.sign(bCount - rCount) * Math.min(3, Math.abs(bCount - rCount)) * 30 * dt, -100, 100);
        }

        if (d.capture >= 100 || d.capture <= -100) {
          const winner = d.capture >= 100 ? BLUE : RED;
          this.supply[winner] = Math.min(this.getMaxSupply(), this.supply[winner] + d.supplyBonus);
          if (this.isTicketMode()) {
            this.tickets[winner] = Math.min(this.baseTickets + 120, this.tickets[winner] + d.scoreBonus);
          }
          // Refill nearby winning squads ammo & +1 drone stock for recon
          for (const sq of this.squads) {
            if (sq.team !== winner || sq.dead) continue;
            const c = this.getSquadCenter(sq);
            if (dist(c.x, c.y, d.x, d.y) <= 140) {
              sq.ammo = 100;
              sq.grenadesLeft = sq.spec.grenades || 0;
              sq.smokesLeft = sq.spec.smokes || 0;
              if (sq.spec.droneStock) sq.droneStock = Math.min(sq.spec.droneStock, sq.droneStock + 1);
            }
          }
          if (winner === BLUE) this.stats.airdropsCaptured++;
          else this.stats.enemyAirdropsCaptured++;

          this.particles.push({ x: d.x, y: d.y, r: 10, maxR: 76, color: '#f2b632', ring: true, t: 0.85, maxT: 0.85 });
          const fTxt = this.isTicketMode() ? `+${d.scoreBonus}分 +${d.supplyBonus}补给` : `+${d.supplyBonus}补给 弹药满`;
          this.floatingTexts.push({ x: d.x, y: d.y - 16, text: fTxt, color: winner === BLUE ? '#b87600' : COLORS.red, t: 2.2 });
          this.postTicker(
            winner === BLUE
              ? `🎉 我军夺得空投（${d.grid}）！${fTxt}，附近弹药补满`
              : `⚠ 敌军抢走空投（${d.grid}）！${this.isTicketMode() ? `敌方 +${d.scoreBonus}分` : `+${d.supplyBonus}补给`}`,
            'event',
            '空投'
          );
          this.sfx.play('pencil');
          this.airdrops.splice(i, 1);
        }
      }
    }

    updateReconDrones(dt) {
      for (let i = this.reconDrones.length - 1; i >= 0; i--) {
        const d = this.reconDrones[i];
        if (!d.arrived) {
          const a = angleTo(d.x, d.y, d.tx, d.ty);
          d.x += Math.cos(a) * d.speed * dt;
          d.y += Math.sin(a) * d.speed * dt;
          if (dist(d.x, d.y, d.tx, d.ty) < 16) d.arrived = true;
        } else {
          d.life -= dt;
          d.orbitAng += dt * 1.4;
          d.x = d.tx + Math.cos(d.orbitAng) * 34;
          d.y = d.ty + Math.sin(d.orbitAng) * 26;
          if (d.life <= 0) this.reconDrones.splice(i, 1);
        }
      }
    }

    updateFpvDrones(dt) {
      for (let i = this.fpvDrones.length - 1; i >= 0; i--) {
        const d = this.fpvDrones[i];
        d.life -= dt;
        const enemyTeam = d.team === BLUE ? RED : BLUE;

        // Track assigned target squad if alive
        if (d.targetSquadId) {
          const tsq = this.squads.find((o) => o.id === d.targetSquadId && !o.dead);
          if (tsq) {
            const tc = this.getSquadCenter(tsq);
            d.tx = tc.x; d.ty = tc.y;
          } else {
            d.targetSquadId = null;
          }
        }
        // Auto-lock nearest enemy near aimpoint, prioritizing tanks -> armor -> support -> infantry
        if (!d.targetSquadId) {
          let best = null, bestScore = -1;
          for (const e of this.soldiers) {
            if (e.team !== enemyTeam || e.state !== 'alive' || e.embarked) continue;
            const de = dist(d.tx, d.ty, e.x, e.y);
            if (de > 175) continue;
            const prio = e.spec.isTank ? 120 : (e.spec.armor ? 85 : ((e.spec.role === 'at' || e.type === 'mg' || e.spec.role === 'aa') ? 50 : 25));
            const sc = prio - de * 0.25;
            if (sc > bestScore) { bestScore = sc; best = e; }
          }
          if (best) {
            d.tx = best.x; d.ty = best.y; d.targetSquadId = best.squadId;
          } else {
            const truck = this.supplyTrucks.find((tr) => tr.team === enemyTeam && dist(d.tx, d.ty, tr.x, tr.y) <= 240);
            if (truck) { d.tx = truck.x; d.ty = truck.y; }
          }
        }

        const a = angleTo(d.x, d.y, d.tx, d.ty);
        d.x += Math.cos(a) * d.speed * dt;
        d.y += Math.sin(a) * d.speed * dt;
        if (!d.warned && Math.random() < 0.25) {
          const nearSol = this.findNearestEnemySoldier(d.x, d.y, d.team, 240);
          if (nearSol) {
            d.warned = true;
            if (this.speakSoldier(nearSol, 'fpv_warning', { tone: 'alert', dur: 3.4, cooldown: 12 })) {
              this.scheduleBuddyReply(nearSol, 'fpv_reply', { preferRole: 'aa', tone: 'alert' });
            }
          }
        }
        if (dist(d.x, d.y, d.tx, d.ty) <= 18 || d.life <= 0) {
          this.explode(d.x, d.y, d.radius, d.dmg, d.team, true);
          this.fpvDrones.splice(i, 1);
        }
      }
    }

    updateAirStrikes(dt) {
      for (let i = this.airStrikes.length - 1; i >= 0; i--) {
        const st = this.airStrikes[i];
        if (st.phase === 'approach') {
          st.timer -= dt;
          if (st.team === RED && !st.aborted && !st.playerWarned && this.isAirStrikeDetectedBy(st, BLUE)) {
            st.playerWarned = true;
            this.postTicker(st.kind === 'missile' ? '警报：高空发现敌方战术导弹逼近！' : '警报：低空发现敌方战机逼近！', 'event', '预警');
            if (st.kind === 'missile') this.sfx.play('whistle');
          }
          if (st.timer <= 0) {
            if (st.aborted) {
              this.airStrikes.splice(i, 1);
              continue;
            }
            if (st.kind === 'cas') {
              this.sfx.play('flyby');
              st.phase = 'pass';
              st.passProg = 0;
            } else if (st.kind === 'missile') {
              // Massive Iskander top-attack warhead + Tornado rockets (reduced by AA hits)
              this.explode(st.x, st.y, 105, 320, st.team, true);
              const rockets = Math.max(1, 3 - st.aaHits);
              for (let r = 0; r < rockets; r++) {
                const sp = st.calibrated ? 46 : 78;
                this.artillery.push({
                  id: this.nextId++,
                  team: st.team,
                  barrageIdx: r,
                  x: clamp(st.x + rand(-sp, sp), 60, WORLD_W - 60),
                  y: clamp(st.y + rand(-sp, sp), 60, WORLD_H - 60),
                  fuse: 0.25 + r * 0.2,
                  maxFuse: 0.25 + r * 0.2,
                  radius: 64,
                  dmg: 95,
                  topAttack: true
                });
              }
              this.postTicker(st.team === BLUE ? `🚀 伊斯坎德尔导弹命中！（附带 ${rockets} 发火箭）` : `💥 敌方战术导弹击中目标区！`);
              this.airStrikes.splice(i, 1);
            }
          }
        } else if (st.phase === 'pass' && st.kind === 'cas') {
          st.passProg += dt / 1.2;
          const px = lerp(st.sx, st.ex, clamp(st.passProg, 0, 1));
          const py = lerp(st.sy, st.ey, clamp(st.passProg, 0, 1));
          // Occasional strafe tracers along path
          if (Math.random() < 0.45) {
            this.tracers.push({ x1: px, y1: py, x2: px + rand(-25, 25), y2: py + rand(-25, 25), color: st.team === BLUE ? COLORS.blue : COLORS.red, width: 2.0, t: 0.14, maxT: 0.14 });
          }
          const maxBombs = st.aaHits >= 1 ? 1 : 2;
          const dmgMult = st.aaHits >= 1 ? 0.65 : 1.0;
          if (st.bombsDropped === 0 && st.passProg >= 0.35 && maxBombs >= 1) {
            st.bombsDropped++;
            this.explode(px, py, 78, 280 * dmgMult, st.team, true);
          } else if (st.bombsDropped === 1 && st.passProg >= 0.68 && maxBombs >= 2) {
            st.bombsDropped++;
            this.explode(px, py, 78, 280 * dmgMult, st.team, true);
          }
          if (st.passProg >= 1.15) this.airStrikes.splice(i, 1);
        }
      }
    }

    launchAirDefense(s, tx, ty, target) {
      const kind = s.spec.role === 'aa' ? 'sam' : 'flak';
      const angle = angleTo(s.x, s.y, tx, ty);
      s.aaShot = { kind, angle, at: this.elapsed };
      if (kind === 'sam') {
        s.facing = angle;
        s.shot = s.aaShot;
      }
      this.aaMissiles.push({ ...target, kind, angle, team: s.team, shooter: s.id, type: s.type,
        sx: s.x, sy: s.y, tx, ty });
    }

    updateAntiAir(dt) {
      for (const s of this.soldiers) {
        if (s.state !== 'alive' || s.embarked || s.blast || this.elapsed < s.landedAt + .48 ||
            s.rescueTargetId || !s.spec.aaRange) continue;
        s.aaTimer -= dt;
        if (s.aaTimer > 0) continue;

        const sq = this.squads.find((o) => o.id === s.squadId);
        if (sq && sq.ammo <= 0) continue;

        // Priority 1: Enemy FPV drones
        const fpv = this.fpvDrones.find((d) => d.team !== s.team && dist(s.x, s.y, d.x, d.y) <= s.spec.aaRange);
        if (fpv) {
          s.aaTimer = s.spec.aaCooldown || 2.5;
          if (sq) sq.ammo = Math.max(0, sq.ammo - 2.5);
          if (s.team === BLUE) this.sfx.play(s.spec.role === 'aa' ? 'rocket' : 'burst', s);
          this.launchAirDefense(s, fpv.x, fpv.y, {
            targetKind: 'fpv', targetId: fpv.id,
            hit: Math.random() < (s.spec.aaChance || 0.35),
            t: 0, dur: 0.28
          });
          continue;
        }

        // Priority 2: Approaching enemy CAS airstrikes or Missile salvos
        const st = this.airStrikes.find((a) => {
          if (a.team === s.team || a.phase !== 'approach' || a.aborted) return false;
          if (!this.isAirStrikeDetectedBy(a, s.team)) return false;
          const ax = a.kind === 'cas' ? (a.sx + a.ex) / 2 : a.x;
          const ay = a.kind === 'cas' ? (a.sy + a.ey) / 2 : a.y;
          return dist(s.x, s.y, ax, ay) <= s.spec.aaRange + 95;
        });
        if (st) {
          s.aaTimer = s.spec.aaCooldown || 2.5;
          if (sq) sq.ammo = Math.max(0, sq.ammo - 4);
          if (s.team === BLUE && this.isAirStrikeDetectedBy(st, BLUE)) {
            this.sfx.play(s.spec.role === 'aa' ? 'rocket' : 'burst', s);
          }
          const ax = st.kind === 'cas' ? (st.sx + st.ex) / 2 : st.x;
          const ay = st.kind === 'cas' ? (st.sy + st.ey) / 2 : st.y;
          this.launchAirDefense(s, ax, ay, {
            targetKind: 'air', targetId: st.id,
            hit: Math.random() < (s.spec.aaChance || 0.3),
            t: 0, dur: 0.36
          });
        }
      }
    }

    // A shell in flight survives save/load and the loss of its shooter. Spend ammo
    // once on release, then resolve the original attack once on arrival.
    launchRound(s, foe, anti, angle, blast, suppression = 28, accuracy = 1.0) {
      const kind = anti ? Arsenal.anti(s) : Arsenal.primary(s);
      s.shot = { kind, angle, at: this.elapsed };
      const speed = kind === 'javelin' ? 310 : kind === 'rocket' ? 410 : 950;
      const hit = accuracy >= 1.0 || Math.random() < accuracy;
      let tx = foe.x, ty = foe.y;
      if (!hit) {
        const missAng = Math.random() * Math.PI * 2;
        const missDist = rand(20, 48);
        tx = clamp(foe.x + Math.cos(missAng) * missDist, 40, WORLD_W - 40);
        ty = this.clampWorldY(foe.y + Math.sin(missAng) * missDist, 50);
      }
      const ffVictim = this.findFriendlyInLineOfFire(s, s.x, s.y, tx, ty, {
        isMiss: !hit,
        isRound: true,
        topAttack: !!s.spec.topAttack && anti
      });
      if (ffVictim) {
        this.rounds.push({
          shooter: s.id, target: ffVictim.id, team: s.team, type: s.type, kind, angle, anti, blast, suppression,
          hit: true, miss: false, friendlyFire: true,
          sx: s.x, sy: s.y, tx: ffVictim.x, ty: ffVictim.y, t: 0,
          dur: clamp(dist(s.x, s.y, ffVictim.x, ffVictim.y) / speed, .08, .86)
        });
        return;
      }
      this.rounds.push({
        shooter: s.id, target: foe.id, team: s.team, type: s.type, kind, angle, anti, blast, suppression,
        hit, miss: !hit, friendlyFire: false,
        sx: s.x, sy: s.y, tx, ty, t: 0,
        dur: clamp(dist(s.x, s.y, foe.x, foe.y) / speed, .12, .86)
      });
    }

    updateRounds(dt) {
      for (let i = this.rounds.length - 1; i >= 0; i--) {
        const r = this.rounds[i];
        r.t += dt;
        const target = this.soldiers.find(o => o.id === r.target && !o.embarked && o.state !== 'dead');
        if (target && r.hit !== false) { r.tx = target.x; r.ty = target.y; }
        if (r.t < r.dur) continue;
        this.rounds.splice(i, 1);
        const shooter = this.soldiers.find(o => o.id === r.shooter);
        const spec = UNIT_SPECS[r.type];
        if (!spec) continue;
        if (r.hit !== false && target) {
          const isFf = !!r.friendlyFire || (target.team === r.team);
          const dmgVal = (r.anti ? spec.atDmg : spec.dmg) * (isFf ? 0.65 : 1.0);
          const supVal = r.suppression * (isFf ? 0.65 : 1.0);
          this.applyDamage(target, dmgVal, supVal, true,
            r.sx, r.sy, !!spec.topAttack, shooter,
            isFf ? { friendlyFire: true, kind: 'shoot' } : null);
        } else if (r.hit === false) {
          this.particles.push({ x: r.tx, y: r.ty, r: 3, maxR: 16, color: '#9c8f78', t: 0.35, maxT: 0.35, ring: false });
          for (const s of this.soldiers) {
            if (s.state !== 'alive' || s.embarked || s === shooter) continue;
            if (dist(s.x, s.y, r.tx, r.ty) <= 60) {
              const ffScale = s.team === r.team ? 0.5 : 1.0;
              const supMult = s.coverProtected ? 0.65 : 1.0;
              s.suppression = Math.min(100, (s.suppression || 0) + 20 * supMult * ffScale);
              s.underFireTimer = Math.max(s.underFireTimer || 0, 1.1);
              this.adjustMorale(s, -5 * supMult * ffScale);
            }
          }
        }
        if (r.blast && spec.heBlast) {
          this.explode(r.tx, r.ty, spec.heBlast * (r.anti ? .75 : 1), r.anti ? 20 : spec.isTank ? 36 : 26, r.team);
        }
        if (r.anti) this.particles.push({ x: r.tx, y: r.ty, r: 4, maxR: 28, color: COLORS.rust, t: .35, maxT: .35, ring: false });
      }
    }

    updateAaMissiles(dt) {
      for (let i = this.aaMissiles.length - 1; i >= 0; i--) {
        const m = this.aaMissiles[i];
        m.t += dt;
        if (m.targetKind === 'fpv' && m.hit) {
          const drone = this.fpvDrones.find(d => d.id === m.targetId);
          if (drone) { m.tx = drone.x; m.ty = drone.y; }
        }
        if (m.t < m.dur) continue;

        if (m.targetKind === 'fpv') {
          const idx = this.fpvDrones.findIndex((d) => d.id === m.targetId);
          if (idx !== -1 && m.hit) {
            const d = this.fpvDrones[idx];
            this.particles.push({ x: d.x, y: d.y, r: 4, maxR: 22, color: COLORS.amber, t: 0.3, maxT: 0.3, ring: true });
            this.floatingTexts.push({ x: d.x, y: d.y - 10, text: '拦截FPV!', color: COLORS.olive, t: 1.3 });
            this.fpvDrones.splice(idx, 1);
            if (m.team === BLUE) {
              this.stats.fpvsIntercepted++;
              this.emitFactionRadio('soldier', '防空哨', 'fpv_intercept', '', 4);
            }
          }
        } else if (m.targetKind === 'air') {
          const st = this.airStrikes.find((a) => a.id === m.targetId);
          if (st && m.hit) {
            st.aaHits++;
            const ax = st.kind === 'cas' ? (st.sx + st.ex) / 2 : st.x;
            const ay = st.kind === 'cas' ? (st.sy + st.ey) / 2 : st.y;
            this.particles.push({ x: ax, y: ay, r: 6, maxR: 32, color: COLORS.amber, t: 0.38, maxT: 0.38, ring: true });
            this.floatingTexts.push({ x: ax, y: ay - 14, text: '防空干扰!', color: COLORS.olive, t: 1.4 });
            if (st.kind === 'cas' && st.aaHits >= 2 && !st.aborted) {
              st.aborted = true;
              this.postTicker('🚀 防空导弹击退敌方攻击机！');
            }
          }
        }
        this.aaMissiles.splice(i, 1);
      }
    }

    updateIEDs(dt) {
      for (let i = this.ieds.length - 1; i >= 0; i--) {
        const ied = this.ieds[i];
        const enemyTeam = ied.team === BLUE ? RED : BLUE;
        // Auto-detonate if enemy supply truck, armored vehicle, or >=2 soldiers enter 32px
        const hitTruck = this.supplyTrucks.some((tr) => tr.team === enemyTeam && dist(tr.x, tr.y, ied.x, ied.y) <= 36);
        const hitArmor = this.soldiers.some((s) => s.team === enemyTeam && s.state === 'alive' && !s.embarked && s.spec.armor && dist(s.x, s.y, ied.x, ied.y) <= 34);
        const nearInf = this.soldiers.filter((s) => s.team === enemyTeam && s.state === 'alive' && !s.embarked && dist(s.x, s.y, ied.x, ied.y) <= 32).length;
        if (hitTruck || hitArmor || nearInf >= 2) {
          this.explode(ied.x, ied.y, 64, 125, ied.team, true);
          if (hitTruck) {
            for (const tr of this.supplyTrucks) {
              if (tr.team === enemyTeam && dist(tr.x, tr.y, ied.x, ied.y) <= 68) tr.hp = 0;
            }
          }
          if (ied.team === BLUE) this.stats.iedsTriggered++;
          this.postTicker('✹ 公路 IED 自动引爆！伏击目标遭受重创');
          this.ieds.splice(i, 1);
        }
      }
    }

    updateSquads(dt) {
      for (const sq of this.squads) {
        if (sq.dead) continue;
        if (sq.tunnelCd > 0) sq.tunnelCd -= dt;
        if (sq.droneCd > 0) sq.droneCd = Math.max(0, sq.droneCd - dt);

        // Keep embarked passenger soldiers synced inside their carrier vehicle
        if (sq.embarkedVehicleId) {
          const carrier = this.squads.find((v) => v.id === sq.embarkedVehicleId && !v.dead);
          if (!carrier) {
            sq.embarkedVehicleId = null;
            sq.order = 'hold';
            sq.soldiers.forEach((s) => { s.embarked = false; });
          } else {
            const vc = this.getSquadCenter(carrier);
            sq.anchorX = vc.x; sq.anchorY = vc.y;
            sq.soldiers.forEach((s) => { s.x = vc.x; s.y = vc.y; s.embarked = true; });
            sq.aiStateText = '乘车';
            continue;
          }
        }

        // Complete embark order when approaching friendly transport
        if (sq.order === 'embark' && sq.embarkTargetId) {
          const veh = this.squads.find((v) => v.id === sq.embarkTargetId && !v.dead);
          if (!veh || veh.passengerSquadId) {
            sq.order = 'hold'; sq.embarkTargetId = null;
          } else {
            const vc = this.getSquadCenter(veh);
            sq.anchorX = vc.x; sq.anchorY = vc.y;
            if (dist(this.getSquadCenter(sq).x, this.getSquadCenter(sq).y, vc.x, vc.y) <= 34) {
              veh.passengerSquadId = sq.id;
              sq.embarkedVehicleId = veh.id;
              sq.embarkTargetId = null;
              sq.order = 'embarked';
              sq.soldiers.forEach((s) => {
                s.embarked = true;
                s.x = vc.x; s.y = vc.y;
                s.blast = null;
                s.rescueTargetId = s.rescuerMode = null;
                s.ropeTimer = 0;
                if (s.rescueLeadId) this.releaseRescue(s);
              });
              this.floatingTexts.push({ x: vc.x, y: vc.y - 16, text: '登车突击', color: COLORS.olive, t: 1.4 });
              if (sq.team === BLUE) {
                this.emitFactionRadio('soldier', sq.label, 'embark', `（${veh.label}）`, 4);
                this.updateContextActionButtons();
              }
              sq.aiStateText = '乘车';
              continue;
            }
          }
        }

        // Passive ammo resupply near friendly HQ or owned sectors (disconnected sectors trickle at 40%)
        if (!sq.embarkedVehicleId && sq.ammo < 100) {
          const cRes = this.getSquadCenter(sq);
          const hqRes = this.map?.hqs?.[sq.team];
          if (hqRes && dist(cRes.x, cRes.y, hqRes.x, hqRes.y) <= 125) {
            sq.ammo = Math.min(100, sq.ammo + 18 * dt);
          } else {
            const ownSec = (this.map?.sectors || []).find((sec) => sec.owner === sq.team && dist(cRes.x, cRes.y, sec.x, sec.y) <= sec.radius + 25);
            if (ownSec) {
              sq.ammo = Math.min(100, sq.ammo + (ownSec.connected[sq.team] ? 9 : 3.6) * dt);
            }
          }
        }

        // Bounding Overwatch swap timer
        sq.boundingTimer += dt;
        if (sq.boundingTimer >= 2.0) { sq.boundingTimer = 0; sq.boundingPhase = 1 - sq.boundingPhase; }

        // Advance flanking polyline waypoints
        if (sq.waypoints.length > 0) {
          const c = this.getSquadCenter(sq);
          if (dist(c.x, c.y, sq.anchorX, sq.anchorY) < 42) {
            sq.waypoints.shift();
            if (sq.waypoints.length > 0) {
              sq.anchorX = sq.waypoints[0].x;
              sq.anchorY = sq.waypoints[0].y;
            }
          }
        }

        // Digging linked trench / foxhole (supports multi-node trenchQueue)
        if (sq.order === 'dig_foxhole') {
          const c = this.getSquadCenter(sq);
          if (dist(c.x, c.y, sq.anchorX, sq.anchorY) <= 28) {
            sq.foxholeTimer -= dt;
            if (sq.foxholeTimer <= 0) {
              const foe = this.findNearestEnemySoldier(c.x, c.y, sq.team, 480);
              const f = foe ? angleTo(c.x, c.y, foe.x, foe.y) : (sq.team === BLUE ? 0 : Math.PI);
              const reinforced = sq.spec.role === 'engineer';
              this.foxholes.push({
                id: this.nextId++,
                team: sq.team,
                owner: sq.team,
                x: Math.round(sq.anchorX), y: Math.round(sq.anchorY),
                facing: f,
                reinforced,
                trench: true,
                hp: reinforced ? 240 : 160,
                maxHp: reinforced ? 240 : 160,
                progress: 1
              });
              this.stats.foxholesDug++;
              const spk = this.getAliveSoldiers(sq)[0];
              if (sq.team === BLUE) {
                if (spk) this.speakSoldier(spk, 'trench_dug', { tone: 'normal', cooldown: 10 });
                this.postTicker(`${sq.label} 完成${reinforced ? '加固' : ''}连线战壕构筑（±80°掩体）`);
              }
              if (sq.trenchQueue && sq.trenchQueue.length > 0) {
                const nxt = sq.trenchQueue.shift();
                sq.anchorX = nxt.x;
                sq.anchorY = nxt.y;
                sq.foxholeTimer = reinforced ? 2.2 : 5.0;
              } else {
                sq.order = 'hold';
                sq.idleTime = 0;
              }
            }
          }
        }

        // Engineer building field bunker (HP 220)
        if (sq.order === 'build_bunker' && sq.bunkerTarget) {
          const c = this.getSquadCenter(sq);
          if (dist(c.x, c.y, sq.bunkerTarget.x, sq.bunkerTarget.y) <= 30) {
            sq.bunkerTimer -= dt;
            if (sq.bunkerTimer <= 0) {
              const bx = clamp(sq.bunkerTarget.x - 19, 75, WORLD_W - 115);
              const by = clamp(sq.bunkerTarget.y - 16, 65, WORLD_H - 100);
              const b = {
                id: this.nextId++,
                x: Math.round(bx), y: Math.round(by), w: 38, h: 32,
                hp: 220, maxHp: 220, kind: 'bunker_field',
                owner: sq.team, label: `${sq.team === BLUE ? '我方' : '敌方'}野战地堡`,
                state: 'intact', occupants: [sq.id]
              };
              this.map.buildings.push(b);
              sq.bunkerTarget = null;
              sq.bunkerTimer = 0;
              sq.order = 'garrison';
              sq.garrisonBuildingId = b.id;
              sq.anchorX = b.x + b.w / 2;
              sq.anchorY = b.y + b.h / 2;
              const spk = this.getAliveSoldiers(sq)[0];
              if (sq.team === BLUE) {
                if (spk) this.speakSoldier(spk, 'bunker_enter', { tone: 'cheer', cooldown: 8 });
                this.postTicker(`${sq.label} 修筑野战地堡完毕并进驻（HP 220）！`, 'event', '工事');
                this.sfx.play('pencil');
              }
            }
          }
        }

        // Auto-entrench: idle infantry in open ground dig shallow trenches (8s idle, or 3s under fire)
        if (!sq.routed && sq.order === 'hold' && !sq.spec.armor && sq.spec.role !== 'vehicle' && sq.spec.role !== 'medic' && sq.spec.role !== 'recon' && !sq.embarkedVehicleId) {
          const aliveNow = this.getAliveSoldiers(sq);
          const underContactNow = aliveNow.some((s) => s.underFireTimer > 0.2);
          const inCoverNow = aliveNow.some((s) => s.coverProtected);
          sq.idleTime = (sq.idleTime || 0) + dt;
          const threshold = (underContactNow && !inCoverNow) ? 3.0 : 8.0;
          if (sq.idleTime >= threshold) {
            const c = this.getSquadCenter(sq);
            const hasTrench = this.foxholes.some((f) => dist(f.x, f.y, c.x, c.y) < 52);
            const hasOpenBldg = (this.map.buildings || []).some((b) => b.state !== 'rubble' && b.occupants.length === 0 && dist(b.x + b.w / 2, b.y + b.h / 2, c.x, c.y) < 95);
            const teamTrenches = this.foxholes.filter((f) => f.owner === sq.team).length;
            if (!hasTrench && !hasOpenBldg && teamTrenches < 18 && aliveNow.length > 0) {
              sq.order = 'dig_foxhole';
              sq.trenchQueue = [];
              sq.anchorX = c.x;
              sq.anchorY = c.y;
              sq.foxholeTimer = sq.spec.role === 'engineer' ? 2.2 : 5.0;
              sq.idleTime = 0;
              aliveNow.forEach((s) => this.setThought(s, '自主挖壕', 2.0));
            }
          }
        } else if (sq.order !== 'hold') {
          sq.idleTime = 0;
        }

        if (sq.order === 'attack' && sq.targetSquadId) {
          const tgt = this.squads.find((o) => o.id === sq.targetSquadId && !o.dead);
          if (!tgt) { sq.order = 'hold'; sq.targetSquadId = null; }
          else {
            const tc = this.getSquadCenter(tgt);
            sq.anchorX = lerp(sq.anchorX, tc.x, 0.08);
            sq.anchorY = lerp(sq.anchorY, tc.y, 0.08);
          }
        }

        // Summarize AI status badge
        const alive = this.getAliveSoldiers(sq);
        const wLight = sq.soldiers.filter((s) => s.state === 'wounded_light').length;
        const wCrit = sq.soldiers.filter((s) => s.state === 'wounded_critical').length;
        const flanked = alive.some((s) => s.flankedTimer > 0);
        const rescuing = alive.some((s) => !!s.rescueTargetId);
        const inCover = alive.some((s) => s.coverProtected);
        const tankCover = !sq.spec.armor && alive.some((s) => s.coverType === 'vehicle' && s.coverProtected);
        const holdCreep = !sq.spec.armor && alive.some((s) => s.cautionPhase === 'observe' && s.cautionHold && s.thought === '暂缓摸进');
        const observing = !sq.spec.armor && alive.some((s) => s.cautionPhase === 'observe' && s.cautionHold);
        const creeping = !sq.spec.armor && alive.some((s) => s.cautionPhase === 'creep');
        const pinned = alive.some((s) => s.suppression >= 65);
        const underContact = alive.some((s) => s.underFireTimer > 0.2);

        // Dual-track morale aggregation, squad rout trigger & rally recovery (v1.8.1)
        const avgMorale = alive.length > 0
          ? alive.reduce((acc, s) => acc + (s.morale ?? 100), 0) / alive.length
          : (sq.morale ?? 100);
        sq.morale = Math.round(avgMorale);
        const facId = sq.team === BLUE ? this.playerFactionId : this.enemyFactionId;
        const fm = FACTION_MORALE[facId] || FACTION_MORALE.west;
        const inAssaultOp = this.isInOperation(sq) && this.coordinatedOps[sq.team]?.phase === 'assaulting';
        const effRoutThresh = inAssaultOp ? Math.max(6, fm.routThresh - 4) : fm.routThresh;

        if (!sq.routed && !sq.spec.armor && !sq.embarkedVehicleId && alive.length > 0) {
          const brokenCount = alive.filter((s) => (s.morale ?? 100) <= effRoutThresh).length;
          const shouldRout = avgMorale <= effRoutThresh ||
            (alive.length >= 2 && brokenCount >= Math.ceil(alive.length * 0.6));
          if (shouldRout) {
            this.triggerSquadRout(sq);
          }
        } else if (sq.routed) {
          sq.routTimer = Math.max(0, (sq.routTimer || 0) - dt);
          const cNow = this.getSquadCenter(sq);
          const safeDest = this.findSafeRescueDest(sq.team, cNow.x, cNow.y);
          const nearSafe = dist(cNow.x, cNow.y, safeDest.x, safeDest.y) <= 95 ||
            dist(cNow.x, cNow.y, sq.anchorX, sq.anchorY) <= 85;
          if (avgMorale >= fm.rallyThresh || (nearSafe && !underContact && sq.routTimer <= 2.5) || (sq.routTimer <= 0 && !underContact)) {
            sq.routed = false;
            sq.routTimer = 0;
            sq.order = 'hold';
            for (const sol of alive) sol.routTimer = 0;
            if (alive[0]) this.speakSoldier(alive[0], 'rally_back', { tone: 'cheer', dur: 3.4, cooldown: 8 });
            if (sq.team === BLUE) this.postTicker(`✓ ${sq.label} 已重整恢复建制`);
          }
        }

        if (sq.order === 'retreat_rescue' && !sq.routed) {
          sq.retreatTimer = (sq.retreatTimer || 0) + dt;
          const hasDowned = sq.soldiers.some((s) => s.state === 'wounded_light' || s.state === 'wounded_critical');
          const cNow = this.getSquadCenter(sq);
          if ((!hasDowned && (dist(cNow.x, cNow.y, sq.anchorX, sq.anchorY) <= 95 || (!underContact && sq.retreatTimer >= 5.5))) || sq.retreatTimer >= 16) {
            sq.order = 'hold';
            sq.retreatTimer = 0;
          }
        }

        if (sq.routed) sq.aiStateText = '溃逃';
        else if (sq.order === 'retreat_rescue') sq.aiStateText = '撤救';
        else if (rescuing) sq.aiStateText = '救护';
        else if (wCrit > 0) sq.aiStateText = `重伤${wCrit}`;
        else if (wLight > 0) sq.aiStateText = `轻伤${wLight}`;
        else if (sq.ammo <= 0) sq.aiStateText = '无弹';
        else if (flanked) sq.aiStateText = '侧袭!';
        else if (sq.order === 'embark') sq.aiStateText = '登车';
        else if (sq.order === 'build_bunker') sq.aiStateText = '筑堡';
        else if (sq.order === 'dig_foxhole') sq.aiStateText = '掘壕';
        else if (sq.order === 'garrison') sq.aiStateText = '驻守';
        else if (!sq.spec.armor && avgMorale <= 35) sq.aiStateText = '恐慌';
        else if (pinned) sq.aiStateText = '压制';
        else if (sq.order === 'move' && underContact && alive.length >= 4 && !sq.spec.armor) sq.aiStateText = '交替';
        else if (holdCreep) sq.aiStateText = '暂缓';
        else if (observing) sq.aiStateText = '观察';
        else if (tankCover) sq.aiStateText = '贴坦';
        else if (creeping) sq.aiStateText = '摸进';
        else if (inCover) sq.aiStateText = '掩体';
        else if (sq.ammo < 20) sq.aiStateText = '低弹';
        else if (sq.order === 'attack') sq.aiStateText = '集火';
        else if (sq.order === 'move') sq.aiStateText = '机动';
        else sq.aiStateText = '待命';
      }
    }

    updateFortifications(dt) {
      const buildings = this.map?.buildings || [];
      for (const b of buildings) {
        b.occupants = (b.occupants || []).filter((id) => this.squads.some((q) => q.id === id && !q.dead && q.garrisonBuildingId === b.id));
      }
      // Realistic non-telepathic bunker threat check (already struck recently & weakened, or radar/visually detected air strike)
      const isBunkerUnderFire = (b, team) => {
        const bx = b.x + b.w / 2, by = b.y + b.h / 2;
        if (b.lastHitTime !== undefined && (this.elapsed - b.lastHitTime) < 4.0 && b.hp < b.maxHp * 0.68) return true;
        return this.airStrikes.some((st) => st.team !== team && !st.aborted && this.isAirStrikeDetectedBy(st, team) && (
          st.kind === 'cas'
            ? segPointClosest(bx, by, st.sx, st.sy, st.ex, st.ey).d <= 68
            : dist(bx, by, st.x, st.y) <= 105
        ));
      };

      for (const sq of this.squads) {
        if (sq.dead) continue;
        if (sq.evacBunkerCd > 0) sq.evacBunkerCd = Math.max(0, sq.evacBunkerCd - dt);
        if (sq.spec.armor || sq.spec.role === 'vehicle' || sq.embarkedVehicleId) continue;

        // 1. Auto-evacuate bunker/building if HP < 28% OR bunker is already under heavy fire / detected air strike
        if (sq.order === 'garrison' && sq.garrisonBuildingId) {
          const b = buildings.find((it) => it.id === sq.garrisonBuildingId && it.state !== 'rubble');
          if (!b || b.hp < b.maxHp * 0.28 || isBunkerUnderFire(b, sq.team)) {
            const bx = b ? b.x + b.w / 2 : this.getSquadCenter(sq).x;
            const by = b ? b.y + b.h / 2 : this.getSquadCenter(sq).y;
            this.ungarrisonSquad(sq);
            const away = sq.team === BLUE ? Math.PI : 0;
            sq.anchorX = clamp(bx + Math.cos(away) * 68, 60, WORLD_W - 60);
            sq.anchorY = clamp(by + rand(-36, 36), 60, WORLD_H - 60);
            sq.order = 'move';
            sq.evacBunkerCd = 8;
            const spk = this.getAliveSoldiers(sq)[0];
            if (spk) {
              this.setThought(spk, '快撤!', 2.0);
              if (sq.team === BLUE) this.speakSoldier(spk, 'bunker_evac', { tone: 'alert', cooldown: 8 });
            }
          }
          continue;
        }

        // 2. Auto-garrison nearby empty bunker/building while holding position
        if (sq.order === 'hold' && sq.spec.role !== 'medic' && (sq.evacBunkerCd || 0) <= 0) {
          const c = this.getSquadCenter(sq);
          const cand = buildings
            .filter((b) =>
              b.state !== 'rubble' && b.occupants.length === 0 &&
              b.hp > b.maxHp * 0.30 && !isBunkerUnderFire(b, sq.team) &&
              dist(b.x + b.w / 2, b.y + b.h / 2, c.x, c.y) <= 95
            )
            .sort((a, b) => {
              const pa = a.kind === 'bunker_perm' ? 3 : (a.kind === 'bunker_field' ? 2 : 1);
              const pb = b.kind === 'bunker_perm' ? 3 : (b.kind === 'bunker_field' ? 2 : 1);
              return pb - pa || dist(c.x, c.y, a.x + a.w / 2, a.y + a.h / 2) - dist(c.x, c.y, b.x + b.w / 2, b.y + b.h / 2);
            })[0];
          if (cand) {
            cand.occupants.push(sq.id);
            cand.owner = sq.team;
            sq.garrisonBuildingId = cand.id;
            sq.order = 'garrison';
            sq.anchorX = cand.x + cand.w / 2;
            sq.anchorY = cand.y + cand.h / 2;
            const spk = this.getAliveSoldiers(sq)[0];
            if (spk) {
              this.setThought(spk, cand.kind?.startsWith('bunker') ? '进堡垒' : '进楼', 2.0);
              if (sq.team === BLUE && cand.kind?.startsWith('bunker')) {
                this.speakSoldier(spk, 'bunker_enter', { tone: 'cheer', cooldown: 10 });
              }
            }
          }
        }
      }

      // 3. Empty bunkers/buildings capture flip on foot
      for (const b of buildings) {
        if (b.state === 'rubble' || b.occupants.length > 0) continue;
        const bx = b.x + b.w / 2, by = b.y + b.h / 2;
        const nearB = this.soldiers.some((s) => s.team === BLUE && s.state === 'alive' && !s.embarked && !s.spec.armor && dist(s.x, s.y, bx, by) <= 36);
        const nearR = this.soldiers.some((s) => s.team === RED && s.state === 'alive' && !s.embarked && !s.spec.armor && dist(s.x, s.y, bx, by) <= 36);
        if (nearB && !nearR && b.owner !== BLUE) {
          const prev = b.owner;
          b.owner = BLUE;
          if (prev === RED && b.kind?.startsWith('bunker')) this.postTicker(`堡垒易手：我军占领「${b.label}」！`, 'event', '工事');
        } else if (nearR && !nearB && b.owner !== RED) {
          const prev = b.owner;
          b.owner = RED;
          if (prev === BLUE && b.kind?.startsWith('bunker')) this.postTicker(`堡垒失守：「${b.label}」已被敌军占领！`, 'event', '工事', true);
        }
      }

      // 4. Trenches capture flip on foot
      for (const fh of this.foxholes) {
        const owner = fh.owner || fh.team || BLUE;
        const foe = owner === BLUE ? RED : BLUE;
        const hasDef = this.soldiers.some((s) => s.team === owner && s.state === 'alive' && !s.embarked && !s.spec.armor && dist(s.x, s.y, fh.x, fh.y) <= 34);
        const hasFoe = this.soldiers.some((s) => s.team === foe && s.state === 'alive' && !s.embarked && !s.spec.armor && dist(s.x, s.y, fh.x, fh.y) <= 28);
        if (hasFoe && !hasDef) {
          fh.owner = foe;
          fh.team = foe;
          fh.facing = fh.facing + Math.PI;
          if (foe === BLUE) this.postTicker('我军夺占敌方战壕！', 'event', '工事');
        }
      }
    }

    findNearestEnemySoldier(x, y, team, maxRange = 999) {
      let best = null, bestD = maxRange;
      for (const s of this.soldiers) {
        if (s.team === team || s.state !== 'alive' || s.embarked) continue;
        const d = dist(x, y, s.x, s.y);
        if (d < bestD) { bestD = d; best = s; }
      }
      return best;
    }

    isCoverSpotSafe(s, x, y, ignoreVehicleId = null) {
      for (const v of this.soldiers) {
        if (v === s || (ignoreVehicleId !== null && v.id === ignoreVehicleId) || v.team !== s.team || v.state !== 'alive' || v.embarked || v.spec.role !== 'vehicle') continue;
        const vRad = v.spec.radius || 17;
        const d = dist(x, y, v.x, v.y);
        if (d < vRad + 8) return false;
        const angToSpot = angleTo(v.x, v.y, x, y);
        const frontAng = v.turretAngle ?? v.facing;
        if (d < 85 && (angleDiff(v.facing, angToSpot) < 0.28 || angleDiff(frontAng, angToSpot) < 0.26)) {
          return false;
        }
      }
      return true;
    }

    isCoverSpotHazardous(s, x, y) {
      for (const g of this.grenades) {
        if (g.team !== s.team && dist(g.tx, g.ty, x, y) <= 56) return true;
      }
      for (const ar of this.artillery) {
        if (ar.team !== s.team && this.isArtilleryAudibleTo(ar, s.team) && dist(ar.x, ar.y, x, y) <= (ar.radius || 60) + 12) {
          return true;
        }
      }
      return false;
    }

    isPathSafeToCreep(s, destX, destY, foeThreat) {
      // Check active enemy grenades near the destination or path
      for (const g of this.grenades) {
        if (g.team !== s.team && segPointClosest(g.tx, g.ty, s.x, s.y, destX, destY).d <= 56) {
          return false;
        }
      }
      // Check audible/detected enemy artillery near the destination or path
      for (const ar of this.artillery) {
        if (ar.team !== s.team && this.isArtilleryAudibleTo(ar, s.team) &&
            segPointClosest(ar.x, ar.y, s.x, s.y, destX, destY).d <= (ar.radius || 60) + 12) {
          return false;
        }
      }
      // Under active direct fire with enemy line-of-sight on destination -> hold until lull or smoke
      if (foeThreat && (s.underFireTimer || 0) > 0.65 && this.hasLineOfSight(foeThreat.x, foeThreat.y, destX, destY)) {
        return false;
      }
      return true;
    }

    evaluateBestCover(s, squad) {
      if (squad.order === 'garrison' && squad.garrisonBuildingId) {
        const b = this.map.buildings.find((it) => it.id === squad.garrisonBuildingId && it.state !== 'rubble');
        if (b) {
          const slots = [
            { x: b.x + 8, y: b.y + 8 }, { x: b.x + b.w - 8, y: b.y + 8 },
            { x: b.x + 8, y: b.y + b.h - 8 }, { x: b.x + b.w - 8, y: b.y + b.h - 8 },
            { x: b.x + b.w / 2, y: b.y + 8 }, { x: b.x + b.w / 2, y: b.y + b.h - 8 }
          ];
          const sl = slots[s.slot % slots.length];
          return { x: sl.x, y: sl.y, type: b.kind?.startsWith('bunker') ? 'bunker' : 'building', dir: s.facing, arc: Math.PI, key: `bunker:${b.id}:${s.slot % slots.length}`, score: 120 };
        }
      }
      if (s.spec.armor || s.type === 'technical') return null;

      const foe = this.findNearestEnemySoldier(s.x, s.y, s.team, 480);
      const tx = foe ? foe.x : (s.team === BLUE ? WORLD_W : 0);
      const ty = foe ? foe.y : s.y;
      const ax = squad.anchorX, ay = squad.anchorY;
      const slotAng = ((s.slot || 0) * 2.39996) % (Math.PI * 2);
      const curKey = s.coverKey || null;
      const insideSolidBuilding = (px, py) => this.map.buildings.some((b) =>
        b.state !== 'rubble' && px >= b.x - 4 && px <= b.x + b.w + 4 && py >= b.y - 4 && py <= b.y + b.h + 4
      );
      let best = null, bestScore = -1e9;
      const consider = (cand) => {
        const x = clamp(cand.x, 42, WORLD_W - 42);
        const y = this.clampWorldY(cand.y, 50);
        if (!this.isCoverSpotSafe(s, x, y, cand.ignoreVehicleId ?? null)) return;
        if (this.isCoverSpotHazardous(s, x, y)) return;
        if (cand.type === 'vehicle' && insideSolidBuilding(x, y)) return;
        const stick = (curKey && cand.key === curKey) ? 18 : 0;
        const finalScore = cand.score + stick;
        if (finalScore > bestScore) {
          bestScore = finalScore;
          best = { x, y, type: cand.type, dir: cand.dir, arc: cand.arc, key: cand.key, score: cand.score };
        }
      };

      // Linked trenches / foxholes (deterministic per-slot position, directional ±80°)
      for (const fh of this.foxholes) {
        const dA = dist(fh.x, fh.y, ax, ay);
        if (dA > 125) continue;
        const ownerBonus = (fh.owner === s.team || !fh.owner) ? 4 : -8;
        const ox = Math.cos(slotAng) * 7, oy = Math.sin(slotAng) * 7;
        consider({
          x: fh.x + ox, y: fh.y + oy,
          type: fh.reinforced ? 'foxhole_r' : 'foxhole',
          dir: fh.facing, arc: 1.40,
          key: `foxhole:${fh.id}`,
          score: (fh.reinforced ? 98 : 88) + ownerBonus - dA * 0.50
        });
      }
      // Walls (±65°)
      for (let wi = 0; wi < this.map.walls.length; wi++) {
        const w = this.map.walls[wi];
        const cl = segPointClosest(ax, ay, w.x1, w.y1, w.x2, w.y2);
        if (cl.d > 110) continue;
        const ang = angleTo(tx, ty, cl.x, cl.y);
        const cx = cl.x + Math.cos(ang) * 11, cy = cl.y + Math.sin(ang) * 11;
        consider({
          x: cx, y: cy, type: 'wall',
          dir: angleTo(cx, cy, tx, ty), arc: 1.13,
          key: `wall:${wi}`,
          score: 74 - cl.d * 0.42
        });
      }
      // Rubble buildings
      for (const b of this.map.buildings) {
        if (b.state !== 'rubble') continue;
        const bx = b.x + b.w / 2, by = b.y + b.h / 2;
        const dA = dist(bx, by, ax, ay);
        if (dA > 110) continue;
        const ang = angleTo(tx, ty, bx, by);
        const cx = bx + Math.cos(ang) * (b.w * 0.35), cy = by + Math.sin(ang) * (b.h * 0.35);
        consider({
          x: cx, y: cy, type: 'rubble',
          dir: angleTo(cx, cy, tx, ty), arc: 1.13,
          key: `rubble:${b.id}`,
          score: 70 - dA * 0.40
        });
      }
      // Shell craters (deterministic per-slot position, omni-directional low cover)
      for (let ci = 0; ci < this.craters.length; ci++) {
        const cr = this.craters[ci];
        const dA = dist(cr.x, cr.y, ax, ay);
        if (dA > 105) continue;
        const ox = Math.cos(slotAng) * 5, oy = Math.sin(slotAng) * 5;
        consider({
          x: cr.x + ox, y: cr.y + oy, type: 'crater',
          dir: angleTo(cr.x, cr.y, tx, ty), arc: Math.PI,
          key: `crater:${Math.round(cr.x)}:${Math.round(cr.y)}`,
          score: 64 - dA * 0.42
        });
      }
      // Standing or fallen trees
      for (const tr of this.map.trees) {
        const dA = dist(tr.x, tr.y, ax, ay);
        if (dA > 100) continue;
        const ang = angleTo(tx, ty, tr.x, tr.y);
        const cx = tr.x + Math.cos(ang) * (tr.r * 0.9), cy = tr.y + Math.sin(ang) * (tr.r * 0.9);
        consider({
          x: cx, y: cy, type: tr.fallen ? 'fallen_tree' : 'tree',
          dir: angleTo(cx, cy, tx, ty), arc: tr.fallen ? 1.13 : Math.PI,
          key: `tree:${tr.id ?? `${Math.round(tr.x)}:${Math.round(tr.y)}`}`,
          score: (tr.fallen ? 60 : 44) - dA * 0.40
        });
      }
      // Friendly armored vehicle mobile cover (rear-flank safe sector, outside ramming circle, other vehicle muzzles & solid buildings)
      for (const v of this.soldiers) {
        if (v.team !== s.team || v.state !== 'alive' || v.embarked || !v.spec.armor) continue;
        const dA = dist(v.x, v.y, ax, ay);
        const dS = dist(v.x, v.y, s.x, s.y);
        if (dA > 130 && dS > 115) continue;
        const vRad = v.spec.radius || 17;
        const standOff = vRad + 16; // e.g. 36px for tanks, safely outside 26px ramming radius
        const baseSide = ((s.slot || 0) % 2 === 0) ? 1 : -1;
        const mag = 0.42 + ((s.slot || 0) % 3) * 0.14;
        const dRef = Math.min(dA, dS);
        const threatBonus = foe ? 10 : 0;
        const fireBonus = (s.underFireTimer || 0) > 0.2 ? 10 : 0;
        for (const side of [baseSide, -baseSide]) {
          const rearAng = angleTo(tx, ty, v.x, v.y) + side * mag;
          const cx = v.x + Math.cos(rearAng) * standOff;
          const cy = v.y + Math.sin(rearAng) * standOff;
          const clampedX = clamp(cx, 42, WORLD_W - 42);
          const clampedY = this.clampWorldY(cy, 50);
          if (!this.isCoverSpotSafe(s, clampedX, clampedY, v.id) || this.isCoverSpotHazardous(s, clampedX, clampedY) || insideSolidBuilding(clampedX, clampedY)) continue;
          consider({
            x: cx, y: cy, type: 'vehicle',
            dir: angleTo(cx, cy, tx, ty), arc: 1.25,
            key: `vehicle:${v.id}`,
            ignoreVehicleId: v.id,
            score: 66 + threatBonus + fireBonus - dRef * 0.30
          });
          break;
        }
      }
      return best;
    }

    getSoldierPsychState(s, sq = null) {
      if (!s) return 'steady';
      const owner = sq || this.squads.find((o) => o.id === s.squadId);
      if (owner?.routed || (s.routTimer || 0) > 0) return 'routed';
      const m = s.morale ?? 100;
      if (m <= 35) return 'panicked';
      if (m <= 60) return 'shaken';
      return 'steady';
    }

    getShotAccuracy(s, foe = null, anti = false, isMoving = false) {
      if (!s || !s.spec) return 0.6;
      const base = anti
        ? (s.type === 'at' ? 0.92 : s.type === 'rpg' ? 0.74 : s.spec.isTank ? 0.92 : (UNIT_BASE_ACC[s.type] || 0.72))
        : (UNIT_BASE_ACC[s.type] || 0.62);
      let acc = base;
      if (foe) {
        const effRange = Math.max(40, (s.spec.range || 180) * (this.getElevation(s.x, s.y) >= 124 ? 1.1 : 1) * (this.isSoldierInBunker(s) ? 1.08 : 1));
        const ratio = dist(s.x, s.y, foe.x, foe.y) / effRange;
        if (anti && s.type === 'at') {
          acc *= ratio <= 1.0 ? 1.02 : 0.92;
        } else if (ratio < 0.35) {
          acc *= 1.14;
        } else if (ratio <= 0.68) {
          acc *= 1.06;
        } else if (ratio <= 1.0) {
          acc *= lerp(1.02, 0.74, (ratio - 0.68) / 0.32);
        } else {
          acc *= 0.70;
        }
        // Target cover/armor modifiers
        if (foe.spec.armor) {
          acc *= 1.08;
        } else if (foe.coverProtected) {
          acc *= foe.coverType === 'bunker' || foe.coverType === 'building' ? 0.76 : 0.84;
        }
        // Elevation advantage
        const elevDiff = this.getElevation(s.x, s.y) - this.getElevation(foe.x, foe.y);
        if (elevDiff >= 12) acc += 0.04;
      }
      // Stationary aim bonus vs moving penalty
      if (isMoving) {
        acc *= s.spec.isTank ? 0.82 : (s.spec.armor ? 0.85 : 0.72);
      } else if ((s.stationaryTime || 0) >= 0.3 || s.spec.isTank) {
        acc += s.spec.isTank ? 0.05 : 0.04;
      }
      // Suppression & morale penalties
      const sup = s.suppression || 0;
      if (sup >= 65) acc *= 0.45;
      else if (sup >= 35) acc *= 0.74;
      const psych = this.getSoldierPsychState(s);
      if (psych === 'panicked') acc = Math.min(0.24, acc * 0.42);
      else if (psych === 'shaken') acc *= 0.80;
      else if (psych === 'routed') return 0.10;
      // Low ammo haste penalty
      const sq = this.squads.find((o) => o.id === s.squadId);
      if (sq && sq.ammo < 20) acc *= 0.88;
      acc = clamp(acc, 0.10, 1.0);
      // Snap near-certain shots (e.g., calm stationary MBT at close/mid range) to deterministic hit
      if (acc >= 0.96) return 1.0;
      return acc;
    }

    getRangeDamageMult(s, d, range, anti = false) {
      if (anti) return 1.0;
      const ratio = d / Math.max(40, range || 180);
      if (ratio < 0.35) return 1.18;
      if (ratio <= 0.68) return 1.0;
      return clamp(lerp(1.0, 0.74, (ratio - 0.68) / 0.32), 0.72, 1.0);
    }

    hasNearbyFriendlyArmor(s, radius = 135) {
      return this.soldiers.some((o) =>
        o !== s && o.team === s.team && o.state === 'alive' && !o.embarked &&
        o.spec.armor && dist(s.x, s.y, o.x, o.y) <= radius
      );
    }

    adjustMorale(s, delta) {
      if (!s || s.state === 'dead') return;
      const facId = s.factionId || (s.team === BLUE ? this.playerFactionId : this.enemyFactionId);
      const fm = FACTION_MORALE[facId] || FACTION_MORALE.west;
      let d = delta;
      if (d < 0) {
        d *= fm.lossMult;
        if (s.spec.armor) d *= 0.35;
        else if (s.coverProtected) d *= 0.80;
      } else if (d > 0) {
        d *= fm.recovMult;
      }
      s.morale = clamp((s.morale ?? 100) + d, 0, 100);
    }

    applyWitnessMoraleShock(victim, severity) {
      const table = { light: -6, crit: -11, dead: -16, blast_dead: -22 };
      const shock = table[severity] ?? -8;
      for (const o of this.soldiers) {
        if (o === victim || o.team !== victim.team || o.state !== 'alive' || o.embarked) continue;
        const d = dist(victim.x, victim.y, o.x, o.y);
        if (o.squadId === victim.squadId && d <= 145) {
          this.adjustMorale(o, shock);
        } else if ((severity === 'dead' || severity === 'blast_dead') && d <= 90) {
          this.adjustMorale(o, -5);
        }
      }
    }

    triggerSquadRout(sq) {
      if (!sq || sq.dead || sq.routed || sq.spec.armor) return false;
      const c = this.getSquadCenter(sq);
      const dest = this.findSafeRescueDest(sq.team, c.x, c.y);
      sq.routed = true;
      sq.routTimer = 9.0;
      sq.order = 'retreat_rescue';
      sq.waypoints = [];
      sq.trenchQueue = [];
      sq.anchorX = dest.x;
      sq.anchorY = dest.y;
      sq.aiStateText = '溃逃';
      const alive = this.getAliveSoldiers(sq);
      for (const sol of alive) {
        sol.routTimer = 9.0;
        sol.rescueTargetId = sol.rescuerMode = null;
        sol.repositionTimer = 0;
        sol.repositionTarget = null;
        this.setThought(sol, '溃逃!', 2.4);
      }
      if (alive[0]) this.speakSoldier(alive[0], 'rout_flee', { tone: 'pain', dur: 3.8, cooldown: 8 });
      if (sq.team === BLUE) this.postTicker(`⚠ ${sq.label} 士气崩溃，向安全区溃逃！`, 'event', '士气');
      return true;
    }

    getVehicleMass(spec) {
      if (!spec) return 1.0;
      if (spec.isTank) return 3.0;
      if (spec.armor) return 2.0;
      if (spec.role === 'vehicle') return 1.15;
      return 1.0;
    }

    resolveVehicleRam(v, vSq, prevX, prevY, step, moveAngle, dt) {
      const vSpeed = step / Math.max(0.001, dt);
      if (vSpeed < 18) return;
      const vMass = this.getVehicleMass(v.spec);
      const vRad = v.spec.radius || 17;
      const showAllFog = this.cmdViewMode !== 'off' && this.spectateNoFog;
      const cosA = Math.cos(moveAngle), sinA = Math.sin(moveAngle);

      // 1. Infantry ramming (enemy & friendly)
      for (const o of this.soldiers) {
        if (o === v || o.state === 'dead' || o.embarked || o.garrisoned || o.spec.role === 'vehicle' || (o.ramCd || 0) > 0) continue;
        const isFriendly = o.team === v.team;
        if (isFriendly) {
          if (this.elapsed < (o.disembarkSafeUntil || 0)) continue;
          if (o.task?.mode === 'repair' && dist(o.x, o.y, v.x, v.y) <= 42) continue;
          const oSq = this.squads.find((q) => q.id === o.squadId);
          if (oSq && oSq.order === 'embark' && oSq.embarkTargetId === vSq.id) continue;
        }
        const cl = segPointClosest(o.x, o.y, prevX, prevY, v.x, v.y);
        const dotFwd = (o.x - prevX) * cosA + (o.y - prevY) * sinA;

        // Friendly infantry proactive dodge ("让车!")
        if (isFriendly && o.state === 'alive' && o.suppression < 60 && (o.morale ?? 100) > 35 &&
            o.dodgeTimer <= 0 && dotFwd > 0 && cl.d > vRad + 6 && cl.d <= vRad + 20) {
          const side = ((o.x - v.x) * -sinA + (o.y - v.y) * cosA) >= 0 ? 1 : -1;
          const sideAng = moveAngle + side * (Math.PI / 2);
          o.dodgeTarget = {
            x: clamp(o.x + Math.cos(sideAng) * 30, 40, WORLD_W - 40),
            y: this.clampWorldY(o.y + Math.sin(sideAng) * 30, 50)
          };
          o.dodgeTimer = 0.45;
          o.dodgeSpeedMult = 1.25;
          this.setThought(o, '让车!', 1.2);
          continue;
        }

        const hitR = vRad + 6;
        if (cl.d <= hitR && (dotFwd >= -4 || dist(o.x, o.y, v.x, v.y) <= vRad + 2)) {
          o.ramCd = 0.55;
          const baseDmg = (26 + vMass * 22) * clamp(vSpeed / 58, 0.45, 1.55);
          const ramDmg = baseDmg * (isFriendly ? 0.55 : 1.0);
          const ramForce = clamp(36 + vMass * 22 * (vSpeed / 58), 42, 115);
          const side = ((o.x - v.x) * -sinA + (o.y - v.y) * cosA) >= 0 ? 1 : -1;
          const pushAng = moveAngle + side * (Math.PI * 0.42);
          o.x = clamp(v.x + Math.cos(pushAng) * (vRad + 9), 40, WORLD_W - 40);
          o.y = this.clampWorldY(v.y + Math.sin(pushAng) * (vRad + 9), 50);
          this.applyDamage(o, ramDmg, isFriendly ? 32 : 45, vMass >= 2.0, v.x, v.y, false, v, {
            prox: vMass >= 2.5 ? 0.65 : 0.35, force: ramForce, friendlyFire: isFriendly, kind: 'ram'
          });
          this.launchBlast(o, v.x, v.y, ramForce);
          this.particles.push({ x: o.x, y: o.y, r: 2, maxR: 13, color: COLORS.rust, t: 0.28, maxT: 0.28, ring: false });
          this.stats.ramHits = (this.stats.ramHits || 0) + 1;
          if (!isFriendly) {
            this.setThought(v, '冲撞!', 1.5);
            if (v.team === BLUE || showAllFog || this.isSoldierSpottedByTeam(o, BLUE)) {
              this.floatingTexts.push({ x: o.x, y: o.y - 14, text: '碾压!', color: COLORS.red, t: 1.0 });
            }
          }
        }
      }

      // 2. Vehicle-vs-Vehicle collision (enemy & friendly)
      if ((v.ramVehCd || 0) <= 0) {
        for (const o of this.soldiers) {
          if (o === v || o.state !== 'alive' || o.embarked || o.spec.role !== 'vehicle' || (o.ramVehCd || 0) > 0) continue;
          const rSum = vRad + (o.spec.radius || 17);
          const d = dist(v.x, v.y, o.x, o.y);
          if (d > rSum) continue;
          const ang = angleTo(v.x, v.y, o.x, o.y);
          if (Math.cos(angleDiff(moveAngle, ang)) <= 0.2) continue;
          const overlap = Math.max(2, rSum - d) * 0.55;
          const nx = Math.cos(ang), ny = Math.sin(ang);
          v.x = clamp(v.x - nx * overlap, 40, WORLD_W - 40);
          v.y = this.clampWorldY(v.y - ny * overlap, 50);
          o.x = clamp(o.x + nx * overlap, 40, WORLD_W - 40);
          o.y = this.clampWorldY(o.y + ny * overlap, 50);
          v.ramVehCd = 0.65;
          o.ramVehCd = 0.65;
          const isFriendly = o.team === v.team;
          const ffMult = isFriendly ? 0.45 : 1.0;
          const oMass = this.getVehicleMass(o.spec);
          const speedScale = clamp(vSpeed / 60, 0.5, 1.5);
          const dmgToOther = (14 + (vMass / oMass) * 26) * speedScale * ffMult;
          const dmgToSelf = (8 + (oMass / vMass) * 14) * speedScale * ffMult;
          this.applyDamage(o, dmgToOther, 18 * ffMult, true, v.x, v.y, false, v, { friendlyFire: isFriendly, kind: 'ram' });
          this.applyDamage(v, dmgToSelf, 14 * ffMult, true, o.x, o.y, false, o, { friendlyFire: isFriendly, kind: 'ram' });
          const mx = (v.x + o.x) / 2, my = (v.y + o.y) / 2;
          this.particles.push({ x: mx, y: my, r: 3, maxR: 16, color: COLORS.amber, t: 0.3, maxT: 0.3, ring: false });
          this.stats.ramHits = (this.stats.ramHits || 0) + 1;
          this.floatingTexts.push({
            x: mx, y: my - 16,
            text: isFriendly ? '⚠ 载具碰撞' : '撞击!',
            color: isFriendly ? COLORS.amber : COLORS.rust,
            t: 1.1
          });
          break;
        }
      }

      // 3. Combat vehicle ramming supply trucks (enemy & friendly)
      for (const tr of this.supplyTrucks) {
        if ((tr.ramCd || 0) > 0) continue;
        if (dist(v.x, v.y, tr.x, tr.y) > vRad + 12) continue;
        tr.ramCd = 0.65;
        const isFriendly = tr.team === v.team;
        tr.hp -= (isFriendly ? 22 : 52) * vMass;
        this.particles.push({ x: tr.x, y: tr.y, r: 3, maxR: 14, color: COLORS.amber, t: 0.28, maxT: 0.28, ring: false });
        this.stats.ramHits = (this.stats.ramHits || 0) + 1;
        this.floatingTexts.push({
          x: tr.x, y: tr.y - 16,
          text: isFriendly ? '⚠ 撞击补给车' : '撞毁车队!',
          color: isFriendly ? COLORS.amber : COLORS.rust,
          t: 1.1
        });
      }
    }

    findFriendlyInLineOfFire(shooter, sx, sy, tx, ty, opts = {}) {
      if (opts.topAttack) return null;
      const segLen = dist(sx, sy, tx, ty);
      if (segLen < 22) return null;
      let best = null, bestT = Infinity, bestD = 0, bestR = 0;
      for (const ally of this.soldiers) {
        if (ally === shooter || ally.team !== shooter.team || ally.state !== 'alive' || ally.embarked || ally.garrisoned) continue;
        const dFromShooter = dist(sx, sy, ally.x, ally.y);
        if (dFromShooter < 22) continue;
        if (ally.squadId === shooter.squadId && dFromShooter < 34 && !opts.isMiss) continue;
        const cl = segPointClosest(ally.x, ally.y, sx, sy, tx, ty);
        if (cl.t < 0.14 || cl.t > (opts.isMiss ? 1.0 : 0.94)) continue;
        const hitR = ally.spec.role === 'vehicle'
          ? (ally.spec.radius || 16) * 0.85
          : ((ally.suppression >= 65 || ally.coverType === 'foxhole' || ally.coverType === 'foxhole_r')
            ? 4.5
            : (opts.isMiss ? 9.5 : 7.5));
        if (cl.d <= hitR && cl.t < bestT) {
          best = ally; bestT = cl.t; bestD = cl.d; bestR = hitR;
        }
      }
      if (!best) return null;
      const psych = this.getSoldierPsychState(shooter);
      let prob;
      if (opts.isMiss) prob = 1.0;
      else if (opts.isRound) {
        prob = best.spec.role === 'vehicle'
          ? (bestD <= bestR * 0.6 ? 1.0 : 0.8)
          : ((psych === 'panicked' || shooter.suppression >= 65) ? 0.78 : 0.55);
      } else {
        prob = (psych === 'panicked' || shooter.suppression >= 65) ? 0.72 : (opts.isBurst ? 0.52 : 0.38);
      }
      return (prob >= 1.0 || Math.random() < prob) ? best : null;
    }

    updateSoldier(s, dt) {
      const sq = this.squads.find((o) => o.id === s.squadId);
      if (!sq) return;

      const prevX = s.x, prevY = s.y;
      s.flashTimer = Math.max(0, s.flashTimer - dt);
      s.underFireTimer = Math.max(0, s.underFireTimer - dt);
      s.flankedTimer = Math.max(0, s.flankedTimer - dt);
      s.ropeTimer = Math.max(0, s.ropeTimer - dt);
      s.armorMsgCd = Math.max(0, (s.armorMsgCd || 0) - dt);
      s.ramCd = Math.max(0, (s.ramCd || 0) - dt);
      s.ramVehCd = Math.max(0, (s.ramVehCd || 0) - dt);
      s.ffMsgCd = Math.max(0, (s.ffMsgCd || 0) - dt);
      s.suppression = Math.max(0, s.suppression - (s.coverProtected ? 18 : 10) * dt);
      s.morale = s.morale ?? 100;
      if (s.routTimer > 0) s.routTimer = Math.max(0, s.routTimer - dt);
      s.thoughtTimer = Math.max(0, (s.thoughtTimer || 0) - dt);
      s.speechTimer = Math.max(0, (s.speechTimer || 0) - dt);
      s.repositionTimer = Math.max(0, (s.repositionTimer || 0) - dt);
      if (s.thoughtTimer <= 0) s.thought = '';
      if (s.speechTimer <= 0) s.speech = '';

      // Wounded states: Light (42s -> critical) vs Critical (48s -> dead)
      if (s.state === 'wounded_light') {
        s.bleedTimer -= dt;
        if (s.bleedTimer <= 0) {
          s.state = 'wounded_critical';
          s.bleedTimer = 48;
          if (!s.ticketEscrowed && this.isTicketMode()) {
            this.tickets[s.team] = Math.max(0, this.tickets[s.team] - 1);
            s.ticketEscrowed = true;
          }
          if (s.team === BLUE) {
            this.speakSoldier(s, 'wounded_crit', { tone: 'pain', dur: 4.0, cooldown: 5 });
            this.scheduleBuddyReply(s, 'buddy_rescue_reply', { preferRole: 'medic', tone: 'alert' });
          }
          this.applyWitnessMoraleShock(s, 'crit');
        }
        return;
      }
      if (s.state === 'wounded_critical') {
        s.bleedTimer -= dt;
        if (s.bleedTimer <= 0) {
          s.state = 'dead';
          s.bleedTimer = 0;
          s.deathAt = this.elapsed;
          this.releaseRescue(s);
          this.applyWitnessMoraleShock(s, 'dead');
          if (s.team === BLUE) this.stats.losses++; else this.stats.kills++;
        }
        return;
      }

      if (s.blast || this.elapsed < s.landedAt + 0.48) return;

      // Per-tick dual-track morale pressure & recovery (v1.8.1)
      if (!s.spec.armor) {
        const aliveSq = this.getAliveSoldiers(sq);
        let mDelta = 0;
        if (s.suppression >= 65) mDelta -= 2.2;
        if (s.flankedTimer > 0.2) mDelta -= 3.0;
        if (sq.ammo <= 0 && s.underFireTimer > 0.2) mDelta -= 2.4;
        if (aliveSq.length === 1 && sq.spec.count >= 3 && s.underFireTimer > 0.2) mDelta -= 2.0;
        if (s.underFireTimer <= 0.1 && s.suppression < 25) {
          mDelta += (s.coverProtected ? 4.2 : 2.6);
          if (sq.routed) mDelta += 4.0;
        } else if (s.coverProtected) {
          mDelta += 0.9;
        }
        if (this.hasNearbyFriendlyArmor(s, 135)) mDelta += 1.4;
        if (aliveSq.some((o) => o !== s && o.spec.role === 'medic' && dist(s.x, s.y, o.x, o.y) <= 105)) mDelta += 1.2;
        if (mDelta !== 0) this.adjustMorale(s, mDelta * dt);
      }

      // Routed soldiers abandon orders and sprint toward safe rally anchor
      if (sq.routed || (s.routTimer || 0) > 0) {
        s.rescueTargetId = s.rescuerMode = null;
        s.repositionTimer = 0;
        s.repositionTarget = null;
        const dx = sq.anchorX - s.x, dy = sq.anchorY - s.y;
        const dSafe = Math.hypot(dx, dy);
        if (dSafe > 16) {
          const a = Math.atan2(dy, dx);
          const rm = this.getSoldierMobilityFactor(s);
          const step = Math.min(dSafe, s.spec.speed * 1.22 * rm * dt);
          s.x = clamp(s.x + Math.cos(a) * step, 40, WORLD_W - 40);
          s.y = this.clampWorldY(s.y + Math.sin(a) * step, 50);
          s.facing = a;
        }
        s.stationaryTime = 0;
        this.setThought(s, '溃逃!', 1.5);
        return;
      }

      const psychNow = this.getSoldierPsychState(s, sq);
      if (!s.spec.armor && psychNow === 'panicked') {
        this.speakSoldier(s, 'panic_morale', { tone: 'alert', dur: 3.2, cooldown: 12 });
      }

      if (s.rescueTargetId) {
        const w = this.soldiers.find(o => o.id === s.rescueTargetId);
        if (!w || !w.state.startsWith('wounded') || w.blast || s.suppression >= 65 || psychNow === 'panicked') {
          s.rescuerMode = s.rescueTargetId = null;
        }
      }

      // East Engineer auto-detects and defuses nearby enemy IEDs
      if (s.spec.role === 'engineer') {
        const ied = this.ieds.find((m) => m.team !== s.team && dist(s.x, s.y, m.x, m.y) <= 62);
        if (ied) {
          s.rescueTargetId = s.rescuerMode = null;
          ied.detected = true;
          this.setThought(s, '排雷', 1.5);
          if (dist(s.x, s.y, ied.x, ied.y) > 20) {
            const a = angleTo(s.x, s.y, ied.x, ied.y);
            const em = this.getSoldierMobilityFactor(s);
            s.x += Math.cos(a) * s.spec.speed * em * dt;
            s.y += Math.sin(a) * s.spec.speed * em * dt;
            return;
          }
          s.task = { mode: 'defuse', until: this.elapsed + .18 };
          s.defuseProg += dt;
          if (s.defuseProg >= 2.5) {
            s.defuseProg = 0;
            this.ieds = this.ieds.filter((m) => m.id !== ied.id);
            this.supply[s.team] = Math.min(this.getMaxSupply(), this.supply[s.team] + 12);
            if (s.team === BLUE) {
              this.stats.iedsDefused++;
              this.emitFactionRadio('soldier', sq.label, 'defuse', '（+12补给）', 4);
            }
            this.sfx.play('pencil');
          }
          return;
        }
      }

      // Engineer / Sapper field repair for nearby damaged friendly vehicles
      if (s.spec.canRepair && s.suppression < 70) {
        const veh = this.soldiers.find((v) => v.team === s.team && v.state === 'alive' && v.spec.role === 'vehicle' && v.hp < v.maxHp && dist(s.x, s.y, v.x, v.y) <= 115);
        if (veh) {
          s.rescueTargetId = s.rescuerMode = null;
          this.setThought(s, '抢修', 1.6);
          const dV = dist(s.x, s.y, veh.x, veh.y);
          if (dV > 34) {
            const a = angleTo(s.x, s.y, veh.x, veh.y);
            const em = this.getSoldierMobilityFactor(s);
            s.x += Math.cos(a) * s.spec.speed * em * dt;
            s.y += Math.sin(a) * s.spec.speed * em * dt;
            s.facing = a;
          } else {
            s.facing = angleTo(s.x, s.y, veh.x, veh.y);
            s.task = { mode: 'repair', until: this.elapsed + .18 };
            veh.hp = Math.min(veh.maxHp, veh.hp + 28 * dt);
            s.repairTimer = (s.repairTimer || 0) - dt;
            if (s.repairTimer <= 0) {
              s.repairTimer = 1.4;
              this.particles.push({ x: veh.x + rand(-8, 8), y: veh.y + rand(-8, 8), r: 2, maxR: 12, color: COLORS.amber, t: 0.35, maxT: 0.35, ring: false });
              if (s.team === BLUE) this.floatingTexts.push({ x: veh.x, y: veh.y - 18, text: '+修', color: COLORS.amber, t: 1.0 });
            }
            if (veh.hp >= veh.maxHp && s.team === BLUE) {
              this.emitFactionRadio('soldier', sq.label, 'repair', '', 6);
              this.sfx.play('pencil');
            }
          }
          return;
        }
      }

      // Auto-smoke if pinned in weak cover
      if (!s.spec.armor && s.suppression >= 68 && (!s.coverProtected || s.coverType === 'tree') && sq.smokesLeft > 0 && s.underFireTimer > 0.2) {
        sq.smokesLeft--;
        const foe = this.findNearestEnemySoldier(s.x, s.y, s.team, 300);
        const a = foe ? angleTo(s.x, s.y, foe.x, foe.y) : s.facing;
        this.spawnSmoke(s.x + Math.cos(a) * 32, s.y + Math.sin(a) * 32, 62, 8.5);
        this.setThought(s, '发烟', 2.0);
        if (s.team === BLUE) this.emitFactionRadio('soldier', sq.label, 'smoke', '', 8);
      }

      // Realistic non-telepathic reactions to grenades, artillery whistle/barrages, and detected air strikes
      if (!s.spec.armor && s.dodgeTimer <= 0 && s.suppression < 60) {
        for (const g of this.grenades) {
          if (g.team !== s.team && g.t >= g.dur - 0.68 && dist(s.x, s.y, g.tx, g.ty) < 68) {
            const ang = angleTo(g.tx, g.ty, s.x, s.y) + rand(-0.3, 0.3);
            s.dodgeTarget = { x: clamp(s.x + Math.cos(ang) * 56, 45, WORLD_W - 45), y: clamp(s.y + Math.sin(ang) * 56, 45, WORLD_H - 45) };
            s.dodgeTimer = 0.65;
            this.setThought(s, '躲雷!', 1.4);
            break;
          }
        }
        if (s.dodgeTimer <= 0) {
          for (const ar of this.artillery) {
            if (ar.team !== s.team && this.isArtilleryAudibleTo(ar, s.team) && dist(s.x, s.y, ar.x, ar.y) < ar.radius + 10) {
              const underActiveBarrage = (ar.barrageIdx || 0) > 0 && (this.recentExplosions || []).some((ex) => ex.team === ar.team && dist(ex.x, ex.y, ar.x, ar.y) <= 135);
              const ang = angleTo(ar.x, ar.y, s.x, s.y);
              if (underActiveBarrage) {
                s.dodgeTarget = { x: clamp(ar.x + Math.cos(ang) * (ar.radius + 24), 45, WORLD_W - 45), y: clamp(ar.y + Math.sin(ang) * (ar.radius + 24), 45, WORLD_H - 45) };
                s.dodgeTimer = 0.85;
                s.dodgeSpeedMult = 1.35;
                this.setThought(s, '遭炮击!', 1.6);
              } else {
                // Terminal shell whistle on first round: realistic brief dive, NOT psychic relocation
                s.dodgeTarget = { x: clamp(s.x + Math.cos(ang) * 28, 45, WORLD_W - 45), y: clamp(s.y + Math.sin(ang) * 28, 45, WORLD_H - 45) };
                s.dodgeTimer = 0.45;
                s.dodgeSpeedMult = 1.15;
                this.setThought(s, '卧倒!', 1.3);
              }
              break;
            }
          }
        }
        if (s.dodgeTimer <= 0) {
          for (const st of this.airStrikes) {
            if (st.team === s.team || st.phase !== 'approach' || st.aborted) continue;
            if (!this.isAirStrikeDetectedBy(st, s.team)) continue;
            if (st.kind === 'cas' && segPointClosest(s.x, s.y, st.sx, st.sy, st.ex, st.ey).d < 52) {
              const perp = st.angle + Math.PI / 2;
              s.dodgeTarget = { x: clamp(s.x + Math.cos(perp) * 62, 45, WORLD_W - 45), y: clamp(s.y + Math.sin(perp) * 62, 45, WORLD_H - 45) };
              s.dodgeTimer = 0.85;
              s.dodgeSpeedMult = 1.30;
              this.setThought(s, '防空袭!', 1.6);
              break;
            }
          }
        }
      }
      if (s.dodgeTimer > 0 && s.dodgeTarget) {
        s.rescuerMode = s.rescueTargetId = null;
        s.dodgeTimer -= dt;
        const a = angleTo(s.x, s.y, s.dodgeTarget.x, s.dodgeTarget.y);
        const dm = this.getSoldierMobilityFactor(s);
        const dsm = s.dodgeSpeedMult || 1.25;
        s.x = clamp(s.x + Math.cos(a) * s.spec.speed * dsm * dm * dt, 40, WORLD_W - 40);
        s.y = clamp(s.y + Math.sin(a) * s.spec.speed * dsm * dm * dt, 40, WORLD_H - 40);
        s.facing = a;
        return;
      }

      // Two-tier rescue & evacuation AI (v1.8.1: universal squad buddy-aid when calm)
      if (s.spec.role !== 'vehicle' && s.suppression < 65 && psychNow !== 'panicked') {
        if (this.tryRescueBehavior(s, sq, dt)) return;
      }

      // Cover check with stickiness / dwell hysteresis & active hazard breakout (v1.8.4)
      s.coverCheckTimer -= dt;
      if (s.coverCheckTimer <= 0) {
        s.coverCheckTimer = 0.42 + rand(0, 0.2);
        const curIgnoreVid = s.coverKey?.startsWith('vehicle:') ? Number(s.coverKey.slice(8)) : null;
        const curCoverUnsafe = s.coverX !== null && (
          !this.isCoverSpotSafe(s, s.coverX, s.coverY, curIgnoreVid) ||
          this.isCoverSpotHazardous(s, s.coverX, s.coverY)
        );
        const best = this.evaluateBestCover(s, sq);
        if (best) {
          const sameCover = s.coverKey && best.key === s.coverKey;
          const curVehMovedFar = s.coverType === 'vehicle' && !sameCover && s.coverX !== null && dist(s.x, s.y, s.coverX, s.coverY) > 52;
          const holdActive = !sameCover && s.coverProtected && this.elapsed < (s.coverHoldUntil || 0) && !curVehMovedFar && !curCoverUnsafe;
          const betterEnough = !holdActive || (best.score >= (s.coverScore || -1e9) + 18);
          if (sameCover || !s.coverKey || !s.coverProtected || betterEnough || curVehMovedFar || curCoverUnsafe) {
            s.coverX = best.x; s.coverY = best.y;
            s.coverKey = best.key;
            s.coverScore = best.score;
            s.coverAngle = best.dir;
            s.coverArc = best.arc;
            const inRange = dist(s.x, s.y, best.x, best.y) < 18;
            if (inRange && !s.coverType) s.coverHoldUntil = this.elapsed + 1.8;
            s.coverType = inRange ? best.type : null;
          } else if (s.coverX !== null) {
            s.coverType = dist(s.x, s.y, s.coverX, s.coverY) < 18 ? s.coverType : null;
          }
        } else {
          s.coverX = null; s.coverY = null; s.coverType = null; s.coverArc = 0; s.coverKey = null; s.coverScore = -1e9;
        }
      }

      const foeThreat = this.findNearestEnemySoldier(s.x, s.y, s.team, 320);
      s.coverProtected = !!s.coverType && (!foeThreat || angleDiff(s.coverAngle, angleTo(s.x, s.y, foeThreat.x, foeThreat.y)) <= s.coverArc);

      // Autonomous Micro-Decision 1 & 2: Self-Preservation Fallback (后撤) & Flank-Escape Reposition (换位)
      const inAssaultOp = this.isInOperation(sq) && this.coordinatedOps[sq.team]?.phase === 'assaulting';
      if (!s.spec.armor && s.state === 'alive' && foeThreat && s.repositionTimer <= 0 && !inAssaultOp) {
        if (((s.hp < s.maxHp * 0.25 && s.suppression >= 65) || s.suppression >= 90) && !s.coverProtected && s.underFireTimer > 0.2) {
          const awayAng = angleTo(foeThreat.x, foeThreat.y, s.x, s.y);
          let rx = clamp(s.x + Math.cos(awayAng) * 58, 45, WORLD_W - 45);
          let ry = clamp(s.y + Math.sin(awayAng) * 58, 45, WORLD_H - 45);
          // Snap to nearby protective crater or foxhole if available
          const safeFh = this.foxholes.find((f) => f.team === s.team && dist(f.x, f.y, rx, ry) < 60);
          if (safeFh) { rx = safeFh.x; ry = safeFh.y; }
          s.repositionTarget = { x: rx, y: ry };
          s.repositionTimer = 1.4;
          this.setThought(s, '后撤', 1.8);
        } else if (s.flankedTimer > 0.3) {
          const threatAng = angleTo(s.x, s.y, foeThreat.x, foeThreat.y);
          const sideAng = threatAng + (s.slot % 2 === 0 ? 1 : -1) * (Math.PI * 0.65);
          s.repositionTarget = {
            x: clamp(s.x + Math.cos(sideAng) * 44, 45, WORLD_W - 45),
            y: clamp(s.y + Math.sin(sideAng) * 44, 45, WORLD_H - 45)
          };
          s.repositionTimer = 1.1;
          this.setThought(s, '换位', 1.8);
        }
      }

      const mob = this.getSoldierMobilityFactor(s);
      // Execute active autonomous reposition step
      if (s.repositionTimer > 0 && s.repositionTarget) {
        const dRep = dist(s.x, s.y, s.repositionTarget.x, s.repositionTarget.y);
        if (dRep > 6) {
          const a = angleTo(s.x, s.y, s.repositionTarget.x, s.repositionTarget.y);
          const step = Math.min(dRep, s.spec.speed * 1.18 * mob * dt);
          s.x = clamp(s.x + Math.cos(a) * step, 40, WORLD_W - 40);
          s.y = clamp(s.y + Math.sin(a) * step, 40, WORLD_H - 40);
        } else {
          s.repositionTimer = 0;
          s.repositionTarget = null;
        }
      }

      // Rescue Overwatch: healthy nearby teammate faces threat & guards active medic/rescuer
      const rescuingBuddy = !s.spec.armor && this.soldiers.some((o) =>
        o !== s && o.team === s.team && o.state === 'alive' && !!o.rescueTargetId && dist(s.x, s.y, o.x, o.y) <= 95
      );
      const guarding = rescuingBuddy && foeThreat && !s.rescueTargetId && s.repositionTimer <= 0 &&
        (sq.order === 'retreat_rescue' || (sq.order !== 'move' && sq.order !== 'attack')) &&
        dist(s.x, s.y, foeThreat.x, foeThreat.y) <= s.spec.range &&
        this.hasLineOfSight(s.x, s.y, foeThreat.x, foeThreat.y);
      if (guarding) {
        s.facing = angleTo(s.x, s.y, foeThreat.x, foeThreat.y);
        this.setThought(s, '掩护', 1.5);
      }

      // Bounding Overwatch: split >=4 alive squad into Group A (overwatch) and B (bound) while moving under fire
      const aliveCount = this.getAliveSoldiers(sq).length;
      const isBoundingMove = !s.spec.armor && sq.order === 'move' && aliveCount >= 4 && foeThreat && dist(s.x, s.y, sq.anchorX, sq.anchorY) > 48;
      // Organized retreat_rescue rearguard overwatch while squad wounded remain within 110px
      const woundedNearbyRetreat = sq.order === 'retreat_rescue' && !s.spec.armor && !s.rescueTargetId && this.soldiers.some((w) =>
        w.squadId === sq.id && (w.state === 'wounded_light' || w.state === 'wounded_critical') && dist(s.x, s.y, w.x, w.y) <= 115
      );
      const holdForOverwatch = guarding || (isBoundingMove && ((s.slot % 2) === sq.boundingPhase)) || woundedNearbyRetreat;
      if (holdForOverwatch && foeThreat) s.coverUntil = this.elapsed + 0.24;
      if (woundedNearbyRetreat) {
        this.setThought(s, '掩护撤退', 1.4);
      } else if (isBoundingMove && s.repositionTimer <= 0) {
        this.setThought(s, holdForOverwatch ? '掩护' : '跃进', 1.2);
      }

      let destX = sq.anchorX + Math.cos(s.slot * 1.9) * (s.spec.armor ? 0 : 22);
      let destY = sq.anchorY + Math.sin(s.slot * 1.9) * (s.spec.armor ? 0 : 22);
      let movingToCover = false;
      if (s.coverX !== null && (sq.order !== 'move' || dist(s.x, s.y, sq.anchorX, sq.anchorY) < 140) && sq.order !== 'retreat_rescue') {
        destX = s.coverX; destY = s.coverY;
        movingToCover = true;
        if (s.coverType === 'vehicle' && s.coverProtected && !s.thought) {
          this.setThought(s, '贴坦掩护', 1.4);
        } else if (!s.coverProtected && dist(s.x, s.y, destX, destY) > 14 && s.repositionTimer <= 0 && !isBoundingMove) {
          this.setThought(s, s.coverKey?.startsWith('vehicle:') ? '贴坦掩护' : '找掩体', 1.4);
        }
      }

      const movingToDig = sq.order === 'dig_foxhole' && dist(s.x, s.y, sq.anchorX, sq.anchorY) > 28;
      const movingToBuild = sq.order === 'build_bunker' && sq.bunkerTarget && dist(s.x, s.y, sq.bunkerTarget.x, sq.bunkerTarget.y) > 28;
      const dDest = dist(s.x, s.y, destX, destY);
      if ((sq.order === 'dig_foxhole' && !movingToDig) || (sq.order === 'build_bunker' && !movingToBuild)) {
        s.task = { mode: sq.order === 'build_bunker' ? 'build' : 'dig', until: this.elapsed + .18 };
      }

      const vehicle = s.spec.role === 'vehicle';
      const range = s.spec.range * (this.getElevation(s.x, s.y) >= 124 ? 1.1 : 1) * (this.isSoldierInBunker(s) ? 1.08 : 1);
      let gunTarget = null;
      if (vehicle) {
        if (s.turretAngle === undefined) s.turretAngle = s.facing;
        const hullTurnRate = s.spec.isTank ? 1.55 : (s.spec.armor ? 2.15 : 2.85);
        const isTracked = s.spec.isTank || s.type === 'bmp';
        const roadMult = this.isOnRoad(s.x, s.y) ? 1.22 : 1.0;
        const speedMult = s.suppression >= 65 ? 0.58 : 1.0;
        let vehMoved = false;
        let vehStep = 0;
        let vehMoveAng = s.facing;

        if (dDest > 6 && !holdForOverwatch && s.repositionTimer <= 0) {
          vehMoved = true;
          const a = angleTo(s.x, s.y, destX, destY);
          const err = normalizeAngleDiff(a, s.facing);
          if (s.spec.armor && dDest < 145 && Math.abs(err) > 2.25 && foeThreat) {
            // Controlled armor reverse: keep frontal armor facing enemy while backing up strictly along -s.facing
            const revErr = normalizeAngleDiff(a + Math.PI, s.facing);
            s.facing += clamp(revErr, -hullTurnRate * 0.75 * dt, hullTurnRate * 0.75 * dt);
            const step = Math.min(dDest, s.spec.speed * 0.55 * speedMult * roadMult * mob * dt);
            vehStep = step;
            vehMoveAng = s.facing + Math.PI;
            s.x = clamp(s.x + Math.cos(vehMoveAng) * step, 40, WORLD_W - 40);
            s.y = clamp(s.y + Math.sin(vehMoveAng) * step, 40, WORLD_H - 40);
            this.setThought(s, '倒车', 1.2);
          } else {
            // Forward hull steering (zero lateral drift!)
            s.facing += clamp(err, -hullTurnRate * dt, hullTurnRate * dt);
            const align = Math.abs(normalizeAngleDiff(a, s.facing));
            const moveFrac = align > 1.15 ? (isTracked ? 0 : 0.22) : Math.max(0.25, Math.cos(align));
            if (moveFrac > 0) {
              const step = Math.min(dDest, s.spec.speed * speedMult * roadMult * mob * moveFrac * dt);
              vehStep = step;
              vehMoveAng = s.facing;
              s.x = clamp(s.x + Math.cos(s.facing) * step, 40, WORLD_W - 40);
              s.y = clamp(s.y + Math.sin(s.facing) * step, 40, WORLD_H - 40);
            }
          }
          if (vehStep > 0) {
            this.resolveVehicleRam(s, sq, prevX, prevY, vehStep, vehMoveAng, dt);
          }
          if (mob < 0.95 && !s.thought) {
            this.setThought(s, '动力受损', 1.3);
          }
        }

        // Armor hull threat alignment ONLY when stopped (never causes sideways drift while moving)
        let bestPrio = -Infinity;
        for (const e of this.soldiers) {
          if (e.team === s.team || e.state !== 'alive' || e.embarked) continue;
          const d = dist(s.x, s.y, e.x, e.y);
          if (d > range || !this.hasLineOfSight(s.x, s.y, e.x, e.y)) continue;
          const priority = s.spec.armor ? (e.spec.isTank ? 120 : e.spec.role === 'at' ? 95 : e.spec.armor ? 70 : 20) : 0;
          const score = priority - d * .1;
          if (score > bestPrio) { bestPrio = score; gunTarget = e; }
        }
        if (s.spec.armor && !vehMoved && dDest <= 8 && gunTarget) {
          const desired = angleTo(s.x, s.y, gunTarget.x, gunTarget.y);
          s.facing += clamp(normalizeAngleDiff(desired, s.facing), -hullTurnRate * dt, hullTurnRate * dt);
          if (gunTarget.spec.isTank || gunTarget.spec.role === 'at') this.setThought(s, '正面对敌', 1.6);
        }
        const turretRate = s.spec.isTank ? 2.25 : (s.spec.armor ? 3.1 : 3.6);
        const turretTarget = gunTarget || (foeThreat && this.hasLineOfSight(s.x, s.y, foeThreat.x, foeThreat.y) ? foeThreat : null);
        const desiredTurret = turretTarget ? angleTo(s.x, s.y, turretTarget.x, turretTarget.y) : s.facing;
        const tDiff = normalizeAngleDiff(desiredTurret, s.turretAngle);
        s.turretAngle += clamp(tDiff, -turretRate * dt, turretRate * dt);
        s.slewing = !!gunTarget && angleDiff(desiredTurret, s.turretAngle) > .055;
        if (gunTarget && !s.slewing) s.turretAngle = desiredTurret;
      } else {
        const panicRefuse = psychNow === 'panicked' && (sq.order === 'attack' || (sq.order === 'move' && foeThreat && dist(destX, destY, foeThreat.x, foeThreat.y) < dist(s.x, s.y, foeThreat.x, foeThreat.y)));
        const stopDeadzone = movingToCover ? 10 : 6;
        // Cautious observe -> safety check -> creep state machine + tank-escort pacing (v1.8.4)
        let cautionHold = false;
        let cautionSpeedMult = 1.0;
        const isEscortingTank = movingToCover && s.coverKey?.startsWith('vehicle:') && !(s.coverProtected && s.coverType !== 'vehicle');
        const cautionActive = (sq.order === 'hold' || sq.order === 'move') && !inAssaultOp && !isBoundingMove && (foeThreat || (s.underFireTimer || 0) > 0);
        if (!cautionActive || dDest <= stopDeadzone) {
          if (dDest <= stopDeadzone && movingToCover && s.cautionPhase === 'creep') {
            s.coverHoldUntil = this.elapsed + 1.8;
          }
          s.cautionPhase = 'calm';
          s.cautionTimer = 0;
        } else if (isEscortingTank && dDest > 20) {
          if (!this.isPathSafeToCreep(s, destX, destY, null)) {
            s.cautionPhase = 'observe';
            s.cautionTimer = 0.45;
            cautionHold = true;
            this.setThought(s, '暂缓摸进', 1.3);
          } else {
            s.cautionPhase = 'creep';
            s.cautionTimer = 0;
            cautionSpeedMult = 0.92;
            this.setThought(s, '贴坦随行', 1.1);
          }
        } else if (s.coverProtected && dDest > 20) {
          if (s.cautionPhase === 'calm') {
            s.cautionPhase = 'observe';
            s.cautionTimer = 0.9 + ((s.slot || 0) % 3) * 0.2;
            cautionHold = true;
            this.setThought(s, '观察', 1.3);
          } else if (s.cautionPhase === 'observe') {
            s.cautionTimer = Math.max(0, (s.cautionTimer || 0) - dt);
            if (s.cautionTimer > 0) {
              cautionHold = true;
              this.setThought(s, '观察', 1.3);
            } else if (!this.isPathSafeToCreep(s, destX, destY, foeThreat)) {
              s.cautionTimer = 0.45;
              cautionHold = true;
              this.setThought(s, '暂缓摸进', 1.3);
            } else {
              s.cautionPhase = 'creep';
              cautionSpeedMult = 0.72;
              this.setThought(s, '摸进', 1.2);
            }
          } else {
            if (!this.isPathSafeToCreep(s, destX, destY, null)) {
              s.cautionPhase = 'observe';
              s.cautionTimer = 0.45;
              cautionHold = true;
              this.setThought(s, '暂缓摸进', 1.3);
            } else {
              cautionSpeedMult = 0.72;
            }
          }
        } else if (dDest <= 48 && !s.coverProtected && foeThreat) {
          if (!this.isPathSafeToCreep(s, destX, destY, null)) {
            s.cautionPhase = 'observe';
            s.cautionTimer = 0.45;
            cautionHold = true;
            this.setThought(s, '暂缓摸进', 1.3);
          } else {
            s.cautionPhase = 'creep';
            cautionSpeedMult = 0.72;
          }
        } else if (s.cautionPhase === 'creep') {
          if (!this.isPathSafeToCreep(s, destX, destY, null)) {
            s.cautionPhase = 'observe';
            s.cautionTimer = 0.45;
            cautionHold = true;
            this.setThought(s, '暂缓摸进', 1.3);
          } else {
            if ((s.underFireTimer || 0) > 1.1 && s.suppression >= 45 && !s.coverProtected) {
              s.coverCheckTimer = 0;
            }
            cautionSpeedMult = 0.72;
            this.setThought(s, '摸进', 1.1);
          }
        }
        s.cautionHold = cautionHold;

        if (panicRefuse) {
          this.setThought(s, '恐慌拒前', 1.4);
        } else if (!cautionHold && !holdForOverwatch && s.repositionTimer <= 0 && (sq.order !== 'dig_foxhole' || movingToDig) && (sq.order !== 'build_bunker' || movingToBuild)) {
          const speedMult = s.suppression >= 65 ? 0.58 : 1.0;
          const boundMult = (isBoundingMove && !holdForOverwatch) ? 1.15 : 1.0;
          if (dDest > stopDeadzone) {
            const a = angleTo(s.x, s.y, destX, destY);
            const step = Math.min(dDest, s.spec.speed * speedMult * boundMult * cautionSpeedMult * mob * dt);
            s.x = clamp(s.x + Math.cos(a) * step, 40, WORLD_W - 40);
            s.y = clamp(s.y + Math.sin(a) * step, 40, WORLD_H - 40);
            if (!foeThreat) s.facing = a;
            if (mob < 0.95 && !s.thought) {
              this.setThought(s, mob <= 0.65 ? '跛行' : '负伤', 1.3);
            }
          } else if (sq.order === 'garrison' && sq.garrisonBuildingId) {
            s.garrisoned = true;
            const gb = this.map.buildings.find((it) => it.id === sq.garrisonBuildingId);
            if (gb && gb.state !== 'rubble') {
              if (!gb.occupants.includes(sq.id)) gb.occupants.push(sq.id);
              gb.owner = sq.team;
            }
          }
        }
      }

      // Soft separation
      if (!s.spec.armor && !s.garrisoned) {
        for (const o of this.soldiers) {
          if (o === s || o.state !== 'alive' || o.garrisoned || o.embarked || o.spec.armor) continue;
          const d = dist(s.x, s.y, o.x, o.y);
          if (d > 0.1 && d < 12) {
            const push = (12 - d) * 1.8 * dt;
            const a = angleTo(o.x, o.y, s.x, s.y);
            s.x = clamp(s.x + Math.cos(a) * push, 40, WORLD_W - 40);
            s.y = clamp(s.y + Math.sin(a) * push, 40, WORLD_H - 40);
          }
        }
      }

      if (this.isLaneMode()) {
        s.y = this.clampWorldY(s.y, 50);
      }

      // Track movement vs stationary aiming stability (v1.8.1)
      const movedDist = Math.hypot(s.x - prevX, s.y - prevY);
      const isMoving = movedDist > Math.max(0.15, 6 * dt);
      s.stationaryTime = isMoving ? 0 : Math.min(3.0, (s.stationaryTime || 0) + dt);

      // Combat Engagement (respects Ammo, Elevation, Bunker Range Bonus & Ballistics!)
      s.fireTimer -= dt; s.atTimer -= dt;
      if (sq.ammo <= 0) {
        this.setThought(s, '无弹', 1.5);
        if (s.team === BLUE) this.emitFactionRadio('soldier', sq.label, 'empty_ammo', '', 14);
        return; // Out of ammo — jammed!
      }
      if (s.team === BLUE && sq.ammo < 20) {
        this.speakSoldier(s, 'last_mag', { tone: 'alert', cooldown: 18 });
      }

      const foe = vehicle ? gunTarget : this.findNearestEnemySoldier(s.x, s.y, s.team, range);
      if (foe && this.hasLineOfSight(s.x, s.y, foe.x, foe.y)) {
        if (vehicle && s.slewing) return;
        if (s.type === 'manpads' && s.shot?.kind === 'sam' && this.elapsed - s.shot.at < .42) return;
        s.lastCombatTime = this.elapsed;
        if (!vehicle) s.facing = angleTo(s.x, s.y, foe.x, foe.y);
        const dFoe = dist(s.x, s.y, foe.x, foe.y);
        if (foe.spec.isTank && s.team === BLUE) {
          if (this.speakSoldier(s, 'tank_spotted', { tone: 'alert', cooldown: 22 })) {
            this.scheduleBuddyReply(s, 'tank_reply', { preferRole: 'at', tone: 'alert' });
          }
        }

        // Auto-grenade vs covered enemies
        if (!s.spec.armor && sq.grenadesLeft > 0 && s.grenadeTimer <= 0 && dFoe >= 40 && dFoe <= 155 && foe.coverProtected) {
          sq.grenadesLeft--; s.grenadeTimer = 7.5;
          s.task = { mode: 'throw', until: this.elapsed + .42 };
          this.setThought(s, '投雷!', 1.5);
          this.grenades.push({ team: s.team, sx: s.x, sy: s.y, tx: foe.x + rand(-10, 10), ty: foe.y + rand(-10, 10), t: 0, dur: 1.15 });
        }
        s.grenadeTimer = Math.max(0, s.grenadeTimer - dt);

        // Anti-armor rocket / ATGM (top-attack for Javelin) / Tank AP shell
        const fireAng = s.spec.role === 'vehicle' ? (s.turretAngle ?? s.facing) : s.facing;
        if (s.task?.mode === 'throw' && this.elapsed < s.task.until) return;
        if (s.spec.atDmg && foe.spec.armor && s.atTimer <= 0 && (!s.spec.isTank || s.fireTimer <= 0)) {
          s.atTimer = s.spec.atCooldown || 4.0;
          sq.ammo = Math.max(0, sq.ammo - (s.spec.isTank ? 9 : 4.5));
          // AP and HE share the tank's main gun. Infantry switch back to a sidearm after launch.
          s.fireTimer = Math.max(s.fireTimer, s.spec.isTank ? s.spec.fireRate : .55);
          const atAcc = this.getShotAccuracy(s, foe, true, isMoving);
          this.launchRound(s, foe, true, fireAng, !!s.spec.isTank, 28, atAcc);
          this.setThought(s, psychNow === 'panicked' ? '盲射!' : '反甲!', 1.4);
          if (s.team === RED) this.emitSoundRipple(s.x, s.y, 62, COLORS.rust);
          this.sfx.fire(s, true);
          return;
        }

        if (s.fireTimer <= 0) {
          const lowAmmoMult = sq.ammo < 20 ? 1.33 : 1.0; // -25% ROF when ammo < 20%
          const pronePen = s.suppression >= 65 ? 1.35 : 1.0;
          const panicRoF = psychNow === 'panicked' ? 0.86 : 1.0; // frantic blind-fire cadence
          s.fireTimer = (s.spec.fireRate || 0.85) * pronePen * lowAmmoMult * panicRoF * rand(0.85, 1.15);
          sq.ammo = Math.max(0, sq.ammo - (s.spec.ammoPerShot || 3.5) / Math.max(1, aliveCount));

          // Suppressive fire bonus (+30% suppression vs covered enemy)
          const isSuppressing = !!foe.coverProtected && (s.type === 'mg' || s.type === 'rifle' || s.spec.armor);
          const supOut = (s.spec.supDmg || 8) * (isSuppressing ? 1.3 : 1.0);
          if (psychNow === 'panicked') {
            this.setThought(s, '盲射!', 1.2);
          } else if (isSuppressing && !s.thought && (s.type === 'mg' || s.type === 'rifle')) {
            this.setThought(s, '压制', 1.4);
          }

          const acc = this.getShotAccuracy(s, foe, false, isMoving);
          const rangeDmgMult = this.getRangeDamageMult(s, dFoe, range, false);
          const blast = !!s.spec.heBlast && Math.random() < (s.spec.isTank ? .78 : .35);
          if (s.spec.isTank || s.type === 'bmp') {
            this.launchRound(s, foe, false, fireAng, blast, supOut, acc);
          } else {
            const kind = Arsenal.primary(s);
            const hit = acc >= 1.0 || Math.random() < acc;
            let tx = foe.x + rand(-3, 3), ty = foe.y + rand(-3, 3);
            if (!hit) {
              const missAng = fireAng + (Math.random() < 0.5 ? 1 : -1) * rand(0.08, 0.24);
              const missDist = Math.min(range * 1.15, dFoe + rand(-18, 28));
              tx = clamp(s.x + Math.cos(missAng) * missDist, 40, WORLD_W - 40);
              ty = this.clampWorldY(s.y + Math.sin(missAng) * missDist, 50);
            }
            s.shot = { kind, angle: fireAng, at: this.elapsed };
            const ffVictim = this.findFriendlyInLineOfFire(s, s.x, s.y, tx, ty, { isMiss: !hit, isBurst: kind === 'burst' });
            if (ffVictim) {
              this.tracers.push({
                sx: s.x, sy: s.y, kind, angle: fireAng, team: s.team, shooter: s.id, type: s.type,
                miss: false, friendlyFire: true,
                x1: s.x + Math.cos(fireAng) * (vehicle ? 14 : 7), y1: s.y + Math.sin(fireAng) * (vehicle ? 14 : 7),
                x2: ffVictim.x, y2: ffVictim.y,
                color: '#d97706', width: vehicle ? 2.0 : 1.4,
                t: kind === 'burst' ? .28 : .18, maxT: kind === 'burst' ? .28 : .18
              });
              this.applyDamage(ffVictim, s.spec.dmg * rangeDmgMult * 0.65, supOut * 0.65, !!s.spec.armor, s.x, s.y, false, s, {
                friendlyFire: true, kind: 'shoot'
              });
            } else {
              this.tracers.push({
                sx: s.x, sy: s.y, kind, angle: fireAng, team: s.team, shooter: s.id, type: s.type,
                miss: !hit,
                x1: s.x + Math.cos(fireAng) * (vehicle ? 14 : 7), y1: s.y + Math.sin(fireAng) * (vehicle ? 14 : 7),
                x2: tx, y2: ty,
                color: s.team === BLUE ? '#2b5f94' : '#b53328', width: vehicle ? 1.8 : 1,
                t: kind === 'burst' ? .28 : .16, maxT: kind === 'burst' ? .28 : .16
              });
              if (hit) {
                this.applyDamage(foe, s.spec.dmg * rangeDmgMult, supOut, !!s.spec.armor, s.x, s.y, false, s);
              } else {
                const coverSup = foe.coverProtected ? 0.55 : 1.0;
                foe.suppression = Math.min(100, (foe.suppression || 0) + supOut * 0.55 * coverSup);
                foe.underFireTimer = Math.max(foe.underFireTimer || 0, 1.0);
                this.adjustMorale(foe, foe.coverProtected ? -0.6 : -1.5);
                this.particles.push({ x: tx, y: ty, r: 1.5, maxR: 7, color: '#9c8f78', t: 0.22, maxT: 0.22, ring: false });
              }
            }
          }
          if (s.team === RED) this.emitSoundRipple(s.x, s.y, s.spec.armor ? 56 : 34, COLORS.red);
          this.sfx.fire(s, false, foe);
        }
      }
    }

    releaseRescue(w) {
      for (const m of this.soldiers) {
        if (m.rescueTargetId !== w.id) continue;
        m.rescuerMode = m.rescueTargetId = null;
        m.ropeTimer = 0;
      }
      w.rescueLeadId = null;
    }

    moveCasualty(w, x, y, mode) {
      if (mode !== 'stretcher') {
        const drops = w.bloodTrail ||= [];
        const last = drops[drops.length - 1];
        if (!last || dist(w.x, w.y, last.x, last.y) >= 8) {
          drops.push({ x: w.x, y: w.y, at: this.elapsed });
          if (drops.length > 16) drops.shift();
        }
      }
      w.pullMode = mode;
      w.pullAt = this.elapsed;
      w.x = clamp(x, 40, WORLD_W - 40);
      w.y = this.clampWorldY(y, 50);
    }

    tryRescueBehavior(s, sq, dt) {
      const isRetreatRescue = sq.order === 'retreat_rescue';
      if ((sq.order === 'move' || sq.order === 'attack') && s.spec.role !== 'medic') {
        s.rescueTargetId = null; s.rescuerMode = null;
        return false;
      }
      if (sq.routed || this.getSoldierPsychState(s, sq) === 'panicked') {
        s.rescueTargetId = null; s.rescuerMode = null;
        return false;
      }
      if (s.spec.role !== 'medic') {
        const maxRescuers = isRetreatRescue ? 2 : 1;
        const activeRescuers = this.getAliveSoldiers(sq).filter((m) => m !== s && m.rescueTargetId).length;
        if (!s.rescueTargetId && activeRescuers >= maxRescuers) return false;
      }

      const rescueRange = s.spec.role === 'medic' ? 300 : (isRetreatRescue ? 185 : 145);
      const hasNearMedic = (wx, wy) => this.soldiers.some((m) =>
        m.team === s.team && m.state === 'alive' && !m.embarked &&
        m.spec.role === 'medic' && dist(m.x, m.y, wx, wy) <= 140
      );
      let wounded = null, leader = null, bestD = rescueRange;
      for (const w of this.soldiers) {
        if (w.team !== s.team || (w.state !== 'wounded_light' && w.state !== 'wounded_critical')) continue;
        if (w.blast || w.embarked) continue;
        const d = dist(s.x, s.y, w.x, w.y);
        if (s.spec.role !== 'medic' && w.squadId !== sq.id) {
          if (isRetreatRescue || d > 120 || hasNearMedic(w.x, w.y)) continue;
        }
        if (d >= bestD && (w.id !== s.rescueTargetId || d >= rescueRange)) continue;
        const lead = w.rescueLeadId && this.soldiers.find(m => m.id === w.rescueLeadId &&
          m.rescueTargetId === w.id && m.state === 'alive' && !m.embarked && !m.blast);
        // A second medic can take the other handle. Only the lead moves the patient.
        if (lead && lead !== s && !(s.spec.role === 'medic' && lead.squadId === sq.id &&
            w.state === 'wounded_critical' && lead.rescuerMode !== 'rope')) continue;
        bestD = d; wounded = w; leader = lead;
        if (s.rescueTargetId === w.id) break;
      }
      if (!wounded) {
        s.rescueTargetId = null; s.rescuerMode = null;
        // Idle medics patch up nearby injured-but-alive infantry (+14 HP/s) to restore limping speed!
        if (s.spec.role === 'medic' && s.suppression < 65) {
          const hurt = this.soldiers.find((m) =>
            m !== s && m.team === s.team && m.state === 'alive' && !m.embarked &&
            !m.spec.armor && m.spec.role !== 'vehicle' && m.hp < m.maxHp * 0.85 &&
            dist(s.x, s.y, m.x, m.y) <= 75
          );
          if (hurt) {
            this.setThought(s, '包扎', 1.4);
            const dh = dist(s.x, s.y, hurt.x, hurt.y);
            if (dh > 24) {
              const a = angleTo(s.x, s.y, hurt.x, hurt.y);
              const mm = this.getSoldierMobilityFactor(s);
              s.x += Math.cos(a) * s.spec.speed * mm * dt;
              s.y += Math.sin(a) * s.spec.speed * mm * dt;
            } else {
              hurt.hp = Math.min(hurt.maxHp, hurt.hp + 14 * dt);
            }
            return true;
          }
        }
        return false;
      }

      const approach = (x, y, gap) => {
        const crawl = s.underFireTimer > 0 || wounded.underFireTimer > 0 || s.suppression > 25 ||
          (s.rescuerMode === 'crawl' && bestD < 64);
        s.rescuerMode = crawl ? 'crawl' : 'approach';
        this.setThought(s, crawl ? '匍匐救援' : '救援', 1.2);
        s.facing = angleTo(s.x, s.y, x, y);
        const step = Math.min(gap, s.spec.speed * (crawl ? 0.64 : 1.12) * this.getSoldierMobilityFactor(s) * dt);
        s.x += Math.cos(s.facing) * step;
        s.y += Math.sin(s.facing) * step;
      };
      if (leader && leader !== s) {
        s.rescueTargetId = wounded.id;
        const a = angleTo(leader.x, leader.y, wounded.x, wounded.y);
        const x = wounded.x + 17 * Math.cos(a), y = wounded.y + 17 * Math.sin(a);
        const gap = dist(s.x, s.y, x, y);
        if (gap > 5 || !['drag', 'stretcher'].includes(leader.rescuerMode)) {
          approach(x, y, gap);
        } else {
          s.rescuerMode = 'assist';
          s.facing = a + Math.PI;
          s.x = x; s.y = y;
          this.setThought(s, '抬担架', 1.4);
        }
        return true;
      }

      // Rope rescue: any teammate in cover within 110px pulls wounded buddy out of active fire!
      if (wounded.underFireTimer > 0 && s.coverProtected && bestD <= 110 && bestD > 20) {
        wounded.rescueLeadId = s.id;
        s.rescueTargetId = wounded.id; s.rescuerMode = 'rope';
        this.setThought(s, '抛绳救', 1.6);
        s.ropeTimer = 0.25; s.ropeTargetX = wounded.x; s.ropeTargetY = wounded.y;
        const a = angleTo(wounded.x, wounded.y, s.x, s.y);
        s.facing = a + Math.PI;
        wounded.pullAngle = a;
        this.moveCasualty(wounded, wounded.x + Math.cos(a) * 44 * dt, wounded.y + Math.sin(a) * 44 * dt, 'rope');
        if (dist(s.x, s.y, wounded.x, wounded.y) <= 22) {
          if (wounded.state === 'wounded_light') {
            wounded.state = 'alive'; wounded.hp = wounded.maxHp * 0.65;
            this.adjustMorale(wounded, 12);
            this.adjustMorale(s, 8);
            if (s.team === BLUE) { this.stats.ropeRescues++; this.stats.lightBandages++; this.emitFactionRadio('soldier', sq.label, 'rope', '（轻伤已归队）', 5); }
            this.floatingTexts.push({ x: wounded.x, y: wounded.y - 12, text: '绳救起立', color: COLORS.olive, t: 1.4 });
          } else {
            if (s.team === BLUE) { this.stats.ropeRescues++; this.emitFactionRadio('soldier', sq.label, 'rope', '（重伤待后送）', 5); }
            wounded.underFireTimer = 0;
          }
          this.releaseRescue(wounded);
        }
        return true;
      }

      // Light wound on-site bandage (4s) when calm, in cover, or medic (otherwise pull to safe dest!)
      if (wounded.state === 'wounded_light' && bestD <= 26 && (wounded.underFireTimer <= 0 || s.coverProtected || s.spec.role === 'medic')) {
        wounded.rescueLeadId = s.id;
        s.facing = angleTo(s.x, s.y, wounded.x, wounded.y);
        s.rescueTargetId = wounded.id; s.rescuerMode = 'bandage';
        this.setThought(s, '包扎', 1.5);
        wounded.healProg += dt * (s.spec.role === 'medic' ? 0.35 : 0.25);
        if (wounded.healProg >= 1) {
          wounded.state = 'alive'; wounded.hp = wounded.maxHp * 0.65; wounded.healProg = 0;
          this.adjustMorale(wounded, 12);
          this.adjustMorale(s, 8);
          this.releaseRescue(wounded);
          if (s.team === BLUE) { this.stats.lightBandages++; this.postTicker('🩹 轻伤包扎完成：伤员重返战斗（未扣票）'); }
        }
        return true;
      }

      // Universal squad buddy-aid & safe-zone dragging (v1.8.1: own squadmates always eligible; cross-squad within 120px if no medic within 140px)
      const nearMedic = hasNearMedic(wounded.x, wounded.y);
      const allowInfantryDrag = s.spec.role !== 'medic' && wounded.state === 'wounded_critical' && (isRetreatRescue || wounded.squadId === sq.id || (!nearMedic && bestD <= 120));
      const allowInfantryRunLight = s.spec.role !== 'medic' && wounded.state === 'wounded_light' && (isRetreatRescue || wounded.squadId === sq.id || (!nearMedic && bestD <= 120));

      if (s.spec.role === 'medic' || allowInfantryDrag || allowInfantryRunLight) {
        wounded.rescueLeadId = s.id;
        s.rescueTargetId = wounded.id;
        if (bestD > 19) {
          approach(wounded.x, wounded.y, bestD - 16);
          return true;
        }
        // Get onto the evacuation/safe-bunker side before taking hold, so the casualty never
        // snaps through a rescuer arriving from the wrong direction.
        const dest = this.findSafeRescueDest(s.team, wounded.x, wounded.y);
        const heading = angleTo(wounded.x, wounded.y, dest.x, dest.y);
        const gripX = wounded.x + Math.cos(heading) * 17, gripY = wounded.y + Math.sin(heading) * 17;
        const gap = dist(s.x, s.y, gripX, gripY);
        if (gap > 2 && dist(s.x, s.y, dest.x, dest.y) > 44) {
          approach(gripX, gripY, gap);
          return true;
        }
        const otherMedic = s.spec.role === 'medic' && sq.soldiers.some(m =>
          m !== s && m.state === 'alive' && !m.embarked && m.rescuerMode === 'assist' &&
          m.rescueTargetId === wounded.id && dist(m.x, m.y, wounded.x, wounded.y) < 24);
        s.rescuerMode = otherMedic ? 'stretcher' : 'drag';
        this.setThought(s, otherMedic ? '担架救' : '拖离伤员', 1.6);
        const speed = otherMedic ? 36 : (s.spec.role === 'medic' ? 22 : 20);
        const dx = Math.cos(heading) * speed * dt, dy = Math.sin(heading) * speed * dt;
        s.x += dx;
        s.y += dy;
        s.facing = heading + Math.PI;
        wounded.pullAngle = heading;
        this.moveCasualty(wounded, wounded.x + dx, wounded.y + dy, s.rescuerMode);
        wounded.bleedTimer = Math.min(48, wounded.bleedTimer + dt * (s.spec.role === 'medic' ? 1.2 : 0.9));
        if (dist(s.x, s.y, dest.x, dest.y) <= 44) {
          wounded.state = 'alive'; wounded.hp = wounded.maxHp * 0.75;
          if (wounded.ticketEscrowed && this.isTicketMode()) {
            this.tickets[s.team] = Math.min(this.baseTickets, this.tickets[s.team] + 1);
            wounded.ticketEscrowed = false;
          }
          this.supply[s.team] = Math.min(this.getMaxSupply(), this.supply[s.team] + 15);
          this.adjustMorale(wounded, 14);
          this.adjustMorale(s, 10);
          this.releaseRescue(wounded);
          if (s.team === BLUE) {
            this.stats.evacs++;
            this.emitFactionRadio('soldier', sq.label, 'evac', `（${dest.label}·+1票/+15补给）`, 4);
          }
          this.floatingTexts.push({ x: dest.x, y: dest.y - 16, text: '+1票 +15补给', color: COLORS.olive, t: 1.6 });
          this.sfx.play('pencil');
        }
        return true;
      }
      s.rescueTargetId = s.rescuerMode = null;
      return false;
    }

    applyDamage(target, dmg, supDmg, heavy, attackerX = null, attackerY = null, topAttack = false, attacker = null, blast = null) {
      if (target.state === 'dead' || target.embarked) return;
      let mult = 1.0;
      let inFort = false;

      let supMult = 1.0;
      if (target.spec.armor) {
        const hitAngle = attackerX !== null ? angleTo(target.x, target.y, attackerX, attackerY) : target.facing;
        const isFront = angleDiff(target.facing, hitAngle) <= 1.05; // ~±60° frontal armor arc
        const tsq = this.squads.find((o) => o.id === target.squadId);
        if (target.spec.armorTier === 2) {
          if (!heavy) {
            mult = isFront ? 0.04 : 0.10;
            if (isFront && (target.armorMsgCd || 0) <= 0) {
              target.armorMsgCd = 2.4;
              this.floatingTexts.push({ x: target.x, y: target.y - 18, text: '跳弹', color: COLORS.inkSoft, t: 0.9 });
            }
          } else if (topAttack) {
            mult = 1.40;
            if ((target.armorMsgCd || 0) <= 0) {
              target.armorMsgCd = 1.6;
              this.floatingTexts.push({ x: target.x, y: target.y - 20, text: '!攻顶', color: COLORS.red, t: 1.1 });
            }
          } else if (isFront) {
            mult = 0.55;
            if ((target.armorMsgCd || 0) <= 0) {
              target.armorMsgCd = 1.8;
              this.floatingTexts.push({ x: target.x, y: target.y - 18, text: '正面硬抗', color: COLORS.inkSoft, t: 1.0 });
            }
          } else {
            mult = 1.55;
            target.flankedTimer = 1.8;
            if ((target.armorMsgCd || 0) <= 0) {
              target.armorMsgCd = 1.6;
              this.floatingTexts.push({ x: target.x, y: target.y - 20, text: '!侧甲', color: COLORS.red, t: 1.2 });
            }
            if (target.team === BLUE && tsq) this.emitFactionRadio('soldier', tsq.label, 'armor_flank', '', 12);
          }
        } else {
          if (!heavy) mult = isFront ? 0.24 : 0.38;
          else if (topAttack) mult = 1.35;
          else if (isFront) mult = 0.85;
          else {
            mult = 1.35;
            target.flankedTimer = 1.6;
            if ((target.armorMsgCd || 0) <= 0) {
              target.armorMsgCd = 1.8;
              this.floatingTexts.push({ x: target.x, y: target.y - 18, text: '!侧甲', color: COLORS.red, t: 1.1 });
            }
            if (target.team === BLUE && tsq) this.emitFactionRadio('soldier', tsq.label, 'armor_flank', '', 12);
          }
        }
      } else {
        // Directional cover arc check for infantry (v1.5.4 bunkers & linked trenches)
        const garBunker = this.getSoldierBunker(target);
        inFort = target.garrisoned || !!garBunker ||
          (target.coverProtected && ['bunker', 'building', 'foxhole', 'foxhole_r'].includes(target.coverType));
        if (garBunker) {
          mult = heavy ? (topAttack ? 0.85 : 0.70) : (garBunker.state === 'damaged' ? 0.45 : 0.28);
          supMult = 0.45;
        } else if (target.coverType) {
          const hitAngle = attackerX !== null ? angleTo(target.x, target.y, attackerX, attackerY) : target.coverAngle;
          const inArc = target.coverArc >= Math.PI - 0.1 || angleDiff(target.coverAngle, hitAngle) <= target.coverArc;
          if (inArc) {
            if (target.coverType === 'bunker') {
              const b = this.map.buildings.find((it) => it.occupants.includes(target.squadId));
              mult = heavy ? (topAttack ? 0.85 : 0.70) : ((b && b.state === 'damaged') ? 0.45 : 0.28);
              supMult = 0.45;
            } else if (target.coverType === 'building') {
              const b = this.map.buildings.find((it) => it.occupants.includes(target.squadId));
              mult = (b && b.state === 'damaged') ? 0.52 : 0.36;
            } else if (target.coverType === 'foxhole_r') {
              mult = heavy ? (topAttack ? 0.95 : 0.72) : 0.40;
              supMult = 0.70;
            } else if (target.coverType === 'foxhole') {
              mult = heavy ? (topAttack ? 0.98 : 0.78) : 0.46;
              supMult = 0.78;
            } else if (target.coverType === 'wall' || target.coverType === 'rubble') mult = 0.48;
            else if (target.coverType === 'fallen_tree' || target.coverType === 'crater' || target.coverType === 'vehicle') mult = 0.60;
            else mult = 0.68;
          } else {
            target.flankedTimer = 1.8;
            if (target.team === BLUE) {
              const tsq = this.squads.find((o) => o.id === target.squadId);
              if (tsq) this.emitFactionRadio('soldier', tsq.label, 'flanked', '', 12);
            }
          }
        }
        if (heavy && !garBunker && target.coverType !== 'bunker' && target.coverType !== 'foxhole' && target.coverType !== 'foxhole_r') {
          mult = Math.max(mult, 0.72);
        }
      }

      const assaultOp = this.coordinatedOps?.[target.team];
      if (assaultOp && assaultOp.phase === 'assaulting' && assaultOp.squadIds.includes(target.squadId)) {
        supMult *= 0.75;
      }

      const applied = dmg * mult;
      const isFriendlyHit = !!(attacker && attacker.team === target.team) || !!blast?.friendlyFire;
      const prevSup = target.suppression;
      target.hp -= applied;
      target.suppression = Math.min(100, target.suppression + supDmg * mult * supMult);
      target.underFireTimer = 1.6;
      target.flashTimer = 0.14;
      if (applied > 0) {
        target.hitAt = this.elapsed;
        target.hitAngle = attackerX == null ? target.facing + Math.PI : angleTo(attackerX, attackerY, target.x, target.y);
      }
      target.lastCombatTime = this.elapsed;

      if (isFriendlyHit) {
        this.stats.friendlyFireHits = (this.stats.friendlyFireHits || 0) + 1;
        if (attacker && attacker.state === 'alive' && attacker !== target) {
          this.adjustMorale(attacker, -3);
        }
        this.adjustMorale(target, -5);
        if (target.team === BLUE && (target.ffMsgCd || 0) <= 0) {
          target.ffMsgCd = 1.6;
          this.floatingTexts.push({
            x: target.x, y: target.y - 16,
            text: blast?.kind === 'ram' ? '⚠ 友军碾伤' : '⚠ 友军误伤',
            color: COLORS.amber, t: 1.2
          });
          this.speakSoldier(target, 'friendly_fire', { tone: 'alert', dur: 3.2, cooldown: 8 });
          if ((this._ffRadioCd || 0) <= 0) {
            this._ffRadioCd = 8;
            this.postTicker(
              blast?.kind === 'ram' ? '⚠ 友军载具撞伤己方步兵，注意行进路线！' : '⚠ 友军交叉火力误伤，注意射界！',
              'event', '友伤', true
            );
          }
        }
      }

      if (!target.spec.armor && target.state === 'alive' && prevSup < 80 && target.suppression >= 80) {
        this.speakSoldier(target, 'panic_suppressed', { tone: 'alert', dur: 3.4, cooldown: 11 });
      }

      const finishInfantryDead = () => {
        target.state = 'dead';
        target.bleedTimer = 0;
        target.deathAt = this.elapsed;
        target.rescuerMode = target.rescueTargetId = null;
        target.ropeTimer = 0;
        if (target.rescueLeadId) this.releaseRescue(target);
        if (!target.ticketEscrowed && this.isTicketMode()) {
          this.tickets[target.team] = Math.max(0, this.tickets[target.team] - 1);
        }
        target.ticketEscrowed = false;
        this.applyWitnessMoraleShock(target, blast ? 'blast_dead' : 'dead');
        if (isFriendlyHit) {
          this.stats.friendlyFireKills = (this.stats.friendlyFireKills || 0) + 1;
          if (attacker && attacker.state === 'alive' && attacker !== target) this.adjustMorale(attacker, -5);
          if (target.team === BLUE) this.stats.losses++;
        } else {
          if (target.team === BLUE) this.stats.losses++; else this.stats.kills++;
        }
        const mate = this.soldiers.find((o) => o !== target && o.squadId === target.squadId && o.state === 'alive' && !o.embarked);
        if (mate) this.speakSoldier(mate, 'buddy_down', { tone: 'pain', dur: 3.8, vars: { name: target.name || '兄弟' }, cooldown: 7 });
        if (!isFriendlyHit && attacker && attacker.state === 'alive') {
          this.adjustMorale(attacker, 5);
          if (attacker.team === BLUE && Math.random() < 0.28) {
            this.speakSoldier(attacker, 'kill_infantry', { tone: 'cheer', dur: 3.0, cooldown: 9 });
          }
        }
      };

      let blastKillChance = 0;
      if (blast && target.spec.role !== 'vehicle') {
        const prox = clamp(blast.prox ?? 0, 0, 1);
        const dmgRatio = applied / Math.max(1, target.maxHp);
        if ((!inFort && dmgRatio >= 1.45 && prox >= 0.45) || dmgRatio >= 1.85) {
          blastKillChance = 1;
        } else {
          blastKillChance = clamp(0.16 + prox * 0.38 + Math.max(0, dmgRatio - 0.35) * 0.45, 0.12, 0.92);
          if (inFort) blastKillChance *= 0.55;
        }
      }

      if (target.hp <= 0) {
        if (target.spec.role !== 'vehicle' && target.state === 'alive') {
          target.downAt = this.elapsed;
          target.fallAngle = target.hitAngle;
          target.rescuerMode = target.rescueTargetId = null;
          target.ropeTimer = 0;
          if (blast && blastKillChance > 0 && (blastKillChance >= 1 || Math.random() < blastKillChance)) {
            finishInfantryDead();
          } else if (heavy) {
            target.state = 'wounded_critical';
            target.bleedTimer = 48; target.healProg = 0;
            this.applyWitnessMoraleShock(target, 'crit');
            if (this.isTicketMode()) { this.tickets[target.team] = Math.max(0, this.tickets[target.team] - 1); target.ticketEscrowed = true; }
            if (this.speakSoldier(target, 'wounded_crit', { tone: 'pain', dur: 4.0, cooldown: 5 })) {
              this.scheduleBuddyReply(target, 'buddy_rescue_reply', { preferRole: 'medic', tone: 'alert' });
            }
          } else if (Math.random() < 0.52) {
            target.state = 'wounded_light';
            target.bleedTimer = 42; target.healProg = 0;
            this.applyWitnessMoraleShock(target, 'light');
            if (this.speakSoldier(target, 'wounded_light', { tone: 'pain', dur: 3.5, cooldown: 6 })) {
              this.scheduleBuddyReply(target, 'buddy_rescue_reply', { preferRole: 'medic', tone: 'normal' });
            }
          } else {
            finishInfantryDead();
          }
          if (!isFriendlyHit) {
            const victimCmd = target.team === BLUE ? this.blueCommander : this.redCommander;
            victimCmd?.recordDanger(target.x, target.y, heavy ? 0.9 : 0.45);
          }
        } else if (target.spec.role !== 'vehicle' && blast && applied >= 15 &&
            (target.state === 'wounded_light' || target.state === 'wounded_critical')) {
          if (target.state === 'wounded_critical') {
            if (applied >= 45 || blastKillChance >= 0.70 || Math.random() < Math.min(0.95, blastKillChance + 0.25)) {
              finishInfantryDead();
            } else {
              target.bleedTimer = Math.max(4, target.bleedTimer - applied * 0.25);
            }
          } else {
            if (applied >= 55 && (blastKillChance >= 0.75 || Math.random() < blastKillChance)) {
              finishInfantryDead();
            } else if (applied >= 22) {
              if (target.rescueLeadId) this.releaseRescue(target);
              target.state = 'wounded_critical';
              target.bleedTimer = 48; target.healProg = 0;
              this.applyWitnessMoraleShock(target, 'crit');
              if (!target.ticketEscrowed && this.isTicketMode()) {
                this.tickets[target.team] = Math.max(0, this.tickets[target.team] - 1);
                target.ticketEscrowed = true;
              }
              if (this.speakSoldier(target, 'wounded_crit', { tone: 'pain', dur: 4.0, cooldown: 5 })) {
                this.scheduleBuddyReply(target, 'buddy_rescue_reply', { preferRole: 'medic', tone: 'alert' });
              }
            }
          }
        } else if (target.spec.role === 'vehicle') {
          target.state = 'dead'; target.deathAt = this.elapsed;
          const vehSq = this.squads.find((o) => o.id === target.squadId);
          if (vehSq && vehSq.passengerSquadId) this.disembarkSquad(vehSq, true);
          const ticketLoss = target.spec.isTank ? 8 : (target.spec.armor ? 6 : 3);
          if (this.isTicketMode()) this.tickets[target.team] = Math.max(0, this.tickets[target.team] - ticketLoss);
          if (isFriendlyHit) {
            this.stats.friendlyFireKills = (this.stats.friendlyFireKills || 0) + 1;
            if (attacker && attacker.state === 'alive' && attacker !== target) this.adjustMorale(attacker, -5);
            if (target.team === BLUE) this.stats.losses++;
          } else {
            if (attacker && attacker.state === 'alive') this.adjustMorale(attacker, target.spec.isTank ? 12 : 7);
            if (target.team === BLUE) this.stats.losses++;
            else {
              this.stats.kills++;
              if (target.spec.isTank) this.stats.tanksDestroyed++;
              if (attacker && attacker.team === BLUE && attacker.state === 'alive') {
                this.speakSoldier(attacker, 'kill_tank', { tone: 'cheer', dur: 3.8, cooldown: 4 });
              }
            }
            const victimCmd = target.team === BLUE ? this.blueCommander : this.redCommander;
            victimCmd?.recordDanger(target.x, target.y, target.spec.isTank ? 2.2 : 1.4);
          }
          this.explode(target.x, target.y, target.spec.isTank ? 66 : (target.spec.armor ? 50 : 40), target.spec.isTank ? 45 : (target.spec.armor ? 32 : 24), target.team === BLUE ? RED : BLUE);
        }
      }
    }

    launchBlast(s, x, y, force) {
      if (force < 30 || s.spec.role === 'vehicle' || s.garrisoned || s.blast) return;
      if (s.coverProtected && ['bunker', 'building', 'foxhole', 'foxhole_r'].includes(s.coverType)) return;
      const a = s.x === x && s.y === y ? s.id * 2.4 : angleTo(x, y, s.x, s.y);
      const strength = clamp(force / 140, 0, 1);
      const length = 8 + strength * 43;
      const dx = Math.cos(a), dy = Math.sin(a);
      let tx = s.x, ty = s.y;
      // Stop short of solid obstacles, independent of smoke or visibility.
      for (let n = 2; n <= length; n += 2) {
        const px = s.x + n * dx, py = s.y + n * dy;
        if (px < 40 || px > WORLD_W - 40 || py !== this.clampWorldY(py, 50) ||
            this.map.buildings.some(b => b.state !== 'rubble' && px >= b.x - 2 && px <= b.x + b.w + 2 &&
              py >= b.y - 2 && py <= b.y + b.h + 2) ||
            this.map.walls.some(w => segPointClosest(px, py, w.x1, w.y1, w.x2, w.y2).d <= 3)) break;
        tx = px; ty = py;
      }
      s.blast = { at: this.elapsed, x: s.x, y: s.y, tx, ty, duration: .34 + .36 * strength, height: 13 + 32 * strength };
      s.fallAngle = a;
      s.rescueTargetId = s.rescuerMode = null;
      s.ropeTimer = 0;
      if (s.rescueLeadId) this.releaseRescue(s);
    }

    advanceBlast(s) {
      const b = s.blast;
      const t = clamp((this.elapsed - b.at) / b.duration, 0, 1);
      s.x = lerp(b.x, b.tx, t);
      s.y = lerp(b.y, b.ty, t);
      if (t >= 1) {
        s.landedAt = b.at + b.duration;
        s.blast = null;
      }
    }

    explode(x, y, radius, dmg, attackerTeam, topAttack = false) {
      this.craters.push({ x, y, r: radius * rand(0.28, 0.42), at: this.elapsed });
      if (this.craters.length > 65) this.craters.shift();
      this.particles.push({ x, y, r: 4, maxR: radius * 0.9, color: COLORS.rust, t: 0.45, maxT: 0.45, ring: false });
      this.particles.push({ x, y, r: 6, maxR: radius * 1.15, color: COLORS.ink, t: 0.52, maxT: 0.52, ring: true });
      this.emitSoundRipple(x, y, 78, COLORS.rust);
      this.sfx.play(radius >= 75 ? 'bomb' : radius >= 50 ? 'shell' : 'grenade', { x, y, team: attackerTeam });

      if (radius >= 45 && dmg >= 40) {
        if (!this.recentExplosions) this.recentExplosions = [];
        this.recentExplosions.push({ x, y, t: 5.0, team: attackerTeam });
        if (this.recentExplosions.length > 24) this.recentExplosions.shift();
        const targetCmd = attackerTeam === BLUE ? this.redCommander : this.blueCommander;
        targetCmd?.recordDanger(x, y, clamp(dmg / 90, 0.5, 2.0));
      }

      for (const tr of this.map.trees) {
        if (!tr.fallen && dist(tr.x, tr.y, x, y) <= radius + 12) {
          tr.fallen = true; tr.fallAngle = angleTo(x, y, tr.x, tr.y);
        }
      }

      // Bomb trenches / foxholes (v1.5.4)
      for (let i = this.foxholes.length - 1; i >= 0; i--) {
        const fh = this.foxholes[i];
        if (dist(fh.x, fh.y, x, y) <= radius + 22) {
          if (fh.hp === undefined) fh.hp = fh.reinforced ? 240 : 160;
          fh.hp -= dmg * 1.1;
          if (fh.hp <= 0) {
            this.foxholes.splice(i, 1);
            this.postTicker('一段战壕被炮火摧毁！', 'event', '工事');
          }
        }
      }

      // 3-stage building & bunker destruction: intact -> damaged -> rubble
      for (const b of this.map.buildings) {
        if (b.state === 'rubble') continue;
        if (dist(b.x + b.w / 2, b.y + b.h / 2, x, y) <= radius + 34) {
          b.hp = Math.max(0, b.hp - dmg * (topAttack ? 1.75 : 1.65));
          b.lastHitTime = this.elapsed;
          if (b.hp <= 0) {
            b.state = 'rubble';
            this.postTicker(`「${b.label}」坍塌化为瓦砾堆（不再挡视野，仍可作掩体）`, 'event', '工事');
            for (const sqId of b.occupants) {
              const sq = this.squads.find((s) => s.id === sqId);
              if (sq) {
                sq.garrisonBuildingId = null;
                sq.order = 'hold';
                sq.soldiers.forEach((sol) => {
                  sol.garrisoned = false;
                  if (sol.state === 'alive') {
                    sol.hp = Math.max(12, sol.hp - sol.maxHp * 0.35);
                    sol.suppression = Math.max(sol.suppression, 70);
                  }
                });
              }
            }
            b.occupants = [];
          } else if (b.hp <= b.maxHp * 0.5) {
            b.state = 'damaged';
          }
        }
      }
      let nearMissTriggered = false;
      let visibleBlastKia = 0;
      const showAllFog = this.cmdViewMode !== 'off' && this.spectateNoFog;
      for (const s of this.soldiers) {
        if (s.state === 'dead' || s.embarked) continue;
        const d = dist(s.x, s.y, x, y);
        if (d <= radius) {
          const isFf = s.team === attackerTeam;
          const ff = isFf ? 0.38 : 1;
          const prox = clamp(1 - d / Math.max(1, radius), 0, 1);
          const blastForce = dmg * ff * prox;
          const wasSpotted = s.spec.role !== 'vehicle' && (s.team === BLUE || showAllFog || this.isSoldierSpottedByTeam(s, BLUE));
          this.applyDamage(s, dmg * (1 - (d / radius) * 0.55) * ff, 34, true, x, y, topAttack, null, { prox, force: blastForce, friendlyFire: isFf, kind: 'blast' });
          if (s.state === 'alive') this.adjustMorale(s, -clamp(8 + prox * 12, 6, 20));
          if (s.spec.role !== 'vehicle' && s.state === 'dead' && wasSpotted) visibleBlastKia++;
          this.launchBlast(s, x, y, blastForce);
        } else if (s.state === 'alive' && !s.spec.armor && d <= radius + 85) {
          this.adjustMorale(s, -(s.coverProtected ? 4 : 8));
          s.suppression = Math.min(100, (s.suppression || 0) + (s.coverProtected ? 10 : 18));
          if (!nearMissTriggered && radius >= 40) {
            if (this.speakSoldier(s, 'near_miss', { tone: 'alert', dur: 3.4, cooldown: 10 })) {
              nearMissTriggered = true;
              this.scheduleBuddyReply(s, 'near_miss_reply', { tone: 'normal' });
            }
          }
        }
      }
      if (visibleBlastKia > 0) {
        this.floatingTexts.push({
          x, y: y - 16,
          text: visibleBlastKia > 1 ? `直击阵亡 ×${visibleBlastKia}` : '直击阵亡',
          color: COLORS.red,
          t: 1.35
        });
      }
    }

    updateGrenades(dt) {
      for (let i = this.grenades.length - 1; i >= 0; i--) {
        const g = this.grenades[i];
        g.t += dt;
        if (g.t >= g.dur) { this.explode(g.tx, g.ty, 49, 62, g.team, true); this.grenades.splice(i, 1); }
      }
    }
    updateArtillery(dt) {
      for (let i = this.artillery.length - 1; i >= 0; i--) {
        const ar = this.artillery[i];
        ar.fuse -= dt;
        if (!ar.whistled && ar.fuse > 0 && ar.fuse <= 0.65) {
          ar.whistled = true;
          this.sfx.play('whistle', ar.team === BLUE ? ar : null);
        }
        if (ar.fuse <= 0) { this.explode(ar.x, ar.y, ar.radius, ar.dmg, ar.team, !!ar.topAttack); this.artillery.splice(i, 1); }
      }
    }
    spawnSmoke(x, y, radius, dur) { this.smokes.push({ x, y, radius, t: dur, maxT: dur }); }
    smokeCore(sm) {
      // The outside clears first, while the dense centre still blocks ground fire.
      return sm.radius * clamp(4 * sm.t / sm.maxT, 0, 1);
    }
    updateSmokes(dt) { for (let i = this.smokes.length - 1; i >= 0; i--) { this.smokes[i].t -= dt; if (this.smokes[i].t <= 0) this.smokes.splice(i, 1); } }
    updateEffects(dt) {
      for (const arr of [this.tracers, this.particles, this.soundRipples, this.floatingTexts, this.moveMarkers]) {
        for (let i = arr.length - 1; i >= 0; i--) {
          arr[i].t -= dt;
          if (arr === this.floatingTexts) arr[i].y -= 13 * dt;
          if (arr[i].t <= 0) arr.splice(i, 1);
        }
      }
    }

    recomputeFrontline() {
      const cw = WORLD_W / GRID_COLS, ch = WORLD_H / GRID_ROWS;
      const hqB = this.map.hqs.blue;
      const hqR = this.map.hqs.red;
      const hqRad = WORLD_W * 0.42;
      this.influenceGrid.fill(0);
      for (let gy = 0; gy < GRID_ROWS; gy++) {
        for (let gx = 0; gx < GRID_COLS; gx++) {
          const px = (gx + 0.5) * cw, py = (gy + 0.5) * ch;
          let val = Math.max(0, 1 - dist(px, py, hqB.x, hqB.y) / hqRad) * 1.6 - Math.max(0, 1 - dist(px, py, hqR.x, hqR.y) / hqRad) * 1.6;
          for (const sec of this.map.sectors) val += (sec.capture / 100) * Math.max(0, 1 - dist(px, py, sec.x, sec.y) / 360) * 2.2;
          for (const sq of this.squads) {
            if (sq.dead) continue;
            const c = this.getSquadCenter(sq);
            val += (sq.team === BLUE ? 1 : -1) * Math.max(0, 1 - dist(px, py, c.x, c.y) / 310) * (sq.spec.armor ? 1.8 : 1.1);
          }
          this.influenceGrid[gy * GRID_COLS + gx] = val;
        }
      }
      const segs = [];
      for (let gy = 0; gy < GRID_ROWS - 1; gy++) {
        for (let gx = 0; gx < GRID_COLS - 1; gx++) {
          const v0 = this.influenceGrid[gy * GRID_COLS + gx], v1 = this.influenceGrid[gy * GRID_COLS + gx + 1];
          const v2 = this.influenceGrid[(gy + 1) * GRID_COLS + gx + 1], v3 = this.influenceGrid[(gy + 1) * GRID_COLS + gx];
          const x0 = (gx + 0.5) * cw, y0 = (gy + 0.5) * ch, x1 = x0 + cw, y1 = y0 + ch;
          const pts = [];
          const interp = (ax, ay, av, bx, by, bv) => { if ((av >= 0 && bv < 0) || (av < 0 && bv >= 0)) { const t = av / (av - bv); pts.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t }); } };
          interp(x0, y0, v0, x1, y0, v1); interp(x1, y0, v1, x1, y1, v2); interp(x1, y1, v2, x0, y1, v3); interp(x0, y1, v3, x0, y0, v0);
          if (pts.length === 2) segs.push([pts[0], pts[1]]);
          else if (pts.length === 4) { segs.push([pts[0], pts[1]]); segs.push([pts[2], pts[3]]); }
        }
      }
      this.frontlineSegments = segs;
    }

    finishGame(victory, message) {
      this.gameOver = true; this.running = false;
      this.sfx.stop();
      const preset = this.getMapPreset();
      document.getElementById('result-stamp').textContent = victory ? '战役胜利' : '防线失守';
      document.getElementById('result-title').textContent = victory ? '作战成功' : '作战失败';
      document.getElementById('result-sub').textContent = `${message}（${preset.name}·${this.map.themeName || ''}·种子 ${this.mapSeed}）`;
      document.getElementById('result-stats').innerHTML = `
        <div class="stat-box"><span>歼灭 / 阵亡</span><strong>${this.stats.kills}/${this.stats.losses}</strong></div>
        <div class="stat-box"><span>空投抢夺 (我/敌)</span><strong>${this.stats.airdropsCaptured || 0}/${this.stats.enemyAirdropsCaptured || 0}</strong></div>
        <div class="stat-box"><span>摧毁坦克 / 拦截FPV</span><strong>${this.stats.tanksDestroyed || 0}/${this.stats.fpvsIntercepted || 0}</strong></div>
        <div class="stat-box"><span>重伤后送保票</span><strong>${this.stats.evacs}</strong></div>
        <div class="stat-box"><span>毁敌补给车 / IED引爆</span><strong>${this.stats.trucksDestroyed}/${this.stats.iedsTriggered}</strong></div>
        <div class="stat-box"><span>空袭支援 / 散兵坑</span><strong>${this.stats.airStrikesCalled || 0}/${this.stats.foxholesDug}</strong></div>
        <div class="stat-box"><span>误伤 (击中/阵亡)</span><strong>${this.stats.friendlyFireHits || 0}/${this.stats.friendlyFireKills || 0}</strong></div>
        <div class="stat-box"><span>载具冲撞</span><strong>${this.stats.ramHits || 0}</strong></div>`;
      document.getElementById('result-modal').classList.remove('hidden');
    }

    // --- Cartographic Rendering ---
    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.imageSmoothingEnabled = !this.pixel;
      ctx.fillStyle = this.pixel ? '#19283d' : '#233930';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.fillStyle = 'rgba(210,230,205,.055)';
      for (let x = 0; x < this.viewW; x += 32) ctx.fillRect(x, 0, 1, this.viewH);
      for (let y = 0; y < this.viewH; y += 32) ctx.fillRect(0, y, this.viewW, 1);

      ctx.translate(this.viewW / 2, this.viewH / 2);
      ctx.scale(this.cam.zoom, this.cam.zoom);
      ctx.translate(-this.cam.x, -this.cam.y);

      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(8, 10, WORLD_W, WORLD_H);
      if (this.pixel) {
        this.pixel.ground(ctx, this, WORLD_W, WORLD_H);
      } else {
        ctx.fillStyle = this.paperPattern || COLORS.paper;
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, WORLD_W, WORLD_H);
      ctx.clip();

      this.drawTerritoryWash(ctx);
      if (!this.pixel) this.drawTopoLayer(ctx);
      this.drawSupplyRoads(ctx);
      this.drawFrontline(ctx);
      this.drawSectors(ctx);
      this.drawTunnels(ctx);
      this.drawIEDs(ctx);
      this.drawCraters(ctx);
      if (!this.pixel) this.drawWalls(ctx);
      this.drawFoxholes(ctx);
      if (this.pixel) {
        ctx.save();
        this.pixel.scenery(ctx, this);
        ctx.restore();
      } else {
        this.drawTrees(ctx);
        this.drawBuildings(ctx);
      }
      this.drawSupplyTrucks(ctx);
      this.drawFogOfWar(ctx);
      this.drawSectorLabels(ctx);
      this.drawAirdrops(ctx);
      this.drawGhostsAndRipples(ctx);
      this.drawSelectedRings(ctx);
      if (this.pixel) this.pixel.layoutPlates(this);
      this.drawSoldiers(ctx);
      if (!this.pixel) this.drawSquadNatoOverlays(ctx);
      this.drawReconDrones(ctx);
      this.drawFpvDrones(ctx);
      this.drawAirStrikes(ctx);
      this.drawAaMissiles(ctx);
      for (const r of this.rounds) {
        if (!this.visibleShot(r)) continue;
        if (this.pixel) this.pixel.projectile(ctx, r, this.cam.zoom);
        else {
          const t = r.t / r.dur, a = Math.max(0, t - .22);
          ctx.save();
          ctx.strokeStyle = r.kind === 'javelin' ? COLORS.blue : COLORS.rust;
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(lerp(r.sx, r.tx, a), lerp(r.sy, r.ty, a));
          ctx.lineTo(lerp(r.sx, r.tx, t), lerp(r.sy, r.ty, t)); ctx.stroke(); ctx.restore();
        }
      }
      this.drawCombatObjects(ctx);
      this.drawEffects(ctx);
      if (this.pixel) this.drawSquadNatoOverlays(ctx);
      this.drawCoordinatedOps(ctx);
      this.drawCommanderPlans(ctx);
      this.drawTrenchDraft(ctx);
      this.drawFlankDraft(ctx);
      this.drawAirDraft(ctx);

      ctx.restore();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }

    drawTerritoryWash(ctx) {
      const cw = WORLD_W / GRID_COLS, ch = WORLD_H / GRID_ROWS;
      for (let gy = 0; gy < GRID_ROWS; gy++) {
        for (let gx = 0; gx < GRID_COLS; gx++) {
          const v = this.influenceGrid[gy * GRID_COLS + gx];
          if (Math.abs(v) < 0.25) continue;
          const a = clamp(Math.abs(v) * 0.043, 0.02, 0.108);
          ctx.fillStyle = v > 0 ? `rgba(30,90,150,${a})` : `rgba(181,51,40,${a})`;
          ctx.fillRect(gx * cw, gy * ch, cw + 1, ch + 1);
        }
      }
    }

    drawTopoLayer(ctx) {
      if (this.map.isLane) {
        const margin = this.map.corridorMargin || 46;
        const bands = [[0, margin], [WORLD_H - margin, WORLD_H]];
        ctx.save();
        for (const [y0, y1] of bands) {
          ctx.fillStyle = 'rgba(72, 60, 44, 0.14)';
          ctx.fillRect(0, y0, WORLD_W, y1 - y0);
          ctx.strokeStyle = 'rgba(72, 60, 44, 0.22)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (let x = -y1; x < WORLD_W + y1; x += 22) {
            ctx.moveTo(x, y0);
            ctx.lineTo(x + (y1 - y0), y1);
          }
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(35, 32, 27, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, margin); ctx.lineTo(WORLD_W, margin);
        ctx.moveTo(0, WORLD_H - margin); ctx.lineTo(WORLD_W, WORLD_H - margin);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(110, 92, 65, 0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(0, margin + 4); ctx.lineTo(WORLD_W, margin + 4);
        ctx.moveTo(0, WORLD_H - margin - 4); ctx.lineTo(WORLD_W, WORLD_H - margin - 4);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(65, 53, 38, 0.55)';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        for (let x = 240; x < WORLD_W - 120; x += 420) {
          ctx.fillText('禁行边界 · 单线平地走廊', x, margin / 2 + 4);
          ctx.fillText('禁行边界 · 无绕后包抄', x, WORLD_H - margin / 2 + 4);
        }
        ctx.restore();
      }
      ctx.strokeStyle = COLORS.inkGrid; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 160; x < WORLD_W; x += 160) { ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H); }
      for (let y = 166; y < WORLD_H; y += 166) { ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); }
      ctx.stroke();

      ctx.fillStyle = 'rgba(72,61,45,0.52)'; ctx.font = 'bold 12px ui-monospace, monospace';
      const cols = Math.ceil(WORLD_W / 160);
      const rows = Math.ceil(WORLD_H / 166);
      for (let i = 0; i < cols; i++) ctx.fillText(String.fromCharCode(65 + i), i * 160 + 8, 16);
      for (let j = 0; j < rows; j++) ctx.fillText(String(j + 1), 8, j * 166 + 22);

      for (const h of this.map.hills) {
        ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot);
        for (let r = h.rings; r >= 1; r--) {
          const f = r / h.rings;
          ctx.strokeStyle = r === 1 ? COLORS.contourMajor : COLORS.contour;
          ctx.lineWidth = r === 1 ? 1.5 : 1.0;
          ctx.beginPath();
          for (let i = 0; i <= 28; i++) {
            const a = (i / 28) * Math.PI * 2;
            const wob = 1 + Math.sin(a * 3 + h.elev) * 0.08 + Math.cos(a * 2) * 0.05;
            const px = Math.cos(a) * h.rx * f * wob, py = Math.sin(a) * h.ry * f * wob;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath(); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(92,75,50,0.48)'; ctx.font = '10px ui-monospace, monospace';
        ctx.fillText(`${h.elev}m`, -12, 4);
        ctx.restore();
      }
    }

    drawSupplyRoads(ctx) {
      const nodeBlueConn = (id) => id === 'HQ_B' || (this.map.sectors.find((s) => s.id === id)?.connected.blue);
      const nodeBlueOwned = (id) => id === 'HQ_B' || (this.map.sectors.find((s) => s.id === id)?.owner === BLUE);
      for (const rd of this.map.roadEdges) {
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); rd.pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        if (!this.pixel) {
          ctx.strokeStyle = COLORS.roadEdge; ctx.lineWidth = rd.width + 3; ctx.stroke();
          ctx.strokeStyle = COLORS.road; ctx.lineWidth = rd.width; ctx.stroke();
        }

        // Highlight supply arterial status!
        const b1 = nodeBlueOwned(rd.from), b2 = nodeBlueOwned(rd.to);
        if (b1 && b2) {
          const connected = nodeBlueConn(rd.from) && nodeBlueConn(rd.to);
          ctx.strokeStyle = connected ? 'rgba(30, 90, 150, 0.7)' : `rgba(181, 51, 40, ${0.45 + 0.4 * Math.sin(this.elapsed * 8)})`;
          ctx.lineWidth = 3;
          ctx.setLineDash(connected ? [] : [8, 6]);
          ctx.stroke();
        } else {
          ctx.setLineDash([10, 12]);
          ctx.strokeStyle = 'rgba(110, 92, 65, 0.35)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }
      const laneSt = this.getLaneFrontlineState();
      for (const team of [BLUE, RED]) {
        const hq = this.map.hqs[team];
        const col = team === BLUE ? COLORS.blue : COLORS.red;
        ctx.save();
        if (laneSt && ((team === RED && laneSt.blueCanHitHq) || (team === BLUE && laneSt.redCanHitHq))) {
          const pulse = 0.55 + 0.35 * Math.sin(this.elapsed * 7);
          const prog = clamp((this.hqAssault?.[team] || 0) / 100, 0, 1);
          ctx.strokeStyle = team === RED ? `rgba(242, 182, 50, ${pulse})` : `rgba(181, 51, 40, ${pulse})`;
          ctx.lineWidth = 3;
          ctx.setLineDash([9, 5]);
          ctx.beginPath(); ctx.arc(hq.x, hq.y, 115, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          if (prog > 0.01) {
            ctx.strokeStyle = team === RED ? COLORS.blue : COLORS.red;
            ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(hq.x, hq.y, 119, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
          }
          ctx.fillStyle = team === RED ? COLORS.blue : COLORS.red;
          ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(team === RED ? `突破敌HQ ${Math.round(prog * 100)}%` : `HQ告急 ${Math.round(prog * 100)}%`, hq.x, hq.y - 32);
        }
        if (this.pixel) { ctx.restore(); continue; }
        ctx.fillStyle = team === BLUE ? 'rgba(30,90,150,0.12)' : 'rgba(181,51,40,0.12)';
        ctx.strokeStyle = col; ctx.lineWidth = 2;
        ctx.fillRect(hq.x - 28, hq.y - 22, 56, 44); ctx.strokeRect(hq.x - 28, hq.y - 22, 56, 44);
        ctx.fillStyle = col; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(team === BLUE ? '我方HQ' : '敌方HQ', hq.x, hq.y + 4);
        ctx.restore();
      }
    }

    drawFrontline(ctx) {
      if (this.frontlineSegments.length === 0) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(181, 51, 40, 0.65)';
      ctx.lineWidth = 2.6; ctx.setLineDash([10, 6]);
      ctx.beginPath();
      for (const [a, b] of this.frontlineSegments) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
      ctx.stroke(); ctx.restore();
    }

    drawSectors(ctx) {
      const laneSt = this.getLaneFrontlineState();
      this.map.sectors.forEach((sec, idx) => {
        const col = sec.owner === BLUE ? COLORS.blue : (sec.owner === RED ? COLORS.red : COLORS.inkSoft);
        const isActiveLane = laneSt ? (idx === laneSt.blueTargetIdx || idx === laneSt.redTargetIdx) : false;
        const isLockedLane = laneSt ? !isActiveLane : false;
        ctx.save();
        if (isLockedLane) ctx.globalAlpha = 0.68;
        ctx.strokeStyle = col; ctx.lineWidth = isActiveLane ? 2.6 : 2; ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(sec.x, sec.y, sec.radius, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        if (isActiveLane) {
          const pulse = 0.72 + 0.24 * Math.sin(this.elapsed * 3);
          ctx.fillStyle = 'rgba(243,183,49,.12)';
          ctx.fill();
          ctx.strokeStyle = `rgba(242, 182, 50, ${pulse})`;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(sec.x, sec.y, sec.radius + 9, 0, Math.PI * 2); ctx.stroke();
        }
        if (Math.abs(sec.capture) > 2) {
          ctx.strokeStyle = sec.capture > 0 ? COLORS.blue : COLORS.red; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(sec.x, sec.y, sec.radius + 4, -Math.PI / 2, -Math.PI / 2 + (Math.abs(sec.capture) / 100) * Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      });
    }

    // Keep public objectives readable above terrain and fog at every map scale.
    drawSectorLabels(ctx) {
      const lane = this.getLaneFrontlineState();
      const zoom = this.cam.zoom;
      for (const [index, sec] of this.map.sectors.entries()) {
        const target = lane?.blueTargetIdx === index;
        const offline = sec.owner === BLUE && !sec.connected.blue;
        const name = zoom < 0.48 ? sec.name[0] : sec.name;
        const tag = offline ? name + ' 断线' : name;
        ctx.save();
        ctx.translate(sec.x, sec.y - sec.radius);
        ctx.scale(1 / zoom, 1 / zoom);
        ctx.font = 'bold 12px sans-serif';
        const width = Math.ceil(ctx.measureText(tag).width) + 16;
        ctx.fillStyle = target ? '#ffcb66' : sec.owner === BLUE ? '#1a537f' : sec.owner === RED ? '#96382c' : '#35433a';
        ctx.strokeStyle = '#fcf6e0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-width / 2, -30, width, 22, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = target ? '#242f21' : '#fffdf3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, 0, -19);
        ctx.restore();
      }
    }

    drawTunnels(ctx) {
      if (this.tunnels.length === 0) return;
      ctx.save();
      for (const tn of this.tunnels) {
        const team = tn.team || BLUE;
        const isEnemy = team === RED;
        if (isEnemy && !(this.cmdViewMode !== 'off' && this.spectateNoFog) && !this.isWorldPointVisibleToBlue(tn.x, tn.y)) continue;
        const hq = this.map.hqs[team] || this.map.hqs.blue;
        ctx.strokeStyle = isEnemy ? 'rgba(181,51,40,0.48)' : 'rgba(122,82,34,0.55)';
        ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(hq.x, hq.y); ctx.quadraticCurveTo((hq.x + tn.x) / 2, (hq.y + tn.y) / 2 + (isEnemy ? -40 : 40), tn.x, tn.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = isEnemy ? '#7a251d' : '#5c3c19'; ctx.beginPath(); ctx.arc(tn.x, tn.y, 10, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = COLORS.paper; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = isEnemy ? COLORS.red : COLORS.rust; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(isEnemy ? '敌地道口' : '地道口/后送', tn.x, tn.y - 14);
      }
      ctx.restore();
    }

    drawIEDs(ctx) {
      for (const ied of this.ieds) {
        if (ied.team !== BLUE && !ied.detected) continue;
        ctx.save();
        ctx.translate(ied.x, ied.y);
        ctx.strokeStyle = COLORS.rust; ctx.lineWidth = 1.6;
        ctx.fillStyle = 'rgba(166, 94, 26, 0.25)';
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
        ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = COLORS.ink; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('✹', 0, 4);
        ctx.restore();
      }
    }

    drawCraters(ctx) {
      for (const c of this.craters) {
        if (this.pixel) { this.pixel.crater(ctx, c); continue; }
        ctx.save();
        ctx.fillStyle = 'rgba(72,58,42,0.24)'; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(42,34,24,0.34)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }
    }

    drawWalls(ctx) {
      ctx.save(); ctx.lineCap = 'square';
      ctx.strokeStyle = '#5c5346'; ctx.lineWidth = 5;
      for (const w of this.map.walls) { ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke(); }
      ctx.strokeStyle = '#dfd5be'; ctx.lineWidth = 1.4;
      for (const w of this.map.walls) { ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke(); }
      ctx.restore();
    }

    drawFoxholes(ctx) {
      // Linked double-ink trench lines between nearby same-owner trench nodes
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < this.foxholes.length; i++) {
        const a = this.foxholes[i];
        const ownA = a.owner || a.team || BLUE;
        for (let j = i + 1; j < this.foxholes.length; j++) {
          const b = this.foxholes[j];
          const ownB = b.owner || b.team || BLUE;
          if (ownA !== ownB) continue;
          if (dist(a.x, a.y, b.x, b.y) <= TRENCH_LINK_DIST) {
            ctx.strokeStyle = COLORS.trenchEarth;
            ctx.lineWidth = 10;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            ctx.strokeStyle = COLORS.trenchDark;
            ctx.lineWidth = 5;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            ctx.strokeStyle = 'rgba(242, 234, 215, 0.35)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }
      ctx.restore();
      for (const fh of this.foxholes) {
        const own = fh.owner || fh.team || BLUE;
        ctx.save();
        ctx.translate(fh.x, fh.y);
        ctx.rotate(fh.facing);
        ctx.strokeStyle = fh.reinforced ? COLORS.ink : COLORS.trenchDark;
        ctx.lineWidth = fh.reinforced ? 6.5 : 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 17, -1.38, 1.38);
        ctx.stroke();
        ctx.strokeStyle = COLORS.trenchEarth;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 20, -1.3, 1.3);
        ctx.stroke();
        ctx.fillStyle = own === BLUE ? COLORS.blue : COLORS.red;
        ctx.beginPath();
        ctx.arc(-6, 0, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawTrees(ctx) {
      for (const tr of this.map.trees) {
        ctx.save(); ctx.translate(tr.x, tr.y);
        if (tr.fallen) {
          ctx.rotate(tr.fallAngle);
          ctx.fillStyle = '#735a3d'; ctx.fillRect(-tr.r, -2.5, tr.r * 2.1, 5);
          ctx.strokeStyle = COLORS.ink; ctx.lineWidth = 0.8; ctx.strokeRect(-tr.r, -2.5, tr.r * 2.1, 5);
        } else {
          ctx.fillStyle = 'rgba(72,102,66,0.24)'; ctx.beginPath(); ctx.arc(2, 2, tr.r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(54,78,48,0.58)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, tr.r, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#3b4a33'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    drawBuildings(ctx) {
      for (const b of this.map.buildings) {
        ctx.save();
        if (b.state === 'rubble') {
          ctx.fillStyle = 'rgba(130,118,96,0.42)'; ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
          ctx.strokeStyle = 'rgba(65,56,44,0.65)'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
          ctx.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4); ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(65,56,44,0.55)';
          for (let i = 0; i < 6; i++) ctx.fillRect(b.x + 8 + ((i * 19) % (b.w - 14)), b.y + 8 + ((i * 13) % (b.h - 14)), 4, 3);
        } else if (b.kind === 'bunker_perm' || b.kind === 'bunker_field') {
          const isPerm = b.kind === 'bunker_perm';
          const cut = isPerm ? 7 : 5;
          const x = b.x, y = b.y, w = b.w, h = b.h;
          ctx.fillStyle = isPerm ? (b.state === 'damaged' ? '#a6a29a' : '#b7b3aa') : (b.state === 'damaged' ? '#bfa986' : '#cfb994');
          ctx.beginPath();
          ctx.moveTo(x + cut, y); ctx.lineTo(x + w - cut, y);
          ctx.lineTo(x + w, y + cut); ctx.lineTo(x + w, y + h - cut);
          ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x + cut, y + h);
          ctx.lineTo(x, y + h - cut); ctx.lineTo(x, y + cut);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = b.owner === BLUE ? COLORS.blue : (b.owner === RED ? COLORS.red : COLORS.ink);
          ctx.lineWidth = isPerm ? 3.2 : 2.6;
          ctx.stroke();
          // Firing slits
          ctx.strokeStyle = '#23201b'; ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(x + w * 0.25, y + 6); ctx.lineTo(x + w * 0.75, y + 6);
          ctx.moveTo(x + w * 0.25, y + h - 6); ctx.lineTo(x + w * 0.75, y + h - 6);
          ctx.stroke();
          // Label + garrison indicator dots + HP bar when damaged
          ctx.fillStyle = '#1f1d18'; ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(isPerm ? '碉堡' : '地堡', x + w / 2, y + h / 2 + 3);
          if (b.occupants.length > 0) {
            ctx.fillStyle = b.owner === RED ? COLORS.red : COLORS.blue;
            ctx.beginPath(); ctx.arc(x + w - 7, y + 7, 3.2, 0, Math.PI * 2); ctx.fill();
          }
          if (b.hp < b.maxHp) {
            const pct = clamp(b.hp / Math.max(1, b.maxHp), 0, 1);
            ctx.fillStyle = 'rgba(20,18,14,0.55)'; ctx.fillRect(x + 3, y - 6, w - 6, 3.5);
            ctx.fillStyle = pct < 0.35 ? COLORS.red : COLORS.amber; ctx.fillRect(x + 3, y - 6, (w - 6) * pct, 3.5);
          }
        } else {
          ctx.fillStyle = b.state === 'damaged' ? '#c9bc9f' : '#d4c9af';
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.strokeStyle = b.owner === BLUE ? COLORS.blue : (b.owner === RED ? COLORS.red : COLORS.ink);
          ctx.lineWidth = b.state === 'damaged' ? 1.8 : 2.2;
          ctx.strokeRect(b.x, b.y, b.w, b.h);
          ctx.strokeStyle = b.state === 'damaged' ? 'rgba(181,51,40,0.55)' : 'rgba(35,32,27,0.25)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          if (b.state === 'damaged') {
            ctx.moveTo(b.x + 6, b.y + 6); ctx.lineTo(b.x + b.w * 0.6, b.y + b.h * 0.55); ctx.lineTo(b.x + b.w - 6, b.y + 8);
          } else {
            ctx.moveTo(b.x + b.w * 0.5, b.y); ctx.lineTo(b.x + b.w * 0.5, b.y + b.h);
          }
          ctx.stroke();
          ctx.fillStyle = b.occupants.length > 0 ? (b.owner === RED ? COLORS.red : COLORS.blue) : 'rgba(35,32,27,0.65)';
          ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(b.state === 'damaged' ? `${b.label}!` : b.label, b.x + b.w / 2, b.y + b.h / 2 + 3);
        }
        ctx.restore();
      }
    }

    drawSupplyTrucks(ctx) {
      for (const tr of this.supplyTrucks) {
        if (tr.team === RED && !(this.cmdViewMode !== 'off' && this.spectateNoFog) && !this.isWorldPointVisibleToBlue(tr.x, tr.y)) continue;
        const col = tr.team === BLUE ? COLORS.blue : COLORS.red;
        ctx.save(); ctx.translate(tr.x, tr.y); ctx.rotate(tr.angle !== undefined ? tr.angle : angleTo(tr.x, tr.y, tr.waypoints?.[0]?.x ?? tr.destX, tr.waypoints?.[0]?.y ?? tr.destY));
        if (this.pixel) {
          this.pixel.truck(ctx, tr.team);
          if (tr.manual) { ctx.fillStyle = '#8dff80'; ctx.fillRect(-9, -4, 6, 8); }
          ctx.restore();
          continue;
        }
        ctx.fillStyle = COLORS.paper; ctx.strokeStyle = col; ctx.lineWidth = 1.6;
        ctx.fillRect(-8, -5, 16, 10); ctx.strokeRect(-8, -5, 16, 10);
        ctx.fillStyle = col; ctx.fillRect(3, -4, 4, 8);
        if (tr.manual) {
          ctx.fillStyle = '#3a6b48';
          ctx.fillRect(-6, -2.5, 7, 5);
        }
        ctx.restore();
      }
    }

    drawFogOfWar(ctx) {
      if (this.cmdViewMode !== 'off' && this.spectateNoFog) return;
      const cw = WORLD_W / VIS_COLS, ch = WORLD_H / VIS_ROWS;
      ctx.fillStyle = this.pixel ? '#18254865' : 'rgba(44, 60, 50, 0.24)';
      for (let gy = 0; gy < VIS_ROWS; gy++) {
        for (let gx = 0; gx < VIS_COLS; gx++) {
          if (this.visionGrid[gy * VIS_COLS + gx] === 0) {
            ctx.fillRect(gx * cw, gy * ch, cw + 0.6, ch + 0.6);
          }
        }
      }
    }

    drawSupplyCrates(ctx) {
      if (!this.supplyCrates || this.supplyCrates.length === 0) return;
      for (const c of this.supplyCrates) {
        if (c.team === RED && !this.isWorldPointVisibleToBlue(c.x, c.y)) continue;
        ctx.save();
        const isBlue = c.team === BLUE;
        ctx.strokeStyle = isBlue ? 'rgba(58, 107, 72, 0.48)' : 'rgba(181, 51, 40, 0.4)';
        ctx.fillStyle = isBlue ? 'rgba(58, 107, 72, 0.06)' : 'rgba(181, 51, 40, 0.05)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(25, 22, 18, 0.24)';
        ctx.fillRect(c.x - 8, c.y - 6, 18, 14);
        ctx.fillStyle = isBlue ? '#3a6b48' : '#8b3026';
        ctx.strokeStyle = '#f8f5ec'; ctx.lineWidth = 1.3;
        ctx.fillRect(c.x - 9, c.y - 7, 18, 14);
        ctx.strokeRect(c.x - 9, c.y - 7, 18, 14);
        ctx.fillStyle = '#f8f5ec';
        ctx.fillRect(c.x - 1.2, c.y - 4.5, 2.4, 9);
        ctx.fillRect(c.x - 4.5, c.y - 1.2, 9, 2.4);

        const lbl = `弹×${c.charges}`;
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(lbl).width + 8;
        ctx.fillStyle = isBlue ? 'rgba(26, 48, 36, 0.9)' : 'rgba(92, 24, 20, 0.9)';
        ctx.beginPath(); ctx.roundRect(c.x - tw / 2, c.y - 22, tw, 13, 3); ctx.fill();
        ctx.fillStyle = '#f8f5ec';
        ctx.fillText(lbl, c.x, c.y - 15.2);
        ctx.restore();
      }
    }

    drawAirdrops(ctx) {
      this.drawSupplyCrates(ctx);
      if (!this.airdrops || this.airdrops.length === 0) return;
      for (const d of this.airdrops) {
        const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 7 + d.id);
        ctx.save();

        // Pulsing gold capture / landing zone ring (always visible through fog as global radar objective)
        ctx.fillStyle = d.phase === 'falling'
          ? `rgba(242, 182, 50, ${0.08 + 0.06 * pulse})`
          : `rgba(242, 182, 50, ${0.12 + 0.08 * pulse})`;
        ctx.strokeStyle = '#d99812';
        ctx.lineWidth = d.phase === 'landed' ? 2.4 : 1.9;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);

        if (d.phase === 'falling') {
          const frac = clamp(d.fallTimer / Math.max(0.1, d.maxFall), 0, 1);
          const lift = 96 * frac;

          // Ground target crosshairs
          ctx.strokeStyle = 'rgba(184, 118, 0, 0.72)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(d.x - 14, d.y); ctx.lineTo(d.x + 14, d.y);
          ctx.moveTo(d.x, d.y - 14); ctx.lineTo(d.x, d.y + 14);
          ctx.stroke();

          // Shrinking/darkening ground shadow
          ctx.fillStyle = `rgba(35, 32, 27, ${0.16 + 0.24 * (1 - frac)})`;
          ctx.beginPath();
          ctx.ellipse(d.x, d.y + 2, 14 - 5 * frac, 7 - 2 * frac, 0, 0, Math.PI * 2);
          ctx.fill();

          // Descending parachute + shroud lines + hanging crate
          const cx = d.x + Math.sin(this.elapsed * 3.5 + d.id) * 6 * frac;
          const cy = d.y - lift;

          // Shroud lines
          ctx.strokeStyle = 'rgba(35, 32, 27, 0.65)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(cx - 16, cy - 22); ctx.lineTo(cx - 6, cy - 6);
          ctx.moveTo(cx + 16, cy - 22); ctx.lineTo(cx + 6, cy - 6);
          ctx.moveTo(cx, cy - 26); ctx.lineTo(cx, cy - 6);
          ctx.stroke();

          // Parachute canopy (cream & gold stripes)
          ctx.fillStyle = '#f8f5ec';
          ctx.strokeStyle = '#23201b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy - 22, 17, Math.PI, 0, false);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f2b632';
          ctx.beginPath();
          ctx.arc(cx, cy - 22, 17, Math.PI * 1.32, Math.PI * 1.68, false);
          ctx.lineTo(cx, cy - 22);
          ctx.closePath();
          ctx.fill();

          // Crate
          ctx.fillStyle = '#4f6d3a';
          ctx.strokeStyle = '#23201b';
          ctx.lineWidth = 1.6;
          ctx.fillRect(cx - 9, cy - 7, 18, 14);
          ctx.strokeRect(cx - 9, cy - 7, 18, 14);
          ctx.strokeStyle = '#f2b632';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - 9, cy); ctx.lineTo(cx + 9, cy);
          ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7);
          ctx.stroke();

          // Countdown badge
          const label = `空投 ${d.fallTimer.toFixed(1)}s`;
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const tw = ctx.measureText(label).width + 12;
          ctx.fillStyle = 'rgba(25, 40, 56, 0.9)';
          ctx.beginPath(); ctx.roundRect(d.x - tw / 2, d.y + 18, tw, 17, 3); ctx.fill();
          ctx.strokeStyle = '#f2b632'; ctx.lineWidth = 1.1; ctx.stroke();
          ctx.fillStyle = '#f8f5ec';
          ctx.fillText(label, d.x, d.y + 26.8);
        } else {
          // Capture progress arc
          if (Math.abs(d.capture) > 2) {
            ctx.strokeStyle = d.capture > 0 ? COLORS.blue : COLORS.red;
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.radius + 4, -Math.PI / 2, -Math.PI / 2 + (Math.abs(d.capture) / 100) * Math.PI * 2);
            ctx.stroke();
          }

          // Folded silk parachute beside crate
          ctx.fillStyle = 'rgba(248, 245, 236, 0.92)';
          ctx.strokeStyle = 'rgba(35, 32, 27, 0.55)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(d.x + 15, d.y + 5, 10, 6, 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Grounded military supply crate with gold cross-bands
          ctx.fillStyle = 'rgba(25, 22, 18, 0.28)';
          ctx.fillRect(d.x - 10, d.y - 7, 24, 18);
          ctx.fillStyle = '#4f6d3a';
          ctx.strokeStyle = '#23201b';
          ctx.lineWidth = 1.8;
          ctx.fillRect(d.x - 12, d.y - 9, 24, 18);
          ctx.strokeRect(d.x - 12, d.y - 9, 24, 18);
          ctx.strokeStyle = '#f2b632';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(d.x - 12, d.y); ctx.lineTo(d.x + 12, d.y);
          ctx.moveTo(d.x, d.y - 9); ctx.lineTo(d.x, d.y + 9);
          ctx.stroke();

          // Bold reward pill above crate
          const label = this.mode === 'defense' ? `+${d.supplyBonus}补给` : `空投 +${d.scoreBonus}分`;
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const tw = ctx.measureText(label).width + 12;
          ctx.fillStyle = 'rgba(25, 36, 48, 0.92)';
          ctx.beginPath(); ctx.roundRect(d.x - tw / 2, d.y - 29, tw, 17, 3); ctx.fill();
          ctx.strokeStyle = '#f2b632'; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.fillStyle = '#ffd56b';
          ctx.fillText(label, d.x, d.y - 20.2);
        }

        ctx.restore();
      }
    }

    drawGhostsAndRipples(ctx) {
      // Pencil `?` last-seen enemy ghosts
      for (const g of this.lastSeen.values()) {
        const a = clamp(g.t / g.maxT, 0.15, 0.82);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(g.x, g.y);
        ctx.fillStyle = 'rgba(248, 243, 230, 0.86)';
        ctx.strokeStyle = COLORS.red; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
        ctx.fillRect(-13, -10, 26, 20); ctx.strokeRect(-13, -10, 26, 20);
        ctx.setLineDash([]);
        ctx.fillStyle = COLORS.red; ctx.font = 'bold 12px ui-monospace, monospace'; ctx.textAlign = 'center';
        ctx.fillText('?', 0, 4);
        ctx.restore();
      }
      // Acoustic sound ripples inside Fog of War
      for (const rp of this.soundRipples) {
        const frac = 1 - rp.t / rp.maxT;
        ctx.save(); ctx.globalAlpha = clamp(1 - frac, 0, 1) * 0.72;
        ctx.strokeStyle = rp.color; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(rp.x, rp.y, lerp(rp.r, rp.maxR, frac), 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    drawSelectedRings(ctx) {
      if (!this.selectedSquadId) return;
      const sq = this.squads.find((o) => o.id === this.selectedSquadId && o.team === BLUE && !o.dead && !o.embarkedVehicleId);
      if (!sq) return;
      const c = this.getSquadCenter(sq);
      const spec = sq.spec;
      ctx.save();

      // Main weapon range ring
      if (spec.range > 0) {
        ctx.strokeStyle = 'rgba(25, 56, 86, 0.38)';
        ctx.fillStyle = 'rgba(25, 56, 86, 0.045)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, spec.range, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(25, 56, 86, 0.78)';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('射程', c.x, c.y - spec.range + 12);
      }

      // AA intercept ring
      if (spec.aaRange) {
        ctx.strokeStyle = 'rgba(58, 107, 72, 0.45)';
        ctx.fillStyle = 'rgba(58, 107, 72, 0.035)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, spec.aaRange, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(58, 107, 72, 0.85)';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('防空圈', c.x, c.y + spec.aaRange - 6);
      }

      // Vision ring for recon drone squad
      if (spec.role === 'recon' && spec.vision) {
        ctx.strokeStyle = 'rgba(62, 194, 168, 0.55)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([3, 6]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, spec.vision, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(42, 148, 128, 0.9)';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('侦察视野', c.x, c.y - spec.vision + 12);
      }

      ctx.restore();
    }

    drawPaperUnit(ctx, s, col, isSel) {
      ctx.rotate(s.facing);
      if (s.spec.isTank) {
        // Main Battle Tank: dark treads + heavy hull + bold frontal armor chevron (hull facing)
        const w = 36, h = 22;
        ctx.fillStyle = '#3a342a';
        ctx.fillRect(-w / 2, -h / 2 - 2, w, 4);
        ctx.fillRect(-w / 2, h / 2 - 2, w, 4);
        ctx.fillStyle = s.flashTimer > 0 ? '#fff' : COLORS.paper;
        ctx.strokeStyle = col; ctx.lineWidth = 2.6;
        ctx.fillRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
        ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
        // Frontal heavy armor chevron arc (~±60°), glowing & bolder when selected
        if (isSel) {
          ctx.strokeStyle = 'rgba(242, 182, 50, 0.55)'; ctx.lineWidth = 6.2;
          ctx.beginPath(); ctx.arc(0, 0, 24.5, -1.04, 1.04); ctx.stroke();
        }
        ctx.strokeStyle = isSel ? '#f2b632' : col; ctx.lineWidth = isSel ? 3.8 : 3.2;
        ctx.beginPath(); ctx.arc(0, 0, 24.5, -1.04, 1.04); ctx.stroke();
        // Independent turret & main cannon barrel
        ctx.save();
        ctx.rotate((s.turretAngle ?? s.facing) - s.facing);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(-9, -6); ctx.lineTo(6, -5); ctx.lineTo(10, 0); ctx.lineTo(6, 5); ctx.lineTo(-9, 6);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = COLORS.ink; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(w / 2 + 12, 0); ctx.stroke();
        ctx.restore();
      } else if (s.spec.armor || s.type === 'technical') {
        const w = s.type === 'technical' ? 22 : 30, h = s.type === 'technical' ? 12 : 17;
        ctx.fillStyle = s.flashTimer > 0 ? '#fff' : COLORS.paper;
        ctx.strokeStyle = col; ctx.lineWidth = 2.3;
        ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
        if (s.spec.armor && isSel) {
          ctx.strokeStyle = 'rgba(242, 182, 50, 0.7)'; ctx.lineWidth = 2.8;
          ctx.beginPath(); ctx.arc(0, 0, 19.5, -0.95, 0.95); ctx.stroke();
        }
        ctx.save();
        ctx.rotate((s.turretAngle ?? s.facing) - s.facing);
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-2, 0, s.type === 'technical' ? 3.5 : 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(w / 2 + 8, 0); ctx.stroke();
        ctx.restore();
      } else {
        // Infantry dot with crisp high-contrast white halo ring
        const prone = s.suppression >= 65;
        ctx.fillStyle = s.flashTimer > 0 ? '#fff' : col;
        ctx.strokeStyle = '#f8f5ec';
        ctx.lineWidth = 1.45;
        if (prone) {
          ctx.beginPath(); ctx.ellipse(0, 0, 6.2, 3.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.strokeStyle = COLORS.ink; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(prone ? 10 : 8.5, 0); ctx.stroke();
      }
    }

    drawSoldiers(ctx) {
      const selSq = this.selectedSquadId;
      const showThoughts = this.cam.zoom >= (this.pixel ? 1.5 : 0.90);
      const thoughtCounts = showThoughts ? new Map() : null;
      const pendingThoughts = showThoughts ? [] : null;

      const showAllFog = this.cmdViewMode !== 'off' && this.spectateNoFog;
      if (this.pixel) this.pixel.airborne.length = 0;
      for (const s of this.soldiers) {
        if (s.embarked) continue;
        if (s.state === 'dead' && (!this.pixel || s.deathAt == null ||
            this.elapsed - s.deathAt >= (s.spec.role === 'vehicle' ? 36 : 22))) continue;
        if (s.team === RED && !showAllFog && !this.isSoldierSpottedByTeam(s, BLUE)) continue;
        if (this.pixel && this.pixel.casualty(ctx, s, this)) continue;
        const col = s.team === BLUE ? COLORS.blue : COLORS.red;
        const isSel = s.squadId === selSq && s.team === BLUE;

        if (s.ropeTimer > 0) {
          ctx.save(); ctx.strokeStyle = '#6c4928'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.ropeTargetX, s.ropeTargetY); ctx.stroke(); ctx.restore();
        }
        if (!this.pixel && s.rescuerMode === 'stretcher' && s.rescueTargetId) {
          const w = this.soldiers.find((o) => o.id === s.rescueTargetId);
          if (w && dist(s.x, s.y, w.x, w.y) < 26) {
            ctx.save(); ctx.strokeStyle = COLORS.olive; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(w.x, w.y); ctx.stroke(); ctx.restore();
          }
        }

        ctx.save(); ctx.translate(s.x, s.y);
        if (isSel) {
          ctx.strokeStyle = 'rgba(242, 182, 50, 0.78)';
          ctx.lineWidth = s.spec.isTank ? 2.2 : 1.5;
          ctx.beginPath(); ctx.arc(0, 0, s.spec.isTank ? 29 : (s.spec.armor ? 22 : 9.5), 0, Math.PI * 2); ctx.stroke();
        }
        if (s.coverProtected && s.state === 'alive' && !s.spec.armor) {
          ctx.strokeStyle = COLORS.olive; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(0, 0, 8.6, s.coverAngle - 0.88, s.coverAngle + 0.88); ctx.stroke();
        } else if (s.flankedTimer > 0 && s.state === 'alive') {
          ctx.fillStyle = COLORS.red; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(s.spec.armor ? '!侧甲' : '!侧袭', 0, s.spec.isTank ? -22 : -11);
        }

        if (s.state === 'wounded_light' || s.state === 'wounded_critical') {
          const pulse = 0.6 + 0.4 * Math.sin(this.elapsed * 9);
          ctx.fillStyle = s.state === 'wounded_light' ? `rgba(218,162,42,${pulse})` : `rgba(181,51,40,${pulse})`;
          ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#f8f3e6'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(3, 0); ctx.moveTo(0, -3); ctx.lineTo(0, 3); ctx.stroke();
          ctx.restore(); continue;
        }

        if (this.pixel) {
          if (isSel && this.unitPanel.focus === s && !s.embarked) this.pixel.sight(ctx, s, this.cam.zoom, this.elapsed);
          this.pixel.unit(ctx, s, this.cam.zoom, isSel, this.elapsed);
        }
        else this.drawPaperUnit(ctx, s, col, isSel);
        ctx.restore();

        // Vehicle HP bar & embarked cargo badge (unrotated)
        if (s.spec.role === 'vehicle') {
          if (s.hp < s.maxHp) {
            const bw = s.spec.isTank ? 36 : 28, pct = clamp(s.hp / s.maxHp, 0, 1);
            ctx.save();
            ctx.fillStyle = 'rgba(26,36,48,0.84)';
            ctx.fillRect(s.x - bw / 2, s.y + (s.spec.isTank ? 16 : 12), bw, 4);
            ctx.fillStyle = pct > 0.5 ? '#5fd475' : (pct > 0.25 ? '#f2c14e' : '#e85445');
            ctx.fillRect(s.x - bw / 2 + 0.5, s.y + (s.spec.isTank ? 16.5 : 12.5), (bw - 1) * pct, 3);
            ctx.restore();
          }
          const vsq = this.squads.find((o) => o.id === s.squadId);
          if (vsq && vsq.passengerSquadId) {
            ctx.save();
            ctx.fillStyle = '#3a6b48';
            ctx.strokeStyle = '#f8f5ec'; ctx.lineWidth = 1;
            ctx.fillRect(s.x + 12, s.y - 16, 13, 13);
            ctx.strokeRect(s.x + 12, s.y - 16, 13, 13);
            ctx.fillStyle = '#f8f5ec';
            ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('载', s.x + 18.5, s.y - 6.5);
            ctx.restore();
          }
        }

        // Collect autonomous soldier thought pills (zoomed in >= 0.90, max 3 per squad, skipped if speaking)
        const hasSpeech = s.speech && s.speechTimer > 0 && s.state !== 'dead' && !s.embarked;
        if (hasSpeech && this.cam.zoom >= 0.72) {
          if (!this._pendingSpeeches) this._pendingSpeeches = [];
          const sqSp = this._pendingSpeeches.filter((p) => p.squadId === s.squadId).length;
          if (sqSp < (this.pixel ? 1 : 2)) {
            this._pendingSpeeches.push({
              x: s.x,
              y: s.y - (this.pixel ? 60 : s.spec.isTank ? 28 : s.spec.armor ? 24 : 18),
              squadId: s.squadId,
              team: s.team,
              tone: s.speechTone || 'normal',
              prio: (s.team === BLUE ? 10 : 0) + (s.speechTone === 'pain' ? 6 : (s.speechTone === 'alert' ? 4 : (s.speechTone === 'cheer' ? 3 : 1))),
              name: s.name || '',
              text: s.speech
            });
          }
        } else if (showThoughts && s.state === 'alive' && s.thought && s.thoughtTimer > 0) {
          const cnt = thoughtCounts.get(s.squadId) || 0;
          if (cnt < 3) {
            thoughtCounts.set(s.squadId, cnt + 1);
            pendingThoughts.push({
              x: s.x,
              y: s.y - (s.spec.isTank ? 22 : (s.spec.armor || this.pixel ? 18 : 12)),
              text: s.thought,
              team: s.team
            });
          }
        }
      }

      if (pendingThoughts && pendingThoughts.length > 0) {
        ctx.save();
        ctx.font = 'bold 8.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const th of pendingThoughts) {
          const tw = Math.max(22, ctx.measureText(th.text).width + 8);
          const ph = 13;
          const px = th.x - tw / 2;
          const py = th.y - ph / 2;
          if (this.pixel && !this.pixel.fitLabel(px, py, tw, ph)) continue;
          ctx.fillStyle = th.team === BLUE ? 'rgba(26, 36, 48, 0.86)' : 'rgba(92, 24, 20, 0.86)';
          ctx.beginPath();
          ctx.roundRect(px, py, tw, ph, 3);
          ctx.fill();
          ctx.strokeStyle = 'rgba(248, 245, 236, 0.45)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.fillStyle = '#f8f5ec';
          ctx.fillText(th.text, th.x, th.y + 0.3);
        }
        ctx.restore();
      }

      // Draw named soldier speech bubbles (v1.5.3, max 8 on screen)
      if (this._pendingSpeeches && this._pendingSpeeches.length > 0) {
        const list = this._pendingSpeeches.sort((a, b) => b.prio - a.prio).slice(0, 8);
        this._pendingSpeeches = null;
        ctx.save();
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (const sp of list) {
          const shortTxt = sp.text.length > 15 ? `${sp.text.slice(0, 14)}…` : sp.text;
          const line = sp.name ? `${sp.name}: ${shortTxt}` : shortTxt;
          const tw = Math.max(44, ctx.measureText(line).width + 13);
          const ph = 17;
          const px = sp.x - tw / 2;
          const py = sp.y - ph - 3;
          if (this.pixel && !this.pixel.fitLabel(px, py, tw, ph)) continue;
          const accent = sp.tone === 'pain' ? COLORS.red
            : (sp.tone === 'alert' ? COLORS.amber
            : (sp.tone === 'cheer' ? COLORS.olive : COLORS.blue));
          ctx.fillStyle = 'rgba(250, 246, 236, 0.96)';
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.roundRect(px, py, tw, ph, 4);
          ctx.fill();
          ctx.stroke();
          // Accent left bar & tiny pointer triangle
          ctx.fillStyle = accent;
          ctx.fillRect(px + 1, py + 2.5, 2.5, ph - 5);
          ctx.beginPath();
          ctx.moveTo(sp.x - 3.5, py + ph);
          ctx.lineTo(sp.x + 3.5, py + ph);
          ctx.lineTo(sp.x, py + ph + 4.5);
          ctx.closePath();
          ctx.fillStyle = 'rgba(250, 246, 236, 0.96)';
          ctx.fill();
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sp.x - 3.5, py + ph);
          ctx.lineTo(sp.x, py + ph + 4.5);
          ctx.lineTo(sp.x + 3.5, py + ph);
          ctx.stroke();
          ctx.fillStyle = COLORS.ink;
          ctx.fillText(line, px + 6.5, py + ph / 2 + 0.3);
        }
        ctx.restore();
      }
    }

    getSquadPlateRect(sq, c = null) {
      const placed = this.pixel?.plates.get(sq);
      if (placed) return placed;
      const center = c || this.getSquadCenter(sq);
      const scale = clamp(1 / Math.sqrt(this.cam.zoom), 0.72, 1.35);
      const zoomedIn = this.cam.zoom >= 0.85;
      const pw = 74;
      const ph = 24;
      const baseLift = sq.spec.isTank ? 38 : (sq.spec.armor ? 32 : (zoomedIn ? 34 : 24));
      const lift = this.pixel ? baseLift + 9 : baseLift;
      const cy = center.y - lift * (zoomedIn ? Math.max(0.95, scale * 0.9) : scale * 0.85);
      const w = pw * scale;
      const h = ph * scale;
      return { x: center.x - w / 2, y: cy - h / 2, w, h, cx: center.x, cy, scale, zoomedIn };
    }

    drawSquadNatoOverlays(ctx) {
      const baseAlpha = clamp(1.18 - this.cam.zoom * 0.25, 0.82, 0.98);

      // Draw bold tactical order arrows underneath plates
      for (const sq of this.squads) {
        if (sq.dead || sq.embarkedVehicleId || sq.team !== BLUE) continue;
        const isSel = sq.id === this.selectedSquadId;
        if (!isSel) continue;
        const c = this.getSquadCenter(sq);
        const hasPath = sq.waypoints.length > 0 || dist(c.x, c.y, sq.anchorX, sq.anchorY) > 26;
        if (!hasPath) continue;

        const arrowCol = sq.order === 'attack' ? '#d93829' : '#1d5b96';
        const pts = sq.waypoints.length > 0
          ? [{ x: c.x, y: c.y }, ...sq.waypoints]
          : [{ x: c.x, y: c.y }, { x: sq.anchorX, y: sq.anchorY }];

        ctx.save();
        ctx.strokeStyle = 'rgba(248, 245, 236, 0.72)';
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();

        ctx.strokeStyle = arrowCol;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);

        // Waypoint nodes
        for (let i = 1; i < pts.length - 1; i++) {
          ctx.fillStyle = '#f8f5ec';
          ctx.strokeStyle = arrowCol;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(pts[i].x, pts[i].y, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        const prev = pts[pts.length - 2];
        const end = pts[pts.length - 1];
        drawArrowhead(ctx, prev.x, prev.y, end.x, end.y, 12, arrowCol);
        ctx.restore();
      }

      // Draw WARNO C2 high-contrast solid unit plates
      const showAllFog = this.cmdViewMode !== 'off' && this.spectateNoFog;
      for (const sq of this.squads) {
        if (sq.dead || sq.embarkedVehicleId || (sq.team === RED && !showAllFog && !sq.spotted)) continue;
        const c = this.getSquadCenter(sq);
        const pr = this.getSquadPlateRect(sq, c);
        const plateScale = pr.scale;
        const zoomedIn = pr.zoomedIn;
        const isBlue = sq.team === BLUE;
        const isSel = sq.id === this.selectedSquadId && isBlue;
        const roleCat = getUnitRoleCat(sq.type, sq.droneMode);
        const roleCol = ROLE_COLORS[roleCat] || ROLE_COLORS.inf;

        const maxTotalHp = Math.max(1, sq.spec.count * sq.spec.hp);
        let curTotalHp = 0;
        for (const sol of sq.soldiers) {
          if (sol.state === 'alive') curTotalHp += sol.hp;
          else if (sol.state === 'wounded_light') curTotalHp += sol.maxHp * 0.25;
          else if (sol.state === 'wounded_critical') curTotalHp += sol.maxHp * 0.1;
        }
        const hpPct = clamp(curTotalHp / maxTotalHp, 0, 1);
        const ammoPct = clamp((sq.ammo || 0) / 100, 0, 1);

        const pw = 74;
        const ph = 24;
        const plateCenterY = pr.cy;

        ctx.save();
        ctx.globalAlpha = isSel ? 1.0 : baseAlpha;

        // Subtle vertical leader tick down to squad center when zoomed in so soldiers stay unobstructed
        if ((zoomedIn || pr.lifted) && !(this.pixel && sq.soldiers.some(s => s.blast))) {
          ctx.strokeStyle = isSel ? '#f2b632' : (isBlue ? 'rgba(25,56,86,0.68)' : 'rgba(158,35,28,0.68)');
          ctx.lineWidth = isSel ? 1.6 : 1.1;
          ctx.beginPath();
          ctx.moveTo(pr.cx, pr.y + pr.h);
          const hasWounded = this.pixel && sq.soldiers.some(s => s.state.startsWith('wounded'));
          ctx.lineTo(c.x, c.y - (hasWounded ? 26 : sq.spec.isTank ? 18 : 10));
          ctx.stroke();
        }

        ctx.translate(pr.cx, plateCenterY);
        ctx.scale(plateScale, plateScale);

        const x0 = -pw / 2;
        const y0 = -ph / 2;

        // Offset crisp drop shadow (no shadowBlur for mobile FPS)
        ctx.fillStyle = 'rgba(15, 23, 35, 0.28)';
        ctx.beginPath();
        ctx.roundRect(x0 + 2, y0 + 2, pw, ph, 3);
        ctx.fill();

        // Subtle gold outer glow when selected
        if (isSel) {
          ctx.strokeStyle = 'rgba(242, 182, 50, 0.48)';
          ctx.lineWidth = 4.6;
          ctx.beginPath();
          ctx.roundRect(x0 - 0.5, y0 - 0.5, pw + 1, ph + 1, 4);
          ctx.stroke();
        }

        // Solid navy / crimson plate body
        ctx.fillStyle = isBlue ? '#193856' : '#9e231c';
        ctx.beginPath();
        ctx.roundRect(x0, y0, pw, ph, 3);
        ctx.fill();

        // Left 4px Role Color Stripe
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x0, y0, pw, ph, 3);
        ctx.clip();
        ctx.fillStyle = roleCol;
        ctx.fillRect(x0, y0, 4.2, ph);
        ctx.restore();

        // Plate border
        const sqPanicked = !sq.spec.armor && (sq.morale ?? 100) <= 35;
        const pulseAlert = sq.routed || sqPanicked;
        const alertPulse = 0.6 + 0.4 * Math.sin(this.elapsed * 10);
        ctx.strokeStyle = isSel ? '#f2b632'
          : sq.routed ? `rgba(255, 94, 77, ${alertPulse})`
          : sqPanicked ? `rgba(245, 158, 11, ${alertPulse})`
          : '#f8f5ec';
        ctx.lineWidth = (isSel || pulseAlert) ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.roundRect(x0, y0, pw, ph, 3);
        ctx.stroke();

        // Left vector icon (22×14px)
        if (this.pixel && this.iconMode !== 'nato') {
          const icon = this.pixel.icon(sq.type, sq.team, sq.team === BLUE ? this.playerFactionId : this.enemyFactionId);
          const scale = Math.min(23 / icon.width, 18 / icon.height);
          ctx.drawImage(icon, x0 + 7, -icon.height * scale / 2, icon.width * scale, icon.height * scale);
        } else {
          drawUnitVectorIcon(ctx, sq.type, x0 + 6, y0 + 5, 22, 14, '#f8f5ec', this.iconMode, sq.droneMode);
        }

        // Right top: short unit label + tiny 溃 / 慌 / FPV / 载 badge
        const shortName = UNIT_SHORT_LABELS[sq.type] || sq.spec.name;
        const badge = sq.routed ? '溃'
          : sqPanicked ? '慌'
          : (sq.type === 'recon' && sq.droneMode === 'fpv' ? 'FPV' : (sq.passengerSquadId ? '载' : ''));
        ctx.fillStyle = '#f8f5ec';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(shortName, x0 + 30.5, y0 + 7.5);
        if (badge) {
          ctx.fillStyle = badge === '溃' ? '#ff6e62'
            : badge === '慌' ? '#ffad5c'
            : badge === 'FPV' ? '#ff9f43' : '#8be28b';
          ctx.font = 'bold 7.2px ui-monospace, monospace';
          ctx.textAlign = 'right';
          ctx.fillText(badge, x0 + pw - 3, y0 + 7.2);
        }

        // Right bottom: stacked HP & Ammo bars inside plate
        const bx = x0 + 30.5;
        const bw = pw - 34;
        // HP track
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.fillRect(bx, y0 + 13.5, bw, 3.2);
        ctx.fillStyle = hpPct > 0.5 ? '#5fd475' : (hpPct > 0.25 ? '#f2c14e' : '#ff5e4d');
        ctx.fillRect(bx, y0 + 13.5, bw * hpPct, 3.2);
        // Ammo track
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.fillRect(bx, y0 + 18, bw, 2.6);
        ctx.fillStyle = ammoPct <= 0 ? '#e85445' : (ammoPct < 0.2 ? '#f97316' : '#f0a830');
        ctx.fillRect(bx, y0 + 18, bw * ammoPct, 2.6);

        ctx.restore();
      }
    }

    drawReconDrones(ctx) {
      for (const d of this.reconDrones) {
        if (d.team === RED && !this.isWorldPointVisibleToBlue(d.x, d.y)) continue;
        const isBlue = d.team === BLUE;
        const col = isBlue ? COLORS.blue : COLORS.red;
        ctx.save();
        ctx.strokeStyle = isBlue ? 'rgba(30, 90, 150, 0.35)' : 'rgba(181, 51, 40, 0.35)';
        ctx.fillStyle = isBlue ? 'rgba(30, 90, 150, 0.05)' : 'rgba(181, 51, 40, 0.05)';
        ctx.lineWidth = 1.4; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(d.x, d.y, d.vision, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);

        ctx.translate(d.x, d.y);
        if (this.pixel) this.pixel.drone(ctx, d.team, this.elapsed);
        else {
          ctx.rotate(this.elapsed * 10);
          ctx.strokeStyle = col; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(7, 7); ctx.moveTo(7, -7); ctx.lineTo(-7, 7); ctx.stroke();
        }
        ctx.restore();

        ctx.save();
        ctx.fillStyle = col; ctx.font = 'bold 10px ui-monospace, monospace'; ctx.textAlign = 'center';
        ctx.fillText(`${isBlue ? '侦察' : '敌侦'} ${Math.ceil(d.life)}s`, d.x, d.y - 12);
        ctx.restore();
      }
    }

    drawFpvDrones(ctx) {
      for (const d of this.fpvDrones) {
        const isBlue = d.team === BLUE;
        const col = isBlue ? COLORS.rust : COLORS.red;
        const ang = angleTo(d.x, d.y, d.tx, d.ty);
        ctx.save();
        ctx.strokeStyle = isBlue ? 'rgba(166,94,26,0.45)' : 'rgba(181,51,40,0.5)';
        ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.tx, d.ty); ctx.stroke();
        ctx.setLineDash([]);

        ctx.translate(d.x, d.y);
        ctx.rotate(ang);
        if (this.pixel) this.pixel.drone(ctx, d.team, this.elapsed);
        else {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = COLORS.ink; ctx.lineWidth = 1; ctx.stroke();
        }
        ctx.restore();

        ctx.save();
        ctx.fillStyle = col; ctx.font = 'bold 9px ui-monospace, monospace'; ctx.textAlign = 'center';
        ctx.fillText('FPV', d.x, d.y - 9);
        ctx.restore();
      }
    }

    drawAirStrikes(ctx) {
      const showAllFog = this.cmdViewMode !== 'off' && this.spectateNoFog;
      for (const st of this.airStrikes) {
        const isBlue = st.team === BLUE;
        const col = isBlue ? COLORS.blue : COLORS.red;
        const revealed = isBlue || showAllFog;
        if (st.kind === 'cas') {
          if (!revealed && st.phase === 'approach' && !this.isAirStrikeDetectedBy(st, BLUE)) continue;
          ctx.save();
          const len = dist(st.sx, st.sy, st.ex, st.ey);
          ctx.translate(st.sx, st.sy); ctx.rotate(st.angle);
          if (revealed) {
            ctx.fillStyle = isBlue ? 'rgba(242, 182, 50, 0.16)' : 'rgba(217, 56, 41, 0.18)';
            ctx.fillRect(0, -34, len, 68);
            ctx.save();
            ctx.beginPath(); ctx.rect(0, -34, len, 68); ctx.clip();
            ctx.strokeStyle = isBlue ? 'rgba(217, 138, 18, 0.28)' : 'rgba(181, 51, 40, 0.30)';
            ctx.lineWidth = 2;
            for (let hx = -70; hx < len + 70; hx += 22) {
              ctx.beginPath(); ctx.moveTo(hx, 34); ctx.lineTo(hx + 34, -34); ctx.stroke();
            }
            ctx.strokeStyle = isBlue ? 'rgba(196, 118, 12, 0.55)' : 'rgba(181, 51, 40, 0.62)';
            ctx.lineWidth = 2.6;
            for (let cx = 28; cx < len - 18; cx += 52) {
              ctx.beginPath(); ctx.moveTo(cx - 8, -14); ctx.lineTo(cx + 6, 0); ctx.lineTo(cx - 8, 14); ctx.stroke();
            }
            ctx.restore();
            ctx.strokeStyle = isBlue ? '#d48a14' : COLORS.red;
            ctx.lineWidth = 2.2; ctx.setLineDash([8, 5]);
            ctx.strokeRect(0, -34, len, 68);
            ctx.setLineDash([]);
          }
          if (this.pixel && revealed && st.phase === 'pass' && !st.aborted) {
            const releases = st.aaHits >= 1 ? [.35] : [.35, .68];
            ctx.save();
            ctx.rotate(-st.angle);
            for (const fraction of releases) {
              this.pixel.bomb(ctx, (st.ex - st.sx) * fraction, (st.ey - st.sy) * fraction, (fraction - st.passProg) * 1.2);
            }
            ctx.restore();
          }
          if (st.phase === 'approach') {
            if (revealed) {
              const label = st.aborted ? '被击退!' : `空袭 ${st.timer.toFixed(1)}s`;
              ctx.font = 'bold 11.5px sans-serif'; ctx.textAlign = 'center';
              const tw = ctx.measureText(label).width + 12;
              ctx.fillStyle = isBlue ? 'rgba(25, 40, 56, 0.86)' : 'rgba(128, 28, 22, 0.88)';
              ctx.beginPath(); ctx.roundRect(len / 2 - tw / 2, -10, tw, 20, 4); ctx.fill();
              ctx.fillStyle = '#f8f5ec';
              ctx.fillText(label, len / 2, 4);
            } else {
              // Fair enemy CAS warning: incoming vector & silhouette only, no exact drop zone
              const vecLen = 64;
              ctx.strokeStyle = 'rgba(181, 51, 40, 0.72)';
              ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
              ctx.beginPath(); ctx.moveTo(-48, 0); ctx.lineTo(vecLen, 0); ctx.stroke();
              ctx.setLineDash([]);
              ctx.fillStyle = col;
              ctx.beginPath();
              ctx.moveTo(-26, 0); ctx.lineTo(-46, -15); ctx.lineTo(-43, -3); ctx.lineTo(-52, 0); ctx.lineTo(-43, 3); ctx.lineTo(-46, 15);
              ctx.closePath(); ctx.fill();
              const label = st.aborted ? '被击退!' : '敌机逼近!';
              ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
              const tw = ctx.measureText(label).width + 10;
              ctx.fillStyle = 'rgba(128, 28, 22, 0.88)';
              ctx.beginPath(); ctx.roundRect(-24 - tw / 2, -32, tw, 18, 4); ctx.fill();
              ctx.fillStyle = '#f8f5ec';
              ctx.fillText(label, -24, -19.5);
            }
          } else {
            // Swept-wing ink aircraft silhouette flying across corridor
            const jx = clamp(st.passProg, 0, 1) * len;
            ctx.translate(jx, 0);
            if (this.pixel) this.pixel.aircraft(ctx, st.team);
            else {
              ctx.fillStyle = col;
              ctx.beginPath();
              ctx.moveTo(22, 0); ctx.lineTo(-10, -24); ctx.lineTo(-6, -4); ctx.lineTo(-20, -10);
              ctx.lineTo(-18, 0); ctx.lineTo(-20, 10); ctx.lineTo(-6, 4); ctx.lineTo(-10, 24);
              ctx.closePath(); ctx.fill();
            }
            ctx.strokeStyle = 'rgba(248,243,230,0.65)'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(-18, -12); ctx.lineTo(-68, -12); ctx.moveTo(-18, 12); ctx.lineTo(-68, 12); ctx.stroke();
          }
          ctx.restore();
        } else if (st.kind === 'missile') {
          if (!revealed && !this.isAirStrikeDetectedBy(st, BLUE)) continue;
          const frac = clamp(1 - st.timer / st.maxTimer, 0, 1);
          const mx = lerp(st.fromX, st.x, frac);
          const my = lerp(st.fromY, st.y, frac) - Math.sin(frac * Math.PI) * 140;
          ctx.save();
          if (revealed) {
            ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.setLineDash([7, 5]);
            ctx.beginPath(); ctx.moveTo(st.fromX, st.fromY);
            ctx.quadraticCurveTo((st.fromX + st.x) / 2, (st.fromY + st.y) / 2 - 220, st.x, st.y);
            ctx.stroke(); ctx.setLineDash([]);
            ctx.fillStyle = isBlue ? 'rgba(30,90,150,0.12)' : 'rgba(181,51,40,0.15)';
            ctx.beginPath(); ctx.arc(st.x, st.y, 105, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.arc(st.x, st.y, 105 * frac, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = col; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(`导弹 ${st.timer.toFixed(1)}s`, st.x, st.y - 6);
          } else {
            // Fair enemy missile warning: sky trail & descending dot only (no ground bullseye)
            const prevFrac = Math.max(0, frac - 0.16);
            const px = lerp(st.fromX, st.x, prevFrac);
            const py = lerp(st.fromY, st.y, prevFrac) - Math.sin(prevFrac * Math.PI) * 140;
            ctx.strokeStyle = 'rgba(181, 51, 40, 0.65)'; ctx.lineWidth = 2.0; ctx.setLineDash([5, 4]);
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(mx, my); ctx.stroke(); ctx.setLineDash([]);
            ctx.fillStyle = col; ctx.font = 'bold 10.5px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('导弹来袭!', mx, my - 10);
          }
          ctx.fillStyle = COLORS.ink;
          if (this.pixel) this.pixel.missile(ctx, mx, my, Math.atan2(st.y - st.fromY - 140 * Math.PI * Math.cos(frac * Math.PI), st.x - st.fromX));
          else { ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2); ctx.fill(); }
          ctx.restore();
        }
      }
    }

    visibleShot(r) {
      if (r.team !== RED || (this.cmdViewMode !== 'off' && this.spectateNoFog)) return true;
      const shooter = this.soldiers.find(s => s.id === r.shooter);
      return shooter && this.isSoldierSpottedByTeam(shooter, BLUE);
    }

    drawAaMissiles(ctx) {
      for (const m of this.aaMissiles) {
        if (m.shooter && !this.visibleShot(m)) continue;
        if (this.pixel) { this.pixel.projectile(ctx, m, this.cam.zoom); continue; }
        const p = clamp(m.t / m.dur, 0, 1);
        const cx = lerp(m.sx, m.tx, p), cy = lerp(m.sy, m.ty, p);
        ctx.save();
        ctx.strokeStyle = m.kind === 'sam' ? COLORS.olive : COLORS.amber;
        ctx.lineWidth = m.kind === 'sam' ? 2 : 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(m.sx, m.sy); ctx.lineTo(cx, cy); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = COLORS.ink; ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    drawCombatObjects(ctx) {
      for (const g of this.grenades) {
        const p = clamp(g.t / g.dur, 0, 1);
        const gx = lerp(g.sx, g.tx, p), gy = lerp(g.sy, g.ty, p) - Math.sin(p * Math.PI) * 26;
        ctx.save(); ctx.strokeStyle = 'rgba(181,51,40,0.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(g.tx, g.ty, 18 + (1 - p) * 14, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = COLORS.ink; ctx.beginPath(); ctx.arc(gx, gy, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      const showAllFog = this.cmdViewMode !== 'off' && this.spectateNoFog;
      for (const ar of this.artillery) {
        const revealed = ar.team === BLUE || showAllFog;
        if (!revealed && ar.fuse > 0.65) continue;
        const frac = clamp(ar.fuse / Math.max(0.01, ar.maxFuse), 0, 1);
        ctx.save();
        if (revealed) {
          if (this.pixel) this.pixel.bomb(ctx, ar.x, ar.y, ar.fuse);
          ctx.strokeStyle = ar.team === BLUE ? COLORS.rust : COLORS.red;
          ctx.fillStyle = ar.team === BLUE ? 'rgba(166,94,26,0.12)' : 'rgba(181,51,40,0.16)';
          ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.arc(ar.x, ar.y, ar.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.setLineDash([]); ctx.beginPath(); ctx.arc(ar.x, ar.y, ar.radius * (1 - frac), 0, Math.PI * 2); ctx.stroke();
        } else {
          // Vague terminal whistle ripple (±14px deterministic offset, no exact bullseye)
          const h = Math.sin((ar.id || Math.round(ar.x + ar.y)) * 12.9898) * 43758.5453;
          const ox = ((h - Math.floor(h)) * 2 - 1) * 14;
          const h2 = Math.sin((ar.id || Math.round(ar.x * 1.7 + ar.y)) * 78.233) * 12345.67;
          const oy = ((h2 - Math.floor(h2)) * 2 - 1) * 14;
          const wx = ar.x + ox, wy = ar.y + oy;
          const p = clamp(1 - ar.fuse / 0.65, 0, 1);
          ctx.globalAlpha = 0.45 + p * 0.4;
          ctx.strokeStyle = COLORS.red;
          ctx.fillStyle = 'rgba(181,51,40,0.10)';
          ctx.lineWidth = 1.6; ctx.setLineDash([4, 5]);
          ctx.beginPath(); ctx.arc(wx, wy, Math.max(24, ar.radius * 0.85), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = COLORS.red; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('呼啸!', wx, wy + 3);
        }
        ctx.restore();
      }
    }

    drawEffects(ctx) {
      for (const tr of this.tracers) {
        if (tr.shooter && !this.visibleShot(tr)) continue;
        if (this.pixel && tr.kind) { this.pixel.tracer(ctx, tr, this.cam.zoom); continue; }
        ctx.save(); ctx.globalAlpha = clamp(tr.t / tr.maxT, 0, 1) * (tr.miss ? 0.55 : 1);
        ctx.strokeStyle = tr.friendlyFire ? '#ff9436' : (this.pixel ? '#fff0a3' : tr.color);
        ctx.lineWidth = this.pixel ? tr.width + 1 : (tr.friendlyFire ? tr.width + 0.5 : tr.width);
        if (tr.miss && !this.pixel) ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2); ctx.stroke();
        if (this.pixel) {
          ctx.fillStyle = '#fc962d'; ctx.fillRect(tr.x1 - 4, tr.y1 - 4, 8, 8);
          ctx.fillStyle = '#fffac0'; ctx.fillRect(tr.x1 - 2, tr.y1 - 2, 5, 5);
        }
        ctx.restore();
      }
      if (this.pixel) this.pixel.effects(ctx, this);
      else this.drawPaperEffects(ctx);
      for (const m of this.moveMarkers) {
        const a = clamp(m.t / 0.75, 0, 1);
        ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = m.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(m.x, m.y, 10 + (1 - a) * 20, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      for (const f of this.floatingTexts) {
        ctx.save(); ctx.globalAlpha = clamp(f.t / 1.4, 0, 1);
        ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y); ctx.restore();
      }
    }

    drawPaperEffects(ctx) {
      for (const sm of this.smokes) {
        ctx.save(); ctx.globalAlpha = clamp(sm.t / Math.min(2.5, sm.maxT), 0, 1) * 0.8;
        ctx.fillStyle = '#e8e2d4'; ctx.strokeStyle = 'rgba(82,76,65,0.4)'; ctx.lineWidth = 1.4;
        for (const [ox, oy, rm] of [[0, 0, 0.85], [-16, -8, 0.62], [18, 10, 0.66], [8, -14, 0.56]]) {
          ctx.beginPath(); ctx.arc(sm.x + ox, sm.y + oy, this.smokeCore(sm) * rm, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
      for (const p of this.particles) {
        const frac = 1 - p.t / p.maxT;
        ctx.save(); ctx.globalAlpha = clamp(1 - frac, 0, 1);
        if (p.ring) { ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, lerp(p.r, p.maxR, frac), 0, Math.PI * 2); ctx.stroke(); }
        else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, lerp(p.r, p.maxR, frac) * 0.6, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
    }

    drawTrenchDraft(ctx) {
      if (!this.trenchDraft || !this.trenchDraft.pts || this.trenchDraft.pts.length === 0) return;
      const pts = this.trenchDraft.pts;
      ctx.save();
      if (pts.length >= 2) {
        ctx.strokeStyle = '#6d4c2f';
        ctx.lineWidth = 3.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      pts.forEach((p, idx) => {
        ctx.fillStyle = 'rgba(109, 76, 47, 0.28)';
        ctx.strokeStyle = '#5a3d24';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#3d2817';
        ctx.font = 'bold 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), p.x, p.y + 0.5);
      });
      ctx.restore();
    }

    drawCoordinatedOps(ctx) {
      if (!this.coordinatedOps) return;
      for (const team of [BLUE, RED]) {
        const op = this.coordinatedOps[team];
        if (!op) continue;
        if (team === RED && !(this.cmdViewMode !== 'off' && this.spectateNoFog)) continue;
        const col = team === BLUE ? COLORS.blue : COLORS.red;
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = op.phase === 'staging' ? 0.72 : 0.45;
        ctx.lineWidth = op.phase === 'staging' ? 2.4 : 2.0;
        ctx.setLineDash([7, 5]);
        // Staging ring
        ctx.beginPath();
        ctx.arc(op.stageX, op.stageY, op.phase === 'staging' ? 42 : 24, 0, Math.PI * 2);
        ctx.stroke();
        // Arrow from staging line to assault objective
        ctx.beginPath();
        ctx.moveTo(op.stageX, op.stageY);
        ctx.lineTo(op.tx, op.ty);
        ctx.stroke();
        ctx.setLineDash([]);
        drawArrowhead(ctx, op.stageX, op.stageY, op.tx, op.ty, 12, col);
        const lbl = op.phase === 'staging' ? `集结 ${op.timer.toFixed(1)}s` : '协同突击!';
        ctx.font = 'bold 10.5px sans-serif';
        const tw = ctx.measureText(lbl).width + 10;
        ctx.fillStyle = 'rgba(248, 243, 230, 0.9)';
        ctx.beginPath();
        ctx.roundRect(op.stageX - tw / 2, op.stageY - 9, tw, 17, 4);
        ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(lbl, op.stageX, op.stageY - 0.2);
        ctx.restore();
      }
    }

    drawCommanderPlans(ctx) {
      if (this.cmdViewMode === 'off') return;
      const list = this.cmdViewMode === 'both'
        ? [this.blueCommander, this.redCommander]
        : (this.cmdViewMode === 'red' ? [this.redCommander] : [this.blueCommander]);
      const pulse = 0.8 + 0.2 * Math.sin(this.elapsed * 5);

      for (const cmd of list) {
        if (!cmd) continue;
        const isBlue = cmd.team === BLUE;
        const advisory = isBlue && !this.copilot;
        const teamCol = isBlue ? COLORS.blue : COLORS.red;

        // Draw commander danger-zone memory markers (✕)
        for (const z of (cmd.dangerZones || [])) {
          const r = 13 + Math.min(6, (z.weight || 1) * 1.5);
          ctx.save();
          ctx.globalAlpha = clamp((z.t || 10) / 35, 0.28, 0.82) * pulse;
          ctx.strokeStyle = isBlue ? '#b53328' : '#a84f18';
          ctx.fillStyle = isBlue ? 'rgba(181, 51, 40, 0.12)' : 'rgba(168, 79, 24, 0.12)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(z.x, z.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(z.x - 6, z.y - 6); ctx.lineTo(z.x + 6, z.y + 6);
          ctx.moveTo(z.x + 6, z.y - 6); ctx.lineTo(z.x - 6, z.y + 6);
          ctx.stroke();
          ctx.fillStyle = isBlue ? '#8a1e16' : '#7a340b';
          ctx.font = 'bold 9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText('危', z.x, z.y + r + 2);
          ctx.restore();
        }

        // Draw operational arrows (main / flank / raid / fortify)
        for (const ar of (cmd.thought?.arrows || [])) {
          if (ar.x1 === undefined || ar.x2 === undefined) continue;
          const kind = ar.kind || 'main';
          const hasMid = ar.mx !== undefined && ar.my !== undefined;
          const mx = hasMid ? ar.mx : (ar.x1 + ar.x2) / 2;
          const my = hasMid ? ar.my : (ar.y1 + ar.y2) / 2;
          const strokeCol = kind === 'raid' ? '#b85d19'
            : ((kind === 'fortify' || kind === 'bunker') ? '#4a6845' : teamCol);
          ctx.save();
          ctx.globalAlpha = advisory ? 0.62 : 0.78;
          ctx.strokeStyle = strokeCol;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (kind === 'main') {
            ctx.lineWidth = 4.0;
            ctx.setLineDash(advisory ? [10, 6] : []);
          } else if (kind === 'flank') {
            ctx.lineWidth = 2.8;
            ctx.setLineDash([8, 5]);
          } else if (kind === 'raid') {
            ctx.lineWidth = 2.6;
            ctx.setLineDash([4, 4]);
          } else {
            ctx.lineWidth = 2.4;
            ctx.setLineDash([6, 4]);
          }

          if (kind === 'fortify' || kind === 'bunker') {
            ctx.beginPath();
            ctx.arc(ar.x2, ar.y2, 22, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.moveTo(ar.x1, ar.y1);
          if (hasMid) ctx.quadraticCurveTo(mx, my, ar.x2, ar.y2);
          else ctx.lineTo(ar.x2, ar.y2);
          ctx.stroke();
          ctx.setLineDash([]);

          drawArrowhead(ctx, hasMid ? mx : ar.x1, hasMid ? my : ar.y1, ar.x2, ar.y2, kind === 'main' ? 13 : 10, strokeCol);

          if (ar.label) {
            const lx = hasMid ? (0.25 * ar.x1 + 0.5 * mx + 0.25 * ar.x2) : mx;
            const ly = hasMid ? (0.25 * ar.y1 + 0.5 * my + 0.25 * ar.y2) : my;
            ctx.font = 'bold 10px sans-serif';
            const tw = ctx.measureText(ar.label).width;
            const pw = tw + 10;
            ctx.fillStyle = 'rgba(248, 243, 230, 0.90)';
            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(lx - pw / 2, ly - 9, pw, 17, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = strokeCol;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(ar.label, lx, ly - 0.2);
          }
          ctx.restore();
        }
      }
    }

    drawFlankDraft(ctx) {
      if (!this.flankDraft || this.flankDraft.pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = COLORS.blue; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); this.flankDraft.pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke(); ctx.restore();
    }

    drawAirDraft(ctx) {
      if (!this.airDraft) return;
      const { sx, sy, ex, ey } = this.airDraft;
      const len = Math.max(80, dist(sx, sy, ex, ey));
      const ang = dist(sx, sy, ex, ey) > 12 ? angleTo(sx, sy, ex, ey) : 0;
      ctx.save();
      ctx.translate(sx, sy); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(242, 182, 50, 0.22)';
      ctx.fillRect(0, -34, len, 68);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, -34, len, 68); ctx.clip();
      ctx.strokeStyle = 'rgba(217, 138, 18, 0.34)';
      ctx.lineWidth = 2;
      for (let hx = -70; hx < len + 70; hx += 22) {
        ctx.beginPath(); ctx.moveTo(hx, 34); ctx.lineTo(hx + 34, -34); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(196, 118, 12, 0.65)';
      ctx.lineWidth = 2.6;
      for (let cx = 28; cx < len - 18; cx += 52) {
        ctx.beginPath(); ctx.moveTo(cx - 8, -14); ctx.lineTo(cx + 6, 0); ctx.lineTo(cx - 8, 14); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#d48a14'; ctx.lineWidth = 2.4; ctx.setLineDash([8, 5]);
      ctx.strokeRect(0, -34, len, 68);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(25, 40, 56, 0.88)';
      ctx.beginPath(); ctx.roundRect(len / 2 - 44, -10, 88, 20, 4); ctx.fill();
      ctx.fillStyle = '#f8f5ec'; ctx.font = 'bold 11.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('空袭航线 ▸', len / 2, 4);
      ctx.restore();
    }

    renderMinimap() {
      const m = this.miniCtx, w = this.miniCanvas.width, h = this.miniCanvas.height;
      const sx = w / WORLD_W, sy = h / WORLD_H;
      if (this.pixel?.map === this.map && this.pixel.mini) {
        m.drawImage(this.pixel.mini, 0, 0);
      } else {
        m.fillStyle = '#eee4cb'; m.fillRect(0, 0, w, h);
      }
      m.strokeStyle = this.pixel ? '#f2ca7e' : '#b6a888';
      m.lineWidth = 1.6;
      m.beginPath();
      for (const road of this.map.roadEdges) {
        road.pts.forEach((p, i) => i ? m.lineTo(p.x * sx, p.y * sy) : m.moveTo(p.x * sx, p.y * sy));
      }
      m.stroke();
      for (const team of [BLUE, RED]) {
        const hq = this.map.hqs[team];
        m.strokeStyle = team === BLUE ? COLORS.blue : COLORS.red;
        m.strokeRect(hq.x * sx - 2, hq.y * sy - 2, 4, 4);
      }
      if (this.frontlineSegments.length > 0) {
        m.strokeStyle = 'rgba(181,51,40,0.6)'; m.lineWidth = 1; m.beginPath();
        for (const [a, b] of this.frontlineSegments) { m.moveTo(a.x * sx, a.y * sy); m.lineTo(b.x * sx, b.y * sy); }
        m.stroke();
      }
      const objective = this.isLaneMode() ? this.laneObjective() : null;
      if (objective) {
        m.strokeStyle = '#b87612';
        m.lineWidth = 2;
        m.beginPath();
        m.arc(objective.x * sx, objective.y * sy, 5.5, 0, Math.PI * 2);
        m.stroke();
      }
      for (const sec of this.map.sectors) {
        m.fillStyle = sec.owner === BLUE ? COLORS.blue : (sec.owner === RED ? COLORS.red : '#8a7c66');
        m.beginPath(); m.arc(sec.x * sx, sec.y * sy, 3.2, 0, Math.PI * 2); m.fill();
      }
      const showAllFog = this.cmdViewMode !== 'off' && this.spectateNoFog;
      for (const sq of this.squads) {
        if (sq.dead || (sq.team === RED && !showAllFog && !sq.spotted)) continue;
        const c = this.getSquadCenter(sq);
        m.fillStyle = sq.team === BLUE ? COLORS.blue : COLORS.red;
        m.fillRect(c.x * sx - 1.5, c.y * sy - 1.5, 3, 3);
      }
      for (const g of this.lastSeen.values()) {
        m.fillStyle = 'rgba(181,51,40,0.5)'; m.fillRect(g.x * sx - 1, g.y * sy - 1, 2.5, 2.5);
      }
      if (this.airdrops && this.airdrops.length > 0) {
        const pulse = 0.7 + 0.3 * Math.sin(this.elapsed * 8);
        for (const d of this.airdrops) {
          const dx = d.x * sx, dy = d.y * sy;
          const r = 3.2 + pulse * 1.4;
          m.save();
          m.fillStyle = '#f2b632';
          m.strokeStyle = '#23201b';
          m.lineWidth = 1;
          m.beginPath();
          m.moveTo(dx, dy - r);
          m.lineTo(dx + r, dy);
          m.lineTo(dx, dy + r);
          m.lineTo(dx - r, dy);
          m.closePath();
          m.fill();
          m.stroke();
          m.restore();
        }
      }
      const halfW = this.viewW / (2 * this.cam.zoom);
      const halfH = this.viewH / (2 * this.cam.zoom);
      const left = Math.max(1, (this.cam.x - halfW) * sx);
      const top = Math.max(1, (this.cam.y - halfH) * sy);
      const right = Math.min(w - 1, (this.cam.x + halfW) * sx);
      const bottom = Math.min(h - 1, (this.cam.y + halfH) * sy);
      m.strokeStyle = '#192e26'; m.lineWidth = 1.5;
      m.strokeRect(left, top, right - left, bottom - top);
    }

    locatePoint(point) {
      this.cam.zoom = Math.max(this.cam.zoom, 0.88);
      this.cam.x = point.x;
      this.cam.y = point.y;
      this.clampCamera();
    }

    laneObjective(state = this.getLaneFrontlineState()) {
      return state.blueCanHitHq ? this.map.hqs.red : this.map.sectors[state.blueTargetIdx];
    }

    renderLaneRoute() {
      const lane = this.getLaneFrontlineState();
      const route = document.getElementById('lane-route');
      const advance = document.getElementById('act-advance');
      route.classList.toggle('hidden', !lane || this.textMode);
      advance.classList.toggle('hidden', !lane);
      document.getElementById('act-flank').classList.toggle('hidden', !!lane);
      if (!lane || this.textMode) return;

      const target = this.laneObjective(lane);
      const percent = Math.floor(lane.blueCanHitHq ? this.hqAssault.red : Math.abs(target.capture));
      const enemyControl = !lane.blueCanHitHq && target.capture < 0;
      const owners = this.map.sectors.map(s => s.owner || '-').join(',');
      const signature = `${owners}:${target.name || 'HQ'}:${enemyControl ? '-' : ''}${percent}`;
      if (route.dataset.state === signature) return;
      route.dataset.state = signature;
      const track = document.getElementById('lane-track');
      track.replaceChildren();
      for (const sec of [...this.map.sectors, this.map.hqs.red]) {
        const node = document.createElement('span');
        node.className = sec === target ? 'objective' : sec.owner || 'neutral';
        node.textContent = sec.name ? sec.name[0] : 'HQ';
        track.appendChild(node);
      }
      const label = lane.blueCanHitHq ? '突破 HQ' : `推进 ${target.name[0]}`;
      const progress = enemyControl ? `敌控 ${percent}%` : `${percent}%`;
      document.getElementById('lane-objective').textContent = `${label} · ${progress}`;
      route.setAttribute('aria-label', `定位${target.name || '敌方指挥部'}，进度 ${progress}`);
      advance.querySelector('.act-lbl').textContent = label;
    }

    renderHud() {
      this.renderLaneRoute();
      const scoreW = document.getElementById('score-widget'), waveW = document.getElementById('wave-widget');
      if (this.isTicketMode()) {
        scoreW.classList.remove('hidden'); waveW.classList.add('hidden');
        const bt = Math.ceil(this.tickets.blue), rt = Math.ceil(this.tickets.red);
        document.getElementById('blue-tickets').textContent = bt;
        document.getElementById('red-tickets').textContent = rt;
        document.getElementById('front-bar-blue').style.width = `${clamp((bt / Math.max(1, bt + rt)) * 100, 5, 95)}%`;
      } else {
        scoreW.classList.add('hidden'); waveW.classList.remove('hidden');
        document.getElementById('wave-label').textContent = this.prepTimer > 0 ? `筹备 ${Math.ceil(this.prepTimer)}s` : `第 ${this.wave}/${this.maxWaves} 波`;
      }
      document.getElementById('supply-value').textContent = Math.floor(this.supply.blue);
      document.getElementById('supply-rate').textContent = `+${this.blueIncomeRate.toFixed(0)}/s`;

      const pill = document.getElementById('ai-posture-pill');
      if (pill) {
        pill.classList.toggle('hidden', !this.copilot);
        if (this.copilot && this.blueCommander) {
          pill.textContent = `策略:${POSTURE_LABELS[this.blueCommander.posture] || '开局抢点'}`;
        }
      }

      const chip = document.getElementById('selection-chip');
      const sel = this.squads.find((s) => s.id === this.selectedSquadId && !s.dead);
      const extraEl = document.getElementById('sel-extra');
      this.unitPanel.update(sel);
      if (sel && this.running) {
        chip.classList.remove('hidden');
        document.getElementById('sel-name').textContent = sel.label;
        document.getElementById('sel-state').textContent = sel.aiStateText;
        document.getElementById('sel-ammo').textContent = `弹${Math.round(sel.ammo)}%`;
        document.getElementById('sel-detail').textContent = `${this.getAliveSoldiers(sel).length}/${sel.spec.count}`;
        if (extraEl) {
          if (sel.spec.role === 'recon') {
            extraEl.classList.remove('hidden');
            extraEl.className = `sel-extra${sel.droneMode === 'fpv' ? ' fpv' : ''}`;
            extraEl.textContent = `${sel.droneMode === 'fpv' ? 'FPV' : '侦察'}(${sel.droneStock})`;
          } else if (sel.passengerSquadId) {
            const psq = this.squads.find((o) => o.id === sel.passengerSquadId);
            extraEl.classList.remove('hidden');
            extraEl.className = 'sel-extra armor';
            extraEl.textContent = `载:${psq ? psq.label : '步兵'}`;
          } else if (sel.spec.isTank) {
            extraEl.classList.remove('hidden');
            extraEl.className = 'sel-extra armor';
            extraEl.textContent = '重甲';
          } else {
            extraEl.classList.add('hidden');
          }
        }
      } else {
        chip.classList.add('hidden');
        if (extraEl) extraEl.classList.add('hidden');
      }
      this.updateContextActionButtons();
    }

    setRosterOpen(open) {
      if (open && this.sheetOpen) {
        this.sheetOpen = false;
        document.getElementById('reinforce-sheet').classList.add('hidden');
        document.getElementById('act-reinforce').classList.remove('open');
      }
      this.rosterOpen = open;
      this.rosterFilter = 'all';
      this.rosterSelection = null;
      document.getElementById('roster-strip').classList.toggle('expanded', open);
      document.getElementById('btn-roster').setAttribute('aria-expanded', String(open));
      this.renderRoster();
      if (open) document.getElementById('squad-roster').scrollTop = 0;
    }

    renderRoster() {
      const roster = document.getElementById('squad-roster');
      const list = this.squads.filter((s) => s.team === BLUE && !s.dead);
      const total = document.getElementById('roster-total');
      const countText = `${list.length} 队`;
      if (total.textContent !== countText) {
        total.textContent = countText;
        document.getElementById('btn-roster').setAttribute('aria-label', `小队总览，${countText}`);
      }
      let shown = 0;
      const liveIds = new Set(list.map((s) => String(s.id)));
      for (const child of [...roster.children]) { if (!liveIds.has(child.dataset.squadId)) child.remove(); }

      for (const sq of list) {
        const wounded = sq.soldiers.filter((s) => s.state === 'wounded_light' || s.state === 'wounded_critical').length;
        const flanked = sq.soldiers.some((s) => s.state === 'alive' && s.flankedTimer > 0);
        const roleCat = getUnitRoleCat(sq.type, sq.droneMode);
        const sid = String(sq.id);
        let btn = roster.querySelector(`[data-squad-id="${sid}"]`);
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'squad-pill';
          btn.dataset.squadId = sid;
          btn.innerHTML = `<span class="sq-role-bar"></span>` +
            `<span class="sq-top"><span class="sq-name"></span><span class="sq-status"></span></span>` +
            `<span class="sq-mid"><span class="sq-icon"></span><span class="sq-slot"></span></span>` +
            `<span class="sq-bars"><span class="sq-hp-track"><span class="sq-hp-fill"></span></span><span class="sq-ammo-track"><span class="sq-ammo-fill"></span></span></span>`;
          btn.addEventListener('click', () => {
            const cur = this.squads.find((o) => o.id === sq.id && !o.dead);
            if (!cur) return;
            if (this.rosterOpen || this.selectedSquadId === cur.id) {
              const c = this.getSquadCenter(cur);
              this.cam.x = c.x;
              this.cam.y = c.y;
              this.clampCamera();
            }
            this.selectedSquadId = cur.id;
            this.updateContextActionButtons();
            if (this.rosterOpen) this.setRosterOpen(false);
            else this.renderRoster();
          });
          roster.appendChild(btn);
        }

        const sqMorale = Math.round(sq.morale ?? 100);
        const sqPanicked = !sq.spec.armor && sqMorale <= 35;
        const group = roleCat === 'inf' || roleCat === 'armor' ? roleCat : 'support';
        const urgent = wounded > 0 || flanked || sq.ammo < 20 || !!sq.routed || sqPanicked;
        const visible = !this.rosterOpen || this.rosterFilter === 'all' || this.rosterFilter === group ||
          (this.rosterFilter === 'alert' && urgent);
        if (visible) shown++;
        btn.classList.toggle('hidden', !visible);
        btn.classList.toggle('selected', sq.id === this.selectedSquadId);
        btn.classList.toggle('wounded', wounded > 0);
        btn.classList.toggle('flanked', flanked);
        btn.classList.toggle('dry', sq.ammo < 20);

        const roleBar = btn.querySelector('.sq-role-bar');
        roleBar.className = `sq-role-bar role-${roleCat}`;

        const nameEl = btn.querySelector('.sq-name');
        nameEl.textContent = this.rosterOpen && sq.spec.isTank ? sq.label.replace('坦克', '').replace('改装', '') : sq.label;

        const stEl = btn.querySelector('.sq-status');
        btn.setAttribute('aria-pressed', String(sq.id === this.selectedSquadId));
        stEl.textContent = sq.routed ? '溃逃' : (wounded ? `伤${wounded}` : (sqPanicked ? '恐慌' : sq.aiStateText));
        stEl.className = `sq-status ${
          (sq.routed || sqPanicked || wounded) ? 'alert' : (sq.aiStateText === '掩体' || sq.aiStateText === '驻守' || sq.aiStateText === '乘车') ? 'cover'
          : (sq.aiStateText === '掘坑' || sq.aiStateText === '筑堡' || sq.aiStateText === '登车' || sq.aiStateText === '撤救' ? 'dig'
          : (flanked || sq.aiStateText === '侧袭!' || sq.aiStateText === '无弹' ? 'alert'
          : (sq.aiStateText === '低弹' ? 'warn' : '')))
        }`;

        // Cache SVG icon by mode:droneMode:type to avoid unnecessary DOM thrashing
        const iconEl = btn.querySelector('.sq-icon');
        const sig = `${this.playerFactionId}:${!!this.pixel}:${this.iconMode}:${sq.droneMode}:${sq.type}`;
        if (iconEl.dataset.iconSig !== sig) {
          iconEl.dataset.iconSig = sig;
          if (this.pixel && this.iconMode !== 'nato') {
            iconEl.replaceChildren(this.pixel.copyIcon(sq.type, sq.team, this.playerFactionId));
          } else {
            iconEl.innerHTML = getUnitSvg(sq.type, this.iconMode, sq.droneMode, '#f8f5ec');
          }
        }

        // HP ratio across squad
        const maxTotalHp = Math.max(1, sq.spec.count * sq.spec.hp);
        let curTotalHp = 0;
        for (const sol of sq.soldiers) {
          if (sol.state === 'alive') curTotalHp += sol.hp;
          else if (sol.state === 'wounded_light') curTotalHp += sol.maxHp * 0.25;
          else if (sol.state === 'wounded_critical') curTotalHp += sol.maxHp * 0.1;
        }
        const hpPct = clamp(Math.round((curTotalHp / maxTotalHp) * 100), 0, 100);

        // Middle right slot: soldier pips for infantry, HP%/cargo tag for vehicles
        const slotEl = btn.querySelector('.sq-slot');
        if (slotEl) {
          if (sq.spec.role === 'vehicle') {
            const hasCargo = Boolean(sq.passengerSquadId);
            const tagCls = `sq-slot sq-veh-tag${hasCargo ? ' cargo' : ''}`;
            const tagTxt = hasCargo ? `载 ${hpPct}%` : `${hpPct}%`;
            if (slotEl.className !== tagCls || slotEl.textContent !== tagTxt) {
              slotEl.className = tagCls;
              slotEl.textContent = tagTxt;
            }
          } else {
            const pipsKey = sq.soldiers.map((sol) => (
              sol.state === 'alive' ? '1' : (sol.state === 'wounded_light' ? 'l' : (sol.state === 'wounded_critical' ? 'c' : '0'))
            )).join('');
            const pipsCls = 'sq-slot sq-pips';
            if (slotEl.className !== pipsCls || slotEl.dataset.pipsKey !== pipsKey) {
              slotEl.className = pipsCls;
              slotEl.dataset.pipsKey = pipsKey;
              slotEl.innerHTML = sq.soldiers.map((sol) => {
                const cls = sol.state === 'alive' ? 'pip-ok'
                  : (sol.state === 'wounded_light' ? 'pip-light'
                  : (sol.state === 'wounded_critical' ? 'pip-crit' : ''));
                return `<span class="sq-pip${cls ? ` ${cls}` : ''}"></span>`;
              }).join('');
            }
          }
        }

        // Stacked HP & Ammo bars
        const hf = btn.querySelector('.sq-hp-fill');
        hf.style.width = `${hpPct}%`;
        hf.className = `sq-hp-fill ${hpPct <= 25 ? 'low' : (hpPct <= 55 ? 'mid' : '')}`;

        const af = btn.querySelector('.sq-ammo-fill');
        const ammoPct = clamp(Math.round(sq.ammo), 0, 100);
        af.style.width = `${ammoPct}%`;
        af.className = `sq-ammo-fill ${ammoPct <= 0 ? 'empty' : (ammoPct < 20 ? 'low' : '')}`;
        btn.setAttribute('aria-label', `${sq.label}，${sq.aiStateText}，生命 ${hpPct}%，弹药 ${ammoPct}%，士气 ${sqMorale}%`);
      }
      if (this.rosterOpen) {
        for (const filter of document.querySelectorAll('#roster-filters button')) {
          filter.setAttribute('aria-pressed', String(this.rosterFilter === filter.dataset.group));
        }
      }
      document.getElementById('roster-empty').classList.toggle('hidden', !this.rosterOpen || shown > 0);
      // Reveal a new selection once, without pulling the strip back during a swipe.
      if (!this.rosterOpen && !this.textMode && this.rosterSelection !== this.selectedSquadId) {
        const selected = roster.querySelector('.selected');
        if (selected) {
          const r = roster.getBoundingClientRect(), b = selected.getBoundingClientRect();
          if (b.left < r.left) roster.scrollLeft += b.left - r.left;
          else if (b.right > r.right) roster.scrollLeft += b.right - r.right;
        }
        this.rosterSelection = this.selectedSquadId;
      }
    }

    // --- v1.5.2 Stealth Pure-Text Document Mode ---
    setTextMode(enabled, announce = true) {
      if (this.rosterOpen) this.setRosterOpen(false);
      if (enabled && !this.textMode) this.sfx.textOptIn = false;
      this.textMode = Boolean(enabled);
      this.sfx.sync();
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('defilade_text_mode', this.textMode ? '1' : '0');
        }
      } catch {}
      document.body?.classList.toggle('text-mode', this.textMode);
      const stage = document.getElementById('text-stage');
      if (stage) stage.classList.toggle('hidden', !this.textMode);
      const btn = document.getElementById('btn-text-mode');
      if (btn) {
        btn.textContent = this.textMode ? '地图' : '文字';
        btn.classList.toggle('active', this.textMode);
      }
      if (typeof document !== 'undefined') {
        document.title = this.textMode ? '项目进度备忘 · 实时同步' : 'Defilade · 纸上战线 v1.8.4';
      }
      this.renderLaneRoute();
      const cmdOpen = this.cmdViewMode !== 'off';
      document.getElementById('commander-drawer')?.classList.toggle('hidden', this.textMode || !cmdOpen);
      document.getElementById('ts-commander-card')?.classList.toggle('hidden', !cmdOpen);
      if (this.textMode) {
        this.toggleRadioDrawer(false);
        this.setTool('command');
        this._tsSigs = {};
        if (this.sheetOpen) this.renderReinforceSheet();
        if (cmdOpen) this.renderCommanderPanels();
        this.renderTextView(true);
        if (announce) {
          this.addRadio('event', '系统', '已切换至纯文字文档模式（按 T 或点右上角「地图」返回）', { quiet: true });
          this._tsSigs.log = '';
          this.renderTextView(true);
        }
      } else {
        this.handleResize();
        this.render();
        this.renderMinimap();
        this.renderRoster();
        this.renderHud();
        if (cmdOpen) this.renderCommanderPanels();
        if (this.sheetOpen) this.renderReinforceSheet();
        if (announce) this.postTicker('已切换回纸面战术地图视图');
      }
    }

    pickAutoStrikeTarget() {
      const spotted = this.squads
        .filter((sq) => sq.team === RED && !sq.dead && sq.spotted)
        .map((sq) => {
          const alive = this.getAliveSoldiers(sq).length;
          const prio = (sq.spec.isTank ? 100 : (sq.spec.role === 'vehicle' ? 75 : (sq.spec.role === 'aa' ? 60 : 30))) + alive * 3;
          return { sq, prio };
        })
        .sort((a, b) => b.prio - a.prio);
      if (spotted.length > 0) {
        const best = spotted[0].sq;
        const c = this.getSquadCenter(best);
        return { x: c.x, y: c.y, label: best.label, squadId: best.id };
      }
      if (this.lastSeen.size > 0) {
        const firstGhost = [...this.lastSeen.values()][0];
        return { x: firstGhost.x, y: firstGhost.y, label: firstGhost.label, squadId: null };
      }
      const targetSec = this.map.sectors.find((s) => s.owner === RED)
        || this.map.sectors.find((s) => s.owner !== BLUE)
        || this.map.sectors[0];
      if (targetSec) {
        return { x: targetSec.x, y: targetSec.y, label: targetSec.name, squadId: null };
      }
      return { x: WORLD_W * 0.62, y: WORLD_H * 0.5, label: '前线中段', squadId: null };
    }

    pickAutoFlankWaypoints(sq, tx, ty) {
      const c = this.getSquadCenter(sq);
      const dir = c.y < WORLD_H * 0.5 ? -1 : 1;
      const offset = dir * clamp(WORLD_H * 0.16, 110, 190);
      const wp1 = {
        x: clamp(lerp(c.x, tx, 0.38), 70, WORLD_W - 70),
        y: clamp(lerp(c.y, ty, 0.38) + offset, 70, WORLD_H - 70)
      };
      const wp2 = {
        x: clamp(lerp(c.x, tx, 0.72), 70, WORLD_W - 70),
        y: clamp(ty + offset * 0.55, 70, WORLD_H - 70)
      };
      return [wp1, wp2, { x: clamp(tx, 70, WORLD_W - 70), y: clamp(ty, 70, WORLD_H - 70) }];
    }

    pickAutoIedPoint() {
      const edges = this.map.roadEdges || [];
      const candidates = edges
        .filter((e) => e.pts && e.pts.length >= 2)
        .map((e) => {
          const mid = e.pts[Math.floor(e.pts.length / 2)];
          const enemyBias = (e.to === 'HQ_R' || e.from === 'HQ_R' || e.to === 'B' || e.from === 'B') ? 1 : 0;
          const occupied = this.ieds.some((m) => dist(m.x, m.y, mid.x, mid.y) < 90);
          return { x: mid.x, y: mid.y, score: (occupied ? -10 : 5) + enemyBias * 2 + (mid.x / WORLD_W) };
        })
        .sort((a, b) => b.score - a.score);
      if (candidates.length > 0) return { x: candidates[0].x, y: candidates[0].y };
      return { x: WORLD_W * 0.55, y: WORLD_H * 0.5 };
    }

    pickAutoTunnelPoint() {
      const baseX = WORLD_W * 0.52;
      const ys = [WORLD_H * 0.24, WORLD_H * 0.76, WORLD_H * 0.5];
      for (const y of ys) {
        if (!this.tunnels.some((t) => dist(t.x, t.y, baseX, y) < 160)) {
          return { x: clamp(baseX, WORLD_W * 0.11, WORLD_W * 0.91), y: clamp(y, 90, WORLD_H - 90) };
        }
      }
      return { x: WORLD_W * 0.58, y: WORLD_H * 0.3 };
    }

    getOrSelectBlueSquad() {
      let sel = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
      if (!sel) {
        sel = this.squads.find((s) => s.team === BLUE && !s.dead && !s.embarkedVehicleId)
          || this.squads.find((s) => s.team === BLUE && !s.dead);
        if (sel) this.selectedSquadId = sel.id;
      }
      return sel || null;
    }

    setTextHtmlIfChanged(key, elId, html, force) {
      const el = document.getElementById(elId);
      if (!el) return;
      if (force || this._tsSigs[key] !== html) {
        this._tsSigs[key] = html;
        el.innerHTML = html;
      }
    }

    handleTextAction(act, data = {}) {
      if (act === 'toggle-cmd-view') {
        this.setCmdViewMode(this.cmdViewMode === 'off' ? 'both' : 'off');
        return;
      }
      if (act === 'set-cmd-view') {
        this.setCmdViewMode(data.view || 'off');
        return;
      }
      if (act === 'toggle-sheet') {
        this.sheetOpen = !this.sheetOpen;
        document.getElementById('reinforce-sheet')?.classList.toggle('hidden', !this.sheetOpen);
        document.getElementById('act-reinforce')?.classList.toggle('open', this.sheetOpen);
        if (this.sheetOpen) this.renderReinforceSheet();
        return;
      }
      if (act === 'start-wave-now') {
        if (this.mode === 'defense' && this.prepTimer > 0) {
          this.prepTimer = 0.05;
          this.supply.blue += 25;
          this.postTicker('提前接敌奖励 +25 补给！');
        }
        this.renderTextView(true);
        return;
      }
      if (act === 'log-filter') {
        this.textLogFilter = data.filter || 'all';
        document.querySelectorAll('#ts-log-filters .ts-fbtn').forEach((b) => {
          b.classList.toggle('active', b.dataset.filter === this.textLogFilter);
        });
        this._tsSigs.log = '';
        this.renderTextView(true);
        return;
      }
      if (act === 'select-squad') {
        const id = Number(data.id);
        if (this.squads.some((s) => s.id === id && s.team === BLUE && !s.dead)) {
          this.selectedSquadId = id;
          this.updateContextActionButtons();
          this.renderTextView(true);
        }
        return;
      }
      if (act === 'coordinated-assault' || act === 'rally-all') {
        const laneSt = this.getLaneFrontlineState();
        const targetSec = laneSt
          ? (laneSt.blueTargetIdx >= 0 ? this.map.sectors[laneSt.blueTargetIdx] : null)
          : (this.map.sectors.find((s) => s.id === 'B' && s.owner !== BLUE)
            || this.map.sectors.find((s) => s.owner !== BLUE)
            || this.map.sectors.find((s) => s.id === 'B')
            || this.map.sectors[0]);
        const tx = targetSec ? targetSec.x : this.map.hqs.red.x;
        const ty = targetSec ? targetSec.y : this.map.hqs.red.y;
        this.orderCoordinatedAssault(BLUE, tx, ty, true);
        this.renderTextView(true);
        return;
      }
      if (act === 'retreat-rescue-all') {
        this.orderRetreatRescue(BLUE, null, true);
        this.renderTextView(true);
        return;
      }
      if (act === 'retreat-rescue-sel') {
        const sq = this.getOrSelectBlueSquad();
        this.orderRetreatRescue(BLUE, sq || null, true);
        this.renderTextView(true);
        return;
      }

      const sel = this.getOrSelectBlueSquad();
      if (!sel) {
        this.postTicker('当前无可用己方小队');
        this.renderTextView(true);
        return;
      }

      if (act === 'assault-enemy-hq') {
        this.issueSquadMove(sel, this.map.hqs.red.x, this.map.hqs.red.y, 'move');
        this.postTicker(`${sel.label} 正在向敌方 HQ 发起最终突破！`);
        this.sfx.play('pencil');
      } else if (act === 'move-sector' || act === 'flank-sector') {
        const sec = this.map.sectors.find((s) => s.id === data.id);
        if (!sec) return;
        if (act === 'flank-sector') {
          const wps = this.pickAutoFlankWaypoints(sel, sec.x, sec.y);
          this.issueSquadMove(sel, sec.x, sec.y, 'move', null, null, wps);
          this.postTicker(`${sel.label} 已执行侧翼包抄，目标「${sec.name}」`);
        } else {
          this.issueSquadMove(sel, sec.x, sec.y, 'move');
          this.postTicker(`${sel.label} 正在推进至「${sec.name}」`);
        }
        this.sfx.play('pencil');
      } else if (act === 'contest-airdrop') {
        const drop = (this.airdrops || []).find((d) => d.id === Number(data.id));
        if (drop) {
          this.issueSquadMove(sel, drop.x, drop.y, 'move');
          this.postTicker(`${sel.label} 全速前去抢占空投（${drop.grid}）`);
          this.sfx.play('pencil');
        }
      } else if (act === 'attack-enemy') {
        const enemy = this.squads.find((s) => s.id === Number(data.id) && s.team === RED && !s.dead);
        if (enemy) {
          const ec = this.getSquadCenter(enemy);
          this.issueSquadMove(sel, ec.x, ec.y, 'attack', enemy.id);
          this.emitFactionRadio('soldier', sel.label, 'attack', `→ ${enemy.label}`, 2);
          this.sfx.play('pencil');
        }
      } else if (act === 'scout-ghost') {
        const gx = clamp(Number(data.x) || WORLD_W * 0.5, 60, WORLD_W - 60);
        const gy = this.clampWorldY(Number(data.y) || WORLD_H * 0.5, 60);
        this.issueSquadMove(sel, gx, gy, 'move');
        this.postTicker(`${sel.label} 正在前往残影坐标 (${worldToGridCode(gx, gy)}) 侦察`);
      } else if (act === 'context-action') {
        this.triggerContextAction();
      } else if (act === 'special-action') {
        if (this.playerFactionId === 'rebels') {
          const pt = this.pickAutoIedPoint();
          this.tryPlaceIED(pt.x, pt.y);
        } else {
          this.triggerSelectedSmoke();
        }
      } else if (act === 'launch-recon') {
        if (sel.spec.role === 'recon' && sel.droneStock > 0 && sel.droneCd <= 0) {
          const fogSec = this.map.sectors.find((s) => s.owner !== BLUE && !this.isWorldPointVisibleToBlue(s.x, s.y))
            || this.map.sectors.find((s) => s.owner !== BLUE)
            || { x: this.map.hqs.red.x - 160, y: this.map.hqs.red.y };
          this.launchReconDrone(sel, fogSec.x, fogSec.y, true);
        }
      } else if (act === 'launch-fpv') {
        if (sel.spec.role === 'recon' && sel.droneStock > 0 && sel.droneCd <= 0) {
          const tgt = this.pickAutoStrikeTarget();
          this.launchFpvDrone(sel, tgt.x, tgt.y, tgt.squadId, true);
        }
      } else if (act === 'embark-nearest') {
        if (!sel.spec.armor && sel.spec.role !== 'vehicle' && !sel.embarkedVehicleId) {
          const c = this.getSquadCenter(sel);
          const carrier = this.squads
            .filter((s) => s.team === BLUE && !s.dead && s.spec.canCarry && !s.passengerSquadId && s.id !== sel.id)
            .sort((a, b) => {
              const ca = this.getSquadCenter(a), cb = this.getSquadCenter(b);
              return dist(c.x, c.y, ca.x, ca.y) - dist(c.x, c.y, cb.x, cb.y);
            })[0];
          if (carrier) {
            const vc = this.getSquadCenter(carrier);
            this.issueSquadMove(sel, vc.x, vc.y, 'embark', null, null, []);
            sel.embarkTargetId = carrier.id;
            this.postTicker(`${sel.label} 正在登乘 ${carrier.label}`);
            this.sfx.play('pencil');
          }
        }
      } else if (act === 'repair-nearest') {
        if (sel.spec.canRepair) {
          const c = this.getSquadCenter(sel);
          const dmgVeh = this.squads
            .filter((s) => {
              if (s.team !== BLUE || s.dead || s.spec.role !== 'vehicle') return false;
              const sol = s.soldiers.find((m) => m.state === 'alive');
              return sol && sol.hp < sol.maxHp;
            })
            .sort((a, b) => {
              const ca = this.getSquadCenter(a), cb = this.getSquadCenter(b);
              return dist(c.x, c.y, ca.x, ca.y) - dist(c.x, c.y, cb.x, cb.y);
            })[0];
          if (dmgVeh) {
            const vc = this.getSquadCenter(dmgVeh);
            this.issueSquadMove(sel, vc.x, vc.y, 'move');
            this.postTicker(`${sel.label} 前往抢修 ${dmgVeh.label}`);
            this.sfx.play('pencil');
          }
        }
      } else if (act === 'call-resupply') {
        const sc = this.getSquadCenter(sel);
        this.dispatchFrontlineResupply(BLUE, sc.x, sc.y, true);
      } else if (act === 'go-crate') {
        const crate = (this.supplyCrates || []).find((c) => c.id === Number(data.id) && c.team === BLUE);
        if (crate) {
          this.issueSquadMove(sel, crate.x, crate.y, 'move');
          this.postTicker(`${sel.label} 正在前往弹药补给箱 (${crate.grid}) 补弹`);
          this.sfx.play('pencil');
        }
      } else if (act === 'enter-bunker') {
        if (sel.spec.armor || sel.spec.role === 'vehicle' || sel.embarkedVehicleId) {
          this.postTicker(`${sel.label} 无法进入堡垒（需下车步兵小队）`);
        } else {
          const allBunkers = (this.map?.buildings || []).filter((b) => (b.kind === 'bunker_perm' || b.kind === 'bunker_field') && b.state !== 'rubble');
          const sc = this.getSquadCenter(sel);
          const bldg = (data.id ? allBunkers.find((b) => b.id === Number(data.id)) : null)
            || allBunkers
              .filter((b) => !(b.occupants || []).some((id) => this.squads.some((q) => q.id === id && !q.dead && q.team === RED)))
              .sort((a, b) => dist(sc.x, sc.y, a.x + a.w / 2, a.y + a.h / 2) - dist(sc.x, sc.y, b.x + b.w / 2, b.y + b.h / 2))[0];
          if (!bldg) {
            this.postTicker('当前无可进驻堡垒');
          } else {
            const enemyOcc = (bldg.occupants || []).map((id) => this.squads.find((q) => q.id === id && !q.dead && q.team !== sel.team)).find(Boolean);
            if (enemyOcc) {
              const ec = this.getSquadCenter(enemyOcc);
              this.issueSquadMove(sel, ec.x, ec.y, 'attack', enemyOcc.id);
              this.emitFactionRadio('soldier', sel.label, 'attack', `→ ${bldg.label}(${enemyOcc.label})`, 2);
            } else {
              this.issueSquadMove(sel, bldg.x + bldg.w / 2, bldg.y + bldg.h / 2, 'garrison', null, bldg.id);
              if (!bldg.occupants.includes(sel.id)) bldg.occupants.push(sel.id);
              this.postTicker(`${sel.label} 正前往进驻「${bldg.label}」`);
              this.sfx.play('pencil');
            }
          }
        }
      } else if (act === 'build-bunker') {
        const eng = sel.spec.canRepair && !sel.embarkedVehicleId
          ? sel
          : this.squads.find((s) => s.team === BLUE && !s.dead && s.spec.canRepair && !s.embarkedVehicleId);
        if (!eng) {
          this.postTicker('需拥有下车工兵小队才能修筑野战地堡');
        } else {
          const ec = this.getSquadCenter(eng);
          const offsets = [[0, 0], [38, 0], [-38, 0], [0, 38], [0, -38]];
          let px = ec.x, py = ec.y;
          for (const [ox, oy] of offsets) {
            const cx = clamp(ec.x + ox, 85, WORLD_W - 85);
            const cy = clamp(ec.y + oy, 75, WORLD_H - 75);
            if (!this.map.buildings.some((b) => b.state !== 'rubble' && dist(b.x + b.w / 2, b.y + b.h / 2, cx, cy) < 48)) {
              px = cx; py = cy; break;
            }
          }
          this.orderFieldBunker(eng, px, py, true);
        }
      } else if (act === 'retreat-hq') {
        const hq = this.map.hqs.blue;
        this.issueSquadMove(sel, clamp(hq.x + 70, 60, WORLD_W - 60), hq.y, 'move');
        this.postTicker(`${sel.label} 正在回撤至指挥部补给点`);
      }
      this.renderTextView(true);
    }

    renderTextView(force = false) {
      const stage = document.getElementById('text-stage');
      if (!stage) return;

      const preset = this.getMapPreset();
      const modeName = this.mode === 'grand' ? '大兵团' : (this.mode === 'defense' ? '阵地死守' : (this.mode === 'lane' ? '单线走廊' : '前线争夺'));
      const themeName = this.map?.themeName || '标准地形';
      const copilotTxt = this.copilot && this.blueCommander
        ? ` · 托管:${POSTURE_LABELS[this.blueCommander.posture] || '开局抢点'}`
        : '';
      const metaText = `${modeName} · ${preset.name}(${this.mapSeed}) · ${themeName} · ${formatClock(this.elapsed)}${copilotTxt}`;
      const metaEl = document.getElementById('ts-meta');
      if (metaEl && metaEl.textContent !== metaText) metaEl.textContent = metaText;
      const waveBtn = document.getElementById('ts-btn-wave');
      if (waveBtn) waveBtn.classList.toggle('hidden', !(this.mode === 'defense' && this.prepTimer > 0));

      // 1. Sectors & Airdrops
      let blueSec = 0, redSec = 0, neuSec = 0;
      const laneSt = this.getLaneFrontlineState();
      const secRows = (this.map?.sectors || []).map((s, idx) => {
        if (s.owner === BLUE) blueSec++;
        else if (s.owner === RED) redSec++;
        else neuSec++;
        const ownTxt = s.owner === BLUE ? '我方' : (s.owner === RED ? '敌方' : '中立');
        const ownCls = s.owner === BLUE ? 'own-blue' : (s.owner === RED ? 'own-red' : '');
        const capTxt = (s.capture > -99 && s.capture < 99 && Math.abs(s.capture) >= 5) ? ` ${Math.round(s.capture)}%` : '';
        const cutTxt = (s.owner === BLUE && !s.connected?.blue) ? '<span class="ts-tag warn">断补</span>' : '';
        const isActiveLane = laneSt ? (idx === laneSt.blueTargetIdx || idx === laneSt.redTargetIdx) : false;
        const laneTag = laneSt ? (isActiveLane ? '<span class="ts-tag drop">交战</span>' : '<span class="ts-tag slow">锁定</span>') : '';
        const flankBtn = laneSt ? '' : `<button class="ts-btn" type="button" data-act="flank-sector" data-id="${escapeHtml(s.id)}">包抄</button>`;
        return `<div class="ts-row">
          <div class="ts-row-main">
            <strong>[${escapeHtml(s.id)}] ${escapeHtml(s.name)}</strong>
            <span class="ts-sub num">(${worldToGridCode(s.x, s.y)})</span>
            <span class="ts-tag ${ownCls}">${ownTxt}${capTxt}</span>${cutTxt}${laneTag}
          </div>
          <div class="ts-row-acts">
            <button class="ts-btn" type="button" data-act="move-sector" data-id="${escapeHtml(s.id)}">推进</button>
            ${flankBtn}
          </div>
        </div>`;
      });
      if (laneSt?.blueCanHitHq) {
        const hqProg = Math.round(this.hqAssault?.red || 0);
        secRows.push(`<div class="ts-row alert">
          <div class="ts-row-main">
            <span class="ts-tag drop">突破敌HQ</span>
            <strong>[HQ] 敌方指挥部</strong>
            <span class="ts-sub num">(${worldToGridCode(this.map.hqs.red.x, this.map.hqs.red.y)})</span>
            <span class="ts-tag own-blue">进度 ${hqProg}%</span>
          </div>
          <div class="ts-row-acts">
            <button class="ts-btn primary" type="button" data-act="assault-enemy-hq">冲锋突破</button>
          </div>
        </div>`);
      }
      const drops = this.airdrops || [];
      const dropRows = drops.map((d) => {
        const stateTxt = d.phase === 'falling'
          ? `降落 ${Math.ceil(d.fallTimer)}s`
          : `已落地 · 剩${Math.ceil(d.life)}s · 进度${Math.round(d.capture)}%`;
        const bonusTxt = this.mode === 'defense' ? `+${d.supplyBonus}补给` : `+${d.scoreBonus}分/+${d.supplyBonus}补给`;
        return `<div class="ts-row alert">
          <div class="ts-row-main">
            <span class="ts-tag drop">空投</span>
            <strong class="num">${escapeHtml(d.grid)}</strong>
            <span class="ts-sub">${stateTxt}</span>
            <span class="ts-tag">${bonusTxt}</span>
          </div>
          <div class="ts-row-acts">
            <button class="ts-btn primary" type="button" data-act="contest-airdrop" data-id="${d.id}">抢占</button>
          </div>
        </div>`;
      });
      const crates = (this.supplyCrates || []).filter((c) => c.team === BLUE);
      const crateRows = crates.map((c) => `<div class="ts-row">
        <div class="ts-row-main">
          <span class="ts-tag own-blue">弹药箱</span>
          <strong class="num">${escapeHtml(c.grid)}</strong>
          <span class="ts-sub num">剩${c.charges}次 · ${Math.ceil(c.life)}s</span>
        </div>
        <div class="ts-row-acts">
          <button class="ts-btn" type="button" data-act="go-crate" data-id="${c.id}">去补弹</button>
        </div>
      </div>`);
      const manualTrucks = (this.supplyTrucks || []).filter((tr) => tr.team === BLUE && tr.manual);
      const truckRows = manualTrucks.map((tr) => `<div class="ts-row">
        <div class="ts-row-main">
          <span class="ts-tag">补给车在途</span>
          <span class="ts-sub num">→ ${escapeHtml(tr.grid || worldToGridCode(tr.destX, tr.destY))}</span>
        </div>
      </div>`);
      const bunkers = (this.map?.buildings || []).filter((b) => (b.kind === 'bunker_perm' || b.kind === 'bunker_field') && b.state !== 'rubble');
      const bunkerRows = bunkers.map((b) => {
        const ownTxt = b.owner === BLUE ? '我方' : (b.owner === RED ? '敌方' : '中立');
        const ownCls = b.owner === BLUE ? 'own-blue' : (b.owner === RED ? 'own-red' : '');
        const hpPct = clamp(Math.round((b.hp / Math.max(1, b.maxHp)) * 100), 0, 100);
        const kindTxt = b.kind === 'bunker_perm' ? '永备堡垒' : '野战地堡';
        const occTxt = (b.occupants || []).length > 0 ? '有人驻守' : '空置';
        return `<div class="ts-row">
          <div class="ts-row-main">
            <span class="ts-tag bunker">${kindTxt}</span>
            <strong>${escapeHtml(b.label || kindTxt)}</strong>
            <span class="ts-sub num">(${worldToGridCode(b.x + b.w / 2, b.y + b.h / 2)})</span>
            <span class="ts-tag ${ownCls}">${ownTxt}</span>
            <span class="ts-sub num">HP${hpPct}% · ${occTxt}</span>
          </div>
          <div class="ts-row-acts">
            <button class="ts-btn" type="button" data-act="enter-bunker" data-id="${b.id}">进堡垒</button>
          </div>
        </div>`;
      });
      const secSumEl = document.getElementById('ts-sec-summary');
      const secSumTxt = `我方 ${blueSec} / 中立 ${neuSec} / 敌方 ${redSec}${bunkers.length ? ` · 堡垒 ${bunkers.length}` : ''}${drops.length ? ` · 空投 ${drops.length}` : ''}${crates.length ? ` · 弹药箱 ${crates.length}` : ''}`;
      if (secSumEl && secSumEl.textContent !== secSumTxt) secSumEl.textContent = secSumTxt;
      this.setTextHtmlIfChanged('sectors', 'ts-sectors', [...dropRows, ...crateRows, ...truckRows, ...bunkerRows, ...secRows].join('') || '<div class="ts-empty">暂无节点数据</div>', force);

      // 2. Enemies & Contacts
      const spotted = this.squads
        .filter((sq) => sq.team === RED && !sq.dead && sq.spotted)
        .sort((a, b) => ((b.spec.isTank ? 2 : (b.spec.role === 'vehicle' ? 1 : 0)) - (a.spec.isTank ? 2 : (a.spec.role === 'vehicle' ? 1 : 0))))
        .slice(0, 12);
      const ghosts = [...this.lastSeen.values()].slice(0, 4);
      const enemySumEl = document.getElementById('ts-enemy-summary');
      const enemySumTxt = `目视 ${spotted.length}${ghosts.length ? ` / 残影 ${ghosts.length}` : ''}`;
      if (enemySumEl && enemySumEl.textContent !== enemySumTxt) enemySumEl.textContent = enemySumTxt;
      const enemyRows = [];
      for (const sq of spotted) {
        const c = this.getSquadCenter(sq);
        const alive = this.getAliveSoldiers(sq).length;
        const maxTotalHp = Math.max(1, sq.spec.count * sq.spec.hp);
        let curHp = 0;
        for (const sol of sq.soldiers) {
          if (sol.state === 'alive') curHp += sol.hp;
        }
        const hpPct = clamp(Math.round((curHp / maxTotalHp) * 100), 0, 100);
        enemyRows.push(`<div class="ts-row">
          <div class="ts-row-main">
            <strong>${escapeHtml(sq.label)}</strong>
            <span class="ts-sub num">(${worldToGridCode(c.x, c.y)})</span>
            <span class="ts-tag own-red">${escapeHtml(sq.aiStateText)}</span>
            <span class="ts-sub num">血${hpPct}% · ${alive}/${sq.spec.count}</span>
          </div>
          <div class="ts-row-acts">
            <button class="ts-btn" type="button" data-act="attack-enemy" data-id="${sq.id}">集火</button>
          </div>
        </div>`);
      }
      for (const g of ghosts) {
        enemyRows.push(`<div class="ts-row">
          <div class="ts-row-main">
            <span class="ts-tag">残影 ?</span>
            <span>${escapeHtml(g.label)}</span>
            <span class="ts-sub num">(${worldToGridCode(g.x, g.y)}) · ${Math.ceil(g.t)}s</span>
          </div>
          <div class="ts-row-acts">
            <button class="ts-btn" type="button" data-act="scout-ghost" data-x="${Math.round(g.x)}" data-y="${Math.round(g.y)}">侦察</button>
          </div>
        </div>`);
      }
      this.setTextHtmlIfChanged('enemies', 'ts-enemies', enemyRows.join('') || '<div class="ts-empty">当前视野内暂无敌情接触（可推进或放飞侦察机）</div>', force);

      // 3. Squads & Selected Command Bar
      const blueSquads = this.squads.filter((s) => s.team === BLUE && !s.dead);
      const maxSquads = this.getMaxSquads(BLUE, false);
      const sqSumEl = document.getElementById('ts-squad-summary');
      const sqSumTxt = `编制 ${blueSquads.length}/${maxSquads}`;
      if (sqSumEl && sqSumEl.textContent !== sqSumTxt) sqSumEl.textContent = sqSumTxt;

      let sel = blueSquads.find((s) => s.id === this.selectedSquadId);
      if (!sel && blueSquads.length > 0) {
        sel = blueSquads.find((s) => !s.embarkedVehicleId) || blueSquads[0];
        this.selectedSquadId = sel.id;
      }

      let cmdHtml = '<span class="ts-empty">当前暂无可用小队，请点右上角「增援 / 支援」</span>';
      if (sel) {
        const sc = this.getSquadCenter(sel);
        const sMaxHp = Math.max(1, sel.spec.count * sel.spec.hp);
        let sCurHp = 0;
        for (const sol of sel.soldiers) {
          if (sol.state === 'alive') sCurHp += sol.hp;
        }
        const sHpPct = clamp(Math.round((sCurHp / sMaxHp) * 100), 0, 100);
        const rcd = this.resupplyCd?.blue || 0;
        const rDis = (this.supply.blue < RESUPPLY_COST || rcd > 0) ? ' disabled' : '';
        const rLbl = rcd > 0 ? `补给(${Math.ceil(rcd)}s)` : `呼叫补给(${RESUPPLY_COST})`;
        const buttons = [];
        buttons.push(`<button class="ts-btn" type="button" data-act="call-resupply"${rDis}>${rLbl}</button>`);
        buttons.push(`<button class="ts-btn" type="button" data-act="retreat-rescue-sel">掩护撤救</button>`);
        buttons.push(`<button class="ts-btn" type="button" data-act="retreat-hq">回撤补给</button>`);
        if (this.playerFactionId === 'rebels') {
          buttons.push(`<button class="ts-btn" type="button" data-act="special-action">公路IED(25)</button>`);
        } else {
          buttons.push(`<button class="ts-btn" type="button" data-act="special-action">烟雾</button>`);
        }
        if (sel.spec.role === 'recon') {
          const dis = sel.droneStock <= 0 || sel.droneCd > 0 ? ' disabled' : '';
          buttons.push(`<button class="ts-btn" type="button" data-act="launch-recon"${dis}>放侦察机(${sel.droneStock})</button>`);
          buttons.push(`<button class="ts-btn" type="button" data-act="launch-fpv"${dis}>放FPV(${sel.droneStock})</button>`);
        } else if (sel.passengerSquadId) {
          buttons.push(`<button class="ts-btn" type="button" data-act="context-action">步兵下车</button>`);
        } else if (!sel.spec.armor && sel.spec.role !== 'vehicle' && !sel.embarkedVehicleId) {
          buttons.push(`<button class="ts-btn" type="button" data-act="context-action">挖战壕</button>`);
          const openBunkers = bunkers.filter((b) => !(b.occupants || []).some((id) => this.squads.some((q) => q.id === id && !q.dead && q.team === RED)));
          const nearBunker = openBunkers
            .filter((b) => dist(sc.x, sc.y, b.x + b.w / 2, b.y + b.h / 2) <= 220)
            .sort((a, b) => dist(sc.x, sc.y, a.x + a.w / 2, a.y + a.h / 2) - dist(sc.x, sc.y, b.x + b.w / 2, b.y + b.h / 2))[0]
            || openBunkers.find((b) => (b.occupants || []).length === 0);
          if (nearBunker) {
            buttons.push(`<button class="ts-btn" type="button" data-act="enter-bunker" data-id="${nearBunker.id}">进堡垒</button>`);
          }
          if (blueSquads.some((s) => s.spec.canCarry && !s.passengerSquadId && s.id !== sel.id)) {
            buttons.push(`<button class="ts-btn" type="button" data-act="embark-nearest">登乘载具</button>`);
          }
        }
        if (sel.spec.canRepair && !sel.embarkedVehicleId) {
          const blueFieldBunkers = (this.map?.buildings || []).filter((b) => b.kind === 'bunker_field' && b.owner === BLUE && b.state !== 'rubble').length;
          const buildDis = (this.supply.blue < BUNKER_COST || blueFieldBunkers >= MAX_FIELD_BUNKERS) ? ' disabled' : '';
          buttons.push(`<button class="ts-btn" type="button" data-act="build-bunker"${buildDis}>建地堡(${BUNKER_COST})</button>`);
          if (blueSquads.some((s) => s.spec.role === 'vehicle' && s.soldiers.some((m) => m.state === 'alive' && m.hp < m.maxHp))) {
            buttons.push(`<button class="ts-btn" type="button" data-act="repair-nearest">抢修载具</button>`);
          }
        }
        cmdHtml = `<span><strong>${escapeHtml(sel.label)}</strong> <span class="num">(${worldToGridCode(sc.x, sc.y)}) · 血${sHpPct}% · 弹${Math.round(sel.ammo)}% · 士${Math.round(sel.morale ?? 100)}%</span></span>${buttons.join('')}`;
      }
      this.setTextHtmlIfChanged('cmd', 'ts-cmd-bar', cmdHtml, force);

      const sqRows = blueSquads.map((sq, idx) => {
        const c = this.getSquadCenter(sq);
        const aliveSols = this.getAliveSoldiers(sq);
        const alive = aliveSols.length;
        const wounded = sq.soldiers.filter((s) => s.state === 'wounded_light' || s.state === 'wounded_critical').length;
        const maxTotalHp = Math.max(1, sq.spec.count * sq.spec.hp);
        let curHp = 0;
        for (const sol of sq.soldiers) {
          if (sol.state === 'alive') curHp += sol.hp;
          else if (sol.state === 'wounded_light') curHp += sol.maxHp * 0.25;
          else if (sol.state === 'wounded_critical') curHp += sol.maxHp * 0.1;
        }
        const hpPct = clamp(Math.round((curHp / maxTotalHp) * 100), 0, 100);
        const sqMorale = Math.round(sq.morale ?? 100);
        const sqPanicked = !sq.spec.armor && sqMorale <= 35;
        const minMob = aliveSols.length > 0 ? Math.min(...aliveSols.map((s) => this.getSoldierMobilityFactor(s))) : 1.0;
        const slowTag = minMob < 0.95 ? `<span class="ts-tag slow">${sq.spec.role === 'vehicle' ? '动力受损' : '负伤减速'}</span>` : '';
        const speechSol = sq.soldiers.find((s) => s.state !== 'dead' && !s.embarked && s.speech && s.speechTimer > 0);
        const thoughtSol = speechSol ? null : sq.soldiers.find((s) => s.state === 'alive' && s.thought && s.thoughtTimer > 0);
        const thoughtHtml = speechSol
          ? `<span class="ts-thought">· ${escapeHtml(speechSol.fullName || speechSol.name || '士兵')}：「${escapeHtml(stripStealthEmoji(speechSol.speech))}」</span>`
          : (thoughtSol ? `<span class="ts-thought">· ${escapeHtml(stripStealthEmoji(thoughtSol.thought))}</span>` : '');
        const cargoSq = sq.passengerSquadId ? this.squads.find((o) => o.id === sq.passengerSquadId) : null;
        const countTxt = cargoSq ? `载:${escapeHtml(cargoSq.label)}` : `${alive}/${sq.spec.count}`;
        const alertCls = (wounded > 0 || sq.ammo < 20 || sq.routed || sqPanicked) ? ' alert' : '';
        const selCls = sq.id === this.selectedSquadId ? ' selected' : '';
        return `<div class="ts-row clickable${selCls}${alertCls}" role="button" tabindex="0" data-act="select-squad" data-id="${sq.id}">
          <div class="ts-row-main">
            <span class="ts-sub num">#${idx + 1}</span>
            <strong>${escapeHtml(sq.label)}</strong>
            <span class="ts-sub num">(${worldToGridCode(c.x, c.y)})</span>
            <span class="ts-tag">${escapeHtml(sq.aiStateText)}</span>${slowTag}
            <span class="ts-sub num">血${hpPct}% 弹${Math.round(sq.ammo)}% 士${sqMorale}% ${countTxt}${wounded > 0 ? ` 伤${wounded}` : ''}</span>
            ${thoughtHtml}
          </div>
        </div>`;
      });
      this.setTextHtmlIfChanged('squads', 'ts-squad-list', sqRows.join('') || '<div class="ts-empty">暂无存活部队</div>', force);

      // 4. Filtered Live War Log (newest on top)
      const items = this.readRadio(this.textLogFilter);
      const logRows = [];
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const cleanSpk = stripStealthEmoji(it.speaker || '记录') || '记录';
        const cleanTxt = stripStealthEmoji(it.text || '');
        const repeat = it.count > 1 ? ` ×${Number(it.count)}` : '';
        logRows.push(`<div class="ts-log-item${it.urgent ? ' urgent' : ''}"><span class="ts-log-time">${escapeHtml(it.time)}</span><span class="ts-log-spk">${escapeHtml(cleanSpk)}:</span><span>${escapeHtml(cleanTxt)}${repeat}</span></div>`);
      }
      this.setTextHtmlIfChanged('log', 'ts-log-list', logRows.join('') || '<div class="ts-empty">暂无记录</div>', force);
      if (this.cmdViewMode !== 'off') this.renderCommanderPanels();
    }
  }

  window.addEventListener('DOMContentLoaded', () => { window.__defiladeGame = new DefiladeGame(); });
})();
