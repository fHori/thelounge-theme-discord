# thelounge-theme-discord

A Discord-inspired theme for [The Lounge](https://thelounge.chat). It copies the layout and feel only: no Discord logos, artwork or branding.

**Status:** early work in progress.

## Plan

- `src/theme.css`: a CSS-only theme (colours, layout, spacing) that works by itself.
- `src/client.ts` (later): a client module for avatars, profile cards, grouped member lists and a network icon rail. It needs the theme-module API being added to the fHori/thelounge fork.

## Message display

Desktop uses Discord's **compact** display by default (time in the gutter, name and text on one line), which suits IRC. Phones always use the **cozy** display, like Discord's app.

To use cozy on desktop too, open Settings → Appearance → Theme options and set **Message display** to **Cozy**. The choice is saved with your other settings and follows you to your other devices when settings sync is on.

On a Lounge without theme options, put this as the first line of Settings → Appearance → Custom stylesheet instead:

```css
@import url("packages/thelounge-theme-discord/cozy.css");
```

IRC has no profile pictures, so avatars are circles in each nick's colour.

## Seedpool avatars (optional userscript)

IRC has no profile pictures. Lounge servers with tracker avatars (the fork's `avatars` setting, plus an `avatarUrl` on the tracker, which Seedpool has by default) cache Seedpool avatars on the server and show them on every device. Seedpool avatars need a login, so the server can't fetch them itself; this userscript lets it fetch through your own logged-in browser.

1. Install a userscript manager (Tampermonkey or Violentmonkey) and make sure it may run userscripts: in recent Chrome, turn on "Allow user scripts" in the extension's details, and check the script is enabled in the manager.
2. Open `https://<your-lounge>/packages/thelounge-theme-discord/seedpool-avatars.user.js` and accept the install.
3. Be logged in to seedpool.org in the same browser, and keep a Lounge tab open there now and then.

How it stays gentle on Seedpool:
- The Lounge server decides who to look up: only people who speak in Seedpool channels, and nicks someone clicks. Never whole member lists.
- At most **5 lookups a minute** for the whole server (configurable).
- Images are cached on the Lounge server for the long term and shared by all your devices. A cached avatar is re-checked at most every 30 days, only when its user is active, with a cheap "has it changed?" request. "No avatar" is remembered for 7 days.
- The script only fetches Seedpool avatar addresses, never more than one every 10 seconds, and pauses the server's queue when you're not logged in.

Phones and other browsers without the script still show the cached avatars. Without any cached avatar, the coloured circles stay.

## Install

```bash
thelounge install file:/path/to/thelounge-theme-discord
```

GitHub installs (`github:fHori/thelounge-theme-discord#vX.Y.Z`) will work once the fork's installer supports them.

## Research material

`research/` holds screenshots, measurements and notes used during development. It is git-ignored, so it never lands in the repo or the package.

## Client module and features

`client.js` is the theme's client module (The Lounge theme client API, version 1). It adds the parts of Discord's layout that aren't just styling to core's slots: the + and compass buttons on the server rail, the server messages and channel browser buttons by the server name, the user panel, "N online" under a channel's name on phones, and the close button of the settings modal.

The theme also turns on these optional core features by default (`"features"` in `package.json`): quick switcher, Discover, conversation details, the profile next to private conversations, and all conversations in one place. Users can still turn each one off in Settings → Appearance → Features.

