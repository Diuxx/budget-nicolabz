import { readdir } from 'node:fs/promises';
import { writeWorker } from '../../scripts/build-offline.js';
const output = 'dist/browser';
const files = await readdir(output, { recursive: true, withFileTypes: true });
const assets = files
  .filter((file) => file.isFile())
  .map((file) => file.parentPath.slice(output.length).replaceAll('\\', '/') + '/' + file.name)
  .map((path) => path.slice(1))
  .filter((path) => /\.(js|css|svg|json|png|xlsx|html|woff2?)$/.test(path) && path !== 'sw.js');
await writeWorker(output, assets.sort(), true);
