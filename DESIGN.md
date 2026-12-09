# Design

Uptime Zero looks like a quiet operator console: near-black neutrals, colour only where it reports
status, and a monospace face for everything you read as data. It follows the openstatus dashboard
and status page, kept simpler.

The tokens live in `src/styles.css` as shadcn variables, so shadcn components pick them up. Build
with those components and the classes below; do not invent new colours, sizes or radii.

## Principles

- **Colour means status.** Green is up, amber is pending or degraded, red is down, blue is
  maintenance. Nothing else is coloured: no coloured buttons, links, icons or headings.
- **Mono for data.** Nav rows, page descriptions, URLs, numbers, times and tabs use Commit Mono.
  Titles, labels, buttons and body text use Geist.
- **Flat.** Hairline borders, no shadows, no gradients, no nested cards. A panel is a bordered
  box; a list is a table inside one.
- **Sentence case** everywhere. No uppercase labels.
- **Empty is calm.** An empty section is one dashed row with an icon, a short title and a hint.

## Tokens

| Token              | Dark      | Light     | Use                                  |
| ------------------ | --------- | --------- | ------------------------------------ |
| `background`       | `#0a0a0a` | `#ffffff` | Page                                 |
| `card`, `sidebar`  | `#171717` | `#fafafa` | Panels, the sidebar, table headers   |
| `muted`, `accent`  | `#262626` | `#f5f5f5` | Hover and active rows, chips         |
| `foreground`       | `#fafafa` | `#0a0a0a` | Titles, values                       |
| `muted-foreground` | `#a1a1a1` | `#737373` | Descriptions, captions, column heads |
| `border`           | white 10% | `#e5e5e5` | Every border                         |
| `input`            | white 15% | `#e5e5e5` | Inputs and outline buttons           |
| `primary`          | `#e5e5e5` | `#171717` | The one primary action per screen    |
| `success`          | green-500 | green-600 | Up                                   |
| `warning`          | amber-500 | amber-600 | Pending, paused, degraded            |
| `destructive`      | red-400   | red-600   | Down, delete                         |
| `maintenance`      | blue-500  | blue-600  | Maintenance                          |

The theme follows the system setting. Dark is the reference; light mirrors it.

**Radius:** `--radius` is 10px. Panels, cards and empty rows use `rounded-lg` (10px); controls, nav
rows and inputs use `rounded-md` (8px); dots and chips are round.

**Status fills:** a status surface is the status colour at 10% with a 20% border, for example
`bg-success/10 border-success/20`. Dots are `size-2 rounded-full bg-success`.

## Type

| Role                        | Face        | Size            | Weight    | Class                                     |
| --------------------------- | ----------- | --------------- | --------- | ----------------------------------------- |
| Status headline             | Geist       | 20/28           | 600       | `text-xl font-semibold`                   |
| Page title                  | Geist       | 18/28           | 500       | `text-lg font-medium`                     |
| Page description            | Commit Mono | 14/20, −0.025em | 400       | `font-mono text-sm text-muted-foreground` |
| Section label               | Geist       | 14/20           | 500       | `text-sm font-medium`                     |
| Body, table cells           | Geist       | 14/20           | 400       | `text-sm`                                 |
| Data (URLs, numbers, times) | Commit Mono | 14/20 or 12/16  | 400       | `font-mono text-sm tabular-nums`          |
| Group label, caption        | Geist       | 12/16           | 500 / 400 | `text-xs`                                 |

`font-mono` carries the −0.025em tracking itself.

## Layout

- **App shell:** a 256px sidebar (`Sidebar`, collapsible) and a content area. A 56px top bar holds
  the sidebar toggle and a breadcrumb on the left, and the search button that opens the command
  menu (⌘K) on the right; on phones it shrinks to an icon.
- **Sidebar:** the logo and name at the top, then a flat list of 32px rows with an icon: Overview,
  Monitors, Outages (open count with a red dot), Incidents (open count), Maintenance and
  Notifications. Below it, a "Monitors (N)" group with a + action and one row per monitor, its
  status dot at the end. Settings sits at the bottom.
- **Content:** up to 1152px wide (`max-w-6xl`), 32px side padding on desktop, sections 32px apart
  (`gap-8`), 12px inside a section (`gap-3`).
- **Page header:** title over a mono description on the left, actions on the right.
- **Stat strip:** one bordered panel split into equal cells, each a label (with a dot when it is a
  status) over a mono value.
- **Tables** sit in a bordered, rounded panel. The header row is on `card` and rows divide with
  hairlines; there are no zebra stripes.
- **Monitor pages** put tabs under the header: Overview, Checks, Outages and Settings, with mono
  labels and an underline on the active tab.

## Signature elements

- **Uptime bars:** one bar per check (the latest 30) or per day (30 days on the status page). Full
  height in the state colour; a day with failures shows its share of failures as a red or amber
  band at the bottom, and its share of checks made during maintenance as a blue band above them.
  A day checked only during maintenance is blue. A day with no data is `muted`.
- **Status banner:** on the status page, a status-tinted panel with a round icon, the headline and
  the update time in mono.
- **Incident card:** on the status page, an open incident is a panel tinted by its impact (amber
  for minor, red for major and critical) with its title, state and latest update; maintenance going
  on or coming up is a blue-tinted panel below it.
- **Section with count:** a label, a mono count in a muted chip, and a hint on the right, over a
  list or a dashed empty row.

## Motion

Only colours change on hover, over 150ms `cubic-bezier(.4,0,.2,1)`, the Tailwind default. Nothing
moves or scales. Reduced motion turns transitions off.
