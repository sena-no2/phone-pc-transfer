'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const projectRoot = path.resolve(__dirname, '..');
const serverEntry = path.join(projectRoot, 'src', 'server.cjs');
const accessEntry = path.join(projectRoot, 'src', 'access.cjs');
const iconEntry = path.join(projectRoot, 'src', 'apple-touch-icon.png');
const faviconEntry = path.join(projectRoot, 'src', 'favicon.ico');

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
}

function startServer(env) {
  const child = spawn(process.execPath, [serverEntry], { cwd: projectRoot, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  child.captured = { stdout: '', stderr: '' };
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => { child.captured.stdout += chunk; });
  child.stderr.on('data', (chunk) => { child.captured.stderr += chunk; });
  return child;
}

async function waitForExit(child, timeoutMs = 5000) {
  if (child.exitCode !== null || child.signalCode !== null) return child.exitCode;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('子进程退出超时')), timeoutMs);
    child.once('exit', (code) => { clearTimeout(timer); resolve(code); });
  });
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill();
  await waitForExit(child);
}

async function waitUntilReady(child, base) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('服务提前退出，退出码 ' + child.exitCode);
    try {
      const response = await fetch(base + '/apple-touch-icon.png');
      if (response.status === 200) { await response.arrayBuffer(); return; }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  throw new Error('等待服务启动超时');
}

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const body = Buffer.from(await response.arrayBuffer());
  return { status: response.status, headers: response.headers, body, text: body.toString('utf8') };
}

function jsonRequest(method, payload) {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
}

test('可移植服务：双端收发、记录、重建与敏感日志隔离', async () => {
  const temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'phone-pc-transfer-test-'));
  const dataDir = path.join(temp, '运行数据');
  const inbox = path.join(temp, '接收文件');
  const port = await freePort();
  const env = { ...process.env, TRANSFER_DATA_DIR: dataDir, TRANSFER_INBOX: inbox, TRANSFER_PORT: String(port), TRANSFER_LISTEN_HOST: '127.0.0.1', TRANSFER_PRINT_PRIVATE_URLS: '1' };
  delete env.TRANSFER_PHONE_TOKEN; delete env.TRANSFER_ADMIN_TOKEN;
  let active = null;
  try {
    active = startServer(env);
    const base = `http://127.0.0.1:${port}`;
    await waitUntilReady(active, base);
    const firstProcess = active;
    const configFile = path.join(dataDir, '连接配置.json');
    const historyFile = path.join(dataDir, '收发记录.json');
    const outbox = path.join(dataDir, '待手机接收');
    const serviceLog = path.join(dataDir, '服务日志.txt');
    const initialConfigRaw = await fsp.readFile(configFile, 'utf8');
    const cfg = JSON.parse(initialConfigRaw);
    const { phone, admin } = cfg;
    for (const secret of [phone, admin]) { assert.equal(typeof secret, 'string'); assert.ok(secret.length >= 32); }
    assert.notEqual(phone, admin);
    assert.equal(cfg.port, port); assert.equal(cfg.inbox, inbox); assert.equal(cfg.listenHost, '127.0.0.1');
    assert.ok(firstProcess.captured.stdout.includes('/p/' + phone));
    assert.ok(firstProcess.captured.stdout.includes('/a/' + admin));
    assert.equal(firstProcess.captured.stderr, '');
    assert.ok(fs.existsSync(outbox)); assert.ok(fs.existsSync(inbox));
    const phoneBase = `${base}/p/${phone}`;
    const pcBase = `${base}/a/${admin}`;

    // Public icon and token gate.
    const icon = await request(base + '/apple-touch-icon.png');
    assert.equal(icon.status, 200); assert.equal(icon.headers.get('content-type'), 'image/png');
    assert.ok(icon.body.equals(await fsp.readFile(iconEntry)));
    // The browser icon is a distinct opaque asset, never the translucent home-screen PNG.
    const finalIcon = await request(base + '/apple-touch-icon-berry-glow.png');
    assert.equal(finalIcon.status, 200); assert.equal(finalIcon.headers.get('content-type'), 'image/png'); assert.ok(finalIcon.body.equals(icon.body));
    const favicon = await request(base + '/favicon.ico?v=7');
    assert.equal(favicon.status, 200); assert.equal(favicon.headers.get('content-type'), 'image/x-icon');
    assert.ok(favicon.body.equals(await fsp.readFile(faviconEntry)));
    assert.ok(!favicon.body.equals(icon.body));
    for (const denied of ['/', '/p', '/p/wrong', '/a/' + phone]) assert.equal((await request(base + denied)).status, 404);
    const deniedPost = await request(base + '/p/wrong/send', { method: 'POST', body: Buffer.from('no') });
    assert.equal(deniedPost.status, 404);
    const phonePage = await request(phoneBase);
    assert.ok(phonePage.text.includes('<title>红豆传输</title>')); assert.ok(phonePage.text.includes('<meta name="apple-mobile-web-app-title" content="豆传">')); assert.ok(phonePage.text.includes('<meta name="application-name" content="豆传">'));
    assert.equal(phonePage.status, 200); assert.ok(phonePage.text.includes('发送到电脑')); assert.ok(phonePage.text.includes('红豆传输')); assert.ok(phonePage.text.includes('<link rel="icon" type="image/x-icon" href="/favicon.ico?v=7">')); assert.ok(phonePage.text.includes('<link rel="apple-touch-icon" sizes="180x180" type="image/png" href="/apple-touch-icon-berry-glow.png">'));
    assert.equal(phonePage.headers.get('cache-control'), 'no-store'); assert.equal(phonePage.headers.get('x-content-type-options'), 'nosniff'); assert.equal(phonePage.headers.get('referrer-policy'), 'no-referrer');
    const adminPage = await request(pcBase);
    assert.equal(adminPage.status, 200); assert.ok(adminPage.text.includes('发送到手机')); assert.ok(adminPage.text.includes('<link rel="icon" type="image/x-icon" href="/favicon.ico?v=7">')); assert.ok(adminPage.text.includes('<title>红豆传输</title>')); assert.ok(adminPage.text.includes('<meta name="apple-mobile-web-app-title" content="豆传">'));

    // Phone sends a text message; the file starts with its text followed by time and random suffix.
    const textBody = '会议链接 https://example.invalid/测试\n第二行';
    const textOriginal = '会议链接 测试.txt';
    const sentText = await request(phoneBase + '/send', { method: 'POST', headers: { 'X-Name': encodeURIComponent(textOriginal), 'X-Text-Message': '1', 'Content-Type': 'application/octet-stream' }, body: Buffer.from(textBody, 'utf8') });
    assert.equal(sentText.status, 200); assert.deepEqual(JSON.parse(sentText.text), { name: textOriginal });
    let inboxFiles = await fsp.readdir(inbox); assert.equal(inboxFiles.length, 1);
    const textStored = inboxFiles[0];
    assert.match(textStored, /^会议链接 测试_\d+_[0-9a-f]{8}\.txt$/);
    assert.equal(await fsp.readFile(path.join(inbox, textStored), 'utf8'), textBody);
    let history = JSON.parse(await fsp.readFile(historyFile, 'utf8'));
    assert.equal(history.length, 1); assert.equal(history[0].name, textStored); assert.equal(history[0].from, 'phone'); assert.deepEqual(history[0].hidden, []);
    let phoneHistory = JSON.parse((await request(phoneBase + '/history')).text);
    let pcHistory = JSON.parse((await request(pcBase + '/history')).text);
    assert.deepEqual(phoneHistory, [{ id: history[0].id, name: textStored, kind: 'sent' }]);
    assert.deepEqual(pcHistory, [{ id: history[0].id, name: textStored, kind: 'received' }]);

    // Phone sends a binary file and an unsafe display name: characters are replaced, payload is unchanged.
    const binary = Buffer.from([0, 1, 2, 3, 127, 128, 254, 255, 80, 78, 71]);
    const sentBinary = await request(phoneBase + '/send', { method: 'POST', headers: { 'X-Name': encodeURIComponent('报告:2026?.png'), 'Content-Type': 'application/octet-stream' }, body: binary });
    assert.equal(sentBinary.status, 200); assert.deepEqual(JSON.parse(sentBinary.text), { name: '报告_2026_.png' });
    inboxFiles = (await fsp.readdir(inbox)).sort(); assert.equal(inboxFiles.length, 2);
    const binaryStored = inboxFiles.find((name) => name !== textStored);
    assert.match(binaryStored, /^\d+_[0-9a-f]{8}_报告_2026_\.png$/);
    assert.ok((await fsp.readFile(path.join(inbox, binaryStored))).equals(binary));
    const traversal = await request(phoneBase + '/send', { method: 'POST', headers: { 'X-Name': encodeURIComponent('..\\..\\逃逸?.txt'), 'Content-Type': 'application/octet-stream' }, body: Buffer.from('safe') });
    assert.equal(traversal.status, 200);
    assert.equal(path.dirname(path.resolve(inbox, fs.readdirSync(inbox).find((name) => name.includes('逃逸')))), path.resolve(inbox));
    history = JSON.parse(await fsp.readFile(historyFile, 'utf8')); assert.equal(history.length, 3);
    assert.equal(history[1].name, '报告_2026_.png'); assert.equal(history[1].from, 'phone');
    const invalidName = await request(phoneBase + '/send', { method: 'POST', headers: { 'X-Name': '%E0%A4%A' }, body: Buffer.from('x') });
    assert.equal(invalidName.status, 400); assert.equal(JSON.parse(invalidName.text).error, '文件名无效');
    assert.equal((await fsp.readdir(inbox)).length, 3);

    // Computer sends text and a file to the phone's queue.
    const pcText = '电脑回复：收到';
    const pcTextResponse = await request(pcBase + '/send', { method: 'POST', headers: { 'X-Name': encodeURIComponent('电脑回复 收到.txt'), 'X-Text-Message': '1', 'Content-Type': 'application/octet-stream' }, body: Buffer.from(pcText, 'utf8') });
    assert.equal(pcTextResponse.status, 200); assert.deepEqual(JSON.parse(pcTextResponse.text), { name: '电脑回复 收到.txt' });
    const pcImage = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
    const pcBinaryResponse = await request(pcBase + '/send', { method: 'POST', headers: { 'X-Name': encodeURIComponent('照片.png'), 'Content-Type': 'application/octet-stream' }, body: pcImage });
    assert.equal(pcBinaryResponse.status, 200); assert.deepEqual(JSON.parse(pcBinaryResponse.text), { name: '照片.png' });
    const queued = (await fsp.readdir(outbox)).sort(); assert.equal(queued.length, 2);
    const queuedText = queued.find((name) => name.startsWith('电脑回复 收到_'));
    const queuedImage = queued.find((name) => name.endsWith('_照片.png'));
    assert.match(queuedText, /^电脑回复 收到_\d+_[0-9a-f]{8}\.txt$/); assert.match(queuedImage, /^\d+_[0-9a-f]{8}_照片\.png$/);
    assert.equal(await fsp.readFile(path.join(outbox, queuedText), 'utf8'), pcText);
    assert.ok((await fsp.readFile(path.join(outbox, queuedImage))).equals(pcImage));

    let listed = JSON.parse((await request(phoneBase + '/list')).text); assert.equal(listed.length, 2);
    const itemText = listed.find((item) => item.name === queuedText); const itemImage = listed.find((item) => item.name === '照片.png');
    assert.ok(itemText && itemImage); assert.match(itemText.id, /^[0-9a-f]{24}$/); assert.match(itemImage.id, /^[0-9a-f]{24}$/);
    history = JSON.parse(await fsp.readFile(historyFile, 'utf8'));
    assert.equal(history.at(-1).name, '照片.png'); assert.equal(history.at(-1).from, 'pc'); assert.equal(history.at(-2).name, queuedText);
    const downloadedText = await request(phoneBase + '/download/' + itemText.id);
    assert.equal(downloadedText.status, 200); assert.equal(downloadedText.headers.get('content-type'), 'application/octet-stream');
    assert.equal(downloadedText.headers.get('content-disposition'), "attachment; filename*=UTF-8''" + encodeURIComponent(queuedText));
    assert.equal(downloadedText.text, pcText);
    const previewImage = await request(phoneBase + '/preview/' + itemImage.id);
    assert.equal(previewImage.status, 200); assert.equal(previewImage.headers.get('content-type'), 'image/png'); assert.ok(previewImage.body.equals(pcImage));
    assert.equal((await request(phoneBase + '/preview/' + itemText.id)).status, 415);
    assert.equal((await request(phoneBase + '/download/missing')).status, 404); assert.equal((await request(phoneBase + '/preview/missing')).status, 404);
    pcHistory = JSON.parse((await request(pcBase + '/history')).text);
    assert.equal(pcHistory.find((item) => item.id === history.at(-1).id).kind, 'sent');
    phoneHistory = JSON.parse((await request(phoneBase + '/history')).text);
    assert.equal(phoneHistory.find((item) => item.id === history.at(-1).id).kind, 'received');

    // Deleting a history entry hides it for that side only and never touches files.
    const hiddenId = history[0].id;
    assert.equal((await request(phoneBase + '/history/' + hiddenId, { method: 'DELETE' })).status, 200);
    assert.equal((await request(phoneBase + '/history/' + hiddenId, { method: 'DELETE' })).status, 200);
    assert.equal(JSON.parse((await request(phoneBase + '/history')).text).some((item) => item.id === hiddenId), false);
    assert.ok(JSON.parse((await request(pcBase + '/history')).text).some((item) => item.id === hiddenId));
    assert.ok(fs.existsSync(path.join(inbox, textStored)));
    history = JSON.parse(await fsp.readFile(historyFile, 'utf8')); assert.deepEqual(history[0].hidden, ['phone']);
    assert.equal((await request(pcBase + '/history/' + hiddenId, { method: 'DELETE' })).status, 200);
    history = JSON.parse(await fsp.readFile(historyFile, 'utf8')); assert.deepEqual(history[0].hidden, ['phone', 'pc']); assert.equal(history.length, 5);
    assert.equal((await request(phoneBase + '/history/not-there', { method: 'DELETE' })).status, 404);

    // Removing a pending item deletes only that queued file, not history.
    assert.equal((await request(phoneBase + '/item/' + itemText.id, { method: 'DELETE' })).status, 200);
    assert.equal(fs.existsSync(path.join(outbox, queuedText)), false); assert.ok(fs.existsSync(path.join(outbox, queuedImage)));
    listed = JSON.parse((await request(phoneBase + '/list')).text); assert.deepEqual(listed.map((item) => item.name), ['照片.png']);
    assert.equal(JSON.parse(await fsp.readFile(historyFile, 'utf8')).length, 5);
    assert.equal((await request(phoneBase + '/item/' + itemText.id, { method: 'DELETE' })).status, 404);

    // A second instance on the same port must fail without exposing tokens or corrupting config/history.
    const conflict = startServer(env);
    const conflictCode = await waitForExit(conflict);
    assert.equal(conflictCode, 1); assert.equal(conflict.captured.stdout, '');
    assert.ok(conflict.captured.stderr.includes('已被占用')); assert.ok(!conflict.captured.stderr.includes(phone)); assert.ok(!conflict.captured.stderr.includes(admin));
    assert.equal(await fsp.readFile(configFile, 'utf8'), initialConfigRaw);
    assert.equal(JSON.parse(await fsp.readFile(historyFile, 'utf8')).length, 5);

    // Restart: tokens and history persist; outbox is rescanned; matching is by displayed name.
    await stop(firstProcess); assert.equal(active.exitCode === 0 || active.signalCode !== null, true);
    active = startServer(env); await waitUntilReady(active, base);
    assert.equal(await fsp.readFile(configFile, 'utf8'), initialConfigRaw);
    const restarted = JSON.parse((await request(phoneBase + '/list')).text); assert.equal(restarted.length, 1);
    const expectedRebuiltId = crypto.createHash('sha256').update(queuedImage).digest('hex').slice(0, 24);
    assert.deepEqual(restarted, [{ id: expectedRebuiltId, name: '照片.png' }]);
    // The startup scan derives the ID from the queued filename; the old in-memory random ID is not persisted.
    assert.notEqual(restarted[0].id, itemImage.id);
    const restoredHistory = JSON.parse(await fsp.readFile(historyFile, 'utf8')); assert.equal(restoredHistory.length, 5); assert.deepEqual(restoredHistory[0].hidden, ['phone', 'pc']);
    assert.equal(restoredHistory.filter((item) => item.name === '照片.png').length, 1);
    const rebuiltDownload = await request(phoneBase + '/download/' + restarted[0].id); assert.equal(rebuiltDownload.status, 200); assert.ok(rebuiltDownload.body.equals(pcImage));
    assert.ok(fs.existsSync(path.join(inbox, textStored))); assert.ok(fs.existsSync(path.join(inbox, binaryStored)));
    assert.ok((await fsp.readFile(path.join(inbox, binaryStored))).equals(binary));
    const logText = await fsp.readFile(serviceLog, 'utf8');
    assert.ok(logText.includes('服务已启动')); assert.ok(logText.includes('已被占用')); assert.ok(logText.includes(`:${port}`));
    for (const secret of [phone, admin]) { assert.ok(!logText.includes(secret)); assert.ok(!firstProcess.captured.stdout.length || !logText.includes(firstProcess.captured.stdout.trim())); }
    assert.ok(!logText.includes('/p/') && !logText.includes('/a/'));

    // Owner-only address helper reads the config and prints usable links; it does not add them to the service log.
    const shown = spawn(process.execPath, [accessEntry, '--show'], { cwd: projectRoot, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let shownOut = ''; let shownErr = ''; shown.stdout.setEncoding('utf8'); shown.stderr.setEncoding('utf8'); shown.stdout.on('data', (chunk) => { shownOut += chunk; }); shown.stderr.on('data', (chunk) => { shownErr += chunk; });
    const shownCode = await waitForExit(shown); assert.equal(shownCode, 0); assert.equal(shownErr, '');
    assert.ok(shownOut.includes('/a/' + admin)); assert.ok(shownOut.includes('/p/' + phone)); assert.ok(shownOut.includes('请勿转发'));
    assert.equal(await fsp.readFile(serviceLog, 'utf8'), logText);
  } finally {
    await stop(active);
    await fsp.rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
