# thelounge-theme-discord

A Discord-inspired theme for [The Lounge](https://thelounge.chat). It copies the layout and feel only: no Discord logos, artwork or branding.

**Status:** early work in progress.

## Plan

- `src/theme.css`: a CSS-only theme (colours, layout, spacing) that works by itself.
- `src/client.ts` (later): a client module for avatars, profile cards, grouped member lists and a network icon rail. It needs the theme-module API being added to the fHori/thelounge fork.

## Install

```bash
thelounge install file:/path/to/thelounge-theme-discord
```

GitHub installs (`github:fHori/thelounge-theme-discord#vX.Y.Z`) will work once the fork's installer supports them.

## Reference material

`reference/` holds annotated screenshots used during development. It is not shipped in the package and should be removed before the repo goes public.
