// Generates a "<style>_overlay" sibling folder for every vendored base style
// used by maptorium/mapbox vector layers - a trimmed style.json meant to be
// composited on top of another base map, plus a copy of the base style's own
// sprite files (icons are still resolved against whichever style the base
// map itself loaded, but the files are kept alongside for completeness).
//
// Rule (schema-agnostic - reads this style's own layers, no hardcoded ids):
// - drop fill/fill-extrusion layers whose source-layer is one of the
//   "obscuring polygon" categories (landcover, landuse, park, building,
//   globallandcover) - these would otherwise blot out the base map under an
//   overlay
// - any remaining fill layer whose source-layer starts with "water" gets a
//   flat, reduced fill-opacity instead of being dropped, so an overlay's
//   water still reads over a base map instead of hiding it entirely
//
// Re-run after editing a base style.json - output is always regenerated
// from the pristine source, never hand-edited.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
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

const EXCLUDE_SOURCE_LAYERS = new Set([
  'landcover',
  'landuse',
  'park',
  'building',
  'globallandcover',
]);

const WATER_OVERLAY_OPACITY = 0.45;

interface StyleLayer {
  id: string;
  type: string;
  'source-layer'?: string;
  paint?: Record<string, unknown>;
  [key: string]: unknown;
}

interface StyleSpec {
  layers: StyleLayer[];
  [key: string]: unknown;
}

const SPRITE_FILES = ['sprite.json', 'sprite.png', 'sprite@2x.json', 'sprite@2x.png'];

for (const style of STYLES) {
  const srcDir = path.join(JSON_DIR, style);
  const srcStylePath = path.join(srcDir, 'style.json');
  if (!existsSync(srcStylePath)) {
    console.warn(`Skip ${style}: no style.json found`);
    continue;
  }

  const spec: StyleSpec = JSON.parse(readFileSync(srcStylePath, 'utf-8'));

  const layers = spec.layers
    .filter((layer) => {
      const sourceLayer = layer['source-layer'];
      if (!sourceLayer) return true;
      return !EXCLUDE_SOURCE_LAYERS.has(sourceLayer);
    })
    .map((layer) => {
      const sourceLayer = layer['source-layer'];
      if (
        sourceLayer &&
        /^water/i.test(sourceLayer) &&
        (layer.type === 'fill' || layer.type === 'fill-extrusion')
      ) {
        return {
          ...layer,
          paint: { ...layer.paint, 'fill-opacity': WATER_OVERLAY_OPACITY },
        };
      }
      return layer;
    });

  const overlaySpec: StyleSpec = { ...spec, layers };

  const outDir = path.join(JSON_DIR, `${style}_overlay`);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, 'style.json'), JSON.stringify(overlaySpec, null, 2));

  for (const spriteFile of SPRITE_FILES) {
    const src = path.join(srcDir, spriteFile);
    if (existsSync(src)) {
      copyFileSync(src, path.join(outDir, spriteFile));
    }
  }

  console.log(
    `${style}: ${spec.layers.length} -> ${layers.length} layers, written to ${style}_overlay/`,
  );
}
