import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_BUNDLE = path.join(ROOT, 'dist', 'antigravity-rpc.cjs');
const RELEASE_DIR = path.join(ROOT, 'release');
const OUT_EXE = path.join(RELEASE_DIR, 'AntigravityRPC.exe');
const SKILL_MD = path.join(ROOT, '.agents', 'skills', 'gemini-rpc', 'SKILL.md');
const ICON_ICO = path.join(ROOT, 'assets', 'icon.ico');
const LOGO_PNG = path.join(ROOT, 'assets', 'logo.png');
const CS_SRC = path.join(ROOT, 'scripts', 'AntigravityRPC.cs');

async function main() {
  fs.mkdirSync(path.dirname(DIST_BUNDLE), { recursive: true });
  fs.mkdirSync(RELEASE_DIR, { recursive: true });

  if (!fs.existsSync(ICON_ICO)) {
    throw new Error(`Icon not found at ${ICON_ICO}. Run \`npm run generate:icon\` first.`);
  }

  await build({
    entryPoints: [path.join(ROOT, 'src', 'cli.ts')],
    bundle: true,
    platform: 'node',
    target: 'node18',
    format: 'cjs',
    outfile: DIST_BUNDLE,
    banner: {
      js: 'const __importMetaUrl = require("url").pathToFileURL(__filename).href;',
    },
    define: {
      'import.meta.url': '__importMetaUrl',
    },
  });

  let bundled = fs.readFileSync(DIST_BUNDLE, 'utf8');
  if (bundled.startsWith('#!')) {
    bundled = bundled.replace(/^#!.*\r?\n/, '');
    fs.writeFileSync(DIST_BUNDLE, bundled, 'utf8');
  }
  console.log(`Bundled standalone runtime -> ${DIST_BUNDLE} (${(Buffer.byteLength(bundled) / 1024).toFixed(1)} KB)`);

  const cscPath = path.join(
    process.env.WINDIR || 'C:\\Windows',
    'Microsoft.NET',
    'Framework64',
    'v4.0.30319',
    'csc.exe'
  );
  if (!fs.existsSync(cscPath)) {
    throw new Error(`csc.exe not found at ${cscPath}`);
  }

  execFileSync(
    cscPath,
    [
      '/nologo',
      '/target:winexe',
      '/optimize+',
      `/win32icon:${ICON_ICO}`,
      '/reference:System.Windows.Forms.dll',
      '/reference:System.Drawing.dll',
      `/out:${OUT_EXE}`,
      `/resource:${DIST_BUNDLE},antigravity-rpc.cjs`,
      `/resource:${SKILL_MD},SKILL.md`,
      `/resource:${ICON_ICO},icon.ico`,
      `/resource:${LOGO_PNG},logo.png`,
      CS_SRC,
    ],
    { stdio: 'inherit' }
  );

  const exeSizeKb = (fs.statSync(OUT_EXE).size / 1024).toFixed(1);
  console.log(`Compiled tray Windows executable -> ${OUT_EXE} (${exeSizeKb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
