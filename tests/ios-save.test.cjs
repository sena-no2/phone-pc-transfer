'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'app.js'), 'utf8');
const rec = { id: 'video-1', title: 'Hongdou-GO.mp4', type: 'video', mime: 'video/mp4', available: true };

function harness(options = {}) {
  const state = { fetchCalls: [], toasts: [], downloads: [], blobUrls: [], revoked: [] };
  const fakeButton = () => ({ isConnected: true, disabled: false, className: '', title: '', type: '', _text: '', _html: '', _class: new Set(), _handlers: {},
    set innerHTML(v) { this._html = v; this._text = ''; }, get innerHTML() { return this._html; },
    appendChild(node) { this._text += node.data || ''; }, setAttribute() {}, removeAttribute() {},
    classList: { add(n) { this._set.add(n); }, remove(n) { this._set.delete(n); }, toggle() {} },
    addEventListener(type, fn) { this._handlers[type] = fn; }, click() { return this._handlers.click ? this._handlers.click() : undefined; } });
  const document = { createTextNode(data) { return { data }; }, createElement(tag) {
    if (tag === 'button') { const b = fakeButton(); b.classList._set = b._class; return b; }
    return { style: {}, upload: '', click() { state.downloads.push({ href: this.href, download: this.download, rel: this.rel }); }, remove() {}, setAttribute() {} };
  }, body: { appendChild() {} } };
  const sandbox = { IS_IOS: true, IS_PC: false, IS_IOS_STANDALONE: !!options.standalone, location: { protocol: options.secure ? 'https:' : 'http:' }, navigator: {}, window: { isSecureContext: !!options.secure }, document, ICONS: { download: '<svg></svg>' },
    L: (zh) => zh, toast: (message, type) => state.toasts.push({ message, type }), friendly: (e) => e && e.message || '操作失败', makeError: (message, extra) => Object.assign(new Error(message), extra || {}), mediaUrl: (r, d) => '/p/t/api/records/' + r.id + '/media' + (d ? '?download=1' : ''),
    fetch: async (url, opts) => { state.fetchCalls.push({ url, opts }); if (options.networkError) throw new Error('network down'); return options.httpError ? { ok: false, status: 500 } : { ok: true, status: 200, blob: async () => Buffer.from('fake-mp4-bytes') }; },
    URL: { createObjectURL(blob) { state.blobUrls.push(blob); return 'blob:mock'; }, revokeObjectURL(url) { state.revoked.push(url); } }, setTimeout(fn) { fn(); return 0; } };
  vm.createContext(sandbox);
  const from = source.indexOf('  function downloadButton(rec) {'), to = source.indexOf('  // ---------- 两端文字预览', from);
  assert.ok(from > 0 && to > from, '找到真实 iOS 下载函数');
  vm.runInContext(source.slice(from, to), sandbox, { filename: 'app.js#ios-download' });
  return { sandbox, state, async tap(r) { sandbox.__rec = r; const b = vm.runInContext('downloadButton(__rec)', sandbox); b.click(); for (let i = 0; i < 24; i++) await new Promise((resolve) => setImmediate(resolve)); return b; } };
}

test('Safari 普通页的视频下载：真实取回原文件并交给同源 Blob 下载，明确保存位置和相册边界', async () => {
  const h = harness({ standalone: false });
  const b = await h.tap(rec);
  assert.match(b._text, /下载原视频到“文件”/, '按钮直说真实去向，不再笼统叫下载到本机');
  assert.equal(h.state.fetchCalls.length, 1); assert.equal(h.state.fetchCalls[0].url, '/p/t/api/records/video-1/media?download=1'); assert.equal(h.state.fetchCalls[0].opts.cache, 'no-store'); assert.equal(h.state.fetchCalls[0].opts.credentials, 'same-origin');
  assert.equal(h.state.downloads.length, 1); assert.equal(h.state.downloads[0].download, 'Hongdou-GO.mp4'); assert.equal(h.state.downloads[0].href, 'blob:mock'); assert.equal(h.state.downloads[0].rel, 'noopener'); assert.equal(h.state.blobUrls[0].toString(), 'fake-mp4-bytes');
  assert.deepEqual(h.state.revoked, ['blob:mock'], '下载交接后释放 Blob URL');
  const last = h.state.toasts.at(-1); assert.equal(last.type, 'success'); assert.match(last.message, /Safari 下载/); assert.match(last.message, /“文件”App 的“下载”/); assert.match(last.message, /不会自动进入相册/); assert.match(last.message, /“存储视频”/); assert.doesNotMatch(last.message, /已保存到相册|已存入相册/);
  assert.equal(b.disabled, false, '完成后恢复按钮');
});

test('主屏幕独立快捷页：不取文件、不触发 Blob 下载或预览，只准确引导去 Safari 下载', async () => {
  const h = harness({ standalone: true });
  const b = await h.tap(rec);
  assert.match(b._text, /如何下载视频/, '独立入口不假称可以直接下载');
  assert.equal(h.state.fetchCalls.length, 0, '只给引导，不先耗流量取整份文件');
  assert.equal(h.state.downloads.length, 0); assert.equal(h.state.blobUrls.length, 0); assert.equal(h.state.revoked.length, 0);
  const last = h.state.toasts.at(-1); assert.equal(last.type, 'warn'); assert.match(last.message, /没有 Safari 的下载界面/); assert.match(last.message, /用 Safari 打开红豆传输/); assert.match(last.message, /下载原视频到[“‘']文件/); assert.match(last.message, /“文件”App 的“下载”/);
  assert.equal(b.disabled, false);
});

test('普通页下载失败如实报错并恢复按钮；普通文件使用同样的“文件”去向', async () => {
  const bad = harness({ standalone: false, httpError: true });
  const b = await bad.tap(rec); assert.equal(bad.state.downloads.length, 0); assert.equal(bad.state.blobUrls.length, 0); const err = bad.state.toasts.at(-1); assert.equal(err.type, 'error'); assert.match(err.message, /无法下载到“文件”/); assert.match(err.message, /HTTP 500/); assert.equal(b.disabled, false);
  const h = harness({ standalone: false }); const doc = { id: 'file-1', title: '会议纪要.txt', type: 'text', mime: 'text/plain' };
  const fileButton = await h.tap(doc); assert.match(fileButton._text, /下载原文件到“文件”/); assert.equal(h.state.downloads[0].download, '会议纪要.txt'); assert.match(h.state.toasts.at(-1).message, /原文件已交给 Safari 下载/);
});
