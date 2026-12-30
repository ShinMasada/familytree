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

## Publish on GitHub Pages

The Pages build is static. The file `data/family.json` supplies the roster, including all recorded birth years, and is published with the site. Family members can open the site without signing in.

1. Push these files to the repository on GitHub.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. In **Actions**, run **Deploy to GitHub Pages**. Changes pushed to `main` also run the workflow.

To keep **修正を送る** on Pages, add an Actions repository variable named `VITE_CORRECTION_FORM_URL` under **Settings → Secrets and variables → Actions → Variables**. Set it to the URL family members can use to submit your form, then rerun the workflow.

To build and preview the Pages version locally, run these commands from the project directory.

```powershell
npm.cmd run build:pages
npx.cmd vite preview --outDir dist-pages --base /familytree/
```

Open [http://127.0.0.1:4173/familytree/](http://127.0.0.1:4173/familytree/). The preview uses the same project path as the GitHub Pages site.

## Print the family tree

Open **印刷用の家系図** below the first-generation couple. Select branches and a generation limit, then tap **印刷・PDF保存**. The A4 landscape layout starts with the selected branches' connection to the first generation, followed by detail pages for third and later generations.

## Update the family information

Edit `data/family.json` to update the roster for GitHub Pages and the default Node version. For the Node version, you can set `FAMILY_DATA_FILE` to use a separate roster. Paths can be absolute or relative to the project.

- `people` contains names, readings, and optional birthdays in month, day, year order. Leave a missing name part as `null`. Profiles show the year when it is recorded. Use `deathDate` in the same order for a known date of death. Add `gender.label` where known. Omit `gender` when the value is unknown.
- `root` is the person the full tree starts with.
- `branches` lists the names and starting people for the seven second-generation branches.
- `unions` records the people in each household. Put the person connected to an earlier generation first. List one parent when the tree shows only that parent. Set `status` to `divorced` or `remarried` when applicable.
- `childrenByUnion` maps a household's ID to its children's person IDs. Reuse an existing ID when completing a person's details.
- Corrections are written to `data/corrections.private.jsonl` for the maintainer to review. Set `FAMILY_CORRECTIONS_FILE` to store them elsewhere. Restart the server after editing the roster.

## Share privately with relatives

For password-protected hosting, deploy the Node version. The browser requests data and submits corrections through the Node server.

Render is one option for a single HTTPS link. Create a Web Service connected to the private repository. Use `npm ci && npm run build` for the build command and `npm start` for the start command. [Render Web Services](https://render.com/docs/web-services)

- Set `HOST` to `0.0.0.0` and create a strong shared `FAMILY_PASSWORD`. Render provides the `PORT`.
- Upload the roster as a Render Secret File named `family.private.json` and set `FAMILY_DATA_FILE` to `/etc/secrets/family.private.json`. [Render Secret Files](https://render.com/docs/configure-environment-variables#secret-files)
- For correction submissions to survive service restarts and deploys, attach a persistent disk to a paid service. Mount it at `/var/data` and set `FAMILY_CORRECTIONS_FILE` to `/var/data/corrections.private.jsonl`. [Render persistent disks](https://render.com/docs/disks)

Share the HTTPS URL with your relatives. They sign in with username `family` and the shared password.

## Artwork

The cover uses a detail from Hoashi Kyū's 1856 hanging scroll, *Ink Plum and Bamboo*. The Metropolitan Museum of Art provides the image through its public-domain Open Access collection. [Object record](https://www.metmuseum.org/art/collection/search/845166)
