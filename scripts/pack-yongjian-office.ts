import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = process.argv[2] ? resolve(process.argv[2]) : join(root, 'artifacts/yongjian-office');
const packages = ['docx', 'docx-react', 'pptx', 'pptx-react'];

function bun(cwd: string, args: string[]) {
  const result = Bun.spawnSync([process.execPath, ...args], { cwd, stdout: 'inherit', stderr: 'inherit' });
  if (!result.success) process.exit(result.exitCode || 1);
}

const revision = Bun.spawnSync(['git', 'rev-parse', 'HEAD'], { cwd: root, stderr: 'inherit' });
if (!revision.success) process.exit(revision.exitCode || 1);
mkdirSync(output, { recursive: true });
for (const script of ['build:fonts', 'build:docx', 'build:pptx']) bun(root, ['run', script]);
for (const name of packages) {
  bun(join(root, 'packages', name), ['pm', 'pack', '--ignore-scripts', '--destination', output, '--filename', `${name}.tgz`]);
}
writeFileSync(join(output, 'source.json'), `${JSON.stringify({ commit: revision.stdout.toString().trim() }, null, 2)}\n`);
