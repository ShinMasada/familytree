# 家族の記録

A Japanese-language family tree with a phone-friendly branch view, an interactive overview, search, profiles, a relationship finder, a birthday calendar, and a correction form.

## Run locally

Requires Node.js 22.12 or newer. Run these commands from the project directory.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Local development binds to loopback by default.

## Open on a phone on the same Wi-Fi

On a trusted home network, connect the phone and computer to the same Wi-Fi. In a PowerShell window on the computer, run the production server with a password for this preview.

```powershell
$env:HOST = '0.0.0.0'
$env:PORT = '4173'
$env:FAMILY_PASSWORD = 'replace-with-your-preview-password'
npm.cmd run build
npm.cmd start
```

Run `ipconfig` in another window and look for the computer's Wi-Fi IPv4 address. Open `http://<computer-ip>:4173` on the phone and sign in with username `family` and the preview password. Keep the server window open while using the site.

## Update the family information

The original roster lives in `data/family.private.json`. Keep a private backup. The file is ignored by Git. Set `FAMILY_DATA_FILE` if the file lives somewhere else. Paths can be absolute or relative to the project.

- `people` contains names, readings, and optional birthdays in month, day, year order. Leave a missing name part as `null`. The website only receives month and day.
- `root` is the person the full tree starts with.
- `branches` lists the names and starting people for the seven second-generation branches.
- `unions` records the two people in a partnership. Put the person connected to an earlier generation first. Set `status` to `divorced` or `remarried` when applicable.
- `childrenByUnion` maps a partnership's ID to its children's person IDs. Reuse an existing ID when completing a person's details.
- Corrections are written to `data/corrections.private.jsonl` for the maintainer to review. Set `FAMILY_CORRECTIONS_FILE` to store them elsewhere. Restart the server after editing the roster.

## Share privately with relatives

Keep the code in a private GitHub repository and deploy it as a Node web service. The browser requests data and submits corrections through the Node server. [GitHub Pages hosting documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

Render is one option for a single HTTPS link. Create a Web Service connected to the private repository. Use `npm ci && npm run build` for the build command and `npm start` for the start command. [Render Web Services](https://render.com/docs/web-services)

- Set `HOST` to `0.0.0.0` and create a strong shared `FAMILY_PASSWORD`. Render provides the `PORT`.
- Upload the roster as a Render Secret File named `family.private.json` and set `FAMILY_DATA_FILE` to `/etc/secrets/family.private.json`. [Render Secret Files](https://render.com/docs/configure-environment-variables#secret-files)
- For correction submissions to survive service restarts and deploys, attach a persistent disk to a paid service. Mount it at `/var/data` and set `FAMILY_CORRECTIONS_FILE` to `/var/data/corrections.private.jsonl`. [Render persistent disks](https://render.com/docs/disks)

Share the HTTPS URL with your relatives. They sign in with username `family` and the shared password.

## Artwork

The cover uses a detail from Hoashi Kyū's 1856 hanging scroll, *Ink Plum and Bamboo*. The Metropolitan Museum of Art provides the image through its public-domain Open Access collection. [Object record](https://www.metmuseum.org/art/collection/search/845166)
