# 家族の記録

A Japanese-language family tree with a phone-friendly branch view, a pannable overview, search, profiles, and a correction form.

## Run locally

Requires Node.js 22.12 or newer. Run these commands from the project directory.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Local development binds to loopback by default.

## Update the family information

The original roster lives in `data/family.private.json`. Keep a private backup. The file is ignored by Git. Set `FAMILY_DATA_FILE` if the file lives somewhere else. Paths can be absolute or relative to the project.

- `people` contains names, readings, and optional birthdays in month, day, year order. Leave a missing name part as `null`. The website only receives month and day.
- oot is the person the full tree starts with.
- ranches lists the names and starting people for the seven second-generation branches.
- `unions` records the two people in a partnership. Put the person connected to an earlier generation first. Set `status` to `divorced` or `remarried` when applicable.
- `childrenByUnion` maps a partnership's ID to its children's person IDs. Reuse an existing ID when completing a person's details.
- Corrections are written to `data/corrections.private.jsonl` for the maintainer to review. Set `FAMILY_CORRECTIONS_FILE` to store them elsewhere. Restart the server after editing the roster.

## Share privately

Deploy the Node server on a host with HTTPS. Store the private roster on the server, set a strong shared `FAMILY_PASSWORD`, and set `HOST` and `PORT` as required by your host. Run `npm.cmd run build` and `npm.cmd start` on Windows, or the same commands with `npm` elsewhere. Family members sign in with username `family` and the shared password. Use HTTPS so the browser's sign-in credentials are encrypted in transit. Keep the correction file on persistent storage if your host replaces its filesystem between deployments.

The browser loads the roster through the authenticated server. A static-only deployment cannot serve the data or accept corrections.

## Artwork

The cover uses a detail from Hoashi Kyū's 1856 hanging scroll, *Ink Plum and Bamboo*. The Metropolitan Museum of Art provides the image through its public-domain Open Access collection. [Object record](https://www.metmuseum.org/art/collection/search/845166)
