# thelounge-theme-discord

A Discord-inspired theme for [The Lounge](https://thelounge.chat). It copies the layout and feel only: no Discord logos, artwork or branding.

Needs [Horizon Lounge](https://github.com/fHori/thelounge) 2027.1.0-rc.2 or newer.

## Look and density

The theme's settings have Discord's four looks (Dark, Onyx, Ash and Light) and its **Visual Density** choices: Compact, Default or Spacious lists, and Default or Compact messages. Phones always use the default message display, like Discord's app.

## Avatars

Avatars people set on IRC show when **Profile metadata** is on under Settings → Experimental. Anyone without a picture gets a circle in their nick's colour with their initials.

The theme recommends (but doesn't require) the [thelounge-tracker-avatars](https://github.com/fHori/thelounge-tracker-avatars) package: `thelounge install` mentions it, and Settings shows a note while it isn't installed. With it installed (and allowed to run server code), tracker profile pictures (Seedpool out of the box) show too, and are used first when someone has both. The package serves its own userscript, made for your Lounge; see its README.

## Icons by nick

Custom CSS that gives people an icon with `.user[data-name="…"]::before` (such as Seedpool's `user-combined.css`) works with this theme: the icon goes before the name, next to the picture.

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
