// Printed illustrations are drawn once and have their own random stream.
(() => {
  'use strict';
  let seed = 7291;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function paper(ctx, strength) {
    const { width, height } = ctx.canvas;
    const sheet = ctx.getImageData(0, 0, width, height);
    for (let i = 0; i < sheet.data.length; i += 4) {
      const shade = (random() - 0.5) * strength;
      for (let j = 0; j < 3; j++) sheet.data[i + j] += shade;
    }
    ctx.putImageData(sheet, 0, 0);
  }

  function line(ctx, path, ink, width = 1, dash = []) {
    ctx.setLineDash(dash);
    ctx.lineWidth = width;
    ctx.strokeStyle = ink;
    ctx.stroke(new Path2D(path));
    ctx.setLineDash([]);
  }

  function disc(ctx, x, y, radius, ink) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }

  // Layered ridge silhouettes and a triangulated radio mast above the tree line.
  function panorama() {
    const c = document.getElementById('ridge').getContext('2d');
    c.scale(2, 2);
    const sky = c.createLinearGradient(0, 0, 0, 120);
    sky.addColorStop(0, '#7b917e');
    sky.addColorStop(.85, '#e9d3a3');
    c.fillStyle = sky;
    c.fillRect(0, 0, 1000, 120);
    disc(c, 765, 58, 32, '#ffcb6f');
    for (let i = 0; i < 64; i++) {
      c.fillStyle = '#faf0cb32';
      c.fillRect(random() * 1000, 15 + random() * 56, 8 + random() * 76, 0.7);
    }
    for (const [i, color] of ['#96a18b', '#758d79', '#506d5f', '#344e43', '#1a342e'].entries()) {
      const ridge = x => 58 + 12 * i + 15 * Math.sin(0.018 * x + i * 2)
        + 7 * Math.sin(x * 0.041 + i) + 3 * Math.sin(x * .112) + 1.6 * Math.sin(x * .41);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, 122);
      for (let x = 0; x <= 1000; x++) c.lineTo(x, ridge(x) + random() * 2);
      c.lineTo(1000, 122);
      c.fill();
      if (i < 2) continue;
      for (let n = 0; n < 490; n++) {
        const x = random() * 1000, y = ridge(x) + 3;
        const h = 3 + i * i * random() * (x > 915 ? 1.75 : .77);
        c.beginPath();
        c.moveTo(x, y - h);
        for (let j = 1; j <= 4; j++) {
          c.lineTo(x + h * (.07 + j * .022), y - h + h * j / 4);
          c.lineTo(x + h * j * .012, y - h + h * j / 4 - 1);
        }
        c.lineTo(x - h * .16, y);
        c.fill();
      }
    }
    const dark = '#172e29';
    line(c, 'M840 104L849 29H851L860 104M850 30V9M846 40H854M844 50H856M832 101L850 23 883 105M785 104L850 29 917 98', dark, 1);
    for (let j = 1; j < 8; j++) {
      const y = 28 + j * 9;
      line(c, 'M' + (850-j) + ' ' + y + 'l' + (j*2+1) + ' 9m-1 -9l-' + (j*2-1) + ' 9', dark, 1.1);
    }
    line(c, 'M842 34h16M841 53h18M846 25v13m8-16v14m-12 11v9m16-10v10', dark, 2);
    disc(c, 850, 9, 2, '#ffd480');
    for (const [x,y] of [[645,38],[671,28],[702,41]]) {
      c.save();
      c.translate(x,y);
      c.fillStyle = dark;
      c.fill(new Path2D('M-10 0L-2 -1L3 -6L5 -6L3 -1L10 0L11 -2L13 -2L12 1L3 2L6 7H4L-2 2L-9 1Z'));
      c.restore();
    }
    const fade = c.createLinearGradient(150, 0, 720, 0);
    fade.addColorStop(0, '#142e29');
    fade.addColorStop(1, '#142e2900');
    c.fillStyle = fade;
    c.fillRect(0, 0, 1000, 120);
    paper(c, 17);
  }

  function sketch(card, index) {
    const c = card.querySelector('canvas').getContext('2d');
    c.scale(2, 2);
    c.fillStyle = '#e7dfc6';
    c.fillRect(0, 0, 260, 87);
    const blue = '#215b87', red = '#ac4630';
    for (let k = 0; k < 4; k++) {
      const ox = (k % 2) * 193 + random() * 70, oy = Math.floor(k / 2) * 92;
      for (let r = 8; r <= 84; r += 6) {
        c.beginPath();
        for (let a = 0; a < 6.45; a += 0.1) {
          const d = r * (1 + .15 * Math.sin(a * 3 + k) + .07 * Math.cos(a * 6 + index));
          c.lineTo(ox + d * Math.cos(a), oy + .73 * d * Math.sin(a));
        }
        c.strokeStyle = '#776a4954';
        c.lineWidth = .7;
        c.stroke();
        if (r === 38) { c.fillStyle = '#657c543a'; c.fill(); }
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = random() * 240, y = random() * 87;
      for (let j = 0; j < 18; j++) disc(c, x + random()*34, y + random()*14, 1.5, '#3c5c404d');
    }
    for (let i = 0; i < 260; i += 22) line(c, 'M' + i + ' 0v87M0 ' + i + 'h260', '#514e3f32', .6);
    const road = ['M-5 71L61 59 113 21 154 36 203 53 265 7', 'M0 47H260',
      'M0 72L65 42 102 43 162 63 262 18', 'M0 0L67 29 104 27 170 69 223 62 260 37'][index];
    line(c,road,'#a5997c',5);
    line(c,road,'#fbf5e0',3);
    const river = ['M143 -5Q150 18 128 41T118 95','M136 -3L116 28 135 56 121 92',
      'M54 -5Q75 16 56 43T65 97','M134 -5Q90 32 136 56T132 97'][index];
    line(c,river,'#719698',3.5);
    line(c,river,'#bad0cb',1.7);
    const node = (x, y, color) => {
      disc(c,x,y,6.4,'#fbf4df');
      disc(c,x,y,5,color);
      disc(c,x,y,2.1,'#fff6da');
    };
    const arrow = (x,y,tx,ty,color) => {
      const d = Math.hypot(tx-x,ty-y);
      c.save();
      c.translate(x,y);
      c.rotate(Math.atan2(ty-y,tx-x));
      line(c,'M0 0h'+(d-8),color,2.7);
      c.translate(d,0);
      c.fillStyle = color;
      c.fill(new Path2D('M0 0L-12 -5L-9 0L-12 5Z'));
      c.restore();
    };
    const unit = (x,y,color) => {
      c.fillStyle = color;
      c.fillRect(x-9,y-6,18,12);
      line(c,`M${x-7} ${y-4}l14 8m0-8l-14 8`,'#fff7df',1.25);
    };
    switch(card.dataset.mode) {
      case 'frontlines':
        line(c,'M118 -3L107 14 143 49 133 66 158 90','#6b523f',1.7,[4,3]);
        for (const [x,y] of [[100,23],[134,47],[154,70]]) {
          arrow(x-55,y+11,x-9,y+2,blue); arrow(x+53,y-11,x+9,y-2,red); node(x,y,'#95631a');
        }
        unit(49,60,blue);unit(190,26,red); break;
      case 'lane':
        for (const y of [20,73]) line(c,'M0 '+y+'h260','#544d3dd0',1.2,[6,4]);
        arrow(64,47,116,47,blue); arrow(196,47,144,47,red);
        node(56,47,blue);node(130,47,'#946423');node(205,47,red);break;
      case 'defense':
        line(c,'M94 4Q146 44 94 86',blue,4);
        line(c,'M85 5Q136 44 85 84',blue,1.6,[3,2]);
        for(const y of [24,46,68]) { arrow(188,y,126,y,red); unit(y===46?93:78,y,blue); }
        break;
      case 'grand':
        line(c,'M135 0L127 21 145 38 110 68 120 87','#65513a',1.6,[4,3]);
        for(const y of [30,61]) {
          unit(65,y,blue); unit(195,y,red);
          arrow(80,y,115,y,blue);arrow(181,y,145,y,red);node(130,y,'#97671d');
        }
        unit(42,47,blue);unit(218,47,red);
        break;
    }
    paper(c,21);
  }

  panorama();
  document.querySelectorAll('#mode-picker .mode-card').forEach(sketch);
})();
