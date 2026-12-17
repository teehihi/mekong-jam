import { createHash, timingSafeEqual } from 'node:crypto';
import { checkLevel } from './check-level.ts';
import { readLevelFeed } from './level-feed.ts';

const STUDIO = 'https://mekong-jam-level-studio.vercel.app';
const GITHUB = 'https://api.github.com/repos/teehihi/mekong-jam/contents';
const BRANCH = 'mekong-level-studio';
const LAST_BUNDLED = 5;


export async function publishLevel(request, secrets, github = fetch) {
  const reply = (status, message, commit) =>
    Response.json({ message, commit }, { status, headers: { 'Cache-Control': 'no-store' } });
  if (request.headers.get('origin') !== STUDIO) return reply(403, 'Chỉ xuất bản từ Level Studio.');
  if (!secrets.key || secrets.key.length < 32 || !secrets.githubToken) {
    return reply(503, 'Chưa cấu hình quyền xuất bản. Tải JSON vẫn hoạt động.');
  }
  const digest = (value) => createHash('sha256').update(value).digest();
  const key = request.headers.get('authorization') ?? '';
  if (!timingSafeEqual(digest(key), digest('Bearer ' + secrets.key))) {
    return reply(401, 'Mã xuất bản không đúng.');
  }
  const remove = request.method === 'DELETE';
  const text = await request.text();
  if (text.length > 12_000) return reply(413, 'File màn quá lớn.');

  // Server kiểm lại luật và lời giải, không tin kết quả do trình duyệt gửi lên.
  let level;
  try {
    const data = JSON.parse(text);
    [level] = readLevelFeed({ version: 1, levels: [data] }, []);
    if (level.id <= LAST_BUNDLED) return reply(409, 'Không thể đổi hoặc xoá Màn 1–5.');
    if (!remove) {
      const checked = checkLevel(level, 180_000);
      if (!checked.path) {
        return reply(422, checked.capped ? 'Chưa xác nhận có đường giải trong giới hạn kiểm.' : 'Màn không có lời giải.');
      }
    }
  } catch {
    return reply(422, 'Màn không hợp lệ hoặc đường giải không thể chơi trong game.');
  }

  const url = GITHUB + '/level-feed/' + String(level.id).padStart(2, '0') + '.json';
  const headers = {
    Authorization: 'Bearer ' + secrets.githubToken,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  // Lấy SHA nếu đang sửa màn đã có. GitHub từ chối ghi nếu file đổi giữa hai yêu cầu.
  try {
    const existing = await github(url + '?ref=' + BRANCH, { headers, signal: AbortSignal.timeout(5000) });
    if (!existing.ok && existing.status !== 404) return reply(502, 'Không đọc được nhánh xuất bản trên GitHub.');
    const saved = existing.ok ? await existing.json() : null;
    if (remove && !saved?.sha) return reply(404, 'Màn này không còn trên GitHub.');
    const serialize = value => JSON.stringify(value, null, 2);
    if (remove) {
      const stored = JSON.parse(Buffer.from(saved.content, 'base64').toString('utf8'));
      const [normalized] = readLevelFeed({ version: 1, levels: [stored] }, []);
      if (serialize(normalized) !== serialize(level)) {
        return reply(409, 'Màn đã thay đổi. Làm mới danh sách rồi xác nhận xoá lại.');
      }
    }
    const response = await github(url, {
      method: remove ? 'DELETE' : 'PUT', headers, signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        branch: BRANCH, sha: saved?.sha,
        message: (remove ? 'Remove' : 'Publish') + ' Mekong Jam level ' + level.id,
        ...(remove ? {} : { content: Buffer.from(serialize(level) + '\n').toString('base64') }),
      }),
    });
    if (response.status === 409 || response.status === 422) {
      return reply(409, 'GitHub chưa nhận thay đổi. Kiểm tra xem màn này vừa được cập nhật chưa rồi thử lại.');
    }
    if (!response.ok) return reply(502, 'Không ghi được màn lên GitHub. Kiểm tra quyền Contents.');
    const { commit } = await response.json();
    const message = remove ? 'Đã xoá Màn ' + level.id + ' trên GitHub. Vercel sẽ cập nhật danh sách.' :
      'Đã lưu Màn ' + level.id + ' lên GitHub. Chờ Vercel cập nhật danh sách màn.';
    return reply(200, message, commit?.html_url);
  } catch {
    return reply(502, 'GitHub chưa phản hồi. Kiểm tra nhánh trước khi thử lại.');
  }
}
