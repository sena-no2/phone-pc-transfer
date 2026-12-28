'use strict';
/*
 * 红豆传输 0.2.1
 * - 保留旧 /send /history /list /download /preview /item 接口，兼容已有配置与历史。
 * - 新界面使用同源认证前缀下的 /api/*：真实状态、SSE 实时进度、可恢复分批上传、原子提交。
 * - 仅使用 Node.js 内置模块；令牌只在内存与既有配置中，不写服务日志。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');
const { loadSettings } = require('./config.cjs');

const APP_VERSION = '0.2.1';
const MAX_FILE_BYTES = 2 * 1024 ** 3;
const MAX_TOTAL_BYTES = 2 * 1024 ** 3;
const MAX_FILES = 20;
const MAX_TEXT_BYTES = 1024 * 1024;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const LAN_PROBE_GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
const BATCH_TTL_MS = 30 * 60 * 1000;
const RECEIPT_LIMIT = 500;
let settings;
try { settings = loadSettings(); } catch (error) { console.error('互传服务配置错误：' + error.message); process.exit(1); }
const dest = settings.inbox, queue = settings.outbox, historyFile = settings.historyFile;
const phone = settings.phone, admin = settings.admin, port = settings.port;
const stagingRoot = path.join(settings.dataDir, '.upload-staging');
const receiptsFile = path.join(settings.dataDir, '.upload-receipts.json');
const locatorFile = path.join(settings.dataDir, '电脑端设置.json');
fs.mkdirSync(dest, { recursive: true });
fs.mkdirSync(queue, { recursive: true });
fs.rmSync(stagingRoot, { recursive: true, force: true });
fs.mkdirSync(stagingRoot, { recursive: true });

function logService(message) {
  try { fs.appendFileSync(settings.serviceLog, new Date().toISOString() + ' ' + String(message).replace(/[\r\n]+/g, ' ') + '\n', 'utf8'); } catch {}
}
// ---------- 电脑端专属设置：与连接配置、收发记录分开保存，不改变机主原配置字节 ----------
let pcSettings = {};
let pcSettingsReadable = true;
try {
  const raw = fs.readFileSync(locatorFile, 'utf8').replace(/^\uFEFF/, '');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
  pcSettings = parsed;
  if (typeof pcSettings.locatorFolder !== 'string') pcSettings.locatorFolder = '';
} catch (e) {
  pcSettings = {};
  if (e.code !== 'ENOENT') { pcSettingsReadable = false; logService('电脑端设置文件不可读，保留原文件并使用默认定位'); }
}
function accessibleDirectory(folder) { try { return typeof folder === 'string' && !!folder && fs.statSync(folder).isDirectory(); } catch { return false; } }
function locatorState() {
  const folder = typeof pcSettings.locatorFolder === 'string' ? pcSettings.locatorFolder : '';
  return folder ? { custom: true, folder, exists: accessibleDirectory(folder) } : { custom: false, folder: '', exists: false };
}
function normalizeLocatorFolder(input) {
  if (input === null || input === undefined) return '';
  if (typeof input !== 'string') { const e = new Error('文件夹路径格式无效'); e.status = 400; throw e; }
  let value = input.trim();
  if (value.length >= 2 && ((value[0] === '"' && value[value.length - 1] === '"') || (value[0] === "'" && value[value.length - 1] === "'"))) value = value.slice(1, -1).trim();
  if (!value) return '';
  if (value.length > 4000 || /[\u0000-\u001f]/.test(value)) { const e = new Error('文件夹路径过长或包含无效字符'); e.status = 400; throw e; }
  if (process.platform === 'win32' ? !path.win32.isAbsolute(value) : !path.isAbsolute(value)) { const e = new Error('请输入完整路径，例如 D:\\手机接收 或网络共享文件夹'); e.status = 400; throw e; }
  return path.resolve(value);
}
function savePcSettings(next) {
  if (!pcSettingsReadable) { const e = new Error('原电脑端设置文件不可读，未覆盖它；请先检查或移走原文件'); e.status = 500; throw e; }
  const previous = pcSettings; const value = Object.assign({}, previous, next); const temp = locatorFile + '.tmp';
  try { fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 }); fs.renameSync(temp, locatorFile); pcSettings = value; }
  catch (e) { try { fs.unlinkSync(temp); } catch {} throw e; }
}
function explorerFolder(folder, custom) {
  const meta = { custom: !!custom, mode: 'folder', target: folder };
  if (process.env.TRANSFER_NO_SHELL === '1') return Object.assign({ ok: true, launched: false, reason: 'test-mode' }, meta);
  const child = spawn('explorer.exe', [folder], { detached: true, stdio: 'ignore', windowsHide: false }); child.unref();
  return Object.assign({ ok: true, launched: true }, meta);
}
function explorerSelect(file) {
  const meta = { custom: false, mode: 'file', target: file };
  if (process.env.TRANSFER_NO_SHELL === '1') return Object.assign({ ok: true, launched: false, reason: 'test-mode' }, meta);
  const child = spawn('explorer.exe', ['/select,' + file], { detached: true, stdio: 'ignore' }); child.unref();
  return Object.assign({ ok: true, launched: true }, meta);
}
function shaId(text) { return crypto.createHash('sha256').update(text).digest('hex').slice(0, 24); }

// ---------- Legacy history: load without clearing a damaged file ----------
let historyHealthy = true;
let history = [];
try {
  const raw = fs.readFileSync(historyFile, 'utf8').replace(/^\uFEFF/, '');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('not an array');
  history = parsed.filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.name === 'string');
  for (const rec of history) {
    if (!Array.isArray(rec.hidden)) rec.hidden = [];
    if (rec.from !== 'phone' && rec.from !== 'pc') rec.from = 'phone';
  }
} catch (e) {
  if (e.code === 'ENOENT') { history = []; }
  else {
    historyHealthy = false;
    history = [];
    console.error('收发记录读取失败，已保留原文件并禁止覆盖:', e.message);
    logService('历史记录文件不可读，服务以只读保护状态运行');
  }
}

// ---------- Outgoing queue (files staged for the phone) ----------
const items = new Map();
function scanQueue() {
  items.clear();
  for (const file of fs.readdirSync(queue)) {
    const filePath = path.join(queue, file);
    try {
      if (!fs.statSync(filePath).isFile()) continue;
      const id = shaId(file);
      const rec = findHistoryForStored(file);
      const original = rec && typeof rec.originalName === 'string' ? rec.originalName : file.replace(/^\d+_[0-9a-f]{8}_/, '');
      const title = rec && typeof rec.title === 'string' ? rec.title : (file.toLowerCase().endsWith('.txt') ? original.replace(/_\d+_[0-9a-f]{8}\.txt$/i, '.txt') : original);
      items.set(id, { id, name: original, title, path: filePath, storedName: file, recordId: rec ? rec.id : id });
    } catch {}
  }
}
function findHistoryForStored(storedName) {
  for (let i = history.length - 1; i >= 0; i--) {
    const r = history[i];
    if (r.from === 'pc' && (r.storedName === storedName || r.name === storedName)) return r;
  }
  return null;
}
scanQueue();

function saveHistory() {
  if (!historyHealthy) { const err = new Error('历史记录文件原始内容无法读取，未覆盖'); err.code = 'HISTORY_UNAVAILABLE'; throw err; }
  const temp = historyFile + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(history, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temp, historyFile);
}

// ---------- File metadata helpers ----------
const EXT_MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.heic': 'image/heic', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.pdf': 'application/pdf', '.txt': 'text/plain', '.md': 'text/markdown', '.csv': 'text/csv', '.json': 'application/json', '.zip': 'application/zip', '.rar': 'application/vnd.rar', '.7z': 'application/x-7z-compressed', '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xls': 'application/vnd.ms-excel', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.ppt': 'application/vnd.ms-powerpoint', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.rtf': 'application/rtf', '.html': 'text/html', '.htm': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const INLINE_SAFE = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif', '.mp4', '.m4v', '.mov', '.webm', '.mp3', '.wav', '.ogg', '.m4a', '.flac', '.pdf', '.txt', '.md', '.csv', '.json']);
function extOf(name) { const i = String(name).lastIndexOf('.'); return i >= 0 ? String(name).slice(i).toLowerCase() : ''; }
function mimeOf(name, explicit) {
  if (explicit && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(explicit)) return explicit.toLowerCase();
  return EXT_MIME[extOf(name)] || 'application/octet-stream';
}
function kindOf(name, mime, explicit) {
  if (['text', 'image', 'video', 'audio', 'document', 'archive', 'file'].includes(explicit)) return explicit;
  const ext = extOf(name), t = String(mime || '').toLowerCase();
  if (t.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.heic', '.heif', '.avif'].includes(ext)) return 'image';
  if (t.startsWith('video/') || ['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi'].includes(ext)) return 'video';
  if (t.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac'].includes(ext)) return 'audio';
  if (ext === '.txt' || ext === '.md' || ext === '.csv') return 'text';
  if (['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.rtf'].includes(ext)) return 'document';
  if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext)) return 'archive';
  return 'file';
}
function sanitizeName(input) {
  let value = String(input == null ? '' : input).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 100);
  if (!value || value === '.' || value === '..') value = '文件';
  return value;
}
function shortTitle(text) {
  const collapsed = String(text).replace(/\s+/g, ' ').trim();
  const chars = Array.from(collapsed);
  return chars.slice(0, 36).join('') + (chars.length > 36 ? '…' : '');
}
function legacyTitle(rec) {
  if (typeof rec.title === 'string' && rec.title.trim()) return rec.title;
  let n = String(rec.name || '未命名');
  if (rec.from === 'phone') {
    n = n.replace(/^\d+_[0-9a-f]{8}_/, '').replace(/_\d+_[0-9a-f]{8}(\.txt)$/i, '$1');
  } else {
    n = n.replace(/_\d+_[0-9a-f]{8}(\.txt)$/i, '$1');
  }
  return n || '未命名';
}
function recordFile(rec) {
  if (!rec || typeof rec.name !== 'string' || path.basename(rec.name) !== rec.name) return null;
  return path.join(rec.from === 'pc' ? queue : dest, rec.name);
}
function statRecord(rec) { try { const file = recordFile(rec); if (!file) return null; const s = fs.statSync(file); return s.isFile() ? s : null; } catch { return null; } }
function normalizeRecord(rec, side) {
  const stat = statRecord(rec);
  const readBy = rec.readBy && typeof rec.readBy === 'object' ? rec.readBy : null;
  const created = Number.isFinite(Number(rec.createdAt)) && Number(rec.createdAt) > 0 ? Number(rec.createdAt) : (stat ? Math.round(stat.mtimeMs) : null);
  const type = rec.kind || kindOf(rec.name, rec.mime);
  return {
    id: rec.id,
    storedName: rec.name,
    title: legacyTitle(rec),
    type,
    from: rec.from,
    direction: rec.from === side ? 'sent' : 'received',
    size: Number.isFinite(Number(rec.size)) ? Number(rec.size) : (stat ? stat.size : 0),
    createdAt: created,
    mime: rec.mime || mimeOf(rec.name),
    unread: rec.from !== side && readBy ? readBy[side] === false : false,
    favorite: rec.favorite === true,
    available: !!stat,
  };
}
function pendingRecord(item, side) {
  const rec = history.find((r) => r.id === item.recordId) || findHistoryForStored(item.storedName || path.basename(item.path));
  if (rec) {
    const view = normalizeRecord(rec, side);
    view.id = rec.id; view.queueItemId = item.id; view.available = true; view.direction = 'received'; view.from = 'pc';
    try { const s = fs.statSync(item.path); view.size = s.size; if (!view.createdAt) view.createdAt = Math.round(s.mtimeMs); } catch {}
    return view;
  }
  let s = null; try { s = fs.statSync(item.path); } catch {}
  return { id: item.id, queueItemId: item.id, storedName: item.storedName || path.basename(item.path), title: item.title || item.name || '未命名文件', type: kindOf(item.name || item.path), from: 'pc', direction: 'received', size: s ? s.size : 0, createdAt: s ? Math.round(s.mtimeMs) : null, mime: mimeOf(item.name || item.path), unread: false, favorite: false, available: !!s };
}

// ---------- Live state ----------
function networkOf(req) {
  let address = String(req.socket.localAddress || '');
  if (address.startsWith('::ffff:')) address = address.slice(7);
  if (address === '::1' || address.startsWith('127.')) return { type: 'loopback', label: '本机回环' };
  const parts = address.split('.').map(Number);
  if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return { type: 'tailscale', label: 'Tailscale' };
    if (parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254)) return { type: 'lan', label: '局域网' };
  }
  return { type: 'unknown', label: '网络未知' };
}
// Private LAN origins are only advertised to phone requests that arrived through the
// Tailscale address. The phone uses them to return to direct LAN when it is at home.
// Never include loopback, Tailscale/CGNAT, link-local, or non-private adapters.
function lanOrigins() {
  const found = [];
  let interfaces = {};
  try { interfaces = os.networkInterfaces(); } catch { return []; }
  for (const entries of Object.values(interfaces)) for (const item of entries || []) {
    if (!item || item.internal) continue;
    if (item.family !== 'IPv4' && item.family !== 4) continue;
    const address = String(item.address || '');
    const parts = address.split('.').map(Number);
    if (parts.length !== 4 || !parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) continue;
    const isPrivate = parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168);
    if (!isPrivate || found.includes(address)) continue;
    found.push(address);
  }
  const rank = (a) => a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : 2;
  found.sort((a, b) => rank(a) - rank(b));
  return found.map((address) => 'http://' + address + ':' + settings.port);
}
function serverDevice() {
  const type = os.type();
  const label = type === 'Windows_NT' ? 'Windows 电脑' : (type === 'Darwin' ? 'Mac' : (type === 'Linux' ? 'Linux 电脑' : '电脑'));
  return { label, hostname: os.hostname(), platform: os.platform(), release: os.release() };
}
function stateFor(side, req) {
  let inbox = [], sent = [], records = [];
  if (side === 'pc') {
    const visible = history.filter((r) => !r.hidden.includes('pc'));
    inbox = visible.filter((r) => r.from === 'phone').map((r) => normalizeRecord(r, side));
    sent = visible.filter((r) => r.from === 'pc').map((r) => normalizeRecord(r, side));
  } else {
    inbox = [...items.values()].map((item) => pendingRecord(item, side));
    sent = history.filter((r) => r.from === 'phone' && !r.hidden.includes('phone')).map((r) => normalizeRecord(r, side));
  }
  const seen = new Set();
  records = [...inbox, ...sent].filter((r) => { if (!r || !r.id || seen.has(r.id)) return false; seen.add(r.id); return true; }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  inbox.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  sent.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const network = networkOf(req);
  const state = {
    version: APP_VERSION, side, now: Date.now(), network, server: serverDevice(),
    historyAvailable: historyHealthy,
    records, inbox, sent,
    activeTransfers: [...batches.values()].filter((b) => b.live).map((b) => transferView(b)),
    local: side === 'pc' ? { inboxPath: dest, inboxExists: fs.existsSync(dest), locator: locatorState() } : null,
  };
  if (side === 'phone' && network.type === 'tailscale') state.lanOrigins = lanOrigins();
  return state;
}

// ---------- Server-Sent Events ----------
const sseClients = new Set();
function sseSend(res, payload) { try { res.write('data: ' + JSON.stringify(payload) + '\n\n'); } catch {} }
function broadcast(payload) { for (const res of sseClients) sseSend(res, payload); }
const heartbeat = setInterval(() => { for (const res of sseClients) { try { res.write(': keep-alive\n\n'); } catch {} } }, 15000);
heartbeat.unref();

// ---------- Staged uploads and atomic commit ----------
const batches = new Map();
const batchesByKey = new Map();
const receipts = [];
try {
  const raw = JSON.parse(fs.readFileSync(receiptsFile, 'utf8').replace(/^\uFEFF/, ''));
  if (Array.isArray(raw)) for (const r of raw) if (r && typeof r.key === 'string' && Array.isArray(r.ids)) receipts.push(r);
} catch {}
function saveReceipts() {
  try {
    while (receipts.length > RECEIPT_LIMIT) receipts.shift();
    const tmp = receiptsFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(receipts), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, receiptsFile);
  } catch {}
}
function recalc(b) { b.bytesDone = b.items.reduce((sum, i) => sum + (i.done ? i.size : i.received || 0), 0); }
function transferView(b, statusOverride) {
  const total = b.items.reduce((sum, i) => sum + i.size, 0);
  const done = statusOverride === 'completed' ? total : b.items.reduce((sum, i) => sum + (i.done ? i.size : i.received || 0), 0);
  let index = Number.isInteger(b.currentIndex) ? b.currentIndex : 0;
  if (index < 0 || index >= b.items.length) index = 0;
  const current = b.items[index] || b.items[0] || { name: '文件', size: 0 };
  let percent = total > 0 ? Math.floor(Math.min(1, done / total) * 100) : 100;
  const status = statusOverride || b.status || 'uploading';
  if (status === 'completed' || status === 'committing') percent = 100;
  if (status === 'failed' && done === 0) percent = 0;
  return { id: b.id, from: b.side, direction: b.side === 'pc' ? 'to-phone' : 'to-pc', status, percent, bytesDone: done, bytesTotal: total, fileName: current.name || current.originalName || '文件', fileIndex: index + 1, fileCount: b.items.length, error: b.error || '' };
}
function publishTransfer(b, statusOverride) { sseSendBroadcast({ type: 'transfer', transfer: transferView(b, statusOverride) }); }
function sseSendBroadcast(payload) { broadcast(payload); }
const createdDirs = new Set();
function makeBatch(side, clientKey, payload) {
  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  const files = Array.isArray(payload.files) ? payload.files : [];
  const textBytes = Buffer.byteLength(text, 'utf8');
  if (textBytes > MAX_TEXT_BYTES) return { error: '文字内容超过 1 MB 上限', status: 413 };
  if (files.length > MAX_FILES) return { error: '一次最多发送 ' + MAX_FILES + ' 个附件', status: 400 };
  let total = textBytes;
  const parsedFiles = [];
  for (const f of files) {
    if (!f || typeof f.name !== 'string' || !f.name.trim()) return { error: '附件文件名无效', status: 400 };
    const size = Number(f.size);
    if (!Number.isSafeInteger(size) || size < 0) return { error: '附件大小无效', status: 400 };
    if (size > MAX_FILE_BYTES) return { error: '单个附件不能超过 2 GB', status: 413 };
    total += size;
    if (total > MAX_TOTAL_BYTES) return { error: '本次发送总量不能超过 2 GB', status: 413 };
    parsedFiles.push({ name: sanitizeName(f.name), size, mime: typeof f.type === 'string' ? f.type.toLowerCase().slice(0, 120) : '' });
  }
  if (!text && parsedFiles.length === 0) return { error: '请先输入内容或添加附件', status: 400 };
  const id = crypto.randomBytes(12).toString('hex');
  const dir = path.join(stagingRoot, id);
  fs.mkdirSync(dir, { recursive: false });
  createdDirs.add(dir);
  const now = Date.now();
  const b = { id, side, clientKey: clientKey || id, createdAt: now, status: 'uploading', live: true, bytesDone: 0, currentIndex: 0, items: [], result: null };
  let n = 0;
  if (text) {
    const title = shortTitle(text);
    const stem = sanitizeName(title).replace(/\.txt$/i, '').slice(0, 60) || '文字消息';
    const originalName = stem + '.txt';
    const stored = stem + '_' + now + '_' + crypto.randomBytes(4).toString('hex') + '.txt';
    const it = { id: 'item' + (n++) + '_' + crypto.randomBytes(4).toString('hex'), kind: 'text', originalName, title, name: title, mime: 'text/plain', size: textBytes, received: textBytes, done: true, readyPath: '', partPath: '', finalName: stored };
    it.readyPath = path.join(dir, it.id + '.ready');
    fs.writeFileSync(it.readyPath, text, { encoding: 'utf8', mode: 0o600 });
    b.items.push(it);
  }
  for (const f of parsedFiles) {
    const kind = kindOf(f.name, f.mime);
    const it = { id: 'item' + (n++) + '_' + crypto.randomBytes(4).toString('hex'), kind, originalName: f.name, title: f.name, name: f.name, mime: mimeOf(f.name, f.mime), size: f.size, received: 0, done: false, readyPath: '', partPath: '', finalName: '' };
    it.readyPath = path.join(dir, it.id + '.ready');
    it.partPath = path.join(dir, it.id + '.part');
    it.finalName = kind === 'text' && f.name.toLowerCase().endsWith('.txt') ? f.name.slice(0, -4) + '_' + now + '_' + crypto.randomBytes(4).toString('hex') + '.txt' : now + '_' + crypto.randomBytes(4).toString('hex') + '_' + f.name;
    b.items.push(it);
  }
  b.currentIndex = b.items.findIndex((i) => !i.done); if (b.currentIndex < 0) b.currentIndex = 0;
  recalc(b);
  batches.set(b.id, b);
  batchesByKey.set(b.clientKey, b);
  return { batch: b };
}
function batchReceipt(b) { return { ok: true, idempotent: true, records: history.filter((r) => b.receiptIds && b.receiptIds.includes(r.id)) }; }
function receiptFor(key, side) { const r = receipts.find((x) => x.key === key && x.side === side); if (!r) return null; return { ok: true, idempotent: true, records: history.filter((x) => r.ids.includes(x.id)) }; }
async function commitBatch(b) {
  if (b.status === 'committed') return b.result;
  if (b.status === 'committing') throw Object.assign(new Error('正在提交，请稍候'), { status: 409 });
  if (!b.items.every((i) => i.done)) throw Object.assign(new Error('仍有附件未上传完成'), { status: 409 });
  b.status = 'committing'; b.live = true; publishTransfer(b, 'committing');
  const targetDir = b.side === 'pc' ? queue : dest;
  const createdPaths = [];
  let historySaved = false;
  const oldLen = history.length;
  try {
    for (const it of b.items) {
      const s = fs.statSync(it.readyPath);
      if (!s.isFile() || s.size !== it.size) throw new Error('暂存文件校验失败');
      const final = path.join(targetDir, it.finalName);
      if (fs.existsSync(final)) throw new Error('目标文件已存在');
      fs.copyFileSync(it.readyPath, final, fs.constants.COPYFILE_EXCL);
      createdPaths.push(final);
    }
    const records = b.items.map((it, idx) => {
      const from = b.side === 'pc' ? 'pc' : 'phone';
      const rec = { id: b.side === 'pc' ? shaId(it.finalName) : crypto.randomBytes(12).toString('hex'), name: it.finalName, storedName: it.finalName, title: it.title, originalName: it.originalName, from, hidden: [], createdAt: Date.now() + idx, size: it.size, mime: it.mime, kind: it.kind, favorite: false, readBy: { phone: true, pc: true } };
      rec.readBy[from === 'pc' ? 'phone' : 'pc'] = false;
      return rec;
    });
    history.push(...records);
    saveHistory(); historySaved = true;
    // Commit succeeded: publish queue entries and idempotency receipt.
    if (b.side === 'pc') {
      b.items.forEach((it, idx) => { const rec = records[idx]; items.set(rec.id, { id: rec.id, name: it.originalName, title: it.title, path: path.join(queue, it.finalName), storedName: it.finalName, recordId: rec.id }); });
    }
    b.receiptIds = records.map((r) => r.id);
    receipts.push({ key: b.clientKey, side: b.side, at: Date.now(), ids: b.receiptIds }); saveReceipts();
    try { fs.rmSync(path.join(stagingRoot, b.id), { recursive: true, force: true }); } catch {}
    createdDirs.delete(path.join(stagingRoot, b.id));
    b.status = 'committed'; b.live = false;
    b.result = { ok: true, records };
    publishTransfer(b, 'completed');
    broadcast({ type: 'update', reason: 'commit', side: b.side });
    return b.result;
  } catch (error) {
    if (!historySaved) { history.length = oldLen; for (const file of createdPaths) { try { fs.unlinkSync(file); } catch {} } }
    b.status = 'failed'; b.live = false; b.error = '提交失败'; publishTransfer(b, 'failed');
    throw error;
  }
}
async function readJsonBody(req, limit = MAX_JSON_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0; let done = false;
    const fail = (status, message) => { if (done) return; done = true; reject(Object.assign(new Error(message), { status })); };
    req.on('data', (c) => { if (done) return; size += c.length; if (size > limit) { fail(413, '请求内容过大'); req.destroy(); return; } chunks.push(c); });
    req.on('error', () => fail(400, '请求读取失败'));
    req.on('aborted', () => fail(400, '请求中断'));
    req.on('end', () => { if (done) return; done = true; try { const raw = Buffer.concat(chunks).toString('utf8'); resolve(raw ? JSON.parse(raw) : {}); } catch { reject(Object.assign(new Error('JSON 格式无效'), { status: 400 })); } });
  });
}

// ---------- HTTP helpers ----------
function json(res, status, value) { if (res.writableEnded) return; const body = JSON.stringify(value); res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) }); res.end(body); }
function fail(res, status, message) { json(res, status, { error: message }); }
function safeError(error) { return error && error.message ? error.message : '操作失败'; }
function publicRecord(rec) { return rec; }
function sendFile(req, res, filePath, downloadName, inline, mime) {
  let stat; try { stat = fs.statSync(filePath); } catch { return fail(res, 404, '文件不存在或已被移除'); }
  if (!stat.isFile()) return fail(res, 404, '文件不存在');
  const headers = { 'Content-Type': inline ? mime : 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Disposition': (inline ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(downloadName), 'Content-Security-Policy': "default-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'unsafe-inline'; sandbox" };
  let start = 0, end = stat.size - 1, status = 200;
  const range = req.headers.range;
  if (inline && range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m && stat.size > 0) {
      if (m[1] === '' && m[2] !== '') { start = Math.max(0, stat.size - Number(m[2])); }
      else { start = Number(m[1]); if (m[2] !== '') end = Math.min(Number(m[2]), stat.size - 1); }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) { res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size }); return res.end(); }
      status = 206; headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + stat.size;
    }
  }
  headers['Content-Length'] = stat.size === 0 ? 0 : end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath, { start, end }).on('error', () => { try { res.destroy(); } catch {} }).pipe(res);
}

// ---------- Existing page rendering ----------
const uiDir = path.join(__dirname, 'ui');
const uiCache = {};
const uiEncodedCache = new Map();
const fontCache = new Map();
const FONT_NAME = /^huchuan-glow-(?:100|200|300|400|400-fallback)\.[a-f0-9]{10}\.woff2$/;
function uiFile(name) { if (uiCache[name] === undefined) uiCache[name] = fs.readFileSync(path.join(uiDir, name), 'utf8'); return uiCache[name]; }
// 仅压缩界面 HTML / JS；外置字体本身已是 WOFF2，不再重复压缩。响应按本进程内容散列缓存。
function sendUiText(req, res, text, contentType) {
  const raw = Buffer.from(text, 'utf8');
  const accept = String(req.headers['accept-encoding'] || '');
  const encoding = /\bbr\b/.test(accept) ? 'br' : (/\bgzip\b/.test(accept) ? 'gzip' : '');
  let body = raw;
  if (encoding) {
    const key = encoding + ':' + crypto.createHash('sha1').update(raw).digest('hex');
    body = uiEncodedCache.get(key);
    if (!body) {
      try { body = encoding === 'br' ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : zlib.gzipSync(raw, { level: 6 }); }
      catch { encoding = ''; body = raw; }
      if (encoding) uiEncodedCache.set(key, body);
    }
  }
  const headers = { 'Content-Type': contentType, 'Content-Length': body.length, 'Vary': 'Accept-Encoding' };
  if (encoding) headers['Content-Encoding'] = encoding;
  res.writeHead(200, headers);
  return res.end(body);
}
function sendFont(req, res, name) {
  if (!FONT_NAME.test(name)) { res.writeHead(404); return res.end(); }
  let font = fontCache.get(name);
  if (!font) { try { font = fs.readFileSync(path.join(uiDir, 'fonts', name)); } catch { res.writeHead(404); return res.end(); } fontCache.set(name, font); }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.writeHead(200, { 'Content-Type': 'font/woff2', 'Content-Length': font.length });
  return res.end(font);
}
function renderPage(side, base) { let html = uiFile(side === 'pc' ? 'desktop.html' : 'mobile.html'); html = html.replace('<title>红豆传输</title>', '<title>红豆传输</title>\n<link rel="icon" type="image/x-icon" href="/favicon.ico?v=7">\n<link rel="apple-touch-icon" sizes="180x180" type="image/png" href="/apple-touch-icon-berry-glow.png">\n<meta name="apple-mobile-web-app-title" content="豆传">\n<meta name="application-name" content="豆传">'); return html.split('__BASE__').join(base); }
function legacySend(req, res, isAdmin) {
  let original;
  try { original = decodeURIComponent(req.headers['x-name'] || '文件').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').slice(0, 100) || '文件'; } catch { return json(res, 400, { error: '文件名无效' }); }
  const id = crypto.randomBytes(12).toString('hex');
  const isText = req.headers['x-text-message'] === '1';
  const displayName = isText && original.toLowerCase().endsWith('.txt') ? original : original;
  const storedName = isText && original.toLowerCase().endsWith('.txt') ? original.slice(0, -4) + '_' + Date.now() + '_' + id.slice(0, 8) + '.txt' : Date.now() + '_' + id.slice(0, 8) + '_' + original;
  const file = path.join(isAdmin ? queue : dest, storedName);
  const out = fs.createWriteStream(file, { flags: 'wx' }); let failed = false, size = 0, finished = false;
  function abortHttp() { if (failed) return; failed = true; out.destroy(); fs.unlink(file, () => {}); if (!res.headersSent) json(res, 400, { error: '传输中断或写入失败' }); }
  req.on('data', (c) => { size += c.length; if (size > MAX_FILE_BYTES) { abortHttp(); req.destroy(); } });
  req.on('aborted', abortHttp); req.on('error', abortHttp); out.on('error', abortHttp);
  out.on('finish', () => {
    if (failed || finished) return; finished = true;
    if (isAdmin) items.set(id, { id, name: isText ? storedName : original, title: isText ? original.replace(/\.txt$/i, '') : original, path: file, storedName, recordId: id });
    try {
      const rec = { id, name: isText ? storedName : original, storedName, originalName: original, from: isAdmin ? 'pc' : 'phone', hidden: [], createdAt: Date.now(), size, mime: mimeOf(original, req.headers['content-type']), kind: kindOf(original, req.headers['content-type'], isText ? 'text' : undefined), favorite: false, readBy: { phone: true, pc: true } };
      rec.readBy[isAdmin ? 'phone' : 'pc'] = false;
      history.push(rec); saveHistory();
    } catch (e) { console.error('记录写入失败:', e.message); }
    broadcast({ type: 'update', reason: 'legacy-send' });
    json(res, 200, { name: original });
  });
  req.pipe(out);
}

async function handleApi(req, res, side, sub, url) {
  const isPhone = side === 'phone', isAdmin = side === 'pc';
  if (req.method === 'GET' && sub === '/api/state') return json(res, 200, stateFor(side, req));
  if (req.method === 'GET' && sub === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 1200\n\n'); sseClients.add(res);
    for (const b of batches.values()) if (b.live) sseSend(res, { type: 'transfer', transfer: transferView(b) });
    req.on('close', () => sseClients.delete(res)); res.on('error', () => sseClients.delete(res));
    return;
  }
  if (req.method === 'POST' && sub === '/api/transfers') {
    let payload; try { payload = await readJsonBody(req); } catch (e) { return fail(res, e.status || 400, safeError(e)); }
    if (!payload || typeof payload !== 'object') return fail(res, 400, '请求格式无效');
    const key = typeof payload.clientKey === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(payload.clientKey) ? payload.clientKey : '';
    if (key) {
      const prior = batchesByKey.get(key);
      if (prior && prior.side === side) {
        if (prior.status === 'committed') return json(res, 200, prior.result ? { ok: true, idempotent: true, records: prior.result.records } : batchReceipt(prior));
        if (prior.status !== 'failed' && prior.status !== 'cancelled') return json(res, 200, { ok: true, resumed: true, id: prior.id, items: prior.items.map((i) => ({ id: i.id, kind: i.kind, name: i.name, size: i.size, done: i.done })), totalBytes: prior.items.reduce((s, i) => s + i.size, 0), bytesDone: prior.bytesDone });
      }
      const receipt = receiptFor(key, side); if (receipt) return json(res, 200, receipt);
    }
    let made;
    try { made = makeBatch(side, key, payload); } catch (e) { return fail(res, 500, '无法创建传输暂存区'); }
    if (made.error) return fail(res, made.status, made.error);
    const b = made.batch;
    const view = transferView(b); broadcast({ type: 'transfer', transfer: view });
    return json(res, 201, { ok: true, id: b.id, items: b.items.map((i) => ({ id: i.id, kind: i.kind, name: i.name, size: i.size, done: i.done })), totalBytes: b.items.reduce((s, i) => s + i.size, 0), bytesDone: b.bytesDone });
  }
  let m = /^\/api\/transfers\/([a-f0-9]{8,32})\/items\/(item[0-9]+_[a-f0-9]+)$/.exec(sub);
  if (m) {
    const b = batches.get(m[1]); if (!b || b.side !== side) return fail(res, 404, '传输任务不存在');
    if (req.method !== 'PUT') return fail(res, 405, '仅支持 PUT 上传');
    const it = b.items.find((i) => i.id === m[2]); if (!it) return fail(res, 404, '待上传项不存在');
    if (b.status === 'committed') return fail(res, 409, '传输已提交');
    if (b.status === 'committing') return fail(res, 409, '传输正在提交');
    if (it.done) { req.resume(); return json(res, 200, { ok: true, id: it.id, done: true, bytes: it.size }); }
    const length = Number(req.headers['content-length']);
    if (!Number.isSafeInteger(length) || length < 0 || length !== it.size) { req.resume(); return fail(res, 411, '上传大小与声明不一致'); }
    try { fs.unlinkSync(it.partPath); } catch {}
    b.status = 'uploading'; b.live = true; b.currentIndex = b.items.indexOf(it); b.error = '';
    const out = fs.createWriteStream(it.partPath, { flags: 'wx', mode: 0o600 });
    let settled = false, lastSent = 0;
    function failed(reason, statusCode) {
      if (settled) return; settled = true; b.live = false; it.received = 0; recalc(b); b.status = 'uploading';
      try { out.destroy(); } catch {} try { fs.unlinkSync(it.partPath); } catch {}
      publishTransfer(b, 'failed');
      if (!res.headersSent && !res.writableEnded) fail(res, statusCode || 400, reason);
    }
    req.on('data', (chunk) => {
      if (settled) return;
      it.received += chunk.length;
      if (it.received > it.size) { req.unpipe(out); failed('上传超过声明大小', 413); req.destroy(); return; }
      recalc(b);
      const now = Date.now(); if (now - lastSent > 80 || it.received === it.size) { lastSent = now; publishTransfer(b, 'uploading'); }
    });
    req.on('aborted', () => failed('上传已中断，可重试此附件', 400));
    req.on('error', () => failed('上传连接异常，可重试', 400));
    out.on('error', () => failed('写入暂存文件失败', 500));
    out.on('finish', () => {
      if (settled) return;
      if (it.received !== it.size) { req.unpipe(out); return failed('上传不完整，请重试', 400); }
      try { fs.renameSync(it.partPath, it.readyPath); } catch { return failed('保存暂存文件失败', 500); }
      settled = true; it.done = true; recalc(b); publishTransfer(b, 'uploading');
      if (!res.writableEnded) json(res, 200, { ok: true, id: it.id, done: true, bytes: it.size });
    });
    req.pipe(out);
    return;
  }
  m = /^\/api\/transfers\/([a-f0-9]{8,32})$/.exec(sub);
  if (m && (req.method === 'DELETE' || req.method === 'POST')) {
    const b = batches.get(m[1]); if (!b || b.side !== side) return fail(res, 404, '传输任务不存在');
    if (req.method === 'DELETE') { if (b.status === 'committed') return fail(res, 409, '已提交的传输不能取消'); b.status = 'cancelled'; b.live = false; try { fs.rmSync(path.join(stagingRoot, b.id), { recursive: true, force: true }); } catch {} publishTransfer(b, 'failed'); return json(res, 200, { ok: true }); }
    if (sub === '/api/transfers/' + b.id + '/commit' || sub === '/api/transfers/' + b.id) { /* POST to batch id is not commit */ }
  }
  m = /^\/api\/transfers\/([a-f0-9]{8,32})\/commit$/.exec(sub);
  if (m && req.method === 'POST') {
    const b = batches.get(m[1]); if (!b || b.side !== side) return fail(res, 404, '传输任务不存在');
    try { const result = await commitBatch(b); return json(res, 200, result); } catch (e) { return fail(res, e.status || 500, safeError(e)); }
  }
  if (req.method === 'GET' && sub === '/api/local-info') {
    if (!isAdmin) return fail(res, 403, '仅电脑本机可查看保存目录');
    return json(res, 200, { inboxPath: dest, inboxExists: fs.existsSync(dest), locator: locatorState(), hostname: os.hostname(), platform: os.platform() });
  }
  if (req.method === 'POST' && sub === '/api/locator-settings') {
    if (!isAdmin) return fail(res, 403, '仅电脑本机可修改定位文件夹');
    let payload; try { payload = await readJsonBody(req, 16384); } catch (e) { return fail(res, e.status || 400, safeError(e)); }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Object.prototype.hasOwnProperty.call(payload, 'folder')) return fail(res, 400, '缺少定位文件夹设置');
    let folder;
    try { folder = normalizeLocatorFolder(payload.folder); } catch (e) { return fail(res, e.status || 400, e.message); }
    if (folder) {
      let stats;
      try { stats = fs.statSync(folder); } catch { return fail(res, 400, '指定的文件夹不存在或无法访问，请检查路径后重试'); }
      if (!stats.isDirectory()) return fail(res, 400, '指定路径不是文件夹，请输入文件夹的完整路径');
    }
    try { savePcSettings({ locatorFolder: folder }); } catch (e) { return fail(res, e.status || 500, e.status ? e.message : '无法保存定位设置，请检查运行目录的写入权限'); }
    broadcast({ type: 'update', reason: 'locator-settings' });
    return json(res, 200, { ok: true, locator: locatorState() });
  }
  if (req.method === 'POST' && sub === '/api/open-inbox') {
    if (!isAdmin) return fail(res, 403, '仅电脑本机可打开文件夹');
    const locator = locatorState();
    if (locator.custom) {
      if (!locator.exists) return fail(res, 409, '自定义定位文件夹当前不存在或无法访问，请到「自定义定位文件夹」重新指定');
      try { return json(res, 200, explorerFolder(locator.folder, true)); } catch { return fail(res, 500, '无法打开资源管理器'); }
    }
    if (!fs.existsSync(dest)) return fail(res, 404, '接收文件夹当前不存在');
    try { return json(res, 200, explorerFolder(dest, false)); } catch { return fail(res, 500, '无法打开资源管理器'); }
  }
  m = /^\/api\/history\/([a-f0-9]{16,40}|[a-z]+-[a-f0-9]{16,40})$/.exec(sub);
  if (m && req.method === 'DELETE') {
    const rec = history.find((r) => r.id === m[1]); if (!rec) return fail(res, 404, '记录不存在');
    if (!rec.hidden.includes(side)) rec.hidden.push(side);
    try { saveHistory(); } catch (e) { return fail(res, 500, safeError(e)); }
    broadcast({ type: 'update', reason: 'hidden', side }); return json(res, 200, { ok: true, hiddenOn: side });
  }
  m = /^\/api\/records\/([a-f0-9]{16,40}|[a-z]+-[a-f0-9]{16,40})\/(media|text|open|read|favorite)$/.exec(sub);
  if (m) {
    const rec = history.find((r) => r.id === m[1]); if (!rec || rec.hidden.includes(side)) return fail(res, 404, '记录不存在或已从本端隐藏');
    const action = m[2];
    if (req.method === 'GET' && action === 'media') {
      const file = recordFile(rec); const download = url.searchParams.get('download') === '1'; const ext = extOf(rec.name); const inline = !download && INLINE_SAFE.has(ext) && rec.kind !== 'text';
      return sendFile(req, res, file, legacyTitle(rec) + (path.extname(rec.name) && !legacyTitle(rec).toLowerCase().endsWith(path.extname(rec.name).toLowerCase()) ? path.extname(rec.name) : ''), inline, mimeOf(rec.name, rec.mime));
    }
    if (req.method === 'GET' && action === 'text') {
      if (kindOf(rec.name, rec.mime, rec.kind) !== 'text') return fail(res, 415, '这不是文字记录');
      try { const buf = fs.readFileSync(recordFile(rec)); return json(res, 200, { id: rec.id, text: buf.toString('utf8') }); } catch { return fail(res, 404, '文字内容文件已不存在'); }
    }
    if (req.method === 'POST' && action === 'read') {
      if (!(rec.readBy && typeof rec.readBy === 'object')) rec.readBy = { phone: true, pc: true };
      const had = rec.readBy[side] !== false; rec.readBy[side] = true;
      try { if (!had) saveHistory(); } catch (e) { return fail(res, 500, safeError(e)); }
      if (!had) broadcast({ type: 'update', reason: 'read' }); return json(res, 200, { ok: true, unread: false });
    }
    if (req.method === 'POST' && action === 'favorite') {
      let payload; try { payload = await readJsonBody(req, 16384); } catch (e) { return fail(res, e.status || 400, safeError(e)); }
      if (typeof payload.favorite !== 'boolean' && payload.toggle !== true) return fail(res, 400, '缺少收藏状态');
      rec.favorite = payload.toggle === true ? rec.favorite !== true : payload.favorite;
      try { saveHistory(); } catch (e) { return fail(res, 500, safeError(e)); }
      broadcast({ type: 'update', reason: 'favorite' }); return json(res, 200, { ok: true, id: rec.id, favorite: rec.favorite });
    }
    if (req.method === 'POST' && action === 'open') {
      if (!isAdmin) return fail(res, 403, '仅电脑本机可打开原文件');
      const locator = locatorState();
      if (locator.custom) {
        if (!locator.exists) return fail(res, 409, '自定义定位文件夹当前不存在或无法访问，请到「自定义定位文件夹」重新指定');
        try { return json(res, 200, explorerFolder(locator.folder, true)); } catch { return fail(res, 500, '无法在资源管理器中打开指定文件夹'); }
      }
      const file = recordFile(rec); if (!file || !fs.existsSync(file)) return fail(res, 404, '本机文件已不存在');
      try { return json(res, 200, explorerSelect(file)); } catch { return fail(res, 500, '无法在资源管理器中显示'); }
    }
    return fail(res, 405, '不支持的记录操作');
  }
  return fail(res, 404, '接口不存在');
}

// ---------- HTTP server ----------
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  const u = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && (u.pathname === '/apple-touch-icon.png' || u.pathname === '/apple-touch-icon-final.png' || u.pathname === '/apple-touch-icon-go.png' || u.pathname === '/apple-touch-icon-berry.png' || u.pathname === '/apple-touch-icon-berry-glow.png')) { res.writeHead(200, { 'Content-Type': 'image/png' }); return fs.createReadStream(path.join(__dirname, 'apple-touch-icon.png')).pipe(res); }
  // All icon variants are opaque: iOS composites transparent web-clip icons onto a solid white backing.
  if (req.method === 'GET' && u.pathname === '/favicon.ico') { res.writeHead(200, { 'Content-Type': 'image/x-icon' }); return fs.createReadStream(path.join(__dirname, 'favicon.ico')).pipe(res); }
  const pp = '/p/' + phone, ap = '/a/' + admin;
  let isPhone = u.pathname === pp || u.pathname.startsWith(pp + '/');
  let isAdmin = u.pathname === ap || u.pathname.startsWith(ap + '/');
  const loop = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
  if (isAdmin && !loop.includes(req.socket.remoteAddress)) isAdmin = false;
  if (!isPhone && !isAdmin) { res.writeHead(404); return res.end(); }
  const side = isAdmin ? 'pc' : 'phone', base = isAdmin ? ap : pp, sub = u.pathname.slice(base.length);
  try {
    if (sub.startsWith('/api/')) return await handleApi(req, res, side, sub, u);
    if (req.method === 'GET' && sub === '') { return sendUiText(req, res, renderPage(side, base), 'text/html; charset=utf-8'); }
    if (req.method === 'GET' && sub === '/assets/app.js') { return sendUiText(req, res, uiFile('app.js'), 'application/javascript; charset=utf-8'); }
    if (isPhone && req.method === 'GET' && sub === '/assets/lan-probe.gif') { res.writeHead(200, { 'Content-Type': 'image/gif', 'Content-Length': LAN_PROBE_GIF.length, 'Cache-Control': 'no-store' }); return res.end(LAN_PROBE_GIF); }
    if (req.method === 'GET' && sub.startsWith('/assets/fonts/')) { return sendFont(req, res, sub.slice('/assets/fonts/'.length)); }
    if (req.method === 'GET' && sub === '/history') { return json(res, 200, history.filter((x) => !x.hidden.includes(side)).map((x) => ({ id: x.id, name: x.name, kind: x.from === side ? 'sent' : 'received' })).reverse()); }
    if (req.method === 'DELETE' && sub.startsWith('/history/')) { const entry = history.find((x) => x.id === sub.slice(9)); if (!entry) return fail(res, 404, '记录不存在'); if (!entry.hidden.includes(side)) entry.hidden.push(side); try { saveHistory(); broadcast({ type: 'update', reason: 'hidden' }); return json(res, 200, { ok: true }); } catch (e) { return fail(res, 500, '记录保存失败'); } }
    if (isPhone && req.method === 'DELETE' && sub.startsWith('/item/')) { const id = sub.slice(6), item = items.get(id); if (!item) return json(res, 404, { error: '文件不存在' }); return fs.unlink(item.path, (err) => { if (err) return json(res, 500, { error: '删除失败' }); items.delete(id); broadcast({ type: 'update', reason: 'item-removed' }); json(res, 200, { ok: true }); }); }
    if (isPhone && req.method === 'GET' && sub === '/list') return json(res, 200, [...items.values()].map(({ id, name }) => ({ id, name })));
    if (isPhone && req.method === 'GET' && sub.startsWith('/preview/')) { const item = items.get(sub.slice(9)); if (!item) { res.writeHead(404); return res.end(); } const mime = ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp' })[extOf(item.storedName || item.name)]; if (!mime) { res.writeHead(415); return res.end(); } res.writeHead(200, { 'Content-Type': mime }); return fs.createReadStream(item.path).pipe(res); }
    if (isPhone && req.method === 'GET' && sub.startsWith('/download/')) { const item = items.get(sub.slice(10)); if (!item) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(item.name) }); return fs.createReadStream(item.path).pipe(res); }
    if (req.method === 'POST' && sub === '/send') return legacySend(req, res, isAdmin);
    res.writeHead(404); return res.end();
  } catch (error) {
    if (!res.headersSent) return fail(res, error.status || 500, error.status ? safeError(error) : '服务器内部错误');
    try { res.end(); } catch {}
  }
});
server.requestTimeout = 0;
server.headersTimeout = 30000;
server.keepAliveTimeout = 65000;
server.on('error', (error) => {
  const message = error.code === 'EADDRINUSE' ? '端口 ' + port + ' 已被占用，服务未启动' : error.code === 'EACCES' ? '没有权限监听端口 ' + port : '服务启动失败（' + (error.code || error.message) + '）';
  console.error(message); logService(message); process.exitCode = 1;
});
setInterval(() => {
  const now = Date.now();
  for (const b of batches.values()) {
    if (b.side && now - b.createdAt > BATCH_TTL_MS && b.status !== 'committing' && b.status !== 'committed') { b.status = 'cancelled'; b.live = false; batchesByKey.delete(b.clientKey); try { fs.rmSync(path.join(stagingRoot, b.id), { recursive: true, force: true }); } catch {} }
  }
}, 5 * 60 * 1000).unref();
server.listen(port, settings.listenHost, () => {
  logService('服务已启动，监听 ' + settings.listenHost + ':' + port);
  console.log('红豆传输已启动。按 Ctrl+C 可停止服务。');
  // 默认 stdout 可被计划任务重定向到日志；只有显式诊断开关才输出私有地址。主人随时可用 access.cjs --show 查看。
  if (process.env.TRANSFER_PRINT_PRIVATE_URLS === '1') {
    for (const list of Object.values(os.networkInterfaces())) for (const n of list || []) if (n.family === 'IPv4' && !n.internal) console.log('PHONE http://' + n.address + ':' + port + '/p/' + phone);
    console.log('PC http://127.0.0.1:' + port + '/a/' + admin);
  } else {
    console.log('访问地址已脱敏（含私有访问令牌，不输出到 stdout 或运行日志）。');
    console.log('电脑端管理页仅限本机访问；需要地址时请在电脑上运行“查看访问地址”。');
  }
  console.log('手机发到电脑的保存位置：' + dest);
  console.log('运行数据目录：' + settings.dataDir);
  console.log('访问地址含访问令牌，请勿转发、截图或写入公开日志。服务停止后待手机接收的暂存文件仍保留，下次启动会重建列表。');
});
