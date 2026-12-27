'use strict';

const os = require('node:os');
const { spawn } = require('node:child_process');
const { loadSettings } = require('./config.cjs');

let settings;
try {
  settings = loadSettings();
} catch (error) {
  console.error('无法加载互传配置：' + error.message);
  process.exit(1);
}

const pcUrl = `http://127.0.0.1:${settings.port}/a/${settings.admin}`;

if (process.argv.includes('--open-pc')) {
  // Admin pages accept loopback connections only. Never print or persist the URL.
  try {
    const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', pcUrl], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => { process.exitCode = 1; });
    child.unref();
  } catch {
    process.exitCode = 1;
  }
} else if (process.argv.includes('--show')) {
  console.log('红豆传输访问地址（含访问令牌，请勿转发或截图）：');
  console.log(`电脑管理端（仅本机）：${pcUrl}`);
  let found = false;
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        console.log(`手机端（可信局域网）：http://${entry.address}:${settings.port}/p/${settings.phone}`);
        found = true;
      }
    }
  }
  if (!found) console.log('未检测到可用的局域网 IPv4 地址；请先连接 Wi-Fi 或以太网。');
  console.log('跨网使用：两台设备登录同一 Tailscale 账号并在线后，将手机地址中的 IP 换成电脑的 Tailscale IPv4 地址。');
  console.log(`运行数据：${settings.dataDir}`);
  console.log(`手机发到电脑的保存位置：${settings.inbox}`);
} else {
  console.error('用法：node access.cjs --show | --open-pc');
  process.exitCode = 2;
}
