import { cpSync } from 'node:fs';

const source = new URL('../../nicolabz-design-system/src/', import.meta.url);
const destination = new URL('../src/nicolabz-design-system/', import.meta.url);

cpSync(source, destination, { recursive: true });
