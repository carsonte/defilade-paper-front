// Original pixel art. All scenery uses an isolated random stream, never the simulation's RNG.
(() => {
  'use strict';

  const ink = '#19233a', sun = '#ffcb56';
  const uniforms = {
    blue: { k: ink, a: '#25477c', b: '#367ec2', c: '#6ed5fc', d: '#c9f8ff' },
    red: { k: '#371e31', a: '#873444', b: '#d04a40', c: '#ff9060', d: '#ffdb99' },
    olive: { k: '#151d2e', a: '#34424a', b: '#637456', c: '#9daa68', d: '#ffdc83' }
  };
  const material = { o: '#131c2c', s: '#3c4754', l: '#7f8e8a', w: '#fff3c1', m: '#ff6346', f: '#fcbd75', h: '#b66948', y: sun };

  function randomStream(key) {
    let n = 7219;
    for (const ch of String(key)) n = (Math.imul(31, n) + ch.charCodeAt(0)) >>> 0;
    return () => {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      return n / 4294967296;
    };
  }

  function surface(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  function box(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function oval(c, x, y, rx, ry, color) {
    ry = Math.max(1, Math.round(ry));
    for (let j = -ry; j <= ry; j++) {
      const half = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.25)) ** 2));
      box(c, x - half, y + j, 2 * half + 1, 1, color);
    }
  }

  // Integer step lines keep diagonals as sharp as the sprite atlas.
  function line(c, x, y, endX, endY, width, color) {
    const dx = endX - x, dy = endY - y;
    const count = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    const offset = Math.floor(width / 2);
    for (let i = 0; i <= count; i++) {
      box(c, x + dx * i / count - offset, y + dy * i / count - offset, width, width, color);
    }
  }

  function bitmap(rows, palette) {
    const c = surface(Math.max(...rows.map(r => r.length)), rows.length);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (palette[row[x]]) box(c, x, y, 1, 1, palette[row[x]]);
      }
    });
    return c.canvas;
  }

  function stamp(c, img, x, y, scale = 1, flip = false) {
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.scale(flip ? -scale : scale, scale);
    c.drawImage(img, -Math.floor(img.width / 2), -img.height);
    c.restore();
  }

  const pine = bitmap([
    '.......k.......','......khk......','......klk......','.....khlgk.....',
    '....kllggak....','...khllgaakk...','.....klggk.....','....khlggak....',
    '...khllggaak...','..kllgggaaaak..','.klggggaaaakkk.',
    '....klgggak....','...khllggaak...','..khllgggaaak..',
    '.khllggggaaaak.','kllggggaaaaaaak','kkgggaakakakkkk',
    '...kkkktbkk....','......ktbk.....','......kkkk.....'
  ], { k: '#203c38', a: '#285647', g: '#367659', l: '#58a05b', h: '#a1ca64', t: '#a37543', b: '#694138' });
  const oak = bitmap([
    '.....kkkkk.....','...kkhlllgkk...','..khhllggglgk..',
    '.khlhlggglllgk.','khlggggghllggak','klgggalgggggaak',
    'kglhlgaggglggak','kllggggalllgaak','kgggggaaagggaak',
    '.kggaaggggaakk.','..kkgaaaaakk...','....kkktbkk....',
    '.....ktbbk.....','......ktbk.....','.....kttbbk....'
  ], { k: '#263e38', a: '#396345', g: '#579350', l: '#8db94d', h: '#c7d864', t: '#ad7047', b: '#704039' });
  const jet = bitmap([
    '....kk.......','.....kk......','k....kkk.....','kkk..kkkkkk..',
    '.kkkkkkkkkkkk','kkkkkkkkkkk..','k...kkkk.....','...kkk.......','..kk.........'
  ], { k: ink });
  const sprites = new Map();
  function cached(key, draw, w, h) {
    if (!sprites.has(key)) {
      const c = surface(w, h);
      draw(c);
      sprites.set(key, c.canvas);
    }
    return sprites.get(key);
  }

  function soldier(team, type, step = 0, prone = false) {
    return cached('inf:' + [team, type, step, prone].join(':'), c => {
      const p = { ...material, ...uniforms[team] };
      const helmet = type === 'medic' ? [
        '..kkkkk...', '.kwwmwwk..', '.kwmmmwk..', 'kwwwmwwwk.'
      ] : [
        '..kkkkk...', '.kddccbk..', '.kccbbbak.', 'kbbbbbbcck'
      ];
      const body = bitmap([...helmet,
        'kkaaakkkkk', '.khffkfk..', '.kahfffk..', 'kkbbkkk...',
        'klkccbak..', 'kskbbafk..', 'kkkabakk..', '.kkkkkk...'
      ], p);
      c.drawImage(body, 0, 0);
      if (type === 'recon') {
        box(c, 0, 3, 1, 7, p.k);
        box(c, 3, 5, 5, 2, p.k);
        box(c, 5, 5, 3, 1, '#59ffd5');
      }
      if (type === 'guerrilla') box(c, 2, 5, 4, 2, p.a);
      if (['engineer', 'sapper'].includes(type)) box(c, 1, 2, 6, 1, p.y);
      const launcher = ['rpg', 'at', 'manpads'].includes(type);
      const gun = type === 'mg' ? 11 : 9;
      box(c, 5, 7, gun, 2, p.o);
      box(c, 7, 9, 2, 1, p.o);
      box(c, 6, 7, 5, 1, p.l);
      box(c, 5, 8, 2, 1, p.f);
      if (type === 'mg') {
        box(c, 7, 8, 3, 3, p.k);
        box(c, 13, 9, 1, 3, p.k);
      }
      if (launcher) {
        box(c, 2, 6, 12, 3, p.k);
        box(c, 2, 6, 11, 1, '#b2c37b');
        box(c, 12, 6, 2, 2, p.y);
      }
      if (prone) {
        box(c, 0, 10, 7, 2, p.k);
      } else {
        box(c, 2 - step, 12, 2, 2, p.o);
        box(c, 5 + step, 12, 3, 2, p.o);
        box(c, 2 - step, 11, 2, 1, p.a);
      }
    }, 16, 14);
  }

  // Side elevation for the title illustration and mode vignettes.
  function tankProfile(team) {
    return cached('profile:' + team, c => {
      const p = { ...uniforms[team], ...material };
      box(c, 8, 1, 1, 11, p.k);
      box(c, 15, 3, 7, 3, p.k);
      box(c, 16, 3, 5, 1, p.d);
      box(c, 10, 5, 15, 6, p.k);
      box(c, 7, 7, 21, 4, p.k);
      box(c, 11, 6, 13, 4, p.b);
      box(c, 11, 5, 12, 1, p.c);
      box(c, 9, 7, 6, 2, p.a);
      box(c, 17, 7, 3, 2, p.d);
      box(c, 24, 7, 16, 2, p.k);
      box(c, 26, 7, 11, 1, p.l);
      box(c, 37, 6, 4, 3, p.k);
      box(c, 37, 6, 4, 1, p.c);
      box(c, 2, 11, 29, 8, p.k);
      box(c, 0, 13, 34, 4, p.k);
      box(c, 3, 11, 26, 1, p.d);
      box(c, 2, 12, 29, 3, p.b);
      box(c, 3, 14, 28, 1, p.a);
      for (let i = 0; i < 4; i++) {
        box(c, 5 + i * 6, 12, 1, 3, p.a);
        box(c, 6 + i * 6, 12, 4, 1, p.c);
      }
      box(c, 29, 13, 3, 1, p.y);
      box(c, 4, 19, 25, 1, p.k);
      for (let i = 0; i < 7; i++) {
        box(c, 4 + i * 4, 16, 3, 2, p.s);
        box(c, 5 + i * 4, 16, 1, 1, p.l);
        box(c, 5 + i * 4, 18, 1, 1, p.s);
      }
    }, 41, 20);
  }

  function flag(c, x, y, team, height = 17, frame = 0) {
    const p = uniforms[team] || { c: '#ffdf63', a: '#a15b2b', b: '#ed9426' };
    box(c, x, y - height, 2, height, ink);
    box(c, x, y - height, 1, height, '#e8dfaa');
    box(c, x - 1, y - height, 3, 2, ink);
    for (let i = 0; i < 10; i++) {
      const top = y - height + 2 + Math.round(Math.sin(i * 0.6 + frame) * 0.8);
      box(c, x + 2 + i, top, 1, 7, p.a);
      box(c, x + 2 + i, top, 1, 5, p.b);
      box(c, x + 2 + i, top, 1, 1, p.c);
      if (i > 1 && i < 5) box(c, x + 2 + i, top + 2, 1, 2, '#fffbcd');
    }
  }

  function fire(c, x, y, size, phase) {
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      const r = size * (0.5 + Math.sin(i * 6.9 + phase) * 0.25);
      const dx = x + size * Math.cos(a) * 0.68;
      const dy = y - size * (0.7 + Math.sin(a) * 0.65);
      oval(c, dx, dy - r * 0.3, r + 1, r + 1, '#71373f');
      oval(c, dx, dy, r, r, '#ec542c');
    }
    oval(c, x, y - size * 0.7, size * 0.9, size * 0.88, '#ff942b');
    oval(c, x, y - size * 0.5, size * 0.72, size * 0.72, '#ffdf47');
    oval(c, x, y - size * 0.4, size * 0.45, size * 0.45, '#fff6c5');
  }

  function skyline(c, palette, rng, horizon, sunlight) {
    const w = c.canvas.width;
    for (let j = 0; j < 5; j++) box(c, 0, j * horizon / 5, w, horizon / 5 + 1, palette[j]);
    oval(c, sunlight, horizon * .56, horizon * .32, horizon * .32, '#fff1ab');
    for (let i = 0; i < w / 11; i++) {
      const x = rng() * w, y = rng() * horizon * .78;
      box(c, x, y, 4 + rng() * 19, 1, '#fff3c788');
      box(c, x + 3, y - 1, 3 + rng() * 6, 1, '#fff3c765');
    }
    for (let j = 0; j < 3; j++) {
      for (let x = 0; x < w; x++) {
        const rise = Math.sin(x / 17 + j * 2) + Math.cos(x / 11 + j) * .45 + Math.sin(x / 4.3) * .23;
        const y = horizon * (.61 + .14 * j + .12 * rise) - rng() * (1 + j * .75);
        box(c, x, y, 1, horizon - y + 2, palette[j + 5]);
      }
    }
  }

  const dusk = ['#615187','#ac6690','#ed8a75','#ffab70','#ffca7a','#9f5a6e','#594869','#273e59'];
  const noon = ['#65add6','#76bfde','#96d5e1','#bde3de','#fff2b4','#78aba1','#528d86','#2c6056'];
  function dirt(c, rng, y, green) {
    const w = c.canvas.width, h = c.canvas.height;
    box(c, 0, y, w, h - y, green ? '#84ac4c' : '#a46547');
    box(c, 0, y, w, 2, green ? '#d5da6c' : '#f8b460');
    for (let i = 0; i < w; i++) {
      box(c, rng() * w, y + rng() * (h - y), rng() * 6 + 1, 1, rng() < .4 ? '#f5cc6c' : '#3d443f75');
    }
  }

  function banner(c) {
    const rng = randomStream('dawn');
    skyline(c, dusk, rng, 62, 324);
    for (let i = 0; i < 44; i++) {
      const x = rng() * 496;
      if (x < 251 || x > 415) stamp(c, pine, x, 66, rng() > .65 ? 2 : 1);
    }
    dirt(c, rng, 61, false);
    for (const [x, y] of [[256, 17], [278, 12], [291, 22]]) stamp(c, jet, x, y);
    for (let i = 0; i < 9; i++) {
      const x = 406 - i * 1.4 + Math.sin(i) * 3;
      const y = 54 - i * 4;
      oval(c, x, y, i * .65 + 3, i * .54 + 4, i % 2 ? '#4f415c' : '#644961');
    }
    fire(c, 406, 58, 7, 0);
    stamp(c, tankProfile('olive'), 346, 67, 2);
    for (const [x,y] of [[289,66],[260,72],[234,65]]) stamp(c, soldier('blue', 'rifle', 1), x, y, 2);
    for (let x = 0; x < 496; x += 2) {
      const y = 73 - rng() * 5 + Math.sin(x / 15) * 2;
      box(c, x, y, 2, 15, ink);
      if (rng() < .32) box(c, x, y - 2, 1, 3, ink);
    }
  }

  function vignette(mode) {
    const c = surface(144, 50);
    const rng = randomStream(mode);
    const green = mode === 'frontlines' || mode === 'defense';
    const colors = mode === 'defense'
      ? ['#556892','#7382ab','#9a9cbe','#b9b5bf','#f6ceaa','#8382a0','#545676','#373d58']
      : mode === 'lane' ? ['#dc7c50','#e9995a','#f1b466','#ffc97a','#ffe396','#b86b49','#96443b','#683441']
      : green ? noon : dusk;
    skyline(c, colors, rng, 36, 86);
    for (let i = 0; i < 10; i++) {
      const x = rng() * 144;
      if (green) stamp(c, i % 2 ? pine : oak, x, 36, rng() > .7 ? 1 : .65);
      else {
        const h = rng() * 9 + 5;
        box(c, x, 36 - h, 6, h, colors[7]);
        box(c, x + 1, 37 - h, 2, 2, sun);
      }
    }
    dirt(c, rng, 35, green);
    if (mode === 'frontlines') {
      flag(c, 69, 38, 'blue', 29);
      for (const x of [19, 39, 53, 98, 118]) stamp(c, soldier(x < 70 ? 'blue' : 'red', 'rifle', 1), x, 42 - (x % 4) * 2, 1, x > 70);
      stamp(c, jet, 47, 14);
      box(c, 82, 32, 9, 1, '#fff8ad');
    } else if (mode === 'lane') {
      box(c, 0, 35, 144, 11, '#61535a');
      for (let x = 0; x < 144; x += 13) box(c, x, 40, 8, 1, '#fee68b');
      stamp(c, tankProfile('blue'), 33, 39);
      stamp(c, tankProfile('red'), 112, 39, 1, true);
      fire(c, 73, 38, 10, 1);
    } else if (mode === 'defense') {
      flag(c, 37, 30, 'blue', 19);
      bunker(c, 23, 25, 43, 16, '#a8b290');
      stamp(c, soldier('blue', 'mg'), 73, 41);
      for (let i = 0; i < 4; i++) box(c, 63 + i * 6, 38 + i % 2, 5, 3, '#a16c42');
      fire(c, 106, 36, 7, 2);
      for (let i = 0; i < 3; i++) line(c, 120 + i * 8, 11 + i * 3, 111 + i * 8, 20 + i * 3, 1, '#ffe994');
    } else {
      for (const [x,y] of [[58,12],[77,9],[96,15]]) stamp(c, jet, x, y);
      fire(c, 121, 34, 9, 1);
      stamp(c, tankProfile('olive'), 76, 36, .8);
      stamp(c, tankProfile('blue'), 41, 44);
      for (const x of [79, 95, 110]) stamp(c, soldier('blue', 'rifle', 1), x, 43);
    }
    return c.canvas;
  }

  function bunker(c, x, y, w, h, color) {
    box(c, x, y + 2, w, h - 2, ink);
    box(c, x + 2, y, w - 4, h, ink);
    box(c, x + 1, y + 3, w - 2, h - 4, '#57605a');
    box(c, x + 2, y + 1, w - 4, h - 7, color);
    box(c, x + 3, y + 1, w - 6, 1, '#e6daa1');
    box(c, x + 3, y + h - 6, w - 6, 3, ink);
    box(c, x + 4, y + h - 6, w - 8, 1, '#c98c52');
    for (let i = 3; i < w - 4; i += 5) box(c, x + i, y + 3, 3, 2, '#504c403b');
  }

  function structure(w, h, style, state) {
    const c = surface(w, h);
    const rng = randomStream(w + ':' + style);
    if (state === 'rubble') {
      box(c, 1, 1, w - 2, h - 2, '#5d5249a6');
      for (let i = 0; i < w; i++) {
        const x = rng() * (w - 4), y = rng() * (h - 4);
        box(c, x, y + 2, 4, 2, '#4c3a3a');
        box(c, x, y, 3, 2, i % 2 ? '#afa280' : '#867260');
      }
    } else if (style === 'bunker_perm' || style === 'bunker_field') {
      bunker(c, 0, 0, w, h, style === 'bunker_perm' ? '#929b94' : '#b69c64');
    } else {
      const roof = [
        ['#69383b','#af5040','#d86845','#ffab61'],
        ['#303c55','#466080','#6888a0','#b2c2bd'],
        ['#67402a','#946134','#cd873e','#ffce76']
      ][style];
      const eave = Math.round(h * .56);
      box(c, 1, 2, w - 2, h - 2, ink);
      box(c, 2, eave, w - 4, h - eave - 1, '#cd9962');
      box(c, 2, eave + 3, w - 5, h - eave - 5, '#ffe3a0');
      box(c, 0, 2, w, eave, ink);
      for (let j = 0; j < eave; j++) {
        const inset = Math.max(1, 4 - j);
        box(c, inset, j, w - inset * 2, 1, j === 0 ? ink : j < 3 ? roof[1] : j === 3 ? roof[3] : j % 3 ? roof[2] : roof[1]);
      }
      for (let i = 0; i < w / 3; i++) box(c, 2 + rng() * (w - 6), 4 + rng() * (eave - 5), 2, 1, roof[i % 4]);
      box(c, w - 8, 0, 4, 5, roof[0]);
      box(c, w - 9, 0, 5, 1, ink);
      for (const x of [4, w - 8]) {
        box(c, x, eave + 3, 4, 4, '#754637');
        box(c, x, eave + 3, 3, 3, '#314963');
        box(c, x, eave + 3, 2, 1, '#95d2da');
      }
      box(c, Math.floor(w / 2) - 2, eave + 3, 4, h - eave - 3, '#492e32');
    }
    if (state === 'damaged') {
      for (let j = 0; j < 6; j++) box(c, w * .65 + rng() * 3, j * 2, rng() * 5 + 2, 3, '#3b3434');
      box(c, w * .65, 7, 2, 2, '#f47634');
    }
    return c.canvas;
  }

  // Rasterize only immutable geography once per map. One texel spans two world units.
  function terrain(map, seed, width, height) {
    const w = width / 2, h = height / 2;
    const c = surface(w, h);
    const rng = randomStream(seed + '/grass');
    box(c, 0, 0, w, h, '#94b958');
    const swatches = ['#99be59', '#90b453', '#87ae50', '#9ebf5c', '#abc662'];
    for (let i = 0; i < w * h / 460; i++) {
      const x = rng() * w, y = rng() * h, size = 5 + rng() * 20;
      const color = swatches[Math.floor(rng() * swatches.length)];
      for (let j = 0; j < 5; j++) oval(c, x + rng() * size, y + rng() * size, size, size * .5, color);
    }
    for (const hill of map.hills) {
      c.save();
      c.translate(hill.x / 2, hill.y / 2);
      c.rotate(hill.rot);
      for (let level = 0; level < 3; level++) {
        const f = (1 - level * .24) / 2;
        const x = 0, y = 0;
        const rx = hill.rx * f, ry = hill.ry * f;
        oval(c, x, y + 4, rx, ry, '#657e43');
        oval(c, x, y + 2, rx, ry, '#aa914e');
        oval(c, x, y, rx, ry, ['#8aa950','#99b258','#aec75f'][level]);
      }
      c.restore();
    }
    for (let i = 0; i < w * h / 30; i++) {
      const x = Math.floor(rng() * w), y = Math.floor(rng() * h);
      const tone = rng();
      if (tone < .15) {
        box(c, x, y, 3, 1, '#628f43');
        box(c, x + 1, y - 1, 1, 1, '#6c9845');
        box(c, x + 2, y - 1, 1, 1, '#d3d96a');
      } else if (tone < .18) {
        box(c, x, y, 2, 1, '#588349');
        box(c, x, y - 1, 1, 1, '#ffe999');
        box(c, x + 3, y + 1, 1, 1, '#fff2a5');
      } else box(c, x, y, 1 + rng() * 3, 1, tone > .56 ? '#ced96670' : '#6093415c');
    }
    for (const sec of map.sectors) {
      oval(c, sec.x / 2, sec.y / 2, sec.radius * .42, sec.radius * .38, '#c7bf6880');
    }
    // Lay down the verges first to leave intersections open.
    for (const [pad, color] of [[4, '#779349'], [2, '#ad884b'], [0, '#e8bf72']]) {
      for (const road of map.roadEdges) {
        const span = Math.round(road.width / 2) + pad;
        for (let i = 1; i < road.pts.length; i++) {
          const a = road.pts[i - 1], b = road.pts[i];
          line(c, a.x / 2, a.y / 2, b.x / 2, b.y / 2, span, color);
          if (pad) continue;
          const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
          for (const side of [-1, 1]) {
            const ox = -dy / len * span * side * .27, oy = dx / len * span * side * .27;
            line(c, a.x / 2 + ox, a.y / 2 + oy, b.x / 2 + ox, b.y / 2 + oy, 2, '#d3a460');
          }
          for (let k = 0; k < len / 2; k++) {
            const t = rng(), off = (rng() - .5) * span;
            box(c, (a.x + t * dx) / 2 - dy / len * off, (a.y + t * dy) / 2 + dx / len * off,
              1 + rng() * 2, 1, rng() < .5 ? '#f6d68b' : '#b68c51');
          }
        }
      }
    }
    if (map.isLane) {
      const margin = Math.round(map.corridorMargin / 2);
      for (const y of [0, h - margin]) {
        box(c, 0, y, w, margin, '#253144aa');
        for (let x = -margin; x < w; x += 12) line(c, x, y, x + margin - 1, y + margin - 1, 3, '#f9d86a50');
        box(c, 0, y === 0 ? margin - 2 : y, w, 2, '#413341');
        for (let x = 0; x < w; x += 10) box(c, x, y === 0 ? margin - 2 : y, 5, 2, sun);
      }
    }
    for (const wall of map.walls) {
      for (const [off, weight, color] of [[1, 4, '#514236'], [0, 3, '#997952'], [-1, 2, '#e6d493']]) {
        line(c, wall.x1 / 2, wall.y1 / 2 + off, wall.x2 / 2, wall.y2 / 2 + off, weight, color);
      }
    }
    return c.canvas;
  }

  function flagSprite(team, time) {
    const frame = Math.floor(time * 6) % 6;
    return cached('flag:' + team + frame, c => flag(c, 1, 19, team, 19, frame), 14, 20);
  }

  function buildingSprite(w, h, style, state) {
    const key = [w, h, style, state].join('/');
    if (!sprites.has(key)) sprites.set(key, structure(w, h, style, state));
    return sprites.get(key);
  }

  function scenery(c, game) {
    const { map, elapsed } = game;
    for (const tr of map.trees) {
      if (tr.fallen) {
        c.save();
        c.translate(tr.x, tr.y);
        c.rotate(tr.fallAngle);
        box(c, -tr.r, -3, tr.r * 2, 7, '#52372d');
        box(c, -tr.r, -2, tr.r * 2, 3, '#bd824b');
        box(c, tr.r - 3, -2, 3, 5, '#ffe3a3');
        c.restore();
      } else {
        const size = 2 + (tr.r >= 14 ? 1 : 0);
        box(c, tr.x - 10, tr.y - 1, 26, 8, '#24433266');
        stamp(c, tr.id % 3 ? pine : oak, tr.x, tr.y + 9, size);
      }
    }
    for (const b of map.buildings) {
      const style = b.kind === 'bunker_field' || b.kind === 'bunker_perm' ? b.kind : b.id % 3;
      const img = buildingSprite(Math.round(b.w / 2), Math.round(b.h / 2), style, b.state);
      box(c, b.x + 5, b.y + 6, b.w, b.h, '#24343c50');
      c.drawImage(img, b.x, b.y, b.w, b.h);
      if (b.state === 'rubble') continue;
      if (b.owner) {
        const p = uniforms[b.owner];
        box(c, b.x, b.y + b.h - 3, b.w, 3, p.c);
        if (b.occupants.length) c.drawImage(flagSprite(b.owner, elapsed), b.x + 1, b.y - 11, 17, 24);
      }
      if (b.hp < b.maxHp) {
        box(c, b.x, b.y - 6, b.w, 4, ink);
        box(c, b.x + 1, b.y - 5, (b.w - 2) * b.hp / b.maxHp, 2, sun);
      }
      if (game.cam.zoom > 1.05) {
        const label = style === 'bunker_perm' ? '碉堡' : style === 'bunker_field' ? '地堡' : b.label;
        c.fillStyle = '#17243de0';
        c.fillRect(b.x + b.w / 2 - 17, b.y + b.h / 2 - 9, 34, 14);
        c.fillStyle = '#fff5cd';
        c.font = 'bold 10px sans-serif';
        c.textAlign = 'center';
        c.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 2);
      }
    }
    for (const sec of map.sectors) {
      box(c, sec.x - 10, sec.y + 1, 23, 6, '#27334582');
      box(c, sec.x - 6, sec.y, 12, 4, '#5d5353');
      c.drawImage(flagSprite(sec.owner, elapsed), sec.x - 3, sec.y - 36, 28, 40);
    }
    for (const team of ['blue', 'red']) {
      const hq = map.hqs[team];
      c.drawImage(buildingSprite(34, 24, 1, 'intact'), hq.x - 34, hq.y - 24, 68, 48);
      c.drawImage(flagSprite(team, elapsed), hq.x - 12, hq.y - 49, 28, 40);
      box(c, hq.x - 15, hq.y - 6, 30, 17, uniforms[team].a);
      c.fillStyle = '#fff6d4';
      c.font = 'bold 13px monospace';
      c.textAlign = 'center';
      c.fillText('HQ', hq.x, hq.y + 7);
    }
  }

  function chassis(team, type, track) {
    const p = uniforms[team];
    const truck = type === 'technical' || type === 'supply';
    const wheeled = truck || type === 'ifv';
    return cached('hull:' + [team, type, track].join(':'), c => {
      for (const y of [0, 12]) {
        if (wheeled) {
          for (const x of (truck ? [3, 16] : [1, 6, 12, 17])) box(c, x, y, 4, 3, ink);
        } else {
          box(c, 1, y, 20, 3, ink);
          for (let x = 2; x < 21; x += 3) box(c, x + track, y + 1, 1, 1, '#9a9381');
        }
      }
      box(c, 0, 2, 21, 11, p.k);
      box(c, 1, 3, 20, 9, p.a);
      box(c, 2, 3, 18, 7, p.b);
      box(c, 1, 2, 18, 1, p.c);
      box(c, 20, 4, 2, 7, ink);
      box(c, 19, 4, 2, 1, p.d);
      box(c, 19, 10, 2, 1, p.d);
      if (truck) {
        box(c, 1, 3, 11, 9, '#614536');
        box(c, 2, 4, 9, 7, '#c79857');
        for (const x of [3, 8]) box(c, x, 4, 1, 7, '#97673e');
        box(c, 13, 3, 3, 9, '#273543');
        box(c, 13, 4, 1, 6, '#8ddeea');
      } else {
        for (let x = 2; x < 7; x += 2) box(c, x, 4, 1, 7, p.a);
        box(c, 16, 3, 2, 8, p.c);
        box(c, 14, 7, 2, 2, p.d);
      }
    }, 22, 15);
  }

  const limit = n => Math.max(0, Math.min(1, n));
  const footScale = zoom => Math.min(1.9, Math.max(1.24, 1.13 / zoom));
  const crimson = '#8b2430', blood = '#d33832';

  function rescuePose(s, mode, step) {
    return cached('rescue:' + [s.team, s.factionId, s.type, mode, step], c => {
      const p = { ...material, ...uniforms[s.team] };
      const base = soldier(s.team, s.type);
      if (mode === 'crawl') {
        // Alternating elbow plants, low shoulders and a tucked rear knee.
        box(c, 2 + step * 2, 12, 9, 3, p.k);
        box(c, 1 + step * 2, 10, 3, 5, p.o);
        box(c, 4 + step * 2, 12, 5, 1, p.b);
        box(c, 6, 9, 9, 5, p.k);
        box(c, 7, 10, 6, 3, p.a);
        box(c, 7, 9, 4, 2, p.c);
        box(c, 8 - step * 2, 13, 5, 3, p.k);
        box(c, 14 + step * 2, 13, 6, 2, p.k);
        box(c, 17 + step * 2, 13, 2, 1, p.f);
        headgear(c, s, 11 + step, 5 + step);
      } else {
        const kneel = mode === 'bandage' || mode === 'cover';
        const lean = mode === 'drag' || mode === 'rope' ? -2 : 0;
        const y = kneel ? 4 : 1 + step;
        box(c, 8 - step, 11, 8 + step, 4, p.k);
        box(c, 6 - step, 14, 5, 2, p.o);
        box(c, 14 + step, 13, 4, 3, p.o);
        box(c, 9, 12, 6, 2, p.a);
        headgear(c, s, 7 + lean, y);
        box(c, 8 + lean, y + 7, 8, 4, p.k);
        box(c, 9 + lean, y + 7, 6, 3, p.b);
        box(c, 9 + lean, y + 7, 3, 1, p.c);
        if (mode === 'cover') {
          c.drawImage(base, 4, 7, 12, 4, 11, y + 6, 12, 4);
        } else {
          const grip = mode === 'bandage' ? 14 - 2 * step : 11 + step;
          line(c, 11 + lean, y + 8, 19, grip, 3, p.k);
          line(c, 11 + lean, y + 8, 18, grip, 1, p.c);
          box(c, 18, grip - 1, 2, 2, p.f);
          if (mode === 'bandage') box(c, 19, grip, 3, 2, p.w);
        }
      }
    }, 24, 17);
  }

  // Head at the left handle. Keep role markings even when the weapon is dropped.
  function fallen(s, pose) {
    return cached('fallen:' + [s.team, s.factionId, s.type, pose], c => {
      const p = { ...material, ...uniforms[s.team] };
      const lift = [0, 1, 3, 2, 0][pose];
      const head = 6 - lift, knee = 10 - lift;
      const reach = [10, 6, 1, 4, 12][pose];
      line(c, 13, 10, 17, knee, 4, p.k);
      line(c, 17, knee, 21, 11, 3, p.k);
      line(c, 13, 10, 17, knee, 1, p.c);
      box(c, 20, 9, 3, 4, p.o);
      box(c, 13, 11, 6, 3, p.k);
      box(c, 14, 11, 4, 1, p.b);
      box(c, 18, 11, 3, 4, p.o);
      line(c, 9, 9 - lift, 14, 11, 6, p.k);
      line(c, 9, 9 - lift, 14, 10, 4, p.b);
      line(c, 10, 7 - lift, 13, reach, 3, p.k);
      box(c, 12, reach - 1, 2, 2, p.f);
      headgear(c, s, 0, head - 2);
      box(c, 1, head + 2, 8, 5, p.k);
      box(c, 2, head + 2, 6, 4, p.f);
      box(c, 2, head + 3, 1, 3, p.h);
      if (pose === 4) {
        box(c, 2, head + 3, 2, 1, p.k);
        box(c, 6, head + 3, 2, 1, p.k);
      } else {
        // Pinched brows and a clenched jaw opening on the strongest effort.
        box(c, 2, head + 2, 1, 1, p.k);
        box(c, 3, head + 3, 1, 1, p.k);
        box(c, 6, head + 3, 1, 1, p.k);
        box(c, 7, head + 2, 1, 1, p.k);
        box(c, 4, head + 4, 3, 2, '#63202c');
        box(c, 4, head + 4, 3, 1, pose === 2 ? p.k : p.w);
      }
      box(c, 10, 9 - lift, 4, 3, crimson);
      box(c, 10, 9 - lift, 2, 2, blood);
      line(c, 8, 11 - lift, 11, pose === 4 ? 13 : 11 - lift, 3, p.k);
      box(c, 10, pose === 4 ? 13 : 10 - lift, 3, 2, p.f);
    }, 24, 16);
  }

  function hitSpray(c, s, now) {
    const t = (now - s.hitAt) / .32;
    if (!(t >= 0 && t < 1)) return;
    const vehicle = s.spec.role === 'vehicle';
    c.save();
    c.globalAlpha *= limit((1 - t) * 3);
    for (let i = 0; i < 7; i++) {
      const a = s.hitAngle + Math.sin(i * 7 + s.id) * .92;
      const r = (vehicle ? 11 : 3) + t * (9 + i * 2);
      const z = (4 + (i % 3) * 3) * 4 * t * (1 - t);
      box(c, r * Math.cos(a), r * Math.sin(a) + 2 - z, 2 + (i % 2), 2,
        vehicle ? (i % 2 ? sun : '#fff9d9') : (i % 2 ? blood : crimson));
    }
    c.restore();
  }

  function wreck(c, s, age) {
    const size = s.spec.isTank ? 2.35 : s.type === 'technical' ? 1.52 : 1.88;
    c.save();
    c.rotate(s.facing);
    c.scale(size, size);
    c.drawImage(chassis('olive', s.type, 0), -11, -7);
    box(c, -10, -6, 20, 12, '#231d2cc9');
    box(c, -7, -3, 11, 7, '#131829');
    line(c, 0, 0, 10, 5, 2, '#17162a');
    box(c, -3, 0, 4, 2, '#cd4f2f');
    c.restore();
    if (age < 9) fire(c, -3, 0, (1 - age / 9) * 9, Math.floor(age * 10));
    if (age < 18) {
      c.save();
      c.globalAlpha *= .74 * limit((18 - age) / 6);
      for (let i = 0; i < 4; i++) {
        const life = (age * .55 + i / 4) % 1;
        puff(c, i, 16 * life, -9 - 41 * life, 9 + 9 * life, 1 - life, true);
      }
      c.restore();
    }
  }

  function injuryBadge(c, s, zoom, now, large) {
    const critical = s.state === 'wounded_critical';
    const color = critical ? '#ff5648' : sun;
    const ratio = limit(s.bleedTimer / (critical ? 48 : 42));
    c.save();
    c.translate(0, -16);
    const size = Math.min(1.65, Math.max(.83, 1.12 / zoom));
    c.scale(size, size);
    box(c, -6, -6, large ? 26 : 12, 14, ink);
    box(c, -5, -5, 10, 10, color);
    if (critical) c.globalAlpha *= .76 + .24 * Math.sin(now * (s.bleedTimer < 8 ? 12 : 6));
    box(c, -1, -4, 2, 8, '#fff9df');
    box(c, -4, -1, 8, 2, '#fff9df');
    if (large) {
      c.font = 'bold 10px monospace';
      c.textAlign = 'center';
      c.fillStyle = '#fff9df';
      c.fillText(Math.ceil(s.bleedTimer), 13, 3);
    }
    box(c, -5, 6, (large ? 24 : 10) * ratio, 2, color);
    if (s.healProg > 0 && !critical) box(c, -5, 4, (large ? 24 : 10) * s.healProg, 2, '#6af295');
    c.restore();
  }

  function looseGear(c, s) {
    const gear = cached('kit:' + s.type, ctx => {
      if (s.type === 'medic') {
        box(ctx, 4, 0, 8, 6, ink);
        box(ctx, 5, 1, 6, 4, material.w);
        box(ctx, 7, 1, 2, 4, blood);
        box(ctx, 6, 2, 4, 2, blood);
      } else if (['at', 'manpads', 'rpg'].includes(s.type)) {
        box(ctx, 0, 1, 16, 4, ink);
        box(ctx, 1, 2, 14, 2, '#7c864e');
        box(ctx, 3, 0, 2, 5, '#cf9e4f');
        box(ctx, 10, 0, 2, 6, ink);
      } else {
        const mg = s.type === 'mg';
        box(ctx, 1, 1, mg ? 15 : 12, 2, ink);
        box(ctx, 0, 1, 4, 3, '#48313a');
        box(ctx, 6, 2, mg ? 5 : 2, 3, ink);
        box(ctx, 4, 1, 6, 1, '#697478');
        if (mg) box(ctx, 12, 2, 1, 4, ink);
      }
    }, 16, 6);
    c.save();
    c.translate(7, 9);
    c.rotate(s.id % 2 ? .3 : -.26);
    c.drawImage(gear, -8, -2);
    c.restore();
  }

  function casualty(c, s, game) {
    const now = game.elapsed, zoom = game.cam.zoom;
    const dead = s.state === 'dead', vehicle = s.spec.role === 'vehicle';
    const landed = now - s.landedAt;
    const age = now - s.deathAt;
    const air = s.blast;
    c.save();
    if (dead) c.globalAlpha *= limit(((vehicle ? 36 : 22) - age) / 5);
    if (vehicle) {
      wreck(c, s, age);
      c.restore();
      return;
    }
    const pull = !dead && !air && now - s.pullAt < .14;
    const carried = pull && s.pullMode === 'stretcher';
    const fall = now - (s.downAt ?? -1);
    const scale = footScale(zoom);
    const t = air ? limit((now - air.at) / air.duration) : 0;
    const z = air ? air.height * 4 * t * (1 - t) : 0;
    const impact = landed >= 0 && landed < .48;
    const rising = s.state === 'alive' && impact && landed > .25;
    const falling = !air && !impact && !pull && fall < .4;
    const dir = Math.cos(s.fallAngle ?? s.facing) < 0 ? -1 : 1;
    if (!air && !carried && s.state !== 'alive') {
      const size = limit(Math.min(fall, landed >= 0 ? landed : Infinity) / 3);
      const r = pull ? 4 : 5 + 9 * size;
      oval(c, 0, 4, r, r * .42, '#66232cbf');
      oval(c, -2, 4, r * .73, r * .28, '#992630');
      box(c, r + 2, 4, 3, 2, crimson);
      box(c, -r + 1, 7, 2, 2, blood);
    }
    if (!air && !pull && !falling && s.state !== 'alive' && zoom >= 1.1) looseGear(c, s);
    oval(c, 0, 5, 10 - z * .1, 3, '#15182966');
    if (impact) {
      for (let i = 0; i < 8; i++) {
        const u = landed / .48;
        box(c, Math.cos(i * 2.4) * (8 + u * 17), 5 - Math.sin(u * Math.PI) * (3 + i),
          4 * (1 - u), 3 * (1 - u), i % 2 ? '#f4cd82' : '#845640');
      }
    }
    c.save();
    if (falling || rising) {
      const p = rising ? 1 - (landed - .25) / .23 : fall / .4;
      c.translate(dir * p * 3, 5);
      c.rotate(dir * Math.round(p * p * 5) * Math.PI / 10);
      c.scale(-dir * scale, scale * (1 - .32 * Math.sin(p * Math.PI)));
      c.drawImage(soldier(s.team, s.type, 1), -4, -13);
    } else {
      const urgent = s.state === 'wounded_critical';
      const weak = urgent && s.bleedTimer < 9;
      const cycle = Math.floor((now + s.id * .31) * (weak ? 3 : urgent ? 7 : 5)) % 12;
      const struggle = [0, 1, 2, 3, 1, 0, 1, 3, 0, 0, 0, 0][cycle];
      const pose = air ? 2 : dead ? 4 : impact ? 0 : (weak || pull) ? Math.min(1, struggle) : struggle;
      if (air) {
        c.translate(0, -z);
        c.rotate(dir * Math.round(t * 16) * Math.PI / 8);
      }
      if (pull) {
        c.translate(0, carried ? -4 : 1);
        c.rotate(s.pullAngle);
        c.scale(-1, Math.cos(s.pullAngle) < 0 ? -1 : 1);
        if (carried) {
          box(c, -14, -5, 28, 12, '#9b955e');
          for (const y of [-6, 6]) {
            box(c, -19, y, 38, 3, ink);
            box(c, -18, y, 36, 1, '#e7cb8e');
          }
        } else line(c, -17, 0, -7, 0, 3, '#ffe1ac');
      } else c.scale(-dir, 1);
      const k = pull ? 1.15 : scale;
      c.scale(k, k);
      c.drawImage(fallen(s, pose), -12, -9);
    }
    c.restore();
    hitSpray(c, s, now);
    if (!dead && !air && !falling && s.state !== 'alive') injuryBadge(c, s, zoom, now, game.pixel.fullBadges.has(s));
    c.restore();
  }

  // Uniforms identify the organisation. Armbands, trim and the plate still show the side.
  const cloth = {
    west:   ['#39495b', '#677e83', '#b7c4ab', '#e5d8ad'],
    east:   ['#354338', '#72824f', '#a6b76b', '#e4ce78'],
    rebels: ['#60403a', '#a06842', '#dc9957', '#f9d683']
  };

  function headgear(c, s, x, y, rear) {
    const f = s.factionId || 'west', fabric = cloth[f], p = uniforms[s.team];
    const { type } = s;
    box(c, x + 1, y + 2, 8, 6, ink);
    box(c, x + 2, y + 4, 6, 3, rear ? fabric[0] : '#e4a265');
    if (!rear) {
      box(c, x + 5, y + 4, 3, 2, '#ffd692');
      box(c, x + 6, y + 5, 1, 1, ink);
    }
    if (type === 'medic') {
      box(c, x, y + 1, 10, 4, ink);
      box(c, x + 2, y, 6, 1, ink);
      box(c, x + 1, y + 1, 8, 3, '#fff6db');
      box(c, x + 4, y + 1, 1, 3, '#e63b32');
      box(c, x + 3, y + 2, 3, 1, '#e63b32');
    } else if (f === 'rebels') {
      box(c, x, y + 1, 9, 4, ink);
      box(c, x + 2, y, 5, 2, ink);
      box(c, x + 1, y + 1, 6, 3, fabric[1]);
      box(c, x, y + 2, 9, 1, fabric[3]);
      box(c, x - 1, y + 3, 3, 2, p.b);
      box(c, x - 2, y + 5, 3, 1, p.c);
      box(c, x + 3, y + 6, 6, 2, fabric[0]);
    } else {
      box(c, x + 2, y, 6, 5, ink);
      box(c, x, y + 2, 10, 3, ink);
      box(c, x + 1, y + 2, 7, 2, fabric[1]);
      box(c, x + 2, y + 1, 5, 1, fabric[2]);
      box(c, x + 1, y + 3, 8, 1, p.b);
      box(c, x + 2, y + 3, 3, 1, p.c);
      if (f === 'east') {
        box(c, x, y + 3, 3, 4, ink);
        box(c, x + 1, y + 3, 1, 3, fabric[2]);
        box(c, x + 5, y + 2, 2, 1, fabric[0]);
      } else {
        box(c, x + 8, y + 3, 3, 2, ink);
        box(c, x + 2, y + 4, 2, 2, fabric[0]);
      }
    }
    if (type === 'engineer' || type === 'sapper') box(c, x + 2, y + 1, 5, 2, sun);
    if (type === 'recon' || type === 'at') {
      box(c, x + 3, y + 4, 6, 2, ink);
      box(c, x + 5, y + 4, 3, 1, '#75f4ea');
    }
    if (type === 'mg') box(c, x + 1, y + 4, 3, 3, '#242e43');
  }

  // Each infantry weapon points along +X, with its shoulder socket at (4, 5).
  function weaponSprite(s, kind) {
    const id = s.factionId || 'west';
    return cached('arm:' + [s.type, id, kind], c => {
      const launcher = ['javelin', 'rocket', 'sam'].includes(kind);
      if (launcher) {
        const olive = kind === 'sam' ? '#869e7b' : '#8b995a';
        box(c, 0, 3, 17, 5, ink);
        box(c, 1, 4, 15, 3, '#44513b');
        box(c, 1, 4, 15, 1, olive);
        box(c, 5, 8, 2, 2, ink);
        if (kind === 'rocket') {
          box(c, 0, 2, 2, 7, ink);
          box(c, 12, 3, 6, 5, ink);
          box(c, 13, 4, 5, 3, '#adac57');
          box(c, 18, 5, 2, 1, ink);
          box(c, 9, 2, 2, 2, '#c77346');
        } else if (kind === 'javelin') {
          for (const x of [1, 14]) box(c, x, 2, 3, 7, ink);
          box(c, 6, 0, 5, 4, ink);
          box(c, 8, 1, 2, 2, '#78cfbf');
          box(c, 8, 6, 6, 4, '#354540');
          box(c, 15, 3, 1, 4, sun);
        } else {
          box(c, 4, 1, 3, 3, ink);
          box(c, 11, 3, 2, 5, '#dcdc9a');
          box(c, 14, 3, 2, 5, '#c78f40');
          box(c, 6, 7, 4, 3, '#54624a');
        }
      } else {
        const mg = s.type === 'mg', short = ['medic', 'manpads', 'sapper', 'engineer', 'recon'].includes(s.type);
        const length = mg ? 19 : short ? 12 : 15;
        box(c, 2, 4, length - 2, 2, ink);
        box(c, 3, 3, length - 6, 3, ink);
        box(c, 4, 4, length - 8, 1, '#849293');
        box(c, 6, 6, 2, 2, ink);
        box(c, length - 1, 3, 2, 3, '#121a25');
        if (mg) {
          box(c, 6, 6, 5, 4, '#363834');
          for (let i = 0; i < 3; i++) box(c, 6 + i * 2, 6, 1, 2, '#edb860');
          line(c, 14, 6, 16, 10, 1, ink);
          box(c, 7, 2, 4, 1, ink);
        } else if (s.type === 'medic' || s.type === 'manpads') {
          box(c, 3, 3, 2, 4, '#875631');
        } else if (id !== 'west') {
          box(c, 9, 4, 3, 1, '#cd7944');
          box(c, 7, 7, 2, 2, ink);
        } else {
          box(c, 7, 1, 3, 2, ink);
          box(c, 9, 2, 1, 1, '#3dc6d6');
        }
      }
    }, 21, 12);
  }

  function launchAngle(kind, angle) {
    const rise = kind === 'javelin' ? .77 : kind === 'sam' ? .53 : 0;
    return Math.atan2(Math.sin(angle) - rise, Math.cos(angle));
  }

  function infantry(c, s, now, step, moving, kind, shot, portrait = false) {
    const p = uniforms[s.team], f = cloth[s.factionId || 'west'];
    const mode = Arsenal.action(s, now);
    const angle = portrait ? 0 : shot ? launchAngle(kind, shot.angle) : s.facing;
    const reverse = Math.cos(angle) < 0;
    const rear = Math.sin(angle) < -.55;
    const launcher = ['sam', 'javelin', 'rocket'].includes(kind);
    const low = !portrait && s.suppression >= 65;
    const work = !shot && ['dig', 'build', 'repair', 'defuse', 'plant'].includes(mode);
    const drone = !shot && s.type === 'recon' && (mode === 'drone' || !moving);
    const kneel = !portrait && (low || work || s.coverUntil > now ||
      (!moving && (launcher || s.type === 'mg' || s.type === 'guerrilla')));
    const phase = Math.floor(now * 6 + (s.slot || 0)) % 4;
    const lift = !moving ? 0 : [0, 1, 0, -1][step];
    const y = low ? 3 : kneel ? 1 : -1 + lift;
    const stride = moving ? [-2, 0, 2, 0][step] : 1;
    const age = shot ? now - shot.at : 2;
    const burst = kind === 'burst' && age < .192;
    const kick = burst ? Math.round(2 * (1 - (age % .064) / .064)) :
      age < .22 ? Math.round((launcher ? 3 : 2) * (1 - age / .22)) : 0;
    const lean = (low ? 2 : 0) - kick;
    c.save();
    if (reverse) c.scale(-1, 1);
    if (low) {
      box(c, -11, 3, 14, 4, ink);
      box(c, -8, 4, 7, 2, p.a);
    } else {
      for (const sign of [-1, 1]) {
        const foot = (2 + stride) * sign;
        line(c, sign, y + 3, foot, 6, 3, ink);
        line(c, sign, y + 3, foot, 5, 1, f[1]);
        box(c, foot - 1, 6 - (moving && sign === lift ? 1 : 0), 4, 2, ink);
      }
    }
    c.translate(lean, y);
    box(c, -5, -2, 9, 7, ink);
    box(c, -4, -1, 7, 5, f[1]);
    box(c, -4, 0, 7, 2, p.b);
    box(c, -3, 0, 4, 1, p.c);
    box(c, -3, 3, 6, 1, '#283442');
    box(c, -7, -2, 4, 7, ink);
    box(c, -6, -1, 2, 5, f[0]);
    box(c, -6, -1, 2, 1, f[2]);
    if (s.type === 'medic') {
      box(c, -8, 0, 5, 4, '#fff5d8');
      box(c, -6, 0, 1, 4, blood);
      box(c, -7, 1, 3, 1, blood);
    } else if (s.type === 'recon' || s.type === 'manpads') {
      box(c, -7, -7, 1, 7, ink);
      box(c, -7, -7, 1, 1, phase < 2 ? '#7cfff4' : sun);
    } else if (s.type === 'engineer' || s.type === 'sapper') {
      box(c, -7, 1, 4, 2, sun);
      box(c, -6, 1, 1, 2, ink);
    } else if (s.type === 'mg') {
      for (let i = 0; i < 3; i++) box(c, -5 + i, i + 1, 1, 1, sun);
    }
    const head = () => headgear(c, s, -4 + (kneel ? 1 : 0), -8 + (low ? 1 : 0), rear);
    if (!rear) head();
    if (work && mode === 'plant') {
      box(c, 3, 3, 8, 4, ink);
      box(c, 4, 4, 6, 2, '#aa6445');
      box(c, 8, 3, 1, 1, phase % 2 ? sun : blood);
      line(c, 0, 0, 5 + phase, 3, 2, p.b);
      box(c, 5 + phase, 2, 2, 2, material.f);
    } else if (work) {
      const down = phase === 1 || phase === 2;
      const handle = mode === 'dig' ? '#b5804b' : '#a7c2c2';
      line(c, 0, 0, down ? 9 : 5, down ? 4 : -6, 3, ink);
      line(c, 0, 0, down ? 9 : 5, down ? 4 : -6, 1, handle);
      box(c, down ? 8 : 4, down ? 3 : -7, 4, 3, '#354359');
      if (down) box(c, 11, 2, 2, 2, mode === 'dig' ? '#a7643d' : sun);
    } else if (mode === 'throw') {
      const reach = limit(1 - (s.task.until - now) / .42);
      line(c, 0, 0, -5 + reach * 13, -7 + 4 * reach, 3, p.a);
      box(c, -6 + reach * 13, -8 + 4 * reach, 3, 2, material.f);
    } else if (drone) {
      box(c, 1, 0, 8, 5, ink);
      box(c, 2, 1, 6, 3, '#376b75');
      box(c, 2 + phase, 1, 1, 3, '#86ffce');
      box(c, 1, 3, 2, 2, material.f);
      box(c, 7, 2, 2, 2, material.f);
    } else {
      c.save();
      const aim = reverse ? Math.atan2(Math.sin(angle), -Math.cos(angle)) : angle;
      c.rotate(aim);
      c.drawImage(weaponSprite(s, kind), -4, -5);
      box(c, 0, 1, 5, 2, f[0]);
      box(c, 0, 1, 2, 2, p.c);
      box(c, 4, 1, 2, 2, material.f);
      if (launcher && age < .16) {
        box(c, -10, -1, 6, 3, '#fd7d34');
        box(c, -8, 0, 5, 1, '#fff6af');
      }
      if (portrait && age < .18) box(c, 12, -1, 4, 3, '#ffdc61');
      c.restore();
    }
    if (rear) head();
    if (s.flashTimer > 0 && !portrait) box(c, -4, -6, 7, 3, '#fff4bc');
    c.restore();
  }

  function vehicleProfile(s, recoil = 0) {
    const { type, team } = s;
    const p = uniforms[team], f = cloth[s.factionId || 'west'];
    return cached('side:' + [type, team, s.factionId, recoil], c => {
      const tank = ['abrams', 't90', 't62'].includes(type);
      const truck = type === 'technical';
      const wheels = truck ? [6, 27] : type === 'ifv' ? [5, 13, 21, 29] : [4, 9, 14, 19, 24, 29];
      if (!truck && type !== 'ifv') {
        box(c, 1, 15, 32, 6, ink);
        box(c, 3, 20, 28, 2, ink);
      }
      for (const x of wheels) {
        oval(c, x, 18, tank ? 2 : 3, 3, ink);
        oval(c, x, 18, 2, 2, '#556775');
        box(c, x, 18, 1, 1, '#b9c9bf');
      }
      box(c, 0, 10, 34, 6, ink);
      box(c, 1, 11, 31, 4, f[1]);
      box(c, 1, 11, 28, 1, f[3]);
      box(c, 2, 13, 28, 2, p.b);
      if (truck) {
        box(c, 17, 5, 11, 9, ink);
        box(c, 18, 6, 8, 7, p.b);
        box(c, 20, 7, 7, 4, '#96e6f8');
        box(c, 22, 7, 1, 4, ink);
        box(c, 7, 3, 2, 8, ink);
        box(c, 4, 3, 14, 2, ink);
        box(c, 1, 8, 11, 2, f[0]);
        return;
      }
      for (let x = 3; x < 30; x += 6) box(c, x, 12, 1, 3, f[0]);
      box(c, 7, 1, 1, 10, ink);
      box(c, 10, 4, 8, 2, ink);
      if (type === 'abrams') {
        box(c, 4, 5, 19, 6, ink); box(c, 5, 6, 17, 3, p.b);
        box(c, 8, 5, 13, 1, p.c); box(c, 5, 7, 6, 2, f[2]);
        box(c, 19, 7, 6, 3, ink);
      } else if (type === 't90' || type === 't62') {
        oval(c, 15, 8, 9, 4, ink); oval(c, 15, 8, 7, 3, f[1]);
        box(c, 10, 7, 12, 2, p.b);
        if (type === 't90') {
          for (const x of [6, 11, 16, 21]) box(c, x, 6, 4, 2, p.c);
          box(c, 16, 2, 5, 3, ink);
        } else box(c, 1, 7, 5, 4, f[0]);
      } else {
        box(c, 3, 8, 25, 4, ink); box(c, 4, 9, 22, 2, p.b);
        box(c, 13, 5, 10, 5, ink);
        box(c, 14, 6, 6, 3, f[2]);
        if (type === 'bmp') box(c, 12, 3, 13, 2, f[0]);
      }
      const end = (type === 'abrams' ? 46 : type === 't90' ? 44 : type === 't62' ? 42 : type === 'bmp' ? 39 : 34) - recoil;
      box(c, 21, 6, end - 21, tank ? 3 : 2, ink);
      box(c, 24, 6, end - 26, 1, '#bed1c3');
      if (tank) box(c, end - 3, 5, 3, 4, ink);
      if (type === 't62') box(c, 32 - recoil, 5, 3, 4, f[0]);
      box(c, 12, 8, 4, 2, p.d);
    }, 47, 22);
  }

  // Length in world units shared by the barrel, recoil, sight line and shot origin.
  const barrels = { abrams: 38, t90: 36, t62: 34, bmp: 25, ifv: 20, technical: 18 };
  function muzzle(type, kind, zoom) {
    if (kind === 'flak') return 9;
    if (barrels[type]) return barrels[type];
    const pixels = ['sam', 'javelin'].includes(kind) ? 13 : kind === 'rocket' || type === 'mg' ? 16 :
      ['medic', 'manpads', 'sapper', 'engineer', 'recon'].includes(type) ? 9 : 12;
    return pixels * footScale(zoom);
  }

  function mount(c, s, kick) {
    const { type, team } = s;
    const tank = s.spec.isTank, p = uniforms[team], fabric = cloth[s.factionId || 'west'];
    const size = tank ? 2 : 1.5;
    c.save();
    c.rotate(s.turretAngle ?? s.facing);
    c.scale(size, size);
    const end = barrels[type] / size - kick;
    box(c, 1, -1, end - 1, tank ? 3 : 2, ink);
    box(c, 4, -1, end - 5, 1, '#acbec3');
    if (tank) box(c, end - 2, -1, 2, 3, ink);
    if (type === 't62') box(c, end - 6, -1, 2, 3, fabric[1]);
    if (type === 'abrams') {
      box(c, -7, -4, 11, 9, ink); box(c, -6, -3, 10, 7, p.b);
      box(c, -4, -4, 8, 1, p.c); box(c, 3, -2, 3, 5, ink);
      box(c, -6, -2, 2, 5, fabric[2]);
    } else if (tank) {
      oval(c, 0, 0, 6, 5, ink);
      oval(c, 0, 0, 5, 4, fabric[1]);
      box(c, -4, -1, 9, 3, p.b);
      if (type === 't90') {
        for (const y of [-3, 0, 3]) box(c, 3, y - 1, 3, 2, p.c);
        box(c, 2, 0, 3, 1, '#e95831');
      }
    } else {
      box(c, -4, -3, 8, 7, ink); box(c, -3, -2, 6, 5, p.b);
      if (type === 'bmp') box(c, -4, -4, 10, 2, fabric[2]);
      if (type === 'technical') box(c, -4, -2, 3, 4, '#a56845');
    }
    box(c, -3, -2, 3, 3, p.a); box(c, -2, -2, 2, 1, p.d);
    c.restore();
  }

  const motion = new WeakMap();
  function unit(c, s, zoom, selected, now) {
    const prev = motion.get(s);
    const distance = prev ? Math.hypot(s.x - prev.x, s.y - prev.y) : 0;
    const phase = (prev?.phase || 0) + distance;
    const lastMove = distance > .04 ? now : prev?.lastMove ?? -1;
    motion.set(s, { x: s.x, y: s.y, phase, lastMove });
    const moving = now - lastMove < .13;
    const step = Math.floor(phase / (s.type === 'guerrilla' ? 3 : 4)) % 4;
    const age = now - s.shot?.at;
    if (s.spec.role === 'vehicle') {
      const heavy = s.spec.isTank;
      const size = heavy ? 2.35 : s.type === 'technical' ? 1.52 : 1.88;
      c.save();
      c.rotate(s.facing);
      c.scale(size, size);
      box(c, -10, -5, 23, 14, '#10182d77');
      if (moving) {
        for (const y of [-6, 6]) {
          box(c, -15 - step, y, 4, 2, '#ffe3a588');
          box(c, -13, y - 1, 3, 2, '#b68452b0');
        }
      }
      c.drawImage(chassis(s.team, s.type, step % 2), -11, -7);
      const kit = cloth[s.factionId || 'west'];
      if (s.type === 'abrams') {
        for (const y of [-5, 5]) for (let x = -7; x < 9; x += 4) box(c, x, y, 3, 1, kit[3]);
      } else if (s.type === 't90') {
        for (const y of [-5, 4]) for (let x = -6; x < 10; x += 3) box(c, x, y, 2, 2, kit[1]);
      } else if (s.type === 't62') {
        for (const y of [-4, 1]) box(c, -12, y, 3, 4, kit[1]);
      } else if (s.type === 'ifv') {
        box(c, 6, -3, 2, 7, '#9edcd4');
      } else if (s.type === 'bmp') {
        for (let i = 0; i < 3; i++) box(c, -9 + i * 2, -4, 1, 9, kit[2]);
      }
      if (s.spec.armor && selected) {
        const r = heavy ? 13 : 12;
        box(c, r, -6, 1, 13, sun);
        box(c, r - 1, -8, 1, 2, sun);
        box(c, r - 1, 7, 1, 2, sun);
      }
      if (s.flashTimer > 0) box(c, -10, -5, 20, 10, '#fff9c777');
      c.restore();
      const recovery = s.type === 't62' ? .42 : s.type === 't90' ? .32 : heavy ? .28 : .18;
      const kick = age < recovery ? Math.round((heavy ? 4 : 2) * (1 - age / recovery)) : 0;
      mount(c, s, kick);
      if (s.aaShot && now - s.aaShot.at < .28) {
        c.save(); c.rotate(s.aaShot.angle);
        box(c, 0, -1, 10, 3, ink); box(c, 1, -1, 7, 1, '#abbfc2');
        c.restore();
      }
      if (s.hp < s.maxHp * .35) {
        const u = (now * 1.5 + s.slot) % 1;
        puff(c, 2, -Math.cos(s.facing) * 14 + u * 9, -Math.sin(s.facing) * 14 - u * 24, 5 + u * 7, .8 * (1 - u), true);
      }
    } else {
      const scale = footScale(zoom);
      c.scale(scale, scale);
      const mode = s.rescuerMode;
      oval(c, 0, 6, 7, 2, '#1e2d3e66');
      if (['crawl', 'drag', 'bandage', 'rope', 'stretcher', 'assist'].includes(mode)) {
        const frame = mode === 'rope' || mode === 'bandage' ? Math.floor(now * 6) % 2 : step % 2;
        c.scale(Math.cos(s.facing) < 0 ? -1 : 1, 1);
        c.drawImage(rescuePose(s, mode, frame), -12, -10);
        return;
      }
      const shot = Arsenal.current(s, now);
      infantry(c, s, now, step, moving, shot?.kind || Arsenal.mainKind(s), shot);
    }
  }

  function infantryIcon(type, team, factionId) {
    return cached('card:' + [type, team, factionId], c => {
      const kind = ({ rpg: 'rocket', at: 'javelin', manpads: 'sam' })[type] || 'rifle';
      c.translate(9, 10);
      infantry(c, { type, team, factionId, facing: 0 }, 0, 0, false, kind, null, true);
    }, 26, 19);
  }

  function portrait(c, s, now, kind) {
    c.clearRect(0, 0, 60, 36);
    const age = now - s.shot?.at;
    c.save();
    if (s.state !== 'alive') {
      c.translate(30, 22);
      c.scale(2, 2);
      c.drawImage(fallen(s, s.state === 'dead' ? 4 : Math.floor(now * 3) % 3), -12, -9);
    } else if (s.spec.role === 'vehicle') {
      const k = age < .35 ? Math.ceil(4 * (1 - age / .35)) : 0;
      c.drawImage(vehicleProfile(s, k), 3, 5, 53, 26);
      if (k > 2) {
        box(c, 51, 12, 7, 4, '#ff9139');
        box(c, 50, 13, 5, 2, '#fff6b0');
      }
    } else {
      c.translate(22, 19);
      c.scale(2, 2);
      infantry(c, s, now, 0, false, kind, Arsenal.current(s, now), true);
    }
    c.restore();
  }

  function sight(c, s, zoom, now) {
    if (s.rescuerMode || s.state !== 'alive') return;
    const shot = Arsenal.current(s, now);
    const vehicle = s.spec.role === 'vehicle';
    const start = muzzle(s.type, shot?.kind || Arsenal.mainKind(s), zoom) + 5;
    const end = start + (vehicle ? 26 : 15);
    const color = s.slewing ? '#f99f4b' : '#ffe284';
    c.save();
    c.rotate(vehicle ? s.turretAngle : shot?.angle ?? s.facing);
    c.globalAlpha = .84;
    for (let x = start; x < end - 3; x += 5) box(c, x, -1, 3, 2, '#fff3bb');
    for (const sign of [-1, 1]) line(c, end - 4, sign * 4, end, 0, 2, color);
    c.restore();
  }

  function missile(c, x, y, angle, scale = 1) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    box(c, -15, -1, 10, 3, '#f6742d');
    box(c, -11, 0, 6, 1, '#fff9b5');
    box(c, -6, -3, 3, 7, ink);
    box(c, -5, -2, 10, 5, ink);
    box(c, -4, -1, 9, 3, '#d9e2d2');
    box(c, 3, -1, 3, 3, '#e85335');
    box(c, 6, 0, 1, 1, ink);
    c.restore();
  }

  function flash(c, x, y, angle, strength) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(strength, strength);
    box(c, -2, -2, 9, 5, '#fc792a');
    box(c, 2, -4, 2, 9, '#ffce48');
    box(c, 0, -1, 5, 3, '#fffde1');
    box(c, 5, 0, 6, 1, '#fff4b0');
    c.restore();
  }

  function tracer(c, tr, zoom) {
    const age = tr.maxT - tr.t;
    const len = Math.hypot(tr.x2 - tr.sx, tr.y2 - tr.sy);
    const offset = Math.min(len * .78, muzzle(tr.type, tr.kind, zoom));
    const x = tr.sx + Math.cos(tr.angle) * offset, y = tr.sy + Math.sin(tr.angle) * offset;
    const count = tr.kind === 'burst' ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const t = (age - i * .064) / .15;
      if (t < 0 || t > 1) continue;
      const u = Math.max(0, t - .19);
      const dx = tr.x2 - x, dy = tr.y2 - y + i * 1.6;
      c.save();
      c.globalAlpha = limit((1 - t) * 4) * (tr.miss ? .62 : 1);
      c.strokeStyle = tr.friendlyFire ? '#ff9436' : (tr.miss ? '#d8caa4' : '#ffe695');
      c.lineWidth = tr.width + (tr.friendlyFire ? 1.1 : .75);
      c.beginPath();
      c.moveTo(x + dx * u, y + dy * u);
      c.lineTo(x + dx * t, y + dy * t);
      c.stroke();
      box(c, x + dx * t, y + dy * t, 3, 2, tr.friendlyFire ? '#ffb76b' : (tr.miss ? '#e6dec4' : '#fffada'));
      if (tr.miss && t > .72) box(c, tr.x2 - 2, tr.y2 - 1, 4, 3, '#b8a98a');
      if (t < .47) flash(c, x, y, tr.angle, tr.type === 'mg' ? 1.12 : .82);
      box(c, tr.sx + Math.sin(tr.angle) * 13 * t, tr.sy - 11 * Math.sin(t * Math.PI) - Math.cos(tr.angle) * 8 * t, 3, 2, sun);
      c.restore();
    }
  }

  // Visual arc only. The flight clock and the terminal hit use the same simulation event.
  function projectile(c, r, zoom) {
    const p = limit(r.t / r.dur);
    const angle = launchAngle(r.kind, r.angle ?? Math.atan2(r.ty - r.sy, r.tx - r.sx));
    const length = Math.hypot(r.tx - r.sx, r.ty - r.sy);
    const start = Math.min(length * .68, muzzle(r.type, r.kind, zoom));
    const x = r.sx + Math.cos(angle) * start, y = r.sy + Math.sin(angle) * start;
    const dx = r.tx - x, dy = r.ty - y;
    const rocket = ['sam', 'javelin', 'rocket'].includes(r.kind);
    const height = Math.min(length * .37, ({ javelin: 68, rocket: 9, sam: 32, flak: 8 })[r.kind] || 0);
    const point = t => [x + dx * t, y + dy * t - 4 * height * t * (1 - t)];
    const [cx, cy] = point(p);
    if (r.t < .095) flash(c, x, y, angle, rocket ? 1.15 : r.kind === 'ap' || r.kind === 'shell' ? 2 : 1);
    if (rocket) {
      for (let j = 9; j >= 1; j--) {
        const t = p - j * .038;
        if (t < 0) continue;
        const [px, py] = point(t);
        puff(c, j, px, py, 2 + j * .67, .7 - .065 * j);
      }
      missile(c, cx, cy, Math.atan2(dy - 4 * height * (1 - 2 * p), dx), r.kind === 'sam' ? .82 : 1);
    } else {
      const [px, py] = point(Math.max(0, p - .24));
      c.save();
      c.strokeStyle = '#ffbb4c';
      c.lineWidth = r.kind === 'flak' ? 1.6 : 3;
      c.beginPath(); c.moveTo(px, py); c.lineTo(cx, cy); c.stroke();
      box(c, cx - 2, cy - 2, 5, 4, '#fffbd9');
      c.restore();
      if (r.kind !== 'flak') puff(c, 1, x, y - p * 8, 6 + p * 8, .55 * (1 - p));
    }
  }

  function puff(c, variant, x, y, r, alpha, dark = false) {
    if (alpha <= 0 || r < 1) return;
    const img = cached('puff:' + [variant % 5, dark], ctx => {
      const rng = randomStream(variant % 5);
      const tones = dark ? ['#3e3643', '#5b4c4d', '#81685b', '#987761']
        : ['#777e83', '#9ba0a0', '#c8cbc2', '#eeeada'];
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4, k = 4 + rng() * 2;
        const dx = 13 + Math.cos(a) * k, dy = 13 + Math.sin(a) * k * .8;
        oval(ctx, dx, dy, 6, 6, tones[0]);
        oval(ctx, dx - 1, dy - 1, 5, 5, tones[1]);
      }
      oval(ctx, 12, 11, 9, 8, tones[2]);
      oval(ctx, 8, 10, 5, 4, tones[2]);
      oval(ctx, 10 + rng() * 4, 7, 6, 4, tones[3]);
      box(ctx, 5, 9, 4, 2, tones[3]);
    }, 26, 26);
    c.save();
    c.globalAlpha *= limit(alpha);
    c.drawImage(img, Math.round(x - r), Math.round(y - r), 2 * r, 2 * r);
    c.restore();
  }

  function crater(c, cr) {
    const variant = Math.abs(Math.floor(cr.x * 13 + cr.y)) % 8;
    const img = cached('pit:' + variant, ctx => {
      const rng = randomStream('pit' + variant);
      // Offset the rim and inner shadow for consistent upper-left lighting.
      oval(ctx, 25, 26, 19, 14, '#39273859');
      for (let i = 0; i < 38; i++) {
        const a = i * 2.4, d = 13 + rng() * 4;
        const x = 24 + Math.cos(a) * d, y = 24 + Math.sin(a) * d * .76;
        oval(ctx, x, y, 3, 3, '#593d39');
        oval(ctx, x - 1, y - 1, 3, 2, i % 3 ? '#986042' : '#bf8150');
      }
      oval(ctx, 24, 24, 15, 11, '#d89d62');
      oval(ctx, 24, 23, 15, 11, '#694039');
      oval(ctx, 24, 22, 13, 9, '#332632');
      oval(ctx, 25, 25, 11, 6, '#493037');
      for (let i = 0; i < 58; i++) {
        const a = i * 2.4, d = i < 36 ? 15 + rng() * 9 : rng() * 10;
        const x = 24 + Math.cos(a) * d, y = 24 + Math.sin(a) * d * .79;
        box(ctx, x, y, 1 + rng() * 2, 2, d > 13 ? '#493132' : '#241e2b');
        if (d > 13 && i % 3) box(ctx, x, y - 1, 2, 1, '#e4ae69');
      }
    }, 50, 50);
    const r = cr.r * 1.48;
    c.drawImage(img, cr.x - r, cr.y - r, 2 * r, 2 * r);
  }

  function ejecta(c, cr, now) {
    const age = now - cr.at;
    if (!(age >= 0 && age < 3.6)) return;
    for (let i = 0; i < 7; i++) {
      const t = limit((age - .12) / (2.3 + i * .19));
      const x = cr.x + Math.cos(i * 2.4) * cr.r * (.5 + t) + t * 18;
      const y = cr.y + Math.sin(i * 2.4) * cr.r * .67 - t * cr.r * 1.8;
      puff(c, i, x, y, cr.r * (.45 + t * .75), .58 * limit(t * 10) * (1 - t) ** 2, true);
    }
    if (age > .95) return;
    for (let i = 0; i < 19; i++) {
      const t = age / (.48 + (i % 7) * .075);
      if (t >= 1) continue;
      const a = i * 2.4, r = t * cr.r * (1.45 + i % 5 * .55);
      const x = cr.x + Math.cos(a) * r;
      const y = cr.y + Math.sin(a) * r * .75 - cr.r * (1 + i % 4 * .39) * 4 * t * (1 - t);
      box(c, x, y, 3 + i % 3, 3, '#37252f');
      box(c, x, y, 2, 1, i % 3 ? '#de9a58' : sun);
    }
  }

  function driftingSmoke(c, game, cloud) {
    const r = cloud.radius, age = cloud.maxT - cloud.t;
    const t = limit(age / cloud.maxT);
    const opacity = limit(2 * (1 - t));
    const core = game.smokeCore(cloud);
    const phase = cloud.x * .13 + cloud.y;
    // A dense LOS core surrounded by wisps that keep drifting as it clears.
    puff(c, 0, cloud.x, cloud.y, core, .86 * opacity);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + phase + age * .045;
      const distance = r * (.32 + i % 3 * .14 + t * .27);
      const drift = t * t * (1 + .15 * (i % 5));
      const x = cloud.x + Math.cos(a) * distance + drift * r * .54;
      const y = cloud.y + Math.sin(a) * distance - drift * r * .37;
      const radius = r * (.42 + .08 * Math.sin(i + age * 1.3) + .15 * t);
      puff(c, i, x, y, radius, (.61 + .1 * (i % 3)) * opacity ** 1.6 * limit(1.3 - drift * .55));
    }
  }

  function bomb(c, x, y, time) {
    if (time < 0 || time > .54) return;
    const t = time / .54, height = t * (165 - 47 * t);
    c.save();
    c.translate(x - height * .28, y - height);
    c.rotate(-.27);
    box(c, -2, -23, 4, 19, '#fff1ae77');
    box(c, -1, -16, 2, 13, '#ffbe49');
    box(c, -4, -9, 8, 3, ink);
    box(c, -3, -7, 6, 11, ink);
    box(c, -2, -6, 2, 8, '#a7b9b2');
    box(c, -2, 2, 4, 3, sun);
    c.restore();
  }

  function effects(c, game, airborne) {
    for (const cr of game.craters) ejecta(c, cr, game.elapsed);
    for (const p of game.particles) {
      const t = 1 - p.t / p.maxT;
      const r = p.r + (p.maxR - p.r) * t;
      c.save();
      c.globalAlpha = Math.min(1, (1 - t) * 2);
      if (p.ring) {
        for (let i = 0; i < 32; i++) {
          const a = i * Math.PI / 16;
          box(c, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 3, 3, p.color);
        }
      } else {
        const frame = Math.min(7, Math.floor(t * 8));
        const blast = cached('blast:' + frame, ctx => {
          const rng = randomStream('boom' + frame);
          for (let i = 0; i < 8; i++) {
            const x = 24 + (rng() - .5) * 26, y = 32 - rng() * frame * 3;
            oval(ctx, x, y, 2 + frame, 2 + frame, i % 2 ? '#504050' : '#725754');
          }
          fire(ctx, 24, 35 - frame, 4 + 9 * Math.sin((frame + 1) * Math.PI / 9), frame);
          for (let i = 0; i < 12; i++) box(ctx, rng() * 46, rng() * 42, 2, 2, '#ffe466');
        }, 48, 48);
        const d = Math.max(14, p.maxR * 1.6);
        c.drawImage(blast, p.x - d / 2, p.y - d * .7, d, d);
      }
      c.restore();
    }
    // Flying bodies cross the fireball, still behind smoke screens.
    for (const s of airborne) {
      c.save();
      c.translate(s.x, s.y);
      casualty(c, s, game);
      c.restore();
    }
    for (const cloud of game.smokes) driftingSmoke(c, game, cloud);
  }

  function aircraft(team) {
    return cached('air:' + team, c => {
      const p = uniforms[team];
      for (let i = 0; i < 2; i++) {
        c.save();
        c.translate(0, 11);
        if (i) c.scale(1, -1);
        for (let y = 0; y < 10; y++) {
          box(c, 7, y, 13 - y, 1, p.k);
          box(c, 8, y, 10 - y, 1, y > 6 ? p.b : '#b0bbc1');
          if (y < 6) box(c, 1, y, 8 - y, 1, p.k);
          if (y < 5) box(c, 2, y, 6 - y, 1, p.b);
        }
        box(c, 4, 0, 16, 3, p.k);
        box(c, 5, 0, 14, 2, '#a2bdce');
        box(c, 12, 0, 4, 1, p.a);
        c.restore();
      }
      box(c, 16, 10, 6, 2, '#eef3d9');
      box(c, 0, 9, 3, 4, '#ff8434');
      box(c, 1, 10, 3, 2, '#ffda4b');
    }, 22, 22);
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w + 3 && b.x < a.x + a.w + 3 &&
      a.y < b.y + b.h + 3 && b.y < a.y + a.h + 3;
  }

  class PixelFront {
    constructor() {
      this.airborne = [];
      this.fullBadges = new Set();
      this.plates = new Map();
      this.labels = [];
      const header = surface(496, 76);
      banner(header);
      const sky = surface(480, 270);
      const rng = randomStream('valley');
      skyline(sky, dusk, rng, 237, 55);
      box(sky, 0, 236, 480, 34, ink);
      for (let i = 0; i < 120; i++) {
        const x = rng() * 480;
        stamp(sky, pine, x, 244, 1 + Math.floor(rng() * 3));
      }
      box(sky, 0, 0, 480, 270, '#171f3f55');
      document.getElementById('start-overlay').style.setProperty('--pixel-sky', 'url(' + sky.canvas.toDataURL() + ')');
      header.canvas.id = 'pixel-horizon';
      header.canvas.setAttribute('aria-hidden', 'true');
      document.getElementById('ridge').after(header.canvas);
      for (const card of document.querySelectorAll('.mode-card')) {
        const art = vignette(card.dataset.mode);
        art.className = 'pixel-card';
        art.setAttribute('aria-hidden', 'true');
        card.querySelector('canvas').after(art);
      }
    }

    ground(c, game, width, height) {
      if (game.map !== this.map) {
        this.map = game.map;
        this.base = terrain(game.map, game.mapSeed, width, height);
        const mini = surface(game.miniCanvas.width, game.miniCanvas.height);
        mini.imageSmoothingEnabled = true;
        mini.drawImage(this.base, 0, 0, mini.canvas.width, mini.canvas.height);
        box(mini, 0, 0, mini.canvas.width, mini.canvas.height, '#fff2c050');
        this.mini = mini.canvas;
      }
      c.drawImage(this.base, 0, 0, width, height);
    }

    // Both the tap handler and the renderer read these final rectangles.
    layoutPlates(game) {
      this.plates.clear();
      this.labels.length = 0;
      const showAll = game.cmdViewMode !== 'off' && game.spectateNoFog;
      this.fullBadges.clear();
      const k = Math.min(1.65, Math.max(.83, 1.12 / game.cam.zoom));
      for (const s of game.soldiers) {
        if (s.embarked || (!s.blast && !s.state.startsWith('wounded')) ||
            (s.team === 'red' && !showAll && !game.isSoldierSpottedByTeam(s, 'blue'))) continue;
        if (s.blast) {
          this.labels.push({ x: s.x - 16, y: s.y - s.blast.height - 16, w: 32, h: s.blast.height + 16 });
          continue;
        }
        const badge = { x: s.x - 6 * k, y: s.y - 16 - 6 * k, w: 26 * k, h: 14 * k };
        if (game.cam.zoom >= 1.35 && !this.labels.some(r => overlaps(r, badge))) this.fullBadges.add(s);
        else badge.w = 12 * k;
        this.labels.push(badge);
      }
      for (const sq of game.squads) {
        if (sq.dead || sq.embarkedVehicleId || (sq.team === 'red' && !showAll && !sq.spotted)) continue;
        const rect = game.getSquadPlateRect(sq);
        const start = rect.y;
        for (let i = 0; i < 3; i++) {
          const hit = this.labels.find(r => overlaps(rect, r));
          if (!hit) break;
          const top = hit.y - rect.h - 4;
          if (top < 0 || start - top > 3.2 * rect.h) break;
          rect.y = top;
          rect.cy = top + rect.h / 2;
          rect.lifted = true;
        }
        this.plates.set(sq, rect);
        this.labels.push(rect);
      }
    }

    fitLabel(x, y, w, h) {
      const rect = { x, y, w, h };
      if (this.labels.some(r => overlaps(rect, r))) return false;
      this.labels.push(rect);
      return true;
    }

    aircraft(c, team) { c.drawImage(aircraft(team), -29, -29, 58, 58); }

    drone(c, team, time) {
      const p = uniforms[team];
      for (const dx of [-1, 1]) {
        for (const dy of [-1, 1]) {
          box(c, dx * 5 - 3, dy * 5 - 3, 6, 6, p.a);
          const vertical = Math.floor(time * 16) % 2;
          box(c, dx * 8 - (vertical ? 1 : 6), dy * 8 - (vertical ? 6 : 1), vertical ? 2 : 12, vertical ? 12 : 2, ink);
          box(c, dx * 8 - 1, dy * 8 - 1, 3, 3, sun);
        }
      }
      box(c, -5, -5, 10, 10, ink);
      box(c, -3, -4, 6, 8, p.b);
      box(c, -2, -3, 4, 3, p.c);
    }

    scenery(c, game) { scenery(c, game); }
    unit(c, s, zoom, selected, now) {
      c.save();
      unit(c, s, zoom, selected, now);
      c.restore();
      hitSpray(c, s, now);
    }

    casualty(c, s, game) {
      if (s.bloodTrail) {
        const showAll = game.cmdViewMode !== 'off' && game.spectateNoFog;
        c.save();
        for (const drop of s.bloodTrail) {
          const t = game.elapsed - drop.at;
          if (t >= 15 || (s.team === 'red' && !showAll && !game.isWorldPointVisibleToBlue(drop.x, drop.y))) continue;
          c.globalAlpha = .85 * limit((15 - t) / 5);
          box(c, drop.x, drop.y, 5, 3, crimson);
          box(c, drop.x - 2, drop.y + 4, 2, 2, blood);
        }
        c.restore();
      }
      if (s.blast) {
        this.airborne.push(s);
        return true;
      }
      if (s.state === 'alive' && !(game.elapsed - s.landedAt < .48)) return false;
      c.save();
      c.translate(s.x, s.y);
      casualty(c, s, game);
      c.restore();
      return true;
    }

    bomb(c, x, y, time) { bomb(c, x, y, time); }
    crater(c, cr) { crater(c, cr); }
    effects(c, game) { effects(c, game, this.airborne); }
    truck(c, team) { c.drawImage(chassis(team, 'supply', 0), -15, -10, 31, 21); }
    projectile(c, r, zoom) { projectile(c, r, zoom); }
    missile(c, x, y, angle) { missile(c, x, y, angle, 1.35); }
    tracer(c, tr, zoom) { tracer(c, tr, zoom); }
    sight(c, s, zoom, now) { sight(c, s, zoom, now); }
    portrait(c, s, now, kind) { portrait(c, s, now, kind); }
    copyIcon(type, team, factionId) {
      const icon = this.icon(type, team, factionId);
      const copy = icon.cloneNode();
      copy.getContext('2d').drawImage(icon, 0, 0);
      copy.setAttribute('aria-hidden', 'true');
      return copy;
    }

    icon(type, team, factionId = 'west') {
      return barrels[type] ? vehicleProfile({ team, type, factionId }) : infantryIcon(type, team, factionId);
    }
  }

  window.PixelFront = PixelFront;
})();
