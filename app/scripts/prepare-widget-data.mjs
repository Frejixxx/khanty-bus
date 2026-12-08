import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const srcPath = path.join(appRoot, 'src', 'data', 'khanty_transit.json');
const outDir = path.join(appRoot, 'android', 'app', 'src', 'main', 'assets');
const outPath = path.join(outDir, 'widget_stops.json');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
const compact = {
  generatedAt: raw.generatedAt,
  stops: raw.stops.map((s) => ({
    id: s.id,
    name: s.name,
    lat: s.lat,
    lon: s.lon,
    directionGroups: s.directionGroups.map((dg) => ({
      id: dg.id,
      label: dg.label,
      nextHint: dg.nextHint,
      branches: dg.branches.map((b) => ({
        routeId: b.routeId,
        routeName: b.routeName,
        routeColor: b.routeColor,
        priority: b.priority,
        nextStops: (b.nextStops || []).slice(0, 2),
        weekday: b.weekday,
        weekend: b.weekend,
      })),
    })),
  })),
};

fs.writeFileSync(outPath, JSON.stringify(compact), 'utf8');
const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`Prepared widget_stops.json (${compact.stops.length} stops, ${kb} KB)`);
