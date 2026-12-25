# HomesConnect phone app (app v1, 23 December 2026)

The app is the website saved to a phone's home screen: its own icon (the HomesConnect house), opening full screen, no browser bar. Same approach as CarsConnect (`carsconnect/docs/app.md`) and the town apps. No app store: nothing to submit, nothing to approve, updates go out with every website deploy.

## Phone layout (same structure as CarsConnect)

On phones (under 768 px wide) and in the installed app, the site shows as an app with a bottom tab bar: **Home · Homes · Calculate · Saved · Ask**. Computers and tablets get the website exactly as before (`src/lib/appLayout.ts` decides; `src/App.tsx` picks the layout).

| Screen | File |
| --- | --- |
| Frame: tab bar, Back header on the website's other pages | `src/app/AppShell.tsx`, styles `src/app/app.css` (scoped to `.hc-app`) |
| Home: search (opens Ask), area chip, WhatsApp bot, install banner, property-type tiles, newest homes, bond calculator card, under R1.5m, folded "About HomesConnect" (the desktop home page's text, for Google) | `src/app/screens/HomeScreen.tsx` |
| Homes `/listings`: search, Filters sheet (buy/rent, type, beds, highest price, pool/garden/pets, area), sort. Filters live in the address. | `src/app/screens/HomesScreen.tsx`, `src/app/filters.ts`, `src/app/Sheet.tsx` |
| A home `/listing/:id`: photos or a "no photo" tile, save, share, facts, bond estimate, description, agent, report form, Make an Offer where allowed, pinned "Enquire on WhatsApp" (tracked `go` link, like the website) | `src/app/screens/HomeScreenDetail.tsx` |
| Saved `/saved`: hearts, on this phone only (`homesconnect_saved`) | `src/app/screens/SavedScreen.tsx`, `src/app/saved.ts` |
| Ask `/ask`: the website's AI property assistant (`ChatPanel`) | `src/app/screens/AskScreen.tsx` |
| Calculate, list a property, conveyancers, legal pages | the website's own pages inside the frame |
| Area chosen on Home (`homesconnect_area`) | `src/app/area.ts`, `src/app/AreaChip.tsx` |

On a computer `/saved` goes to `/listings` and `/ask` to `/search`. Check it all with `scripts/app-check.mjs` (Pixel 7, iPhone 13, a 360 px Android, computer).

| What | File |
| --- | --- |
| Manifest (name, icon, full screen, colours) | `public/manifest.webmanifest` |
| Icons, from `public/favicon.svg` | `public/app/*.png` (redraw: `node scripts/make-app-icons.mjs`) |
| iPhone icon and full-screen tags | `index.html` (`apple-touch-icon`, `apple-mobile-web-app-*`) |
| Manifest + service worker setup, install button logic | `src/lib/pwa.ts` (called from `src/main.tsx`) |
| Which install help a phone needs | `src/lib/installDevice.ts` (copied from CarsConnect) |
| "Get the HomesConnect app" banner on Home (phones) | `src/components/app/InstallBanner.tsx`. 3 seconds after Home opens. Android: "Install" opens Chrome's install dialog, only once Chrome has offered. iPhone: "Tap Share, then Add to Home Screen" and "Show me how" (opens `/app`). "Not now" hides it for 7 days (`homesconnect_install_dismissed_at`). Never on computers, never in the installed app. |
| "Get app" button | Phone header (`src/components/Header.tsx`) and the phone menu. Footer link on every screen size. Hidden in the installed app. |
| "Get the app" page `/app` (the link to send on WhatsApp) | `src/pages/GetAppPage.tsx`. Android: Install button or menu steps. iPhone: Add to Home Screen steps for Safari or Chrome. Inside WhatsApp/Facebook's browser: "open this in Chrome/Safari" first. Computers: QR code (`public/app/app-qr.svg`, made by `scripts/generate-qr.cjs` on every build). |
| Service worker | `public/sw.js` |
| Offline page | `public/offline.html` |
| Kill switch | `scripts/sw-kill.js` |
| Check at Pixel 7, iPhone 13 and computer sizes | `scripts/install-check.mjs` (see the top of the file) |

## Listings are always current

- Listings come straight from the Google Sheet, kept in memory for 5 minutes at most (`src/lib/loadListings.ts`), never in phone storage. A home's page always re-checks, so a removed listing shows "no longer listed". The service worker never touches other websites (Google Sheets, photos) or `/api/*` and `/.netlify/*`, so a sold home or an old price can never come from a saved copy.
- Pages always come from the network. The only saved files are the program files in `/assets/` (new names on every build) and the offline page.
- With no connection, the app shows "You're offline", never old listings.
- An installed app can sit in the background for days. When it is opened again after 30 minutes or more, it reloads, so the listings are fresh. It does not do this on pages where someone may be typing (list a property, make an offer, the seller portal, calculators, search).
- New versions take over at once; the page reloads itself once.

## Kill switch: turn the app part off

1. Copy `scripts/sw-kill.js` over `public/sw.js`. Keep the name `sw.js`.
2. Deploy to production.

Each phone drops the service worker the next time it opens the site. **Rolling back a deploy alone does not remove a service worker phones already have; never just delete `public/sw.js`.** `netlify.toml` serves `/sw.js` with `no-cache` and returns a real 404 if it is ever missing.
