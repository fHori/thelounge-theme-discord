# thelounge-theme-discord

A Discord-inspired theme for [The Lounge](https://thelounge.chat). It copies the layout and feel only: no Discord logos, artwork or branding.

**Status:** early work in progress.

## Plan

- `src/theme.css`: a CSS-only theme (colours, layout, spacing) that works by itself.
- `src/client.ts` (later): a client module for avatars, profile cards, grouped member lists and a network icon rail. It needs the theme-module API being added to the fHori/thelounge fork.

## Message display

Desktop uses Discord's **compact** display by default (time in the gutter, name and text on one line), which suits IRC. Phones always use the **cozy** display, like Discord's app.

To use cozy on desktop too, open Settings → Appearance → Custom stylesheet and put this as the first line:

```css
@import url("packages/thelounge-theme-discord/cozy.css");
```

Remove the line to go back to compact. Once the fork's theme-module API exists, this becomes a normal setting.

IRC has no profile pictures, so avatars are circles in each nick's colour.

## Seedpool avatars (optional userscript)

IRC has no profile pictures. If you use Seedpool, a userscript can show Seedpool avatars using your own Seedpool login, so the Lounge server needs no keys.

1. Install a userscript manager (Tampermonkey or Violentmonkey).
2. Open `https://<your-lounge>/packages/thelounge-theme-discord/seedpool-avatars.user.js` and accept the install.
3. Be logged in to seedpool.org in the same browser.

What it does, and how it keeps traffic to Seedpool low:
- Looks up only people who speak in your Seedpool network's channels, and nicks you click or WHOIS. Never whole member lists.
- At most **5 requests a minute**. Clicked profiles go first; speaker lookups that wait more than an hour are dropped.
- Caches avatars in your browser for the long term: a cached avatar is re-checked at most every 30 days, and only when that person shows up again (an unchanged avatar costs a tiny "not modified" reply). "No avatar" is remembered for 7 days.
- If you're not logged in to Seedpool, it pauses for 30 minutes.
- Which networks count as Seedpool: any network whose name contains "seedpool" (change it from the userscript menu).

Avatars are only used inside that network's channels. Without the script (or for nicks with no avatar), the coloured circles stay.

## Install

```bash
thelounge install file:/path/to/thelounge-theme-discord
```

GitHub installs (`github:fHori/thelounge-theme-discord#vX.Y.Z`) will work once the fork's installer supports them.

## Research material

`research/` holds screenshots, measurements and notes used during development. It is git-ignored, so it never lands in the repo or the package.
