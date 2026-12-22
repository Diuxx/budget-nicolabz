import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
};
export function preview(directory) {
  return createServer(async (req, res) => {
    const root = resolve(directory());
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    const file = resolve(root, '.' + (extname(path) ? path : '/index.html'));
    if (!file.startsWith(root + sep)) return res.writeHead(403).end();
    try {
      const content = await readFile(file);
      res
        .writeHead(200, {
          'Content-Type': types[extname(file)] ?? 'application/octet-stream',
          'Cache-Control': 'no-cache',
        })
        .end(content);
    } catch {
      res.writeHead(404).end();
    }
  });
}
