import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// scripts/build.ps1 and scripts/update-unraid.ps1 tag images from VERSION,
// while the app reports package.json's version. Keep them from drifting.
describe('VERSION file', () => {
  it('matches package.json version', () => {
    const root = resolve(__dirname, '..');
    const versionFile = readFileSync(resolve(root, 'VERSION'), 'utf8').trim();
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      version: string;
    };
    expect(versionFile).toBe(pkg.version);
  });
});
