# thelounge-theme-discord

A Discord-inspired theme for [The Lounge](https://thelounge.chat). It copies the layout and feel only: no Discord logos, artwork or branding.

**Status:** early work in progress.

## Plan

- `src/theme.css`: a CSS-only theme (colours, layout, spacing) that works by itself.
- `client.js`: the theme's client module (see "Client module and features" below).

## Message display

Desktop uses Discord's **compact** display by default (time in the gutter, name and text on one line), which suits IRC. Phones always use the **cozy** display, like Discord's app.

To use cozy on desktop too, open Settings → Appearance → Theme options and set **Message display** to **Cozy**. The choice is saved with your other settings and follows you to your other devices when settings sync is on.

On a Lounge without theme options, put this as the first line of Settings → Appearance → Custom stylesheet instead:

```css
@import url("packages/thelounge-theme-discord/cozy.css");
```

IRC has no profile pictures, so avatars are circles in each nick's colour.

## Tracker avatars

IRC has no profile pictures; without anything else, avatars are circles in each nick's colour with their initials. The theme recommends (but doesn't require) the [thelounge-tracker-avatars](https://github.com/fHori/thelounge-tracker-avatars) package: `thelounge install` mentions it, and Settings shows a note while it isn't installed. With it installed (and allowed to run server code), tracker profile pictures (Seedpool out of the box) show in the member list, cozy messages, DMs and profiles. The package serves its own userscript, made for your Lounge; see its README.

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

