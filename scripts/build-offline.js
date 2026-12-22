import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';

const publicDirectories = [
  ['src/scripts', 'scripts', /\.js$/],
  ['src/styles', 'styles', /\.css$/],
  ['src/nicolabz-design-system', 'nicolabz', /\.(js|css)$/],
  ['src/assets/brand', 'assets/brand', /\.(svg|png)$/],
];

async function listPublicFiles(sourceDir, publicDir, extension) {
  const files = [];
  for (const entry of await readdir(sourceDir, { withFileTypes: true })) {
    const sourcePath = join(sourceDir, entry.name);
    const publicPath = posix.join(publicDir, entry.name);
    if (entry.isDirectory()) files.push(...await listPublicFiles(sourcePath, publicPath, extension));
    else if (entry.isFile() && extension.test(entry.name)) files.push(publicPath);
  }
  return files;
}

/** Hash the built files (rather than source timestamps) for reliable updates. */
export async function generateServiceWorker(outputDir, vendorFiles) {

  const assets = [
    'index.html',
    'manifest.json',
    'scripts/vendor/exceljs.min.js',
    'nicolabz/icons/icons.svg', 'assets/schemas/pecule-budget-v2.schema.json','assets/schemas/pecule-modele-import-v2.json',
    'assets/schemas/pecule-budget-v1.schema.json',
    'assets/schemas/pecule-modele-import-v1.json',
    'assets/templates/pecule-budget-template.xlsx',
    ...vendorFiles,
    ...(await Promise.all(publicDirectories.map(args => listPublicFiles(...args)))).flat(),
  ].sort();

  return writeWorker(outputDir, assets);
}

export async function writeWorker(outputDir, assets, angular = false) {
  const source = await readFile(new URL('../src/pwa/sw.js', import.meta.url), 'utf8');
  const hash = createHash('sha256').update(source);
  for (const path of assets) {
    const content = await readFile(join(outputDir, path));
    hash.update(JSON.stringify([path, createHash('sha256').update(content).digest('hex')]));
  }

  const release = { version: hash.digest('hex'), assets, ...(angular ? {angular} : {}) };
  await writeFile(join(outputDir, 'sw.js'), 'const RELEASE = ' + JSON.stringify(release) + ';\n' + source);
  return release;
}
