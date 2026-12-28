/** Draws the app icon (the Northgate badge) as PNG at the sizes asked for. */
import { chromium } from 'playwright';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0d1318"/><g transform="translate(6.4 6.4) scale(.8)"><path d="M32 3 57 12v20c0 15-11 24-25 29C18 56 7 47 7 32V12z" fill="#16395c" stroke="#ffc23a" stroke-width="3"/><path d="M22 46h20l-3-19h-14zM20 27h24v-7h-4v3h-4v-3h-8v3h-4v-3h-4z" fill="#f1f5f7"/><path d="M29 46v-8h6v8z" fill="#16395c"/></g></svg>';
export async function icons(sizes) {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const out = [];
  for (const s of sizes) {
    const p = await b.newPage({ viewport: { width: s, height: s } });
    await p.setContent(`<style>*{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${SVG}`);
    out.push(await p.screenshot({ omitBackground: true }));
    await p.close();
  }
  await b.close();
  return out;
}
/** A Windows .ico holding those PNGs. */
export function ico(pngs, sizes) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let at = head.length;
  pngs.forEach((p, i) => {
    const o = 6 + i * 16;
    head[o] = head[o + 1] = sizes[i] % 256;
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(p.length, o + 8);
    head.writeUInt32LE(at, o + 12);
    at += p.length;
  });
  return Buffer.concat([head, ...pngs]);
}
