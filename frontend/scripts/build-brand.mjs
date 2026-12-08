/**
 * Gera os ícones da marca a partir do vetor public/brand/captafrota.svg.
 *
 *   node scripts/build-brand.mjs
 *
 * Saídas:
 *   src/app/icon.svg          favicon vetorial (navegadores modernos)
 *   src/app/favicon.ico       16/32/48 px (navegadores antigos, atalhos do Windows)
 *   src/app/apple-icon.png    180 px (tela inicial do iPhone/iPad)
 *   public/brand/captafrota-512.png e -192.png (manifesto/PWA, e-mails, apresentações)
 *
 * O .ico é montado à mão: é um cabeçalho simples seguido de imagens PNG embutidas
 * (formato aceito desde o Windows Vista), sem dependências extras.
 */
import { copyFile, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const root = new URL("..", import.meta.url);
const svgPath = new URL("public/brand/captafrota.svg", root);
const svg = await readFile(svgPath);

async function png(size, { padding = 0, background } = {}) {
  const inner = Math.round(size * (1 - padding * 2));
  const icon = await sharp(svg, { density: 1200 }).resize(inner, inner).png().toBuffer();
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: background ?? { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: icon, gravity: "center" }])
    .png()
    .toBuffer();
}

function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // tipo: ícone
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + 16 * images.length;
  for (const { size, data } of images) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); // planos
    e.writeUInt16LE(32, 6); // bits por pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

await copyFile(svgPath, new URL("src/app/icon.svg", root));

const sizes = [16, 32, 48];
const icoImages = await Promise.all(
  sizes.map(async (size) => ({ size, data: await png(size, { padding: 0.02 }) })),
);
await writeFile(new URL("src/app/favicon.ico", root), ico(icoImages));

// Apple não aceita transparência: fundo branco e margem.
await writeFile(
  new URL("src/app/apple-icon.png", root),
  await png(180, { padding: 0.12, background: { r: 255, g: 255, b: 255, alpha: 1 } }),
);
for (const size of [192, 512]) {
  await writeFile(new URL(`public/brand/captafrota-${size}.png`, root), await png(size, { padding: 0.06 }));
}
console.log("Ícones gerados a partir de public/brand/captafrota.svg");
