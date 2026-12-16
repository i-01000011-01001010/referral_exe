// Builds the site folder that gets deployed (.site/) from public/ plus your own settings.
//   node scripts/build.mjs [path/to/site.config.json]
// Wrangler runs this for you (see [build] in wrangler.toml). It never changes public/.
//
// The settings file says who the disk is about and where the site lives. Without a path it reads site.config.json
// in the repo folder, and falls back to site.config.example.json so a fresh clone still builds.
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, cpSync } from 'node:fs';
import { join, dirname, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DASH = /[\u2013\u2014]/;

export function build(configPath, quiet = false) {
  let cfgFile = configPath ? resolve(configPath) : join(root, 'site.config.json');
  let usedExample = false;
  if (!existsSync(cfgFile)) {
    if (configPath) throw new Error('Settings file not found: ' + cfgFile);
    cfgFile = join(root, 'site.config.example.json'); usedExample = true;
  }
  const cfg = JSON.parse(readFileSync(cfgFile, 'utf8')), base = dirname(cfgFile);
  const str = (k, d = '') => (typeof cfg[k] === 'string' ? cfg[k].trim() : d);
  const name = str('name'), short = str('short', name), siteUrl = str('siteUrl').replace(/\/?$/, '/');
  const resumeUrl = str('resumeUrl'), folioUrl = str('folioUrl');
  if (!name) throw new Error('site.config.json needs a "name".');
  if (!/^https:\/\/[^\s"<>]+$/.test(siteUrl)) throw new Error('site.config.json "siteUrl" must start with https://');
  for (const [k, v] of Object.entries({ name, short, resumeUrl, folioUrl })) {
    if (DASH.test(v)) throw new Error('"' + k + '" has an em or en dash. Use a plain hyphen.');
    if (v && /[<>"\\]/.test(v)) throw new Error('"' + k + '" has a character that is not allowed: < > " or a backslash.');
  }
  for (const k of ['resumeUrl', 'folioUrl']) if (cfg[k] && !/^https?:\/\//.test(cfg[k])) throw new Error('"' + k + '" must start with https://');

  const out = join(root, '.site');
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  cpSync(join(root, 'public'), out, { recursive: true });

  const file = (k) => { const p = str(k); if (!p) return null; const f = isAbsolute(p) ? p : resolve(base, p); if (!existsSync(f)) throw new Error('"' + k + '" points at a file that is not there: ' + f); return f; };
  const content = file('contentFile'), preview = file('previewImage');
  if (content) cpSync(content, join(out, 'content.js'));
  if (preview) cpSync(preview, join(out, 'preview.jpg'));

  writeFileSync(join(out, 'person.js'), '/* written by scripts/build.mjs from the settings file; edit that, not this */\nwindow.PERSON = ' + JSON.stringify({ name, short, resumeUrl, folioUrl }) + ';\n');
  const htmlFile = join(out, 'index.html');
  const esc = (v) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const html = readFileSync(htmlFile, 'utf8').split('https://your-site.example/').join(siteUrl).split('Your Name').join(esc(name));
  writeFileSync(htmlFile, html);
  if (!quiet) console.log('Built .site/ for "' + name + '" at ' + siteUrl + (usedExample ? '  (using site.config.example.json: copy it to site.config.json and edit it)' : '') + (content ? '  [own wording]' : '') + (preview ? '  [own preview image]' : ''));
  return { out, name, siteUrl };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { build(process.argv[2]); } catch (e) { console.error('Build failed: ' + e.message); process.exit(1); }
}
