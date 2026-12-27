'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const DEFAULT_PORT = 18766;
const DEFAULT_HOST = '0.0.0.0';
const DATA_FOLDER_NAME = 'PhonePCTransfer';

function defaultDataDirectory(env) {
  const base = (env.LOCALAPPDATA || '').trim();
  return base ? path.join(base, DATA_FOLDER_NAME) : path.join(os.homedir(), '.phone-pc-transfer');
}

function defaultInbox() {
  return path.join(os.homedir(), 'Documents', '手机电脑互传', '手机发到电脑');
}

function isUsableToken(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 && !/[\r\n\u0000]/.test(value);
}

function readConfig(configFile) {
  let raw;
  try {
    raw = fs.readFileSync(configFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error('无法读取连接配置（' + error.code + '）');
  }
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  if (!raw.trim()) throw new Error('连接配置为空或已损坏，未覆盖原文件');
  let value;
  try { value = JSON.parse(raw); } catch { throw new Error('连接配置不是有效的 JSON，未覆盖原文件'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('连接配置格式无效，未覆盖原文件');
  return value;
}

function parsePort(value) {
  const text = String(value ?? '').trim();
  if (!/^\d{1,5}$/.test(text)) throw new Error('连接配置中的端口无效');
  const port = Number(text);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('连接配置中的端口无效');
  return port;
}

function saveConfig(configFile, value) {
  const temporary = configFile + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temporary, configFile);
}

/**
 * Loads portable settings. The first run creates random access tokens and stores
 * them only in the per-user data directory. Environment variables override the
 * loaded values for that process without writing their values back to disk.
 */
function loadSettings(env = process.env) {
  const dataDir = path.resolve((env.TRANSFER_DATA_DIR || '').trim() || defaultDataDirectory(env));
  fs.mkdirSync(dataDir, { recursive: true });
  const configFile = path.join(dataDir, '连接配置.json');
  const config = readConfig(configFile) || {};
  let changed = false;
  // 已部署的机主配置只读运行：由启动包装器传入实际运行值，避免为补齐默认字段改写原配置字节。
  const keepExisting = env.TRANSFER_KEEP_EXISTING_CONFIG === '1';

  for (const field of ['phone', 'admin']) {
    if (!isUsableToken(config[field])) {
      config[field] = crypto.randomBytes(24).toString('base64url');
      changed = true;
    }
  }

  const inboxOverride = (env.TRANSFER_INBOX || '').trim();
  const inbox = path.resolve(inboxOverride || (typeof config.inbox === 'string' && config.inbox.trim()) || defaultInbox());
  if (typeof config.inbox !== 'string' || !config.inbox.trim()) {
    config.inbox = inbox;
    changed = true;
  }

  const port = parsePort((env.TRANSFER_PORT || '').trim() || config.port || DEFAULT_PORT);
  if (config.port === undefined) {
    config.port = port;
    changed = true;
  }

  const listenHost = ((env.TRANSFER_LISTEN_HOST || '').trim() || config.listenHost || DEFAULT_HOST).trim();
  if (config.listenHost === undefined) {
    config.listenHost = listenHost;
    changed = true;
  }
  if (!listenHost) throw new Error('连接配置中的监听地址无效');

  if (changed && !keepExisting) saveConfig(configFile, config);

  return Object.freeze({
    dataDir,
    configFile,
    inbox,
    outbox: path.join(dataDir, '待手机接收'),
    historyFile: path.join(dataDir, '收发记录.json'),
    serviceLog: path.join(dataDir, '服务日志.txt'),
    phone: env.TRANSFER_PHONE_TOKEN || config.phone,
    admin: env.TRANSFER_ADMIN_TOKEN || config.admin,
    port,
    listenHost,
  });
}

module.exports = { loadSettings, DEFAULT_PORT };
