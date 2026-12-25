(() => {
  'use strict';

  const WORLD_W = 1600;
  const WORLD_H = 1000;
  const TRENCH_COST = 8;
  const TRENCH_SEG_LEN = 28;
  const GRID_COLS = 16;
  const GRID_ROWS = 10;
  const BLUE = 'blue';
  const RED = 'red';

  const COLORS = {
    paper: '#f2ead7',
    paperWarm: '#e7dcc2',
    ink: '#23201b',
    inkSoft: 'rgba(35, 32, 27, 0.55)',
    inkGrid: 'rgba(92, 78, 56, 0.16)',
    contour: 'rgba(105, 86, 58, 0.25)',
    contourMajor: 'rgba(95, 75, 48, 0.4)',
    road: '#d9cbb0',
    roadEdge: 'rgba(96, 80, 56, 0.35)',
    blue: '#1e5a96',
    blueFill: 'rgba(30, 90, 150, 0.18)',
    red: '#b53328',
    redFill: 'rgba(181, 51, 40, 0.18)',
    olive: '#3a6b48',
    rust: '#a65e1a',
    trenchEarth: '#7a6244',
    trenchDark: '#4a3a26',
    netColor: '#2c4230'
  };

  // --- Factions & Unit Definitions ---
  const FACTIONS = {
    west: {
      id: 'west',
      name: '西方联军',
      netCost: 25,
      support: {
        id: 'mortar',
        name: '迫击炮齐射',
        cost: 55,
        cooldown: 16,
        desc: '3发精准破片弹'
      },
      roster: [
        { type: 'rifle', name: '步兵班', nato: '✕', cost: 40, desc: '5人·掩体/发烟/手雷' },
        { type: 'medic', name: '担架医疗', nato: '+', cost: 35, desc: '2人·担架/拖拽/绳救' },
        { type: 'at', name: '标枪反甲', nato: '△', cost: 55, desc: '3人·远程反载具' },
        { type: 'drone', name: 'FPV班', nato: '◇', cost: 50, desc: '2人·自杀无人机' },
        { type: 'ifv', name: '斯特赖克', nato: '▭', cost: 95, desc: '轮战·重火力+移动掩体' }
      ],
      initial: ['rifle', 'rifle', 'medic', 'at']
    },
    east: {
      id: 'east',
      name: '东方重装',
      netCost: 15,
      support: {
        id: 'barrage',
        name: '重炮弹幕',
        cost: 60,
        cooldown: 18,
        desc: '5发大范围覆盖'
      },
      roster: [
        { type: 'rifle', name: '摩步班', nato: '✕', cost: 38, desc: '5人·稳健推进' },
        { type: 'engineer', name: '工兵挖壕', nato: 'E', cost: 40, desc: '3人·双倍掘壕·防空网' },
        { type: 'mg', name: '重机枪组', nato: 'H', cost: 48, desc: '3人·强压制火力' },
        { type: 'drone', name: 'FPV班', nato: '◇', cost: 50, desc: '2人·猎杀装甲' },
        { type: 'bmp', name: 'BMP步战', nato: '▭', cost: 100, desc: '重装·炮弹+机枪' }
      ],
      initial: ['rifle', 'engineer', 'mg', 'medic']
    },
    rebels: {
      id: 'rebels',
      name: '叛军游击',
      netCost: 20,
      support: {
        id: 'ied_swarm',
        name: '无人车突击',
        cost: 50,
        cooldown: 15,
        desc: '释放2辆爆破无人车'
      },
      roster: [
        { type: 'guerrilla', name: '游击小队', nato: '╱', cost: 30, desc: '6人·高机动·地道渗透' },
        { type: 'medic', name: '战地救护', nato: '+', cost: 32, desc: '2人·担架/拖拽/绳救' },
        { type: 'rpg', name: 'RPG伏击', nato: '∠', cost: 42, desc: '3人·近中程反装甲' },
        { type: 'ugv', name: '自爆车组', nato: '◎', cost: 48, desc: '2人·地面自爆无人车' },
        { type: 'technical', name: '武装皮卡', nato: 'T', cost: 68, desc: '高速·机枪+车载RPG' }
      ],
      initial: ['guerrilla', 'guerrilla', 'rpg', 'medic']
    }
  };

  const UNIT_SPECS = {
    rifle:     { name: '步兵班', nato: '✕', count: 5, hp: 100, speed: 62, range: 175, dmg: 11, fireRate: 0.9, supDmg: 10, role: 'infantry', grenades: 3, smokes: 2, digRate: 1.0 },
    guerrilla: { name: '游击小队', nato: '╱', count: 6, hp: 82,  speed: 74, range: 155, dmg: 9.5, fireRate: 0.85, supDmg: 8, role: 'infantry', grenades: 3, smokes: 2, digRate: 0.9 },
    engineer:  { name: '工兵挖壕', nato: 'E', count: 3, hp: 96,  speed: 60, range: 145, dmg: 9, fireRate: 1.0, supDmg: 8, role: 'engineer', grenades: 2, smokes: 2, digRate: 2.3 },
    medic:     { name: '担架医疗', nato: '+', count: 2, hp: 95,  speed: 72, range: 115, dmg: 6, fireRate: 1.1, supDmg: 4, role: 'medic', grenades: 0, smokes: 3, digRate: 0.5 },
    mg:        { name: '重机枪组', nato: 'H', count: 3, hp: 105, speed: 46, range: 235, dmg: 14, fireRate: 0.42, supDmg: 22, role: 'infantry', grenades: 1, smokes: 1, digRate: 0.7 },
    at:        { name: '标枪反甲', nato: '△', count: 3, hp: 92,  speed: 55, range: 260, dmg: 10, atDmg: 58, fireRate: 1.4, atCooldown: 4.5, supDmg: 7, role: 'at', grenades: 1, smokes: 1, digRate: 0.6 },
    rpg:       { name: 'RPG伏击', nato: '∠', count: 3, hp: 85,  speed: 66, range: 195, dmg: 9, atDmg: 48, fireRate: 1.15, atCooldown: 3.4, supDmg: 7, role: 'at', grenades: 2, smokes: 1, digRate: 0.7 },
    drone:     { name: 'FPV班', nato: '◇', count: 2, hp: 78,  speed: 58, range: 130, dmg: 7, fireRate: 1.2, supDmg: 4, role: 'drone_op', droneType: 'fpv', droneStock: 3, droneCd: 8.5, digRate: 0.4 },
    ugv:       { name: '自爆车组', nato: '◎', count: 2, hp: 80,  speed: 58, range: 130, dmg: 7, fireRate: 1.2, supDmg: 4, role: 'drone_op', droneType: 'ugv', droneStock: 3, droneCd: 7.5, digRate: 0.5 },
    ifv:       { name: '斯特赖克', nato: '▭', count: 1, hp: 420, speed: 78, range: 255, dmg: 22, atDmg: 30, fireRate: 0.52, supDmg: 18, role: 'vehicle', armor: true, radius: 17 },
    bmp:       { name: 'BMP步战', nato: '▭', count: 1, hp: 460, speed: 68, range: 245, dmg: 26, atDmg: 36, fireRate: 0.62, supDmg: 20, role: 'vehicle', armor: true, radius: 18 },
    technical: { name: '武装皮卡', nato: 'T', count: 1, hp: 230, speed: 108, range: 210, dmg: 15, atDmg: 34, fireRate: 0.48, atCooldown: 3.8, supDmg: 12, role: 'vehicle', armor: false, radius: 14 }
  };

  // --- Utilities ---
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const angleTo = (x1, y1, x2, y2) => Math.atan2(y2 - y1, x2 - x1);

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
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return true;
    }
    return false;
  }

  // --- Lightweight Web Audio Foley ---
  class SoundFX {
    constructor() {
      this.enabled = false;
      this.ctx = null;
      this.lastShot = 0;
    }
    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled && !this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.enabled && this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.enabled;
    }
    play(kind) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (kind === 'shot') {
        if (now - this.lastShot < 0.09) return;
        this.lastShot = now;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190 + Math.random() * 80, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.055);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.065);
      } else if (kind === 'boom') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(98, now);
        osc.frequency.exponentialRampToValueAtTime(28, now + 0.34);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      } else if (kind === 'pencil') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
        gain.gain.setValueAtTime(0.018, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
      } else if (kind === 'chirp') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.045);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.13);
      }
    }
  }

  // --- Paper Texture Cache ---
  function createPaperPatternCanvas() {
    const c = document.createElement('canvas');
    c.width = 180;
    c.height = 180;
    const g = c.getContext('2d');
    g.fillStyle = COLORS.paper;
    g.fillRect(0, 0, 180, 180);

    // Subtle paper fibers & grain
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 180;
      const y = Math.random() * 180;
      const a = 0.02 + Math.random() * 0.04;
      g.fillStyle = Math.random() > 0.45 ? `rgba(115, 92, 58, ${a})` : `rgba(255, 250, 238, ${a * 1.4})`;
      g.fillRect(x, y, Math.random() * 2.2, Math.random() * 1.8);
    }
    g.strokeStyle = 'rgba(120, 98, 65, 0.045)';
    g.lineWidth = 0.8;
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * 180;
      const y = Math.random() * 180;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + rand(-18, 18), y + rand(-10, 10));
      g.stroke();
    }
    return c;
  }

  // --- Map Generation ---
  function generateMap() {
    const hills = [
      { x: 460, y: 245, rx: 195, ry: 120, rings: 3, elev: 138, rot: -0.25 },
      { x: 1120, y: 230, rx: 170, ry: 110, rings: 3, elev: 126, rot: 0.3 },
      { x: 350, y: 740, rx: 185, ry: 115, rings: 2, elev: 118, rot: 0.18 },
      { x: 1090, y: 750, rx: 210, ry: 125, rings: 3, elev: 132, rot: -0.15 },
      { x: 800, y: 500, rx: 150, ry: 95, rings: 2, elev: 114, rot: 0.05 }
    ];

    const roads = [
      { width: 32, pts: [{ x: 0, y: 500 }, { x: 260, y: 485 }, { x: 540, y: 495 }, { x: 800, y: 500 }, { x: 1060, y: 505 }, { x: 1340, y: 512 }, { x: 1600, y: 500 }] },
      { width: 20, pts: [{ x: 260, y: 485 }, { x: 410, y: 340 }, { x: 540, y: 290 }, { x: 785, y: 365 }, { x: 800, y: 500 }] },
      { width: 20, pts: [{ x: 800, y: 500 }, { x: 895, y: 635 }, { x: 1060, y: 710 }, { x: 1230, y: 630 }, { x: 1340, y: 512 }] },
      { width: 16, pts: [{ x: 540, y: 290 }, { x: 960, y: 270 }, { x: 1260, y: 375 }, { x: 1340, y: 512 }] }
    ];

    const sectors = [
      { id: 'A', name: 'α 农庄高地', x: 540, y: 290, radius: 92, owner: null, capture: 0 },
      { id: 'B', name: 'β 十字街区', x: 800, y: 500, radius: 98, owner: null, capture: 0 },
      { id: 'C', name: 'γ 铁路货场', x: 1060, y: 710, radius: 92, owner: null, capture: 0 }
    ];

    const buildings = [
      // Sector Alpha cluster
      { id: 1, x: 470, y: 235, w: 62, h: 38, hp: 160, maxHp: 160, label: '粮仓' },
      { id: 2, x: 585, y: 245, w: 54, h: 34, hp: 140, maxHp: 140, label: '农舍' },
      // Sector Beta urban crossroads
      { id: 3, x: 718, y: 416, w: 58, h: 42, hp: 180, maxHp: 180, label: '北楼' },
      { id: 4, x: 828, y: 418, w: 64, h: 40, hp: 190, maxHp: 190, label: '邮政' },
      { id: 5, x: 716, y: 544, w: 62, h: 44, hp: 185, maxHp: 185, label: '诊所' },
      { id: 6, x: 830, y: 546, w: 60, h: 42, hp: 180, maxHp: 180, label: '百货' },
      // Sector Gamma rail yard
      { id: 7, x: 990, y: 640, w: 72, h: 36, hp: 180, maxHp: 180, label: '仓库' },
      { id: 8, x: 1096, y: 730, w: 66, h: 38, hp: 170, maxHp: 170, label: '调度' },
      // Flank buildings
      { id: 9,  x: 360, y: 535, w: 52, h: 36, hp: 140, maxHp: 140, label: '门房' },
      { id: 10, x: 1190, y: 425, w: 56, h: 38, hp: 150, maxHp: 150, label: '水泵' },
      { id: 11, x: 615, y: 690, w: 54, h: 36, hp: 140, maxHp: 140, label: '工棚' },
      { id: 12, x: 955, y: 270, w: 52, h: 34, hp: 140, maxHp: 140, label: '哨屋' }
    ].map((b) => ({ ...b, destroyed: false, occupants: [] }));

    const walls = [
      { x1: 635, y1: 455, x2: 635, y2: 550 },
      { x1: 965, y1: 450, x2: 965, y2: 548 },
      { x1: 495, y1: 370, x2: 575, y2: 370 },
      { x1: 1020, y1: 572, x2: 1110, y2: 572 },
      { x1: 450, y1: 605, x2: 450, y2: 680 },
      { x1: 1150, y1: 295, x2: 1150, y2: 365 },
      { x1: 690, y1: 330, x2: 765, y2: 330 },
      { x1: 830, y1: 665, x2: 910, y2: 665 }
    ].map((w, i) => ({ ...w, id: i + 1, hp: 140 }));

    // Generate deterministic-feeling natural tree clusters away from roads/buildings
    const trees = [];
    const anchors = [
      { x: 250, y: 220, n: 6, r: 95 },
      { x: 320, y: 760, n: 6, r: 105 },
      { x: 650, y: 185, n: 5, r: 85 },
      { x: 890, y: 205, n: 5, r: 85 },
      { x: 1320, y: 245, n: 6, r: 95 },
      { x: 1290, y: 785, n: 6, r: 105 },
      { x: 755, y: 780, n: 5, r: 95 },
      { x: 460, y: 425, n: 4, r: 58 },
      { x: 1125, y: 555, n: 4, r: 58 }
    ];
    let tid = 1;
    for (const a of anchors) {
      for (let i = 0; i < a.n; i++) {
        const ang = (i / a.n) * Math.PI * 2 + (tid * 0.7);
        const rad = rand(18, a.r);
        const x = clamp(a.x + Math.cos(ang) * rad, 70, WORLD_W - 70);
        const y = clamp(a.y + Math.sin(ang) * rad, 70, WORLD_H - 70);
        if (Math.abs(y - 500) < 42) continue;
        if (buildings.some((b) => x > b.x - 20 && x < b.x + b.w + 20 && y > b.y - 20 && y < b.y + b.h + 20)) continue;
        trees.push({ id: tid++, x, y, r: rand(12, 18), fallen: false, fallAngle: rand(0, Math.PI) });
      }
    }

    return {
      hills,
      roads,
      sectors,
      buildings,
      walls,
      trees,
      hqs: {
        blue: { x: 115, y: 500 },
        red: { x: 1485, y: 500 }
      }
    };
  }

  // --- Main Game Engine ---
  class DefiladeGame {
    constructor() {
      this.canvas = document.getElementById('battle-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.miniCanvas = document.getElementById('minimap-canvas');
      this.miniCtx = this.miniCanvas.getContext('2d');
      this.paperPatternCanvas = createPaperPatternCanvas();
      this.paperPattern = this.ctx.createPattern(this.paperPatternCanvas, 'repeat');
      this.sfx = new SoundFX();

      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = 800;
      this.viewH = 500;
      this.cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 0.75, minZoom: 0.35, maxZoom: 2.3 };

      // UI state
      this.mode = 'frontlines';
      this.playerFactionId = 'west';
      this.enemyFactionId = 'east';
      this.tool = 'command'; // command | trench | net | tunnel
      this.running = false;
      this.gameOver = false;
      this.paused = false;
      this.speed = 1;
      this.copilot = false;
      this.selectedSquadId = null;
      this.sheetOpen = false;

      // Simulation entities
      this.nextId = 1;
      this.resetWorld();

      // Pointer & gesture tracking
      this.pointers = new Map();
      this.gesture = null;
      this.trenchDraft = null;
      this.hoverWorld = null;
      this.miniDragging = false;
      this.lastRosterRender = 0;
      this.lastHudRender = 0;
      this.lastSheetRender = 0;
      this.lastTick = performance.now();

      this.bindUI();
      this.bindInput();
      this.handleResize();
      window.addEventListener('resize', () => this.handleResize());
      window.addEventListener('keydown', (e) => this.handleKeyDown(e));

      requestAnimationFrame((t) => this.loop(t));
    }

    resetWorld() {
      this.map = generateMap();
      this.squads = [];
      this.soldiers = [];
      this.trenches = [];
      this.grenades = [];
      this.drones = [];
      this.smokes = [];
      this.artillery = [];
      this.supplyTrucks = [];
      this.tunnels = [];
      this.craters = [];
      this.tracers = [];
      this.particles = [];
      this.floatingTexts = [];
      this.moveMarkers = [];
      this.frontlineSegments = [];
      this.influenceGrid = new Float32Array(GRID_COLS * GRID_ROWS);

      this.supply = { blue: this.mode === 'defense' ? 250 : 140, red: 130 };
      this.tickets = { blue: 120, red: 120 };
      this.supportCd = { blue: 0, red: 0 };
      this.wave = 0;
      this.maxWaves = 6;
      this.prepTimer = this.mode === 'defense' ? 18 : 0;
      this.waveSpawnQueue = 0;
      this.waveCheckTimer = 0;
      this.supplyTruckTimer = 3.5;
      this.frontlineTimer = 0;
      this.aiTimer = 0.8;
      this.blueAiTimer = 1.2;
      this.elapsed = 0;
      this.gameOver = false;
      this.selectedSquadId = null;
      this.tool = 'command';
      this.trenchDraft = null;

      this.stats = {
        kills: 0,
        losses: 0,
        rescues: 0,
        ropeRescues: 0,
        grenadesDodged: 0,
        dronesIntercepted: 0,
        trenchesDug: 0,
        smokesPopped: 0
      };

      // Choose opposite enemy faction for flavor
      if (this.playerFactionId === 'east') this.enemyFactionId = 'west';
      else if (this.playerFactionId === 'rebels') this.enemyFactionId = 'west';
      else this.enemyFactionId = 'east';

      if (this.mode === 'defense') {
        this.map.sectors[0].owner = BLUE;
        this.map.sectors[0].capture = 100;
        this.map.sectors[1].owner = BLUE;
        this.map.sectors[1].capture = 100;
        this.map.sectors[2].owner = RED;
        this.map.sectors[2].capture = -100;
        // Provide a starter pre-built trench line near Sector Beta so player immediately sees defilade + netting!
        this.addStarterTrench(680, 445, 680, 555, BLUE, true, true);
        this.addStarterTrench(665, 360, 620, 290, BLUE, true, false);
      } else {
        // Light starting trench hints at HQ outskirts
        this.addStarterTrench(340, 445, 340, 555, BLUE, true, false);
        this.addStarterTrench(1260, 445, 1260, 555, RED, true, false);
      }

      // Spawn initial squads
      const blueFac = FACTIONS[this.playerFactionId];
      const spawnBaseX = this.mode === 'defense' ? 560 : 250;
      blueFac.initial.forEach((uType, idx) => {
        const y = 340 + idx * 105;
        const sq = this.spawnSquad(BLUE, uType, spawnBaseX + (idx % 2) * 38, y);
        if (this.mode === 'frontlines') {
          this.issueSquadMove(sq, 490 + (idx % 2) * 90, 290 + idx * 125);
        } else {
          this.issueSquadMove(sq, idx === 0 ? 660 : 620, idx === 0 ? 485 : 310 + idx * 90);
        }
      });

      if (this.mode === 'frontlines') {
        const redFac = FACTIONS[this.enemyFactionId];
        redFac.initial.forEach((uType, idx) => {
          const y = 340 + idx * 105;
          const sq = this.spawnSquad(RED, uType, 1340 - (idx % 2) * 38, y);
          this.issueSquadMove(sq, 1080 - (idx % 2) * 80, 310 + idx * 120);
        });
      } else {
        // Small forward scout pair in defense
        this.spawnSquad(RED, 'rifle', 1320, 500);
      }

      // Select first friendly squad
      if (this.squads.length > 0) {
        this.selectedSquadId = this.squads[0].id;
      }

      this.recomputeFrontline();
      this.fitCameraToBattle();
      this.setTool('command');
      this.updateSpecialButton();
      this.renderReinforceSheet();
      this.renderRoster();
      this.renderHud();
      this.postTicker(
        this.mode === 'defense'
          ? '战壕死守筹备中：拖动「画战壕」巩固防线，轻点战壕铺「防空网」'
          : '前线争夺开始：点选小队夺取 α / β / γ 据点，智能步兵会自动寻掩体作战'
      );
    }

    addStarterTrench(x1, y1, x2, y2, team, built, net) {
      const total = dist(x1, y1, x2, y2);
      const count = Math.max(1, Math.round(total / TRENCH_SEG_LEN));
      for (let i = 0; i < count; i++) {
        const t0 = i / count;
        const t1 = (i + 1) / count;
        const sx = lerp(x1, x2, t0);
        const sy = lerp(y1, y2, t0);
        const ex = lerp(x1, x2, t1);
        const ey = lerp(y1, y2, t1);
        this.trenches.push({
          id: this.nextId++,
          team,
          x1: sx, y1: sy, x2: ex, y2: ey,
          mx: (sx + ex) / 2,
          my: (sy + ey) / 2,
          builtProgress: built ? 1 : 0,
          hasDroneNet: !!net
        });
      }
    }

    fitCameraToBattle() {
      const aspect = this.viewW / Math.max(1, this.viewH);
      const fitFull = Math.min(this.viewW / WORLD_W, this.viewH / WORLD_H);
      this.cam.minZoom = Math.max(0.24, fitFull * 0.92);
      if (aspect < 0.85) {
        // Mobile portrait: zoom in slightly on center-west action so paper symbols stay crisp & readable
        this.cam.zoom = clamp(Math.max(fitFull * 1.48, 0.56), this.cam.minZoom, 1.2);
        this.cam.x = this.mode === 'defense' ? 760 : 720;
        this.cam.y = 500;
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
      if (halfW >= WORLD_W / 2) {
        this.cam.x = WORLD_W / 2;
      } else {
        this.cam.x = clamp(this.cam.x, halfW - 60, WORLD_W - halfW + 60);
      }
      if (halfH >= WORLD_H / 2) {
        this.cam.y = WORLD_H / 2;
      } else {
        this.cam.y = clamp(this.cam.y, halfH - 50, WORLD_H - halfH + 50);
      }
    }

    screenToWorld(sx, sy) {
      return {
        x: this.cam.x + (sx - this.viewW / 2) / this.cam.zoom,
        y: this.cam.y + (sy - this.viewH / 2) / this.cam.zoom
      };
    }

    worldToScreen(wx, wy) {
      return {
        x: (wx - this.cam.x) * this.cam.zoom + this.viewW / 2,
        y: (wy - this.cam.y) * this.cam.zoom + this.viewH / 2
      };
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

    // --- Spawning ---
    spawnSquad(team, type, x, y) {
      const spec = UNIT_SPECS[type];
      const sameCount = this.squads.filter((s) => s.team === team && s.type === type).length + 1;
      const squad = {
        id: this.nextId++,
        team,
        type,
        spec,
        label: `${spec.name}${sameCount > 1 ? sameCount : ''}`,
        anchorX: clamp(x, 60, WORLD_W - 60),
        anchorY: clamp(y, 60, WORLD_H - 60),
        order: 'hold', // hold | move | attack | garrison | dig | rescue
        targetSquadId: null,
        garrisonBuildingId: null,
        smokesLeft: spec.smokes || 0,
        grenadesLeft: spec.grenades || 0,
        droneStock: spec.droneStock || 0,
        droneTimer: spec.role === 'drone_op' ? 2.5 : 0,
        trenchTargetId: null,
        aiStateText: '待命',
        soldiers: [],
        dead: false,
        tunnelCd: 0
      };

      for (let i = 0; i < spec.count; i++) {
        const ang = (i / Math.max(1, spec.count)) * Math.PI * 2;
        const spread = spec.count === 1 ? 0 : 18;
        const s = {
          id: this.nextId++,
          squadId: squad.id,
          team,
          type,
          spec,
          x: clamp(x + Math.cos(ang) * spread, 45, WORLD_W - 45),
          y: clamp(y + Math.sin(ang) * spread, 45, WORLD_H - 45),
          vx: 0,
          vy: 0,
          facing: team === BLUE ? 0 : Math.PI,
          hp: spec.hp,
          maxHp: spec.hp,
          suppression: 0,
          state: 'alive', // alive | wounded | dead
          bleedTimer: 0,
          underFireTimer: 0,
          fireTimer: rand(0.1, spec.fireRate || 0.8),
          atTimer: rand(0.5, spec.atCooldown || 4),
          grenadeTimer: 2.5,
          smokeTimer: 0,
          coverType: null, // trench | building | wall | tree | rubble | vehicle | null
          coverDir: 0,
          coverX: null,
          coverY: null,
          coverCheckTimer: rand(0, 0.3),
          dodgeTarget: null,
          dodgeTimer: 0,
          rescueTargetId: null,
          carriedByIds: [],
          rescuerMode: null, // stretcher | drag | rope
          ropeTimer: 0,
          ropeTargetX: 0,
          ropeTargetY: 0,
          digAnim: 0,
          flashTimer: 0,
          garrisoned: false,
          windowSlot: i
        };
        squad.soldiers.push(s);
        this.soldiers.push(s);
      }

      this.squads.push(squad);
      return squad;
    }

    getAliveSoldiers(sq) {
      return sq.soldiers.filter((s) => s.state === 'alive');
    }

    getActiveSoldiers(sq) {
      return sq.soldiers.filter((s) => s.state !== 'dead');
    }

    getSquadCenter(sq) {
      const list = this.getAliveSoldiers(sq);
      const src = list.length > 0 ? list : this.getActiveSoldiers(sq);
      if (src.length === 0) return { x: sq.anchorX, y: sq.anchorY };
      let sx = 0, sy = 0;
      for (const s of src) { sx += s.x; sy += s.y; }
      return { x: sx / src.length, y: sy / src.length };
    }

    issueSquadMove(sq, tx, ty, order = 'move', targetSquadId = null, buildingId = null) {
      // Leave previous building if garrisoned
      if (sq.garrisonBuildingId && sq.garrisonBuildingId !== buildingId) {
        this.ungarrisonSquad(sq);
      }
      sq.anchorX = clamp(tx, 50, WORLD_W - 50);
      sq.anchorY = clamp(ty, 50, WORLD_H - 50);
      sq.order = order;
      sq.targetSquadId = targetSquadId;
      sq.trenchTargetId = null;

      if (order === 'garrison' && buildingId) {
        sq.garrisonBuildingId = buildingId;
      }

      for (const s of sq.soldiers) {
        if (s.state === 'alive') {
          s.coverCheckTimer = 0;
          s.garrisoned = false;
        }
      }

      if (sq.team === BLUE && !this.copilot) {
        this.moveMarkers.push({
          x: sq.anchorX, y: sq.anchorY,
          color: order === 'attack' ? COLORS.red : COLORS.blue,
          t: 0.75,
          label: order === 'attack' ? '集火' : (order === 'garrison' ? '驻守' : '移动')
        });
      }

      // Check Rebel Tunnel fast-travel if player owns tunnel network
      if (sq.team === BLUE && this.playerFactionId === 'rebels' && !sq.spec.armor && sq.tunnelCd <= 0 && this.tunnels.length > 0) {
        const c = this.getSquadCenter(sq);
        const hq = this.map.hqs.blue;
        const nearHq = dist(c.x, c.y, hq.x, hq.y) < 150 || this.tunnels.some((tn) => dist(c.x, c.y, tn.x, tn.y) < 85);
        const destTunnel = this.tunnels.find((tn) => dist(tx, ty, tn.x, tn.y) < 110);
        if (nearHq && destTunnel && dist(c.x, c.y, destTunnel.x, destTunnel.y) > 200) {
          for (const s of this.getAliveSoldiers(sq)) {
            s.x = destTunnel.x + rand(-22, 22);
            s.y = destTunnel.y + rand(-22, 22);
          }
          sq.tunnelCd = 16;
          this.postTicker(`🕳 地道渗透：${sq.label} 从敌后伏击出口现身`);
          this.spawnSmoke(destTunnel.x, destTunnel.y, 44, 3.5);
          this.sfx.play('chirp');
        }
      }
    }

    ungarrisonSquad(sq) {
      if (!sq.garrisonBuildingId) return;
      const b = this.map.buildings.find((it) => it.id === sq.garrisonBuildingId);
      if (b) {
        b.occupants = b.occupants.filter((id) => id !== sq.id);
      }
      sq.garrisonBuildingId = null;
      for (const s of sq.soldiers) s.garrisoned = false;
    }

    // --- UI Binding ---
    bindUI() {
      // Mode & faction pickers
      document.querySelectorAll('#mode-picker .seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('#mode-picker .seg-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.mode = btn.dataset.mode;
        });
      });

      document.querySelectorAll('#faction-picker .faction-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('#faction-picker .faction-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.playerFactionId = btn.dataset.faction;
        });
      });

      document.getElementById('btn-launch').addEventListener('click', () => {
        document.getElementById('start-overlay').classList.add('hidden');
        document.getElementById('result-modal').classList.add('hidden');
        this.running = true;
        this.paused = false;
        this.speed = 1;
        this.resetWorld();
        this.updateSpeedBtn();
        this.sfx.play('chirp');
      });

      document.getElementById('btn-speed').addEventListener('click', () => {
        if (!this.running) return;
        if (this.paused) {
          this.paused = false;
          this.speed = 1;
        } else if (this.speed === 1) {
          this.speed = 2;
        } else {
          this.paused = true;
        }
        this.updateSpeedBtn();
      });

      document.getElementById('btn-copilot').addEventListener('click', (e) => {
        this.copilot = !this.copilot;
        e.currentTarget.classList.toggle('active', this.copilot);
        this.postTicker(this.copilot ? '🤖 已开启AI托管：友军由指挥官AI自动调度（仍可手动介入）' : '✋ 已切换回手动指挥模式');
      });

      document.getElementById('btn-sound').addEventListener('click', (e) => {
        const on = this.sfx.toggle();
        e.currentTarget.textContent = on ? '🔊' : '🔇';
      });

      document.getElementById('btn-manual').addEventListener('click', () => {
        document.getElementById('manual-modal').classList.remove('hidden');
      });
      document.getElementById('btn-close-manual').addEventListener('click', () => {
        document.getElementById('manual-modal').classList.add('hidden');
      });
      document.getElementById('btn-resume-from-manual').addEventListener('click', () => {
        document.getElementById('manual-modal').classList.add('hidden');
      });
      document.getElementById('btn-restart-from-manual').addEventListener('click', () => {
        document.getElementById('manual-modal').classList.add('hidden');
        this.running = false;
        document.getElementById('start-overlay').classList.remove('hidden');
      });

      document.getElementById('btn-rematch').addEventListener('click', () => {
        document.getElementById('result-modal').classList.add('hidden');
        this.running = true;
        this.paused = false;
        this.resetWorld();
      });
      document.getElementById('btn-switch-faction').addEventListener('click', () => {
        document.getElementById('result-modal').classList.add('hidden');
        this.running = false;
        document.getElementById('start-overlay').classList.remove('hidden');
      });

      document.getElementById('btn-start-wave-now').addEventListener('click', () => {
        if (this.mode === 'defense' && this.prepTimer > 0) {
          this.prepTimer = 0.05;
          this.supply.blue += 25;
          this.postTicker('提前开战奖励 +25 补给！');
        }
      });

      // Zoom controls
      document.getElementById('btn-zoom-in').addEventListener('click', () => this.adjustZoom(1.25));
      document.getElementById('btn-zoom-out').addEventListener('click', () => this.adjustZoom(0.8));
      document.getElementById('btn-zoom-reset').addEventListener('click', () => this.fitCameraToBattle());

      // Action Deck buttons
      document.getElementById('act-command').addEventListener('click', () => this.setTool('command'));
      document.getElementById('act-trench').addEventListener('click', () => this.setTool('trench'));
      document.getElementById('act-net').addEventListener('click', () => this.setTool('net'));
      document.getElementById('act-special').addEventListener('click', () => {
        if (this.playerFactionId === 'rebels') {
          this.setTool(this.tool === 'tunnel' ? 'command' : 'tunnel');
        } else {
          this.triggerSelectedSmoke();
        }
      });
      document.getElementById('btn-cancel-mode').addEventListener('click', () => this.setTool('command'));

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
      const btn = document.getElementById('btn-speed');
      const lbl = document.getElementById('speed-label');
      btn.classList.toggle('paused', this.paused);
      lbl.textContent = this.paused ? '暂停' : `${this.speed}×`;
    }

    updateSpecialButton() {
      const sym = document.getElementById('act-special-sym');
      const lbl = document.getElementById('act-special-lbl');
      if (this.playerFactionId === 'rebels') {
        sym.textContent = '∩';
        lbl.textContent = '挖地道';
      } else {
        sym.textContent = '◎';
        lbl.textContent = '烟雾';
      }
    }

    setTool(next) {
      this.tool = next;
      this.trenchDraft = null;
      document.querySelectorAll('#action-bar .act-btn[data-tool]').forEach((b) => {
        const isMatch = b.dataset.tool === next || (b.dataset.tool === 'special' && next === 'tunnel');
        b.classList.toggle('active', isMatch);
      });

      const banner = document.getElementById('mode-banner');
      const txt = document.getElementById('mode-banner-text');
      const cost = document.getElementById('mode-banner-cost');
      const fac = FACTIONS[this.playerFactionId];

      if (next === 'trench') {
        banner.classList.remove('hidden');
        txt.textContent = '单指拖动绘制战壕线段';
        cost.textContent = `${TRENCH_COST} 补给/段`;
      } else if (next === 'net') {
        banner.classList.remove('hidden');
        txt.textContent = '轻点己方战壕铺设防空网';
        cost.textContent = `${fac.netCost} 补给/处`;
      } else if (next === 'tunnel') {
        banner.classList.remove('hidden');
        txt.textContent = '轻点战场放置叛军地道出口';
        cost.textContent = '45 补给/处';
      } else {
        banner.classList.add('hidden');
      }
    }

    triggerSelectedSmoke() {
      const sq = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);
      if (!sq) {
        this.postTicker('请先点选一支己方步兵小队');
        return;
      }
      if (sq.spec.armor) {
        this.postTicker(`${sq.label} 为载具单位，无法投掷烟雾弹`);
        return;
      }
      if (sq.smokesLeft <= 0) {
        if (this.supply.blue < 12) {
          this.postTicker(`${sq.label} 烟雾弹已耗尽（补给不足12）`);
          return;
        }
        this.supply.blue -= 12;
      } else {
        sq.smokesLeft--;
      }
      const c = this.getSquadCenter(sq);
      const nearestEnemy = this.findNearestEnemySoldier(c.x, c.y, BLUE, 320);
      let sx = c.x + 36, sy = c.y;
      if (nearestEnemy) {
        const a = angleTo(c.x, c.y, nearestEnemy.x, nearestEnemy.y);
        sx = c.x + Math.cos(a) * 52;
        sy = c.y + Math.sin(a) * 52;
      }
      this.spawnSmoke(sx, sy, 68, 9.5);
      this.stats.smokesPopped++;
      this.postTicker(`💨 烟雾掩护：${sq.label} 施放烟雾阻断敌方视野`);
      this.sfx.play('pencil');
    }

    renderReinforceSheet() {
      const fac = FACTIONS[this.playerFactionId];
      document.getElementById('sheet-faction-name').textContent = fac.name;
      const box = document.getElementById('unit-cards');
      box.innerHTML = '';

      fac.roster.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'unit-card';
        btn.disabled = this.supply.blue < item.cost || this.squads.filter((s) => s.team === BLUE && !s.dead).length >= 10;
        btn.innerHTML = `
          <div class="unit-card-top">
            <span class="unit-card-name">${item.name}</span>
            <span class="unit-card-cost">${item.cost}</span>
          </div>
          <span class="unit-card-desc">${item.desc}</span>
        `;
        btn.addEventListener('click', () => this.buyUnit(item));
        box.appendChild(btn);
      });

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
        ${cd > 0 ? `<span class="unit-card-cd">冷却 ${Math.ceil(cd)}s</span>` : ''}
      `;
      sBtn.addEventListener('click', () => this.callSupport(sup));
      box.appendChild(sBtn);
    }

    buyUnit(item) {
      if (this.supply.blue < item.cost) return;
      if (this.squads.filter((s) => s.team === BLUE && !s.dead).length >= 10) {
        this.postTicker('已达当前战场小队上限（10队）');
        return;
      }
      this.supply.blue -= item.cost;
      const hq = this.map.hqs.blue;
      const sq = this.spawnSquad(BLUE, item.type, hq.x + rand(35, 85), hq.y + rand(-110, 110));
      this.selectedSquadId = sq.id;
      this.issueSquadMove(sq, this.mode === 'defense' ? 600 : 480, rand(280, 680));
      this.postTicker(`增援抵达：${sq.label} 已从后方指挥部出发`);
      this.sheetOpen = false;
      document.getElementById('reinforce-sheet').classList.add('hidden');
      document.getElementById('act-reinforce').classList.remove('open');
      this.renderRoster();
      this.sfx.play('chirp');
    }

    callSupport(sup) {
      if (this.supply.blue < sup.cost || this.supportCd.blue > 0) return;
      // Pick target around densest enemy cluster or enemy-held sector
      let tx = 1040, ty = 500;
      const enemies = this.soldiers.filter((s) => s.team === RED && s.state === 'alive');
      if (enemies.length > 0) {
        let bestScore = -1;
        for (const e of enemies) {
          let near = 0;
          for (const o of enemies) {
            if (dist(e.x, e.y, o.x, o.y) < 110) near++;
          }
          if (near > bestScore) { bestScore = near; tx = e.x; ty = e.y; }
        }
      }

      this.supply.blue -= sup.cost;
      this.supportCd.blue = sup.cooldown;

      if (sup.id === 'ied_swarm') {
        const hq = this.map.hqs.blue;
        for (let i = 0; i < 2; i++) {
          this.drones.push({
            id: this.nextId++,
            team: BLUE,
            kind: 'ugv',
            x: hq.x + 55 + i * 20,
            y: hq.y + (i === 0 ? -38 : 38),
            targetX: tx,
            targetY: ty,
            speed: 138,
            hp: 45,
            radius: 7,
            blastRadius: 72,
            dmg: 88,
            trail: []
          });
        }
        this.postTicker('🚙 叛军突击：2辆爆破无人车正在高速扑向敌方集群');
      } else {
        const count = sup.id === 'barrage' ? 5 : 3;
        const spread = sup.id === 'barrage' ? 95 : 52;
        for (let i = 0; i < count; i++) {
          this.artillery.push({
            team: BLUE,
            x: clamp(tx + rand(-spread, spread), 60, WORLD_W - 60),
            y: clamp(ty + rand(-spread, spread), 60, WORLD_H - 60),
            fuse: 1.45 + i * 0.42,
            maxFuse: 1.45 + i * 0.42,
            radius: sup.id === 'barrage' ? 68 : 58,
            dmg: sup.id === 'barrage' ? 95 : 85
          });
        }
        this.postTicker(`💥 火力支援：${sup.name} 已锁定目标坐标`);
      }

      this.cam.x = lerp(this.cam.x, tx, 0.35);
      this.cam.y = lerp(this.cam.y, ty, 0.35);
      this.clampCamera();
      this.sheetOpen = false;
      document.getElementById('reinforce-sheet').classList.add('hidden');
      document.getElementById('act-reinforce').classList.remove('open');
      this.sfx.play('chirp');
    }

    postTicker(text) {
      const el = document.getElementById('ticker-text');
      if (el) el.textContent = text;
    }

    // --- Input Handling (Mobile Touch + Desktop Mouse) ---
    bindInput() {
      this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
      this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
      this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
      this.canvas.addEventListener('pointercancel', (e) => this.onPointerUp(e));
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        this.adjustZoom(e.deltaY < 0 ? 1.14 : 0.88, e.clientX - rect.left, e.clientY - rect.top);
      }, { passive: false });

      // Mini-map pan
      const miniJump = (e) => {
        const rect = this.miniCanvas.getBoundingClientRect();
        const fx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        const fy = clamp((e.clientY - rect.top) / rect.height, 0, 1);
        this.cam.x = fx * WORLD_W;
        this.cam.y = fy * WORLD_H;
        this.clampCamera();
      };
      this.miniCanvas.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.miniDragging = true;
        this.miniCanvas.setPointerCapture(e.pointerId);
        miniJump(e);
      });
      this.miniCanvas.addEventListener('pointermove', (e) => {
        if (this.miniDragging) miniJump(e);
      });
      this.miniCanvas.addEventListener('pointerup', () => { this.miniDragging = false; });
      this.miniCanvas.addEventListener('pointercancel', () => { this.miniDragging = false; });
    }

    handleKeyDown(e) {
      if (!this.running) return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.paused = !this.paused;
        this.updateSpeedBtn();
      } else if (e.key >= '1' && e.key <= '9') {
        const list = this.squads.filter((s) => s.team === BLUE && !s.dead);
        const idx = Number(e.key) - 1;
        if (list[idx]) {
          this.selectedSquadId = list[idx].id;
          this.renderRoster();
        }
      } else if (e.key === 'Escape') {
        this.setTool('command');
      }
    }

    adjustZoom(factor, sx = this.viewW / 2, sy = this.viewH / 2) {
      const before = this.screenToWorld(sx, sy);
      this.cam.zoom = clamp(this.cam.zoom * factor, this.cam.minZoom, this.cam.maxZoom);
      this.cam.x = before.x - (sx - this.viewW / 2) / this.cam.zoom;
      this.cam.y = before.y - (sy - this.viewH / 2) / this.cam.zoom;
      this.clampCamera();
    }

    onPointerDown(e) {
      if (!this.running) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this.canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: sx, y: sy });

      // Right-click desktop shortcut
      if (e.button === 2) {
        const w = this.screenToWorld(sx, sy);
        this.handleCommandTap(w.x, w.y, true);
        return;
      }

      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        this.trenchDraft = null;
        this.gesture = {
          kind: 'pinch',
          startDist: Math.max(10, dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y)),
          startZoom: this.cam.zoom,
          startMidX: (pts[0].x + pts[1].x) / 2,
          startMidY: (pts[0].y + pts[1].y) / 2,
          startCamX: this.cam.x,
          startCamY: this.cam.y
        };
        return;
      }

      const w = this.screenToWorld(sx, sy);
      if (this.tool === 'trench') {
        if (this.supply.blue < TRENCH_COST) {
          this.postTicker('补给不足，无法继续绘制战壕（需 8 补给/段）');
          return;
        }
        this.trenchDraft = { pts: [{ x: clamp(w.x, 55, WORLD_W - 55), y: clamp(w.y, 55, WORLD_H - 55) }] };
        this.gesture = { kind: 'trench' };
      } else {
        this.gesture = {
          kind: 'tap_or_pan',
          startX: sx,
          startY: sy,
          startCamX: this.cam.x,
          startCamY: this.cam.y,
          moved: false
        };
      }
    }

    onPointerMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this.hoverWorld = this.screenToWorld(sx, sy);

      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: sx, y: sy });

      if (this.gesture && this.gesture.kind === 'pinch' && this.pointers.size >= 2) {
        const pts = [...this.pointers.values()];
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const d = Math.max(10, dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y));
        const newZoom = clamp(this.gesture.startZoom * (d / this.gesture.startDist), this.cam.minZoom, this.cam.maxZoom);
        this.cam.zoom = newZoom;
        this.cam.x = this.gesture.startCamX - (midX - this.gesture.startMidX) / newZoom;
        this.cam.y = this.gesture.startCamY - (midY - this.gesture.startMidY) / newZoom;
        this.clampCamera();
        return;
      }

      if (this.gesture && this.gesture.kind === 'trench' && this.trenchDraft) {
        const w = this.hoverWorld;
        const maxSegs = Math.min(12, Math.floor(this.supply.blue / TRENCH_COST));
        const last = this.trenchDraft.pts[this.trenchDraft.pts.length - 1];
        if (this.trenchDraft.pts.length - 1 < maxSegs && dist(w.x, w.y, last.x, last.y) >= TRENCH_SEG_LEN) {
          const ang = angleTo(last.x, last.y, w.x, w.y);
          this.trenchDraft.pts.push({
            x: clamp(last.x + Math.cos(ang) * TRENCH_SEG_LEN, 55, WORLD_W - 55),
            y: clamp(last.y + Math.sin(ang) * TRENCH_SEG_LEN, 55, WORLD_H - 55)
          });
          this.sfx.play('pencil');
        }
        return;
      }

      if (this.gesture && this.gesture.kind === 'tap_or_pan') {
        const dx = sx - this.gesture.startX;
        const dy = sy - this.gesture.startY;
        if (!this.gesture.moved && Math.hypot(dx, dy) > 8) {
          this.gesture.moved = true;
        }
        if (this.gesture.moved) {
          this.cam.x = this.gesture.startCamX - dx / this.cam.zoom;
          this.cam.y = this.gesture.startCamY - dy / this.cam.zoom;
          this.clampCamera();
        }
      }
    }

    onPointerUp(e) {
      if (this.pointers.has(e.pointerId)) {
        this.pointers.delete(e.pointerId);
      }

      if (this.gesture && this.gesture.kind === 'trench' && this.trenchDraft) {
        this.commitTrenchDraft();
        this.trenchDraft = null;
        this.gesture = null;
        return;
      }

      if (this.gesture && this.gesture.kind === 'tap_or_pan' && !this.gesture.moved) {
        const rect = this.canvas.getBoundingClientRect();
        const w = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        if (this.tool === 'net') this.tryPlaceDroneNet(w.x, w.y);
        else if (this.tool === 'tunnel') this.tryPlaceTunnel(w.x, w.y);
        else this.handleCommandTap(w.x, w.y, false);
      }

      if (this.pointers.size === 0) {
        this.gesture = null;
      }
    }

    commitTrenchDraft() {
      const pts = this.trenchDraft.pts;
      if (pts.length < 2) return;
      let created = 0;
      let firstSeg = null;
      for (let i = 0; i < pts.length - 1; i++) {
        if (this.supply.blue < TRENCH_COST) break;
        this.supply.blue -= TRENCH_COST;
        const seg = {
          id: this.nextId++,
          team: BLUE,
          x1: pts[i].x, y1: pts[i].y,
          x2: pts[i + 1].x, y2: pts[i + 1].y,
          mx: (pts[i].x + pts[i + 1].x) / 2,
          my: (pts[i].y + pts[i + 1].y) / 2,
          builtProgress: 0,
          hasDroneNet: false
        };
        this.trenches.push(seg);
        if (!firstSeg) firstSeg = seg;
        created++;
      }

      if (created > 0 && firstSeg) {
        // Auto-dispatch best friendly squad (engineers first, else closest infantry)
        const candidates = this.squads.filter((s) => s.team === BLUE && !s.dead && !s.spec.armor && this.getAliveSoldiers(s).length > 0);
        if (candidates.length > 0) {
          candidates.sort((a, b) => {
            const aEng = a.spec.role === 'engineer' ? -220 : 0;
            const bEng = b.spec.role === 'engineer' ? -220 : 0;
            const ca = this.getSquadCenter(a);
            const cb = this.getSquadCenter(b);
            return (dist(ca.x, ca.y, firstSeg.mx, firstSeg.my) + aEng) - (dist(cb.x, cb.y, firstSeg.mx, firstSeg.my) + bEng);
          });
          const digger = candidates[0];
          this.ungarrisonSquad(digger);
          digger.order = 'dig';
          digger.trenchTargetId = firstSeg.id;
          digger.anchorX = firstSeg.mx;
          digger.anchorY = firstSeg.my;
          this.postTicker(`⛏ 战壕规划：${created} 段已落笔，${digger.label} 正在前往掘壕`);
        } else {
          this.postTicker(`⛏ 已规划 ${created} 段战壕`);
        }
        this.sfx.play('pencil');
      }
    }

    tryPlaceDroneNet(wx, wy) {
      const fac = FACTIONS[this.playerFactionId];
      if (this.supply.blue < fac.netCost) {
        this.postTicker(`补给不足：防空网需 ${fac.netCost} 补给`);
        return;
      }
      let best = null;
      let bestD = 42;
      for (const t of this.trenches) {
        if (t.team !== BLUE || t.hasDroneNet) continue;
        const d = segPointClosest(wx, wy, t.x1, t.y1, t.x2, t.y2).d;
        if (d < bestD) { bestD = d; best = t; }
      }
      if (!best) {
        this.postTicker('请轻点一段尚未铺网的己方战壕');
        return;
      }
      this.supply.blue -= fac.netCost;
      // Net covers target segment and immediate neighbor for generous mobile UX
      best.hasDroneNet = true;
      for (const o of this.trenches) {
        if (o.team === BLUE && !o.hasDroneNet && dist(o.mx, o.my, best.mx, best.my) <= TRENCH_SEG_LEN * 1.45) {
          o.hasDroneNet = true;
          break;
        }
      }
      this.postTicker('🕸 防空网架设完成：可自动拦截飞越该战壕的 FPV 无人机');
      this.sfx.play('chirp');
    }

    tryPlaceTunnel(wx, wy) {
      if (this.supply.blue < 45) {
        this.postTicker('补给不足：地道出口需 45 补给');
        return;
      }
      if (this.tunnels.length >= 3) {
        this.postTicker('地道出口已达上限（3处）');
        return;
      }
      this.supply.blue -= 45;
      this.tunnels.push({ id: this.nextId++, x: clamp(wx, 180, WORLD_W - 140), y: clamp(wy, 90, WORLD_H - 90), team: BLUE });
      this.postTicker('🕳 叛军地道出口已挖通：指挥基地附近步兵点击出口附近即可潜行突袭');
      this.setTool('command');
      this.sfx.play('boom');
    }

    handleCommandTap(wx, wy, forceOrder) {
      const selected = this.squads.find((s) => s.id === this.selectedSquadId && s.team === BLUE && !s.dead);

      // 1) Selecting a friendly squad (unless right-click forceOrder)
      if (!forceOrder) {
        let hitBlue = null;
        let minD = 32 / Math.max(0.55, this.cam.zoom * 0.85);
        for (const sq of this.squads) {
          if (sq.team !== BLUE || sq.dead) continue;
          const c = this.getSquadCenter(sq);
          const d = dist(wx, wy, c.x, c.y);
          if (d < minD) { minD = d; hitBlue = sq; }
        }
        if (hitBlue) {
          this.selectedSquadId = hitBlue.id;
          this.renderRoster();
          return;
        }
      }

      if (!selected) return;

      // 2) Target an enemy squad to focus fire / assault
      const enemyHit = this.squads.find((sq) => {
        if (sq.team !== RED || sq.dead) return false;
        const c = this.getSquadCenter(sq);
        return dist(wx, wy, c.x, c.y) < 38;
      });
      if (enemyHit) {
        const ec = this.getSquadCenter(enemyHit);
        this.issueSquadMove(selected, ec.x, ec.y, 'attack', enemyHit.id);
        this.postTicker(`指令：${selected.label} 集火攻击 ${enemyHit.label}`);
        this.sfx.play('chirp');
        return;
      }

      // 3) Garrison an intact building
      if (!selected.spec.armor) {
        const bldg = this.map.buildings.find((b) => !b.destroyed && wx >= b.x - 8 && wx <= b.x + b.w + 8 && wy >= b.y - 8 && wy <= b.y + b.h + 8);
        if (bldg) {
          this.issueSquadMove(selected, bldg.x + bldg.w / 2, bldg.y + bldg.h / 2, 'garrison', null, bldg.id);
          if (!bldg.occupants.includes(selected.id)) bldg.occupants.push(selected.id);
          this.postTicker(`驻守：${selected.label} 进入「${bldg.label}」依托窗口射击`);
          this.sfx.play('pencil');
          return;
        }
      }

      // 4) Unfinished trench click -> send squad to dig
      if (!selected.spec.armor) {
        const tr = this.trenches.find((t) => t.team === BLUE && t.builtProgress < 1 && segPointClosest(wx, wy, t.x1, t.y1, t.x2, t.y2).d < 28);
        if (tr) {
          this.ungarrisonSquad(selected);
          selected.order = 'dig';
          selected.trenchTargetId = tr.id;
          selected.anchorX = tr.mx;
          selected.anchorY = tr.my;
          this.postTicker(`⛏ ${selected.label} 前往挖掘战壕`);
          return;
        }
      }

      // 5) Plain terrain move
      this.issueSquadMove(selected, wx, wy, 'move');
    }

    // --- Main Simulation Tick ---
    loop(now) {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTick) / 1000));
      this.lastTick = now;

      if (this.running && !this.paused && !this.gameOver) {
        const dt = rawDt * this.speed;
        this.update(dt);
      }

      this.render();
      this.renderMinimap();

      if (now - this.lastRosterRender > 260) {
        this.renderRoster();
        this.lastRosterRender = now;
      }
      if (now - this.lastHudRender > 160) {
        this.renderHud();
        this.lastHudRender = now;
      }
      if (this.sheetOpen && now - this.lastSheetRender > 280) {
        this.renderReinforceSheet();
        this.lastSheetRender = now;
      }

      requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
      this.elapsed += dt;
      this.supportCd.blue = Math.max(0, this.supportCd.blue - dt);
      this.supportCd.red = Math.max(0, this.supportCd.red - dt);

      // Sectors & Economy
      this.updateSectors(dt);
      this.updateModeFlow(dt);
      this.updateSupplyTrucks(dt);

      // AI Commanders
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.aiTimer = 1.65;
        this.runEnemyCommander();
      }
      if (this.copilot) {
        this.blueAiTimer -= dt;
        if (this.blueAiTimer <= 0) {
          this.blueAiTimer = 1.85;
          this.runBlueCopilot();
        }
      }

      // Update Squads & Smart Soldiers
      this.updateSquads(dt);
      for (const s of this.soldiers) {
        if (s.state !== 'dead') this.updateSoldier(s, dt);
      }

      // Dynamic objects
      this.updateGrenades(dt);
      this.updateDrones(dt);
      this.updateArtillery(dt);
      this.updateSmokes(dt);
      this.updateEffects(dt);

      // Clean dead squads
      for (const sq of this.squads) {
        if (!sq.dead && this.getActiveSoldiers(sq).length === 0) {
          sq.dead = true;
          this.ungarrisonSquad(sq);
          if (sq.team === BLUE && this.selectedSquadId === sq.id) {
            const next = this.squads.find((o) => o.team === BLUE && !o.dead);
            this.selectedSquadId = next ? next.id : null;
          }
        }
      }

      // Recompute dynamic frontline contours
      this.frontlineTimer -= dt;
      if (this.frontlineTimer <= 0) {
        this.frontlineTimer = 0.45;
        this.recomputeFrontline();
      }

      // Victory / Defeat checks
      if (this.mode === 'frontlines') {
        if (this.tickets.red <= 0) this.finishGame(true, '敌军战力耗尽，我方全线突破！');
        else if (this.tickets.blue <= 0) this.finishGame(false, '我方战力耗尽，防线失守。');
      } else {
        if (this.wave >= this.maxWaves && this.waveSpawnQueue === 0 && !this.soldiers.some((s) => s.team === RED && s.state === 'alive')) {
          this.finishGame(true, '成功守住战壕，击退全部 6 波攻势！');
        } else if (this.map.sectors.filter((s) => s.owner === BLUE).length === 0 && this.soldiers.filter((s) => s.team === BLUE && s.state === 'alive').length === 0) {
          this.finishGame(false, '防线崩溃，据点全部沦陷。');
        }
      }
    }

    updateSectors(dt) {
      let blueHeld = 0;
      let redHeld = 0;
      for (const sec of this.map.sectors) {
        let bCount = 0, rCount = 0;
        for (const s of this.soldiers) {
          if (s.state !== 'alive') continue;
          if (dist(s.x, s.y, sec.x, sec.y) <= sec.radius) {
            if (s.team === BLUE) bCount += s.spec.armor ? 2 : 1;
            else rCount += s.spec.armor ? 2 : 1;
          }
        }
        const diff = bCount - rCount;
        const prevOwner = sec.owner;
        if (diff !== 0) {
          sec.capture = clamp(sec.capture + Math.sign(diff) * Math.min(3.5, Math.abs(diff)) * 12 * dt, -100, 100);
        }
        if (sec.capture >= 100) sec.owner = BLUE;
        else if (sec.capture <= -100) sec.owner = RED;
        else if (Math.abs(sec.capture) < 20) sec.owner = null;

        if (prevOwner !== sec.owner && sec.owner !== null) {
          this.postTicker(`🚩 据点易主：「${sec.name}」已被${sec.owner === BLUE ? '我军' : '敌军'}占领`);
          this.sfx.play('chirp');
        }
        if (sec.owner === BLUE) blueHeld++;
        if (sec.owner === RED) redHeld++;
      }

      const blueIncome = 5.2 + blueHeld * 3.0;
      const redIncome = 5.0 + redHeld * 2.8;
      this.supply.blue = Math.min(600, this.supply.blue + blueIncome * dt);
      this.supply.red = Math.min(600, this.supply.red + redIncome * dt);
      this.blueIncomeRate = blueIncome;

      if (this.mode === 'frontlines') {
        if (blueHeld > redHeld) {
          this.tickets.red = Math.max(0, this.tickets.red - (blueHeld - redHeld) * 0.72 * dt);
        } else if (redHeld > blueHeld) {
          this.tickets.blue = Math.max(0, this.tickets.blue - (redHeld - blueHeld) * 0.65 * dt);
        }
      }
    }

    updateModeFlow(dt) {
      if (this.mode !== 'defense') return;
      const waveBtn = document.getElementById('btn-start-wave-now');
      if (this.prepTimer > 0) {
        this.prepTimer = Math.max(0, this.prepTimer - dt);
        waveBtn.classList.remove('hidden');
        if (this.prepTimer === 0) {
          waveBtn.classList.add('hidden');
          this.triggerNextWave();
        }
        return;
      }
      waveBtn.classList.add('hidden');

      this.waveCheckTimer -= dt;
      if (this.waveCheckTimer <= 0) {
        this.waveCheckTimer = 1.6;
        const aliveRed = this.soldiers.filter((s) => s.team === RED && s.state === 'alive').length;
        if (this.waveSpawnQueue > 0) {
          this.spawnDefenseWaveUnit();
          this.waveSpawnQueue--;
        } else if (aliveRed === 0 && this.wave < this.maxWaves) {
          this.supply.blue += 85;
          this.postTicker(`第 ${this.wave} 波击退！获得 +85 补给，短暂整备后迎来下一波`);
          this.prepTimer = 12;
        }
      }
    }

    triggerNextWave() {
      this.wave++;
      this.waveSpawnQueue = 2 + this.wave;
      this.waveCheckTimer = 0.2;
      this.postTicker(`⚠️ 警报：敌军第 ${this.wave}/${this.maxWaves} 波攻势发起！`);
      this.sfx.play('boom');
    }

    spawnDefenseWaveUnit() {
      const pool = this.wave <= 2
        ? ['rifle', 'rifle', 'guerrilla', 'rpg']
        : ['rifle', 'mg', 'drone', 'at', 'bmp', 'technical'];
      const uType = pick(pool);
      const y = rand(210, 790);
      const sq = this.spawnSquad(RED, uType, 1490, y);
      const targetSec = pick([this.map.sectors[1], this.map.sectors[0]]);
      this.issueSquadMove(sq, targetSec.x + rand(-40, 40), targetSec.y + rand(-40, 40), 'move');
    }

    updateSupplyTrucks(dt) {
      this.supplyTruckTimer -= dt;
      if (this.supplyTruckTimer <= 0) {
        this.supplyTruckTimer = 11.5;
        for (const team of [BLUE, RED]) {
          const owned = this.map.sectors.filter((s) => s.owner === team);
          if (owned.length === 0) continue;
          const dest = pick(owned);
          const hq = this.map.hqs[team];
          this.supplyTrucks.push({
            team,
            x: hq.x, y: hq.y,
            destX: dest.x, destY: dest.y,
            speed: 82,
            delivered: false
          });
        }
      }

      for (let i = this.supplyTrucks.length - 1; i >= 0; i--) {
        const tr = this.supplyTrucks[i];
        const a = angleTo(tr.x, tr.y, tr.destX, tr.destY);
        tr.x += Math.cos(a) * tr.speed * dt;
        tr.y += Math.sin(a) * tr.speed * dt;
        if (dist(tr.x, tr.y, tr.destX, tr.destY) < 28) {
          this.supply[tr.team] = Math.min(600, this.supply[tr.team] + 15);
          // Resupply nearby squads
          for (const sq of this.squads) {
            if (sq.team === tr.team && !sq.dead) {
              const c = this.getSquadCenter(sq);
              if (dist(c.x, c.y, tr.x, tr.y) < 160) {
                sq.grenadesLeft = Math.min(sq.spec.grenades || 0, sq.grenadesLeft + 1);
                sq.smokesLeft = Math.min(sq.spec.smokes || 0, sq.smokesLeft + 1);
                if (sq.spec.droneStock) sq.droneStock = Math.min(sq.spec.droneStock, sq.droneStock + 1);
              }
            }
          }
          if (tr.team === BLUE) {
            this.floatingTexts.push({ x: tr.x, y: tr.y - 10, text: '+补给', color: COLORS.olive, t: 1.4 });
          }
          this.supplyTrucks.splice(i, 1);
        }
      }
    }

    runEnemyCommander() {
      if (this.mode === 'defense') {
        // Occasionally drop a drone or telegraphed mortar during defense
        if (this.prepTimer <= 0 && this.supportCd.red <= 0 && this.wave >= 2) {
          const blues = this.soldiers.filter((s) => s.team === BLUE && s.state === 'alive');
          if (blues.length > 0) {
            const tgt = pick(blues);
            this.artillery.push({ team: RED, x: tgt.x + rand(-40, 40), y: tgt.y + rand(-40, 40), fuse: 2.3, maxFuse: 2.3, radius: 56, dmg: 65 });
            this.supportCd.red = 20;
            this.postTicker('⚠️ 敌方迫击炮来袭，红圈提示士兵规避！');
          }
        }
        return;
      }

      const redFac = FACTIONS[this.enemyFactionId];
      const redSquads = this.squads.filter((s) => s.team === RED && !s.dead);
      // Reinforce enemy
      if (redSquads.length < 7 && this.supply.red >= 55) {
        const pickItem = pick(redFac.roster.filter((r) => r.cost <= this.supply.red));
        if (pickItem) {
          this.supply.red -= pickItem.cost;
          const hq = this.map.hqs.red;
          const sq = this.spawnSquad(RED, pickItem.type, hq.x - rand(35, 80), hq.y + rand(-130, 130));
          const sec = pick(this.map.sectors);
          this.issueSquadMove(sq, sec.x + rand(-35, 35), sec.y + rand(-35, 35));
        }
      }

      // Direct idle or holding squads to contest neutral/blue sectors
      for (const sq of redSquads) {
        if (sq.order === 'dig' || sq.order === 'garrison') continue;
        const c = this.getSquadCenter(sq);
        const targetSec = this.map.sectors
          .filter((s) => s.owner !== RED)
          .sort((a, b) => dist(c.x, c.y, a.x, a.y) - dist(c.x, c.y, b.x, b.y))[0];
        if (targetSec && dist(c.x, c.y, targetSec.x, targetSec.y) > 120) {
          this.issueSquadMove(sq, targetSec.x + rand(-55, 55), targetSec.y + rand(-55, 55));
        }
      }

      // Enemy telegraphed mortar
      if (this.supply.red >= 65 && this.supportCd.red <= 0 && this.elapsed > 14) {
        const blues = this.soldiers.filter((s) => s.team === BLUE && s.state === 'alive');
        if (blues.length >= 3) {
          const tgt = pick(blues);
          this.supply.red -= 65;
          this.supportCd.red = 24;
          for (let i = 0; i < 2; i++) {
            this.artillery.push({
              team: RED,
              x: tgt.x + rand(-48, 48),
              y: tgt.y + rand(-48, 48),
              fuse: 2.25 + i * 0.45,
              maxFuse: 2.25 + i * 0.45,
              radius: 56,
              dmg: 68
            });
          }
          this.postTicker('⚠️ 敌方炮火来袭：红圈落点提示，士兵正在散开');
        }
      }
    }

    runBlueCopilot() {
      const blueFac = FACTIONS[this.playerFactionId];
      const blueSquads = this.squads.filter((s) => s.team === BLUE && !s.dead);
      if (blueSquads.length < 7 && this.supply.blue >= 48) {
        const opts = blueFac.roster.filter((r) => r.cost <= this.supply.blue);
        if (opts.length > 0) {
          const item = pick(opts);
          this.buyUnit(item);
        }
      }
      for (const sq of blueSquads) {
        if (sq.order === 'dig') continue;
        const c = this.getSquadCenter(sq);
        const targetSec = this.map.sectors
          .filter((s) => s.owner !== BLUE)
          .sort((a, b) => dist(c.x, c.y, a.x, a.y) - dist(c.x, c.y, b.x, b.y))[0];
        if (targetSec && dist(c.x, c.y, targetSec.x, targetSec.y) > 105) {
          this.issueSquadMove(sq, targetSec.x + rand(-50, 50), targetSec.y + rand(-50, 50));
        }
      }
    }

    updateSquads(dt) {
      for (const sq of this.squads) {
        if (sq.dead) continue;
        if (sq.tunnelCd > 0) sq.tunnelCd -= dt;

        // Track target enemy if assaulting
        if (sq.order === 'attack' && sq.targetSquadId) {
          const tgt = this.squads.find((o) => o.id === sq.targetSquadId && !o.dead);
          if (!tgt) {
            sq.order = 'hold';
            sq.targetSquadId = null;
          } else {
            const tc = this.getSquadCenter(tgt);
            sq.anchorX = lerp(sq.anchorX, tc.x, 0.08);
            sq.anchorY = lerp(sq.anchorY, tc.y, 0.08);
          }
        }

        // Trench digging progression
        if (sq.order === 'dig') {
          let seg = this.trenches.find((t) => t.id === sq.trenchTargetId && t.builtProgress < 1);
          if (!seg) {
            // Find next unfinished nearby segment
            const c = this.getSquadCenter(sq);
            seg = this.trenches
              .filter((t) => t.team === sq.team && t.builtProgress < 1)
              .sort((a, b) => dist(c.x, c.y, a.mx, a.my) - dist(c.x, c.y, b.mx, b.my))[0];
            if (seg) {
              sq.trenchTargetId = seg.id;
              sq.anchorX = seg.mx;
              sq.anchorY = seg.my;
            } else {
              sq.order = 'hold';
              sq.trenchTargetId = null;
            }
          }
          if (seg) {
            const alive = this.getAliveSoldiers(sq);
            const nearDiggers = alive.filter((s) => dist(s.x, s.y, seg.mx, seg.my) < 58);
            if (nearDiggers.length > 0) {
              const rate = (sq.spec.digRate || 1) * (0.28 + nearDiggers.length * 0.09);
              seg.builtProgress = Math.min(1, seg.builtProgress + rate * dt);
              nearDiggers.forEach((d) => { d.digAnim += dt * 7; });
              if (seg.builtProgress >= 1) {
                this.stats.trenchesDug++;
              }
            }
          }
        }

        // FPV Drone / Land UGV launching
        if (sq.spec.role === 'drone_op' && sq.droneStock > 0) {
          const alive = this.getAliveSoldiers(sq);
          if (alive.length > 0) {
            sq.droneTimer -= dt;
            if (sq.droneTimer <= 0) {
              const op = alive[0];
              const foe = this.findPriorityDroneTarget(sq.team, op.x, op.y);
              if (foe) {
                sq.droneTimer = sq.spec.droneCd;
                sq.droneStock--;
                const kind = sq.spec.droneType;
                this.drones.push({
                  id: this.nextId++,
                  team: sq.team,
                  kind,
                  x: op.x,
                  y: op.y,
                  targetX: foe.x,
                  targetY: foe.y,
                  targetSoldierId: foe.id,
                  speed: kind === 'fpv' ? 168 : 118,
                  hp: 25,
                  radius: kind === 'fpv' ? 6 : 7,
                  blastRadius: kind === 'fpv' ? 58 : 74,
                  dmg: kind === 'fpv' ? 88 : 98,
                  trail: []
                });
                if (sq.team === BLUE) {
                  this.floatingTexts.push({ x: op.x, y: op.y - 12, text: kind === 'fpv' ? 'FPV起飞' : '无人车出击', color: COLORS.rust, t: 1.2 });
                }
              }
            }
          }
        }

        // Summarize AI status text for roster pills
        const alive = this.getAliveSoldiers(sq);
        const wounded = sq.soldiers.filter((s) => s.state === 'wounded').length;
        const inCover = alive.filter((s) => !!s.coverType).length;
        const pinned = alive.some((s) => s.suppression >= 60);
        const rescuing = alive.some((s) => !!s.rescueTargetId);

        if (rescuing) sq.aiStateText = '救护';
        else if (wounded > 0) sq.aiStateText = `伤${wounded}`;
        else if (sq.order === 'dig') sq.aiStateText = '挖壕';
        else if (sq.order === 'garrison') sq.aiStateText = '驻守';
        else if (pinned) sq.aiStateText = '压制';
        else if (inCover > 0) sq.aiStateText = '掩体';
        else if (sq.order === 'attack') sq.aiStateText = '集火';
        else if (sq.order === 'move') sq.aiStateText = '机动';
        else sq.aiStateText = '待命';
      }
    }

    findPriorityDroneTarget(team, ox, oy) {
      const enemyTeam = team === BLUE ? RED : BLUE;
      let best = null;
      let bestScore = -1e9;
      for (const s of this.soldiers) {
        if (s.team !== enemyTeam || s.state !== 'alive') continue;
        const d = dist(ox, oy, s.x, s.y);
        if (d > 900) continue;
        const bonus = s.spec.armor ? 380 : (s.type === 'mg' || s.type === 'at' || s.type === 'rpg' ? 180 : 0);
        const score = bonus - d * 0.6;
        if (score > bestScore) { bestScore = score; best = s; }
      }
      return best;
    }

    findNearestEnemySoldier(x, y, team, maxRange = 999) {
      let best = null;
      let bestD = maxRange;
      for (const s of this.soldiers) {
        if (s.team === team || s.state !== 'alive') continue;
        const d = dist(x, y, s.x, s.y);
        if (d < bestD) { bestD = d; best = s; }
      }
      return best;
    }

    hasLineOfSight(x1, y1, x2, y2) {
      for (const sm of this.smokes) {
        if (segIntersectsCircle(x1, y1, x2, y2, sm.x, sm.y, sm.radius * 0.78)) {
          return false;
        }
      }
      return true;
    }

    evaluateBestCover(s, squad) {
      // If garrisoned inside intact building
      if (squad.order === 'garrison' && squad.garrisonBuildingId) {
        const b = this.map.buildings.find((it) => it.id === squad.garrisonBuildingId && !it.destroyed);
        if (b) {
          const slots = [
            { x: b.x + 8, y: b.y + 8 },
            { x: b.x + b.w - 8, y: b.y + 8 },
            { x: b.x + 8, y: b.y + b.h - 8 },
            { x: b.x + b.w - 8, y: b.y + b.h - 8 },
            { x: b.x + b.w / 2, y: b.y + 8 },
            { x: b.x + b.w / 2, y: b.y + b.h - 8 }
          ];
          const sl = slots[s.windowSlot % slots.length];
          return { x: sl.x, y: sl.y, type: 'building', dir: s.facing };
        }
      }

      if (s.spec.armor) return null;

      const foe = this.findNearestEnemySoldier(s.x, s.y, s.team, 480);
      const threatX = foe ? foe.x : (s.team === BLUE ? WORLD_W : 0);
      const threatY = foe ? foe.y : s.y;
      const ax = squad.anchorX;
      const ay = squad.anchorY;

      let best = null;
      let bestScore = -1e9;

      // Check trenches (highest quality omni-directional defilade)
      for (const t of this.trenches) {
        if (t.builtProgress < 0.75) continue;
        const dA = dist(t.mx, t.my, ax, ay);
        if (dA > 125) continue;
        const sc = 95 - dA * 0.55 - dist(t.mx, t.my, s.x, s.y) * 0.15 + (t.team === s.team ? 14 : -10);
        if (sc > bestScore) {
          bestScore = sc;
          best = { x: t.mx + rand(-4, 4), y: t.my + rand(-4, 4), type: 'trench', dir: angleTo(t.mx, t.my, threatX, threatY) };
        }
      }

      // Check stone walls
      for (const w of this.map.walls) {
        const cl = segPointClosest(ax, ay, w.x1, w.y1, w.x2, w.y2);
        if (cl.d > 105) continue;
        const ang = angleTo(threatX, threatY, cl.x, cl.y);
        const cx = cl.x + Math.cos(ang) * 10;
        const cy = cl.y + Math.sin(ang) * 10;
        const sc = 65 - cl.d * 0.45 - dist(cx, cy, s.x, s.y) * 0.12;
        if (sc > bestScore) {
          bestScore = sc;
          best = { x: cx, y: cy, type: 'wall', dir: angleTo(cx, cy, threatX, threatY) };
        }
      }

      // Check rubble buildings
      for (const b of this.map.buildings) {
        if (!b.destroyed) continue;
        const bx = b.x + b.w / 2;
        const by = b.y + b.h / 2;
        const dA = dist(bx, by, ax, ay);
        if (dA > 105) continue;
        const ang = angleTo(threatX, threatY, bx, by);
        const cx = bx + Math.cos(ang) * (b.w * 0.35);
        const cy = by + Math.sin(ang) * (b.h * 0.35);
        const sc = 68 - dA * 0.4;
        if (sc > bestScore) {
          bestScore = sc;
          best = { x: cx, y: cy, type: 'rubble', dir: angleTo(cx, cy, threatX, threatY) };
        }
      }

      // Check trees (standing or fallen trunks!)
      for (const tr of this.map.trees) {
        const dA = dist(tr.x, tr.y, ax, ay);
        if (dA > 98) continue;
        const ang = angleTo(threatX, threatY, tr.x, tr.y);
        const cx = tr.x + Math.cos(ang) * (tr.r * 0.9);
        const cy = tr.y + Math.sin(ang) * (tr.r * 0.9);
        const sc = (tr.fallen ? 55 : 44) - dA * 0.42;
        if (sc > bestScore) {
          bestScore = sc;
          best = { x: cx, y: cy, type: 'tree', dir: angleTo(cx, cy, threatX, threatY) };
        }
      }

      // Check friendly vehicles as mobile cover
      for (const v of this.soldiers) {
        if (v.team !== s.team || v.state !== 'alive' || !v.spec.armor) continue;
        const dA = dist(v.x, v.y, ax, ay);
        if (dA > 95) continue;
        const ang = angleTo(threatX, threatY, v.x, v.y);
        const cx = v.x + Math.cos(ang) * 24;
        const cy = v.y + Math.sin(ang) * 24;
        const sc = 60 - dA * 0.4;
        if (sc > bestScore) {
          bestScore = sc;
          best = { x: cx, y: cy, type: 'vehicle', dir: angleTo(cx, cy, threatX, threatY) };
        }
      }

      return best;
    }

    updateSoldier(s, dt) {
      const sq = this.squads.find((o) => o.id === s.squadId);
      if (!sq) return;

      s.flashTimer = Math.max(0, s.flashTimer - dt);
      s.underFireTimer = Math.max(0, s.underFireTimer - dt);
      s.ropeTimer = Math.max(0, s.ropeTimer - dt);
      s.suppression = Math.max(0, s.suppression - (s.coverType ? 18 : 10) * dt);

      // --- WOUNDED STATE ---
      if (s.state === 'wounded') {
        s.bleedTimer -= dt;
        if (s.bleedTimer <= 0) {
          s.state = 'dead';
          if (this.mode === 'frontlines') {
            this.tickets[s.team] = Math.max(0, this.tickets[s.team] - 0.8);
          }
          if (s.team === BLUE) this.stats.losses++;
          else this.stats.kills++;
        }
        return;
      }

      // --- AUTO-SMOKE when heavily suppressed out of strong cover ---
      if (!s.spec.armor && s.suppression >= 68 && (!s.coverType || s.coverType === 'tree') && sq.smokesLeft > 0 && s.underFireTimer > 0.2) {
        sq.smokesLeft--;
        const foe = this.findNearestEnemySoldier(s.x, s.y, s.team, 300);
        const a = foe ? angleTo(s.x, s.y, foe.x, foe.y) : s.facing;
        this.spawnSmoke(s.x + Math.cos(a) * 32, s.y + Math.sin(a) * 32, 62, 8.5);
        this.stats.smokesPopped++;
        if (s.team === BLUE) this.postTicker(`💨 自动发烟：${sq.label} 遭遇压制，主动施放烟雾`);
      }

      // --- DODGE GRENADE / ARTILLERY ---
      if (!s.spec.armor && s.dodgeTimer <= 0) {
        for (const g of this.grenades) {
          if (g.team !== s.team && dist(s.x, s.y, g.tx, g.ty) < 68) {
            const ang = angleTo(g.tx, g.ty, s.x, s.y) + rand(-0.35, 0.35);
            s.dodgeTarget = { x: clamp(s.x + Math.cos(ang) * 72, 45, WORLD_W - 45), y: clamp(s.y + Math.sin(ang) * 72, 45, WORLD_H - 45) };
            s.dodgeTimer = 0.95;
            if (s.team === BLUE) this.stats.grenadesDodged++;
            this.particles.push({ x: s.x, y: s.y, r: 4, maxR: 16, color: COLORS.inkSoft, t: 0.4, maxT: 0.4, ring: true });
            break;
          }
        }
        if (s.dodgeTimer <= 0) {
          for (const ar of this.artillery) {
            if (ar.team !== s.team && dist(s.x, s.y, ar.x, ar.y) < ar.radius + 10) {
              const ang = angleTo(ar.x, ar.y, s.x, s.y);
              s.dodgeTarget = { x: clamp(ar.x + Math.cos(ang) * (ar.radius + 28), 45, WORLD_W - 45), y: clamp(ar.y + Math.sin(ang) * (ar.radius + 28), 45, WORLD_H - 45) };
              s.dodgeTimer = 1.1;
              break;
            }
          }
        }
      }

      if (s.dodgeTimer > 0 && s.dodgeTarget) {
        s.dodgeTimer -= dt;
        const a = angleTo(s.x, s.y, s.dodgeTarget.x, s.dodgeTarget.y);
        s.x = clamp(s.x + Math.cos(a) * s.spec.speed * 1.65 * dt, 40, WORLD_W - 40);
        s.y = clamp(s.y + Math.sin(a) * s.spec.speed * 1.65 * dt, 40, WORLD_H - 40);
        s.facing = a;
        return;
      }

      // --- 3-TIER WOUNDED RESCUE AI ---
      if (!s.spec.armor && s.suppression < 65) {
        const didRescue = this.tryRescueBehavior(s, sq, dt);
        if (didRescue) return;
      }

      // --- Cover Selection & Movement ---
      s.coverCheckTimer -= dt;
      if (s.coverCheckTimer <= 0) {
        s.coverCheckTimer = 0.45 + rand(0, 0.2);
        const best = this.evaluateBestCover(s, sq);
        if (best) {
          s.coverX = best.x;
          s.coverY = best.y;
          s.coverType = dist(s.x, s.y, best.x, best.y) < 18 ? best.type : null;
          s.coverDir = best.dir;
        } else {
          s.coverX = null;
          s.coverY = null;
          s.coverType = null;
        }
      }

      // Choose desired destination
      let destX = sq.anchorX + Math.cos(s.windowSlot * 1.9) * (s.spec.armor ? 0 : 22);
      let destY = sq.anchorY + Math.sin(s.windowSlot * 1.9) * (s.spec.armor ? 0 : 22);
      if (s.coverX !== null && (sq.order !== 'move' || dist(s.x, s.y, sq.anchorX, sq.anchorY) < 140)) {
        destX = s.coverX;
        destY = s.coverY;
      }

      const dDest = dist(s.x, s.y, destX, destY);
      const speedMult = s.suppression >= 60 ? 0.42 : 1.0;
      if (dDest > 6) {
        const a = angleTo(s.x, s.y, destX, destY);
        const step = Math.min(dDest, s.spec.speed * speedMult * dt);
        s.x = clamp(s.x + Math.cos(a) * step, 40, WORLD_W - 40);
        s.y = clamp(s.y + Math.sin(a) * step, 40, WORLD_H - 40);
        if (!this.findNearestEnemySoldier(s.x, s.y, s.team, s.spec.range)) {
          s.facing = a;
        }
      } else if (sq.order === 'garrison' && sq.garrisonBuildingId) {
        s.garrisoned = true;
        s.coverType = 'building';
      }

      // Soft separation
      if (!s.spec.armor && !s.garrisoned) {
        for (const o of this.soldiers) {
          if (o === s || o.state !== 'alive' || o.garrisoned || o.spec.armor) continue;
          const d = dist(s.x, s.y, o.x, o.y);
          if (d > 0.1 && d < 12) {
            const push = (12 - d) * 1.8 * dt;
            const a = angleTo(o.x, o.y, s.x, s.y);
            s.x = clamp(s.x + Math.cos(a) * push, 40, WORLD_W - 40);
            s.y = clamp(s.y + Math.sin(a) * push, 40, WORLD_H - 40);
          }
        }
      }

      // --- Combat Engagement ---
      s.fireTimer -= dt;
      s.atTimer -= dt;
      const foe = this.findNearestEnemySoldier(s.x, s.y, s.team, s.spec.range);
      if (foe && this.hasLineOfSight(s.x, s.y, foe.x, foe.y)) {
        s.facing = angleTo(s.x, s.y, foe.x, foe.y);
        const dFoe = dist(s.x, s.y, foe.x, foe.y);

        // Auto-throw grenade against covered enemies
        if (!s.spec.armor && sq.grenadesLeft > 0 && s.grenadeTimer <= 0 && dFoe >= 48 && dFoe <= 135 && foe.coverType) {
          sq.grenadesLeft--;
          s.grenadeTimer = 7.5;
          this.grenades.push({
            team: s.team,
            sx: s.x, sy: s.y,
            tx: foe.x + rand(-10, 10),
            ty: foe.y + rand(-10, 10),
            t: 0,
            dur: 0.95
          });
        }
        s.grenadeTimer = Math.max(0, s.grenadeTimer - dt);

        // Anti-armor rocket / Javelin / RPG
        if (s.spec.atDmg && foe.spec.armor && s.atTimer <= 0) {
          s.atTimer = s.spec.atCooldown || 4.0;
          this.applyDamage(foe, s.spec.atDmg, 28, true);
          this.tracers.push({ x1: s.x, y1: s.y, x2: foe.x, y2: foe.y, color: COLORS.rust, width: 2.3, t: 0.24, maxT: 0.24 });
          this.particles.push({ x: foe.x, y: foe.y, r: 4, maxR: 26, color: COLORS.rust, t: 0.35, maxT: 0.35, ring: false });
          this.sfx.play('boom');
          return;
        }

        if (s.fireTimer <= 0) {
          const pronePen = s.suppression >= 60 ? 1.35 : 1.0;
          s.fireTimer = (s.spec.fireRate || 0.85) * pronePen * rand(0.85, 1.15);
          this.tracers.push({
            x1: s.x + Math.cos(s.facing) * 7,
            y1: s.y + Math.sin(s.facing) * 7,
            x2: foe.x + rand(-5, 5),
            y2: foe.y + rand(-5, 5),
            color: s.team === BLUE ? '#2b5f94' : '#b53328',
            width: s.spec.armor ? 1.7 : 1.0,
            t: 0.13,
            maxT: 0.13
          });
          this.applyDamage(foe, s.spec.dmg, s.spec.supDmg || 8, !!s.spec.armor);
          this.sfx.play('shot');
        }
      }
    }

    tryRescueBehavior(s, sq, dt) {
      // Find nearby wounded friendly soldier
      let wounded = null;
      let bestD = s.spec.role === 'medic' ? 280 : 108;
      for (const w of this.soldiers) {
        if (w.team !== s.team || w.state !== 'wounded') continue;
        const d = dist(s.x, s.y, w.x, w.y);
        if (d < bestD) { bestD = d; wounded = w; }
      }
      if (!wounded) {
        s.rescueTargetId = null;
        s.rescuerMode = null;
        return false;
      }

      // TIER 3: Rope Rescue if wounded is under active enemy fire & rescuer is in cover within 108px!
      if (wounded.underFireTimer > 0 && s.coverType && bestD <= 108 && bestD > 20) {
        s.rescueTargetId = wounded.id;
        s.rescuerMode = 'rope';
        s.ropeTimer = 0.25;
        s.ropeTargetX = wounded.x;
        s.ropeTargetY = wounded.y;
        const a = angleTo(wounded.x, wounded.y, s.x, s.y);
        wounded.x += Math.cos(a) * 52 * dt;
        wounded.y += Math.sin(a) * 52 * dt;
        if (dist(s.x, s.y, wounded.x, wounded.y) <= 22) {
          wounded.state = 'alive';
          wounded.hp = wounded.maxHp * 0.65;
          wounded.suppression = 30;
          s.rescueTargetId = null;
          s.rescuerMode = null;
          if (s.team === BLUE) {
            this.stats.rescues++;
            this.stats.ropeRescues++;
            this.postTicker(`🪢 绳索拖救：友军在掩体内扔出救援绳，将重伤员拉回并抢救！`);
          }
          this.floatingTexts.push({ x: wounded.x, y: wounded.y - 12, text: '绳索获救', color: COLORS.olive, t: 1.4 });
        }
        return true;
      }

      // TIER 1 (Stretcher, 2 alive medics) & TIER 2 (Solo Drag, 1 medic)
      if (s.spec.role === 'medic') {
        s.rescueTargetId = wounded.id;
        const otherMedic = this.getAliveSoldiers(sq).find((m) => m !== s && m.spec.role === 'medic');
        s.rescuerMode = otherMedic ? 'stretcher' : 'drag';
        const dW = dist(s.x, s.y, wounded.x, wounded.y);
        if (dW > 18) {
          const a = angleTo(s.x, s.y, wounded.x, wounded.y);
          s.x += Math.cos(a) * s.spec.speed * 1.08 * dt;
          s.y += Math.sin(a) * s.spec.speed * 1.08 * dt;
          s.facing = a;
        } else {
          // Haul back toward HQ/safe cover & stabilize
          const safe = this.map.hqs[s.team];
          const pullSpeed = otherMedic ? 54 : 32;
          const a = angleTo(wounded.x, wounded.y, safe.x, safe.y);
          s.x += Math.cos(a) * pullSpeed * dt;
          s.y += Math.sin(a) * pullSpeed * dt;
          wounded.x = s.x + Math.cos(a + Math.PI) * 10;
          wounded.y = s.y + Math.sin(a + Math.PI) * 10;
          wounded.bleedTimer = Math.min(28, wounded.bleedTimer + dt * 5);
          if (wounded.underFireTimer <= 0 || dist(wounded.x, wounded.y, safe.x, safe.y) < 180) {
            wounded.bleedTimer += dt * 4;
            wounded.healProg = (wounded.healProg || 0) + (otherMedic ? 0.55 : 0.34) * dt;
            if (wounded.healProg >= 1) {
              wounded.state = 'alive';
              wounded.hp = wounded.maxHp * 0.72;
              wounded.healProg = 0;
              s.rescueTargetId = null;
              s.rescuerMode = null;
              if (s.team === BLUE) {
                this.stats.rescues++;
                this.postTicker(otherMedic ? '🩹 担架救援：双人医疗组成功稳住并救起伤员' : '🩹 单兵拖拽：医疗兵冒死拖回并救活战友');
              }
              this.floatingTexts.push({ x: wounded.x, y: wounded.y - 12, text: '已救治', color: COLORS.olive, t: 1.3 });
            }
          }
        }
        return true;
      }

      return false;
    }

    applyDamage(target, dmg, supDmg, heavy) {
      if (target.state === 'dead') return;
      let mult = 1.0;
      if (target.coverType === 'building') mult = 0.28;
      else if (target.coverType === 'trench') mult = 0.35;
      else if (target.coverType === 'wall' || target.coverType === 'rubble') mult = 0.48;
      else if (target.coverType === 'tree' || target.coverType === 'vehicle') mult = 0.62;
      if (heavy) mult = Math.max(mult, 0.72);
      if (target.spec.armor && !heavy) mult *= 0.28;

      target.hp -= dmg * mult;
      target.suppression = Math.min(100, target.suppression + supDmg * mult);
      target.underFireTimer = 1.6;
      target.flashTimer = 0.14;

      if (target.hp <= 0) {
        if (!target.spec.armor && target.state === 'alive' && !heavy && Math.random() < 0.62) {
          target.state = 'wounded';
          target.hp = 1;
          target.bleedTimer = 28;
          target.healProg = 0;
        } else {
          target.state = 'dead';
          if (this.mode === 'frontlines') {
            this.tickets[target.team] = Math.max(0, this.tickets[target.team] - (target.spec.armor ? 6 : 1.1));
          }
          if (target.team === BLUE) this.stats.losses++;
          else this.stats.kills++;
          if (target.spec.armor) {
            this.explode(target.x, target.y, 48, 30, target.team === BLUE ? RED : BLUE);
          }
        }
      }
    }

    explode(x, y, radius, dmg, attackerTeam) {
      this.craters.push({ x, y, r: radius * rand(0.28, 0.44) });
      if (this.craters.length > 75) this.craters.shift();

      this.particles.push({ x, y, r: 4, maxR: radius * 0.9, color: COLORS.rust, t: 0.45, maxT: 0.45, ring: false });
      this.particles.push({ x, y, r: 6, maxR: radius * 1.15, color: COLORS.ink, t: 0.52, maxT: 0.52, ring: true });
      this.sfx.play('boom');

      // Destroy nearby trees -> fallen cover logs!
      for (const tr of this.map.trees) {
        if (!tr.fallen && dist(tr.x, tr.y, x, y) <= radius + 12) {
          tr.fallen = true;
          tr.fallAngle = angleTo(x, y, tr.x, tr.y);
        }
      }
      // Damage buildings -> rubble cover!
      for (const b of this.map.buildings) {
        if (b.destroyed) continue;
        const bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
        if (dist(bcx, bcy, x, y) <= radius + 34) {
          b.hp -= dmg * 1.25;
          if (b.hp <= 0) {
            b.destroyed = true;
            this.postTicker(`🏚 建筑坍塌：「${b.label}」化为废墟，仍可充当掩体`);
            for (const sqId of b.occupants) {
              const sq = this.squads.find((s) => s.id === sqId);
              if (sq) {
                sq.garrisonBuildingId = null;
                sq.order = 'hold';
                sq.soldiers.forEach((sol) => { sol.garrisoned = false; });
              }
            }
            b.occupants = [];
          }
        }
      }

      // Splash damage to soldiers
      for (const s of this.soldiers) {
        if (s.state === 'dead') continue;
        const d = dist(s.x, s.y, x, y);
        if (d <= radius) {
          const falloff = 1 - (d / radius) * 0.55;
          const isFriendlyFire = s.team === attackerTeam;
          this.applyDamage(s, dmg * falloff * (isFriendlyFire ? 0.18 : 1), 35, true);
        }
      }
    }

    updateGrenades(dt) {
      for (let i = this.grenades.length - 1; i >= 0; i--) {
        const g = this.grenades[i];
        g.t += dt;
        if (g.t >= g.dur) {
          this.explode(g.tx, g.ty, 46, 52, g.team);
          this.grenades.splice(i, 1);
        }
      }
    }

    updateDrones(dt) {
      for (let i = this.drones.length - 1; i >= 0; i--) {
        const d = this.drones[i];
        let tgt = this.soldiers.find((s) => s.id === d.targetSoldierId && s.state === 'alive');
        if (!tgt) tgt = this.findPriorityDroneTarget(d.team, d.x, d.y);
        if (tgt) {
          d.targetX = tgt.x;
          d.targetY = tgt.y;
          d.targetSoldierId = tgt.id;
        }

        const a = angleTo(d.x, d.y, d.targetX, d.targetY);
        d.x += Math.cos(a) * d.speed * dt;
        d.y += Math.sin(a) * d.speed * dt;
        d.trail.push({ x: d.x, y: d.y });
        if (d.trail.length > 12) d.trail.shift();

        // Check Anti-FPV Drone Netting over hostile trenches!
        if (d.kind === 'fpv') {
          let intercepted = false;
          for (const tr of this.trenches) {
            if (!tr.hasDroneNet || tr.team === d.team) continue;
            if (segPointClosest(d.x, d.y, tr.x1, tr.y1, tr.x2, tr.y2).d <= 22) {
              intercepted = true;
              this.particles.push({ x: d.x, y: d.y, r: 3, maxR: 22, color: COLORS.olive, t: 0.4, maxT: 0.4, ring: true });
              this.floatingTexts.push({ x: d.x, y: d.y - 10, text: '防空网拦截', color: COLORS.olive, t: 1.5 });
              if (tr.team === BLUE) {
                this.stats.dronesIntercepted++;
                this.postTicker('🕸 防空网拦截：成功阻截来袭的敌方 FPV 无人机！');
              }
              break;
            }
          }
          if (intercepted) {
            this.drones.splice(i, 1);
            continue;
          }
        }

        if (dist(d.x, d.y, d.targetX, d.targetY) <= 16) {
          this.explode(d.x, d.y, d.blastRadius, d.dmg, d.team);
          this.drones.splice(i, 1);
        }
      }
    }

    updateArtillery(dt) {
      for (let i = this.artillery.length - 1; i >= 0; i--) {
        const ar = this.artillery[i];
        ar.fuse -= dt;
        if (ar.fuse <= 0) {
          this.explode(ar.x, ar.y, ar.radius, ar.dmg, ar.team);
          this.artillery.splice(i, 1);
        }
      }
    }

    spawnSmoke(x, y, radius, dur) {
      this.smokes.push({ x, y, radius, maxRadius: radius, t: dur, maxT: dur });
    }

    updateSmokes(dt) {
      for (let i = this.smokes.length - 1; i >= 0; i--) {
        this.smokes[i].t -= dt;
        if (this.smokes[i].t <= 0) this.smokes.splice(i, 1);
      }
    }

    updateEffects(dt) {
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        this.tracers[i].t -= dt;
        if (this.tracers[i].t <= 0) this.tracers.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        this.particles[i].t -= dt;
        if (this.particles[i].t <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        this.floatingTexts[i].t -= dt;
        this.floatingTexts[i].y -= 14 * dt;
        if (this.floatingTexts[i].t <= 0) this.floatingTexts.splice(i, 1);
      }
      for (let i = this.moveMarkers.length - 1; i >= 0; i--) {
        this.moveMarkers[i].t -= dt;
        if (this.moveMarkers[i].t <= 0) this.moveMarkers.splice(i, 1);
      }
    }

    // --- Dynamic Frontline Influence Grid & Marching Squares ---
    recomputeFrontline() {
      const cw = WORLD_W / GRID_COLS;
      const ch = WORLD_H / GRID_ROWS;
      this.influenceGrid.fill(0);

      for (let gy = 0; gy < GRID_ROWS; gy++) {
        for (let gx = 0; gx < GRID_COLS; gx++) {
          const px = (gx + 0.5) * cw;
          const py = (gy + 0.5) * ch;
          let val = 0;
          // Mild home-base gravity
          val += Math.max(0, 1 - dist(px, py, 115, 500) / 680) * 1.6;
          val -= Math.max(0, 1 - dist(px, py, 1485, 500) / 680) * 1.6;

          for (const sec of this.map.sectors) {
            const w = Math.max(0, 1 - dist(px, py, sec.x, sec.y) / 360);
            val += (sec.capture / 100) * w * 2.2;
          }
          for (const sq of this.squads) {
            if (sq.dead) continue;
            const c = this.getSquadCenter(sq);
            const w = Math.max(0, 1 - dist(px, py, c.x, c.y) / 310);
            val += (sq.team === BLUE ? 1 : -1) * w * (sq.spec.armor ? 1.8 : 1.1);
          }
          for (const tr of this.trenches) {
            if (tr.builtProgress < 1) continue;
            const w = Math.max(0, 1 - dist(px, py, tr.mx, tr.my) / 180);
            val += (tr.team === BLUE ? 0.14 : -0.14) * w;
          }
          this.influenceGrid[gy * GRID_COLS + gx] = val;
        }
      }

      // Extract zero-crossing contour segments (hand-drawn frontline)
      const segs = [];
      for (let gy = 0; gy < GRID_ROWS - 1; gy++) {
        for (let gx = 0; gx < GRID_COLS - 1; gx++) {
          const v0 = this.influenceGrid[gy * GRID_COLS + gx];
          const v1 = this.influenceGrid[gy * GRID_COLS + gx + 1];
          const v2 = this.influenceGrid[(gy + 1) * GRID_COLS + gx + 1];
          const v3 = this.influenceGrid[(gy + 1) * GRID_COLS + gx];

          const x0 = (gx + 0.5) * cw, y0 = (gy + 0.5) * ch;
          const x1 = x0 + cw, y1 = y0 + ch;
          const pts = [];
          const interp = (ax, ay, av, bx, by, bv) => {
            if ((av >= 0 && bv < 0) || (av < 0 && bv >= 0)) {
              const t = av / (av - bv);
              pts.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
            }
          };
          interp(x0, y0, v0, x1, y0, v1);
          interp(x1, y0, v1, x1, y1, v2);
          interp(x1, y1, v2, x0, y1, v3);
          interp(x0, y1, v3, x0, y0, v0);
          if (pts.length === 2) {
            segs.push([pts[0], pts[1]]);
          } else if (pts.length === 4) {
            segs.push([pts[0], pts[1]]);
            segs.push([pts[2], pts[3]]);
          }
        }
      }
      this.frontlineSegments = segs;
    }

    finishGame(victory, message) {
      this.gameOver = true;
      this.running = false;
      const modal = document.getElementById('result-modal');
      document.getElementById('result-stamp').textContent = victory ? '战役胜利' : '防线失守';
      document.getElementById('result-title').textContent = victory ? '作战成功' : '作战失败';
      document.getElementById('result-sub').textContent = message;
      document.getElementById('result-stats').innerHTML = `
        <div class="stat-box"><span>歼灭敌军</span><strong>${this.stats.kills}</strong></div>
        <div class="stat-box"><span>我军阵亡</span><strong>${this.stats.losses}</strong></div>
        <div class="stat-box"><span>战地救援（含绳索 ${this.stats.ropeRescues}）</span><strong>${this.stats.rescues}</strong></div>
        <div class="stat-box"><span>防空网拦机</span><strong>${this.stats.dronesIntercepted}</strong></div>
        <div class="stat-box"><span>挖掘战壕段数</span><strong>${this.stats.trenchesDug}</strong></div>
        <div class="stat-box"><span>规避手雷次数</span><strong>${this.stats.grenadesDodged}</strong></div>
      `;
      modal.classList.remove('hidden');
    }

    // --- Rendering ---
    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Desk background outside map edges
      ctx.fillStyle = '#332f28';
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Apply camera transform
      ctx.translate(this.viewW / 2, this.viewH / 2);
      ctx.scale(this.cam.zoom, this.cam.zoom);
      ctx.translate(-this.cam.x, -this.cam.y);

      // Paper Sheet Base + subtle desk drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(8, 10, WORLD_W, WORLD_H);
      ctx.fillStyle = this.paperPattern || COLORS.paper;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Clip interior map drawing to the paper sheet so road end-caps stay flush
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, WORLD_W, WORLD_H);
      ctx.clip();

      // Territory watercolor wash
      this.drawTerritoryWash(ctx);
      // Grid & Elevation Contours
      this.drawTopoLayer(ctx);
      // Roads & HQs
      this.drawRoadsAndHQs(ctx);
      // Dynamic Frontline dashed contour
      this.drawFrontline(ctx);
      // Strategic Sectors
      this.drawSectors(ctx);
      // Rebel Tunnels
      this.drawTunnels(ctx);
      // Craters
      this.drawCraters(ctx);
      // Walls & Trenches & Anti-Drone Netting
      this.drawWalls(ctx);
      this.drawTrenches(ctx);
      // Trees (standing & fallen cover)
      this.drawTrees(ctx);
      // Destructible Buildings (blueprints & rubble)
      this.drawBuildings(ctx);
      // Supply Trucks
      this.drawSupplyTrucks(ctx);
      // Soldiers & Vehicles
      this.drawSoldiers(ctx);
      // NATO Macro Symbols overlay (fades in when zoomed out)
      this.drawSquadNatoOverlays(ctx);
      // Grenades, Drones, Artillery Warnings
      this.drawCombatObjects(ctx);
      // Tracers, Smokes, Particles, Texts
      this.drawEffects(ctx);
      // Trench Draft preview
      this.drawTrenchDraft(ctx);

      ctx.restore();

      // Crisp map border
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }

    drawTerritoryWash(ctx) {
      const cw = WORLD_W / GRID_COLS;
      const ch = WORLD_H / GRID_ROWS;
      for (let gy = 0; gy < GRID_ROWS; gy++) {
        for (let gx = 0; gx < GRID_COLS; gx++) {
          const v = this.influenceGrid[gy * GRID_COLS + gx];
          if (Math.abs(v) < 0.25) continue;
          const alpha = clamp(Math.abs(v) * 0.036, 0.015, 0.095);
          ctx.fillStyle = v > 0 ? `rgba(30, 90, 150, ${alpha})` : `rgba(181, 51, 40, ${alpha})`;
          ctx.fillRect(gx * cw, gy * ch, cw + 1, ch + 1);
        }
      }
    }

    drawTopoLayer(ctx) {
      // Tactical map grid
      ctx.strokeStyle = COLORS.inkGrid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 160; x < WORLD_W; x += 160) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_H);
      }
      for (let y = 166; y < WORLD_H; y += 166) {
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_W, y);
      }
      ctx.stroke();

      // Grid coordinate labels along margins
      ctx.fillStyle = 'rgba(72, 61, 45, 0.55)';
      ctx.font = 'bold 12px ui-monospace, monospace';
      for (let i = 0; i < 10; i++) {
        ctx.fillText(String.fromCharCode(65 + i), i * 160 + 8, 16);
      }
      for (let j = 0; j < 6; j++) {
        ctx.fillText(String(j + 1), 8, j * 166 + 22);
      }

      // Organic contour hills
      for (const h of this.map.hills) {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.rot);
        for (let r = h.rings; r >= 1; r--) {
          const frac = r / h.rings;
          ctx.strokeStyle = r === 1 ? COLORS.contourMajor : COLORS.contour;
          ctx.lineWidth = r === 1 ? 1.5 : 1.0;
          ctx.beginPath();
          const segs = 28;
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            const wob = 1 + Math.sin(a * 3 + h.elev) * 0.08 + Math.cos(a * 2) * 0.05;
            const px = Math.cos(a) * h.rx * frac * wob;
            const py = Math.sin(a) * h.ry * frac * wob;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(92, 75, 50, 0.45)';
        ctx.font = '10px ui-monospace, monospace';
        ctx.fillText(`${h.elev}m`, -12, 4);
        ctx.restore();
      }
    }

    drawRoadsAndHQs(ctx) {
      for (const rd of this.map.roads) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = COLORS.roadEdge;
        ctx.lineWidth = rd.width + 3;
        ctx.beginPath();
        rd.pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.stroke();

        ctx.strokeStyle = COLORS.road;
        ctx.lineWidth = rd.width;
        ctx.stroke();

        ctx.setLineDash([10, 12]);
        ctx.strokeStyle = 'rgba(110, 92, 65, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      // Draw HQ symbols
      for (const team of [BLUE, RED]) {
        const hq = this.map.hqs[team];
        const col = team === BLUE ? COLORS.blue : COLORS.red;
        ctx.save();
        ctx.fillStyle = team === BLUE ? 'rgba(30,90,150,0.12)' : 'rgba(181,51,40,0.12)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.fillRect(hq.x - 28, hq.y - 22, 56, 44);
        ctx.strokeRect(hq.x - 28, hq.y - 22, 56, 44);
        ctx.fillStyle = col;
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(team === BLUE ? '我方HQ' : '敌方HQ', hq.x, hq.y + 4);
        ctx.restore();
      }
    }

    drawFrontline(ctx) {
      if (this.frontlineSegments.length === 0) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(181, 51, 40, 0.65)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      for (const [a, b] of this.frontlineSegments) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawSectors(ctx) {
      for (const sec of this.map.sectors) {
        const col = sec.owner === BLUE ? COLORS.blue : (sec.owner === RED ? COLORS.red : COLORS.inkSoft);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(sec.x, sec.y, sec.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Capture arc
        if (Math.abs(sec.capture) > 2) {
          ctx.strokeStyle = sec.capture > 0 ? COLORS.blue : COLORS.red;
          ctx.lineWidth = 4;
          const end = -Math.PI / 2 + (Math.abs(sec.capture) / 100) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(sec.x, sec.y, sec.radius + 4, -Math.PI / 2, end);
          ctx.stroke();
        }

        // Flag / sector tag
        ctx.fillStyle = 'rgba(248, 243, 230, 0.88)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.fillRect(sec.x - 42, sec.y - sec.radius - 20, 84, 18);
        ctx.strokeRect(sec.x - 42, sec.y - sec.radius - 20, 84, 18);
        ctx.fillStyle = col;
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sec.name, sec.x, sec.y - sec.radius - 7);
        ctx.restore();
      }
    }

    drawTunnels(ctx) {
      if (this.tunnels.length === 0) return;
      const hq = this.map.hqs.blue;
      ctx.save();
      for (const tn of this.tunnels) {
        ctx.strokeStyle = 'rgba(122, 82, 34, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(hq.x, hq.y);
        ctx.quadraticCurveTo((hq.x + tn.x) / 2, (hq.y + tn.y) / 2 + 40, tn.x, tn.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#5c3c19';
        ctx.beginPath();
        ctx.arc(tn.x, tn.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = COLORS.paper;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = COLORS.rust;
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('地道口', tn.x, tn.y - 14);
      }
      ctx.restore();
    }

    drawCraters(ctx) {
      for (const c of this.craters) {
        ctx.save();
        ctx.fillStyle = 'rgba(72, 58, 42, 0.25)';
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(42, 34, 24, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }

    drawWalls(ctx) {
      ctx.save();
      ctx.strokeStyle = '#5c5346';
      ctx.lineWidth = 5;
      ctx.lineCap = 'square';
      for (const w of this.map.walls) {
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#dfd5be';
      ctx.lineWidth = 1.4;
      for (const w of this.map.walls) {
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawTrenches(ctx) {
      for (const t of this.trenches) {
        ctx.save();
        const ang = angleTo(t.x1, t.y1, t.x2, t.y2);
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);

        if (t.builtProgress < 1) {
          // Dashed pencil construction blueprint
          ctx.strokeStyle = 'rgba(117, 95, 66, 0.72)';
          ctx.lineWidth = 4;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(t.x1, t.y1);
          ctx.lineTo(t.x2, t.y2);
          ctx.stroke();
          ctx.setLineDash([]);
          // Progress overlay
          ctx.strokeStyle = COLORS.trenchEarth;
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(t.x1, t.y1);
          ctx.lineTo(lerp(t.x1, t.x2, t.builtProgress), lerp(t.y1, t.y2, t.builtProgress));
          ctx.stroke();
        } else {
          // Earth berm
          ctx.strokeStyle = '#998261';
          ctx.lineCap = 'round';
          ctx.lineWidth = 18;
          ctx.beginPath();
          ctx.moveTo(t.x1, t.y1);
          ctx.lineTo(t.x2, t.y2);
          ctx.stroke();

          // Trench cut
          ctx.strokeStyle = COLORS.trenchDark;
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(t.x1, t.y1);
          ctx.lineTo(t.x2, t.y2);
          ctx.stroke();

          // Duckboard tick lines
          ctx.strokeStyle = 'rgba(218, 200, 165, 0.45)';
          ctx.lineWidth = 1.2;
          for (const f of [0.25, 0.5, 0.75]) {
            const px = lerp(t.x1, t.x2, f);
            const py = lerp(t.y1, t.y2, f);
            ctx.beginPath();
            ctx.moveTo(px - nx * 4, py - ny * 4);
            ctx.lineTo(px + nx * 4, py + ny * 4);
            ctx.stroke();
          }
        }

        // Anti-FPV Drone Netting mesh overlay
        if (t.hasDroneNet) {
          ctx.strokeStyle = COLORS.netColor;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(t.x1 + nx * 10, t.y1 + ny * 10);
          ctx.lineTo(t.x2 + nx * 10, t.y2 + ny * 10);
          ctx.moveTo(t.x1 - nx * 10, t.y1 - ny * 10);
          ctx.lineTo(t.x2 - nx * 10, t.y2 - ny * 10);
          ctx.stroke();
          ctx.setLineDash([]);
          for (const f of [0.15, 0.5, 0.85]) {
            const px = lerp(t.x1, t.x2, f);
            const py = lerp(t.y1, t.y2, f);
            ctx.beginPath();
            ctx.moveTo(px - nx * 10, py - ny * 10);
            ctx.lineTo(px + nx * 10, py + ny * 10);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    drawTrees(ctx) {
      for (const tr of this.map.trees) {
        ctx.save();
        ctx.translate(tr.x, tr.y);
        if (tr.fallen) {
          ctx.rotate(tr.fallAngle);
          ctx.fillStyle = '#735a3d';
          ctx.fillRect(-tr.r, -2.5, tr.r * 2.1, 5);
          ctx.strokeStyle = COLORS.ink;
          ctx.lineWidth = 0.8;
          ctx.strokeRect(-tr.r, -2.5, tr.r * 2.1, 5);
        } else {
          ctx.fillStyle = 'rgba(72, 102, 66, 0.24)';
          ctx.beginPath();
          ctx.arc(2, 2, tr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(54, 78, 48, 0.58)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, tr.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#3b4a33';
          ctx.beginPath();
          ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    drawBuildings(ctx) {
      for (const b of this.map.buildings) {
        ctx.save();
        if (b.destroyed) {
          // Stippled rubble polygon (still provides cover!)
          ctx.fillStyle = 'rgba(130, 118, 96, 0.42)';
          ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
          ctx.strokeStyle = 'rgba(65, 56, 44, 0.65)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(65, 56, 44, 0.55)';
          for (let i = 0; i < 6; i++) {
            ctx.fillRect(b.x + 8 + ((i * 19) % (b.w - 14)), b.y + 8 + ((i * 13) % (b.h - 14)), 4, 3);
          }
        } else {
          // Crisp architectural floor plan
          ctx.fillStyle = '#d4c9af';
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.strokeStyle = COLORS.ink;
          ctx.lineWidth = 2.2;
          ctx.strokeRect(b.x, b.y, b.w, b.h);

          // Interior crosshatch / room wall
          ctx.strokeStyle = 'rgba(35, 32, 27, 0.25)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(b.x + b.w * 0.5, b.y);
          ctx.lineTo(b.x + b.w * 0.5, b.y + b.h);
          ctx.stroke();

          // Label
          ctx.fillStyle = b.occupants.length > 0 ? COLORS.blue : 'rgba(35, 32, 27, 0.62)';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 3);
        }
        ctx.restore();
      }
    }

    drawSupplyTrucks(ctx) {
      for (const tr of this.supplyTrucks) {
        const col = tr.team === BLUE ? COLORS.blue : COLORS.red;
        ctx.save();
        ctx.translate(tr.x, tr.y);
        ctx.rotate(angleTo(tr.x, tr.y, tr.destX, tr.destY));
        ctx.fillStyle = COLORS.paper;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.fillRect(-7, -4.5, 14, 9);
        ctx.strokeRect(-7, -4.5, 14, 9);
        ctx.fillStyle = col;
        ctx.fillRect(2, -3.5, 4, 7);
        ctx.restore();
      }
    }

    drawSoldiers(ctx) {
      const selectedSq = this.selectedSquadId;
      for (const s of this.soldiers) {
        if (s.state === 'dead') continue;
        const col = s.team === BLUE ? COLORS.blue : COLORS.red;
        const isSel = s.squadId === selectedSq && s.team === BLUE;

        // Draw rope rescue dashed tether if active
        if (s.ropeTimer > 0) {
          ctx.save();
          ctx.strokeStyle = '#6c4928';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.ropeTargetX, s.ropeTargetY);
          ctx.stroke();
          ctx.restore();
        }

        // Draw stretcher bar indicator
        if (s.rescuerMode === 'stretcher' && s.rescueTargetId) {
          const w = this.soldiers.find((o) => o.id === s.rescueTargetId);
          if (w && dist(s.x, s.y, w.x, w.y) < 26) {
            ctx.save();
            ctx.strokeStyle = COLORS.olive;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(w.x, w.y);
            ctx.stroke();
            ctx.restore();
          }
        }

        ctx.save();
        ctx.translate(s.x, s.y);

        // Selection ring under selected squad
        if (isSel) {
          ctx.strokeStyle = 'rgba(30, 90, 150, 0.52)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, s.spec.armor ? 22 : 9, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Directional defilade shield arc
        if (s.coverType && s.state === 'alive' && !s.spec.armor) {
          ctx.strokeStyle = COLORS.olive;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 8.2, s.coverDir - 0.85, s.coverDir + 0.85);
          ctx.stroke();
        }

        if (s.state === 'wounded') {
          const pulse = 0.65 + 0.35 * Math.sin(this.elapsed * 9);
          ctx.fillStyle = `rgba(181, 51, 40, ${pulse})`;
          ctx.beginPath();
          ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#f8f3e6';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-3, 0); ctx.lineTo(3, 0);
          ctx.moveTo(0, -3); ctx.lineTo(0, 3);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        ctx.rotate(s.facing);
        if (s.spec.armor || s.type === 'technical') {
          // Top-down vehicle blueprint silhouette
          const w = s.type === 'technical' ? 22 : 30;
          const h = s.type === 'technical' ? 12 : 17;
          ctx.fillStyle = s.flashTimer > 0 ? '#fff' : COLORS.paper;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.2;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.strokeRect(-w / 2, -h / 2, w, h);
          // Turret & gun barrel
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(-2, 0, s.type === 'technical' ? 3.5 : 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(2, 0);
          ctx.lineTo(w / 2 + 8, 0);
          ctx.stroke();
        } else {
          // Individual sketched soldier
          const prone = s.suppression >= 60;
          ctx.fillStyle = s.flashTimer > 0 ? '#fff' : col;
          if (prone) {
            ctx.beginPath();
            ctx.ellipse(0, 0, 6.2, 3.3, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, 4.3, 0, Math.PI * 2);
            ctx.fill();
          }
          // Rifle barrel tick
          ctx.strokeStyle = COLORS.ink;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(2, 0);
          ctx.lineTo(prone ? 10 : 8.5, 0);
          ctx.stroke();

          // Shovel dig indicator
          if (s.digAnim > 0 && Math.sin(s.digAnim) > 0) {
            ctx.strokeStyle = COLORS.rust;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(-4, -7); ctx.lineTo(4, -3);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    drawSquadNatoOverlays(ctx) {
      // Fade NATO tactical cards stronger when zoomed out for clean two-scale readability
      const alpha = clamp(1.3 - this.cam.zoom * 0.9, 0.25, 0.92);
      for (const sq of this.squads) {
        if (sq.dead) continue;
        const c = this.getSquadCenter(sq);
        const col = sq.team === BLUE ? COLORS.blue : COLORS.red;
        const isSel = sq.id === this.selectedSquadId && sq.team === BLUE;

        // Draw planned movement arrow for selected squad
        if (isSel && dist(c.x, c.y, sq.anchorX, sq.anchorY) > 26) {
          ctx.save();
          ctx.strokeStyle = sq.order === 'attack' ? COLORS.red : COLORS.blue;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(sq.anchorX, sq.anchorY);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = isSel ? 0.98 : alpha;
        const bw = 24, bh = 16;
        const bx = c.x - bw / 2;
        const by = c.y - (sq.spec.armor ? 32 : 24);
        ctx.fillStyle = sq.team === BLUE ? 'rgba(248, 243, 230, 0.9)' : 'rgba(250, 238, 235, 0.9)';
        ctx.strokeStyle = col;
        ctx.lineWidth = isSel ? 2.4 : 1.5;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);

        ctx.fillStyle = col;
        ctx.font = 'bold 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(sq.spec.nato, c.x, by + 11.5);
        ctx.restore();
      }
    }

    drawCombatObjects(ctx) {
      // Grenades
      for (const g of this.grenades) {
        const p = clamp(g.t / g.dur, 0, 1);
        const gx = lerp(g.sx, g.tx, p);
        const gy = lerp(g.sy, g.ty, p) - Math.sin(p * Math.PI) * 28;
        ctx.save();
        ctx.strokeStyle = 'rgba(181, 51, 40, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(g.tx, g.ty, 18 + (1 - p) * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = COLORS.ink;
        ctx.beginPath();
        ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // FPV drones & explosive land drones
      for (const d of this.drones) {
        const col = d.team === BLUE ? COLORS.blue : COLORS.red;
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        d.trail.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        ctx.translate(d.x, d.y);
        if (d.kind === 'fpv') {
          ctx.rotate(this.elapsed * 16);
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(-6, -6); ctx.lineTo(6, 6);
          ctx.moveTo(6, -6); ctx.lineTo(-6, 6);
          ctx.stroke();
        } else {
          ctx.fillStyle = col;
          ctx.fillRect(-5, -4, 10, 8);
          ctx.strokeStyle = COLORS.paper;
          ctx.lineWidth = 1;
          ctx.strokeRect(-5, -4, 10, 8);
        }
        ctx.restore();
      }

      // Telegraphed artillery strikes
      for (const ar of this.artillery) {
        const frac = clamp(ar.fuse / ar.maxFuse, 0, 1);
        ctx.save();
        ctx.strokeStyle = ar.team === BLUE ? COLORS.rust : COLORS.red;
        ctx.fillStyle = ar.team === BLUE ? 'rgba(166, 94, 26, 0.12)' : 'rgba(181, 51, 40, 0.16)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(ar.x, ar.y, ar.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(ar.x, ar.y, ar.radius * (1 - frac), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawEffects(ctx) {
      // Bullet tracers
      for (const tr of this.tracers) {
        ctx.save();
        ctx.globalAlpha = clamp(tr.t / tr.maxT, 0, 1);
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = tr.width;
        ctx.beginPath();
        ctx.moveTo(tr.x1, tr.y1);
        ctx.lineTo(tr.x2, tr.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Billowing paper-sketched smoke clouds
      for (const sm of this.smokes) {
        const a = clamp(sm.t / Math.min(2.5, sm.maxT), 0, 1) * 0.78;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = '#e8e2d4';
        ctx.strokeStyle = 'rgba(82, 76, 65, 0.38)';
        ctx.lineWidth = 1.4;
        for (const [ox, oy, rm] of [[0, 0, 0.85], [-16, -8, 0.62], [18, 10, 0.66], [8, -14, 0.56]]) {
          ctx.beginPath();
          ctx.arc(sm.x + ox, sm.y + oy, sm.radius * rm, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Explosion rings & sparks
      for (const p of this.particles) {
        const frac = 1 - p.t / p.maxT;
        const r = lerp(p.r, p.maxR, frac);
        ctx.save();
        ctx.globalAlpha = clamp(1 - frac, 0, 1);
        if (p.ring) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Move order rings
      for (const m of this.moveMarkers) {
        const a = clamp(m.t / 0.75, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 10 + (1 - a) * 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Floating callout text
      for (const f of this.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = clamp(f.t / 1.2, 0, 1);
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }
    }

    drawTrenchDraft(ctx) {
      if (!this.trenchDraft || this.trenchDraft.pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = COLORS.rust;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      this.trenchDraft.pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
      ctx.setLineDash([]);

      const last = this.trenchDraft.pts[this.trenchDraft.pts.length - 1];
      const cost = (this.trenchDraft.pts.length - 1) * TRENCH_COST;
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(last.x + 10, last.y - 24, 58, 18);
      ctx.fillStyle = '#f3c677';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.fillText(`-${cost}补给`, last.x + 15, last.y - 11);
      ctx.restore();
    }

    renderMinimap() {
      const m = this.miniCtx;
      const w = this.miniCanvas.width;
      const h = this.miniCanvas.height;
      const sx = w / WORLD_W;
      const sy = h / WORLD_H;

      m.fillStyle = '#eee4cb';
      m.fillRect(0, 0, w, h);

      // Frontline segments
      if (this.frontlineSegments.length > 0) {
        m.strokeStyle = 'rgba(181,51,40,0.6)';
        m.lineWidth = 1;
        m.beginPath();
        for (const [a, b] of this.frontlineSegments) {
          m.moveTo(a.x * sx, a.y * sy);
          m.lineTo(b.x * sx, b.y * sy);
        }
        m.stroke();
      }

      // Sectors
      for (const sec of this.map.sectors) {
        m.fillStyle = sec.owner === BLUE ? COLORS.blue : (sec.owner === RED ? COLORS.red : '#8a7c66');
        m.beginPath();
        m.arc(sec.x * sx, sec.y * sy, 3.2, 0, Math.PI * 2);
        m.fill();
      }

      // Squad dots
      for (const sq of this.squads) {
        if (sq.dead) continue;
        const c = this.getSquadCenter(sq);
        m.fillStyle = sq.team === BLUE ? COLORS.blue : COLORS.red;
        m.fillRect(c.x * sx - 1.5, c.y * sy - 1.5, 3, 3);
      }

      // Current viewport box
      const vx = (this.cam.x - this.viewW / (2 * this.cam.zoom)) * sx;
      const vy = (this.cam.y - this.viewH / (2 * this.cam.zoom)) * sy;
      const vw = (this.viewW / this.cam.zoom) * sx;
      const vh = (this.viewH / this.cam.zoom) * sy;
      m.strokeStyle = COLORS.ink;
      m.lineWidth = 1.2;
      m.strokeRect(clamp(vx, 0, w - 4), clamp(vy, 0, h - 4), Math.min(w, vw), Math.min(h, vh));
    }

    renderHud() {
      const scoreW = document.getElementById('score-widget');
      const waveW = document.getElementById('wave-widget');
      if (this.mode === 'frontlines') {
        scoreW.classList.remove('hidden');
        waveW.classList.add('hidden');
        const bt = Math.ceil(this.tickets.blue);
        const rt = Math.ceil(this.tickets.red);
        document.getElementById('blue-tickets').textContent = bt;
        document.getElementById('red-tickets').textContent = rt;
        const ratio = (bt / Math.max(1, bt + rt)) * 100;
        document.getElementById('front-bar-blue').style.width = `${clamp(ratio, 5, 95)}%`;
      } else {
        scoreW.classList.add('hidden');
        waveW.classList.remove('hidden');
        document.getElementById('wave-label').textContent = this.prepTimer > 0
          ? `筹备 ${Math.ceil(this.prepTimer)}s`
          : `第 ${this.wave}/${this.maxWaves} 波`;
      }

      document.getElementById('supply-value').textContent = Math.floor(this.supply.blue);
      document.getElementById('supply-rate').textContent = `+${(this.blueIncomeRate || 5).toFixed(0)}/s`;

      const chip = document.getElementById('selection-chip');
      const sel = this.squads.find((s) => s.id === this.selectedSquadId && !s.dead);
      if (sel && this.running) {
        chip.classList.remove('hidden');
        document.getElementById('sel-name').textContent = sel.label;
        document.getElementById('sel-state').textContent = sel.aiStateText;
        document.getElementById('sel-detail').textContent = `${this.getAliveSoldiers(sel).length}/${sel.spec.count}`;
      } else {
        chip.classList.add('hidden');
      }
    }

    renderRoster() {
      const roster = document.getElementById('squad-roster');
      const list = this.squads.filter((s) => s.team === BLUE && !s.dead);
      const liveIds = new Set(list.map((s) => String(s.id)));

      // Remove dead squad pills
      for (const child of [...roster.children]) {
        if (!liveIds.has(child.dataset.squadId)) {
          child.remove();
        }
      }

      for (const sq of list) {
        const alive = this.getAliveSoldiers(sq).length;
        const wounded = sq.soldiers.filter((s) => s.state === 'wounded').length;
        const stCls = sq.aiStateText === '掩体' || sq.aiStateText === '驻守' ? 'cover'
          : (sq.aiStateText === '挖壕' ? 'dig' : (wounded > 0 || sq.aiStateText === '压制' ? 'alert' : ''));
        const sid = String(sq.id);
        let btn = roster.querySelector(`[data-squad-id="${sid}"]`);
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'squad-pill';
          btn.dataset.squadId = sid;
          btn.innerHTML = `
            <span class="sq-nato"></span>
            <span class="sq-meta">
              <span class="sq-name"></span>
              <span class="sq-status"></span>
            </span>
          `;
          btn.addEventListener('click', () => {
            const cur = this.squads.find((o) => o.id === sq.id && !o.dead);
            if (!cur) return;
            if (this.selectedSquadId === cur.id) {
              const c = this.getSquadCenter(cur);
              this.cam.x = c.x;
              this.cam.y = c.y;
              this.clampCamera();
            }
            this.selectedSquadId = cur.id;
            this.renderRoster();
          });
          roster.appendChild(btn);
        }
        btn.classList.toggle('selected', sq.id === this.selectedSquadId);
        btn.classList.toggle('wounded', wounded > 0);
        const natoEl = btn.querySelector('.sq-nato');
        const nameEl = btn.querySelector('.sq-name');
        const stEl = btn.querySelector('.sq-status');
        if (natoEl.textContent !== sq.spec.nato) natoEl.textContent = sq.spec.nato;
        if (nameEl.textContent !== sq.label) nameEl.textContent = sq.label;
        const stText = `${alive}/${sq.spec.count} · ${sq.aiStateText}`;
        if (stEl.textContent !== stText) stEl.textContent = stText;
        stEl.className = `sq-status ${stCls}`;
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.__defiladeGame = new DefiladeGame();
  });
})();
