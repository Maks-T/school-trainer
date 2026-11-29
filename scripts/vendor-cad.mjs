import { copyFileSync, mkdirSync } from 'node:fs';
const vendor = new URL('../vendor/cad-blueprint/', import.meta.url);
mkdirSync(vendor, { recursive: true });
for (const file of ['cad-blueprint.iife.js', 'cad-blueprint.iife.js.map']) {
  copyFileSync(new URL('../node_modules/cad-blueprint/dist/' + file, import.meta.url), new URL(file, vendor));
}
for (const [source, target] of [
  ['cad-blueprint/LICENSE', 'LICENSE'],
  ['fflate/LICENSE', 'fflate-LICENSE'],
]) {
  copyFileSync(new URL('../node_modules/' + source, import.meta.url), new URL(target, vendor));
}
