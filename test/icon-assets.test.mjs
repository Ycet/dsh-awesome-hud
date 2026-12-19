// dsh-awesome-hud — 图标资产清理回归
// 会话模块标题的鲸鱼图标在 v0.25.2 已移除，assets/icons/session.svg 不再被任何界面加载
// （便笺补全菜单的对话图标用的是客户端内联 SVG），因此删除该文件并同步移除宿主白名单。
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetFileFor } from '../lib/index.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const iconsDir = resolve(root, 'assets/icons');
const hostSource = readFileSync(resolve(root, 'lib/index.js'), 'utf8');

test('未使用图标已清理：session.svg 已删除且白名单不再放行', () => {
  assert.equal(existsSync(resolve(iconsDir, 'session.svg')), false, 'assets/icons/session.svg 应已删除');
  assert.doesNotMatch(hostSource, /"session\.svg": "svg",/, '宿主资产白名单不再包含 session.svg');
  assert.throws(() => assetFileFor('session.svg'), /unknown asset/, '已删除的图标不得再被资产路由放行');
});

test('资产白名单与磁盘 SVG 图标一一对应', () => {
  const block = hostSource.match(/const ASSET_TYPES = Object\.freeze\(\{([\s\S]*?)\n\}\);/);
  assert.ok(block !== null, '应能定位宿主 ASSET_TYPES 白名单');
  const whitelist = [...block[1].matchAll(/"([^"]+\.svg)": "svg"/g)].map((match) => match[1]).sort();
  const onDisk = readdirSync(iconsDir).filter((name) => name.endsWith('.svg')).sort();
  assert.deepEqual(whitelist, onDisk, '白名单与 assets/icons 下的 SVG 必须完全一致');
  for (const name of whitelist) {
    assert.equal(existsSync(resolve(iconsDir, name)), true, `${name} 应存在于 assets/icons`);
    const asset = assetFileFor(name);
    assert.ok(asset.path.endsWith(`/assets/icons/${name}`), asset.path);
    assert.equal(asset.contentType, 'image/svg+xml');
  }
});
