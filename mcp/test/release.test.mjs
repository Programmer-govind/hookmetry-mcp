import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import pkg from '../package.json' with { type: 'json' };
import lock from '../package-lock.json' with { type: 'json' };
import manifest from '../../manifest.json' with { type: 'json' };
import registry from '../../server.json' with { type: 'json' };

test('npm, desktop and registry publish the same release and launcher', () => {
  const npm = registry.packages.find(entry => entry.registryType === 'npm');
  const desktop = registry.packages.find(entry => entry.registryType === 'mcpb');
  assert.equal(registry.name, pkg.mcpName);
  assert.equal(npm.identifier, pkg.name);
  for (const item of [lock, lock.packages[''], manifest, registry, npm]) {
    assert.equal(item.version, pkg.version);
  }
  assert.deepEqual(lock.packages[''].dependencies, pkg.dependencies);
  assert.equal(manifest.compatibility.runtimes.node, pkg.engines.node);
  assert.equal(manifest.server.entry_point, 'server/' + pkg.bin['hookmetry-mcp'].replace(/^\.\//, ''));
  assert.deepEqual(manifest.server.mcp_config.args, ['${__dirname}/' + manifest.server.entry_point]);
  assert.equal(desktop.identifier, registry.repository.url + '/releases/download/v' + pkg.version + '/hookmetry.mcpb');
  assert.match(desktop.fileSha256, /^[a-f0-9]{64}$/);
});

test('both public quickstarts use the pinned npm and Claude Desktop release', () => {
  const desktop = registry.packages.find(entry => entry.registryType === 'mcpb');
  for (const file of ['../README.md', '../../README.md']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.ok(text.includes('npx --yes ' + pkg.name + '@' + pkg.version + ' --demo'), file);
    assert.ok(text.includes(desktop.identifier), file);
    assert.ok(text.includes('/versions/' + pkg.version + ')'), file);
  }
});
