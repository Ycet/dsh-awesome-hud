// dsh-awesome-hud — v0.25.0：官方连接器清单与行归一的纯函数单测
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFICIAL_CONNECTORS,
  OFFICIAL_CONNECTOR_PACKAGES,
  isOfficialConnectorPackage,
  connectorOfPackage,
  connectorIdOfPackage,
  connectorTitleOf,
  connectorRowsOf,
} from '../lib/connectors.js';

test('官方连接器清单：7 项、固定官方顺序、中英回退名齐全', () => {
  assert.deepEqual(OFFICIAL_CONNECTORS.map((item) => item.id), [
    'feishu', 'wecom', 'dingtalk', 'tencent-meeting', 'notion', 'tencent-docs', 'linear',
  ]);
  assert.deepEqual([...OFFICIAL_CONNECTOR_PACKAGES], [
    '@deepseek-ai/dsh-feishu', '@deepseek-ai/dsh-wecom', '@deepseek-ai/dsh-dingtalk',
    '@deepseek-ai/dsh-tencent-meeting', '@deepseek-ai/dsh-notion', '@deepseek-ai/dsh-tencent-docs', '@deepseek-ai/dsh-linear',
  ]);
  for (const item of OFFICIAL_CONNECTORS) {
    assert.ok(item.zh !== '' && item.en !== '', `${item.id} 需要中英回退名`);
  }
  assert.deepEqual(
    OFFICIAL_CONNECTORS.map((item) => item.zh),
    ['飞书', '企业微信', '钉钉', '腾讯会议', 'Notion', '腾讯文档', 'Linear'],
  );
});

test('白名单判定：只认 7 个官方连接器包名', () => {
  assert.equal(isOfficialConnectorPackage('@deepseek-ai/dsh-notion'), true);
  assert.equal(isOfficialConnectorPackage('dsh-awesome-hud'), false);
  assert.equal(isOfficialConnectorPackage('@deepseek-ai/dsh-client-ui-connectors'), false);
  assert.equal(isOfficialConnectorPackage(''), false);
  assert.equal(isOfficialConnectorPackage(null), false);
  assert.equal(connectorOfPackage('@deepseek-ai/dsh-linear')?.id, 'linear');
  assert.equal(connectorOfPackage('nope'), null);
  assert.equal(connectorIdOfPackage('@deepseek-ai/dsh-tencent-docs'), 'tencent-docs');
  assert.equal(connectorIdOfPackage('nope'), null);
});

test('connectorTitleOf：meta.title 优先（按语言），缺失回退内置中英名，再回退包名', () => {
  const bundle = { name: '@deepseek-ai/dsh-feishu', meta: { title: { zh: '内测飞书', en: 'Feishu Lab' } } };
  assert.equal(connectorTitleOf(bundle, 'zh-CN'), '内测飞书');
  assert.equal(connectorTitleOf(bundle, 'en-US'), 'Feishu Lab');
  // 语言表缺 zh 时按主语言或 en 回退。
  const zhOnlyEn = { name: '@deepseek-ai/dsh-feishu', meta: { title: { en: 'Feishu' } } };
  assert.equal(connectorTitleOf(zhOnlyEn, 'zh-CN'), 'Feishu');
  // meta.title 缺失 → 内置名（按语言取中/英）。
  assert.equal(connectorTitleOf({ name: '@deepseek-ai/dsh-feishu' }, 'zh-CN'), '飞书');
  assert.equal(connectorTitleOf({ name: '@deepseek-ai/dsh-feishu' }, 'en-US'), 'Feishu');
  assert.equal(connectorTitleOf({ name: '@deepseek-ai/dsh-wecom' }, 'ja-JP'), 'WeCom');
  // 非官方包名 → 包名本身。
  assert.equal(connectorTitleOf({ name: 'some-bundle' }, 'zh-CN'), 'some-bundle');
  assert.equal(connectorTitleOf(null, 'zh-CN'), '');
});

test('connectorRowsOf：只保留已安装项，保持官方顺序，透传 meta.icon', () => {
  const bundles = [
    { name: '@deepseek-ai/dsh-linear', installed: true, enabled: false, meta: { icon: 'data:image/png;base64,linear' } },
    { name: '@deepseek-ai/dsh-notion', installed: true, enabled: true, meta: { title: { zh: 'Notion', en: 'Notion' }, icon: 'data:image/png;base64,notion' } },
    { name: '@deepseek-ai/dsh-feishu', installed: false, enabled: false },
    { name: '@deepseek-ai/dsh-wecom', installed: false, enabled: false, meta: { icon: 'data:image/png;base64,wecom' } },
  ];
  const rows = connectorRowsOf(bundles, 'zh-CN');
  assert.deepEqual(rows, [
    { kind: 'connector', name: '@deepseek-ai/dsh-notion', id: 'notion', title: 'Notion', enabled: true, installed: true, icon: 'data:image/png;base64,notion' },
    { kind: 'connector', name: '@deepseek-ai/dsh-linear', id: 'linear', title: 'Linear', enabled: false, installed: true, icon: 'data:image/png;base64,linear' },
  ]);
});

test('connectorRowsOf：图标缺失、bundle 形状异常、空输入都健壮', () => {
  const rows = connectorRowsOf([
    null,
    'oops',
    { name: '@deepseek-ai/dsh-dingtalk', installed: true, enabled: true },
    { name: '@deepseek-ai/dsh-dingtalk', installed: true, enabled: true },
    { name: '@deepseek-ai/dsh-notion', installed: true, enabled: true, meta: { icon: '' } },
    { name: '@deepseek-ai/dsh-linear', installed: 'yes', enabled: true },
  ], 'en-US');
  assert.deepEqual(rows.map((row) => row.id), ['dingtalk', 'notion']);
  assert.equal('icon' in rows[0], false, '缺少 meta.icon 时不带 icon 字段');
  assert.equal('icon' in rows[1], false, '空图标字符串同样视为缺失');
  assert.equal(rows[0].title, 'DingTalk', 'meta.title 缺失时回退内置英文名');
  assert.deepEqual(connectorRowsOf(null, 'zh-CN'), []);
  assert.deepEqual(connectorRowsOf(undefined, 'zh-CN'), []);
  assert.deepEqual(connectorRowsOf({}, 'zh-CN'), []);
});
