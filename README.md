# นับยา ATB — ATB Day Tracker

A single-screen mobile web app for tracking antibiotic (ATB) courses: add a
drug, its start date, course length, and dosing schedule (Q4H–Q24H), and
each entry shows what day of the course it is and when the last dose is
due. Data is stored only in the browser's `localStorage` on the device it's
used on — there is no backend, account system, or server sync.

Static HTML/CSS/JS, no build step, installable as a PWA (add to home
screen, works offline once loaded).

## Files

```
index.html              app shell / markup
styles.css              all styling
app.js                  app state, date/dose math, rendering, events
manifest.webmanifest     PWA manifest (name, icons, theme colors)
service-worker.js       offline caching of the app shell
icons/                  192px, 512px, and maskable-512px app icons
.nojekyll               tells GitHub Pages not to run Jekyll on this folder
```

Everything is referenced with relative paths (`./...`), so the app works
whether it's deployed at a domain root or under a sub-path (e.g. a GitHub
Project Pages URL like `username.github.io/repo-name/`).

## Deploy

### GitHub Pages

1. Push the contents of this folder to a repository (the files themselves,
   not a wrapping folder — `index.html` should be at the repo root, or at
   the root of whichever branch/folder you point Pages at).
2. In the repo: **Settings → Pages** → set **Source** to the branch/folder
   containing these files.
3. Wait for the Pages build to finish, then open the published URL.

The included `.nojekyll` file stops GitHub's default Jekyll processing,
which would otherwise ignore files/folders starting with `_` (none here,
but it's a safe default) and can interfere with how the manifest and
service worker are served.

### Netlify

1. Drag-and-drop this folder onto [app.netlify.com/drop](https://app.netlify.com/drop),
   or connect a git repo containing these files and set the **publish
   directory** to the folder with `index.html` in it.
2. No build command is needed — leave it blank (this is a static site).

### Any other static host (Vercel, S3, Cloudflare Pages, nginx, etc.)

Upload the folder as-is. The only requirement is that all files keep their
relative positions to each other (`icons/` stays a subfolder next to
`index.html`, etc.). No server-side logic, no environment variables, no
build step.

## Notes on HTTPS and the service worker

Service workers only register on `https://` origins or `http://localhost`.
GitHub Pages, Netlify, and most static hosts serve over HTTPS by default,
so offline support and "Add to Home Screen" will work once deployed. If
you preview locally over plain `http://` on a non-localhost address (e.g.
a LAN IP), the service worker won't register — the app still works, it
just won't cache for offline use in that case.

## Data & privacy

All medication entries are stored in the browser's `localStorage` under
the key `atb-day-tracker-v4`, scoped to whichever origin the app is
deployed on. Clearing browser data/site data for that origin, or opening
the app in a different browser/device, will not carry data over — there
is no sync between devices.
