// Sound is driven by simulation events. Its clock, limits and variations never advance game RNG.
(() => {
  'use strict';
  // Relative gain, minimum wall-clock seconds between plays, maximum simultaneous samples.
  const FX = {
    rifle: [0.58, 0.062, 7], carbine: [0.54, 0.062, 7], burst: [0.42, 0.26, 3],
    distant: [0.26, 0.42, 2], snap: [0.21, 0.47, 1], cannon: [0.73, 0.34, 3],
    grenade: [0.48, 0.13, 3], shell: [0.56, 0.16, 4], bomb: [0.70, 0.16, 4],
    whistle: [0.15, 0.83, 1], rocket: [0.44, 0.46, 2], flyby: [0.31, 3.5, 1],
    drone: [0.09, 2.5, 1], radio: [0.12, 1.25, 1], pencil: [0.055, 0.12, 1],
    engine: [0.19, 0, 1], tracks: [0.20, 0, 1], field: [0.09, 0, 1]
  };
  const alternate = new Set(['rifle', 'carbine', 'burst', 'shell']);
  const KEY = 'defilade_mix_v1';
  const DEFAULTS = { enabled: true, master: 70, effects: 75, ambience: 32 };
  const channels = ['master', 'effects', 'ambience'];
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
      this.variants = new Set();
      this.vehicleMix = new Map();
      this.positions = new WeakMap();
      this.vehicleTime = 0;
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
          for (const key of channels) this.nodes[key] = ctx.createGain();
          const { master, effects, ambience } = this.nodes;
          effects.connect(master);
          ambience.connect(master);
          master.connect(limiter);
          this.setLevels();
          const files = [...Object.keys(FX), ...Array.from(alternate, kind => kind + '-alt')];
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

    safeStop(node, when = 0) {
      try { node?.stop(when); } catch {}
    }

    stop() {
      this.audition = null;
      for (const source of this.active) this.safeStop(source);
      this.active.clear();
      this.last.clear();
      this.variants.clear();
      this.vehicleMix.clear();
      this.positions = new WeakMap();
      this.vehicleTime = 0;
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
      if (this.enabled) { this.unlock(); this.play('pencil'); }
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

    // Share cleanup between one-shots and moving, continuously mixed vehicle layers.
    source(kind, buffer, pan, volume, loop, preview, cutoff = 0) {
      const ctx = this.ctx;
      const source = ctx.createBufferSource();
      source.kind = kind;
      source.preview = preview;
      source.buffer = buffer;
      source.loop = loop;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      const filter = cutoff ? ctx.createBiquadFilter() : null;
      if (filter) {
        filter.type = 'lowpass';
        filter.frequency.value = cutoff;
        filter.Q.value = -3;
        source.connect(filter).connect(gain);
      } else source.connect(gain);
      const bus = kind === 'field' ? this.nodes.ambience : this.nodes.effects;
      const spatialized = pan !== 0 || (loop && kind !== 'field');
      const panner = spatialized && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.value = pan;
        gain.connect(panner).connect(bus);
      } else gain.connect(bus);
      this.active.add(source);
      source.onended = () => {
        this.active.delete(source);
        if (source === this.field) this.field = null;
        source.disconnect();
        filter?.disconnect();
        gain.disconnect();
        panner?.disconnect();
      };
      return { source, level: gain.gain, pan: panner?.pan };
    }

    play(kind, point, preview = false) {
      const ctx = this.ctx;
      if (!this.enabled || !ctx || document.hidden || (!preview && !this.playing)) return;
      if (!this.settings.master || !this.settings[kind === 'field' ? 'ambience' : 'effects']) return;
      const now = ctx.currentTime;
      const [pan, attenuation] = this.spatial(point);
      // Lose high frequencies with distance. At map scale, use a real distant burst.
      const proximity = point && !this.game.textMode ? attenuation * Math.min(1, this.game.cam.zoom + 0.3) : attenuation;
      if (kind === 'burst' && proximity < 0.43) kind = 'distant';
      const config = FX[kind];
      if (!config) return;
      const light = kind === 'rifle' || kind === 'carbine';
      const group = light ? 'rifle' : kind;
      if (!preview && now - (this.last.get(group) ?? -10) < config[1]) return;
      if (!preview && kind !== 'field' && this.active.size >= (light || kind === 'burst' ? 14 : 22)) return;
      let count = 0;
      for (const node of this.active) if (node.group === group && !node.preview) count++;
      if (!preview && count >= config[2]) return;

      const alt = kind + '-alt';
      const useAlt = this.variants.has(kind);
      const buffer = this.buffers.get(useAlt ? alt : kind) || this.buffers.get(useAlt ? kind : alt);
      if (!buffer) return;
      if (alternate.has(kind)) {
        if (useAlt) this.variants.delete(kind);
        else this.variants.add(kind);
      }
      if (!preview) this.last.set(group, now);
      const gain = config[0] * attenuation / Math.sqrt(1 + count * 0.26);
      const cutoff = proximity < 0.96 ? 1200 + 13500 * proximity ** 2 : 0;
      const { source, level } = this.source(kind, buffer, pan, gain, kind === 'field', preview, cutoff);
      const drivePreview = preview && (kind === 'tracks' || kind === 'engine');
      if (drivePreview) {
        level.setValueAtTime(0, now);
        level.linearRampToValueAtTime(gain, now + 0.15);
        level.setTargetAtTime(0, now + 2.7, 0.16);
      }
      source.group = group;
      if (point && kind !== 'whistle') source.playbackRate.value = 1 + 0.024 * Math.sin(++this.shotIndex * 2.41);
      source.start(now);
      if (drivePreview) this.safeStop(source, now + 3.6);
      return source;
    }

    fire(soldier, antiArmor = false, target = null) {
      const kind = soldier.spec.isTank ? 'cannon' : antiArmor ? 'rocket' :
        soldier.type === 'mg' || soldier.spec.role === 'vehicle' ? 'burst' :
          soldier.id % 2 ? 'carbine' : 'rifle';
      const shot = this.play(kind, soldier);
      // A passing round is heard at the receiving end. Never pan it toward a hidden shooter.
      if (shot && target?.team === 'blue' && !target.spec.armor && !soldier.spec.isTank &&
          !antiArmor && this.shotIndex % 4 === 0) this.play('snap', target);
    }

    // Sample actual motion, including turning on the spot. Mix the most audible
    // motor and track pair instead of starting a loop for every unit on the map.
    updateVehicles(dt) {
      if (!this.playing || !this.ctx) return;
      this.vehicleTime += dt;
      if (this.vehicleTime < 0.10) return;
      const elapsed = this.vehicleTime;
      this.vehicleTime = 0;
      let best = null;
      const consider = (unit, tracked, topSpeed) => {
        const previous = this.positions.get(unit);
        const heading = unit.facing ?? unit.angle ?? 0;
        this.positions.set(unit, { x: unit.x, y: unit.y, heading });
        if (unit.team === 'red' && !this.game.isWorldPointVisibleToBlue(unit.x, unit.y)) return;
        const [pan, volume] = this.spatial(unit);
        if (volume < 0.15) return;
        let motion = 0;
        if (previous) {
          const speed = Math.hypot(unit.x - previous.x, unit.y - previous.y) / elapsed;
          const turn = tracked ? Math.abs(Math.sin(heading - previous.heading)) / elapsed : 0;
          motion = Math.min(1, Math.max(speed / topSpeed, turn / 2.5));
        }
        const score = volume * (0.36 + motion) * (tracked ? 1.45 : 1);
        if (!best || score > best.score) best = { score, pan, volume, motion, tracked };
      };
      for (const s of this.game.soldiers) {
        if (s.state === 'alive' && s.spec.role === 'vehicle') consider(s, s.spec.isTank || s.type === 'bmp', s.spec.speed);
      }
      for (const truck of this.game.supplyTrucks) consider(truck, false, truck.speed || 78);

      const { pan = 0, volume = 0, motion = 0, tracked = false } = best || {};
      this.vehicleLayer('engine', volume * (0.36 + 0.64 * motion), pan, (tracked ? 0.86 : 1) + 0.24 * motion);
      this.vehicleLayer('tracks', tracked ? volume * Math.sqrt(motion) : 0, pan, 0.69 + 0.42 * motion);
    }

    vehicleLayer(kind, volume, pan, rate) {
      const now = this.ctx.currentTime;
      let layer = this.vehicleMix.get(kind);
      if (!volume || !this.settings.effects || !this.settings.master) {
        if (layer) {
          layer.level.setTargetAtTime(0, now, 0.055);
          this.safeStop(layer.source, now + 0.28);
          this.vehicleMix.delete(kind);
        }
        return;
      }
      if (!layer) {
        const buffer = this.buffers.get(kind);
        if (!buffer) return;
        layer = this.source(kind, buffer, pan, 0, true, false);
        layer.source.start(now);
        this.vehicleMix.set(kind, layer);
      }
      layer.level.setTargetAtTime(FX[kind][0] * volume, now, 0.12);
      layer.pan?.setTargetAtTime(pan, now, 0.12);
      layer.source.playbackRate.setTargetAtTime(rate, now, 0.16);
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
          if (!this.settings.master || !this.settings.effects) {
            return this.status('请调高总音量和武器与音效音量');
          }
          for (const source of this.active) if (source.preview) this.safeStop(source);
          this.audition = btn;
          this.status('正在加载…');
          const files = kind === 'engine' ? ['engine', 'tracks'] : [kind];
          Promise.all(files.map(file => this.loading.get(file))).then(() => {
            if (!dialog.open || !this.enabled || this.audition !== btn) return;
            this.status('试听 · ' + btn.textContent);
            for (const file of files) {
              const sample = this.play(file, null, true);
              if (!sample) this.status('试听文件未加载，请刷新后重试');
            }
          });
        });
      }
      dialog.addEventListener('close', () => {
        this.audition = null;
        if (!this.playing) { this.stop(); return; }
        for (const source of this.active) if (source.preview) this.safeStop(source);
      });
      this.refreshButtons();
    }
  }
  window.BattleAudio = BattleAudio;
})();
