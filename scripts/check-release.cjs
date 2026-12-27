'use strict';

// 发布前卫生检查：防止公开源码误带私有运行数据、内部记录、个人路径或未更新的许可口径。
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const issues = [];
const skippedDirs = new Set(['node_modules', 'build', 'dist', '.tmp', 'coverage', '.archive']);
const privateFiles = new Set(['连接配置.json', '电脑端设置.json', '收发记录.json', '服务日志.txt', '运行日志.txt', '验收记录.md', '.upload-receipts.json']);
const privateDirs = new Set(['待手机接收', '.upload-staging']);
const required = ['LICENSE', 'LICENSING.md', 'README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'CHANGELOG.md', 'package.json', '.gitignore', '.github/workflows/tests.yml', 'docs/安装说明.md', 'docs/图文安装教程.html', 'docs/开源说明书.md', 'docs/软件界面展示.html', 'docs/验证与已知限制.md', 'scripts/check-release.cjs', 'docs/AI部署助手.md', 'icloud-shortcut/使用说明.md', 'icloud-shortcut/SHA256SUMS.txt', 'icloud-shortcut/发送到iCloud手机发送.shortcut', 'icloud-shortcut/send-to-icloud.cherri', 'icloud-shortcut/build_final.py', 'icloud-shortcut/sign_request.mjs'];
const textExt = /\.(md|html|css|js|cjs|mjs|json|yml|yaml|cmd|ps1|vbs|txt|py|cherri)$/i;
const skipText = new Set(['scripts/check-release.cjs', 'licenses/Node-LICENSE.txt']);
const files = [];
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      if (ent.name === '.git') continue; // 正常克隆自带的版本库元数据不属于发布内容；其余忽略目录仍禁止出现在公开树。
      if (skippedDirs.has(ent.name) || privateDirs.has(ent.name)) { issues.push('禁止进入公开树的目录或构建产物: ' + rel); continue; }
      walk(abs);
    } else {
      if (privateFiles.has(ent.name)) issues.push('发现私有运行数据或内部记录: ' + rel);
      if (/\.(exe|msi|dll|pem|key)$/i.test(ent.name)) issues.push('发现不应提交到源码预览的二进制或密钥文件: ' + rel);
      files.push({ abs, rel });
    }
  }
}
walk(root);
for (const rel of required) if (!fs.existsSync(path.join(root, rel))) issues.push('缺少公开基础文件: ' + rel);
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (pkg.license !== 'MIT') issues.push('package.json license 应为 MIT');
if (!/^\d+\.\d+\.\d+$/.test(pkg.version || '')) issues.push('package.json 版本格式不符合语义化版本');
if (pkg.dependencies || pkg.devDependencies) issues.push('当前预览应保持零第三方依赖，如确需引入请同步审阅供应链与许可');
const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
if (!license.startsWith('MIT License') || !license.includes('Permission is hereby granted')) issues.push('LICENSE 不是预期的 MIT 原文');
// 原版 iCloud 工程的二进制与源码保持原样：逐文件重算摘要，避免把签名产物误当文本或发布时被改动。
const sumDir = path.join(root, 'icloud-shortcut');
const sumsPath = path.join(sumDir, 'SHA256SUMS.txt');
if (fs.existsSync(sumsPath)) {
  const lines = fs.readFileSync(sumsPath, 'utf8').split(/\r?\n/).filter(Boolean);
  const listed = new Map();
  for (const line of lines) {
    const m = /^([a-f0-9]{64})  ([^/\\]+)$/.exec(line);
    if (!m) { issues.push('SHA256SUMS.txt 行格式异常: ' + line); continue; }
    listed.set(m[2], m[1]);
    const abs = path.join(sumDir, m[2]);
    if (!fs.existsSync(abs)) { issues.push('SHA256SUMS.txt 列出的原版文件不存在: ' + m[2]); continue; }
    const actual = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    if (actual !== m[1]) issues.push('原版文件哈希与 SHA256SUMS.txt 不一致: ' + m[2]);
  }
  for (const name of ['发送到iCloud手机发送.shortcut', 'send-to-icloud.cherri', 'build_final.py', 'sign_request.mjs']) if (!listed.has(name)) issues.push('SHA256SUMS.txt 缺少原版工程文件: ' + name);
}
const shortcutPath = path.join(sumDir, '发送到iCloud手机发送.shortcut');
if (fs.existsSync(shortcutPath)) {
  const shortcut = fs.readFileSync(shortcutPath);
  if (shortcut.length !== 27366 || shortcut.subarray(0, 4).toString('ascii') !== 'AEA1') issues.push('已签名 iCloud 快捷指令的大小或 AEA1 文件头异常');
}
const forbidden = [
  ['本机用户 ID', /\b11723\b/],
  ['个人用户目录路径', /C:[\\/]+Users[\\/]+(?!user(?:\\|\/|\b)|你|<|%|Public|YOUR)[^\\/\s"'<>]+/i],
  ['疑似真实主机名', /\bDESKTOP-[A-Z0-9]{5,}\b/],
  ['疑似未遮挡的私有地址令牌', /https?:\/\/[^\s"'<>]*\/(?:a|p)\/[A-Za-z0-9_-]{20,}|(?:^|[\s"'=:(])\/(?:a|p)\/[A-Za-z0-9_-]{20,}/],
  ['旧许可或内部审阅口径', /UNLICENSED|审阅样张|审阅稿|待作者决定|尚未选定公开许可证/],
  ['指向已归档的内部验收记录', /验收记录\.md/],
  ['未替换的发布占位', /正式仓库 \/ 源码下载地址尚未公开|本稿不编造链接|当前内部审阅/],
];
let scanned = 0;
for (const f of files) {
  if (!textExt.test(f.rel) || skipText.has(f.rel)) continue;
  scanned++;
  const text = fs.readFileSync(f.abs, 'utf8');
  for (const [label, re] of forbidden) {
    re.lastIndex = 0;
    if (re.test(text)) issues.push(f.rel + ' 命中「' + label + '」');
  }
}
if (issues.length) {
  console.error('发布卫生检查未通过（' + issues.length + ' 项）：');
  for (const msg of [...new Set(issues)]) console.error(' - ' + msg);
  process.exit(1);
}
console.log('发布卫生检查 PASS：' + files.length + ' 个文件，' + scanned + ' 个文本文件；MIT 元数据、必需文档与隐私边界均通过。');
