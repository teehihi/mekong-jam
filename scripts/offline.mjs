// Bản thử độc lập. Dùng lại JS/CSS của dist, nhúng hình và phông để mở bằng file://.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const root = resolve('dist');
const read = name => readFileSync(join(root, name), 'utf8');
const mime = { '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };

function dataURL(path) {
  const type = mime[extname(path)];
  if (!type) throw Error('Chưa hỗ trợ nhúng ' + path);
  return 'data:' + type + ';base64,' + readFileSync(path).toString('base64');
}

const art = {};
for (const folder of ['boats', 'map', 'props', 'sfx', 'music']) {
  const base = join(root, 'assets', folder);
  for (const file of readdirSync(base, { recursive: true })) {
    if (extname(file) in mime) art[folder + '/' + file.replaceAll('\\', '/')] = dataURL(join(base, file));
  }
}
const notices = readdirSync(join(root, 'licenses')).map(f => read('licenses/' + f)).join('\n');
const html = read('index.html')
  .replace(/(href|src)="(\.\/assets\/[^"]+\.(?:png|webp|svg))"/g, (_, attr, url) =>
    attr + '="' + dataURL(join(root, url)) + '"')
  .replace(/<link rel="stylesheet"[^>]* href="([^"]+)">/, (_, path) => {
    const css = read(path).replace(/url\(["']?([^"')]+)["']?\)/g, (_, file) =>
      'url("' + (file.startsWith('data:') ? file : dataURL(resolve(root, 'assets', file))) + '")');
    return '<style>' + css + '</style>';
  })
  .replace(/<script type="module"[^>]* src="([^"]+)"><\/script>/, (_, path) =>
    '<script id="embedded-art" type="application/json">' + JSON.stringify(art) + '</script>\n' +
    '<script type="module">' + read(path).replace(/<\/script/gi, '<\\/script') + '</script>')
  .replace('</head>', () => '<!--\n' + notices.replaceAll('--', '—') + '\n-->\n</head>');

if (/\b(?:src|href)="\.\//.test(html) || !html.includes('id="embedded-art"')) {
  throw Error('Bản thử còn phụ thuộc tệp khác');
}
mkdirSync('offline', { recursive: true });
writeFileSync('offline/Mekong-Jam-Play.html', html);
console.log('Mở offline/Mekong-Jam-Play.html trong trình duyệt để chơi thử.');
