// Rewrites legacy `{token}` text-field templates that reference a "name"
// property into schema-agnostic coalesce expressions, so the same style
// works whether the underlying tiles are MapTiler's rich OpenMapTiles schema
// (name, name:latin, name:nonlatin, name:en, name_en, name_int, ...) or
// maptorium's tilemaker output (only name:latin + name_int - see
// tilemaker/resources/process-openmaptiles-v4.lua's preferred_language_attribute
// / default_language_attribute).
//
// Only plain single/dual `{name...}` token strings are touched (the vast
// majority of label layers). Already-expression text-fields (coalesce/concat/
// step) and non-name tokens (ref, housenumber, iata, ele...) are left as-is -
// they don't have this cross-schema gap, or are already schema-aware.
//
// Re-run after editing a base style.json - safe to run repeatedly (matches
// only the original legacy `{token}` form, so already-converted layers are
// left untouched on a second pass).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JSON_DIR = path.resolve(__dirname, '../public/json');

const STYLES = [
  'bright',
  'liberty',
  'dark',
  'light',
  'streets',
  'toner',
  'winter',
  'dataviz',
  'osm',
];

const NAME_TOKEN = /(?:name|name:latin|name:nonlatin|name:en|name_en)/;
const LEGACY_PATTERN = new RegExp(
  `^\\{(${NAME_TOKEN.source})\\}(?:([ \\n])\\{(${NAME_TOKEN.source})\\})?$`,
);

// Last resort covers maptorium's name_int for the primary line too, in case
// a feature has no transliterated/latin form at all.
const PRIMARY: unknown[] = [
  'coalesce',
  ['get', 'name:latin'],
  ['get', 'name:en'],
  ['get', 'name_en'],
  ['get', 'name'],
  ['get', 'name_int'],
];
const SECONDARY: unknown[] = ['coalesce', ['get', 'name:nonlatin'], ['get', 'name_int']];

interface StyleLayer {
  id: string;
  layout?: { 'text-field'?: unknown; [key: string]: unknown };
  [key: string]: unknown;
}

interface StyleSpec {
  layers: StyleLayer[];
  [key: string]: unknown;
}

let totalChanged = 0;

for (const style of STYLES) {
  const stylePath = path.join(JSON_DIR, style, 'style.json');
  if (!existsSync(stylePath)) {
    console.warn(`Skip ${style}: no style.json found`);
    continue;
  }

  const spec: StyleSpec = JSON.parse(readFileSync(stylePath, 'utf-8'));
  let changed = 0;

  for (const layer of spec.layers) {
    const tf = layer.layout?.['text-field'];
    if (typeof tf !== 'string') continue;
    const match = LEGACY_PATTERN.exec(tf);
    if (!match) continue;

    const [, , separator, secondToken] = match;
    let newField: unknown;
    if (secondToken && separator) {
      newField = ['format', PRIMARY, {}, separator, {}, SECONDARY, {}];
    } else {
      newField = PRIMARY;
    }

    layer.layout!['text-field'] = newField;
    changed++;
  }

  writeFileSync(stylePath, JSON.stringify(spec, null, 2));
  console.log(`${style}: converted ${changed} text-field layer(s)`);
  totalChanged += changed;
}

console.log(`Total layers converted: ${totalChanged}`);
