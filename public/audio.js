// Sound is driven by simulation events. Its clock, limits and variations never advance game RNG.
(() => {
  'use strict';
  // Relative gain, minimum wall-clock seconds between plays, maximum simultaneous samples.
  const FX = {
    rifle:   [0.56, 0.105, 5], carbine: [0.52, 0.105, 5], burst: [0.40, 0.33, 3],
    cannon:  [0.63, 0.36, 3], grenade: [0.46, 0.13, 3], shell: [0.57, 0.16, 4],
    bomb:    [0.68, 0.16, 4], whistle: [0.22, 0.35, 2], rocket: [0.31, 0.46, 2],
    flyby:   [0.34, 2.5, 1], drone: [0.16, 2.5, 1], engine: [0.18, 3.4, 1],
    radio:   [0.15, 0.6, 1], field: [0.52, 0, 1]
  };
  // Each role uses a single MP3. Cues are [role, offset in seconds, length, transcript].
  const ROLES = { command: '指挥员', front: '前线士兵', watch: '防空观察员', supply: '后勤调度员', leader: '突击队长' };
  const LINES = {
    start: ['command', 0.00, 1.90, '各小队，准备行动。'],
    rally: ['command', 2.10, 1.11, '各队集结！'],
    assault: ['command', 3.41, 1.21, '开始突击！'],
    screen: ['command', 4.82, 2.14, '烟幕已起，开始突击！'],
    retreat: ['command', 7.16, 1.96, '交替掩护，向后撤！'],
    captured: ['command', 9.32, 1.75, '我方占领据点。'],
    lost: ['command', 11.27, 1.73, '敌方占领据点。'],
    wave: ['command', 13.20, 1.36, '坚守阵地！'],
    victory: ['command', 14.76, 0.76, '辛苦了。'],
    defeat: ['command', 15.72, 1.32, '全队撤离。'],
    incoming: ['front', 0.00, 1.10, '敌方炮击！'],
    tank_spotted: ['front', 1.30, 1.68, '发现敌方坦克！'],
    wounded_crit: ['front', 3.18, 0.80, '我中弹了！'],
    trench_dug: ['front', 4.18, 1.46, '战壕挖好了！'],
    resupply_thanks: ['front', 5.84, 0.57, '多谢！'],
    fpv_warning: ['front', 6.61, 1.50, '小心，无人机！'],
    air: ['watch', 0.00, 1.31, '空袭警报！'],
    missile: ['watch', 1.51, 1.01, '立刻隐蔽！'],
    swarm: ['watch', 2.72, 1.80, '注意，有无人机！'],
    recon: ['watch', 4.72, 1.82, '侦察机已升空。'],
    fpv_launch: ['watch', 6.74, 1.83, '无人机已起飞。'],
    fpv_intercept: ['watch', 8.77, 1.42, '目标消失。'],
    supply: ['supply', 0.00, 1.29, '车队出发！'],
    drop: ['supply', 1.49, 1.38, '空投来了！'],
    repairing: ['supply', 3.07, 1.39, '正在维修。'],
    embark: ['supply', 4.66, 0.82, '上车！'],
    support: ['supply', 5.68, 1.81, '支援在路上了。'],
    delivered: ['supply', 7.69, 1.64, '物资已送达。'],
    move: ['leader', 0.00, 1.77, '收到，马上转移！'],
    attack: ['leader', 1.97, 1.02, '集中火力！'],
    garrison: ['leader', 3.19, 1.32, '进入掩体！'],
    bunker_evac: ['leader', 4.71, 0.87, '快撤！'],
    smoke: ['leader', 5.78, 0.71, '烟雾弹！'],
    charge: ['leader', 6.69, 0.77, '跟我上！'],
    advance: ['leader', 7.66, 0.68, '前进！'],
  };
  const KEY = 'defilade_mix_v1';
  const DEFAULTS = { enabled: true, master: 70, effects: 75, voice: 80, ambience: 32 };
  const channels = ['master', 'effects', 'voice', 'ambience'];
  const byId = (id) => document.getElementById(id);

  class BattleAudio {
    constructor(game) {
      this.game = game;
      this.settings = { ...DEFAULTS };
      try {
        const saved = JSON.parse(localStorage.getItem(KEY));
        if (typeof saved?.enabled === 'boolean') this.settings.enabled = saved.enabled;
        for (const key of channels) {
          if (Number.isFinite(saved?.[key])) this.settings[key] = Math.max(0, Math.min(100, saved[key]));
        }
      } catch {}
      this.ctx = null;
      this.buffers = new Map();
      this.active = new Set();
      this.last = new Map();
      this.calls = new Map();
      this.shotIndex = 0;
      this.textOptIn = false;
      this.bindPanel();
      document.addEventListener('visibilitychange', () => this.sync());
      window.addEventListener('pagehide', () => this.stop());
      window.addEventListener('pageshow', () => this.sync());
      // iOS may interrupt the audio context after switching apps.
      document.addEventListener('pointerdown', () => {
        if (this.enabled && this.ctx && this.ctx.state !== 'running') this.unlock();
      }, { passive: true });
    }

    get inTextBattle() {
      return this.game.textMode && (this.game.running || this.game.gameOver);
    }

    get enabled() {
      return this.inTextBattle ? this.textOptIn : this.settings.enabled;
    }

    get playing() {
      return this.enabled && !document.hidden && this.game.running && !this.game.paused && !this.game.gameOver;
    }

    unlock() {
      if (!this.enabled) return;
      try {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return this.status('此浏览器无法启用音频');
          const ctx = this.ctx = new AudioCtx();
          const limiter = ctx.createDynamicsCompressor();
          limiter.threshold.value = -13;
          limiter.knee.value = 9;
          limiter.ratio.value = 8;
          limiter.attack.value = 0.003;
          limiter.release.value = 0.19;
          limiter.connect(ctx.destination);
          this.nodes = {};
          for (const key of [...channels, 'duck']) this.nodes[key] = ctx.createGain();
          const { master, effects, voice, ambience, duck } = this.nodes;
          effects.connect(duck);
          ambience.connect(duck);
          duck.connect(master);
          voice.connect(master);
          master.connect(limiter);
          this.setLevels();
          const files = [...Object.keys(ROLES).map((role) => 'voice-' + role), ...Object.keys(FX)];
          this.loading = new Map(files.map((name) => [name, this.load(name)]));
          this.ready = Promise.all(this.loading.values());
        }
        if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      } catch { this.status('此浏览器无法启用音频'); }
    }

    async load(name) {
      try {
        const response = await fetch('./audio/' + name + '.mp3');
        if (!response.ok) throw Error(response.status);
        const data = await this.ctx.decodeAudioData(await response.arrayBuffer());
        this.buffers.set(name, data);
        if (name === 'field' && this.playing) this.sync();
      } catch {
        // A failed sample must not interrupt the rest of the mix or the game.
        this.status('部分音效未加载，请检查网络后刷新');
      }
    }

    setLevels() {
      if (!this.ctx) return;
      for (const key of channels) {
        this.nodes[key].gain.setTargetAtTime(this.settings[key] / 100, this.ctx.currentTime, 0.018);
      }
    }

    safeStop(node) {
      try { node?.stop(); } catch {}
    }

    stop() {
      this.audition = null;
      this.cancelVoice();
      for (const source of this.active) this.safeStop(source);
      this.active.clear();
      this.last.clear();
      this.calls.clear();
      this.nextCall = 0;
      this.field = null;
    }

    sync() {
      this.refreshButtons();
      if (!this.playing) { this.stop(); return; }
      this.unlock();
      if (!this.field && this.settings.ambience > 0) this.field = this.play('field');
    }

    toggle() {
      if (this.inTextBattle) this.textOptIn = !this.textOptIn;
      else this.settings.enabled = !this.settings.enabled;
      this.save();
      this.sync();
      if (this.enabled) { this.unlock(); this.play('chirp'); }
    }

    // Direction and distance are relative to the visible map. Concealed enemy sources
    // are deliberately non-directional so audio cannot expose a hidden firing position.
    spatial(point) {
      if (!point || this.game.textMode) return [0, 1];
      if (point.team === 'red' && !this.game.isWorldPointVisibleToBlue(point.x, point.y)) return [0, 0.35];
      const { cam, viewW, viewH } = this.game;
      const x = (point.x - cam.x) * cam.zoom * 2 / Math.max(1, viewW);
      const y = (point.y - cam.y) * cam.zoom * 2 / Math.max(1, viewH);
      const distance = Math.hypot(x, y);
      return [Math.max(-0.82, Math.min(0.82, x * 0.76)), Math.max(0.11, 1 / (1 + 0.53 * distance ** 2))];
    }

    play(kind, point, preview = false) {
      const ctx = this.ctx;
      if (!this.enabled || !ctx || document.hidden || (!preview && !this.playing)) return;
      const now = ctx.currentTime;
      const ui = kind === 'chirp' || kind === 'pencil';
      const config = FX[kind];
      if (!ui && (!config || !this.buffers.has(kind))) return;
      const channel = kind === 'field' ? 'ambience' : kind === 'radio' ? 'voice' : 'effects';
      if (!this.settings[channel] || !this.settings.master) return;
      const light = kind === 'rifle' || kind === 'carbine';
      const group = light ? 'rifle' : kind;
      if (!preview && now - (this.last.get(group) ?? -10) < (ui ? 0.12 : config[1])) return;
      const limit = light || ui || kind === 'burst' ? 10 : 18;
      if (kind !== 'field' && this.active.size >= limit) return;
      let count = 0;
      for (const node of this.active) if (node.group === group) count++;
      if (count >= (ui ? 2 : config[2])) return;
      if (!preview) this.last.set(group, now);
      const gain = ctx.createGain();
      const [pan, attenuation] = this.spatial(point);
      let source;
      if (ui) {
        source = ctx.createOscillator();
        const pencil = kind === 'pencil';
        source.type = pencil ? 'triangle' : 'sine';
        source.frequency.setValueAtTime(pencil ? 420 : 620, now);
        source.frequency.exponentialRampToValueAtTime(pencil ? 180 : 890, now + 0.044);
        gain.gain.setValueAtTime(pencil ? 0.028 : 0.047, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
      } else {
        source = ctx.createBufferSource();
        source.buffer = this.buffers.get(kind);
        source.loop = kind === 'field';
        if (!source.loop && kind !== 'radio') {
          source.playbackRate.value = 1 + 0.047 * Math.sin(++this.shotIndex * 2.41);
        }
        gain.gain.value = config[0] * attenuation / Math.sqrt(1 + count * 0.35);
      }
      source.connect(gain);
      let panner = null;
      if (pan && ctx.createStereoPanner) {
        panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        gain.connect(panner).connect(this.nodes[channel]);
      } else gain.connect(this.nodes[channel]);
      source.preview = preview;
      source.group = group;
      source.kind = kind;
      this.active.add(source);
      source.onended = () => {
        this.active.delete(source);
        if (source === this.field) this.field = null;
        source.disconnect();
        gain.disconnect();
        panner?.disconnect();
      };
      source.start(now);
      if (ui) source.stop(now + 0.115);
      return source;
    }

    fire(soldier, antiArmor = false) {
      const kind = soldier.spec.isTank ? 'cannon' : antiArmor ? 'rocket' :
        soldier.type === 'mg' || soldier.spec.role === 'vehicle' ? 'burst' :
          soldier.id % 2 ? 'carbine' : 'rifle';
      this.play(kind, soldier);
    }

    cancelVoice() {
      const call = this.currentCall;
      if (!call) return;
      this.currentCall = null;
      this.safeStop(call.source);
      this.nodes.duck.gain.setTargetAtTime(1, this.ctx.currentTime, 0.15);
    }

    // Priorities: 0 squad chatter, 1 command, 2 warning. Only one live call, no backlog.
    say(key, priority = 1, preview = false) {
      if (!LINES[key] || !this.enabled || document.hidden || !this.loading || (!preview && !this.playing) ||
          !this.settings.voice || !this.settings.master) return;
      const now = performance.now();
      if (!preview) {
        if (now - (this.calls.get(key) ?? -Infinity) < (priority === 0 ? 16000 : 4500)) return;
        if (this.currentCall && this.currentCall.priority >= priority) return;
        if (now < this.nextCall && priority === 0) return;
        this.calls.set(key, now);
        this.nextCall = now + (priority === 0 ? 4700 : 2500);
      }
      this.cancelVoice();
      const [role, offset, duration, line] = LINES[key];
      const file = 'voice-' + role;
      const call = this.currentCall = { key, priority, preview };
      const start = () => {
        // An unmute, reset or higher-priority call can supersede a pending download.
        if (this.currentCall !== call) return;
        if (!this.buffers.has(file) || document.hidden || (!preview && performance.now() - now > 2500)) {
          this.cancelVoice();
          return;
        }
        this.play('radio', null, preview);
        const source = call.source = this.ctx.createBufferSource();
        source.buffer = this.buffers.get(file);
        source.connect(this.nodes.voice);
        this.nodes.duck.gain.setTargetAtTime(0.38, this.ctx.currentTime, 0.035);
        source.onended = () => {
          source.disconnect();
          if (this.currentCall !== call) return;
          this.currentCall = null;
          this.nodes.duck.gain.setTargetAtTime(1, this.ctx.currentTime, 0.17);
        };
        source.start(this.ctx.currentTime + 0.045, offset, duration);
        if (preview) this.status(ROLES[role] + ' · ' + line);
      };
      if (this.buffers.has(file)) start();
      else this.loading.get(file).then(start);
    }

    save() {
      try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch {}
    }

    status(message) { byId('audio-status').textContent = message; }

    refreshButtons() {
      const toggle = byId('btn-sound');
      toggle.textContent = this.enabled ? '🔊' : '🔇';
      toggle.setAttribute('aria-pressed', String(this.enabled));
      byId('sound-preflight').checked = this.settings.enabled;
      byId('mix-toggle').checked = this.enabled;
    }

    bindPanel() {
      const dialog = byId('audio-dialog');
      for (const btn of document.querySelectorAll('[data-audio-settings]')) {
        btn.addEventListener('click', () => {
          this.refreshButtons();
          dialog.showModal();
        });
      }
      byId('btn-sound').addEventListener('click', () => this.toggle());
      byId('mix-toggle').addEventListener('change', () => this.toggle());
      byId('sound-preflight').addEventListener('change', (event) => {
        this.settings.enabled = event.target.checked;
        this.save();
        this.refreshButtons();
      });
      for (const key of channels) {
        const slider = byId('mix-' + key);
        const label = slider.nextElementSibling;
        slider.value = this.settings[key];
        label.textContent = slider.value + '%';
        slider.addEventListener('input', () => {
          this.settings[key] = Number(slider.value);
          label.textContent = slider.value + '%';
          this.setLevels();
          if (!this.settings.voice || !this.settings.master) this.cancelVoice();
          if (this.playing && !this.field) this.sync();
          this.save();
        });
      }
      for (const btn of dialog.querySelectorAll('[data-audition]')) {
        btn.addEventListener('click', () => {
          if (!this.enabled) this.toggle();
          this.unlock();
          if (!this.loading) return;
          const kind = btn.dataset.audition;
          const role = LINES[kind]?.[0];
          const file = role ? 'voice-' + role : kind;
          if (!this.settings.master || !this.settings[role ? 'voice' : 'effects']) {
            return this.status('请调高总音量和对应分组的音量');
          }
          this.audition = btn;
          this.status('正在加载…');
          this.loading.get(file).then(() => {
            if (!dialog.open || !this.enabled || this.audition !== btn) return;
            if (!this.buffers.has(file)) return this.status('试听文件未加载，请刷新后重试');
            if (role) this.say(kind, 1, true);
            else {
              this.status('试听 · ' + btn.textContent);
              this.play(kind, null, true);
            }
          });
        });
      }
      dialog.addEventListener('close', () => {
        this.audition = null;
        if (!this.playing) { this.stop(); return; }
        if (this.currentCall?.preview) this.cancelVoice();
        for (const source of this.active) if (source.preview) this.safeStop(source);
      });
      this.refreshButtons();
    }
  }
  window.BattleAudio = BattleAudio;
})();
