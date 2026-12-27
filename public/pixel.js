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

  function turret(team, heavy) {
    return cached('gun:' + team + heavy, c => {
      const p = uniforms[team];
      box(c, 4, 3, 18, 3, p.k);
      box(c, 9, 4, 12, 1, '#acbec3');
      box(c, 19, 3, 3, 3, ink);
      box(c, 0, 1, 10, 7, p.k);
      box(c, 2, 0, 6, 9, p.k);
      box(c, 1, 2, 8, 5, p.b);
      box(c, 2, 1, 6, 1, p.d);
      box(c, 2, 2, 5, 1, p.c);
      box(c, 2, 3, 3, 3, p.a);
      box(c, 2, 3, 2, 1, p.c);
      if (heavy) box(c, 8, 3, 2, 3, p.c);
    }, 22, 9);
  }

  const motion = new WeakMap();
  function unit(c, s, zoom, selected) {
    const prev = motion.get(s);
    const distance = prev ? Math.hypot(s.x - prev.x, s.y - prev.y) : 0;
    const phase = (prev?.phase || 0) + distance;
    motion.set(s, { x: s.x, y: s.y, phase });
    const step = Math.floor(phase / 5) % 2;
    if (s.spec.role === 'vehicle') {
      const heavy = s.spec.isTank;
      const size = heavy ? 2.35 : s.type === 'technical' ? 1.52 : 1.88;
      c.save();
      c.rotate(s.facing);
      c.scale(size, size);
      box(c, -10, -5, 23, 14, '#10182d77');
      c.drawImage(chassis(s.team, s.type, step), -11, -7);
      if (s.spec.armor && selected) {
        const r = heavy ? 13 : 12;
        box(c, r, -6, 1, 13, sun);
        box(c, r - 1, -8, 1, 2, sun);
        box(c, r - 1, 7, 1, 2, sun);
      }
      if (s.flashTimer > 0) box(c, -10, -5, 20, 10, '#fff9c777');
      c.restore();
      c.rotate(s.turretAngle ?? s.facing);
      const barrel = heavy ? 2.1 : 1.37;
      c.scale(barrel, barrel);
      c.drawImage(turret(s.team, heavy), -5, -4);
    } else {
      const prone = s.suppression >= 65;
      const scale = Math.min(1.9, Math.max(1.24, 1.13 / zoom));
      c.scale(scale, scale);
      box(c, -5, 4, 11, 3, '#1e2d3e66');
      const flip = Math.cos(s.facing) < 0 ? -1 : 1;
      c.scale(flip, prone ? .58 : 1);
      c.drawImage(soldier(s.team, s.type, step, prone), -4, -8);
      if (s.flashTimer > 0) box(c, -3, -8, 7, 3, '#fff4bc');
    }
  }

  function effects(c, game) {
    for (const cloud of game.smokes) {
      c.save();
      c.globalAlpha = Math.min(1, cloud.t / Math.min(2.5, cloud.maxT)) * .8;
      const radius = Math.round(cloud.radius);
      const smoke = cached('smoke:' + radius, ctx => {
        const mid = radius * 1.5;
        for (let i = 0; i < 9; i++) {
          const x = mid + Math.cos(i * 2.4) * radius * .55;
          const y = mid + Math.sin(i * 2.4) * radius * .55;
          oval(ctx, x, y, radius * .62, radius * .58, '#979895');
          oval(ctx, x, y - 5, radius * .59, radius * .52, i % 2 ? '#e7e2cf' : '#c8c9bf');
        }
      }, radius * 3, radius * 3);
      c.drawImage(smoke, cloud.x - radius * 1.5, cloud.y - radius * 1.5);
      c.restore();
    }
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
    unit(c, s, zoom, selected) { unit(c, s, zoom, selected); }
    effects(c, game) { effects(c, game); }
    truck(c, team) { c.drawImage(chassis(team, 'supply', 0), -15, -10, 31, 21); }
    copyIcon(type, team) {
      const icon = this.icon(type, team);
      const copy = icon.cloneNode();
      copy.getContext('2d').drawImage(icon, 0, 0);
      copy.setAttribute('aria-hidden', 'true');
      return copy;
    }

    icon(type, team) {
      return ['abrams', 't90', 't62', 'bmp', 'ifv'].includes(type) ? tankProfile(team)
        : type === 'technical' ? chassis(team, type, 0) : soldier(team, type);
    }
  }

  window.PixelFront = PixelFront;
})();
