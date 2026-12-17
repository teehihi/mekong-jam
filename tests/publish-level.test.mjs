import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publishLevel } from '../src/publish-level.server.mjs';

const origin = 'https://mekong-jam-level-studio.vercel.app';
const secrets = { key: 'test-key-only-16', githubToken: 'test-only' };
const level = { id: 6, name: 'Bến mới', hint: '', rows: ['yyy','...'], dockCapacity: 5 };
function request(data, key = secrets.key, sender = origin) {
  return new Request(origin + '/api/publish-level', {
    method: 'POST', headers: { Origin: sender, Authorization: 'Bearer ' + key },
    body: JSON.stringify(data),
  });
}
const never = () => { assert.fail('Không được gọi GitHub khi bị từ chối'); };

test('Chỉ admin từ Studio mới gửi được; bảo vệ năm màn đóng gói', async () => {
  assert.equal((await publishLevel(request(level, 'wrong'), secrets, never)).status, 401);
  assert.equal((await publishLevel(request(level, secrets.key, 'https://other.example'), secrets, never)).status, 403);
  assert.equal((await publishLevel(request(level), {}, never)).status, 503);
  assert.equal((await publishLevel(request(level), { ...secrets, key: 'test-short' }, never)).status, 503);
  assert.equal((await publishLevel(request({ ...level, id: 5 }), secrets, never)).status, 409);
  assert.equal((await publishLevel(request({ ...level, rows: ['yy'] }), secrets, never)).status, 422);
});

test('Xuất bản JSON hợp lệ đúng một file, đúng nhánh, có SHA chống ghi đè đồng thời', async () => {
  const calls = [];
  const github = async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1) return Response.json({ sha: 'file-sha' });
    return Response.json({ commit: { html_url: 'https://github.com/teehihi/mekong-jam/commit/new' } }, { status: 200 });
  };
  const response = await publishLevel(request(level), secrets, github);
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /level-feed\/06\.json\?ref=mekong-level-studio$/);
  assert.equal(calls[1].options.method, 'PUT');
  const body = JSON.parse(calls[1].options.body);
  assert.equal(body.branch, 'mekong-level-studio');
  assert.equal(body.sha, 'file-sha');
  assert.deepEqual(JSON.parse(Buffer.from(body.content, 'base64').toString()), level);
});

test('Xoá chỉ màn online đúng bản đã chọn và giữ SHA cho GitHub', async () => {
  const remove = data => new Request(origin + '/api/publish-level', {
    method: 'DELETE', headers: { Origin: origin, Authorization: 'Bearer ' + secrets.key },
    body: JSON.stringify(data),
  });
  assert.equal((await publishLevel(remove({ ...level, id: 5 }), secrets, never)).status, 409);
  const mockGithub = saved => async (_url, options) => {
    if (!options.method) return Response.json({
      sha: 'version-before-delete', content: Buffer.from(JSON.stringify(saved)).toString('base64'),
    });
    assert.equal(saved, level, 'Không được xoá phiên bản đã đổi sau khi mở tool');
    assert.equal(options.method, 'DELETE');
    const data = JSON.parse(options.body);
    assert.equal(data.branch, 'mekong-level-studio');
    assert.equal(data.sha, 'version-before-delete');
    assert.equal(data.content, undefined);
    return Response.json({ commit: { html_url: 'https://github.com/teehihi/mekong-jam/commit/delete' } });
  };
  assert.equal((await publishLevel(remove(level), secrets, mockGithub({ ...level, name: 'Bản sửa mới' }))).status, 409);
  assert.equal((await publishLevel(remove(level), secrets, mockGithub(level))).status, 200);
});
