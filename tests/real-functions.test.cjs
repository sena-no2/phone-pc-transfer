'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const http = require('node:http');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const entry = path.join(root, 'src', 'server.cjs');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lZ9cAAAAAElFTkSuQmCC', 'base64');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function freePort() { return new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); }); }
async function waitFor(fn, timeout = 5000, label = 'condition') { const end = Date.now() + timeout; while (Date.now() < end) { if (await fn()) return; await sleep(30); } throw new Error('等待超时：' + label); }
function child(env) { const p = spawn(process.execPath, [entry], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); p.out = ''; p.err = ''; p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8'); p.stdout.on('data', (d) => { p.out += d; }); p.stderr.on('data', (d) => { p.err += d; }); return p; }
async function stop(p) { if (!p || p.exitCode !== null || p.signalCode !== null) return; p.kill(); await new Promise((r) => { const t = setTimeout(r, 4000); p.once('exit', () => { clearTimeout(t); r(); }); }); }
async function ready(p, base) { await waitFor(() => fs.existsSync(path.join(base, 'READY')), 1, 'never'); }
async function waitReady(p, base) { await waitFor(async () => { if (p.exitCode !== null) throw new Error('服务提前退出'); try { const r = await fetch(base + '/apple-touch-icon.png'); if (r.status === 200) { await r.arrayBuffer(); return true; } } catch {} return false; }, 8000, 'service ready'); }
async function req(url, opt = {}) { const r = await fetch(url, opt); const b = Buffer.from(await r.arrayBuffer()); return { status: r.status, headers: r.headers, body: b, json: (() => { try { return JSON.parse(b.toString('utf8')); } catch { return null; } })() }; }
function rawGet(url, encoding) { return new Promise((resolve, reject) => { const u = new URL(url); const q = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: 'GET', headers: { 'Accept-Encoding': encoding } }, (res) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) })); }); q.on('error', reject); q.end(); }); }
function json(method, payload) { return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }; }
function sseOpen(url) { const ac = new AbortController(); const api = { events: [], status: 0, headers: null, close: () => ac.abort() }; api.done = fetch(url, { signal: ac.signal }).then(async (res) => { api.status = res.status; api.headers = res.headers; const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ''; (async () => { try { while (true) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const block = buf.slice(0, i); buf = buf.slice(i + 2); const line = block.split('\n').find((l) => l.startsWith('data: ')); if (line) { try { api.events.push(JSON.parse(line.slice(6))); } catch {} } } } } catch {} })(); return res; }); return api; }
function slowPut(url, buf) { return new Promise((resolve, reject) => { const u = new URL(url); const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': buf.length } }, (res) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') })); }); r.on('error', reject); const half = Math.floor(buf.length / 2); r.write(buf.subarray(0, half)); setTimeout(() => r.end(buf.subarray(half)), 260); }); }
async function abortedPut(url, buf) { await new Promise((resolve) => { const u = new URL(url); const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': buf.length } }, (res) => { res.resume(); res.on('end', resolve); }); r.on('error', resolve); r.write(buf.subarray(0, Math.floor(buf.length / 2))); setTimeout(() => { r.destroy(); resolve(); }, 170); }); }
function treeFiles(dir) { let out = []; for (const item of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, item.name); if (item.isDirectory()) out = out.concat(treeFiles(p)); else out.push(p); } return out; }

test('真实双向接口：定稿页面、SSE逐字节进度、失败重试、原子提交、幂等、单端状态持久化与敏感日志隔离', async () => {
  const temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'huchuan-real-'));
  const dataDir = path.join(temp, '运行数据'), inbox = path.join(temp, '收件'), port = await freePort(), base = 'http://127.0.0.1:' + port;
  const env = { ...process.env, TRANSFER_DATA_DIR: dataDir, TRANSFER_INBOX: inbox, TRANSFER_PORT: String(port), TRANSFER_LISTEN_HOST: '127.0.0.1', TRANSFER_NO_SHELL: '1' };
  let active = child(env); let pcEvents, phoneEvents;
  try {
    await waitReady(active, base);
    const cfgRaw = await fsp.readFile(path.join(dataDir, '连接配置.json'), 'utf8'); const cfg = JSON.parse(cfgRaw); const pcBase = base + '/a/' + cfg.admin, phoneBase = base + '/p/' + cfg.phone;
    assert.notEqual(cfg.admin, cfg.phone); assert.ok(cfg.admin.length >= 32);
    const serviceLog = path.join(dataDir, '服务日志.txt');
    // 默认 stdout/stderr（计划任务会重定向到运行日志）绝不输出真实令牌或私有地址。
    assert.ok(active.out.includes('访问地址已脱敏'));
    for (const secret of [cfg.admin, cfg.phone]) { assert.equal(active.out.includes(secret), false); assert.equal(active.err.includes(secret), false); }
    assert.equal(/\/a\/|\/p\/|https?:\/\//.test(active.out + active.err), false);
    // 电脑端保留原嵌入式界面；手机端把字体外置为可缓存资源并压缩 HTML/JS，样式与功能契约保持。
    for (const [side, url] of [['pc', pcBase], ['phone', phoneBase]]) {
      const page = await req(url); assert.equal(page.status, 200);
      if (side === 'pc') assert.ok(page.body.length > 4400000); else assert.ok(page.body.length > 70000 && page.body.length < 120000, '手机页不再内嵌数 MB 字库');
      const txt = page.body.toString('utf8').replace(/\r\n/g, '\n'); assert.ok(txt.includes('<title>红豆传输</title>')); assert.ok(txt.includes('id="app-extra"')); const hdTheme = /<style id="hongdou-theme">([\s\S]*?)<\/style>/.exec(txt); assert.ok(hdTheme, '两端都加载正式主题'); const hdRules = hdTheme[1].replace(/\/\*[\s\S]*?\*\//g, '').trim(); assert.ok(hdRules.startsWith('.mini-send{color:#fff4e2;'), '红色只用于豆釉发送钮'); for (const untouched of ['.brandline', '.newtag', '.foot', ':root', 'radial-gradient(circle at 36%']) if (untouched === 'radial-gradient(circle at 36%') assert.ok(hdRules.includes(untouched), '发送钮保留豆釉'); else assert.equal(hdRules.includes(untouched), false, '克制主题不得覆盖原有样式：' + untouched); assert.ok(/(^|\n)\.mini-send\{/.test(hdRules) && hdRules.includes('.mini-send svg{filter:drop-shadow(') && hdRules.includes('.mini-send:focus-visible{outline-color:#9e3f48}'), '发送钮高光、图标阴影与焦点色'); if (side === 'pc') { assert.equal((txt.match(/@font-face/g) || []).length, 4); assert.ok(txt.includes('data:font/woff2;base64,')); } else { assert.equal((txt.match(/@font-face/g) || []).length, 5); assert.equal(txt.includes('data:font/woff2;base64,'), false); }
      for (const demo of ['IMG_2041.PNG', '张大大的手机', 'iPhone 17 Pro Max', '6 PM', '>57<', '原图已经收到啦', '今晚聚餐的照片发你啦', '会议纪要.txt']) assert.equal(txt.includes(demo), false, '演示残留：' + demo);
      assert.equal(txt.includes('id="favBtn"'), false, '两端都应移除收藏按钮');
      if (side === 'pc') {
        assert.ok(txt.includes('id="deskMenu"')); assert.ok(txt.includes('data-side="pc"'));
        // 电脑端局部改版：保留时间/预览原稿，只收敛圆钮、精简附件键并为状态盘加新盘心。
        assert.deepEqual([...txt.matchAll(/<button class="tool" type="button" data-kind="([^"]+)"/g)].map(m => m[1]), ['attach'], '电脑端只保留唯一附件入口');
        assert.ok(txt.includes('.hero .top-orbs{position:absolute;top:-2px;right:0;z-index:2}'));
        assert.ok(txt.includes('.dial.idle .dial-num::after{'));
        assert.ok(txt.includes('.dial.completed .dial-num{'));
        assert.ok(txt.includes('id="menuLocator"')); assert.equal((txt.match(/id="menuLocator"/g) || []).length, 1);
        assert.ok(txt.includes('.cover.cover-text .cover-fallback.text{gap:5px;')); assert.ok(txt.includes('.locator-form{'));
        assert.ok(txt.includes('默认打开接收文件夹并定位记录文件；设置自定义定位后'));
        assert.ok(txt.includes('.headline{display:flex;align-items:baseline;gap:22px;font-size:68px'));
        assert.ok(txt.includes('.strip-label{font-size:14px;line-height:1.1;letter-spacing:2.45px'));
      } else {
        assert.equal(txt.includes('id="deskMenu"'), false); assert.ok(txt.includes('data-side="phone"'));
        assert.deepEqual([...txt.matchAll(/<button class="tool(?: add-tool)?" type="button" data-kind="([^"]+)"/g)].map(m => m[1]), ['attach'], '手机端定稿也只保留唯一附件入口');
        assert.equal((txt.match(/<button class="tool add-tool"/g) || []).length, 1); assert.ok(txt.includes('<span class="add-label">添加附件</span>'));
        // 手机拍照发电脑：独立可见入口，不取代原附件按钮；使用标准 accept/capture 请求相机，不声称能点名某个第三方 App。
        assert.ok(txt.includes('class="capture-action" id="cameraBtn" type="button"'), '手机端应有独立可见的拍照发电脑入口');
        assert.ok(txt.includes('<strong>拍照发电脑</strong><small>拍完自动发送到电脑接收文件夹</small>'), '拍照入口应明确告知拍完自动发送到接收文件夹');
        assert.ok(txt.includes('<input type="file" id="cameraPicker" accept="image/*" capture="environment" hidden tabindex="-1" aria-label="手机相机拍照">'), '拍照输入需使用标准 accept=image/*、capture=environment、单文件');
        assert.equal((txt.match(/id="cameraBtn"/g) || []).length, 1); assert.equal((txt.match(/<button class="tool(?: add-tool)?" type="button" data-kind=/g) || []).length, 1, '新增拍照入口不得改变原附件与发送钮枚举');
        assert.ok(txt.includes('.capture-action{display:flex;align-items:center;gap:10px;width:100%;min-height:48px;'), '拍照入口至少 48px 高，并有独立布局，不与原胶囊挤压');
        // 手机录像直发：独立 video/* 入口请求系统直接进入录像模式；不改拍照输入，也不假装能遥控原生相机模式切换。
        assert.ok(txt.includes('class="capture-action" id="videoBtn" type="button"'), '手机端应有独立可见的拍视频发电脑入口');
        assert.ok(txt.includes('<strong>拍视频发电脑</strong><small>录完自动发送到电脑接收文件夹</small>'), '录像入口应明确告知录完自动发送到接收文件夹');
        assert.ok(txt.includes('<input type="file" id="videoPicker" accept="video/*" capture="environment" hidden tabindex="-1" aria-label="手机相机录制视频">'), '录像输入需使用标准 accept=video/*、capture=environment、单文件');
        assert.equal((txt.match(/class="capture-action" id="(?:cameraBtn|videoBtn)"/g) || []).length, 2); assert.equal((txt.match(/id="videoBtn"/g) || []).length, 1); assert.ok(txt.includes('.capture-action + .capture-action{margin-top:8px}'), '两个原生捕获入口并排纵向排列并保留间距');
        assert.equal(txt.includes('id="coverFallback"'), false, '手机端真实移除侧预览位及旧箭头等 DOM'); assert.equal(txt.includes('class="cap-title"'), false);
        assert.ok(txt.includes('.headline{font-size:32px;gap:10px;letter-spacing:1px}')); assert.ok(txt.includes('.headline{font-size:29px;gap:8px;letter-spacing:.7px}'));
        assert.ok(txt.includes('.screen{width:100%;max-width:440px}'), '真机440 CSS宽自然铺满，保留390/360外不产生多余右边框'); assert.ok(txt.includes('.tool.add-tool{display:inline-flex;'));
        assert.ok(/<div class="lower">[\s\S]*?<section class="clay dock" id="dock"[\s\S]*?<\/section>\s*<\/div>\s*<button class="capture-action" id="cameraBtn"[\s\S]*?<\/button>\s*<button class="capture-action" id="videoBtn"[\s\S]*?<\/button>\s*<\/section>\s*<section class="clay list-card" id="inboxSection"/.test(txt), '发送卡真实移入 hero lower，拍照与录像入口依次位于同一主卡片的输入坞之后');
        // 手机页脚只留品牌与真实设备型号；不闪现读取状态占位，也不显示账号未知或连接方式注释。
        assert.ok(txt.includes('<p class="foot" id="foot" aria-label="设备信息"><span class="foot-brand">红豆传输</span><span class="foot-sep"> · </span><span class="foot-device" id="deviceModel">读取设备信息…</span><span class="foot-sep" hidden> · </span><span class="foot-account" id="deviceName" hidden></span></p>'));
        assert.equal(txt.includes('账号未知'), false); assert.equal(txt.includes('浏览器直连'), false); assert.equal(txt.includes('读取连接状态'), false);
        // 真机安全区：主题色/根画布与页面同系软灰；顶部、底部和横向均使用env，触屏底部至少给浮动工具栏64px净空。
        assert.ok(txt.includes('<meta name="theme-color" content="#e1e1e1">')); assert.ok(txt.includes('/* 真机安全区适配（以用户 iPhone 1320×2868 截图'));
        for (const marker of ["--fit-canvas:radial-gradient(120% 50% at 50% 45%,rgba(255,255,255,.28) 0%,rgba(255,255,255,0) 70%)","html,body{height:100%;overflow:hidden;overscroll-behavior:none}","position:fixed;top:0;right:0;bottom:0;left:0;margin:0 auto;","overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:none;","padding-top:max(10px,env(safe-area-inset-top,0px));padding-bottom:max(12px,env(safe-area-inset-bottom,0px));",".toast{bottom:max(16px,env(safe-area-inset-bottom,0px))!important}","id=\"bottomAdSlot\" aria-label=\"广告\" hidden",".ad-slot[hidden]{display:none!important}",".ad-slot.is-loading>iframe{opacity:0}",".ad-slot.is-ready>iframe{opacity:1;transition:opacity .18s ease}","window.HUCHUAN_ADS = {","bottom: {\n    enabled: false,\n    demo: false,\n    html: '',\n    src: '',\n    height: 96,\n    aspectRatio: ''\n  }",".ad-demo{",".ad-demo-mark{"]) assert.ok(txt.includes(marker), '手机内部滚动壳与广告位契约：' + marker);
        for (const forbidden of ['body::before{', 'body::after{', '@supports (-webkit-touch-callout:none){']) assert.equal(txt.includes(forbidden), false, '不得再叠加会误锚定的固定伪元素遮罩：' + forbidden);
        for (const rule of ['background-attachment:fixed;', 'body{min-height:100vh;min-height:100dvh}', '--fit-top:22px;--fit-bottom:30px;--fit-gutter:17px', 'padding-top:calc(var(--fit-top) + env(safe-area-inset-top,0px));', 'padding-bottom:calc(var(--fit-bottom) + env(safe-area-inset-bottom,0px));', 'padding-left:calc(var(--fit-gutter) + env(safe-area-inset-left,0px));', '@media (hover:none) and (pointer:coarse){', '.toast{bottom:calc(26px + env(safe-area-inset-bottom,0px))!important}', '--fit-top:19px;--fit-bottom:26px;--fit-gutter:15px']) assert.ok(txt.includes(rule), '真机安全区规则：' + rule);
      }
    }
    // 手机页传输瘦身：无内嵌字体/大块 base64；字体经同一令牌前缀提供且长期可缓存，常规字重保留原字体回退。
    const phonePage = await req(phoneBase); const phoneTxt = phonePage.body.toString('utf8');
    assert.equal(phoneTxt.includes('base64,'), false, '手机页不再内嵌大字体');
    assert.ok(phoneTxt.includes('外置版本化 WOFF2 子集') && phoneTxt.includes('仅当动态文件名出现首屏子集未包含的字时按需下载'));
    const fontPaths = [...phoneTxt.matchAll(/src:url\("([^"]+)"\) format\("woff2"\)/g)].map((m) => m[1]);
    assert.equal(fontPaths.length, 5, '100/200/300/Regular 首屏子集与 Regular 保真回退');
    assert.ok(fontPaths.every((x) => x.startsWith(new URL(phoneBase).pathname + '/assets/fonts/')), '字体必须留在带令牌的认证前缀下');
    const fontSizes = [];
    for (const fontPath of fontPaths) {
      const f = await req(base + fontPath); assert.equal(f.status, 200); assert.match(String(f.headers.get('content-type')), /^font\/woff2/);
      assert.equal(f.headers.get('cache-control'), 'public, max-age=31536000, immutable'); assert.equal(f.body.subarray(0, 4).toString('latin1'), 'wOF2'); assert.equal(Number(f.headers.get('content-length')), f.body.length); fontSizes.push(f.body.length);
    }
    assert.deepEqual(fontSizes, [183420, 178788, 806352, 219392, 790976], '首屏只加载前四个子集（约 1.39 MB）；完整 Regular 回退仅按需');
    assert.equal((await req(base + '/assets/fonts/' + path.basename(fontPaths[0]))).status, 404, '无令牌不能获取字体');
    assert.equal((await req(phoneBase + '/assets/fonts/not-a-font.woff2')).status, 404);
    const brPage = await rawGet(phoneBase, 'br'); assert.equal(brPage.status, 200); assert.equal(brPage.headers['content-encoding'], 'br'); assert.ok(brPage.body.length < phonePage.body.length / 2, '手机页经 Brotli 显著减小'); assert.ok(zlib.brotliDecompressSync(brPage.body).equals(phonePage.body), '压缩后字节与真实页面完全一致');
    const plainJs = (await req(pcBase + '/assets/app.js')).body; const gzipJs = await rawGet(pcBase + '/assets/app.js', 'gzip'); assert.equal(gzipJs.status, 200); assert.equal(gzipJs.headers['content-encoding'], 'gzip'); assert.ok(gzipJs.body.length < plainJs.length / 2, '脚本经 gzip 显著减小'); assert.ok(zlib.gunzipSync(gzipJs.body).equals(plainJs), '解压后的脚本与真实脚本完全一致');
    const mobileCssPage = (await req(phoneBase)).body.toString('utf8'); for (const marker of ['/* 手机列表滚动流畅度：接收/发送列表不再各自成为 max-height:216px 的嵌套滚动区。', '.files,.recs{max-height:none;height:auto;overflow:visible;overscroll-behavior:auto}', '.files>.file,.recs>.rec{animation:none}', '.thumb img{filter:none}', '.file{box-shadow:0 1px 2px rgba(0,0,0,.11), inset 0 1px 0 rgba(255,255,255,.52)}']) assert.ok(mobileCssPage.includes(marker), '手机平滑滚动性能契约：' + marker);
    const js = await req(pcBase + '/assets/app.js'); assert.equal(js.status, 200); assert.ok(js.body.toString('utf8').includes('/api/events')); assert.equal(js.body.toString('utf8').includes('toggleFavorite'), false);
    const jsText = js.body.toString('utf8'); assert.ok(jsText.includes('function copyTextButton')); assert.ok(jsText.includes("if (rec.type === 'text' && copySource !== null) el.modalFoot.appendChild(copyTextButton(copySource));")); assert.equal(jsText.includes("if (IS_PC && rec.type === 'text' && copySource !== null)"), false); assert.ok(jsText.includes("if (fullText.length) copySource = fullText;")); assert.ok(jsText.includes("if (t.status === 'completed')")); assert.equal(jsText.includes("if (IS_PC && t.status === 'completed')"), false);
    for (const marker of ['if (!el.coverArt) return;', "var cap = IS_PC ? MAX_INPUT : 112;", 'function updateQueueOverflow()']) assert.ok(jsText.includes(marker), '手机定稿脚本适配：' + marker);
    // 手机拍照/录像自动发送：标准原生捕获 → 既有真实上传/提交管线；只有没有旧草稿才自动发送，已有草稿必须由用户确认。
    assert.ok(jsText.includes("'filePicker','cameraBtn','cameraPicker','videoBtn','videoPicker','sendBtn'"), '拍照、录像按钮与各自捕获输入必须纳入 DOM 引用初始化');
    assert.ok(jsText.includes('"拍照发电脑": "Take a photo"') && jsText.includes('"拍完自动发送到电脑接收文件夹": "Sends to your PC inbox automatically"'), '手机英文界面需包含拍照入口与自动发送说明');
    assert.ok(jsText.includes('"拍视频发电脑": "Record a video"') && jsText.includes('"录完自动发送到电脑接收文件夹": "Sends to your PC inbox automatically"') && jsText.includes('"拍视频并自动发送到电脑接收文件夹": "Record a video and send it to your PC inbox automatically"'), '手机英文界面需包含录像入口、自动发送说明与无障碍标签');
    const camStart = jsText.indexOf('  function openNativeCapture('), camEnd = jsText.indexOf('  function setSendingUI(on) {', camStart); assert.ok(camStart > 0 && camEnd > camStart, '原生捕获与拍后处理函数应位于设置发送状态之前');
    const camCode = jsText.slice(camStart, camEnd);
    for (const marker of ['if (sending || !button || !picker) return;', "picker.setAttribute('accept', accept); picker.setAttribute('capture', 'environment'); picker.multiple = false; picker.value = ''; picker.click();", "function openCamera() { openNativeCapture(el.cameraBtn, el.cameraPicker, 'image/*'); }", "function openVideo() { openNativeCapture(el.videoBtn, el.videoPicker, 'video/*'); }", "function onCameraCapture() { return finishNativeCapture(el.cameraPicker, 'image'); }", "function onVideoCapture() { return finishNativeCapture(el.videoPicker, 'video'); }"]) assert.ok(camCode.includes(marker), '拍照与录像必须分别请求系统原生 image/* 与 video/* 捕获：' + marker);
    assert.ok(jsText.includes("el.cameraBtn.addEventListener('click', openCamera); el.cameraPicker.addEventListener('change', onCameraCapture);"), '拍照按钮与相机返回事件必须真正绑定');
    assert.ok(jsText.includes("el.videoBtn.addEventListener('click', openVideo); el.videoPicker.addEventListener('change', onVideoCapture);"), '录像按钮与相机返回事件必须真正绑定');
    const capBody = camCode.slice(camCode.indexOf('  async function finishNativeCapture(picker, kind) {'));
    for (const marker of ["var chosen = Array.prototype.slice.call(picker.files || []); picker.value = '';", 'var autoSend = !el.msg.value && pending.length === 0;', 'await addFiles([chosen[0]], kind, { quiet: true });', 'var captured = pending.length > 0 && pending[pending.length - 1].file === chosen[0];', 'if (!captured) return;', "var isVideo = kind === 'video';", 'await sendDraft();', "'视频已录好，正在发送到电脑接收文件夹…'", "'Video recorded. Sending it to your PC inbox…'", '视频已录好并加入待发送队列', 'Video recorded and added to the queue', '当前已有未发送草稿']) assert.ok(capBody.includes(marker), '拍后自动发送契约：' + marker);
    assert.ok(capBody.indexOf('var autoSend') < capBody.indexOf('await addFiles'), '必须在把照片或视频加入队列前判断是否原本为空草稿');
    const autoBranch = capBody.slice(capBody.indexOf('if (autoSend) {'), capBody.indexOf('} else {')); const draftBranch = capBody.slice(capBody.indexOf('} else {'));
    assert.ok(autoBranch.includes('await sendDraft();') && autoBranch.indexOf('toast(') < autoBranch.indexOf('await sendDraft();'), '空草稿：照片或视频一返回即提示并自动调用真发送');
    assert.equal(draftBranch.includes('sendDraft('), false, '已有未发送草稿：只追加新媒体到队列，绝不自动发送旧草稿');
    for (const marker of ["if (el.cameraBtn) { el.cameraBtn.disabled = on; el.cameraBtn.setAttribute('aria-busy', on ? 'true' : 'false'); }", "if (el.videoBtn) { el.videoBtn.disabled = on; el.videoBtn.setAttribute('aria-busy', on ? 'true' : 'false'); }"]) assert.ok(jsText.includes(marker), '发送中应禁用并标记拍照和录像入口，完成后恢复：' + marker);
    assert.ok((jsText.match(/options && options\.quiet/g) || []).length === 2, '普通添加附件仍保留原提示，原生捕获路径静默入队以避免与自动发送反馈冲突');
    // iOS 下载回归：Safari 普通页走真实同源 Blob 下载；独立主屏幕快捷页只给引导，不取文件、不触发预览，也不声称进入相册。
    assert.ok(jsText.includes("var IS_IOS = /iPad|iPhone|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);"), '需识别 iPhone/iPad 与 iPadOS 桌面 UA');
    const iosDlStart = jsText.indexOf('  function downloadButton(rec) {');
    const iosSaveFn = jsText.indexOf('  async function saveOnIOS(rec, btn) {', iosDlStart);
    const iosDlEnd = jsText.indexOf('  // ---------- 两端文字预览', iosDlStart);
    assert.ok(iosDlStart > 0 && iosSaveFn > iosDlStart && iosDlEnd > iosSaveFn); const iosButton = jsText.slice(iosDlStart, iosSaveFn); const iosSaver = jsText.slice(iosSaveFn, iosDlEnd);
    assert.ok(iosButton.includes("if (IS_IOS) {") && iosButton.includes("document.createElement('button')") && iosButton.includes("saveOnIOS(rec, b)"), 'iOS 分支必须用按钮保留当前页面，不得直接渲染附件链接');
    for (const marker of ["下载原视频到“文件”", "下载原图到“文件”", "下载原文件到“文件”", "如何下载视频", "查看下载方法"]) assert.ok(iosButton.includes(marker), 'iOS 下载按钮应直说文件去向或独立入口只能查看方法：' + marker);
    for (const marker of ["cache: 'no-store'", "var blobUrl = URL.createObjectURL(blob)", 'a.download = name', "a.rel = 'noopener'", '不会自动进入相册', '“存储视频”', '在“文件”App 的“下载”里查看', '原文件已交给 Safari 下载']) assert.ok(iosSaver.includes(marker), 'Safari 真实文件下载契约：' + marker);
    for (const forbidden of ['navigator.share', 'navigator.canShare', 'location.href', 'location.assign', 'location.replace', 'window.location', 'window.open']) assert.equal(iosSaver.includes(forbidden), false, 'iOS 下载不再依赖分享/相册路径，也不得导航替换当前应用页：' + forbidden);
    assert.ok(jsText.includes("navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)"), '需识别 iOS 主屏幕 standalone WebClip');
    const standaloneGuard = iosSaver.indexOf('if (IS_IOS_STANDALONE) {'), fetchStart = iosSaver.indexOf('var res = await fetch'), blobFallback = iosSaver.indexOf('var blobUrl = URL.createObjectURL(blob)'); assert.ok(standaloneGuard > 0 && fetchStart > standaloneGuard && blobFallback > fetchStart, '主屏幕模式必须在读取文件与 Blob 回退之前拦截');
    const standaloneBranch = iosSaver.slice(standaloneGuard, fetchStart); assert.ok(standaloneBranch.includes('return;') && standaloneBranch.includes('没有 Safari 的下载界面') && standaloneBranch.includes('用 Safari 打开红豆传输') && !standaloneBranch.includes('createObjectURL') && !standaloneBranch.includes('a.click()'), 'standalone 只能页内准确引导，不耗流量取整份文件或触发下载预览');

    assert.ok(jsText.includes("function initAdSlots()"), '安全广告位脚本契约：' + "function initAdSlots()");
    assert.ok(jsText.includes("var adSlots = {};"), '安全广告位脚本契约：' + "var adSlots = {};");
    assert.ok(jsText.includes("if (!cfg || cfg.enabled !== true) return false;"), '安全广告位脚本契约：' + "if (!cfg || cfg.enabled !== true) return false;");
    assert.ok(jsText.includes("var demo = cfg.demo === true;","var creative = demo ? '' : (adText(cfg.html) || adText(cfg.srcdoc)), src = demo || creative ? '' : safeAdSrc(cfg.src);"), '安全广告位脚本契约：' + "var creative = adText(cfg.html) || adText(cfg.srcdoc), src = creative ? '' : safeAdSrc(cfg.src);");
    assert.ok(jsText.includes("if (!demo && !creative && !src) return false;", "mode: 'demo'"), '安全广告位脚本契约：' + "if (!creative && !src) return false;");
    assert.ok(jsText.includes("if (size.height) slot.style.height = size.height; else slot.style.aspectRatio = size.aspectRatio;"), '安全广告位脚本契约：' + "if (size.height) slot.style.height = size.height; else slot.style.aspectRatio = size.aspectRatio;");
    assert.ok(jsText.includes("slot.classList.add('is-loading'); slot.hidden = false;"), '安全广告位脚本契约：' + "slot.classList.add('is-loading'); slot.hidden = false;");
    assert.ok(jsText.includes("frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');"), '安全广告位脚本契约：' + "frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');");
    assert.ok(jsText.includes("frame.setAttribute('referrerpolicy', 'no-referrer');"), '安全广告位脚本契约：' + "frame.setAttribute('referrerpolicy', 'no-referrer');");
    assert.ok(jsText.includes("if (creative) frame.srcdoc = responsiveAdDocument(creative); else frame.src = src;"), '安全广告位脚本契约：' + "if (creative) frame.srcdoc = responsiveAdDocument(creative); else frame.src = src;");
    assert.ok(jsText.includes("if (!state.disposed && !state.ready) clearAdSlot('bottom');"), '安全广告位脚本契约：' + "if (!state.disposed && !state.ready) clearAdSlot('bottom');");
    assert.ok(jsText.includes("window.HuChuanAds = {"), '安全广告位脚本契约：' + "window.HuChuanAds = {");
    assert.ok(jsText.includes("initAdSlots();"), '安全广告位脚本契约：' + "initAdSlots();");
    for (const marker of ['function guardTouchOverscroll()', "window.matchMedia('(hover: none) and (pointer: coarse)').matches", "scroller.addEventListener('touchstart', resetTouch, { passive: true });", "scroller.addEventListener('touchmove', function (e) {", "if ((dy > 0 && scroller.scrollTop <= 0) || (dy < 0 && scroller.scrollTop >= maxScroll - 0.5)) e.preventDefault();", "}, { passive: false });", 'guardTouchOverscroll();', 'initAdSlots();']) assert.ok(jsText.includes(marker), '触屏边界手势守卫：' + marker);
    var guardStart = jsText.indexOf('function guardTouchOverscroll()'), guardEnd = jsText.indexOf('function initAdSlots()', guardStart); assert.ok(guardStart >= 0 && guardEnd > guardStart); assert.equal((jsText.slice(guardStart, guardEnd).match(/e\.preventDefault\(\)/g) || []).length, 1, '边界守卫只在命中顶底向外手势时阻止默认触控');
    const guardCode = jsText.slice(guardStart, guardEnd); const moveHandler = guardCode.slice(guardCode.indexOf("scroller.addEventListener('touchmove'"), guardCode.indexOf("scroller.addEventListener('touchend'")); assert.ok(moveHandler.length > 0 && !moveHandler.includes('scrollHeight') && !moveHandler.includes('clientHeight'), '触摸移动热路径不得每帧读取布局尺寸'); assert.ok(guardCode.includes('if (tracking) maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);'), '可滚动范围应在手势开始时缓存一次');
    var demoStart = jsText.indexOf('if (demo) {'), demoEnd = jsText.indexOf('slot.classList.add(\'is-loading\'); slot.hidden = false;', demoStart); assert.ok(demoStart > 0 && demoEnd > demoStart, '内置演示分支存在且先于真实素材iframe路径'); var demoBranch = jsText.slice(demoStart, demoEnd); for (const marker of ["card.className = 'ad-demo'", "mark.textContent = L('示')", "title.textContent = L('广告位预览')", "note.textContent = L('互传 · 本地演示素材')", "mode: 'demo'", "frame: null"]) assert.ok(demoBranch.includes(marker), '内置演示卡只用可信静态DOM（英文仅由内置词典映射，不切换为配置素材）：' + marker); for (const forbidden of ['innerHTML','srcdoc','createElement(\'iframe\')','fetch(','XMLHttpRequest']) assert.equal(demoBranch.includes(forbidden), false, '内置演示分支不读配置HTML、不联网、不建iframe：' + forbidden);
    for (const marker of ['function responsiveAdDocument(source)', 'content="width=device-width,initial-scale=1"']) assert.ok(jsText.includes(marker), '广告片段响应式视口：' + marker);
    assert.equal(jsText.includes('allow-same-origin'), true, '仅注释说明未授予同源权限'); assert.equal(/frame\.setAttribute\('sandbox', '[^']*allow-same-origin/.test(jsText), false, 'iframe sandbox绝不允许同源'); assert.equal(jsText.includes('iframe sandbox'), false);
    assert.equal(jsText.includes('账号未知'), false, '手机页脚不再渲染账号未知说明'); assert.equal(jsText.includes('浏览器直连'), false);
    for (const marker of ["el.deviceName.textContent = ''; el.deviceName.hidden = true;", 'var accountSep = el.deviceName.previousElementSibling; if (accountSep) accountSep.hidden = true;', "el.deviceName.textContent = L('无账号体系 · 本机直连');"]) assert.ok(jsText.includes(marker), '页脚精简与电脑端保留：' + marker);
    for (const marker of ['function openLocatorSettings', '/api/locator-settings', 'textCover:', "textLabel = L('文件预览')", "classList.toggle('cover-text'", '自定义定位文件夹']) assert.ok(jsText.includes(marker), '电脑端新功能脚本标记：' + marker);
    // 电脑端真正双语：默认仍中文，?lang=en 与操作菜单语言项进入真实英文；这是内置词典与渲染分支，不是展示页 P 图。
    assert.ok(jsText.includes("var enFit = document.createElement('style'); enFit.id = 'pc-en-fit';"), '英文排版适配由真实电脑端脚本注入');
    for (const marker of ["if (/^en(?:[-_]|$)/.test(q)) return 'en';", "if (/^zh(?:[-_]|$)/.test(q)) return 'zh';", "if (IS_PC) return 'zh';", "document.documentElement.lang = 'en'; document.title = 'Hongdou Transfer';", "el.langBtn.addEventListener('click'", "target.searchParams.set('lang', LANG === 'zh' ? 'en' : 'zh');", "LANG === 'en' ? kindLabel(kind) + ' preview'"]) assert.ok(jsText.includes(marker), '电脑端英文真实入口与渲染：' + marker);
    const enBlock = /var EN = \{([\s\S]*?)\n  \};/.exec(jsText); assert.ok(enBlock, '内置英文词典可读取'); const enMap = JSON.parse('{' + enBlock[1] + '}'); assert.equal(Object.keys(enMap).length, 333, '中英文共用一份内置词典，最终 333 条');
    for (const [zhKey, enVal] of Object.entries({'界面语言：English': 'Interface language: Chinese', '本机操作': 'This PC', '查看本机保存信息': 'Connection & storage info', '自定义定位文件夹': 'Custom locate folder', '打开本机接收文件夹': 'Open receive folder', '正在检查并保存…': 'Checking and saving…', '无账号体系 · 本机直连': 'No account · Direct connection', '刚刚': 'Now', '手机相机拍照': 'Take a photo with your phone camera', '手机相机录制视频': 'Record a video with your phone camera'})) assert.equal(enMap[zhKey], enVal, '电脑端英文词条：' + zhKey);
    assert.equal(Object.values(enMap).some((v) => /[’‘“”]/.test(v)), false, '英文词条使用直引号，避免自制字体把弯引号渲染成异常间距');
    assert.ok(jsText.includes("html[lang=\"en\"] .file .newtag{font-size:11px;") && jsText.includes("html[lang=\"en\"] .cap-sub{font-size:13px;"), '仅英文收紧徽标与辅助字号，给长英文名称留出空间');
    const desktopHtml = (await req(pcBase)).body.toString('utf8');
    assert.equal((desktopHtml.match(/id="langBtn"/g) || []).length, 1); assert.ok(desktopHtml.includes('<span>界面语言：English</span>'), '默认中文菜单里可点切换至真正的英文界面');
    assert.equal(desktopHtml.includes('enFit'), false, '适配规则由脚本按语言注入，不改写内嵌中文定稿');
    // Empty real state, not demo values.
    let pc0 = (await req(pcBase + '/api/state')).json, ph0 = (await req(phoneBase + '/api/state')).json;
    assert.equal(pc0.version, '0.2.1'); assert.equal(pc0.records.length, 0); assert.equal(pc0.inbox.length, 0); assert.equal(pc0.sent.length, 0); assert.ok(pc0.network && pc0.server.hostname); assert.equal(pc0.local.inboxExists, true); assert.equal(ph0.local, null); assert.equal(ph0.network.type, 'loopback');
    pcEvents = sseOpen(pcBase + '/api/events'); phoneEvents = sseOpen(phoneBase + '/api/events'); await Promise.all([pcEvents.done, phoneEvents.done]);
    assert.equal(pcEvents.status, 200); assert.match(pcEvents.headers.get('content-type'), /^text\/event-stream/); assert.equal(pcEvents.headers.get('cache-control'), 'no-store, no-transform');
    // Input validation without allocating oversized files.
    const tooMany = await req(pcBase + '/api/transfers', json('POST', { clientKey: 'too-many-001', text: '', files: Array.from({ length: 21 }, (_, i) => ({ name: 'f' + i, size: 0, type: '' })) })); assert.equal(tooMany.status, 400);
    const tooBig = await req(pcBase + '/api/transfers', json('POST', { clientKey: 'too-big-0001', text: '', files: [{ name: 'huge.bin', size: 2 * 1024 ** 3 + 1, type: '' }] })); assert.equal(tooBig.status, 413);
    const tooText = await req(pcBase + '/api/transfers', json('POST', { clientKey: 'too-text-001', text: '字'.repeat(360000), files: [] })); assert.equal(tooText.status, 413);
    // PC -> phone: text + 256 KiB binary + real PNG + UTF-8 txt. Slow first file proves progress comes from actual bytes received.
    const text = '电脑端的真实文字\n第二行，原样保存。'; const big = Buffer.alloc(256 * 1024); for (let i = 0; i < big.length; i++) big[i] = (i * 37 + 11) & 255; const note = Buffer.from('购物清单\n牛奶\n全麦面包\n', 'utf8'); const pcKey = 'pc-key-' + crypto.randomBytes(12).toString('hex');
    const files = [{ name: '大文件.bin', size: big.length, type: 'application/octet-stream' }, { name: '真实图片.png', size: PNG.length, type: 'image/png' }, { name: '便签.txt', size: note.length, type: 'text/plain' }];
    let created = await req(pcBase + '/api/transfers', json('POST', { clientKey: pcKey, text, files })); assert.equal(created.status, 201); assert.equal(created.json.items.length, 4); const pcBatch = created.json.id; assert.equal(created.json.totalBytes, Buffer.byteLength(text) + big.length + PNG.length + note.length);
    await waitFor(() => pcEvents.events.some((e) => e.type === 'transfer' && e.transfer.id === pcBatch), 2000, 'create SSE'); await waitFor(() => phoneEvents.events.some((e) => e.type === 'transfer' && e.transfer.id === pcBatch), 2000, 'cross-client SSE');
    assert.equal((await req(phoneBase + '/api/transfers/' + pcBatch + '/commit', { method: 'POST' })).status, 404);
    const beforeCommit = await req(pcBase + '/api/transfers/' + pcBatch + '/commit', { method: 'POST' }); assert.equal(beforeCommit.status, 409);
    const slow = slowPut(pcBase + '/api/transfers/' + pcBatch + '/items/' + created.json.items[1].id, big);
    await waitFor(async () => { const s = (await req(phoneBase + '/api/state')).json; const t = s.activeTransfers.find((x) => x.id === pcBatch); return t && t.bytesDone > Buffer.byteLength(text) && t.bytesDone < created.json.totalBytes && t.percent > 0 && t.percent < 100; }, 2500, 'real partial bytes');
    assert.equal((await req(phoneBase + '/api/state')).json.inbox.length, 0, '暂存内容在提交前不得出现在真实接收列表');
    const slowRes = await slow; assert.equal(slowRes.status, 200); assert.equal(JSON.parse(slowRes.body).ok, true);
    for (const idx of [0, 2, 3]) { const p = created.json.items[idx], payload = idx === 0 ? Buffer.from(text, 'utf8') : idx === 2 ? PNG : note; const up = await req(pcBase + '/api/transfers/' + pcBatch + '/items/' + p.id, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: payload }); assert.equal(up.status, 200); assert.equal(up.json.done, true); }
    await waitFor(() => pcEvents.events.some((e) => e.type === 'transfer' && e.transfer.id === pcBatch && e.transfer.status === 'uploading' && e.transfer.percent > 0 && e.transfer.percent < 100), 2500, 'progress SSE 0<p<100');
    const committed = await req(pcBase + '/api/transfers/' + pcBatch + '/commit', { method: 'POST' }); assert.equal(committed.status, 200); assert.equal(committed.json.ok, true); assert.equal(committed.json.records.length, 4);
    await waitFor(() => pcEvents.events.some((e) => e.type === 'transfer' && e.transfer.id === pcBatch && e.transfer.status === 'completed' && e.transfer.percent === 100), 2500, 'complete SSE'); await waitFor(() => phoneEvents.events.some((e) => e.type === 'update' && e.reason === 'commit'), 2500, 'commit update SSE');
    const recs = committed.json.records; assert.deepEqual(recs.map((r) => r.kind), ['text', 'file', 'image', 'text']); assert.equal(recs[0].title, '电脑端的真实文字 第二行，原样保存。'); assert.equal(recs[1].title, '大文件.bin'); assert.equal(recs[2].title, '真实图片.png'); assert.equal(recs[3].title, '便签.txt');
    const outbox = path.join(dataDir, '待手机接收'); for (const r of recs) assert.ok(fs.existsSync(path.join(outbox, r.storedName)));
    assert.ok(fs.readFileSync(path.join(outbox, recs[1].storedName)).equals(big)); assert.ok(fs.readFileSync(path.join(outbox, recs[2].storedName)).equals(PNG));
    let pc = (await req(pcBase + '/api/state')).json, ph = (await req(phoneBase + '/api/state')).json;
    assert.equal(pc.inbox.length, 0); assert.equal(pc.sent.length, 4); assert.equal(pc.sent.every((r) => r.unread === false && r.available === true), true); assert.equal(ph.inbox.length, 4); assert.equal(ph.sent.length, 0); assert.equal(ph.inbox.every((r) => r.unread === true && r.available === true), true); assert.equal(ph.inbox.find((r) => r.id === recs[2].id).queueItemId, recs[2].id);
    // Idempotent replay while server memory still has the committed batch.
    const replay = await req(pcBase + '/api/transfers', json('POST', { clientKey: pcKey, text, files })); assert.equal(replay.status, 200); assert.equal(replay.json.idempotent, true); assert.deepEqual(replay.json.records.map((r) => r.id).sort(), recs.map((r) => r.id).sort()); assert.equal(fs.readdirSync(outbox).length, 4);
    // Shared favorite is persisted; read is per-side and only receiver starts unread.
    const phoneRead = await req(phoneBase + '/api/records/' + recs[2].id + '/read', json('POST', {})); assert.equal(phoneRead.status, 200); assert.equal(phoneRead.json.unread, false);
    const fav = await req(phoneBase + '/api/records/' + recs[2].id + '/favorite', json('POST', { favorite: true })); assert.equal(fav.status, 200); assert.equal(fav.json.favorite, true);
    await waitFor(() => pcEvents.events.some((e) => e.type === 'update' && e.reason === 'favorite'), 2000, 'favorite SSE');
    pc = (await req(pcBase + '/api/state')).json; ph = (await req(phoneBase + '/api/state')).json; assert.equal(ph.inbox.find((r) => r.id === recs[2].id).unread, false); assert.equal(pc.sent.find((r) => r.id === recs[2].id).favorite, true); assert.equal(ph.inbox.find((r) => r.id === recs[2].id).favorite, true);
    let raw = JSON.parse(await fsp.readFile(path.join(dataDir, '收发记录.json'), 'utf8')); assert.equal(raw.find((r) => r.id === recs[2].id).readBy.phone, true); assert.equal(raw.find((r) => r.id === recs[2].id).readBy.pc, true);
    // Range, real MIME and download disposition on media; true complete text.
    const ranged = await req(phoneBase + '/api/records/' + recs[2].id + '/media', { headers: { Range: 'bytes=0-7' } }); assert.equal(ranged.status, 206); assert.equal(ranged.headers.get('content-type'), 'image/png'); assert.equal(ranged.headers.get('content-range'), 'bytes 0-7/' + PNG.length); assert.ok(ranged.body.equals(PNG.subarray(0, 8)));
    const dl = await req(phoneBase + '/api/records/' + recs[2].id + '/media?download=1'); assert.equal(dl.status, 200); assert.equal(dl.headers.get('content-type'), 'application/octet-stream'); assert.match(dl.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''/); assert.ok(dl.body.equals(PNG));
    // 自动切回局域网：探针只在不含私有令牌时拒绝；探针是小 GIF、禁止缓存；状态只有 Tailscale 入站手机才会携带私有 LAN 候选。
    assert.equal(ph.network.type, 'loopback'); assert.equal(ph.lanOrigins, undefined); assert.equal(pc.lanOrigins, undefined);
    const probeGif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
    const probe = await req(phoneBase + '/assets/lan-probe.gif?lan-probe=test'); assert.equal(probe.status, 200); assert.equal(probe.headers.get('content-type'), 'image/gif'); assert.equal(probe.headers.get('cache-control'), 'no-store'); assert.ok(probe.body.equals(probeGif), '真实可解码的 1×1 GIF 探针');
    assert.equal((await req(base + '/assets/lan-probe.gif')).status, 404); assert.equal((await req(pcBase + '/assets/lan-probe.gif')).status, 404);
    const autoJs = (await req(phoneBase + '/assets/app.js')).body.toString('utf8');
    const autoServer = fs.readFileSync(entry, 'utf8');
    for (const marker of ['if (side === \'phone\' && network.type === \'tailscale\') state.lanOrigins = lanOrigins();', "if (!isPrivate || found.includes(address)) continue;", "if (isPhone && req.method === 'GET' && sub === '/assets/lan-probe.gif')"]) assert.ok(autoServer.includes(marker), '服务端缺少局域网自动切换契约：' + marker);
    for (const marker of ['function lanProbeUrls(origin)', 'new Image()', '/assets/lan-probe.gif', 'function safeToLeaveOrigin()', "!String(el.msg.value || '').trim() && !modalOpen", "data.network.type !== 'tailscale'", 'location.replace(target)', 'armLanSwitch(1400, false)', 'armLanSwitch(3200, true)', 'armLanSwitch(350, true)', "image.referrerPolicy = 'no-referrer'"]) assert.ok(autoJs.includes(marker), '客户端缺少局域网自动切换契约：' + marker);
    const txtApi = await req(phoneBase + '/api/records/' + recs[0].id + '/text'); assert.equal(txtApi.status, 200); assert.equal(txtApi.json.text, text); const noteApi = await req(pcBase + '/api/records/' + recs[3].id + '/text'); assert.equal(noteApi.json.text, note.toString('utf8')); assert.equal((await req(pcBase + '/api/records/' + recs[1].id + '/text')).status, 415);
    assert.equal((await req(pcBase + '/api/open-inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json.launched, false);
    // Hide from PC is single-ended and leaves the physical outgoing copy and phone availability intact.
    const hidden = await req(pcBase + '/api/history/' + recs[3].id, { method: 'DELETE' }); assert.equal(hidden.status, 200); pc = (await req(pcBase + '/api/state')).json; ph = (await req(phoneBase + '/api/state')).json; assert.equal(pc.sent.some((r) => r.id === recs[3].id), false); assert.equal(fs.existsSync(path.join(outbox, recs[3].storedName)), true); assert.equal(ph.inbox.some((r) => r.id === recs[3].id), true);
    // Phone received x is the old real /item delete: removes only that queued copy and drops it from phone inbox/sent history projection; PC sent history remains.
    const removed = recs[0]; assert.equal((await req(phoneBase + '/item/' + removed.id, { method: 'DELETE' })).status, 200); assert.equal(fs.existsSync(path.join(outbox, removed.storedName)), false); assert.equal(fs.existsSync(path.join(outbox, recs[1].storedName)), true); ph = (await req(phoneBase + '/api/state')).json; assert.equal(ph.inbox.length, 3); assert.equal(ph.inbox.some((r) => r.id === removed.id), false); assert.equal((await req(phoneBase + '/api/records/' + removed.id + '/media')).status, 404); pc = (await req(pcBase + '/api/state')).json; assert.equal(pc.sent.some((r) => r.id === removed.id), true, '手机移除待接收不删电脑发送记录');
    // Abort mid-upload: stage part removed, failure event emitted, same key resumes, retry commits exactly once.
    const retryKey = 'retry-key-' + crypto.randomBytes(10).toString('hex'); const retryBuf = Buffer.alloc(8192, 0x5a); const retryText = '中断后重试，不应重复。'; const retryRec = await req(pcBase + '/api/transfers', json('POST', { clientKey: retryKey, text: retryText, files: [{ name: '重试.bin', size: retryBuf.length, type: 'application/octet-stream' }] })); assert.equal(retryRec.status, 201); const rb = retryRec.json.id; const ri = retryRec.json.items[1].id;
    await abortedPut(pcBase + '/api/transfers/' + rb + '/items/' + ri, retryBuf);
    await waitFor(() => pcEvents.events.some((e) => e.type === 'transfer' && e.transfer.id === rb && e.transfer.status === 'failed'), 2500, 'failed SSE');
    const staging = path.join(dataDir, '.upload-staging'); await waitFor(() => treeFiles(staging).every((f) => !f.endsWith('.part')), 2000, 'part cleanup'); assert.equal(fs.existsSync(path.join(outbox, recs[1].storedName)), true);
    const resumed = await req(pcBase + '/api/transfers', json('POST', { clientKey: retryKey, text: retryText, files: [{ name: '重试.bin', size: retryBuf.length, type: 'application/octet-stream' }] })); assert.equal(resumed.status, 200); assert.equal(resumed.json.resumed, true); assert.equal(resumed.json.id, rb); assert.equal(resumed.json.items[1].done, false); assert.equal(resumed.json.items[1].id, ri);
    assert.equal((await req(pcBase + '/api/transfers/' + rb + '/commit', { method: 'POST' })).status, 409);
    assert.equal((await req(pcBase + '/api/transfers/' + rb + '/items/' + ri, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: retryBuf })).json.done, true);
    const retryDone = await req(pcBase + '/api/transfers/' + rb + '/commit', { method: 'POST' }); assert.equal(retryDone.status, 200); assert.equal(retryDone.json.records.length, 2); assert.ok(fs.readFileSync(path.join(outbox, retryDone.json.records[1].storedName)).equals(retryBuf));
    // Phone -> PC true upload: text + PNG + txt; files land in real inbox byte-for-byte, phone sent persists.
    const phoneKey = 'phone-key-' + crypto.randomBytes(10).toString('hex'); const msg = '手机发来的真实回复\n含第二行。'; const mtext = '来自手机的文字附件\nA→B'; const pFiles = [{ name: '手机照片.png', size: PNG.length, type: 'image/png' }, { name: '手机文字.txt', size: Buffer.byteLength(mtext), type: 'text/plain' }]; const pcIn = await req(phoneBase + '/api/transfers', json('POST', { clientKey: phoneKey, text: msg, files: pFiles })); assert.equal(pcIn.status, 201); assert.equal(pcIn.json.items.length, 3);
    for (let i = 0; i < pcIn.json.items.length; i++) { const payload = i === 0 ? Buffer.from(msg, 'utf8') : i === 1 ? PNG : Buffer.from(mtext, 'utf8'); assert.equal((await req(phoneBase + '/api/transfers/' + pcIn.json.id + '/items/' + pcIn.json.items[i].id, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: payload })).status, 200); }
    const inDone = await req(phoneBase + '/api/transfers/' + pcIn.json.id + '/commit', { method: 'POST' }); assert.equal(inDone.status, 200); assert.equal(inDone.json.records.length, 3); const inRecs = inDone.json.records;
    pc = (await req(pcBase + '/api/state')).json; ph = (await req(phoneBase + '/api/state')).json;
    assert.equal(pc.inbox.length, 3); assert.equal(pc.inbox.every((r) => r.unread === true), true); assert.equal(pc.records.length, pc.inbox.length + pc.sent.length); assert.equal(ph.sent.length, 3); assert.equal(ph.sent.every((r) => r.unread === false && r.available === true), true); assert.equal(ph.inbox.length, 5); // 原待接收3项 + 刚刚真实重试成功的电脑文字与文件2项
    for (const r of inRecs) assert.ok(fs.existsSync(path.join(inbox, r.storedName))); assert.ok(fs.readFileSync(path.join(inbox, inRecs[1].storedName)).equals(PNG)); assert.equal(fs.readFileSync(path.join(inbox, inRecs[2].storedName), 'utf8'), mtext); assert.equal(fs.readFileSync(path.join(inbox, inRecs[0].storedName), 'utf8'), msg);
    assert.equal((await req(pcBase + '/api/records/' + inRecs[0].id + '/read', json('POST', {}))).status, 200); pc = (await req(pcBase + '/api/state')).json; ph = (await req(phoneBase + '/api/state')).json; assert.equal(pc.inbox.find((r) => r.id === inRecs[0].id).unread, false); assert.equal(ph.sent.find((r) => r.id === inRecs[0].id).unread, false);
    assert.equal((await req(phoneBase + '/api/records/' + inRecs[1].id + '/open', json('POST', {}))).status, 403); assert.equal((await req(phoneBase + '/api/open-inbox', json('POST', {}))).status, 403);
    assert.equal((await req(pcBase + '/api/records/' + inRecs[1].id + '/media')).headers.get('content-type'), 'image/png');
    // PC hiding an incoming record does not delete inbox file nor touch phone's sent record.
    assert.equal((await req(pcBase + '/api/history/' + inRecs[2].id, { method: 'DELETE' })).status, 200); assert.ok(fs.existsSync(path.join(inbox, inRecs[2].storedName))); pc = (await req(pcBase + '/api/state')).json; ph = (await req(phoneBase + '/api/state')).json; assert.equal(pc.inbox.some((r) => r.id === inRecs[2].id), false); assert.equal(ph.sent.some((r) => r.id === inRecs[2].id), true);
    // No tokens in service log or state payloads; config tokens kept.
    const log = await fsp.readFile(serviceLog, 'utf8'); assert.ok(log.includes('服务已启动')); for (const secret of [cfg.admin, cfg.phone]) { assert.equal(log.includes(secret), false); assert.equal(JSON.stringify(pc).includes(secret), false); assert.equal(JSON.stringify(ph).includes(secret), false); } assert.equal(log.includes('/a/') || log.includes('/p/'), false);
    const snapshotOutbox = fs.readdirSync(outbox).sort();
    // Stop, restart same data dir/port: receipts survive ambiguous response replay; read/favorite/hide/items persist in real files.
    await stop(active); active = child(env); await waitReady(active, base);
    const afterRestartReplay = await req(pcBase + '/api/transfers', json('POST', { clientKey: pcKey, text, files })); assert.equal(afterRestartReplay.status, 200); assert.equal(afterRestartReplay.json.idempotent, true); assert.deepEqual(afterRestartReplay.json.records.map((r) => r.id).sort(), recs.map((r) => r.id).sort()); assert.deepEqual(fs.readdirSync(outbox).sort(), snapshotOutbox);
    pc = (await req(pcBase + '/api/state')).json; ph = (await req(phoneBase + '/api/state')).json;
    assert.equal(pc.sent.some((r) => r.id === recs[3].id), false, 'PC 隐藏重启保持'); assert.equal(ph.inbox.some((r) => r.id === recs[2].id), true, '手机端不受电脑隐藏影响'); assert.equal(ph.inbox.find((r) => r.id === recs[2].id).favorite, true); assert.equal(ph.inbox.find((r) => r.id === recs[2].id).unread, false); assert.equal(pc.inbox.some((r) => r.id === inRecs[0].id && r.unread === false), true); assert.equal(await fsp.readFile(path.join(dataDir, '连接配置.json'), 'utf8'), cfgRaw);
    assert.equal(pc.inbox.some((r) => r.id === inRecs[2].id), false); assert.equal(ph.sent.some((r) => r.id === inRecs[2].id), true);
    assert.equal(treeFiles(staging).length, 0);
  } finally {
    try { if (pcEvents) pcEvents.close(); if (phoneEvents) phoneEvents.close(); } catch {}
    await stop(active);
    await fsp.rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('损坏的既有历史不被清空或覆盖；拒绝提交并回滚新文件', async () => {
  const temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'huchuan-corrupt-'));
  const dataDir = path.join(temp, '数据'), inbox = path.join(temp, '收件'), port = await freePort(), base = 'http://127.0.0.1:' + port; const historyFile = path.join(dataDir, '收发记录.json');
  await fsp.mkdir(dataDir, { recursive: true }); const broken = '[{"id":"keep-me","name":"旧记录","from":"phone","hidden":[]},  /* 损坏 */'; await fsp.writeFile(historyFile, broken, 'utf8');
  const env = { ...process.env, TRANSFER_DATA_DIR: dataDir, TRANSFER_INBOX: inbox, TRANSFER_PORT: String(port), TRANSFER_LISTEN_HOST: '127.0.0.1' }; const p = child(env);
  try {
    await waitReady(p, base); const cfg = JSON.parse(await fsp.readFile(path.join(dataDir, '连接配置.json'), 'utf8')); const phoneBase = base + '/p/' + cfg.phone, pcBase = base + '/a/' + cfg.admin;
    const pc = (await req(pcBase + '/api/state')).json, ph = (await req(phoneBase + '/api/state')).json; assert.equal(pc.historyAvailable, false); assert.equal(ph.historyAvailable, false); assert.equal(pc.records.length, 0); assert.equal(fs.readFileSync(historyFile, 'utf8'), broken);
    const created = await req(phoneBase + '/api/transfers', json('POST', { clientKey: 'corrupt-guard-001', text: '不能覆盖旧记录', files: [] })); assert.equal(created.status, 201); const c = await req(phoneBase + '/api/transfers/' + created.json.id + '/commit', { method: 'POST' }); assert.equal(c.status, 500); assert.ok(c.json.error.includes('未覆盖')); assert.equal(fs.readFileSync(historyFile, 'utf8'), broken); assert.equal(fs.existsSync(inbox) ? fs.readdirSync(inbox).length : 0, 0, '提交失败须回滚新增接收文件'); assert.equal(fs.existsSync(historyFile + '.tmp'), false); assert.equal((await req(phoneBase + '/api/records/not-real/read', json('POST', {}))).status, 404);
  } finally { await stop(p); await fsp.rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
});


test('电脑端定位文件夹：仅电脑端可设置、完整路径校验、独立持久化、自定义目录优先于默认打开并支持恢复默认', async () => {
  const temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'huchuan-locator-'));
  const dataDir = path.join(temp, '运行 数据'), inbox = path.join(temp, '默认接收 目录'), custom = path.join(temp, '我的 资料 文件夹');
  await fsp.mkdir(custom, { recursive: true }); const notFolder = path.join(temp, '这是一个文件.txt'); await fsp.writeFile(notFolder, 'not a folder');
  const port = await freePort(), base = 'http://127.0.0.1:' + port;
  const env = { ...process.env, TRANSFER_DATA_DIR: dataDir, TRANSFER_INBOX: inbox, TRANSFER_PORT: String(port), TRANSFER_LISTEN_HOST: '127.0.0.1', TRANSFER_NO_SHELL: '1' };
  let active = child(env);
  try {
    await waitReady(active, base);
    const settingsFile = path.join(dataDir, '电脑端设置.json');
    let cfg = JSON.parse(await fsp.readFile(path.join(dataDir, '连接配置.json'), 'utf8')); const pcBase = base + '/a/' + cfg.admin, phoneBase = base + '/p/' + cfg.phone;
    const pcState = async () => (await req(pcBase + '/api/state')).json;
    let pc = await pcState(); assert.deepEqual(pc.local.locator, { custom: false, folder: '', exists: false }, '未设置时默认定位'); assert.equal((await req(phoneBase + '/api/state')).json.local, null); assert.equal(fs.existsSync(settingsFile), false, '未保存时不改动机主运行数据');
    // Real record for default /select,file path; text auto record is in outbox.
    const made = await req(pcBase + '/api/transfers', json('POST', { clientKey: 'locator-test-' + crypto.randomBytes(8).toString('hex'), text: '定位设置测试原文', files: [] })); assert.equal(made.status, 201); const up = await req(pcBase + '/api/transfers/' + made.json.id + '/items/' + made.json.items[0].id, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: made.json.items[0].kind === 'text' ? Buffer.from('定位设置测试原文') : Buffer.alloc(0) }); assert.equal(up.status, 200); const done = await req(pcBase + '/api/transfers/' + made.json.id + '/commit', { method: 'POST' }); assert.equal(done.status, 200); const rec = done.json.records[0]; const outFile = path.join(dataDir, '待手机接收', rec.storedName); assert.ok(fs.existsSync(outFile));
    let opened = await req(pcBase + '/api/open-inbox', json('POST', {})); assert.deepEqual([opened.status, opened.json.launched, opened.json.reason, opened.json.mode, opened.json.custom, opened.json.target], [200, false, 'test-mode', 'folder', false, path.resolve(inbox)]);
    opened = await req(pcBase + '/api/records/' + rec.id + '/open', json('POST', {})); assert.deepEqual([opened.status, opened.json.launched, opened.json.mode, opened.json.custom, opened.json.target], [200, false, 'file', false, path.resolve(outFile)]);
    const cfgRaw = await fsp.readFile(path.join(dataDir, '连接配置.json'), 'utf8'), historyRaw = await fsp.readFile(path.join(dataDir, '收发记录.json'), 'utf8');
    // Authorization and validation never write.
    assert.equal((await req(phoneBase + '/api/locator-settings', json('POST', { folder: custom }))).status, 403); assert.equal((await req(phoneBase + '/api/open-inbox', json('POST', {}))).status, 403);
    for (const bad of [{}, { folder: 123 }, { folder: 'relative\\folder' }, { folder: notFolder }, { folder: path.join(temp, '不存在的文件夹') }, { folder: 'bad\u0000path' }]) { const r = await req(pcBase + '/api/locator-settings', json('POST', bad)); assert.equal(r.status, 400, JSON.stringify(bad)); assert.ok(r.json.error.length > 2); assert.equal(fs.existsSync(settingsFile), false); }
    // Paste-as-path with surrounding quotes is accepted; persisted separately from config/history.
    let saved = await req(pcBase + '/api/locator-settings', json('POST', { folder: '  "' + custom + '"  ' })); assert.equal(saved.status, 200); assert.deepEqual(saved.json.locator, { custom: true, folder: path.resolve(custom), exists: true }); assert.deepEqual(JSON.parse(await fsp.readFile(settingsFile, 'utf8')), { locatorFolder: path.resolve(custom) }); assert.equal(await fsp.readFile(path.join(dataDir, '连接配置.json'), 'utf8'), cfgRaw); assert.equal(await fsp.readFile(path.join(dataDir, '收发记录.json'), 'utf8'), historyRaw);
    pc = await pcState(); assert.deepEqual(pc.local.locator, { custom: true, folder: path.resolve(custom), exists: true }); assert.equal((await req(phoneBase + '/api/state')).json.local, null, '手机端不暴露电脑路径'); assert.equal((await req(pcBase + '/api/local-info')).json.locator.folder, path.resolve(custom));
    opened = await req(pcBase + '/api/open-inbox', json('POST', {})); assert.deepEqual([opened.status, opened.json.mode, opened.json.custom, opened.json.target], [200, 'folder', true, path.resolve(custom)]);
    opened = await req(pcBase + '/api/records/' + rec.id + '/open', json('POST', {})); assert.deepEqual([opened.status, opened.json.mode, opened.json.custom, opened.json.target], [200, 'folder', true, path.resolve(custom)], '记录定位也必须打开指定文件夹而非原文件所在目录');
    // Persists across real service restart, untouched config/history.
    await stop(active); active = child(env); await waitReady(active, base); pc = await pcState(); assert.deepEqual(pc.local.locator, { custom: true, folder: path.resolve(custom), exists: true }); opened = await req(pcBase + '/api/records/' + rec.id + '/open', json('POST', {})); assert.equal(opened.json.target, path.resolve(custom)); assert.equal((await req(phoneBase + '/api/open-inbox', json('POST', {}))).status, 403, '重启后手机端仍无权');
    // Missing chosen directory is reported, not silently redirected; default remains recoverable.
    await fsp.rm(custom, { recursive: true, force: true }); pc = await pcState(); assert.deepEqual(pc.local.locator, { custom: true, folder: path.resolve(custom), exists: false }); opened = await req(pcBase + '/api/open-inbox', json('POST', {})); assert.equal(opened.status, 409); assert.match(opened.json.error, /自定义定位文件夹/); opened = await req(pcBase + '/api/records/' + rec.id + '/open', json('POST', {})); assert.equal(opened.status, 409);
    saved = await req(pcBase + '/api/locator-settings', json('POST', { folder: '   ' })); assert.equal(saved.status, 200); assert.deepEqual(saved.json.locator, { custom: false, folder: '', exists: false }); assert.deepEqual(JSON.parse(await fsp.readFile(settingsFile, 'utf8')), { locatorFolder: '' });
    opened = await req(pcBase + '/api/records/' + rec.id + '/open', json('POST', {})); assert.deepEqual([opened.status, opened.json.mode, opened.json.custom, opened.json.target], [200, 'file', false, path.resolve(outFile)], '恢复默认后回到原定位'); assert.equal(await fsp.readFile(path.join(dataDir, '连接配置.json'), 'utf8'), cfgRaw); assert.equal(await fsp.readFile(path.join(dataDir, '收发记录.json'), 'utf8'), historyRaw);
    assert.equal(treeFiles(inbox).length, 0, '设置动作不移动接收文件'); assert.ok(fs.existsSync(outFile), '设置动作不移动既有记录文件');
  } finally { await stop(active); await fsp.rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
});
