/**
 * Gera icon.png (32), apple-icon.png (180) e favicon.ico a partir de icon.svg.
 * Cores fixas = tokens cream `--ink` / `--bg` em globals.css (#0A0A0A / #FAFAF8).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const svgPath = join(root, "src/app/icon.svg");
const svg = readFileSync(svgPath);

const sizes = [
  { file: "icon.png", size: 32 },
  { file: "apple-icon.png", size: 180 },
];

for (const { file, size } of sizes) {
  const buf = await sharp(svg).resize(size, size).png().toBuffer();
  writeFileSync(join(root, "src/app", file), buf);
}

const png32 = await sharp(svg).resize(32, 32).png().toBuffer();
const ico = await pngToIco(png32);
writeFileSync(join(root, "src/app/favicon.ico"), ico);

console.log("icons ok:", sizes.map((s) => s.file).join(", "), "favicon.ico");