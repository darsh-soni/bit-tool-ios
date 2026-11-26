#!/usr/bin/env node
// Generates PNG app icons and navy launch screens from an SVG source with sharp.
// Source: public/brand/icon.svg if present, otherwise the placeholder public/icon.svg.
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAUNCH_SCREENS, launchFile } from './devices.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const brand = join(pub, 'brand', 'icon.svg');
const source = existsSync(brand) ? brand : join(pub, 'icon.svg');
const svg = readFileSync(source);
const NAVY = '#002E62';

mkdirSync(join(pub, 'icons'), { recursive: true });
mkdirSync(join(pub, 'splash'), { recursive: true });

const icon = (size) =>
  sharp(svg, { density: 384 }).resize(size, size).flatten({ background: NAVY });

async function main() {
  console.log(`Source: ${source.replace(root + '/', '')}`);
  await icon(180)
    .png()
    .toFile(join(pub, 'icons', 'apple-touch-icon.png'));
  await icon(192)
    .png()
    .toFile(join(pub, 'icons', 'icon-192.png'));
  await icon(512)
    .png()
    .toFile(join(pub, 'icons', 'icon-512.png'));
  // Maskable: shrink the artwork into the 80% safe zone on a navy field.
  const inner = await icon(410).png().toBuffer();
  await sharp({ create: { width: 512, height: 512, channels: 4, background: NAVY } })
    .composite([{ input: inner, gravity: 'center' }])
    .png()
    .toFile(join(pub, 'icons', 'icon-maskable-512.png'));

  for (const s of LAUNCH_SCREENS) {
    const W = s.w * s.dpr;
    const H = s.h * s.dpr;
    const size = Math.round(W * 0.32);
    const logo = await icon(size).png().toBuffer();
    await sharp({ create: { width: W, height: H, channels: 3, background: NAVY } })
      .composite([{ input: logo, gravity: 'center' }])
      .png({ compressionLevel: 9, palette: true })
      .toFile(join(pub, launchFile(s)));
    console.log(`  ${launchFile(s)}  (${s.devices})`);
  }
  console.log('Icons and launch screens written.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
