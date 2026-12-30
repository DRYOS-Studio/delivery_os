/**
 * Gera src/app/icon.svg (favicon mestre) com path + transform (sem SVG aninhado).
 * Cores fixas: --ink #0A0A0A, --bg #FAFAF8 (tema cream em globals.css).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pathFile = readFileSync(
  join(root, "src/components/brand/dryos-symbol-path.ts"),
  "utf8",
);
const symbolPath = pathFile
  .match(/export const DRYOS_SYMBOL_PATH =\s*\n\s+'([^']+)'/s)?.[1];
if (!symbolPath) throw new Error("DRYOS_SYMBOL_PATH not found");

const vbX = 20.1;
const vbY = -161.8;
const vbW = 1596.6;
const canvas = 32;
const pad = canvas * 0.15;
const inner = canvas - 2 * pad;
const scale = inner / vbW;
const tx = pad - vbX * scale;
const ty = pad - vbY * scale;
const ink = "#0A0A0A";
const bg = "#FAFAF8";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvas} ${canvas}">
  <rect width="${canvas}" height="${canvas}" rx="4" fill="${ink}"/>
  <path fill="${bg}" fill-rule="evenodd" transform="translate(${tx} ${ty}) scale(${scale})" d="${symbolPath}"/>
</svg>
`;

writeFileSync(join(root, "src/app/icon.svg"), svg);
console.log("icon.svg ok", `${canvas}x${canvas}`);