import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob: https://0.peerjs.com wss://0.peerjs.com; media-src 'self'; worker-src blob:; base-uri 'none'; form-action 'none'";

/** The licence text of everything shipped, gathered from package-lock.json. */
function notices(): string {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages as Record<string, { dev?: boolean; optional?: boolean; version?: string; license?: string }>;
  const parts = Object.entries(lock).filter(([path, p]) => path && !p.dev && existsSync(path)).map(([path, p]) => {
    const file = readdirSync(path).find((f) => /^(licen[sc]e|copying)/i.test(f));
    const note = file ? readFileSync(`${path}/${file}`, 'utf8').trim() : '(the package has no separate licence file)';
    return `${path.replace(/^.*node_modules\//, '')} ${p.version} (${p.license})\n\n${note}`;
  });
  const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as { title: string; artist: string; date: string; museum: string; source: string }[];
  const music = JSON.parse(readFileSync('public/music/music.json', 'utf8')) as { title: string; composer: string; performer: string; license: string; source: string }[];
  const tracks = 'MUSIC\n\nShortened and levelled. The performers do not endorse this game.\n\n' + music.map((m) => `${m.composer}, ${m.title}. ${m.performer}. ${m.license}. ${m.source}`).join('\n');
  return ['PAINTINGS\n\nPublic domain (CC0), images from the museum named.\nThe museum does not endorse this game.\n\n' + art.map((a) => `${a.title}, ${a.artist}, ${a.date}. ${a.museum}. ${a.source}`).join('\n'), tracks, ...parts].join(`\n\n${'-'.repeat(70)}\n\n`) + '\n';
}

const publish: Plugin = {
  name: 'publish', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: notices() }); },
};

// Relative paths, so the build works from any folder.
// The two-player libraries load only when asked for; listed here so the dev server does not reload the page when it first meets them.
export default defineConfig({ base: './', plugins: [publish], optimizeDeps: { include: ['peerjs', 'qrcode-generator'] } });
