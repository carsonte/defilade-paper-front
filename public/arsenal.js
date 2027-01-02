// Shared weapon identifiers for combat events, sprite attachments and the selection HUD.
(() => {
  'use strict';

  const unitNames = {
    abrams: 'M1A2', t90: 'T-90M', t62: 'T-62', bmp: 'BMP', ifv: '斯特赖克', technical: '武装皮卡'
  };
  const weapons = {
    rifle: ['突击步枪', '自动步枪', '短步枪'], guerrilla: '游击步枪', mg: '重机枪',
    engineer: '工兵卡宾枪', sapper: '短卡宾枪', medic: '自卫短枪', recon: '侦察卡宾枪',
    at: '自卫步枪', rpg: '短步枪', manpads: '自卫短枪',
    ifv: '车载机枪', bmp: '机关炮', technical: '架设机枪',
    abrams: '120mm 主炮', t90: '125mm 主炮', t62: '115mm 主炮'
  };
  const factions = { west: 0, east: 1, rebels: 2 };
  const tasks = { crawl: '匍匐救援', approach: '接近伤员', drag: '拖拽', rope: '绳救', bandage: '包扎',
    assist: '抬担架', stretcher: '抬担架', throw: '投弹', dig: '掘壕', build: '筑堡', defuse: '排雷',
    repair: '抢修', drone: '操控无人机', plant: '布设' };
  function primary(s) {
    if (s.spec.isTank) return 'shell';
    if (s.type === 'bmp') return 'cannon';
    return ['mg', 'ifv', 'technical'].includes(s.type) ? 'burst' : 'rifle';
  }
  function anti(s) {
    return s.type === 'at' ? 'javelin' : ['rpg', 'technical'].includes(s.type) ? 'rocket' : 'ap';
  }
  function weapon(s, kind) {
    if (kind === 'sam') return ['毒刺防空弹', '针式防空弹', '便携防空弹'][factions[s.factionId] ?? 0];
    if (kind === 'flak') return '车载防空';
    if (kind === 'javelin') return '标枪导弹';
    if (kind === 'rocket') return 'RPG 火箭弹';
    if (kind === 'ap') return '穿甲弹';
    const w = weapons[s.type];
    return Array.isArray(w) ? w[factions[s.factionId] ?? 0] : w;
  }
  function mainKind(s) {
    if (s.type === 'manpads') return 'sam';
    if (s.spec.role === 'at') return anti(s);
    return primary(s);
  }
  function summary(type, factionId, spec) {
    const s = { type, factionId, spec };
    const kind = mainKind(s);
    const value = airborne(kind) ? '拦截 ' + Math.round(spec.aaChance * 100) + '%' :
      '火力 ' + (antiArmor(kind) ? spec.atDmg : spec.dmg);
    return weapon(s, kind) + ' · ' + value;
  }
  const airborne = kind => kind === 'sam' || kind === 'flak';
  const antiArmor = kind => ['ap', 'javelin', 'rocket'].includes(kind);
  function timer(s, kind) {
    if (airborne(kind)) return s.aaTimer;
    if (antiArmor(kind)) return Math.max(s.atTimer, s.spec.isTank ? s.fireTimer : 0);
    return s.fireTimer;
  }
  function current(s, now) {
    if (s.aaShot && now - s.aaShot.at < .55 && (!s.shot || s.aaShot.at > s.shot.at)) return s.aaShot;
    return s.shot && now - s.shot.at < .55 ? s.shot : null;
  }
  function action(s, now) {
    if (s.rescuerMode) return s.rescuerMode;
    return s.task?.until > now ? s.task.mode : '';
  }
  const coverLabels = {
    foxhole: '散兵坑', foxhole_r: '加固战壕', bunker: '地堡', building: '建筑',
    wall: '墙体', rubble: '废墟', crater: '弹坑', fallen_tree: '倒木', tree: '树林', vehicle: '坦克掩体'
  };
  function status(s, sq, now, kind) {
    if (s.state === 'dead') return '阵亡';
    if (s.embarked) return '乘车';
    if (s.blast) return '冲击';
    if (s.state !== 'alive') return (s.state === 'wounded_light' ? '轻伤' : '重伤') + Math.ceil(s.bleedTimer) + 's';
    if (sq.routed || (s.routTimer || 0) > 0) return '溃逃';
    if (s.rescuerMode || action(s, now) === 'throw') return tasks[action(s, now)] || '救援';
    if ((s.morale ?? 100) <= 35) return current(s, now) ? '盲射' : '恐慌';
    if (current(s, now)) return airborne(kind) ? '拦截' : antiArmor(kind) ? '反甲' : '开火';
    if (tasks[action(s, now)]) return tasks[action(s, now)];
    if (sq.ammo <= 0) return '无弹';
    if (s.slewing) return '转炮';
    if (s.coverUntil > now) return '掩护';
    if (s.suppression >= 65) return '受压制';
    if ((s.morale ?? 100) <= 60) return '动摇';
    if (!s.spec.armor && s.cautionPhase === 'observe' && s.cautionHold) return s.thought === '暂缓摸进' ? '暂缓' : '观察';
    if (!s.spec.armor && s.coverType === 'vehicle' && s.coverProtected) return '贴坦';
    if (!s.spec.armor && s.cautionPhase === 'creep') return '摸进';
    const left = timer(s, kind);
    if (left > 0 && (s.shot || s.aaShot)) return '装填 ' + left.toFixed(1) + 's';
    return sq.aiStateText || '待命';
  }
  const bearing = radians => String((Math.round(radians * 180 / Math.PI) % 360 + 450) % 360).padStart(3, '0') + '°';
  const node = id => document.getElementById(id);
  function write(id, text) {
    if (node(id).textContent !== text) node(id).textContent = text;
  }
  function readiness(s, sq, kind) {
    if (s.state !== 'alive' || s.embarked || s.blast) return '停用';
    if (sq.ammo <= 0) return '无弹';
    const time = timer(s, kind);
    return time > 0 ? time.toFixed(1) + 's' : '就绪';
  }

  class UnitPanel {
    constructor(game, definitions) {
      this.game = game;
      this.definitions = definitions;
      this.canvas = node('unit-portrait');
      this.context = this.canvas.getContext('2d');
      this.context.imageSmoothingEnabled = false;
      this.members = node('unit-members');
      this.open = false;
      node('inspect-unit').addEventListener('click', () => {
        this.toggle(!this.open);
        this.update(this.squad);
      });
      this.members.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button || !this.squad) return;
        const chosen = this.squad.soldiers[Number(button.dataset.index)];
        this.lock = this.lock === chosen ? null : chosen;
        this.update(this.squad);
      });
      node('unit-controls').addEventListener('keydown', event => {
        if (this.open && event.key === 'Escape') {
          event.stopPropagation();
          this.toggle(false);
          node('inspect-unit').focus();
        }
      });
    }
    toggle(open) {
      this.open = open;
      node('inspect-unit').setAttribute('aria-expanded', String(open));
      node('unit-info').hidden = !open;
    }
    update(sq) {
      const g = this.game;
      if (!g.pixel || !g.running || g.textMode || !sq || sq.team !== 'blue') {
        if (this.open) this.toggle(false);
        this.focus = this.squad = this.lock = null;
        return;
      }
      if (this.squad !== sq) {
        this.squad = sq;
        this.lock = null;
        this.toggle(false);
        this.members.replaceChildren(...sq.soldiers.map((s, i) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.index = i;
          btn.title = s.fullName || s.name;
          btn.textContent = s.spec.role === 'vehicle' ? '车组' : String(i + 1).padStart(2, '0');
          return btn;
        }));
      }
      if (this.height !== g.viewH) {
        this.height = g.viewH;
        node('unit-controls').style.setProperty('--stage-height', g.viewH + 'px');
      }
      const now = g.elapsed;
      const alive = g.getAliveSoldiers(sq);
      const actors = alive.length ? alive : g.getActiveSoldiers(sq);
      if (this.lock?.state === 'dead') this.lock = null;
      const s = this.lock || actors.reduce((best, a) =>
        (a.shot?.at ?? -1) > (best?.shot?.at ?? -1) ? a : best, actors[0]);
      this.focus = s || null;
      if (!s) return;
      const fac = this.definitions[s.factionId] || this.definitions.west;
      const vehicle = s.spec.role === 'vehicle';
      const title = unitNames[s.type] || fac.roster.find(r => r.type === s.type)?.name || s.spec.name;
      const shot = current(s, now);
      const kind = shot?.kind || mainKind(s);
      const angle = vehicle && kind !== 'flak' ? (s.turretAngle ?? s.facing) : (shot?.angle ?? s.facing);
      const condition = status(s, sq, now, kind);
      const psych = g.getSoldierPsychState ? g.getSoldierPsychState(s, sq) : 'steady';
      const moraleVal = Math.round(s.morale ?? 100);
      const ammo = Math.max(0, Math.min(sq.ammo, 100));
      const power = airborne(kind) ? Math.round(s.spec.aaChance * 100) + '%' :
        String(antiArmor(kind) ? s.spec.atDmg : s.spec.dmg);
      write('unit-title', title);
      write('unit-state', condition);
      write('unit-heading', bearing(angle));
      write('unit-gun', weapon(s, kind));
      write('unit-power', (airborne(kind) ? '拦截 ' : '火力 ') + power);
      write('unit-ammo-value', Math.ceil(ammo) + '%');
      write('unit-count', vehicle ? Math.max(0, Math.ceil(s.hp / s.maxHp * 100)) + '%' : alive.length + '/' + sq.soldiers.length);
      node('unit-controls').dataset.low = ammo < 20 ? 'yes' : 'no';
      node('unit-controls').dataset.morale = psych;
      node('unit-ammo-fill').style.width = ammo + '%';
      node('unit-needle').style.transform = 'rotate(' + angle + 'rad)';
      g.pixel.portrait(this.context, s, now, kind);
      if (!this.open) return;
      write('unit-formation', fac.name + ' / ' + sq.label);
      write('unit-person', (this.lock ? '锁定 ' : '跟随 ') + (s.fullName || s.name));
      write('unit-health', 'HP ' + Math.max(0, Math.ceil(s.hp)) + '/' + s.maxHp + ' · 士气 ' + moraleVal + '%');
      for (const btn of this.members.children) {
        const member = sq.soldiers[btn.dataset.index];
        btn.disabled = member.state === 'dead';
        btn.classList.toggle('injured', member.state.startsWith('wounded'));
        btn.classList.toggle('panicked', member.state === 'alive' && ((member.morale ?? 100) <= 35 || !!sq.routed));
        btn.classList.toggle('tracked', member === s);
        btn.setAttribute('aria-pressed', String(this.lock === member));
      }
      const rows = [primary(s)];
      if (s.spec.atDmg) rows.push(anti(s));
      if (s.spec.aaRange) rows.push(vehicle ? 'flak' : 'sam');
      const slots = node('unit-weapons').children;
      for (let i = 0; i < slots.length; i++) {
        const k = rows[i], row = slots[i];
        row.hidden = !k;
        if (!k) continue;
        row.classList.toggle('active', k === kind);
        const stats = airborne(k) ? '拦截 ' + Math.round(s.spec.aaChance * 100) + '%' :
          '火力 ' + (antiArmor(k) ? s.spec.atDmg : s.spec.dmg);
        const values = [weapon(s, k), stats, readiness(s, sq, k)];
        values.forEach((v, j) => { if (row.children[j].textContent !== v) row.children[j].textContent = v; });
      }
      const psychLabel = { steady: '稳健', shaken: '动摇', panicked: '恐慌', routed: '溃逃' }[psych] || '稳健';
      const estAcc = Math.round((g.getShotAccuracy ? g.getShotAccuracy(s, null, false, false) : 0.6) * 100);
      const extra = ['命中 ' + estAcc + '%', psychLabel];
      if (vehicle) extra.push('车体 ' + bearing(s.facing), '炮塔 ' + bearing(s.turretAngle ?? s.facing));
      else {
        extra.push('压制 ' + Math.round(s.suppression) + '%');
        if (s.coverType && coverLabels[s.coverType]) extra.push('掩体 ' + coverLabels[s.coverType]);
      }
      if (sq.spec.grenades) extra.push('手雷 ' + sq.grenadesLeft);
      if (sq.spec.smokes) extra.push('烟幕 ' + sq.smokesLeft);
      if (sq.spec.ieds) extra.push('炸药 ' + sq.iedsLeft);
      if (sq.spec.droneStock) extra.push((sq.droneMode === 'fpv' ? 'FPV ' : '侦察机 ') + sq.droneStock);
      if (sq.passengerSquadId) extra.push('已载员');
      const kitKey = extra.join('|');
      if (this._kitKey !== kitKey) {
        this._kitKey = kitKey;
        node('unit-kit').replaceChildren(...extra.map((txt) => {
          const sp = document.createElement('span');
          sp.textContent = txt;
          return sp;
        }));
      }
    }
  }
  window.Arsenal = { summary, primary, anti, mainKind, current, action, UnitPanel };
})();
