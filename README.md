# Maui for Pi Roam (`tk.maui`)

A visual theme and UI polish plugin for [Pi Roam](https://pi.dev/), bringing the [Maui](https://maui.tanishqkancharla.dev/) color palette, typography, 24×24 icon set, motion, and transcript refinements to the Pi Roam web and macOS app.

- **Web-only plugin** — zero server-side code, zero external network requests, zero telemetry.
- **Reversible** — disable `tk.maui` in **Plugins** at any time to restore Pi Roam's default look.
- **Follows Appearance & zoom** — respects Light, Dark, and System appearance, device scale, text zoom (`rem`), and `forced-colors` accessibility mode.

---

## Screenshots

### Light & Dark Mode

| Light Mode | Dark Mode |
| --- | --- |
| ![Pi Roam with Maui theme in Light Mode](screenshots/overview-light.png) | ![Pi Roam with Maui theme in Dark Mode](screenshots/overview-dark.png) |

### Live Thinking Preview, Working Indicator & Elevated Composer

![Live thinking preview, Game-of-Life working dot, composer dock fade, and elevated composer](screenshots/detail-composer-thinking.png)

- **Game-of-Life working dot** (`thinking.ts`, `thinking.module.css`) — replaces the default spinner with a subtle 3×3 animated pixel grid in coral, blue, and gold while the agent is working.
- **Live thought preview** (`thought-preview.tsx`) — surfaces the active reasoning heading and excerpt inline above the composer while streaming.
- **Composer dock & motion** (`dock.module.css`, `send-motion.ts`) — crisp top fade above the composer, elevated card border/shadow that never clips, and smooth send motion.

### Grouped Activity Runs & Steps Drawer

| Full Workspace with Steps Open | Steps Drawer & Maui Icons |
| --- | --- |
| ![Grouped activity runs and Steps drawer in Pi Roam](screenshots/steps-and-runs.png) | ![Steps drawer showing 24x24 Maui icon masks and Commit Mono inline code](screenshots/detail-steps-drawer.png) |

- **Grouped activity runs** (`runs.ts`, `runs.module.css`) — collapses consecutive tool calls into a compact summary row (e.g. `Ran 5 scripts, ran 3 commands · 13 steps`) with hover-revealed duration and one-click expansion into the Steps pane.
- **Local 24×24 Maui icon masks** (`icons.ts`, `icons.module.css`) — maps 156 Elanor glyphs to 129 local Maui icons while keeping the original DOM SVG accessibility and event handling intact.
- **Bundled Commit Mono** (`fonts.ts`, `OFL.txt`) — embedded Latin Commit Mono font faces for code blocks and inline commands with no remote font fetches.

---

## What's Changed

- **Palette & surfaces** (`maui.module.css`, `shell.module.css`, `surfaces.module.css`, `tabs.module.css`, `details.module.css`): Maui neutral gray scale, teal accent in light mode and soft violet accent in dark mode, distinct sidebar panel vs. raised card surfaces, and subtle 1px hairlines.
- **Controls & tooltips** (`controls.module.css`, `tooltips.ts`, `copy-toast.ts`): Refined button, dropdown, list, and picker states; clean tooltips and copy-link toast feedback.
- **Attachments & media previews** (`attachments.tsx`, `media.tsx`, `media.module.css`): Numbered attachment tiles above the draft and sent text, compact `@upload 1` chips, local image thumbnails through upload, and inline video previews using native same-origin Files URLs.
- **Activity, subagents & links** (`activity.ts`, `activity.module.css`, `agent-marks.ts`, `agent-message.ts`, `link-preview.ts`, `queue.ts`, `session-motion.ts`): Consistent folded-paper identity marks for subagents, collapsible agent message summaries, steer vs. follow-up queue styling, and link previews.

---

## Install

### Option 1: From the Plugins page in Pi Roam

1. Open **Settings → Plugins → Add plugin**.
2. Enter:
   ```
   git:github.com/tanishqkancharla/pi-roam-maui
   ```
3. Click **Apply**.

### Option 2: Via the CLI

```sh
pi-roam plugin install git:github.com/tanishqkancharla/pi-roam-maui
pi-roam apply
```

### Option 3: Local checkout

```sh
git clone https://github.com/tanishqkancharla/pi-roam-maui.git ~/pi-roam-maui
pi-roam plugin install ~/pi-roam-maui
pi-roam apply
```

---

## Licenses

- Maui theme and icons: MIT (`LICENSE-Maui`)
- Commit Mono font: SIL Open Font License 1.1 (`OFL.txt`)
