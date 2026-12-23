// Generates the PWA icons in public/icons from a simple geometric "q" mark.
// Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdirSync } from "node:fs";

mkdirSync("public/icons", { recursive: true });

const mark = (size, pad, radius) => {
  const s = size;
  const inner = s - pad * 2;
  const cx = pad + inner * 0.44;
  const cy = pad + inner * 0.44;
  const r = inner * 0.24;
  const stroke = inner * 0.12;
  const stemX = cx + r;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${radius}" fill="#1F4FD1"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#fff" stroke-width="${stroke}"/>
  <line x1="${stemX}" y1="${cy - r}" x2="${stemX}" y2="${pad + inner * 0.86}" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round"/>
</svg>`;
};

const out = [
  ["icon-192.png", 192, 28, 40],
  ["icon-512.png", 512, 76, 108],
  ["icon-maskable-512.png", 512, 120, 0],
  ["apple-touch-icon.png", 180, 30, 0],
];
for (const [name, size, pad, radius] of out) {
  await sharp(Buffer.from(mark(size, pad, radius))).png().toFile(`public/icons/${name}`);
  console.log("wrote", name);
}
await sharp(Buffer.from(mark(64, 8, 14))).resize(32, 32).png().toFile("src/app/icon.png");
console.log("wrote src/app/icon.png");
