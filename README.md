# thelounge-theme-discord

A Discord-inspired theme for [The Lounge](https://thelounge.chat). It copies the layout and feel only: no Discord logos, artwork or branding.

Needs [Horizon Lounge](https://github.com/fHori/thelounge) 2027.1.0 or newer.

## Message display

Desktop uses Discord's **compact** display by default (time in the gutter, name and text on one line), which suits IRC. Phones always use the **cozy** display, like Discord's app.

To use cozy on desktop too, open Settings → Appearance → Theme options and set **Message display** to **Cozy**. The choice is saved with your other settings and follows you to your other devices when settings sync is on.

**Look**, in the same place, switches between Discord's Dark, Onyx, Ash and Light.

## Avatars

Avatars people set on IRC show when **Profile metadata** is on under Settings → Experimental. Anyone without a picture gets a circle in their nick's colour with their initials.

The theme recommends (but doesn't require) the [thelounge-tracker-avatars](https://github.com/fHori/thelounge-tracker-avatars) package: `thelounge install` mentions it, and Settings shows a note while it isn't installed. With it installed (and allowed to run server code), tracker profile pictures (Seedpool out of the box) show too, and are used first when someone has both. The package serves its own userscript, made for your Lounge; see its README.

## Install

```bash
thelounge install github:fHori/thelounge-theme-discord
```

From a folder:

```bash
thelounge install file:/path/to/thelounge-theme-discord
```

## Client module and features

`src/client.js` is the theme's client module (The Lounge theme client API, version 1). It adds the parts of Discord's layout that aren't just styling to core's slots: the + and compass buttons on the server rail, the server messages and channel browser buttons by the server name, the user panel, "N online" under a channel's name on phones, and the settings window's close button.

The theme also turns on these optional core features by default (`"features"` in `package.json`): quick switcher, Discover, conversation details, the profile next to private conversations, and all conversations in one place. Users can still turn each one off in Settings → Appearance → Features.

## License

MIT. The fonts have their own licences, see [fonts/LICENSE.txt](fonts/LICENSE.txt).
