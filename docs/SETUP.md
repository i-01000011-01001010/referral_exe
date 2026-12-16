# Setup: database, keeper's login, deploy

You need a free Cloudflare account and Node 22 or newer. Every wrangler command below is run in the repo folder and uses your private config, `wrangler.private.toml` (a copy of `wrangler.toml` with your values; it is in `.gitignore`).

Values in angle brackets are yours. Never commit them.

## 0. Your settings

1. `copy wrangler.toml wrangler.private.toml` (PowerShell) or `cp wrangler.toml wrangler.private.toml`.
2. Copy `site.config.example.json` to `site.config.json` (or `private/site.config.json`) and fill it in. If it is not in the repo folder, change the `[build]` command in `wrangler.private.toml` to `node scripts/build.mjs private/site.config.json`.
3. In `wrangler.private.toml`: set `name`, and (to use your own domain) the `routes` line.

## 1. Create the database

```powershell
npx wrangler d1 create <your-database-name>
```

Paste the printed id into `database_id`, and the name into `database_name`, in `wrangler.private.toml`. Then create the tables:

```powershell
npx wrangler d1 migrations apply <your-database-name> --remote -c wrangler.private.toml
```

Run that command again after pulling any new file in `migrations/`.

## 2. Cloudflare Access (Zero Trust dashboard)

1. Access, Applications, add a **Self-hosted** application.
2. Public hostname: your site's hostname. Add **two** paths: `admin*` and `api/admin/*`. (The path is `admin*`, not `/admin`.)
3. Policy: Allow, only your email.
4. Copy the application's **AUD tag** and your team domain (`<team>.cloudflareaccess.com`).

## 3. Secrets

```powershell
npx wrangler secret put ACCESS_TEAM_DOMAIN -c wrangler.private.toml
npx wrangler secret put ACCESS_AUD -c wrangler.private.toml
npx wrangler secret put ADMIN_EMAILS -c wrangler.private.toml
```

`ADMIN_EMAILS` is a comma separated list of the emails allowed in (a second lock behind Access). If any of the three is missing the keeper's page answers "not set up" and shows nothing.

Optional: `DISCORD_WEBHOOK_URL` (a Discord channel webhook) sends a short notice once per visit when someone reaches the end, and once when they open the resume. No visitor id, no name. Remove the secret to stop.

## 4. Deploy

```powershell
npx wrangler deploy -c wrangler.private.toml
```

The deploy builds `.site/` first (your name, address and links from the settings file) and then publishes it.

## Check it

- `https://<host>/admin` asks for the Access login, then shows the Activity tab.
- Remove one of the three secrets and reload: the page says "not set up".
- `https://<host>/api/admin/me` in a private window is refused.
- Open the disk, ask a question, reload the keeper's page: one visit appears.

## The keeper's page

- **Questions and Other lines:** edit what the disk says. Saved versions are kept and can be restored. `{name}` and `{short}` work in any line. "Use built-in words" goes back to `public/content.js` (or your `contentFile`).
- **Share links:** type a company name, Make link, Copy link (`https://<host>/?s=abcde`). Questions ticked "Only for share links" are offered only on those links, and `{company-name}` in them becomes that company.
- **Export and import:** download the questions as JSON, edit, import. Nothing goes live until Save.
- **Activity:** the visit log. Turn it off, or stop it after a number of visits per day or in total. `TRACKING = "off"` in the config forces it off.
- To keep your own visits out of the log, open the disk once with `?notrack=1` in each browser (`?notrack=0` undoes it).

## What is stored

A random browser id (localStorage, no cookie), an approximate city, region and country from Cloudflare's request data, phone/tablet/desktop, the host of the linking page, and what was done on the page. No IP address, no name, no email. Visits older than `RETENTION_DAYS` are deleted daily. The keeper can delete one visitor from the Visits tab.
