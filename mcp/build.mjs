import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const target = new URL('./generated/', import.meta.url);
mkdirSync(target, { recursive: true });
const source = readFileSync(new URL('../hookmetry-next/lib/webhook-test-export.ts', import.meta.url), 'utf8');
writeFileSync(new URL('test-export.mjs', target), stripTypeScriptTypes(source));
