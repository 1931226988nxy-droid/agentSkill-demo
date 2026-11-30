import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { jccLiveViteConfig } from '@jcc/shared/vite';

it('业务项目接入公共库后仍可读取同一 Vite 工作区的兄弟包', () => {
  const workspace = mkdtempSync(join(tmpdir(), 'jcc-vite-workspace-'));
  const app = join(workspace, 'packages', 'app');
  try {
    mkdirSync(app, { recursive: true });
    writeFileSync(join(workspace, 'package.json'), JSON.stringify({ workspaces: ['packages/*'] }));
    writeFileSync(join(app, 'package.json'), '{"name":"consumer"}');
    const allowed = jccLiveViteConfig(app).server.fs.allow.map((path) => resolve(path));
    expect(allowed).toContain(workspace);
    expect(allowed).toContain(dirname(createRequire(import.meta.url).resolve('@jcc/shared/vite')));
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});
