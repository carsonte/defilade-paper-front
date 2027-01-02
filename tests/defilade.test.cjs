const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { once } = require('node:events');
const server = require('../server');
const { chromium } = require('playwright');

let browser, url;
before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = await chromium.launch({ executablePath });
});
after(async () => {
  await browser?.close();
  server.close();
});

async function mobilePage(t) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  return page;
}

async function battle(t, mode = 'frontlines') {
  const page = await mobilePage(t);
  await page.goto(url);
  await page.evaluate((mode) => {
    document.querySelector('[data-mode="' + mode + '"]').click();
    document.querySelector('#map-seed-input').value = 'DF-A7K2M';
    document.querySelector('#btn-launch').click();
    const g = window.__defiladeGame;
    g.paused = true;
    g.updateSpeedBtn();
  }, mode);
  return page;
}

async function tapWorld(page, x, y) {
  const point = await page.evaluate(([x, y]) => {
    const { cam, canvas } = window.__defiladeGame;
    const rect = canvas.getBoundingClientRect();
    return [rect.left + rect.width / 2 + (x - cam.x) * cam.zoom,
      rect.top + rect.height / 2 + (y - cam.y) * cam.zoom];
  }, [x, y]);
  await page.touchscreen.tap(...point);
}

test('手机点地图改令后，集结转突击与托管均保留新目标', async (t) => {
  const page = await battle(t);
  await page.tap('#btn-tac-assault');
  await tapWorld(page, 789, 500);
  await tapWorld(page, 335, 157);
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const sq = g.squads.find((s) => s.id === g.selectedSquadId);
    const before = [sq.anchorX, sq.anchorY];
    const count = g.coordinatedOps.blue.squadIds.length;
    g.copilot = true;
    for (let i = 0; i < 68; i++) g.update(0.05);
    return { before, after: [sq.anchorX, sq.anchorY], count, phase: g.coordinatedOps.blue?.phase };
  });
  assert.ok(Math.abs(result.before[0] - 335) < 2 && Math.abs(result.before[1] - 157) < 2);
  assert.equal(result.count, 3);
  assert.equal(result.phase, 'assaulting');
  assert.deepEqual(result.after, result.before);
});

test('双方集结进度、改令名单与 AI 协同冷却可跨读档恢复', async (t) => {
  const page = await battle(t);
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.orderCoordinatedAssault('blue', 789, 500);
    g.orderCoordinatedAssault('red', 789, 500, false);
    g.redCommander.assaultWaveCd = 17;
    const sq = g.squads[0];
    g.issueSquadMove(sq, 120, 220);
    g.updateCoordinatedOps(1.2);
    const snapshot = g.serializeState().coordinatedOps;
    if (!g.saveToSlot('slot1', true)) throw Error('save failed');
    g.resetWorld();
    if (!g.loadFromSlot('slot1')) throw Error('load failed');
    const restored = g.serializeState().coordinatedOps;
    g.updateCoordinatedOps(2.1);
    const unit = g.squads.find((s) => s.id === sq.id);
    return { snapshot, restored, phases: Object.values(g.coordinatedOps).map((op) => op.phase),
      cd: g.redCommander.assaultWaveCd, target: [unit.anchorX, unit.anchorY], manual: g.isManuallyDirected(unit) };
  });
  assert.deepEqual(result.snapshot, result.restored);
  assert.equal(result.restored.blue.squadIds.length, 3);
  assert.deepEqual(result.phases, ['assaulting', 'assaulting']);
  assert.deepEqual(result.target, [120, 220]);
  assert.equal(result.manual, true);
  assert.equal(result.cd, 17);
});

test('文字版改令、挖壕和撤救均从集结名单移除，最后一队退出时清空计划', async (t) => {
  const page = await battle(t);
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setTextMode(true);
    g.handleTextAction('coordinated-assault');
    const blue = g.squads.filter((s) => s.team === 'blue');
    g.handleTextAction('flank-sector', { id: 'A' });
    const afterMove = g.coordinatedOps.blue.squadIds.length;
    g.selectedSquadId = blue[1].id;
    g.triggerSelectedFoxhole();
    const afterDig = g.coordinatedOps.blue.squadIds.length;
    g.orderRetreatRescue('blue', blue[2]);
    g.issueSquadMove(blue[3], 300, 200);
    return [afterMove, afterDig, blue[1].order, blue[2].order, g.coordinatedOps.blue];
  });
  assert.deepEqual(result, [3, 2, 'dig_foxhole', 'retreat_rescue', null]);
});

test('有烟才报投烟，突击中途自动存读档不重复消耗烟雾弹', async (t) => {
  const page = await battle(t);
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const assault = (x, y) => {
      g.orderCoordinatedAssault('blue', x, y);
      g.updateCoordinatedOps(3.3);
      return [g.smokes.length, g.radioLog.at(-1).text];
    };
    const far = assault(789, 500);
    const c = g.getSquadCenter(g.squads[0]);
    const close = assault(c.x + 210, c.y);
    const stock = g.squads[0].smokesLeft;
    g.saveToSlot('auto', true);
    g.loadFromSlot('auto');
    g.updateCoordinatedOps(0.1);
    const restored = [g.coordinatedOps.blue.phase, g.smokes.length, stock, g.squads[0].smokesLeft];
    for (const sq of g.squads) sq.smokesLeft = 0;
    const empty = assault(c.x + 210, c.y);
    g.orderRetreatRescue('blue', g.squads[0]);
    return { far, close, restored, empty, retreat: g.radioLog.at(-1).text };
  });
  assert.equal(result.far[0], 0);
  assert.match(result.far[1], /本次未投烟/);
  assert.equal(result.close[0], 1);
  assert.match(result.close[1], /已投烟 ×1/);
  assert.deepEqual(result.restored, ['assaulting', 1, 1, 1]);
  assert.equal(result.empty[0], 1);
  assert.match(result.empty[1], /本次未投烟/);
  assert.match(result.retreat, /本次未投烟/);
});

test('旧存档及无效的小队 ID 不会产生幽灵指令', async (t) => {
  const page = await battle(t);
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const data = g.serializeState();
    data.version = '1.5.5';
    delete data.coordinatedOps;
    delete data.recentExplosions;
    const load = () => {
      localStorage.setItem('defilade_paper_save_v1_slot1', JSON.stringify(data));
      return g.loadFromSlot('slot1');
    };
    g.orderCoordinatedAssault('blue', 789, 500);
    const old = load() && !g.coordinatedOps.blue;
    g.orderCoordinatedAssault('blue', 789, 500);
    data.coordinatedOps = g.serializeState().coordinatedOps;
    data.coordinatedOps.blue.squadIds = [-1, g.squads.find((s) => s.team === 'red').id];
    return [old, load(), g.coordinatedOps.blue];
  });
  assert.deepEqual(result, [true, true, null]);
});

test('手机兵牌的生命值和弹药值按实际比例绘制', async (t) => {
  const page = await battle(t);
  await page.evaluate(() => {
    const g = window.__defiladeGame;
    for (const s of g.squads[0].soldiers) s.hp = s.maxHp / 2;
    g.squads[0].ammo = 15;
    g.renderRoster();
  });
  await page.waitForFunction(() => {
    const ratio = (name) => {
      const fill = document.querySelector('.squad-pill.selected .sq-' + name + '-fill');
      return fill.getBoundingClientRect().width / fill.parentElement.getBoundingClientRect().width;
    };
    return Math.abs(ratio('hp') - 0.5) < 0.01 && Math.abs(ratio('ammo') - 0.15) < 0.01;
  });
});

test('大兵团 30 队可在总览里直接定位，筛选和窄屏无横向溢出', async (t) => {
  const page = await battle(t, 'grand');
  const id = await page.evaluate(() => {
    const g = window.__defiladeGame;
    let sq;
    for (let i = 8; i < 30; i++) sq = g.spawnSquad('blue', i % 2 ? 'abrams' : 'engineer', 1400, 620);
    sq.ammo = 10;
    g.renderRoster();
    return sq.id;
  });
  await page.tap('#btn-roster');
  const roster = page.locator('#squad-roster');
  assert.equal(await roster.locator('.squad-pill:visible').count(), 30);
  assert.ok(await roster.evaluate((el) => el.scrollWidth === el.clientWidth && el.scrollHeight === el.clientHeight));
  await page.tap('[data-group="armor"]');
  assert.equal(await roster.locator('.squad-pill:visible').count(), 11);
  await page.setViewportSize({ width: 320, height: 568 });
  assert.ok(await roster.evaluate((el) => el.scrollWidth === el.clientWidth));
  await page.tap('[data-group="alert"]');
  assert.equal(await roster.locator('.squad-pill:visible').count(), 1);
  await roster.locator('.squad-pill:visible').tap();
  assert.equal(await page.locator('#btn-roster').getAttribute('aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => window.__defiladeGame.selectedSquadId), id);
  assert.ok(await page.evaluate(() => Math.abs(window.__defiladeGame.cam.x - 1400) < 25));
});

test('预警合并，普通对话不顶掉警报，地图与文字视图都能筛选', async (t) => {
  const page = await battle(t, 'defense');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.postTicker('警报测试', 'event', '预警');
    g.postTicker('警报测试', 'event', '预警');
    for (let i = 0; i < 120; i++) g.addRadio('soldier', '步兵', '对话 ' + i);
    return [g.radioLog.length, g.radioUnread, document.querySelector('#ticker-text').textContent];
  });
  assert.deepEqual(result, [50, 1, '警报测试']);
  await page.tap('#btn-radio-toggle');
  assert.equal(await page.locator('.radio-entry').count(), 1);
  assert.match(await page.locator('#radio-list').innerText(), /警报测试 ×2/);
  assert.equal(await page.locator('#radio-unread').isVisible(), false);
  await page.tap('#btn-close-radio');
  await page.tap('#btn-text-mode');
  await page.tap('#ts-log-filters [data-filter="urgent"]');
  assert.equal(await page.locator('.ts-log-item').count(), 1);
  assert.match(await page.locator('#ts-log-list').innerText(), /警报测试 ×2/);
});

test('收起总览的触点不会变成移动命令，320px 横栏保留完整预警', async (t) => {
  const page = await battle(t);
  await page.setViewportSize({ width: 320, height: 568 });
  const target = () => page.evaluate(() => {
    const sq = window.__defiladeGame.squads[0];
    return [sq.anchorX, sq.anchorY];
  });
  const before = await target();
  await page.tap('#btn-roster');
  await page.touchscreen.tap(146, 216);
  assert.equal(await page.locator('#btn-roster').getAttribute('aria-expanded'), 'false');
  assert.deepEqual(await target(), before);
  await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.copilot = true;
    g.supply.blue = 1200;
    g.renderHud();
    g.postTicker('警报：高空发现敌方战术导弹逼近！', 'event', '预警');
  });
  for (const selector of ['.hud-left', '#ticker-text']) {
    assert.ok(await page.locator(selector).evaluate((el) => el.scrollWidth <= el.clientWidth));
  }
});

test('开局静音不下载，触摸启用后只加载 22 个音效文件，暂停、文字模式和刷新遵守声音设置', async (t) => {
  const page = await mobilePage(t);
  const responses = new Map();
  page.on('response', r => {
    if (r.url().endsWith('.mp3')) responses.set(r.url(), r.headers()['content-type']);
  });
  await page.goto(url);
  await page.tap('#sound-preflight');
  await page.tap('#btn-launch');
  assert.equal(await page.evaluate(() => window.__defiladeGame.sfx.ctx), null);
  assert.equal(responses.size, 0);
  await page.tap('#btn-sound');
  const state = await page.evaluate(async () => {
    const a = window.__defiladeGame.sfx;
    await a.ready;
    return [a.ctx.state, a.buffers.size, [...a.buffers.values()].every(b =>
      b.duration > 0.1 && b.getChannelData(0).some(v => Math.abs(v) > 0.02)), a.field?.loop];
  });
  assert.deepEqual(state, ['running', 22, true, true]);
  assert.equal(responses.size, 22);
  assert.ok([...responses.keys()].every(path => !path.includes('voice-')));
  for (const mime of responses.values()) assert.equal(mime, 'audio/mpeg');
  const silent = () => page.evaluate(() => {
    const a = window.__defiladeGame.sfx;
    return !a.field && !a.active.size && !a.vehicleMix.size;
  });
  await page.tap('#btn-speed');
  await page.tap('#btn-speed');
  assert.ok(await silent());
  await page.tap('#btn-speed');
  assert.equal(await silent(), false);
  await page.tap('#btn-text-mode');
  assert.ok(await silent());
  await page.tap('#btn-text-mode');
  assert.equal(await silent(), false);
  await page.tap('#btn-sound');
  assert.ok(await silent());
  await page.reload();
  assert.equal(await page.isChecked('#sound-preflight'), false);
});

test('窄屏只保留音效试听，旧设置可用，关闭面板停止坦克试听', async (t) => {
  const page = await mobilePage(t);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(url);
  await page.evaluate(() => localStorage.setItem('defilade_mix_v1',
    JSON.stringify({ enabled: true, master: 69, effects: 73, voice: 40, ambience: 31 })));
  await page.reload();
  await page.tap('#start-overlay [data-audio-settings]');
  assert.ok(await page.locator('#audio-dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.equal(await page.locator('#mix-voice, .voice-samples').count(), 0);
  assert.equal(await page.locator('[data-audition]').count(), 9);
  assert.equal(await page.inputValue('#mix-master'), '69');
  await page.locator('#mix-ambience').focus();
  await page.keyboard.press('Home');
  await page.tap('[data-audition=engine]');
  await page.waitForFunction(() => {
    const active = [...window.__defiladeGame.sfx.active];
    return ['engine', 'tracks'].every(k => active.some(s => s.preview && s.kind === k));
  });
  await page.tap('#audio-dialog form button');
  await page.waitForFunction(() => !window.__defiladeGame.sfx.active.size);
  await page.reload();
  assert.equal(await page.inputValue('#mix-ambience'), '0');
  assert.equal(await page.inputValue('#mix-effects'), '73');
  assert.ok(await page.evaluate(() => !('voice' in JSON.parse(localStorage.getItem('defilade_mix_v1')))));
});

test('枪炮按武器分声并限制连发，手雷和航弹落地才爆炸，敌炮末段才响且不泄露方向', async (t) => {
  const page = await battle(t);
  await page.tap('#btn-speed');
  const result = await page.evaluate(async () => {
    const g = window.__defiladeGame, a = g.sfx;
    await a.ready;
    a.stop();
    const sample = () => [...a.active].map(s => s.kind);
    const point = { team: 'blue', x: g.cam.x + 60, y: g.cam.y };
    const rifle = { ...point, id: 2, type: 'rifle', spec: { role: 'infantry' } };
    for (let i = 0; i < 25; i++) a.fire(rifle);
    a.fire({ ...rifle, type: 'mg' });
    a.fire({ ...rifle, spec: { isTank: true } }, true);
    a.fire(rifle, true);
    g.grenades.push({ team: 'red', tx: 60, ty: 60, t: 0, dur: 1 });
    g.artillery.push({ team: 'red', x: 60, y: 60, radius: 58, dmg: 8, fuse: 1 });
    g.updateGrenades(0.1);
    g.updateArtillery(0.1);
    const early = sample();
    g.updateArtillery(0.3);
    g.updateArtillery(0.1);
    const late = sample();
    g.updateGrenades(1);
    g.updateArtillery(0.6);
    g.airStrikes.push({ team: 'blue', kind: 'cas', phase: 'approach', timer: 0.1,
      sx: 60, sy: 60, ex: 190, ey: 60, aaHits: 0, bombsDropped: 0 });
    g.updateAirStrikes(0.2);
    const pass = sample();
    g.updateAirStrikes(0.5);
    return { early, late, pass, impact: sample(), pan: a.spatial(point)[0],
      hidden: a.spatial({ ...g.map.hqs.red, team: 'red' })[0] };
  });
  assert.deepEqual(result.early, ['rifle', 'burst', 'cannon', 'rocket']);
  assert.deepEqual(result.late, [...result.early, 'whistle']);
  assert.deepEqual(result.pass, [...result.late, 'grenade', 'shell', 'flyby']);
  assert.deepEqual(result.impact, [...result.pass, 'bomb']);
  assert.ok(result.pan > 0);
  assert.equal(result.hidden, 0);
});

test('电台保留文字命令，敌方导弹进入探测窗口后才有提示音和呼啸', async (t) => {
  const page = await battle(t);
  await page.tap('#btn-speed');
  const result = await page.evaluate(async () => {
    const g = window.__defiladeGame, a = g.sfx;
    await a.ready;
    a.stop();
    const sounds = () => [...a.active].map(source => source.kind);
    g.reconDrones.push({ team: 'blue', x: 50, y: 50, vision: 150, life: 10 });
    g.emitFactionRadio('soldier', '一队', 'move');
    const order = g.radioLog.at(-1);
    g.supply.red = 999;
    g.triggerAirSupport('red', 320, 300, 450, 300, false);
    const strike = g.airStrikes[0];
    g.updateAirStrikes(strike.timer - 1.56);
    const before = [strike.playerWarned, sounds()];
    g.updateAirStrikes(0.02);
    return [order.speaker, Boolean(order.text), before, strike.playerWarned, sounds(), g.radioLog.at(-1).urgent];
  });
  assert.deepEqual(result, ['一队', true, [false, []], true, ['radio', 'whistle'], true]);
});

test('步枪轮换采样，视野外的机枪使用远景声，缺少一个采样时仍可开火', async (t) => {
  const page = await mobilePage(t);
  await page.route('**/audio/carbine.mp3', route => route.abort());
  await page.goto(url);
  await page.tap('#btn-launch');
  assert.deepEqual(await page.evaluate(async () => {
    const g = window.__defiladeGame, a = g.sfx;
    await a.ready;
    a.stop();
    const one = a.play('rifle', null, true);
    const two = a.play('rifle', null, true);
    const far = a.play('burst', { ...g.map.hqs.red, team: 'red' });
    return [g.running, a.buffers.size, one.buffer !== two.buffer, far.kind,
      a.play('carbine')?.buffer === a.buffers.get('carbine-alt')];
  }), [true, 21, true, 'distant', true]);
});

test('坦克怠速保留引擎，行驶与原地转向带动履带，停车和销毁后按层停止', async (t) => {
  const page = await battle(t);
  await page.tap('#btn-speed');
  const states = await page.evaluate(async () => {
    const g = window.__defiladeGame, a = g.sfx;
    await a.ready;
    a.stop();
    const tank = g.spawnSquad('blue', 'abrams', g.cam.x, g.cam.y).soldiers[0];
    g.soldiers = [tank];
    g.supplyTrucks = [];
    const sample = () => { a.updateVehicles(0.12); return [...a.vehicleMix.keys()]; };
    const idle = sample();
    tank.x += 4;
    const moving = sample();
    const halted = sample();
    tank.facing += 0.2;
    const turning = sample();
    tank.state = 'dead';
    return [idle, moving, halted, turning, sample()];
  });
  assert.deepEqual(states, [['engine'], ['engine', 'tracks'], ['engine'], ['engine', 'tracks'], []]);
});

test('浏览器没有 Web Audio 时可正常开局、下令和切换视图', async (t) => {
  const page = await mobilePage(t);
  await page.addInitScript(() => {
    window.AudioContext = window.webkitAudioContext = undefined;
  });
  await page.goto(url);
  await page.tap('#btn-launch');
  await page.tap('#btn-tac-assault');
  await tapWorld(page, 789, 500);
  await page.tap('#btn-text-mode');
  assert.ok(await page.evaluate(() => {
    const g = window.__defiladeGame;
    return g.running && g.coordinatedOps.blue && g.textMode && !g.sfx.ctx;
  }));
});

test('防空部队不会在探测窗口前拦截未发现的敌方空袭', async (t) => {
  const page = await battle(t);
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const aaSq = g.spawnSquad('blue', 'manpads', 360, 300);
    aaSq.ammo = 100;
    for (const s of aaSq.soldiers) s.aaTimer = 0;
    g.supply.red = 999;
    g.triggerAirSupport('red', 320, 300, 450, 300, false);
    const st = g.airStrikes[0];
    st.timer = 1.8;
    const detectedBefore = g.isAirStrikeDetectedBy(st, 'blue');
    g.updateAntiAir(0.05);
    const missilesBefore = g.aaMissiles.length;
    st.timer = 1.5;
    const detectedAfter = g.isAirStrikeDetectedBy(st, 'blue');
    g.updateAntiAir(0.05);
    const missilesAfter = g.aaMissiles.length;
    return { detectedBefore, missilesBefore, detectedAfter, missilesAfter };
  });
  assert.equal(result.detectedBefore, false);
  assert.equal(result.missilesBefore, 0);
  assert.equal(result.detectedAfter, true);
  assert.ok(result.missilesAfter >= 1);
});

test('展开小队总览后重置或读档会自动收起', async (t) => {
  const page = await battle(t);
  await page.evaluate(() => {
    const g = window.__defiladeGame;
    if (!g.saveToSlot('slot1', true)) throw Error('save failed');
  });
  await page.tap('#btn-roster');
  assert.equal(await page.locator('#btn-roster').getAttribute('aria-expanded'), 'true');
  await page.evaluate(() => window.__defiladeGame.resetWorld());
  assert.equal(await page.locator('#btn-roster').getAttribute('aria-expanded'), 'false');
  await page.tap('#btn-roster');
  assert.equal(await page.locator('#btn-roster').getAttribute('aria-expanded'), 'true');
  await page.evaluate(() => window.__defiladeGame.loadFromSlot('slot1'));
  assert.equal(await page.locator('#btn-roster').getAttribute('aria-expanded'), 'false');
});

test('三阵营花名册完整、可选敌方阵营且阵地死守按敌方阵营出兵', async (t) => {
  const page = await mobilePage(t);
  await page.goto(url);
  await page.tap('#faction-picker [data-faction="east"]');
  await page.tap('#enemy-faction-picker [data-enemy="rebels"]');
  await page.tap('#mode-picker [data-mode="defense"]');
  await page.tap('#btn-launch');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const eastTypes = [...document.querySelectorAll('#unit-cards .unit-card-name')].map((el) => el.textContent);
    g.wave = 5;
    for (let i = 0; i < 12; i++) g.spawnDefenseWaveUnit();
    const spawned = g.squads.filter((s) => s.team === 'red').map((s) => s.type);
    return {
      player: g.playerFactionId,
      enemy: g.enemyFactionId,
      eastTypes,
      spawned
    };
  });
  assert.equal(result.player, 'east');
  assert.equal(result.enemy, 'rebels');
  assert.ok(result.eastTypes.includes('野战救护'));
  assert.ok(result.eastTypes.includes('RPG反甲'));
  const allowed = new Set(['guerrilla', 'medic', 'sapper', 'rpg', 'recon', 'manpads', 'technical', 't62']);
  assert.ok(result.spawned.every((type) => allowed.has(type)));
});

test('重伤回票不会超过初始票数上限', async (t) => {
  const page = await battle(t);
  const tickets = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.tickets.blue = g.baseTickets;
    const medSq = g.squads.find((s) => s.team === 'blue' && s.type === 'medic');
    const med = medSq.soldiers[0];
    const hq = g.map.hqs.blue;
    med.x = hq.x + 12;
    med.y = hq.y;
    const wounded = g.squads.find((s) => s.team === 'blue' && s.type === 'rifle').soldiers[0];
    wounded.state = 'wounded_critical';
    wounded.bleedTimer = 40;
    wounded.ticketEscrowed = true;
    wounded.x = hq.x + 6;
    wounded.y = hq.y;
    g.tryRescueBehavior(med, medSq, 0.2);
    return { cur: g.tickets.blue, base: g.baseTickets, state: wounded.state };
  });
  assert.equal(tickets.state, 'alive');
  assert.equal(tickets.cur, tickets.base);
});

test('协同进攻远距开冲后接近自动补烟，进攻移动中的步兵不擅自停火拖人', async (t) => {
  const page = await battle(t);
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const r1 = g.squads.find((s) => s.team === 'blue' && s.type === 'rifle');
    const r1c = g.getSquadCenter(r1);
    const tx = r1c.x + 560, ty = r1c.y;
    g.orderCoordinatedAssault('blue', tx, ty);
    g.updateCoordinatedOps(3.3);
    const smokeAtLaunch = g.smokes.length;
    const stockAtLaunch = r1.smokesLeft;
    for (const s of r1.soldiers) { s.x = tx - 190; s.y = ty; }
    g.updateCoordinatedOps(0.1);
    const smokeNear = g.smokes.length;
    const stockNear = r1.smokesLeft;
    g.saveToSlot('auto', true);
    g.loadFromSlot('auto');
    g.updateCoordinatedOps(0.1);
    const smokeAfterLoad = g.smokes.length;

    const r2 = g.squads.find((s) => s.team === 'blue' && s.type === 'rifle' && s.id !== r1.id);
    r2.order = 'move';
    const rescuer = r2.soldiers[0];
    const crit = r2.soldiers[1];
    crit.state = 'wounded_critical';
    crit.x = rescuer.x + 12;
    crit.y = rescuer.y;
    const didRescueWhileMoving = g.tryRescueBehavior(rescuer, r2, 0.1);
    return { smokeAtLaunch, smokeNear, stockAtLaunch, stockNear, smokeAfterLoad, didRescueWhileMoving };
  });
  assert.equal(result.smokeAtLaunch, 0);
  assert.equal(result.smokeNear, 1);
  assert.equal(result.stockNear, result.stockAtLaunch - 1);
  assert.equal(result.smokeAfterLoad, 1);
  assert.equal(result.didRescueWhileMoving, false);
});

test('重做 2×2 模式菜单栏、动态简报条与窄屏无横向溢出', async (t) => {
  const page = await mobilePage(t);
  await page.goto(url);
  const check = async (width, height) => {
    await page.setViewportSize({ width, height });
    return page.evaluate(() => ({
      cards: document.querySelectorAll('#mode-picker .mode-card').length,
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      briefBefore: document.getElementById('mode-brief-bar')?.dataset.mode || '',
      hasLaneBadge: !!document.querySelector('#mode-picker [data-mode="lane"] .mode-badge.new')
    }));
  };
  const m1 = await check(390, 844);
  assert.equal(m1.cards, 4);
  assert.equal(m1.briefBefore, 'frontlines');
  assert.equal(m1.hasLaneBadge, true);
  assert.ok(m1.sw <= m1.cw, `390px overflow: ${m1.sw} > ${m1.cw}`);

  await page.tap('#mode-picker [data-mode="lane"]');
  const afterLane = await page.evaluate(() => ({
    mode: document.getElementById('mode-brief-bar')?.dataset.mode,
    brief: document.getElementById('mode-brief-text')?.textContent || '',
    sizes: [...document.querySelectorAll('#map-size-picker .diff-btn')].map((b) => b.textContent)
  }));
  assert.equal(afterLane.mode, 'lane');
  assert.ok(afterLane.brief.includes('平面直道走廊'));
  assert.deepEqual(afterLane.sizes, ['短走廊 · 3点', '标准线 · 3点', '长走廊 · 5点']);

  const m2 = await check(320, 568);
  assert.ok(m2.sw <= m2.cw, `320px overflow: ${m2.sw} > ${m2.cw}`);
});

test('单线走廊为平面直道且严格逐点解锁、可突破 HQ 获胜并支持存读档', async (t) => {
  const page = await mobilePage(t);
  await page.goto(url);
  await page.tap('#mode-picker [data-mode="lane"]');
  await page.evaluate(() => {
    document.querySelector('#map-seed-input').value = 'DF-A7K2M';
    document.querySelector('#btn-launch').click();
    const g = window.__defiladeGame;
    g.paused = true;
    g.updateSpeedBtn();
  });

  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const secs = g.map.sectors;
    const initOwners = secs.map((s) => s.owner);
    const midY = Math.round(g.map.height / 2);
    const inline = secs.every((s) => s.y === midY);
    const hills = g.map.hills.length;
    const mapH = g.map.height;

    // Put all red units far away in safe corner and blue rifle at locked C while B is neutral
    for (const s of g.soldiers) {
      if (s.team === 'red') { s.x = 1700; s.y = 80; }
    }
    const blueSq = g.squads.find((sq) => sq.team === 'blue' && sq.type === 'rifle');
    const secB = secs[1], secC = secs[2];
    for (const s of blueSq.soldiers) { s.x = secC.x; s.y = secC.y; }
    const capCBefore = secC.capture;
    for (let i = 0; i < 40; i++) g.updateSectors(0.1);
    const capCLocked = secC.capture;

    // Now move blue rifle to B and capture B -> unlocks C
    for (const s of blueSq.soldiers) { s.x = secB.x; s.y = secB.y; }
    for (let i = 0; i < 120; i++) g.updateSectors(0.1);
    const bOwnerAfter = secB.owner;

    // Now blue captures unlocked C
    for (const s of blueSq.soldiers) { s.x = secC.x; s.y = secC.y; }
    for (let i = 0; i < 120; i++) g.updateSectors(0.1);
    const cOwnerAfter = secC.owner;

    // Save & reload mid-lane state BEFORE winning to verify persistence
    g.saveToSlot('slot1', true);
    const savedOk = g.loadFromSlot('slot1');
    const loadedMode = g.mode;
    const loadedH = g.map.height;
    const loadedOwners = g.map.sectors.map((s) => s.owner);

    // Move blue rifle onto enemy HQ -> triggers HQ breakthrough victory
    const reloadedBlue = g.squads.find((sq) => sq.team === 'blue' && sq.type === 'rifle');
    for (const s of reloadedBlue.soldiers) { s.x = g.map.hqs.red.x; s.y = g.map.hqs.red.y; }
    for (let i = 0; i < 80 && !g.gameOver; i++) g.updateSectors(0.1);

    return {
      initOwners, inline, hills, mapH,
      capCBefore, capCLocked, bOwnerAfter, cOwnerAfter,
      savedOk, loadedMode, loadedH, loadedOwners,
      gameOver: g.gameOver, hqRedProg: g.hqAssault.red
    };
  });

  assert.deepEqual(res.initOwners, ['blue', null, 'red']);
  assert.equal(res.inline, true);
  assert.equal(res.hills, 0);
  assert.ok(res.mapH <= 480);
  assert.equal(res.capCLocked, res.capCBefore, 'locked sector C must not capture while B is unowned');
  assert.equal(res.bOwnerAfter, 'blue');
  assert.equal(res.cOwnerAfter, 'blue');
  assert.equal(res.savedOk, true);
  assert.equal(res.loadedMode, 'lane');
  assert.equal(res.loadedH, res.mapH);
  assert.deepEqual(res.loadedOwners, ['blue', 'blue', 'blue']);
  assert.equal(res.gameOver, true);
  assert.ok(res.hqRedProg >= 100);
});



test('开局面板在手机和桌面固定双入口，键盘可选模式并展开种子设置', async (t) => {
  const page = await mobilePage(t);
  await page.goto(url);
  await page.keyboard.press('Escape');
  assert.ok(await page.isVisible('#start-overlay'));
  await page.focus('[data-mode="lane"]');
  await page.keyboard.press('Enter');
  assert.equal(await page.getAttribute('[data-mode="lane"]', 'aria-pressed'), 'true');
  await page.tap('.seed-settings summary');
  await page.fill('#map-seed-input', 'DF-TACTIC');
  for (const [width, height] of [[320, 568], [390, 844], [812, 375], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    const result = await page.evaluate(() => {
      const scroll = document.querySelector('.brief-scroll');
      const visible = () => ['#btn-launch', '#btn-launch-text'].every(selector => {
        const button = document.querySelector(selector);
        const r = button.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height >= 44
          && button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
      scroll.scrollTop = 0;
      const top = visible();
      scroll.scrollTop = scroll.scrollHeight;
      return top && visible() && scroll.scrollWidth === scroll.clientWidth;
    });
    assert.ok(result, `开局面板溢出或入口被遮挡 ${width}×${height}`);
  }
  await page.tap('#btn-launch-text');
  assert.ok(await page.isVisible('#text-stage'));
  assert.equal(await page.isVisible('#lane-route'), false);
  assert.equal(await page.evaluate(() => window.__defiladeGame.mapSeed), 'DF-TACTIC');
  await page.tap('#btn-text-mode');
  assert.ok(await page.isVisible('#lane-route'));
});

test('单线走廊定位不改令，推进仅指挥当前小队，攻占全线后切换至 HQ', async (t) => {
  const page = await battle(t, 'lane');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.tap('#btn-zoom-reset');
  assert.equal(await page.isVisible('#act-flank'), false);
  assert.ok(await page.isVisible('#act-advance'));
  assert.equal(await page.locator('#lane-track .objective').textContent(), 'β');
  const positions = () => page.evaluate(() => {
    const g = window.__defiladeGame;
    return g.squads.filter(s => s.team === 'blue').map(s => [s.id, s.anchorX, s.anchorY]);
  });
  const before = await positions();
  assert.ok(await page.evaluate(() => {
    const g = window.__defiladeGame;
    const squad = g.getSquadCenter(g.getOrSelectBlueSquad());
    return [squad, g.map.sectors[0]].every(p => Math.abs(g.cam.x - p.x) * g.cam.zoom < g.viewW / 2);
  }));
  await page.tap('#lane-route');
  assert.deepEqual(await positions(), before);
  assert.ok(await page.evaluate(() => {
    const g = window.__defiladeGame;
    return g.cam.x === g.map.sectors[1].x;
  }));
  await page.tap('#selection-chip');
  assert.deepEqual(await positions(), before);
  assert.ok(await page.evaluate(() => {
    const g = window.__defiladeGame;
    return Math.abs(g.cam.x - g.getSquadCenter(g.getOrSelectBlueSquad()).x) < 1;
  }));
  await page.tap('#act-advance');
  const after = await positions();
  assert.deepEqual(after.slice(1), before.slice(1));
  assert.deepEqual(after[0].slice(1), [900, 220]);
  await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.map.sectors.forEach(s => { s.owner = 'blue'; s.capture = 100; });
    g.hqAssault.red = 37.4;
    g.renderHud();
  });
  assert.match(await page.textContent('#lane-objective'), /突破 HQ · 37%/);
  await page.tap('#act-advance');
  assert.deepEqual((await positions())[0].slice(1), [1704, 220]);
});

test('更多菜单可收起且不误发移动命令，暂停恢复原倍速，小队标出伤员数', async (t) => {
  const page = await battle(t);
  await page.tap('#btn-pause');
  await page.tap('#btn-speed');
  await page.tap('#btn-pause');
  assert.equal(await page.getAttribute('#btn-pause', 'aria-label'), '继续');
  await page.tap('#btn-pause');
  assert.deepEqual(await page.evaluate(() => {
    const g = window.__defiladeGame;
    return [g.speed, g.paused];
  }), [2, false]);
  await page.tap('#btn-pause');
  const target = () => page.evaluate(() => {
    const sq = window.__defiladeGame.getOrSelectBlueSquad();
    return [sq.anchorX, sq.anchorY];
  });
  const before = await target();
  await page.tap('#btn-more');
  await page.touchscreen.tap(230, 387);
  assert.equal(await page.isVisible('#field-menu'), false);
  assert.deepEqual(await target(), before);
  await page.tap('#btn-more');
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#btn-more', 'aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-more');
  await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.getOrSelectBlueSquad().soldiers[0].state = 'wounded_light';
    g.renderRoster();
  });
  assert.equal(await page.textContent('.squad-pill.selected .sq-status.alert'), '伤1');
});

test('自动存档恢复单线模式，再开局切换模式可恢复包抄并隐藏推进', async (t) => {
  const page = await battle(t, 'lane');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.enemyFactionChoice = 'east';
    g.saveToSlot('auto', true);
  });
  await page.reload();
  assert.ok(await page.isVisible('#btn-continue-save'));
  await page.tap('#btn-continue-save');
  assert.ok(await page.isVisible('#lane-route'));
  await page.tap('#btn-more');
  await page.tap('#btn-manual');
  await page.tap('#btn-restart-from-manual');
  assert.equal(await page.getAttribute('[data-mode="lane"]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('[data-enemy="east"]', 'aria-pressed'), 'true');
  await page.tap('[data-mode="grand"]');
  assert.equal(await page.getAttribute('[data-size="large"]', 'aria-pressed'), 'true');
  await page.tap('#btn-launch');
  assert.ok(await page.isVisible('#act-flank'));
  assert.equal(await page.isVisible('#act-advance'), false);
  assert.equal(await page.isVisible('#lane-route'), false);
});

test('大兵团切回前线争夺恢复标准规模，重复打开简报不报错，文字模式更多菜单保持素白风格', async (t) => {
  const page = await mobilePage(t);
  await page.goto(url);
  await page.tap('[data-mode="grand"]');
  assert.equal(await page.getAttribute('[data-size="large"]', 'aria-pressed'), 'true');
  await page.tap('[data-mode="frontlines"]');
  assert.equal(await page.getAttribute('[data-size="standard"]', 'aria-pressed'), 'true');
  await page.evaluate(() => window.__defiladeGame.showBriefing());
  assert.ok(await page.isVisible('#start-overlay'));
  await page.tap('#btn-launch-text');
  assert.ok(await page.isVisible('#text-stage'));
  await page.tap('#btn-more');
  const menuBg = await page.evaluate(() => getComputedStyle(document.getElementById('field-menu')).backgroundColor);
  assert.equal(menuBg, 'rgb(255, 255, 255)');
});

test('像素简报支持直达和手动切换，画风偏好独立于地图与文字模式', async (t) => {
  const page = await mobilePage(t);
  await page.goto(url);
  assert.ok(await page.isVisible('#ridge'));
  await page.tap('[data-mode="grand"]');
  await page.tap('[data-style="pixel"]');
  assert.equal(await page.getAttribute('[data-style="pixel"]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('[data-mode="grand"]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('[data-size="large"]', 'aria-pressed'), 'true');
  assert.equal(await page.locator('.pixel-card:visible').count(), 4);
  for (const [width, height] of [[320, 568], [390, 844], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => {
      const scroller = document.querySelector('.brief-scroll');
      return scroller.scrollWidth === scroller.clientWidth &&
        ['[data-style="paper"]', '[data-style="pixel"]', '#btn-launch', '#btn-launch-text'].every(selector => {
          const button = document.querySelector(selector);
          const r = button.getBoundingClientRect();
          return r.width && r.height && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
    }), '入口被遮挡 ' + width);
  }
  await page.goto(url);
  assert.ok(await page.isVisible('#pixel-horizon'));
  await page.goto(url + '?style=paper');
  assert.ok(await page.isVisible('#ridge'));
  await page.goto(url + '?style=pixel');
  assert.ok(await page.isVisible('#pixel-horizon'));
  await page.tap('#btn-launch-text');
  assert.ok(await page.isVisible('#text-stage'));
  await page.tap('#btn-more');
  assert.equal(await page.isVisible('#btn-style'), false);
  assert.equal(await page.locator('#field-menu').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
  await page.keyboard.press('Escape');
  await page.tap('#btn-text-mode');
  assert.ok(await page.isVisible('.squad-pill.selected .sq-icon canvas'));
});

test('进行中切换像素与纸面不会重新开局、改令、改变镜头或存档', async (t) => {
  const page = await battle(t, 'lane');
  await page.tap('#act-advance');
  await page.tap('#lane-route');
  const snapshot = () => page.evaluate(() => {
    const g = window.__defiladeGame;
    const { savedAt, ...state } = g.serializeState();
    return JSON.stringify({ state, camera: g.cam, paused: g.paused, tool: g.tool });
  });
  const original = await snapshot();
  const image = () => page.evaluate(() => {
    const g = window.__defiladeGame;
    g.render();
    return g.canvas.toDataURL();
  });
  const paper = await image();
  await page.tap('#btn-more');
  await page.tap('#btn-style');
  assert.ok(await page.isVisible('.squad-pill.selected .sq-icon canvas'));
  assert.ok((await image()) !== paper);
  assert.ok((await snapshot()) === original);
  await page.tap('#btn-more');
  await page.tap('#btn-icon-mode');
  assert.ok(await page.isVisible('.squad-pill.selected .sq-icon svg'));
  await page.tap('#btn-more');
  await page.tap('#btn-icon-mode');
  // Switching NATO markers produces a radio message. Compare immediately around the style switch.
  const afterIconChange = await snapshot();
  await page.tap('#btn-more');
  await page.tap('#btn-style');
  assert.ok((await snapshot()) === afterIconChange);
  assert.ok((await image()) === paper);
});

test('像素版四种模式可开局和读档，重绘复用静态地形且不消耗战斗随机数', async (t) => {
  const page = await mobilePage(t);
  await page.goto(url + '?style=pixel');
  for (const [mode, faction, size] of [
    ['frontlines', 'west', 'standard'], ['lane', 'rebels', 'large'],
    ['defense', 'east', 'small'], ['grand', 'east', 'large']
  ]) {
    const result = await page.evaluate(({ mode, faction, size }) => {
      const g = window.__defiladeGame;
      document.querySelector('[data-mode="' + mode + '"]').click();
      document.querySelector('[data-faction="' + faction + '"]').click();
      document.querySelector('[data-size="' + size + '"]').click();
      document.getElementById('map-seed-input').value = 'DF-PIXEL';
      document.getElementById('btn-launch').click();
      g.paused = true;
      const pixel = g.pixel;
      const first = g.getSquadCenter(g.getOrSelectBlueSquad());
      const onScreen = Math.abs(first.x - g.cam.x) * g.cam.zoom < g.viewW / 2 &&
        Math.abs(first.y - g.cam.y) * g.cam.zoom < g.viewH / 2;
      const original = pixel.base;
      const random = Math.random;
      let calls = 0;
      try {
        Math.random = () => { calls++; return 0.5; };
        g.render();
        g.renderMinimap();
      } finally {
        Math.random = random;
      }
      const cached = original === pixel.base;
      const saved = g.saveToSlot('slot1', true);
      const loaded = g.loadFromSlot('slot1');
      g.render();
      const sameTerrain = pixel.base !== original && pixel.base.toDataURL() === original.toDataURL();
      const info = [g.mode, g.playerFactionId, g.mapSize, onScreen, calls, cached, saved, loaded, sameTerrain];
      document.getElementById('btn-restart-from-manual').click();
      return info;
    }, { mode, faction, size });
    assert.deepEqual(result, [mode, faction, size, true, 0, true, true, true, true]);
  }
});

test('像素单位遵守迷雾，载具、无人机、空袭、烟雾和爆炸均可绘制', async (t) => {
  const page = await battle(t);
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    const { x, y } = g.cam;
    const tank = g.spawnSquad('blue', 'abrams', x, y);
    g.spawnSquad('blue', 'ifv', x - 70, y + 40);
    g.spawnSquad('blue', 'technical', x - 35, y + 90);
    tank.soldiers[0].turretAngle = Math.PI / 2;
    g.selectedSquadId = tank.id;
    g.spawnSmoke(x, y - 100, 55, 5);
    g.explode(x + 100, y, 46, 12, 'blue');
    g.reconDrones.push({team: 'blue', x, y, vision: 110, life: 4});
    g.fpvDrones.push({team: 'blue', x, y, tx: x + 40, ty: y - 60});
    g.airStrikes.push({team: 'blue', kind: 'cas', phase: 'pass', sx: x - 80, sy: y, ex: x + 80, ey: y, angle: 0, passProg: .6});
    g.map.buildings[0].state = 'rubble';
    g.map.buildings[1].state = 'damaged';
    g.map.trees[0].fallen = true;
    const unit = g.pixel.unit.bind(g.pixel);
    let enemySprites = 0;
    g.pixel.unit = (c, s, ...args) => {
      if (s.team === 'red') enemySprites++;
      unit(c, s, ...args);
    };
    g.isSoldierSpottedByTeam = () => false;
    g.render();
    const hidden = enemySprites;
    g.cmdViewMode = 'both';
    g.spectateNoFog = true;
    g.render();
    return [hidden, enemySprites > 0];
  });
  assert.deepEqual(result, [0, true]);
  await page.tap('#act-reinforce');
  assert.ok(await page.isVisible('.unit-card-icon canvas'));
});

test('像素版相邻兵牌错开后，点新的显示位置仍能选中对应小队', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const [first, second] = g.squads.filter(s => s.team === 'blue');
    for (const squad of [first, second]) {
      for (const soldier of squad.soldiers) {
        soldier.x = g.cam.x;
        soldier.y = g.cam.y;
      }
    }
    g.selectedSquadId = first.id;
    g.setMapStyle('pixel');
    const a = g.getSquadPlateRect(first), b = g.getSquadPlateRect(second);
    return { id: second.id, x: b.cx, y: b.cy, apart: b.y + b.h < a.y };
  });
  assert.ok(result.apart);
  await tapWorld(page, result.x, result.y);
  assert.equal(await page.evaluate(() => window.__defiladeGame.selectedSquadId), result.id);
});

test('像素步兵各兵种中弹倒地、挣扎和到期静止，隐蔽伤员不进入绘制队列', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    g.elapsed = 10;
    g.cam.zoom = 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 112;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    const frame = s => {
      c.setTransform(2, 0, 0, 2, 56 - 2 * s.x, 56 - 2 * s.y);
      c.clearRect(s.x - 28, s.y - 28, 56, 56);
      g.pixel.casualty(c, s, g);
      return canvas.toDataURL();
    };
    const types = ['rifle', 'guerrilla', 'engineer', 'sapper', 'medic', 'mg', 'at', 'rpg', 'recon', 'manpads'];
    const squad = types.map(type => {
      const s = g.spawnSquad('blue', type, 600, 200).soldiers[0];
      g.applyDamage(s, 250, 10, true, s.x + 20, s.y);
      return s;
    });
    const down = squad.every(s => s.state === 'wounded_critical' && s.downAt === 10 && s.hitAt === 10);
    const s = squad[0];
    const first = frame(s);
    g.elapsed += 5;
    const rest = frame(s);
    const poses = new Set();
    for (let i = 0; i < 18; i++) { g.elapsed += .12; poses.add(frame(s)); }
    const before = g.stats.losses;
    s.bleedTimer = .01;
    g.updateSoldier(s, .02);
    const still = frame(s);
    g.elapsed += 2;
    const expired = s.state === 'dead' && s.bleedTimer === 0 && g.stats.losses === before + 1 && frame(s) === still;
    const enemy = g.spawnSquad('red', 'rifle', 700, 200).soldiers[0];
    g.applyDamage(enemy, 250, 10, true, 640, 200);
    g.launchBlast(enemy, 691, 200, 150);
    g.isSoldierSpottedByTeam = () => false;
    g.render();
    return { down, fell: first !== rest, animated: poses.size >= 3, expired, hidden: !g.pixel.airborne.includes(enemy) };
  });
  assert.deepEqual(result, { down: true, fell: true, animated: true, expired: true, hidden: true });
});

test('火力下匍匐救援，队友原地开火，单人拖行、双人担架和失去副手时只结算一次移动', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    g.soldiers = []; g.squads = [];
    g.map.buildings = []; g.map.walls = [];
    const medics = g.spawnSquad('blue', 'medic', 720, 200);
    const [m, helper] = medics.soldiers;
    const q = g.spawnSquad('blue', 'rifle', 780, 200);
    q.order = 'hold';
    const [w, guard] = q.soldiers;
    for (const s of q.soldiers.slice(2)) s.state = 'dead';
    const enemy = g.spawnSquad('red', 'rifle', 855, 240);
    const place = (s, x, y) => Object.assign(s, { x, y });
    for (const s of enemy.soldiers) place(s, 855, 240);
    place(w, 780, 200); place(m, 720, 200); place(helper, 490, 180); place(guard, 730, 240);
    g.applyDamage(w, 200, 8, true, 850, 200);
    g.tryRescueBehavior(m, medics, .1);
    const crawling = m.x > 720 && m.x < 725 && m.rescuerMode === 'crawl' && m.rescueTargetId === w.id;
    Object.assign(guard, { fireTimer: 0, coverCheckTimer: 1, facing: Math.PI });
    g.updateSoldier(guard, .05);
    const guarding = guard.x === 730 && guard.facing === 0 && guard.coverUntil > g.elapsed && g.tracers.length > 0;
    const step = () => { g.elapsed += .05; g.tryRescueBehavior(m, medics, .05); };
    for (let i = 0; i < 70 && m.rescuerMode !== 'drag'; i++) step();
    const x = w.x, y = w.y;
    for (let i = 0; i < 12; i++) step();
    const dragged = w.bloodTrail?.length >= 2 && Math.abs(Math.hypot(w.x - x, w.y - y) - 13.2) < .01;
    place(helper, 2 * w.x - m.x, 2 * w.y - m.y);
    g.tryRescueBehavior(helper, medics, .05);
    w.bleedTimer = 30;
    const prior = { x: w.x, y: w.y };
    step();
    g.tryRescueBehavior(helper, medics, .05);
    const paired = m.rescuerMode === 'stretcher' && helper.rescuerMode === 'assist' &&
      Math.abs(Math.hypot(w.x - prior.x, w.y - prior.y) - 1.8) < .01 && Math.abs(w.bleedTimer - 30.06) < .001;
    g.render();
    g.applyDamage(helper, 200, 10, true, 800, 200);
    step();
    const single = m.rescuerMode === 'drag' && m.rescueTargetId === w.id;
    w.bleedTimer = .01;
    g.updateSoldier(w, .05);
    return { crawling, guarding, dragged, paired, single, released: !m.rescuerMode && !m.rescueTargetId };
  });
  assert.deepEqual(result, { crawling: true, guarding: true, dragged: true, paired: true, single: true, released: true });
});

test('轰炸抛飞避开墙体，读档后落地，掩体、载具和乘员不飞，弹坑数量有上限', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    g.soldiers = []; g.squads = [];
    g.map.buildings = [];
    g.map.walls = [{ x1: 740, y1: 150, x2: 740, y2: 250 }];
    const [s, dug, passenger, survivor] = g.spawnSquad('blue', 'rifle', 710, 200).soldiers;
    const tank = g.spawnSquad('blue', 'abrams', 710, 200).soldiers[0];
    for (const u of g.soldiers) { u.x = 710; u.y = 200; }
    passenger.embarked = true;
    dug.coverType = 'foxhole'; dug.coverProtected = true;
    survivor.hp = 500;
    g.explode(700, 200, 80, 180, 'red', true);
    const sheltered = !tank.blast && !dug.blast && !passenger.blast;
    const endX = s.blast.tx;
    g.elapsed += s.blast.duration / 2;
    g.advanceBlast(s);
    g.render();
    const mid = s.x > 710 && s.x < endX && endX < 740 && g.pixel.airborne.includes(s);
    g.saveToSlot('slot1', true);
    g.loadFromSlot('slot1');
    const loaded = g.soldiers.find(u => u.id === s.id);
    const restored = loaded.x === s.x && loaded.blast.tx === endX && g.craters.at(-1).at === s.blast.at;
    g.elapsed += .4;
    g.advanceBlast(loaded);
    const live = g.soldiers.find(u => u.id === survivor.id);
    g.advanceBlast(live);
    const landed = !loaded.blast && loaded.x === endX && loaded.state === 'dead' && Number.isFinite(loaded.deathAt) &&
      live.state === 'alive' && !live.blast && Number.isFinite(live.landedAt);
    for (let i = 0; i < 68; i++) g.explode(80 + i, 90, 8, 1, 'red');
    return { sheltered, mid, restored, landed, craters: g.craters.length };
  });
  assert.deepEqual(result, { sheltered: true, mid: true, restored: true, landed: true, craters: 65 });
});

test('烟雾逐渐变淡，边缘先恢复视线，旧弹坑可绘制且暂停重绘稳定', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    g.map.buildings = []; g.smokes = []; g.craters = [{ x: 600, y: 205, r: 15 }];
    g.spawnSmoke(700, 200, 50, 8);
    const visible = y => g.hasLineOfSight(640, y, 760, y);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 200;
    const c = canvas.getContext('2d');
    c.translate(-600, -100);
    const frame = () => {
      c.clearRect(600, 100, 200, 200);
      g.pixel.effects(c, g);
      return canvas.toDataURL();
    };
    g.render();
    const first = frame();
    const stable = frame() === first && !visible(230);
    g.updateSmokes(3);
    const drift = frame() !== first;
    g.updateSmokes(4);
    const rim = visible(230) && !visible(200);
    g.updateSmokes(1);
    return { stable, drift, rim, clear: visible(200) && !g.smokes.length };
  });
  assert.deepEqual(result, { stable: true, drift: true, rim: true, clear: true });
});

test('单文件像素版断网可开局、下令并解码全部 22 个音效', async (t) => {
  const { readFileSync } = require('node:fs');
  const { execFileSync } = require('node:child_process');
  const { join } = require('node:path');
  const root = join(__dirname, '..');
  execFileSync(process.execPath, [join(root, 'scripts/build-pixel.cjs')]);
  const html = readFileSync(join(root, 'dist/defilade-pixel.html'), 'utf8');
  const page = await mobilePage(t);
  await page.context().setOffline(true);
  const failures = [];
  page.on('requestfailed', request => failures.push(request.url().slice(0, 100)));
  await page.setContent(html);
  assert.ok(await page.isVisible('#pixel-horizon'));
  await page.tap('[data-mode="lane"]');
  await page.tap('#btn-launch');
  await page.tap('#act-advance');
  assert.deepEqual(await page.evaluate(async () => {
    const g = window.__defiladeGame;
    await g.sfx.ready;
    return [g.mode, g.getOrSelectBlueSquad().order, g.sfx.buffers.size];
  }), ['lane', 'move', 22]);
  assert.deepEqual(failures, []);
});

test('横屏简报画风切换不遮挡版本号，窄屏像素菜单无多余描边，绳救包扎与登车下车清理状态且关迷雾显示敌方血迹', async (t) => {
  const page = await mobilePage(t);
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto(url);
  for (const style of ['paper', 'pixel']) {
    await page.tap(`[data-style="${style}"]`);
    const layout = await page.evaluate(() => {
      const picker = document.getElementById('style-picker').getBoundingClientRect();
      const version = document.querySelector('.brief-version').getBoundingClientRect();
      const scroller = document.querySelector('.brief-scroll');
      const hits = ['[data-style="paper"]', '[data-style="pixel"]', '#btn-launch', '#btn-launch-text'].every(sel => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      return { noOverlap: picker.bottom <= version.top, noOverflow: scroller.scrollWidth === scroller.clientWidth, hits };
    });
    assert.deepEqual(layout, { noOverlap: true, noOverflow: true, hits: true }, style);
  }

  await page.setViewportSize({ width: 320, height: 568 });
  await page.tap('[data-mode="lane"]');
  await page.tap('#btn-launch');
  await page.tap('#btn-more');
  const soundMenu = await page.evaluate(() => {
    const btn = document.querySelector('#field-menu #btn-sound');
    const r = btn?.getBoundingClientRect();
    return { visible: !!(r && r.width > 0 && r.height > 0), shadow: btn ? getComputedStyle(btn).boxShadow : null };
  });
  assert.deepEqual(soundMenu, { visible: true, shadow: 'none' });
  await page.keyboard.press('Escape');

  const sim = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    g.soldiers = []; g.squads = [];
    g.map.buildings = []; g.map.walls = [];

    // 1. Rope rescue completion clears lead & rope timer
    const ropeSq = g.spawnSquad('blue', 'rifle', 600, 220);
    ropeSq.order = 'hold';
    const [ropeMedic, ropeWounded] = ropeSq.soldiers;
    for (const s of ropeSq.soldiers.slice(2)) s.state = 'dead';
    Object.assign(ropeMedic, { x: 600, y: 220, coverProtected: true, suppression: 0 });
    Object.assign(ropeWounded, {
      x: 621, y: 220, state: 'wounded_light', hp: 10, underFireTimer: 1, bleedTimer: 30, healProg: 0
    });
    g.tryRescueBehavior(ropeMedic, ropeSq, 0.05);
    const ropeOk = ropeWounded.state === 'alive' && ropeWounded.rescueLeadId === null &&
      ropeMedic.ropeTimer === 0 && ropeMedic.rescueTargetId === null;

    // 2. Light-wound bandage completion clears rescueLeadId
    const bandSq = g.spawnSquad('blue', 'rifle', 680, 220);
    bandSq.order = 'hold';
    const [bander, bandWounded] = bandSq.soldiers;
    for (const s of bandSq.soldiers.slice(2)) s.state = 'dead';
    Object.assign(bander, { x: 680, y: 220, coverProtected: false, suppression: 0 });
    Object.assign(bandWounded, {
      x: 695, y: 220, state: 'wounded_light', hp: 10, underFireTimer: 0, bleedTimer: 30, healProg: 0.99
    });
    g.tryRescueBehavior(bander, bandSq, 0.1);
    const bandOk = bandWounded.state === 'alive' && bandWounded.rescueLeadId === null &&
      bander.rescueTargetId === null;

    // 3. Embark clears blast state & update skips embarked blast; disembark clamps to lane corridor
    const carrier = g.spawnSquad('blue', 'ifv', 400, 62);
    const passSq = g.spawnSquad('blue', 'rifle', 405, 62);
    const ps = passSq.soldiers[0];
    ps.blast = { at: g.elapsed, x: 405, y: 62, tx: 460, ty: 120, duration: 0.5, height: 24 };
    passSq.order = 'embark';
    passSq.embarkTargetId = carrier.id;
    g.updateSquads(0.05);
    const embarkedCleared = ps.embarked && ps.blast === null;
    ps.blast = { at: g.elapsed - 0.25, x: 405, y: 62, tx: 460, ty: 120, duration: 0.5, height: 24 };
    g.paused = false;
    const preX = ps.x, preY = ps.y;
    g.update(0.05);
    const stayedWithCarrier = ps.x === preX && ps.y === preY;
    const minLaneY = g.clampWorldY(0, 50);
    g.disembarkSquad(carrier, false);
    const disembarkClamped = passSq.soldiers.every(s => s.y >= minLaneY);

    // 4. Enemy bloodTrail respects cmdViewMode + spectateNoFog
    const enemy = g.spawnSquad('red', 'rifle', 1500, 220).soldiers[0];
    enemy.state = 'wounded_critical';
    enemy.bloodTrail = [{ x: 1620, y: 220, at: g.elapsed }];
    g.isWorldPointVisibleToBlue = () => false;
    const cnv = document.createElement('canvas');
    cnv.width = cnv.height = 40;
    const ctx = cnv.getContext('2d');
    const drawTrail = (fogOff) => {
      g.cmdViewMode = 'both';
      g.spectateNoFog = fogOff;
      ctx.setTransform(1, 0, 0, 1, -1600, -200);
      ctx.clearRect(1600, 200, 40, 40);
      g.pixel.casualty(ctx, enemy, g);
      return ctx.getImageData(0, 0, 40, 40).data.some((v, i) => i % 4 === 3 && v > 0);
    };
    const hiddenWithFog = !drawTrail(false);
    const shownWithoutFog = drawTrail(true);
    return { ropeOk, bandOk, embarkedCleared, stayedWithCarrier, disembarkClamped, hiddenWithFog, shownWithoutFog };
  });
  assert.deepEqual(sim, {
    ropeOk: true,
    bandOk: true,
    embarkedCleared: true,
    stayedWithCarrier: true,
    disembarkClamped: true,
    hiddenWithFog: true,
    shownWithoutFog: true
  });
});

test('轰炸近距与重磅爆炸直接阵亡，边缘和工事保留负伤可能，伤员遭二次轰炸可阵亡且不重复扣票', async (t) => {
  const page = await battle(t, 'lane');
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.soldiers = []; g.squads = [];
    g.map.buildings = []; g.map.walls = [];
    g.tickets.blue = 120; g.tickets.red = 120;
    g.stats.losses = 0; g.stats.kills = 0;
    g.floatingTexts = [];
    const solo = (team, type, x, y) => {
      const sq = g.spawnSquad(team, type, x, y);
      for (const m of sq.soldiers.slice(1)) m.state = 'dead';
      Object.assign(sq.soldiers[0], { x, y });
      return sq.soldiers[0];
    };

    // 1. Point-blank heavy blast kills exposed blue infantry outright
    const s1 = solo('blue', 'rifle', 608, 200);
    g.explode(600, 200, 80, 200, 'red', true);
    const pointBlankOk = s1.state === 'dead' && s1.bleedTimer === 0 && Number.isFinite(s1.deathAt) &&
      g.tickets.blue === 119 && g.stats.losses === 1 &&
      g.floatingTexts.some(f => f.text === '直击阵亡');

    // 2. Unspotted enemy blast KIA under fog does NOT leak floating text
    const e1 = solo('red', 'rifle', 1500, 200);
    g.floatingTexts = [];
    g.cmdViewMode = 'off';
    g.spectateNoFog = false;
    const origSpot = g.isSoldierSpottedByTeam;
    g.isSoldierSpottedByTeam = () => false;
    g.explode(1500, 200, 80, 240, 'blue', true);
    const fogSafeOk = e1.state === 'dead' && g.stats.kills === 1 && g.floatingTexts.length === 0;
    g.isSoldierSpottedByTeam = origSpot;

    // 3. Outer rim and foxhole retain wounded_critical chance; closer blast can instant-kill
    const origRandom = Math.random;
    let outerWounded = false, fortWounded = false, closeKill = false;
    try {
      const sRim = solo('blue', 'rifle', 756, 200);
      sRim.hp = 40;
      const sFort = solo('blue', 'rifle', 920, 200);
      Object.assign(sFort, { hp: 60, coverType: 'foxhole', coverProtected: true, coverArc: Math.PI, coverAngle: 0 });
      Math.random = () => 0.99;
      g.explode(700, 200, 68, 86, 'red', true);
      g.explode(900, 200, 68, 86, 'red', true);
      outerWounded = sRim.state === 'wounded_critical';
      fortWounded = sFort.state === 'wounded_critical';

      const sClose = solo('blue', 'rifle', 1115, 200);
      sClose.hp = 40;
      Math.random = () => 0.01;
      g.explode(1100, 200, 68, 86, 'red', true);
      closeKill = sClose.state === 'dead';
    } finally {
      Math.random = origRandom;
    }

    // 4. Follow-up blast on downed wounded soldiers (no double ticket loss!)
    g.tickets.blue = 100;
    g.stats.losses = 0;
    const medic = solo('blue', 'medic', 200, 200);
    const crit = solo('blue', 'rifle', 420, 200);
    Object.assign(crit, {
      hp: 0, state: 'wounded_critical', bleedTimer: 40,
      ticketEscrowed: true, rescueLeadId: medic.id
    });
    Object.assign(medic, { rescueTargetId: crit.id, rescuerMode: 'drag' });
    g.explode(420, 200, 68, 90, 'red', true);
    const critFollowUpOk = crit.state === 'dead' && crit.ticketEscrowed === false &&
      g.tickets.blue === 100 && g.stats.losses === 1 && medic.rescueTargetId === null;

    const lightKill = solo('blue', 'rifle', 520, 200);
    Object.assign(lightKill, { hp: 0, state: 'wounded_light', bleedTimer: 35, ticketEscrowed: false });
    g.explode(520, 200, 68, 120, 'red', true);
    const lightKillOk = lightKill.state === 'dead' && g.tickets.blue === 99 && g.stats.losses === 2;

    const lightWorsen = solo('blue', 'rifle', 1340, 200);
    Object.assign(lightWorsen, { hp: 0, state: 'wounded_light', bleedTimer: 35, ticketEscrowed: false });
    try {
      Math.random = () => 0.99;
      g.explode(1300, 200, 68, 62, 'red', true);
    } finally {
      Math.random = origRandom;
    }
    const lightWorsenOk = lightWorsen.state === 'wounded_critical' && lightWorsen.ticketEscrowed === true && g.tickets.blue === 98;

    return { pointBlankOk, fogSafeOk, outerWounded, fortWounded, closeKill, critFollowUpOk, lightKillOk, lightWorsenOk };
  });
  assert.deepEqual(res, {
    pointBlankOk: true,
    fogSafeOk: true,
    outerWounded: true,
    fortWounded: true,
    closeKill: true,
    critFollowUpOk: true,
    lightKillOk: true,
    lightWorsenOk: true
  });
});

test('炮塔锁定同一目标后才开火，主炮装填期间不连发，飞行中读档只命中一次', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    g.squads = []; g.soldiers = []; g.map.buildings = [];
    const q = g.spawnSquad('blue', 'abrams', 650, 245);
    const gun = q.soldiers[0];
    const target = g.spawnSquad('red', 't90', 650, 125).soldiers[0];
    g.spawnSquad('red', 'rifle', 728, 245);
    Object.assign(gun, { fireTimer: 0, atTimer: 0, coverCheckTimer: 4, turretAngle: 0 });
    g.updateSoldier(gun, .04);
    const held = gun.slewing && q.ammo === 100 && !g.rounds.length;
    for (let i = 0; i < 30 && !g.rounds.length; i++) {
      g.elapsed += .04;
      g.updateSoldier(gun, .04);
    }
    const shot = g.rounds[0];
    const aimed = shot?.target === target.id && shot.kind === 'ap' && gun.shot.angle === gun.turretAngle &&
      Math.abs(gun.turretAngle + Math.PI / 2) < .001 && target.hp === target.maxHp;
    g.updateSoldier(gun, .03);
    const spent = q.ammo === 91 && g.rounds.length === 1;
    g.updateRounds(shot.dur * .5);
    g.saveToSlot('slot1', true);
    g.loadFromSlot('slot1');
    const resumed = g.rounds[0].t === shot.dur * .5;
    const tank = g.soldiers.find(o => o.id === target.id);
    g.updateRounds(shot.dur * .6);
    const hp = tank.hp;
    g.updateRounds(2);
    return { held, aimed, spent, resumed, once: hp < tank.maxHp && hp === tank.hp && !g.rounds.length &&
      g.squads.find(o => o.id === q.id).ammo === 91 };
  });
  assert.deepEqual(result, { held: true, aimed: true, spent: true, resumed: true, once: true });
});

test('标枪、RPG、防空导弹和机枪使用独立攻击事件，空弹与迷雾限制有效', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    g.squads = []; g.soldiers = []; g.map.buildings = []; g.tracers = [];
    const target = g.spawnSquad('red', 't62', 780, 218).soldiers[0];
    const launch = type => {
      const q = g.spawnSquad('blue', type, 636, 230);
      const s = q.soldiers[0];
      Object.assign(s, { fireTimer: 0, atTimer: 0, coverCheckTimer: 5 });
      q.ammo = 0;
      g.updateSoldier(s, .04);
      if (s.shot) throw new Error('无弹开火');
      q.ammo = 100;
      g.updateSoldier(s, .04);
      return s;
    };
    const at = launch('at'), rpg = launch('rpg'), mg = launch('mg');
    const aa = g.spawnSquad('blue', 'manpads', 685, 245).soldiers[0];
    aa.aaTimer = 0;
    g.fpvDrones = [{ id: 998, team: 'red', x: 713, y: 150, tx: 650, ty: 210 }];
    g.updateAntiAir(.01);
    const sam = g.aaMissiles.find(r => r.shooter === aa.id);
    const ok = g.rounds.length === 2 && g.rounds[0].dur > g.rounds[1].dur &&
      g.tracers.some(tr => tr.kind === 'burst' && tr.shooter === mg.id);
    g.isSoldierSpottedByTeam = () => false;
    const hidden = !g.visibleShot({ team: 'red', shooter: target.id });
    g.updateRounds(.08);
    const prior = JSON.stringify(g.rounds);
    g.render();
    g.render();
    return [at.shot.kind, rpg.shot.kind, mg.shot.kind, sam.kind, aa.shot.angle === sam.angle, ok, hidden, prior === JSON.stringify(g.rounds)];
  });
  assert.deepEqual(result, ['javelin', 'rocket', 'burst', 'sam', true, true, true, true]);
});

test('火力面板跟随当前成员，点击编号锁定与解锁不改令，横屏与窄屏都可查看', async (t) => {
  const page = await battle(t, 'lane');
  const order = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    const q = g.spawnSquad('blue', 'rifle', 700, 210);
    g.selectedSquadId = q.id;
    q.ammo = 12;
    q.soldiers[1].facing = Math.PI / 2;
    g.renderHud();
    return [q.id, q.anchorX, q.anchorY, q.order];
  });
  await page.tap('#inspect-unit');
  await page.tap('#act-reinforce');
  assert.ok(await page.isHidden('#unit-info'));
  assert.ok(await page.isVisible('.unit-card-armament'));
  await page.tap('#btn-close-sheet');
  assert.ok(await page.isVisible('#unit-info'));
  await page.tap('#unit-members button:nth-child(2)');
  assert.equal(await page.textContent('#unit-heading'), '180°');
  assert.equal(await page.textContent('#unit-ammo-value'), '12%');
  assert.equal(await page.getAttribute('#unit-controls', 'data-low'), 'yes');
  assert.match(await page.textContent('#unit-person'), /锁定/);
  for (const [width, height] of [[320, 568], [812, 375]]) {
    await page.setViewportSize({width, height});
    await page.evaluate(() => {
      const g = window.__defiladeGame;
      g.handleResize();
      g.renderHud();
    });
    await page.waitForFunction(() => {
      const area = document.querySelector('#map-stage').getBoundingClientRect();
      const info = document.querySelector('#unit-info').getBoundingClientRect();
      return info.width > 200 && info.left >= 0 && info.right <= innerWidth && info.top >= area.top && info.bottom <= area.bottom;
    });
  }
  await page.tap('#unit-members button:nth-child(2)');
  assert.match(await page.textContent('#unit-person'), /跟随/);
  const updated = await page.evaluate(() => {
    const g = window.__defiladeGame, q = g.squads.find(o => o.id === g.selectedSquadId);
    g.setMapStyle('paper');
    return [q.id, q.anchorX, q.anchorY, q.order];
  });
  assert.deepEqual(updated, order);
  assert.ok(await page.isHidden('#unit-info'));
  assert.ok(await page.isHidden('#inspect-unit'));
});

test('三个阵营的 25 个编制有独立像素图标，16 个兵种都能显示火力与角色动作', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    const cards = new Set(), types = new Set(), shots = new Set();
    for (const fac of Object.values(g.unitPanel.definitions)) {
      g.playerFactionId = fac.id;
      for (const item of fac.roster) {
        const sq = g.spawnSquad('blue', item.type, 600, 228);
        g.selectedSquadId = sq.id;
        const s = sq.soldiers[0];
        cards.add(g.pixel.icon(s.type, s.team, fac.id).toDataURL());
        types.add(s.type);
        g.renderHud();
        const text = document.getElementById('unit-compact').textContent;
        if (/undefined|NaN/.test(text) || !/火力|拦截/.test(text)) throw new Error(text);
        const c = document.createElement('canvas');
        c.width = c.height = 150;
        const ctx = c.getContext('2d');
        ctx.translate(75, 75); ctx.scale(2, 2);
        const frame = now => {
          ctx.clearRect(-38, -38, 76, 76);
          g.pixel.unit(ctx, s, 2, false, now);
          return c.toDataURL();
        };
        s.shot = { kind: Arsenal.mainKind(s), angle: 0, at: 2 };
        if (frame(2.02) !== frame(3)) shots.add(s.type);
      }
    }
    return [cards.size, types.size, shots.size];
  });
  assert.deepEqual(result, [25, 16, 16]);
});

test('窄屏像素详情按钮按 32px 紧凑显示，展开小队总览隐藏武器面板，缺省阵营与炮塔角不出现 NaN', async (t) => {
  const page = await mobilePage(t);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(url + '?style=pixel');
  await page.tap('[data-mode="lane"]');
  await page.tap('#btn-launch');

  const btnW = await page.evaluate(() => Math.round(document.getElementById('inspect-unit').getBoundingClientRect().width));
  assert.equal(btnW, 32);
  await page.tap('#inspect-unit');
  assert.ok(await page.isVisible('#unit-info'));
  const infoOverflow = await page.evaluate(() => {
    const el = document.getElementById('unit-info');
    return el.scrollWidth <= el.clientWidth + 1;
  });
  assert.equal(infoOverflow, true);
  await page.tap('#btn-roster');
  assert.ok(await page.locator('#roster-strip').evaluate(el => el.classList.contains('expanded')));
  assert.ok(await page.isHidden('#unit-info'));
  assert.ok(await page.isHidden('#unit-controls'));
  await page.tap('#btn-roster-close');
  assert.ok(await page.isVisible('#unit-info'));

  const fallbacks = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const tankSq = g.spawnSquad('blue', 'abrams', 500, 220);
    const tank = tankSq.soldiers[0];
    tank.turretAngle = undefined;
    tank.factionId = undefined;
    g.selectedSquadId = tankSq.id;
    g.renderHud();
    const tankText = document.getElementById('unit-compact').textContent + document.getElementById('unit-info').textContent;
    const tankHeading = document.getElementById('unit-heading').textContent;

    const aaSq = g.spawnSquad('blue', 'manpads', 540, 220);
    const aa = aaSq.soldiers[0];
    aa.factionId = undefined;
    g.selectedSquadId = aaSq.id;
    g.renderHud();
    const aaText = document.getElementById('unit-compact').textContent;
    const aaGun = document.getElementById('unit-gun').textContent;

    return {
      tankClean: !/NaN|undefined/.test(tankText) && /^\d{3}°$/.test(tankHeading),
      aaClean: !/NaN|undefined/.test(aaText) && aaGun === '毒刺防空弹'
    };
  });
  assert.deepEqual(fallbacks, { tankClean: true, aaClean: true });
});

test('弹道命中率随距离/移动/压制/士气衰减，未命中产生偏斜曳光、近失压制与火箭散布', async (t) => {
  const page = await battle(t, 'lane');
  const result = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.squads = []; g.soldiers = []; g.map.buildings = []; g.map.walls = []; g.tracers = []; g.rounds = [];
    const bSq = g.spawnSquad('blue', 'rifle', 600, 220);
    const shooter = bSq.soldiers[0];
    bSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
    const rCloseSq = g.spawnSquad('red', 'rifle', 645, 220);
    const rFarSq = g.spawnSquad('red', 'rifle', 775, 220);
    const closeFoe = rCloseSq.soldiers[0];
    const farFoe = rFarSq.soldiers[0];
    rCloseSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
    rFarSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });

    Object.assign(shooter, { stationaryTime: 1.0, suppression: 0, morale: 100 });
    const accClose = g.getShotAccuracy(shooter, closeFoe, false, false);
    const accFar = g.getShotAccuracy(shooter, farFoe, false, false);
    const accMoving = g.getShotAccuracy(shooter, closeFoe, false, true);
    shooter.suppression = 80;
    const accSup = g.getShotAccuracy(shooter, closeFoe, false, false);
    shooter.suppression = 0; shooter.morale = 25;
    const accPanic = g.getShotAccuracy(shooter, closeFoe, false, false);

    // Deterministic miss via Math.random stub
    const origRand = Math.random;
    Math.random = () => 0.99;
    try {
      closeFoe.state = 'dead';
      farFoe.state = 'dead';
      const tSq = g.spawnSquad('red', 'rifle', 740, 220);
      const target = tSq.soldiers[0];
      tSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
      Object.assign(shooter, { morale: 25, suppression: 0, fireTimer: 0, coverCheckTimer: 5 });
      const prevHp = target.hp, prevSup = target.suppression, prevMor = target.morale;
      g.updateSoldier(shooter, 0.04);
      const missTracer = g.tracers.find(tr => tr.shooter === shooter.id && tr.miss === true);
      const nearMissOk = !!missTracer && target.hp === prevHp && target.suppression > prevSup && target.morale < prevMor;

      // RPG miss scatter & near-miss shock on arrival
      const rpg = g.spawnSquad('blue', 'rpg', 620, 220).soldiers[0];
      const tank = g.spawnSquad('red', 't90', 760, 220).soldiers[0];
      const tankHp0 = tank.hp;
      g.launchRound(rpg, tank, true, 0, false, 28, 0.05);
      const round = g.rounds[0];
      const scattered = round && round.hit === false && round.miss === true && Math.hypot(round.tx - tank.x, round.ty - tank.y) >= 18;
      g.updateRounds(round.dur + 0.05);
      const rpgNoDirect = tank.hp === tankHp0;
      return {
        orderOk: accClose > accFar && accClose > accMoving && accClose > accSup && accPanic <= 0.24,
        dmgDecay: g.getRangeDamageMult(shooter, 45, 185, false) > g.getRangeDamageMult(shooter, 175, 185, false),
        nearMissOk,
        scattered,
        rpgNoDirect
      };
    } finally {
      Math.random = origRand;
    }
  });
  assert.deepEqual(result, { orderOk: true, dmgDecay: true, nearMissOk: true, scattered: true, rpgNoDirect: true });
});

test('目击伤亡拉低士气，恐慌触发拒前/盲射与面板展示，溃逃屏蔽指令并支持掩护撤救重整与存读档', async (t) => {
  const page = await battle(t, 'lane');
  await page.evaluate(() => {
    window.__defiladeGame.setMapStyle('pixel');
  });
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.squads = []; g.soldiers = []; g.map.buildings = [];
    const sq = g.spawnSquad('blue', 'rifle', 600, 220);
    const victim = sq.soldiers[0];
    const witness = sq.soldiers[1];
    sq.soldiers.slice(2).forEach(s => { s.state = 'dead'; });
    const m0 = witness.morale;
    g.applyDamage(victim, 999, 0, true, 700, 220, false, null, { prox: 1, force: 120 });
    const mAfter = witness.morale;

    // Panic inspector readout
    witness.morale = 25;
    sq.morale = 25;
    g.selectedSquadId = sq.id;
    g.renderHud();
    return { witnessDropped: mAfter < m0, victimDead: victim.state === 'dead' || victim.state.startsWith('wounded') };
  });
  assert.deepEqual(res, { witnessDropped: true, victimDead: true });

  await page.tap('#inspect-unit');
  assert.match(await page.textContent('#unit-health'), /HP \d+\/\d+ · 士气 25%/);
  assert.match(await page.textContent('#unit-kit'), /命中 \d+% · 恐慌/);
  assert.equal(await page.getAttribute('#unit-controls', 'data-morale'), 'panicked');

  const routCheck = await page.evaluate(() => {
    const g = window.__defiladeGame;
    const sq = g.squads.find(s => s.id === g.selectedSquadId);
    const alive = g.getAliveSoldiers(sq);
    alive.forEach(s => { s.morale = 10; });
    g.updateSquads(0.1);
    const routed = !!sq.routed && sq.aiStateText === '溃逃';

    // Tap command blocked while routed
    const anchorBefore = [sq.anchorX, sq.anchorY];
    g.handleCommandTap(900, 220, true);
    const blocked = sq.anchorX === anchorBefore[0] && sq.anchorY === anchorBefore[1];

    // Save/load preserves routed & morale
    g.saveToSlot('slot1', true);
    g.loadFromSlot('slot1');
    const loaded = g.squads.find(s => s.id === sq.id);
    const savedOk = !!loaded.routed && loaded.morale <= 15;

    // Retreat rescue boosts morale & halves routTimer (second call rallies above threshold)
    const tBefore = loaded.routTimer;
    g.orderRetreatRescue('blue', loaded, false);
    const boosted = loaded.soldiers.find(s => s.state === 'alive').morale > 20 && loaded.routTimer < tBefore;
    g.orderRetreatRescue('blue', loaded, false);
    const rallied = !loaded.routed;

    return { routed, blocked, savedOk, boosted, rallied };
  });
  assert.deepEqual(routCheck, { routed: true, blocked: true, savedOk: true, boosted: true, rallied: true });
});

test('普通步兵小队无需医疗兵即可自主包扎轻伤与拖离重伤至最近安全堡垒或撤离点', async (t) => {
  const page = await battle(t, 'lane');
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.squads = []; g.soldiers = []; g.map.buildings = [];
    const sq = g.spawnSquad('blue', 'rifle', 680, 220);
    const buddy = sq.soldiers[0];
    const lightW = sq.soldiers[1];
    sq.soldiers.slice(2).forEach(s => { s.state = 'dead'; });
    Object.assign(buddy, { x: 680, y: 220, morale: 70, suppression: 0, underFireTimer: 0 });
    Object.assign(lightW, { x: 696, y: 220, state: 'wounded_light', bleedTimer: 40, healProg: 0, underFireTimer: 0, morale: 60 });

    // Light wound buddy bandage with zero medics
    for (let i = 0; i < 60 && lightW.state === 'wounded_light'; i++) {
      g.elapsed += 0.1;
      g.tryRescueBehavior(buddy, sq, 0.1);
    }
    const bandagedOk = lightW.state === 'alive' && lightW.morale > 60 && buddy.morale > 70;

    // Critical wound drag to intact friendly bunker closer than HQ
    g.map.buildings.push({
      id: 9001, x: 560, y: 204, w: 38, h: 32, hp: 220, maxHp: 220,
      kind: 'bunker_field', owner: 'blue', label: '前哨地堡', state: 'intact', occupants: []
    });
    const dest = g.findSafeRescueDest('blue', 680, 220);
    const critW = sq.soldiers[2];
    Object.assign(critW, { x: 685, y: 220, state: 'wounded_critical', bleedTimer: 45, underFireTimer: 0, morale: 50, ticketEscrowed: true });
    Object.assign(buddy, { x: 675, y: 220, morale: 70, suppression: 0, rescueTargetId: null, rescuerMode: null });
    for (let i = 0; i < 120 && critW.state === 'wounded_critical'; i++) {
      g.elapsed += 0.1;
      g.tryRescueBehavior(buddy, sq, 0.1);
    }
    return {
      bandagedOk,
      pickedBunker: dest.isBunker === true && dest.label === '前哨地堡',
      evacOk: critW.state === 'alive' && critW.morale > 50 && Math.hypot(critW.x - dest.x, critW.y - dest.y) <= 65
    };
  });
  assert.deepEqual(res, { bandagedOk: true, pickedBunker: true, evacOk: true });
});

test('载具冲撞敌我步兵与载具均结算伤害，友军下车豁免保护且产生士气惩罚与统计', async (t) => {
  const page = await battle(t, 'lane');
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.squads = []; g.soldiers = []; g.map.buildings = []; g.map.walls = []; g.supplyTrucks = [];
    const tankSq = g.spawnSquad('blue', 'abrams', 600, 220);
    const tank = tankSq.soldiers[0];
    tank.facing = 0;

    // 1. Enemy infantry ramming
    const enemySq = g.spawnSquad('red', 'rifle', 625, 220);
    const enemySol = enemySq.soldiers[0];
    enemySq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
    Object.assign(enemySol, { x: 618, y: 220, hp: 100 });
    g.resolveVehicleRam(tank, tankSq, 595, 220, 24, 0, 0.4);
    const enemyRammed = enemySol.hp < 100 && g.stats.ramHits >= 1;

    // 2. Friendly infantry ramming (friendly fire + morale penalty)
    const allySq = g.spawnSquad('blue', 'rifle', 640, 220);
    const allySol = allySq.soldiers[0];
    allySq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
    Object.assign(allySol, { x: 618, y: 220, hp: 100, morale: 90, ramCd: 0, disembarkSafeUntil: 0 });
    const ffBefore = g.stats.friendlyFireHits || 0;
    const tankMor0 = tank.morale;
    g.resolveVehicleRam(tank, tankSq, 595, 220, 24, 0, 0.4);
    const allyRammed = allySol.hp < 100 && allySol.morale < 90 && tank.morale < tankMor0 && (g.stats.friendlyFireHits || 0) > ffBefore;

    // 3. Disembark grace immunity protects just-unloaded passengers
    Object.assign(allySol, { x: 618, y: 220, hp: 100, ramCd: 0, disembarkSafeUntil: g.elapsed + 1.8 });
    g.resolveVehicleRam(tank, tankSq, 595, 220, 24, 0, 0.4);
    const graceSafe = allySol.hp === 100;

    // 4. Vehicle-vs-Vehicle collision (friendly)
    const ifvSq = g.spawnSquad('blue', 'ifv', 625, 220);
    const ifv = ifvSq.soldiers[0];
    const tHp0 = tank.hp, iHp0 = ifv.hp;
    tank.ramVehCd = 0; ifv.ramVehCd = 0;
    tank.x = 605; tank.y = 220; ifv.x = 626; ifv.y = 220;
    g.resolveVehicleRam(tank, tankSq, 590, 220, 15, 0, 0.25);
    const vehCollided = tank.hp < tHp0 && ifv.hp < iHp0;

    // 5. Friendly supply truck collision
    const tr = { id: 888, team: 'blue', x: 620, y: 220, hp: 70, maxHp: 70, ramCd: 0 };
    g.supplyTrucks.push(tr);
    g.resolveVehicleRam(tank, tankSq, 600, 220, 15, 0, 0.25);
    const truckHit = tr.hp < 70;

    return { enemyRammed, allyRammed, graceSafe, vehCollided, truckHit };
  });
  assert.deepEqual(res, { enemyRammed: true, allyRammed: true, graceSafe: true, vehCollided: true, truckHit: true });
});

test('射击友伤拦截枪线与偏斜流弹，标枪攻顶越顶不误伤，友军误杀扣士气且不计入敌军击杀', async (t) => {
  const page = await battle(t, 'lane');
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.squads = []; g.soldiers = []; g.map.buildings = []; g.map.walls = []; g.tracers = []; g.rounds = [];
    const sSq = g.spawnSquad('blue', 'rifle', 600, 220);
    const shooter = sSq.soldiers[0];
    sSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
    Object.assign(shooter, { x: 600, y: 220, fireTimer: 0, coverCheckTimer: 5, morale: 90, suppression: 0 });

    const aSq = g.spawnSquad('blue', 'rifle', 660, 220);
    const ally = aSq.soldiers[0];
    aSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
    Object.assign(ally, { x: 660, y: 220, hp: 100, morale: 90, suppression: 0 });

    const eSq = g.spawnSquad('red', 'rifle', 730, 220);
    const foe = eSq.soldiers[0];
    eSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
    Object.assign(foe, { x: 730, y: 220, hp: 100 });

    // 1. Small-arms crossfire intercepts ally with friendlyFire tracer (prob forced via Math.random)
    const origRand = Math.random;
    let smallArmsFf = false, javSafe = false, rpgRoundFf = false, killAccountingOk = false;
    try {
      Math.random = () => 0.1;
      g.updateSoldier(shooter, 0.04);
      const ffTr = g.tracers.find(tr => tr.friendlyFire === true && tr.shooter === shooter.id);
      smallArmsFf = !!ffTr && ally.hp < 100 && foe.hp === 100 && (g.stats.friendlyFireHits || 0) >= 1 && shooter.morale < 90;

      // 2. Javelin top-attack passes overhead without hitting intervening friendly
      const atSq = g.spawnSquad('blue', 'at', 600, 220);
      const at = atSq.soldiers[0];
      atSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
      Object.assign(at, { x: 600, y: 220 });
      const tankSq = g.spawnSquad('red', 't90', 740, 220);
      const tank = tankSq.soldiers[0];
      g.rounds = [];
      g.launchRound(at, tank, true, 0, false, 28, 1.0);
      javSafe = g.rounds.length === 1 && !g.rounds[0].friendlyFire && g.rounds[0].target === tank.id;

      // 3. Direct RPG round hits intervening friendly and routes damage with friendlyFire flag
      const rpgSq = g.spawnSquad('blue', 'rpg', 600, 220);
      const rpg = rpgSq.soldiers[0];
      rpgSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
      Object.assign(rpg, { x: 600, y: 220 });
      g.rounds = [];
      const allyHp0 = ally.hp;
      g.launchRound(rpg, tank, true, 0, false, 28, 1.0);
      const rFf = g.rounds[0];
      rpgRoundFf = !!rFf && rFf.friendlyFire === true && rFf.target === ally.id;
      if (rFf) {
        g.updateRounds(rFf.dur + 0.05);
        rpgRoundFf = rpgRoundFf && ally.hp < allyHp0;
      }

      // 4. Friendly kill increments friendlyFireKills, NOT enemy stats.kills, and penalizes shooter morale
      const kills0 = g.stats.kills || 0;
      const ffKills0 = g.stats.friendlyFireKills || 0;
      const sMorBefore = shooter.morale;
      const doomSq = g.spawnSquad('blue', 'rifle', 680, 220);
      const doom = doomSq.soldiers[0];
      doomSq.soldiers.slice(1).forEach(s => { s.state = 'dead'; });
      Math.random = () => 0.99; // force instant dead instead of wounded_light
      g.applyDamage(doom, 999, 0, false, shooter.x, shooter.y, false, shooter, { friendlyFire: true, kind: 'shoot' });
      killAccountingOk = doom.state === 'dead' &&
        g.stats.kills === kills0 &&
        g.stats.friendlyFireKills === ffKills0 + 1 &&
        shooter.morale < sMorBefore;
    } finally {
      Math.random = origRand;
    }
    return { smallArmsFf, javSafe, rpgRoundFf, killAccountingOk };
  });
  assert.deepEqual(res, { smallArmsFf: true, javSafe: true, rpgRoundFf: true, killAccountingOk: true });
});

test('掩体站位固定不随机抖动，粘性加分防横跳，友方坦克移动掩体避开碾压圈与炮口', async (t) => {
  const page = await battle(t, 'lane');
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.squads = []; g.soldiers = []; g.map.buildings = []; g.map.walls = []; g.foxholes = []; g.craters = []; g.map.trees = [];

    // 1. Deterministic foxhole slot (zero jitter across repeated calls)
    const sq = g.spawnSquad('blue', 'rifle', 600, 220);
    const s = sq.soldiers[0];
    sq.soldiers.slice(1).forEach(o => { o.state = 'dead'; });
    g.foxholes.push({ id: 7001, team: 'blue', owner: 'blue', x: 605, y: 220, facing: 0, reinforced: false, hp: 160, maxHp: 160 });
    const c1 = g.evaluateBestCover(s, sq);
    const c2 = g.evaluateBestCover(s, sq);
    const deterministic = !!c1 && !!c2 && c1.x === c2.x && c1.y === c2.y && c1.key === c2.key;

    // 2. Hysteresis keeps soldier on current crater/foxhole over slightly closer rival
    g.foxholes.push({ id: 7002, team: 'blue', owner: 'blue', x: 597, y: 220, facing: 0, reinforced: false, hp: 160, maxHp: 160 });
    s.coverKey = c1.key;
    const sticky = g.evaluateBestCover(s, sq);
    const stayedPut = !!sticky && sticky.key === c1.key;

    // 3. Friendly tank mobile cover stays outside ramming radius (26px) & off muzzle ray
    g.foxholes = [];
    s.coverKey = null;
    const tankSq = g.spawnSquad('blue', 'abrams', 640, 220);
    const tank = tankSq.soldiers[0];
    tank.facing = 0; tank.turretAngle = 0;
    g.spawnSquad('red', 'rifle', 840, 220);
    const tc = g.evaluateBestCover(s, sq);
    const dTank = tc ? Math.hypot(tc.x - tank.x, tc.y - tank.y) : 0;
    const rearOk = !!tc && tc.type === 'vehicle' && dTank >= (tank.spec.radius + 14) && tc.x < tank.x;

    // 4. Unsafe cover spot inside tank muzzle ray is rejected
    const muzzleUnsafe = !g.isCoverSpotSafe(s, tank.x + 50, tank.y);

    return { deterministic, stayedPut, rearOk, muzzleUnsafe };
  });
  assert.deepEqual(res, { deterministic: true, stayedPut: true, rearOk: true, muzzleUnsafe: true });
});

test('交火区掩体内的步兵先观察确认安全，遭直射压制暂缓摸进，火力间隙后慢速摸进', async (t) => {
  const page = await battle(t, 'lane');
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.squads = []; g.soldiers = []; g.map.buildings = []; g.map.walls = []; g.foxholes = []; g.craters = []; g.map.trees = [];

    const sq = g.spawnSquad('blue', 'rifle', 600, 220);
    sq.order = 'move';
    sq.anchorX = 680; sq.anchorY = 220;
    const s = sq.soldiers[0];
    sq.soldiers.slice(1).forEach(o => { o.state = 'dead'; });
    Object.assign(s, {
      x: 600, y: 220, coverType: 'foxhole', coverKey: 'foxhole:1', coverProtected: true,
      coverAngle: 0, coverArc: 1.4, coverX: 680, coverY: 220, coverCheckTimer: 5,
      cautionPhase: 'calm', cautionTimer: 0, underFireTimer: 1.2, suppression: 20, morale: 90,
      fireTimer: 5, atTimer: 5
    });
    const rSq = g.spawnSquad('red', 'rifle', 780, 220);
    rSq.soldiers.slice(1).forEach(o => { o.state = 'dead'; });

    // Step 1: enters observe and holds position
    g.updateSoldier(s, 0.05);
    const observed = s.cautionPhase === 'observe' && s.x === 600;

    // Step 2: after observe timer ends while still under fire, refuses to advance ("暂缓摸进")
    s.cautionTimer = 0.01;
    s.underFireTimer = 1.2;
    g.updateSoldier(s, 0.05);
    const heldBack = s.cautionPhase === 'observe' && s.x === 600 && s.thought === '暂缓摸进';

    // Step 3: once fire lulls, enters creep and moves slower than full speed (0.72x)
    s.cautionTimer = 0.01;
    s.underFireTimer = 0.1;
    const xBefore = s.x;
    g.updateSoldier(s, 0.2);
    const dx = s.x - xBefore;
    const maxFull = s.spec.speed * 0.2;
    const crept = s.cautionPhase === 'creep' && dx > 0 && dx <= maxFull * 0.78;

    return { observed, heldBack, crept };
  });
  assert.deepEqual(res, { observed: true, heldBack: true, crept: true });
});

test('贴坦掩体避开友军他车射界与房屋，当前掩体落入敌雷立即打破驻留，贴坦随行不冻结', async (t) => {
  const page = await battle(t, 'lane');
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.squads = []; g.soldiers = []; g.map.buildings = []; g.map.walls = []; g.foxholes = []; g.craters = []; g.map.trees = []; g.grenades = []; g.artillery = [];

    const sq = g.spawnSquad('blue', 'rifle', 600, 220);
    const s = sq.soldiers[0];
    sq.soldiers.slice(1).forEach(o => { o.state = 'dead'; });
    s.slot = 0;

    // 1. Multi-tank safety: Tank B's muzzle ray covers Tank A's default lower-rear flank (slot 0 -> side +1)
    const tankASq = g.spawnSquad('blue', 'abrams', 640, 220);
    const tankA = tankASq.soldiers[0];
    tankA.facing = 0; tankA.turretAngle = 0;
    const tankBSq = g.spawnSquad('blue', 'abrams', 575, 240);
    const tankB = tankBSq.soldiers[0];
    tankB.facing = 0; tankB.turretAngle = 0;
    g.spawnSquad('red', 'rifle', 840, 220);
    const multiTank = g.evaluateBestCover(s, sq);
    const avoidedOtherTank = !!multiTank && multiTank.type === 'vehicle' &&
      g.isCoverSpotSafe(s, multiTank.x, multiTank.y, tankA.id) &&
      multiTank.y < tankA.y;

    // 2. Solid building covering upper-rear flank rejects both blocked sides instead of clipping inside house
    g.map.buildings.push({ id: 9101, x: 590, y: 185, w: 36, h: 32, hp: 200, maxHp: 200, kind: 'house', state: 'intact', occupants: [] });
    const blockedByHouse = g.evaluateBestCover(s, sq);
    const noHouseClip = !blockedByHouse || !(blockedByHouse.x >= 586 && blockedByHouse.x <= 630 && blockedByHouse.y >= 181 && blockedByHouse.y <= 221);

    // 3. Active enemy grenade breaks coverHoldUntil dwell lock and switches to safe foxhole
    g.map.buildings = [];
    g.squads = [sq]; g.soldiers = [s];
    g.foxholes.push(
      { id: 8101, team: 'blue', owner: 'blue', x: 600, y: 220, facing: 0, reinforced: false, hp: 160, maxHp: 160 },
      { id: 8102, team: 'blue', owner: 'blue', x: 690, y: 220, facing: 0, reinforced: false, hp: 160, maxHp: 160 }
    );
    Object.assign(s, {
      x: 600, y: 220, coverKey: 'foxhole:8101', coverType: 'foxhole', coverX: 600, coverY: 220,
      coverProtected: true, coverAngle: 0, coverArc: 1.4, coverScore: 92,
      coverHoldUntil: g.elapsed + 12, coverCheckTimer: 0, fireTimer: 5, atTimer: 5
    });
    g.grenades.push({ team: 'red', tx: 602, ty: 220, t: 1.5 });
    g.updateSoldier(s, 0.05);
    const brokeDwell = s.coverKey === 'foxhole:8102';

    // 4. Soldier already escorting a moving friendly tank smoothly paces instead of freezing in observe
    g.grenades = [];
    g.foxholes = [];
    const escTankSq = g.spawnSquad('blue', 'abrams', 655, 220);
    const escTank = escTankSq.soldiers[0];
    escTank.facing = 0; escTank.turretAngle = 0;
    const rSq = g.spawnSquad('red', 'rifle', 860, 220);
    rSq.soldiers.slice(1).forEach(o => { o.state = 'dead'; });
    Object.assign(s, {
      x: 600, y: 220, coverKey: `vehicle:${escTank.id}`, coverType: 'vehicle', coverProtected: true,
      coverX: 635, coverY: 235, coverAngle: 0, coverArc: 1.25, coverCheckTimer: 5,
      cautionPhase: 'calm', cautionTimer: 0, underFireTimer: 0.4, fireTimer: 5, atTimer: 5
    });
    const x0 = s.x;
    g.updateSoldier(s, 0.2);
    const pacedTank = s.cautionPhase === 'creep' && s.x > x0 && s.thought === '贴坦随行';

    return { avoidedOtherTank, noHouseClip, brokeDwell, pacedTank };
  });
  assert.deepEqual(res, { avoidedOtherTank: true, noHouseClip: true, brokeDwell: true, pacedTank: true });
});

test('摸进途中遇新落敌雷立即熔断暂缓，状态栏与单兵详情透传贴坦/暂缓，结算展示误伤与冲撞', async (t) => {
  const page = await battle(t, 'lane');
  const res = await page.evaluate(() => {
    const g = window.__defiladeGame;
    g.setMapStyle('pixel');
    g.squads = []; g.soldiers = []; g.map.buildings = []; g.map.walls = []; g.foxholes = []; g.craters = []; g.map.trees = []; g.grenades = []; g.artillery = [];

    const sq = g.spawnSquad('blue', 'rifle', 600, 220);
    sq.order = 'move';
    sq.anchorX = 680; sq.anchorY = 220;
    const s = sq.soldiers[0];
    sq.soldiers.slice(1).forEach(o => { o.state = 'dead'; });
    const rSq = g.spawnSquad('red', 'rifle', 860, 220);
    rSq.soldiers.slice(1).forEach(o => { o.state = 'dead'; });

    // 1. Mid-creep enemy grenade aborts back to observe ("暂缓摸进")
    Object.assign(s, {
      x: 600, y: 220, coverKey: 'foxhole:1', coverType: 'foxhole', coverProtected: true,
      coverX: 680, coverY: 220, coverAngle: 0, coverArc: 1.4, coverCheckTimer: 5,
      cautionPhase: 'creep', cautionTimer: 0, underFireTimer: 0.2, fireTimer: 5, atTimer: 5
    });
    g.grenades.push({ team: 'red', tx: 660, ty: 220, t: 1.5 });
    g.updateSoldier(s, 0.05);
    const creepAborted = s.cautionPhase === 'observe' && s.cautionHold === true && s.thought === '暂缓摸进' && s.x === 600;

    // 2. updateSquads surfaces '暂缓' and '贴坦'
    sq.order = 'hold';
    g.updateSquads(0.05);
    const aiHoldText = sq.aiStateText === '暂缓';
    s.cautionPhase = 'calm'; s.cautionHold = false;
    s.coverType = 'vehicle'; s.coverProtected = true;
    g.updateSquads(0.05);
    const aiTankText = sq.aiStateText === '贴坦';

    // 3. Arsenal unit panel displays '贴坦' and cover label '掩体 坦克掩体'
    g.selectedSquadId = sq.id;
    g.unitPanel.update(sq);
    g.unitPanel.toggle(true);
    g.unitPanel.update(sq);
    const panelState = document.getElementById('unit-state').textContent;
    const panelKit = document.getElementById('unit-kit').textContent;
    const panelOk = panelState === '贴坦' && panelKit.includes('掩体 坦克掩体');

    // 4. finishGame shows friendlyFireHits/Kills and ramHits
    g.stats.friendlyFireHits = 2;
    g.stats.friendlyFireKills = 1;
    g.stats.ramHits = 3;
    g.finishGame(true, '测试胜利');
    const statsHtml = document.getElementById('result-stats').textContent;
    const resultOk = statsHtml.includes('误伤 (击中/阵亡)') && statsHtml.includes('2/1') && statsHtml.includes('载具冲撞') && statsHtml.includes('3');

    return { creepAborted, aiHoldText, aiTankText, panelOk, resultOk };
  });
  assert.deepEqual(res, { creepAborted: true, aiHoldText: true, aiTankText: true, panelOk: true, resultOk: true });
});
