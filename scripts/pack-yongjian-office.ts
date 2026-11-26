import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = process.argv[2] ? resolve(process.argv[2]) : join(root, 'artifacts/yongjian-office');
const packages = ['docx', 'docx-react', 'pptx', 'pptx-react'];

function run(executable: string, cwd: string, args: string[]) {
  const result = Bun.spawnSync([executable, ...args], { cwd, stdout: 'inherit', stderr: 'inherit' });
  if (!result.success) process.exit(result.exitCode || 1);
}

async function releaseDist(name: string, include: (path: string) => boolean) {
  const workspace = join(root, 'packages', name);
  const { version } = await Bun.file(join(workspace, 'package.json')).json();
  const url = `https://registry.npmjs.org/@betteroffice/${name}/-/${name}-${version}.tgz`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${url} (${response.status})`);
  const archive = new Bun.Archive(await response.arrayBuffer());
  for (const [path, file] of await archive.files('package/dist/**')) {
    if (include(path)) await Bun.write(join(workspace, path.slice('package/'.length)), file);
  }
}

const revision = Bun.spawnSync(['git', 'rev-parse', 'HEAD'], { cwd: root, stderr: 'inherit' });
if (!revision.success) process.exit(revision.exitCode || 1);
mkdirSync(output, { recursive: true });
// The fork replaces runtime code while retaining the published 0.6.1 declarations and theme.
await Promise.all(['fonts', 'docx-i18n', 'pptx-i18n'].map(name => releaseDist(name, () => true)));
for (const script of ['build:docx-wasm', 'build:pptx-wasm']) run(process.execPath, root, ['run', script]);
for (const name of packages) {
  const workspace = join(root, 'packages', name);
  const shortcuts = name.endsWith('-react') ? " await build({ config: 'tsup.shortcuts.config.ts', dts: false });" : '';
  run('node', workspace, ['--input-type=module', '-e', `import { build } from 'tsup'; await build({ dts: false });${shortcuts}`]);
  if (name === 'docx') run(process.execPath, workspace, ['scripts/copy-assets.ts']);
  await releaseDist(name, path => /\.d\.[cm]?ts$/u.test(path) || (name === 'docx-react' && path === 'package/dist/styles.css'));
  const { version } = await Bun.file(join(workspace, 'package.json')).json();
  run(process.execPath, workspace, ['pm', 'pack', '--ignore-scripts', '--destination', output]);
  renameSync(join(output, `betteroffice-${name}-${version}.tgz`), join(output, `${name}.tgz`));
}
writeFileSync(join(output, 'source.json'), `${JSON.stringify({ commit: revision.stdout.toString().trim() }, null, 2)}\n`);
