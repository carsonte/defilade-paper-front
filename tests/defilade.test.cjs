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

async function battle(t, mode = 'frontlines') {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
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
