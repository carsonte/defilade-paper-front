// Package the pixel edition as one file that also works on a disconnected computer.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'public');
const read = name => fs.readFileSync(path.join(src, name), 'utf8');
const inline = (name, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(path.join(src, name)).toString('base64');
const samples = {};
for (const name of fs.readdirSync(path.join(src, 'audio')).sort()) {
  if (name.endsWith('.mp3')) samples[name.slice(0, -4)] = inline('audio/' + name, 'audio/mpeg');
}
const html = read('index.html')
  .replace('<html ', '<html data-default-style="pixel" ')
  .replace(/<link rel="stylesheet" href="\.\/([\w-]+\.css)"\s*\/>/g, (_, name) => {
    const css = read(name).replace('url(./contours.svg)', () => 'url(' + inline('contours.svg', 'image/svg+xml') + ')');
    return '<style>\n' + css + '\n</style>';
  })
  .replace(/<script src="\.\/([\w-]+\.js)"><\/script>/g, (_, name) => {
    const files = name === 'audio.js' ? 'window.defiladeSamples = ' + JSON.stringify(samples) + ';\n' : '';
    return '<script>\n' + files + read(name).replace(/<\/script/gi, '<\\/script') + '\n</script>';
  });
if (/<(?:link|script) [^>]*(?:src|href)="\.\//i.test(html)) throw Error('Unbundled local resource');
const out = path.join(root, 'dist', 'defilade-pixel.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(out);
