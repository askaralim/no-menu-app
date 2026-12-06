#!/usr/bin/env node
/**
 * Generate print-ready 90x90 mm @ 300 DPI (1063x1063 px) square WeChat mini-program code plaques
 * for No Menu partner venues.
 *
 * Strictly includes ONLY:
 *   1. Official NO MENU stacked logo (no-menu-primary-stacked.png) + venue name on the same row
 *   2. Official release WeChat mini-program code
 *
 * Usage:
 *   node taplist-mobile/tools/generate-venue-weapp-print.mjs \
 *     --csv outputs/venue-weapp-print/venues.csv \
 *     --slugs beer-garret,lanpigu,liquids-tag   # optional filter; omit to render all rows in CSV
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const LOGO_PATH = '/Users/askar/Documents/code/demo/no-menu-app/taplist-mobile/assets/brand/no-menu-v3/no-menu-primary-stacked.png';
const SIZE_PX = 1063; // 90.0 x 90.0 mm @ 300 DPI
const DPI = 300;
const PIXELS_PER_METER = Math.round(DPI / 0.0254); // 11811
const CONCURRENCY = 5;

function parseArgs(argv) {
  const args = {
    csv: '/Users/askar/Documents/code/demo/no-menu-app/outputs/venue-weapp-print/venues.csv',
    outDir: '/Users/askar/Documents/code/demo/no-menu-app/outputs/venue-weapp-print',
    theme: 'dark',
    slugs: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--csv') args.csv = path.resolve(argv[++i]);
    else if (a === '--out-dir') args.outDir = path.resolve(argv[++i]);
    else if (a === '--theme') args.theme = argv[++i];
    else if (a === '--slugs') args.slugs = new Set(argv[++i].split(',').map(s => s.trim()).filter(Boolean));
  }
  if (!['dark', 'light', 'both'].includes(args.theme)) {
    throw new Error('--theme must be dark, light, or both');
  }
  return args;
}

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && clean[i + 1] === '\n') i++;
        row.push(field);
        if (row.some(c => c !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some(c => c !== '')) rows.push(row);
  }
  const [header, ...body] = rows;
  return body.map(cols => {
    const obj = {};
    header.forEach((h, idx) => { obj[h.trim()] = (cols[idx] ?? '').trim(); });
    return obj;
  });
}

// CRC32 table for PNG pHYs chunk injection
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function setPngDpi(pngBuffer, ppm = PIXELS_PER_METER) {
  const type = Buffer.from('pHYs', 'ascii');
  const data = Buffer.alloc(9);
  data.writeUInt32BE(ppm, 0);
  data.writeUInt32BE(ppm, 4);
  data.writeUInt8(1, 8); // unit = meter
  const len = Buffer.alloc(4);
  len.writeUInt32BE(9, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([type, data])), 0);
  const physChunk = Buffer.concat([len, type, data, crc]);

  const sig = pngBuffer.subarray(0, 8);
  const chunks = [sig];
  let offset = 8;
  let inserted = false;
  while (offset < pngBuffer.length) {
    const chunkLen = pngBuffer.readUInt32BE(offset);
    const chunkType = pngBuffer.subarray(offset + 4, offset + 8).toString('ascii');
    const chunkEnd = offset + 12 + chunkLen;
    if (chunkType !== 'pHYs') {
      chunks.push(pngBuffer.subarray(offset, chunkEnd));
      if (chunkType === 'IHDR' && !inserted) {
        chunks.push(physChunk);
        inserted = true;
      }
    }
    offset = chunkEnd;
  }
  return Buffer.concat(chunks);
}

async function ensureWeappCode(venue, cacheDir) {
  const url = venue.mini_program_code_url;
  if (!url) throw new Error(`Missing mini_program_code_url for ${venue.slug}`);
  const ext = path.extname(new URL(url).pathname) || '.jpg';
  const localPath = path.join(cacheDir, `${venue.slug}-${venue.qr_code}${ext}`);
  try {
    const existing = await fs.readFile(localPath);
    if (existing.length > 1000) return { localPath, buffer: existing, ext };
  } catch {}
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Failed to download ${url}: HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(localPath, buffer);
  return { localPath, buffer, ext };
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function computeNameStyle(name) {
  const hasZh = /[\u4e00-\u9fff]/.test(name);
  // Visual units: CJK char = 1.0, middle dot = 0.45, latin/digit = 0.62
  let units = 0;
  for (const ch of Array.from(name)) {
    if (/[\u4e00-\u9fff]/.test(ch)) units += 1.0;
    else if (/[·•・\s]/.test(ch)) units += 0.42;
    else units += 0.62;
  }
  let fontSize = 58;
  if (units <= 3.5) fontSize = 62;
  else if (units <= 5.2) fontSize = 56;
  else if (units <= 6.8) fontSize = 50;
  else if (units <= 8.2) fontSize = 44;
  else fontSize = 40;

  const letterSpacing = hasZh
    ? (units <= 3.5 ? '0.08em' : units <= 5.5 ? '0.04em' : '0.02em')
    : '0.03em';

  return { fontSize, letterSpacing };
}

function buildSquareCardHtml({ displayName, logoDataUri, weappDataUri, theme = 'dark' }) {
  const isLight = theme === 'light';
  const { fontSize, letterSpacing } = computeNameStyle(displayName);

  const bg = isLight ? '#FFFFFF' : '#0D0D0D';
  const frameBorder = isLight ? 'rgba(20, 20, 18, 0.14)' : 'rgba(196, 159, 98, 0.28)';
  const nameColor = isLight ? '#141413' : '#F5F2EB';
  const dividerBg = isLight
    ? 'linear-gradient(180deg, rgba(138, 106, 58, 0.15) 0%, rgba(138, 106, 58, 0.72) 50%, rgba(138, 106, 58, 0.15) 100%)'
    : 'linear-gradient(180deg, rgba(196, 159, 98, 0.15) 0%, rgba(196, 159, 98, 0.78) 50%, rgba(196, 159, 98, 0.15) 100%)';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${SIZE_PX}px;
    height: ${SIZE_PX}px;
    overflow: hidden;
    background: ${bg};
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .card {
    position: relative;
    width: ${SIZE_PX}px;
    height: ${SIZE_PX}px;
    background: ${bg};
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  /* Subtle architectural hairline frame (inset 36px = ~3mm print-safe) */
  .frame {
    position: absolute;
    inset: 36px;
    border: 1.5px solid ${frameBorder};
    border-radius: 22px;
    pointer-events: none;
  }
  /* Single-row co-branded header: [NO MENU stacked logo] | [Venue Name] */
  .header-row {
    margin-top: 84px;
    max-width: 900px;
    height: 118px;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 34px;
  }
  /* Dark theme blends seamlessly into #0D0D0D; light theme frames the official stacked logo as a crisp dark stamp */
  .logo-crop {
    width: ${isLight ? 124 : 158}px;
    height: ${isLight ? 116 : 108}px;
    border-radius: ${isLight ? 18 : 0}px;
    overflow: hidden;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0D0D0D;
  }
  .logo-img {
    width: ${isLight ? 156 : 244}px;
    height: ${isLight ? 156 : 244}px;
    display: block;
    object-fit: contain;
    transform: translateY(${isLight ? 1 : 3}px);
  }
  .divider {
    width: 2px;
    height: 60px;
    background: ${dividerBg};
    flex-shrink: 0;
  }
  .venue-name {
    font-family: "PingFangSC-Semibold", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", sans-serif;
    font-weight: 600;
    font-size: ${fontSize}px;
    line-height: 1.1;
    letter-spacing: ${letterSpacing};
    color: ${nameColor};
    white-space: nowrap;
  }
  /* Centered circular white medallion (dark) or seamless pure-white canvas (light) */
  .qr-stage {
    margin-top: 48px;
    width: 716px;
    height: 716px;
    border-radius: 50%;
    background: #FFFFFF;
    ${isLight
      ? 'box-shadow: none;'
      : 'box-shadow: 0 0 0 1.5px rgba(196, 159, 98, 0.34), 0 18px 46px rgba(0, 0, 0, 0.5);'}
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .qr-img {
    width: ${isLight ? 664 : 642}px;
    height: ${isLight ? 664 : 642}px;
    display: block;
    object-fit: contain;
    border-radius: 50%;
  }
</style>
</head>
<body>
  <div class="card">
    <div class="frame"></div>
    <div class="header-row">
      <div class="logo-crop">
        <img class="logo-img" src="${logoDataUri}" alt="NO MENU" />
      </div>
      <div class="divider"></div>
      <div class="venue-name">${escapeHtml(displayName)}</div>
    </div>
    <div class="qr-stage">
      <img class="qr-img" src="${weappDataUri}" alt="" />
    </div>
  </div>
</body>
</html>`;
}

async function renderHtmlToPng(html, tmpHtmlPath, outPngPath, profileDir) {
  await fs.writeFile(tmpHtmlPath, html, 'utf8');
  try {
    await execFileAsync(CHROME_BIN, [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      `--user-data-dir=${profileDir}`,
      '--force-device-scale-factor=1',
      `--window-size=${SIZE_PX},${SIZE_PX}`,
      `--screenshot=${outPngPath}`,
      `file://${tmpHtmlPath}`,
    ], { timeout: 30000 });
  } catch (err) {
    // Headless Chrome on macOS occasionally exits non-zero during teardown after writing a valid PNG
    const st = await fs.stat(outPngPath).catch(() => null);
    if (!st || st.size < 10000) throw err;
  }
  const raw = await fs.readFile(outPngPath);
  const withDpi = setPngDpi(raw, PIXELS_PER_METER);
  await fs.writeFile(outPngPath, withDpi);
}

async function runPool(items, concurrency, fn) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async (_, workerId) => {
    while (cursor < items.length) {
      const idx = cursor++;
      await fn(items[idx], idx, workerId);
    }
  });
  await Promise.all(workers);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const csvText = await fs.readFile(args.csv, 'utf8');
  let venues = parseCsv(csvText).filter(v => v.display_name && v.mini_program_code_url);
  if (args.slugs) {
    venues = venues.filter(v => args.slugs.has(v.slug));
  }
  if (!venues.length) {
    console.log('No matching venues to render.');
    return;
  }

  const logoBuf = await fs.readFile(LOGO_PATH);
  const logoDataUri = `data:image/png;base64,${logoBuf.toString('base64')}`;

  const cacheDir = path.join(args.outDir, 'weapp-codes');
  const tmpDir = path.join(args.outDir, '.tmp-html');
  const themes = args.theme === 'both' ? ['dark', 'light'] : [args.theme];
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.mkdir(tmpDir, { recursive: true });
  for (const t of themes) {
    const dirName = t === 'dark' ? 'print-90x90mm' : 'print-90x90mm-light';
    await fs.mkdir(path.join(args.outDir, dirName), { recursive: true });
  }

  const jobs = [];
  for (const venue of venues) {
    for (const t of themes) jobs.push({ venue, theme: t });
  }

  let completed = 0;
  await runPool(jobs, CONCURRENCY, async ({ venue, theme }, _idx, workerId) => {
    const { buffer, ext } = await ensureWeappCode(venue, cacheDir);
    const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
    const weappDataUri = `data:${mime};base64,${buffer.toString('base64')}`;
    const safeName = venue.display_name.replace(/[\\/:*?"<>|]/g, '-');
    const dirName = theme === 'dark' ? 'print-90x90mm' : 'print-90x90mm-light';

    const html = buildSquareCardHtml({ displayName: venue.display_name, logoDataUri, weappDataUri, theme });
    const tmpHtmlPath = path.join(tmpDir, `${venue.slug}-${theme}.html`);
    const profileDir = path.join(tmpDir, `profile-${workerId}`);
    const outPngPath = path.join(args.outDir, dirName, `${venue.slug}_${safeName}.png`);
    await renderHtmlToPng(html, tmpHtmlPath, outPngPath, profileDir);
    completed++;
    console.log(`[${completed}/${jobs.length}] rendered ${path.relative(args.outDir, outPngPath)}`);
  });

  await fs.rm(tmpDir, { recursive: true, force: true });
  console.log(`Done. Rendered ${completed} print-ready 90x90mm @ 300 DPI square PNGs.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
