/**
 * Regenera icon.svg, icon.png (32), apple-icon.png (180), favicon.ico (16/32/48).
 * Requer: npm install --no-save sharp png-to-ico
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync(process.execPath, ["scripts/build-dryos-icon-svg.mjs"], {
  cwd: root,
  stdio: "inherit",
});

const svgPath = join(root, "src/app/icon.svg");
const svg = readFileSync(svgPath);

for (const { file, size } of [
  { file: "icon.png", size: 32 },
  { file: "apple-icon.png", size: 180 },
]) {
  const buf = await sharp(svg).resize(size, size).png().toBuffer();
  writeFileSync(join(root, "src/app", file), buf);
}

const icoSizes = [16, 32, 48];
const icoPngs = await Promise.all(
  icoSizes.map((size) =>
    sharp(svg)
      .resize(size, size)
      .png({ compressionLevel: 9, palette: true, colors: 32 })
      .toBuffer(),
  ),
);
const ico = await pngToIco(icoPngs);
writeFileSync(join(root, "src/app/favicon.ico"), ico);

console.log(
  "icons:",
  ["icon.png", "apple-icon.png"].join(", "),
  `favicon.ico (${icoSizes.join("/")})`,
  `${ico.length} bytes`,
);