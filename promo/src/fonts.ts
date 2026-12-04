import { staticFile } from 'remotion';
let done = false;
export const ensureFonts = async () => {
  if (done) return;
  const faces: [string, number, string][] = [
    ['Noto Serif SC', 600, 'noto-serif-sc-600.woff2'],
    ['Noto Serif SC', 700, 'noto-serif-sc-700.woff2'],
    ['Noto Serif SC', 900, 'noto-serif-sc-900.woff2'],
    ['Noto Sans SC', 400, 'noto-sans-sc-400.woff2'],
    ['Noto Sans SC', 500, 'noto-sans-sc-500.woff2'],
    ['Noto Sans SC', 700, 'noto-sans-sc-700.woff2'],
    ['JetBrains Mono', 500, 'jetbrains-mono-500.woff2'],
    ['JetBrains Mono', 600, 'jetbrains-mono-600.woff2'],
  ];
  for (const [fam, weight, file] of faces) {
    const face = new FontFace(fam, `url(${staticFile('fonts/' + file)})`, { weight: String(weight) });
    await face.load();
    (document as any).fonts.add(face);
  }
  done = true;
};
