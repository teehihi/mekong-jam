import { build } from 'vite';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { readLevelFeed } from '../src/level-feed.ts';

// IIFE và Worker nội tuyến để mở trực tiếp từ file://.
const result = await build({
  configFile: false, publicDir: false,
  build: { write: false, lib: { entry: 'checker/main.ts', name: 'Checker', formats: ['iife'] } },
});
const js = result[0].output.find(o => o.isEntry).code;
const html = readFileSync('checker/index.html', 'utf8')
  .replace('/*STYLE*/', () => readFileSync('checker/style.css', 'utf8'))
  .replace('/*SCRIPT*/', () => js.replace(/<\/script/gi, '<\\/script'));
mkdirSync('dist-checker', { recursive: true });
writeFileSync('dist-checker/index.html', html);

// Mỗi file xuất từ tool là một màn. Deploy tool mới cũng phát hành JSON mới.
const jsonFiles = directory => readdirSync(directory).filter(name => /^\d+\.json$/.test(name))
  .map(name => JSON.parse(readFileSync(directory + '/' + name, 'utf8')));
const catalog = { version: 1, levels: jsonFiles('level-feed') };
catalog.levels = readLevelFeed(catalog, jsonFiles('levels'));
writeFileSync('dist-checker/levels.json', JSON.stringify(catalog, null, 2) + '\n');
