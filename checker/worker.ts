import { checkLevel } from '../src/check-level.ts';

self.onmessage = ({ data }) => {
  let level;
  try {
    level = JSON.parse(data.text);
    self.postMessage({ level, ...checkLevel(level, data.limit) });
  } catch (e) {
    self.postMessage({ level, error: e instanceof SyntaxError ? 'Sai cú pháp JSON. Kiểm tra dấu phẩy và dấu ngoặc.' : String(e).replace(/^Error: /, '') });
  }
};
