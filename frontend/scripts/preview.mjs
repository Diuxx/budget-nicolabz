import { preview } from './server.mjs';
preview(() => 'dist/browser').listen(4180, '127.0.0.1');
