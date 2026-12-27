// Shortcuty 的公开签名端点对部分 HTTP/1.1 客户端会被 Cloudflare 拦截；
// 这个最小客户端使用 Node 内置 HTTP/2，与 Cherri v3 的原生 Go 客户端同样可成功签名。
import fs from 'node:fs';
import http2 from 'node:http2';
import zlib from 'node:zlib';

const [, , input, output, endpoint = 'https://sign.shortcuty.app/sign'] = process.argv;
if (!input || !output) { console.error('用法: node sign_request.mjs 待签名.shortcut 已签名.shortcut'); process.exit(2); }
const xml = fs.readFileSync(input, 'utf8');
const body = Buffer.from(JSON.stringify({ shortcutName: '发送到iCloud手机发送', shortcut: xml }), 'utf8');

function signOnce() {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint);
    const client = http2.connect(url.origin);
    let req, settled = false;
    const finish = (fn, value) => { if (settled) return; settled = true; try { client.close(); } catch {} fn(value); };
    client.on('error', (e) => finish(reject, e));
    req = client.request({
      ':method': 'POST', ':path': url.pathname + url.search,
      'content-type': 'application/json', 'user-agent': 'cherri/v3.0.0',
      'accept': '*/*', 'content-length': String(body.length),
    });
    let headers = {}, chunks = [];
    req.on('response', (h) => { headers = h; });
    req.on('data', (c) => chunks.push(c));
    req.on('error', (e) => finish(reject, e));
    req.setTimeout(100000, () => { req.close(); finish(reject, new Error('签名请求超时')); });
    req.on('end', () => {
      let raw = Buffer.concat(chunks);
      try {
        if (headers['content-encoding'] === 'gzip') raw = zlib.gunzipSync(raw);
        else if (headers['content-encoding'] === 'br') raw = zlib.brotliDecompressSync(raw);
        else if (headers['content-encoding'] === 'deflate') raw = zlib.inflateSync(raw);
      } catch (e) { finish(reject, new Error('无法解压签名服务响应: ' + e.message)); return; }
      if (headers[':status'] !== 200) { finish(reject, new Error(`HTTP ${headers[':status']}: ${raw.subarray(0, 160).toString('utf8').replace(/\s+/g, ' ')}`)); return; }
      if (raw.length < 8 || raw.subarray(0, 5).toString('latin1') !== 'AEA1\0') { finish(reject, new Error('响应不是 AEA1 签名容器: ' + (headers['content-type'] || '未知类型'))); return; }
      finish(resolve, raw);
    });
    req.end(body);
  });
}

let last;
for (let i = 0; i < 3; i++) {
  try {
    const signed = await signOnce();
    fs.writeFileSync(output, signed, { mode: 0o600 });
    console.log(`签名成功: ${signed.length} 字节，AEA1 容器。`);
    process.exit(0);
  } catch (e) { last = e; console.error(`第 ${i + 1} 次签名请求失败: ${e.message}`); if (i < 2) await new Promise((r) => setTimeout(r, 2000 * (i + 1))); }
}
console.error('签名未完成: ' + last.message); process.exit(1);