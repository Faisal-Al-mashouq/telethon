---
name: CaseRelay
description: A calm, bordered, bilingual (EN/AR, full RTL) support console where colour appears only when a person is needed.
colors:
  ink: "oklch(0.22 0.028 256)"
  ink-raised: "oklch(0.27 0.03 256)"
  ink-line: "oklch(0.33 0.03 256)"
  ink-fg: "oklch(0.95 0.008 256)"
  ink-fg-muted: "oklch(0.76 0.02 256)"
  canvas: "oklch(0.972 0.004 250)"
  surface: "oklch(1 0 0)"
  sunk: "oklch(0.962 0.005 250)"
  line: "oklch(0.912 0.006 250)"
  line-strong: "oklch(0.85 0.009 250)"
  line-input: "oklch(0.62 0.012 250)"
  fg: "oklch(0.25 0.02 258)"
  fg-muted: "oklch(0.44 0.02 258)"
  fg-subtle: "oklch(0.51 0.016 258)"
  accent: "oklch(0.48 0.09 200)"
  accent-hover: "oklch(0.43 0.085 200)"
  accent-soft: "oklch(0.955 0.022 200)"
  accent-line: "oklch(0.85 0.05 200)"
  accent-fg: "oklch(0.4 0.08 200)"
  agg: "oklch(0.5 0.14 290)"
  agg-soft: "oklch(0.958 0.022 290)"
  agg-line: "oklch(0.86 0.05 290)"
  agg-fg: "oklch(0.43 0.14 290)"
  danger: "oklch(0.56 0.19 27)"
  danger-soft: "oklch(0.962 0.022 27)"
  danger-line: "oklch(0.86 0.07 27)"
  danger-fg: "oklch(0.48 0.17 27)"
  warning: "oklch(0.76 0.15 72)"
  warning-soft: "oklch(0.97 0.035 85)"
  warning-line: "oklch(0.86 0.08 80)"
  warning-fg: "oklch(0.48 0.1 60)"
  success: "oklch(0.56 0.12 155)"
  success-soft: "oklch(0.962 0.03 155)"
  success-line: "oklch(0.85 0.07 155)"
  success-fg: "oklch(0.44 0.1 155)"
typography:
  headline:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 600
    lineHeight: "2rem"
    letterSpacing: "-0.025em"
  title:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 600
    lineHeight: "1.75rem"
  title-sm:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: "1.625rem"
  heading:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: "1.5rem"
  body-lg:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
  body:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.375rem"
  body-sm:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  data:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.25rem"
    fontFeature: '"tnum" 1'
  label:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1rem"
  label-strong:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Arabic, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: "1rem"
  mono:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1rem"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "14px"
  full: "9999px"
spacing:
  "1": "4px"
  "1.5": "6px"
  "2": "8px"
  "2.5": "10px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-secondary-hover:
    backgroundColor: "{colors.sunk}"
  button-ghost:
    textColor: "{colors.fg-muted}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-ghost-hover:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.fg}"
  button-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger-fg}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-danger-hover:
    backgroundColor: "{colors.danger-soft}"
  button-ink:
    backgroundColor: "{colors.ink-raised}"
    textColor: "{colors.ink-fg}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-ink-hover:
    backgroundColor: "{colors.ink-line}"
  button-sm:
    typography: "{typography.body-sm}"
    padding: "0 10px"
    height: "28px"
  button-lg:
    typography: "{typography.body-lg}"
    padding: "0 16px"
    height: "40px"
  button-icon:
    rounded: "{rounded.md}"
    size: "32px"
  chip-neutral:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.fg-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 6px"
    height: "20px"
  chip-soob:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent-fg}"
  chip-aggregator:
    backgroundColor: "{colors.agg-soft}"
    textColor: "{colors.agg-fg}"
  chip-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger-fg}"
  chip-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning-fg}"
  chip-success:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success-fg}"
  chip-ink:
    backgroundColor: "{colors.ink-raised}"
    textColor: "{colors.ink-fg}"
  chip-md:
    typography: "{typography.body-sm}"
    padding: "0 8px"
    height: "24px"
  ai-tag:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.accent-fg}"
    typography: "{typography.label-strong}"
    rounded: "{rounded.sm}"
    height: "20px"
  ai-tag-medium:
    textColor: "{colors.warning-fg}"
  ai-tag-low:
    textColor: "{colors.danger-fg}"
  input-text:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "6px 10px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "20px"
  panel-inset:
    backgroundColor: "{colors.sunk}"
    rounded: "{rounded.md}"
    padding: "12px"
  queue-row:
    textColor: "{colors.fg}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  queue-row-hover:
    backgroundColor: "{colors.sunk}"
  queue-row-selected:
    backgroundColor: "{colors.accent-soft}"
  header-staff:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ink-fg}"
    padding: "0 16px"
    height: "48px"
  header-partner:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    padding: "0 16px"
    height: "56px"
  presenter-bar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ink-fg}"
    padding: "0 12px"
    height: "56px"
  relay-hop-current:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    typography: "{typography.label-strong}"
    rounded: "{rounded.sm}"
    padding: "0 6px"
    height: "20px"
  relay-hop-done:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent-fg}"
  message-bubble-assistant:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.xl}"
    padding: "10px 14px"
  message-bubble-customer:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.xl}"
    padding: "10px 14px"
  kbd:
    typography: "{typography.mono}"
    rounded: "{rounded.sm}"
    padding: "0 4px"
    height: "18px"
  switch:
    backgroundColor: "{colors.sunk}"
    rounded: "{rounded.full}"
    width: "36px"
    height: "20px"
  switch-on:
    backgroundColor: "{colors.accent}"
---

# Design System: CaseRelay

## Overview

**Creative North Star: "The Quiet Control Room"**

CaseRelay is a room where the lights are low and nothing blinks unless it needs you. Every working surface is Cool Paper and White Sheet, ruled with hairlines, set in one typeface family at a small, even scale. Colour and motion are spent only where something needs a person: whose fault it is (an owner), a clock that has run out (a breach), an AI that isn't sure (a low-confidence verdict), and the one press that sends a case out (an approval). Everything else stays neutral, so those four signals are the only things on screen that pull the eye.

The system is dense by design. The L2 reviewer works a 1440px three-pane console all shift, so text sits at 14px, buttons are 32px tall, and structure comes from 1px borders rather than space or shadow. Three frames share one token set: a Night Desk Navy bar over Soob's own screens, a light White Sheet bar in Partner Violet for the aggregator portal so it never reads as Soob's console, and a chrome-free 390px chat for customers. English and Arabic are equals: the Arabic layout is a true mirror, Arabic runs in IBM Plex Sans Arabic with taller lines, and numbers stay Western in both.

The feel of every component is precise and quiet: state over decoration. A chip says who owns something; a tint and a border say what is selected; a colour flash says something changed while you were looking. No gradients, no illustration, no hover lifts, no decorative colour.

**Key Characteristics:**

- Neutral, cool-grey working surfaces; hue is reserved for ownership, state and the primary action.
- Flat and bordered: 1px hairlines carry structure, and shadows are a whisper.
- One type family (IBM Plex Sans, Plex Sans Arabic, Plex Mono) on a fixed rem scale of about 1.15.
- Dense: 14px body, 32px controls, 40px hit targets on icon buttons.
- Fully mirrored RTL with logical sides only, Western digits, tabular numbers.
- Motion only marks a change the system made while someone is watching.

## Colors

A cool, near-colourless paper palette with one navy shell, two owner hues and three state hues, all in OKLCH so lightness steps stay even. Every hue is defined once in `globals.css`; the brand is a placeholder that is swapped by changing the `accent` tokens alone.

### Primary

- **Relay Teal** (`accent`, oklch(0.48 0.09 200)): Soob's colour. It means Soob owns the fault, it fills the primary action (Approve and send), the current hop of the relay track, the customer's own chat bubble and the switch when on, and it is the 2px focus outline on light surfaces.
- **Relay Teal Deep** (`accent-hover`, oklch(0.43 0.085 200)): primary button hover and the key hint inside a resting Approve button.
- **Relay Teal Wash** (`accent-soft`, oklch(0.955 0.022 200)): the fill of a selected queue row, a Soob owner chip, completed relay hops and the default colour flash.
- **Relay Teal Edge** (`accent-line`, oklch(0.85 0.05 200)): the border of selected rows and Soob chips; on the ink shell it is the mark colour and the current-tab underline, the lighter step that reads on navy.
- **Relay Teal Text** (`accent-fg`, oklch(0.4 0.08 200)): teal text and links on white (Open in Logfire, outcome links, the armed-approve prompt).

### Secondary

- **Partner Violet** (`agg`, oklch(0.5 0.14 290)): the aggregator's colour. It fills the partner portal's monogram, its current-tab underline, the aggregator agent's switch and the dot on aggregator owner chips.
- **Partner Violet Wash** (`agg-soft`, oklch(0.958 0.022 290)), **Edge** (`agg-line`, oklch(0.86 0.05 290)) and **Text** (`agg-fg`, oklch(0.43 0.14 290)): the aggregator owner chip and the portal's current-tab label.

### Neutral

- **Night Desk Navy** (`ink`, oklch(0.22 0.028 256)): the staff top bar, the presenter bar and the voice call view. Anything on it carries `data-surface="ink"`.
- **Night Desk Raised** (`ink-raised`, oklch(0.27 0.03 256)) and **Seam** (`ink-line`, oklch(0.33 0.03 256)): ink buttons, the reviewer avatar, the incident chip and dividers on the shell.
- **Night Desk Text** (`ink-fg`, oklch(0.95 0.008 256)) and **Muted** (`ink-fg-muted`, oklch(0.76 0.02 256)): text on ink, and the focus outline on ink.
- **Cool Paper** (`canvas`, oklch(0.972 0.004 250)): the page background behind every pane and card.
- **White Sheet** (`surface`, oklch(1 0 0)): cards, panes, tables, fields, the partner header and the assistant's chat bubble.
- **Recessed Paper** (`sunk`, oklch(0.962 0.005 250)): hover fill, table headers, inset panels (the customer-message preview, action forms), skeleton-adjacent wells and neutral chips.
- **Hairline** (`line`, oklch(0.912 0.006 250)): every card border, pane divider and table rule. **Firm Line** (`line-strong`, oklch(0.85 0.009 250)): secondary button borders, quote rules and the todo hops of the relay track. **Field Edge** (`line-input`, oklch(0.62 0.012 250)): the border of text fields and the off switch, at 3:1 against white because it is the field's only edge.
- **Ink Text** (`fg`, oklch(0.25 0.02 258)), **Muted Text** (`fg-muted`, oklch(0.44 0.02 258)) and **Subtle Text** (`fg-subtle`, oklch(0.51 0.016 258)): the three text levels. All three pass 4.5:1 on both White Sheet and Cool Paper, so even the quietest metadata stays AA.

### States

Each state hue comes as a set of four: the solid (`danger`), a wash for fills (`-soft`), an edge for borders (`-line`) and an AA text colour (`-fg`).

- **Breach Red** (`danger`, oklch(0.56 0.19 27)): an SLA that is critical or breached, low AI confidence, a rejected case, the error state and the armed Reset in the presenter bar.
- **Caution Amber** (`warning`, oklch(0.76 0.15 72)): an SLA at risk, medium confidence, the "owner unknown" chip and the low-confidence callout in the verdict card. The solid is too light for text; amber text is always `warning-fg`.
- **Resolved Green** (`success`, oklch(0.56 0.12 155)): fixed cases, a stopped-in-time SLA timer, the approved outcome and completed steps in the customer tracker.

### Named Rules

**The One Owner Colour Rule.** Teal means Soob and violet means the aggregator. An owner chip, a portal tab and an agent switch take their owner's hue; teal also carries Soob's own primary action, selection and focus. Neither hue is ever used to decorate.

**The Four Signals Rule.** Saturated colour appears only for an owner, a breach, a low-confidence verdict or an approval. If a new element is coloured and is none of those, it should be neutral.

**The One Swap Rule.** Every hue lives in `globals.css`. Rebranding for Soob changes the `accent` tokens (and the ink shell if needed) and nothing else; components never hard-code a colour.

## Typography

**Display Font:** none; the system has no display tier.
**Body Font:** IBM Plex Sans (with IBM Plex Sans Arabic, ui-sans-serif, system-ui)
**Label/Mono Font:** IBM Plex Mono (with ui-monospace, SFMono-Regular) for case IDs, trace IDs, log lines and key hints.

**Character:** A single engineered family in two scripts. Plex's squared, technical shapes read as a credible enterprise tool, and its Arabic cut shares the same stroke logic, so the mirrored layout feels like one product rather than a translation. Under `:lang(ar)` the Arabic face leads the stack and every line height steps up one notch.

### Hierarchy

- **Headline** (600, 1.625rem, 2rem line, -0.025em): aggregator portal page titles and the large figures on the scorecard. Tight tracking on Latin only.
- **Title** (600, 1.3125rem, 1.75rem line): staff page titles: the case title in the console, incident and scorecard headings.
- **Title Small** (600, 1.125rem, 1.625rem line): the one-sentence statement inside the verdict card.
- **Heading** (600, 1rem, 1.5rem line): card and pane headings (Customer, L1 verdict, Evidence, Decision, To review) and the state-panel title.
- **Body Large** (400, 1rem, 1.5rem line): chat bubbles, the customer's own words quoted in the console, large buttons.
- **Body** (400, 0.875rem, 1.375rem line): the default for the page, descriptions (capped at 68ch), field text and medium buttons.
- **Body Small** (400, 0.8125rem, 1.25rem line): metadata, helper notes, nav tabs, SLA timers, the activity list and small buttons.
- **Data** (400, 0.8125rem, tabular figures): anything that is counted or ticks: timers, percentages, counts, clock times.
- **Label** (500, 0.75rem, 1rem line) and **Label Strong** (600): chips, table headers, eyebrow labels, the AI tag and relay hops.
- **Mono** (400, 0.75rem, 1rem line): identifiers and machine text, always set left-to-right.

Arabic line heights replace the Latin ones under `:lang(ar)`: 1.125rem, 1.375rem, 1.5rem, 1.75rem, 1.875rem, 2rem and 2.375rem from Label up to Headline. Headings (h1 to h3) wrap with `balance`, paragraphs with `pretty`.

### Named Rules

**The Western Digits Rule.** Numbers render in Western digits in Arabic too (`ar-SA-u-nu-latn`), and every timer, count and percentage uses tabular figures so nothing jitters while it ticks.

**The Arabic Never Tracks Rule.** Arabic text never takes letter-spacing; `:lang(ar)` forces it to 0, because tracking breaks the joins. Tight or wide tracking is a Latin-only adjustment.

## Layout

The staff frame is a 48px Night Desk Navy bar pinned to the top. The partner frame is a 56px White Sheet bar with a hairline under it. A 56px presenter bar, hidden until Shift+D, docks at the bottom on ink and reserves its height through `--presenter-h` while open. Screens subtract both bars from the viewport, so panes scroll inside themselves and the page never does.

- **L2 console (1440px):** three fixed columns: the queue at 19rem, the case in the middle (fluid, its content capped at 56rem with 24px sides and 20px top), and the decision rail at 20rem. Panes are White Sheet with hairline dividers on their logical inline edges; the middle column sits on Cool Paper with 16px between cards.
- **Incidents and scorecard:** a centred column (88rem for incidents, 80rem for the scorecard) with 24px sides, 20 to 24px between blocks.
- **Partner portal:** a calmer, wider-margined column (72rem, 32px sides, 28px top, 48px bottom) and, at 1024px and up, a main column beside a 24rem or 26rem side column.
- **Customer chat (390px):** a single column capped at 28rem, 12px sides, 12px between messages, 44px touch targets in the composer and header. From 768px the column gains hairline borders on both sides.

Spacing follows Tailwind's 4px step. The working rhythm is 4, 6, 8, 10 and 12px inside components, 16 and 20px inside cards and panes, and 24 to 32px between page regions. Breakpoints are Tailwind's defaults; only `md` (768px), `lg` (1024px) and `xl` (1280px) are used, and the console itself is designed for 1440px rather than reflowed.

### Named Rules

**The Logical Sides Only Rule.** Layout uses start and end, never left and right: `ms-`, `pe-`, `start-`, `text-start`, `border-s`. An ESLint rule fails the build on physical side classes. Icons that point (back arrows, send, MCP direction, the relay mark) flip with the reading direction. Machine text (IDs, logs, traces, phone numbers, key hints) stays left-to-right inside Arabic.

## Elevation & Depth

Flat and bordered by default. Depth comes from tonal layering (White Sheet on Cool Paper, Recessed Paper for wells) and from 1px hairlines; shadow is a whisper on top, never the structure. Floating layers are the only things that lift.

### Shadow Vocabulary

- **Whisper** (`shadow-e1`: `0 1px 2px oklch(0.22 0.03 256 / 0.06), 0 1px 3px oklch(0.22 0.03 256 / 0.04)`): resting cards, tables, primary and secondary buttons, text fields, the assistant's chat bubble and the switch thumb. Always paired with a border.
- **Float** (`shadow-e2`: `0 12px 32px -10px oklch(0.22 0.03 256 / 0.22), 0 2px 6px oklch(0.22 0.03 256 / 0.06)`): only for layers that sit above the page: the collapsed presenter pill and the skip link when focused.
- **Accent Ring** (`shadow-ring-accent`: `0 0 0 3px oklch(0.48 0.09 200 / 0.18)`): a focus state on chat and portal text fields and the active code slot. A signal, not depth.
- **Armed Halo** (`shadow-armed`: `0 0 0 4px oklch(0.48 0.09 200 / 0.28)`): the Approve button after a first press of A, until the second press or a 4s timeout. A signal, not depth, and deliberately wider and softer than the 2px focus outline.

### Named Rules

**The Flat and Bordered Rule.** Every card and pane has a 1px border. Shadows never replace a border, and nothing lifts on hover; colour is enough.

**The Signal Is Not Depth Rule.** The accent ring and the armed halo are states. They never appear at rest and are never used to make something look raised.

## Shapes

Gently squared. Radii are small and step with the size of the thing: 4px (`sm`) for chips, the AI tag, relay hops, key hints and skeletons; 6px (`md`) for buttons, fields, queue rows and inset panels; 8px (`lg`) for cards, tables and the state-panel icon tile; 14px (`xl`) only for chat bubbles, which cut one corner back to 4px on the speaker's side (the start corner for the assistant, the end corner for the customer). Fully round shapes are reserved for avatars, status dots, the switch, the confidence bar and the chat composer.

Borders are 1px everywhere. Empty states use a dashed Firm Line border. A quoted customer statement or timeline note may carry a 2px rule on its start edge, but only on unrounded text, never on a box.

### Named Rules

**The No Side Bars on Rounded Boxes Rule.** A rounded container never gets a coloured bar down one side. Selection is a tint plus a full border (Relay Teal Wash fill with a Relay Teal Edge border), as on the selected queue row.

## Components

Precise and quiet: state over decoration. Components are hand-built on Tailwind with no component kit, so density and RTL behaviour are under direct control.

### Buttons

- **Shape:** gently squared (6px), medium weight (500), icons at 16px with a 6px gap. Medium is 32px tall with 12px sides; small is 28px with 10px sides; large is 40px with 16px sides; icon buttons are 32px square with an invisible 40px hit area.
- **Primary:** Relay Teal fill, white text, whisper shadow. It is the one action that sends something out (Approve and send, the chat send button), so there is at most one per view.
- **Secondary (default):** White Sheet with a Firm Line border and whisper shadow; hover deepens the border to Subtle Text and fills Recessed Paper.
- **Ghost:** Muted Text, no fill; hover fills Recessed Paper and darkens the text.
- **Danger:** White Sheet with a Breach Red Edge border and Breach Red Text; hover fills Breach Red Wash. It is outlined, never solid, so it stays quieter than the primary.
- **Ink:** for the navy shell: Night Desk Raised fill, Night Desk Text, hover to Seam.
- **Hover / Focus / Press:** colour transitions run 150ms on the shared ease-out. Every button presses to `scale(0.96)`; that press is the one motion allowed on a user action. Focus is the global 2px Relay Teal outline at a 2px offset (light text colour on ink). Disabled is 50% opacity.
- **Armed Approve:** after a first press of A, the Approve button gains the Armed Halo, its key hint turns white, and a live line under it reads "Press A again to approve and send".

### Chips

- **Style:** 20px tall (24px for the medium size), 4px radius, 1px border, Label type, an optional 6px dot. Each tone is the wash fill, the edge border and the text colour of one hue: neutral, Soob (teal), aggregator (violet), danger, warning, success and ink.
- **Owner Chip:** always dotted. Soob in teal, the named aggregator in violet, "Owner unknown" in amber. It is how ownership is shown everywhere: queue rows, the verdict card, incident lists.
- **Status:** stage chips (Fixed in green, Rejected in red, others neutral) and the ink incident chip (layers icon plus the customer count).

### Cards / Containers

- **Corner Style:** 8px.
- **Background:** White Sheet on a Cool Paper page; inset panels inside a card or rail are Recessed Paper at 6px with 12px padding.
- **Shadow Strategy:** whisper (`shadow-e1`) only; see Elevation & Depth.
- **Border:** 1px Hairline. A verdict whose owner is unknown swaps to the Caution Amber Edge.
- **Internal Padding:** 20px for console cards; card headers that hold a toolbar use 12px by 20px with a hairline under them. Tables pad cells 12px with 20px at the logical start and end, and headers are Recessed Paper with Label type.

### Inputs / Fields

- **Style:** White Sheet, 1px Field Edge border (3:1 on white), 6px radius, 6px by 10px padding, Body type, whisper shadow, a Relay Teal caret. Chat fields are 44px tall; the chat composer is fully round.
- **Focus:** the border turns Relay Teal. Console rail fields rely on the global 2px outline; portal and chat fields add the Accent Ring.
- **Error / Disabled:** the border turns Breach Red, with a Breach Red Text message under the field and `role="alert"`. The disabled chat composer fills Recessed Paper.

### Navigation

- **Staff header:** 48px Night Desk Navy. The CaseRelay mark in Relay Teal Edge, then text tabs in Body Small (500) and Night Desk Muted; hover brightens to Night Desk Text. The current tab turns Night Desk Text with a 2px Relay Teal Edge underline inset 12px from each side. The Review tab carries a round tabular count on Night Desk Raised. The language toggle and the reviewer's initials sit at the logical end.
- **Partner header:** 56px White Sheet with a hairline under it, the aggregator's violet monogram tile (32px, 8px radius) and name, and tabs whose current state is Partner Violet Text with a violet underline. "Powered by CaseRelay" sits quietly in Subtle Text.
- **Presenter bar:** demo-only, on ink at the bottom so it reads as "not the product". Hidden until Shift+D, with nothing left on screen when closed.
- **Language toggle:** always visible in every frame, a 32px ghost link with the languages icon.

### AI Tag and Confidence Meter (signature)

The AI tag is a 20px split label with a 4px radius on White Sheet: a 10% tint of its own colour behind "AI", then the confidence percentage in tabular figures. Its border and text follow the confidence band: teal at 80% and over, amber from 60%, red below 60%. The confidence meter is an 80px, 6px-tall round track in Hairline with a fill in the same band colour, the percentage in semibold tabular figures, and the words "Low confidence" added below 60%. A confidence below 1 never rounds up to 100%; it caps at 99%.

### Queue Row (signature)

A 6px-radius row with 10px by 12px padding and a transparent 1px border: a Body (500) title with the SLA timer at the logical end, then a line of chips (case ID in Mono or the ink incident chip, the owner chip, the AI tag, a low-confidence chip). Hover fills Recessed Paper. Selected fills Relay Teal Wash with a full Relay Teal Edge border; when the list has keyboard focus, the selected row also takes the 2px focus outline. Selection changes instantly, with no fade, because J/K drives it hundreds of times a day.

### SLA Timer, Human Stamp and Masked Text

- **SLA Timer:** Body Small tabular text with an optional 14px timer icon. Muted while there is time, Caution Amber Text when at risk, Breach Red Text when critical, semibold red once breached. When the fix lands it reads "Stopped after 18m" in green (red if late).
- **Human Stamp:** a 20px round initials disc in Recessed Paper with a Hairline ring, the person's name in Ink Text (500) and a tabular clock time. Every human action shows one.
- **Masked Text:** personal data shows as first letter plus dots ("H••• Y.", "+966 5• ••• ••31") with a slightly widened tracking and a 24px ghost eye button (36px hit area) to reveal it, which is logged.

### Relay Track (signature)

The case's position on its way from the customer to the owner: four 20px Label Strong hops (L0, L1, L2, Owner) joined by 16px hairlines. Done hops are Relay Teal Wash with teal text, the current hop is solid Relay Teal with white text, and hops still to come are outlined in Firm Line with Subtle Text. Connectors up to the current hop turn teal. In Arabic the track runs right to left.

### Chat

Assistant bubbles are White Sheet with a Hairline border and whisper shadow; customer bubbles are solid Relay Teal with white text. Both use Body Large, a 14px radius with the speaker-side corner cut to 4px, and 10px by 14px padding. Quick replies are 44px round pills in Relay Teal Wash. The send button is a 44px Relay Teal circle whose arrow flips in Arabic.

### Kbd, Switch, Skeleton and State Panel

- **Kbd:** an 18px Plex Mono key hint with a 4px radius, a 25% current-colour border and 80% opacity. Always left-to-right.
- **Switch:** 36 by 20px, fully round. Off is Recessed Paper with a Field Edge border; on is solid Relay Teal (or Partner Violet for an aggregator's agent). The white thumb slides 150ms and mirrors in Arabic.
- **Skeleton:** Hairline blocks at 4px radius that pulse gently, and hold still under reduced motion.
- **State Panel:** the shared empty, error and not-found state: a 40px icon tile (Recessed Paper, or Breach Red Wash for errors) at 8px radius, a Heading title, a Body line in Muted Text and an optional retry button, centred with 48px above and below.

### Change Marks (motion)

All motion uses one curve, `cubic-bezier(0.23, 1, 0.32, 1)`, and appears only when the system changes something under a watching eye. Nothing animates on arrival, on reload, or when moving between cases with J/K.

- **Verdict arrives:** when L1 finishes, the verdict card rises 6px and fades in over 260ms; the evidence follows 60ms later with a 4px rise.
- **Step completes:** each L1 investigation step's check scales up from 0.6 over 180ms as it finishes.
- **Customers grouped:** the customer-count chip flashes Relay Teal Wash (background and a 3px glow, colour only) for 900ms when grouping adds customers. The 900ms is deliberate: it is there to catch an eye that was elsewhere.
- **Clock stops:** the SLA timer flashes Resolved Green Wash once when the fix lands.
- **Message arrives:** chat bubbles that arrive after the thread is on screen rise 8px; history on load is still.
- **Reduced motion:** entrances and ticks keep their fade and lose their movement; everything else is zeroed.

### Named Rules

**The Motion Marks a Change Someone Is Watching Rule.** An element animates only when its value changed while the viewer stayed on the same case or incident (`useChangedWhileWatching`). Keyboard actions, navigation, hover and data being read never animate. The only exceptions are the 0.96 press, the switch thumb and loading indicators that end.

**The AI Is Always Labelled Rule.** Every piece of AI output carries the AI tag, and every AI judgment (an owner verdict, a grouping, an order match, an agent's fix) shows its confidence beside it. Procedural AI messages that claim nothing carry the tag alone.

**The Masked by Default Rule.** In staff views, customer names, phone numbers, emails and long numbers inside free text are masked until a reviewer reveals them, and the reveal is logged.

## Do's and Don'ts

### Do:

- **Do** keep working surfaces neutral: White Sheet (oklch(1 0 0)) cards on Cool Paper (oklch(0.972 0.004 250)), bordered in Hairline (oklch(0.912 0.006 250)).
- **Do** show ownership with the Owner Chip: teal for Soob, violet for the aggregator, amber for unknown.
- **Do** show selection as a Relay Teal Wash fill with a full Relay Teal Edge border.
- **Do** put the AI tag on every AI output, with its confidence on every AI judgment, and show low confidence in red rather than hiding it.
- **Do** use logical utilities (`ms-`, `pe-`, `start-`, `text-start`, `border-s`) and flip directional icons with `rtl:-scale-x-100`.
- **Do** use tabular figures for every timer, count and percentage, and Western digits in Arabic.
- **Do** keep controls at 32px with a 40px hit area in the console, and 44px targets in the chat.
- **Do** give text fields the Field Edge border (oklch(0.62 0.012 250)) so they reach 3:1 on white.
- **Do** use the light ink foreground for focus on anything marked `data-surface="ink"`.
- **Do** gate any new motion through `useChangedWhileWatching` and the shared ease-out curve.

### Don't:

- **Don't** use teal or violet as decoration; each one means an owner.
- **Don't** put a coloured bar down one side of a rounded box.
- **Don't** use physical left/right classes; the lint rule fails the build.
- **Don't** add letter-spacing to Arabic text.
- **Don't** replace borders with shadows, or lift cards and rows on hover.
- **Don't** use `shadow-e2` on anything that sits in the page; it is for floating layers only.
- **Don't** animate keyboard actions, queue selection, route changes, counting numbers or table rows.
- **Don't** show unmasked personal data in a staff view by default.
- **Don't** hard-code a hue in a component; add or reuse a token in `globals.css`.
- **Don't** round an uncertain AI confidence up to 100%; anything below 1 caps at 99%.
