# REFERRAL.EXE

A floppy disk falls out of the sky and answers a recruiter's reference-check questions about a person you choose. When the questions run out before it lands, it becomes a magic 8-ball. A private keeper's page shows who visited and how far they got, and edits what the disk says.

It is a static page plus one small Cloudflare Worker (visit log, keeper's page, saved wording) and a D1 database. No third-party scripts, no cookies, no IP addresses stored, Do Not Track honoured.

## Make it about you

1. Copy `site.config.example.json` to `site.config.json` and fill it in: `name`, `short` (first name or initials, used in the wording), `siteUrl`, and optionally `resumeUrl` and `folioUrl` (leave them empty to hide those buttons).
2. Edit the sample wording in `public/content.js` (or later in the keeper's page). It is written with `{name}` and `{short}` and no pronouns. Every line is a claim about a real person to a real employer, so make each one true.
3. Optional: `contentFile` and `previewImage` in the settings file point at your own wording and social preview picture, kept outside `public/`.

`site.config.json`, `private/` and `wrangler.private.toml` are in `.gitignore`. Keep your own data in them and nothing personal needs to go into a public copy.

## Run it

- Disk and keeper's page together (fake login, in-memory database): `node test/dev-server.mjs 8787`, then open `http://localhost:8787/` and `/admin`. Add `--config private/site.config.json` to use another settings file. Needs Node 22 or newer.
- Disk alone, no Worker: `python -m http.server 8765` inside `public` (shows the placeholder name).
- Tests: `node --test test/`
- Test switches on the page: `?time=60`, `?ask=2`, `?greet=friday`, `?piano=1`, `?notrack=1`.

## Deploy

Copy `wrangler.toml` to `wrangler.private.toml`, fill it in, and follow [docs/SETUP.md](docs/SETUP.md) (database, Cloudflare Access for `/admin`, secrets, deploy).

## How it fits together

```
public/       the page: index.html (scene and engine), content.js (the words), person.js (name fallback), music.js, track.js, a42-kit.v1.js
scripts/      build.mjs makes .site/ (the folder that is deployed) from public/ plus your settings
src/          the Worker (app.js, access.js, index.js) and the keeper's page (admin.html)
migrations/   D1 schema
test/         Worker and build tests, a D1 stand-in, a local preview server
docs/         setup guide
```

The page is built from the pixel toolkit in `public/a42-kit.v1.js` (its own tracking is switched off). The visit log is this site's own: a random browser id, an approximate city and country, and what was done on the page. No IP address, no cookie, no name.

## Licence

MIT, see [LICENSE](LICENSE).
