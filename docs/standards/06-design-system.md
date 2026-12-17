---
id: JITM-06
title: Design system
status: active
version: 2.0.0
owner: Kevin
last_reviewed: 2026-12-13
applies_to: [ui, styles, components, icons, themes, app, public-pages, staff]
supersedes: [docs/design/DESIGN_GUIDELINES.md]
sources:
  - docs/design/NATIVE-NAVIGATION.md
  - docs/design/UX_AUDIT_2026-11-08.md
  - docs/design/jump-in-the-mix-designs/README.txt
  - docs/design/jump-in-the-mix-designs/tokens.css
  - docs/design/jump-in-the-mix-designs/screens/ThemeTokens.html
  - docs/design/DESIGN_GUIDELINES.md
  - docs/design/DESIGN_CONSISTENCY_2026-09-23.md
  - docs/UI_UX_WORKFLOW_AND_ICON_IMPLEMENTATION_2026-09-22.md
  - docs/UI_UX_DEEP_GAP_AUDIT_2026-09-23.md
  - docs/APPEARANCE_INVITATIONS_RELEASE_2026-09-27.md
  - docs/audit-2026-09-24/design-a11y-responsive.md
  - docs/beta-audit-2026-09-26/lanes/08-design-a11y-copy.md
  - docs/standards-audit-2026-09-28/OWNER_DECISIONS.md
  - src/styles/design-tokens.css
  - src/styles/index.css
  - src/components/AppIcon.tsx
  - src/components/Appearance.tsx
related_skills: [jitm-ui-change, jitm-review, jitm-audit]
related_workflows: [WF-02, WF-05, WF-07]
---

# JITM-06 — Design system

> The visual language of Jump in the Mix: what the design export governs, and the tokens, color, type, shape, icons, themes, shared components and stylesheet order that build every screen.

## 1. Purpose and scope

This standard applies to every screen: the signed-in app, public pages, sign-in and onboarding, and staff screens. It says how things look and which shared pieces build them.

Neighboring topics have their own homes:
- Brand meaning (name, logo, violet as the brand color, the speech-bubble motif): JITM-03 §2.
- Words on screen: JITM-04 §2 and JITM-05 §2.
- Page structure, breakpoints, navigation layout and density: JITM-07.
- Behavior of popups, disclosures, forms and confirmations: JITM-08.
- Minimum text size, contrast, targets and focus: JITM-10.

## 2. Rules

### Design authority

**2.1** The [design export](../design/jump-in-the-mix-designs/index.html) governs visual composition wherever the standards are silent: hierarchy, proportions, spacing, type roles, surfaces and component anatomy. Before changing a page, open its screens in light and dark at every device size they exist in. [OWNER 2026-09-28 D3] [OWNER 2026-09-28 D4] [SOURCE docs/design/DESIGN_GUIDELINES.md:3]

**2.2** Journey is the exception. The export's stage-circle Journey screens and their dark versions are history. Journey follows the account's Mix and Beat graph (JITM-07 §2.19, JITM-09 §2) and still uses the export's tokens, type and components. [OWNER 2026-09-28 D4]

**2.3** The export is reference material. Agents MUST NOT edit or regenerate its HTML, tokens or canvas files. A deliberate difference from it is recorded here, as a rule or in §6. [SOURCE docs/design/DESIGN_GUIDELINES.md:3]

**2.4** Mockup content is sample data. Fixed widths (390, 834, 1194, 1920), names, counts, dates and messages MUST NOT become product requirements or data. Real records, the real logo and current behavior come first. A mockup control with no matching product behavior needs Kevin's decision, not a look-alike control. [SOURCE docs/design/jump-in-the-mix-designs/README.txt:14-16] [SOURCE docs/design/DESIGN_GUIDELINES.md:38]

**2.5** Accessibility wins over the export. Where the export falls below JITM-10, the shipped accessible treatment is the standard, and agents MUST NOT restore the export value:
- input outlines use `--field-border`, not `--border` (JITM-10 §2.5);
- the focus ring follows JITM-10 §2.10, not the export's 2px ring;
- the active phone tab keeps its non-color cue (JITM-10 §2.7);
- targets meet JITM-10 §2.1;
- unrelated Journey connections use a 3:1 stroke, not faint opacity (JITM-10 §2.5).

[SHIPPED 9439fd6 src/styles/design-tokens.css:11] [SHIPPED 9439fd6 src/styles/base.css:67] [SHIPPED 9439fd6 src/styles/design-workspaces.css:137-140] [SHIPPED 9439fd6 src/components/WorkflowJourney.module.css:196-197]

**2.6** A page with no mockup uses the same tokens, type and components, and one of the archetypes in JITM-07 §2.10. Build the real structure (panes, editors, context), not a theme over old markup. [SOURCE docs/design/DESIGN_GUIDELINES.md:38,40] [SOURCE docs/design/DESIGN_GAP_ANALYSIS_2026-09-19.md:124]

**2.33** Where shipped visuals differ from the export with no recorded reason, the export is the reference. Before changing a disputed value, compare it in context, in both themes and at every size that has a mockup. A shipped difference becomes the standard only when a design or usability reason is recorded (here, in §6 or in a dated record), never merely because it reached production. Later approved decisions stay: the dynamic Journey graph (§2.2) and the accessibility treatments (§2.5). [OWNER 2026-09-28 D24]

### Tokens and color

**2.7** Colors MUST come from the semantic tokens in `src/styles/design-tokens.css` (§3). Stylesheets, CSS modules and components MUST NOT add hex, `rgb()` or system-color literals, or styles that work in one theme only. A new color is a new token with a value for each theme. Email HTML, which cannot use CSS variables, is outside this rule. [SOURCE docs/design/DESIGN_GUIDELINES.md:13] [SHIPPED 9439fd6 src/styles/design-tokens.css:4-153]

**2.8** The export's 25 light and 18 dark token values are reproduced exactly. Changing one needs Kevin's decision through WF-08. The shipped extensions in §3 are part of the palette. `--neutral-wash` is one of them: the quiet selection fill of the signed-in app. [OWNER 2026-12-13 D132] [SOURCE docs/beta-audit-2026-09-26/lanes/08-design-a11y-copy.md:242] [SHIPPED 9439fd6 src/styles/design-tokens.css:4-31]

**2.9** The four surfaces stay distinct: `--page` (canvas), `--surface` (rail, fields, search, drafts, group bands), `--raised` (sheets, popups, buttons) and `--selected` (the selected segment). [SOURCE docs/design/jump-in-the-mix-designs/screens/ThemeTokens.html:21 (surface swatches)] [SOURCE docs/design/DESIGN_GUIDELINES.md:15]

**2.10** Each violet token has one role:
- `--violet`: the fill of the main action (`.button.primary`) with `--on-violet` text, identical in both themes;
- `--violet-text`: violet text and icons;
- `--violet-mark`: marks (focus ring, active icons, dots, timeline points);
- `--violet-wash`: quiet selection and the owner's drafts;
- `--violet-ink`: text on `--violet-wash`.

Inside the signed-in app, sign-in, setup and the account check, violet is the main action's alone: those shells set the four other violet roles to ink and to `--neutral-wash`, so icons, badges, tabs, selection, notes and Quick Add are neutral, and a screen shows at most one violet fill (§2.37). A text link (`.text-link`, `.inline-action`) keeps the violet text color, `--link`, because JITM-10 §2.8 needs it to differ from the words around it; a link that stands alone with a chevron is neutral. Public pages and the messages of the app itself (JITM-03 §2.13) keep all five roles. The focus ring keeps its own color, `--focus`. [OWNER 2026-12-13 D132]

Which fills may carry white text: JITM-10 §2.6. [SOURCE docs/design/DESIGN_GUIDELINES.md:15] [SHIPPED 9439fd6 src/styles/design-system.css:14-16]

**2.11** Status colors describe status, never who is speaking. `--late` marks overdue and error states. Notices use the success, warning and danger triples (background, ink, border). Color always comes with a word or an icon (JITM-10 §2.7). [SOURCE docs/design/DESIGN_GUIDELINES.md:39] [SHIPPED 9439fd6 src/styles/design-system.css:55-59]

**2.12** Hairline separators use `--line`. `--border` and `--field-border` outline controls, and `--track` draws rhythm and timeline lines. [SOURCE docs/design/DESIGN_CONSISTENCY_2026-09-23.md:22] [SHIPPED 9439fd6 src/styles/design-system.css:9,12] [SHIPPED 9439fd6 src/styles/design-workspaces.css:268] [SHIPPED 9439fd6 src/styles/design-details.css:82]

### Typography

**2.13** Instrument Sans (`--font-ui`) sets all interface text. Newsreader (`--font-voice`) sets a person's own words: message drafts and previews, notes, Quick Add capture, Beat wording and support message bodies. Names, labels, rows, directory entries, system events and interface placeholders stay in Instrument Sans. The same personal message wording MUST use its voice register in public examples, editors and previews. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:27] The homepage's own-voice heading is the one display use of Newsreader, as in the export. [SOURCE docs/design/DESIGN_GUIDELINES.md:14,30,39] [SHIPPED 9439fd6 src/styles/design-system.css:3-5,65,140] [SHIPPED 9439fd6 src/styles/design-public.css:41]

**2.14** Both families are self-hosted from `src/app/fonts` through `next/font/local`, with their OFL licenses. Only Instrument Sans 400, 500, 600 and 700 and Newsreader 400 exist. Styles MUST NOT use other weights, bold or italic Newsreader, or fonts from a CDN. [SHIPPED 9439fd6 src/app/layout.tsx:15-21] [SOURCE docs/design/DESIGN_CONSISTENCY_2026-09-23.md:9]

**2.15** Weights follow roles: 700 for page, pane and popup titles; 600 for names, labels, buttons and section labels; 500 for quieter navigation and rows; 400 for body text and all Newsreader text. [SOURCE docs/design/jump-in-the-mix-designs/screens/Main.html:21 (Today title, rows and group headers)] [SHIPPED 9439fd6 src/styles/popups.css:6-9]

**2.16** Sizes follow the export's type roles in §3. Voice text grows with its pane, from the 15px list preview to the 22px desktop draft. Case is owned by JITM-05 §2.13: CSS MUST NOT apply `text-transform: uppercase` to UI text to override it. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:26] Minimum sizes are in JITM-10 §2.2. [SOURCE docs/design/jump-in-the-mix-designs/screens/DesktopToday.html:21 (list previews and draft)] [SHIPPED 9439fd6 src/styles/design-workspaces.css:232-233]

**2.17** The wordmark is the name in Instrument Sans 700 with slight negative tracking, sized as in the export: 15px in the rail, 18px in the desktop public header, 17px in the phone public header and 16px in the footer. The mark beside it is 30px in the rail and 32px on public pages. The logo itself is JITM-03 §2. [SOURCE docs/design/jump-in-the-mix-designs/screens/DesktopToday.html:21 (rail wordmark)] [SOURCE docs/design/jump-in-the-mix-designs/screens/Landing.html:21 (header and footer wordmarks)] [SOURCE docs/design/jump-in-the-mix-designs/screens/LandingPhone.html:21 (header wordmark)] [SHIPPED 9439fd6 src/styles/design-workspaces.css:5-6] [SHIPPED 9439fd6 src/styles/design-public.css:6]

### Shape and elevation

**2.18** Radii come from tokens: 12px controls (`--radius-control`), 24px sheets (`--radius-sheet`), 20px conversation bubbles (`--radius-bubble`) and 16px cards (`--radius`). Pills and avatars are fully round. [SHIPPED 9439fd6 src/styles/design-tokens.css:34-36,69] [SOURCE docs/design/DESIGN_GUIDELINES.md:16]

**2.19** Rows, lists, panes and cards are flat and separated by `--line` hairlines. Shadows belong to overlays (sheets, popups, dialogs, confirmations, fixed panels) and to the small raised cue on an active rail item or selected segment. Modal backdrops use `--scrim` with a 3px blur. `--shadow-sheet` is the sheet elevation. [SOURCE docs/design/DESIGN_GUIDELINES.md:16] [SHIPPED 9439fd6 src/styles/popups.css:4] [SHIPPED 9439fd6 src/styles/design-workspaces.css:10,247]

**2.20** Speech bubbles are built from the shared `.speech-bubble` classes: `--radius-bubble` corners and a tail drawn from the bubble's `--bubble-fill`. A new bubble reuses those classes instead of drawing its own tail. A field written inside a bubble, such as the Today draft, is transparent, so the bubble reads as one surface. What is a bubble, where tails point and the fill rule are JITM-03 §2. [SOURCE docs/design/DESIGN_GUIDELINES.md:25] [SHIPPED 9439fd6 src/styles/design-system.css:60-63] [SHIPPED 9439fd6 src/styles/conversation.css:7-37]

### Icons

**2.21** Icons MUST come from `AppIcon`: inline Lucide geometry on a 24-unit grid, stroke 1.75, hidden from assistive technology. Do not add an icon package, draw a UI icon as raw SVG, or use text glyphs (›, →, ⋯, +/−) as icons. Add a missing glyph to `AppIcon` instead. [SHIPPED 9439fd6 src/components/AppIcon.tsx:3-5,83-85] [SOURCE docs/UI_UX_WORKFLOW_AND_ICON_IMPLEMENTATION_2026-09-22.md:17,20]

**2.22** Every icon MUST have explicit dimensions, from a CSS rule for its context or from `width` and `height`. Icons inside buttons default to 18px. The export's sizes by role: 24px tab icons, 22px header actions, 20px rail, list and tool rows, 18px in buttons, 16px chevrons. Check icon size in screenshots; overflow scans miss an icon that grows. [SOURCE docs/design/DESIGN_GUIDELINES.md:17] [SHIPPED 9439fd6 src/styles/phone-icons.css:4] [SOURCE docs/design/jump-in-the-mix-designs/screens/Main.html:21 (tab bar and header icons)]

**2.23** Destination icons are fixed: Today a house, Contacts people, Mixes the shuffle, Journey the route, Calendar a calendar, More an ellipsis, plus Settings, Help and My account. The person-plus icon means only "add a contact". A row that leads to a destination uses that destination's icon. [OWNER 2026-09-22 docs/UI_UX_WORKFLOW_AND_ICON_IMPLEMENTATION_2026-09-22.md:7,10] [SHIPPED 9439fd6 src/components/Nav.tsx:10-21] [SOURCE docs/design/DESIGN_GUIDELINES.md:53]

**2.24** On phones, primary actions keep a visible label beside their icon. Only secondary row actions may be icon-only, and they need an accessible name (JITM-10 §2.14). [SOURCE docs/UI_UX_WORKFLOW_AND_ICON_AUDIT_2026-09-22.md:155]

### Themes

**2.25** Every screen supports System, Light and Dark. Light is the `:root` default. Dark applies through `@media (prefers-color-scheme: dark)` on `:root:not([data-theme="light"])` and through `:root[data-theme="dark"]`. The two dark blocks MUST stay identical, and a token that differs by theme is declared in both. [SHIPPED 9439fd6 src/styles/design-tokens.css:4,75-76,116] [SOURCE docs/design/jump-in-the-mix-designs/tokens.css:1]

**2.26** The appearance choice stays in the browser. It is stored under `jitm-appearance`, applied before first paint by the root layout's inline script with the request's CSP nonce, and synced across tabs by `AppearanceSync`. There is no account-level theme. When storage is blocked, the choice applies to the current visit and the control says so. [OWNER 2026-09-28 D12] [SHIPPED 9439fd6 src/app/layout.tsx:46-48] [SHIPPED 9439fd6 src/components/Appearance.tsx:8,13-26,71,89]

**2.27** The control is the sun and moon switch in `AppearanceControl`: a switch named "Dark mode" that follows the device until the person chooses, with "Match my device" to return to System. Its compact form sits in the rail, on More and in the public header. Do not bring back a three-option menu. [OWNER 2026-09-27 docs/APPEARANCE_INVITATIONS_RELEASE_2026-09-27.md:3,15-19] [SHIPPED 9439fd6 src/components/Appearance.tsx:81,88] [SHIPPED 9439fd6 src/components/AppShell.tsx:55] [SHIPPED 9439fd6 src/components/PublicHeader.tsx:28]

### Components

**2.28** Pages MUST reuse the shared roles in §3 rather than create page-local variants: the public header, H1 scale for the chosen archetype, table of contents, auth/system card, inline field error, save bar, empty state, field chips and skip-link pattern. Inline lists MUST align their items on a common text baseline, and sibling option cards MUST share alignment and sizing. Extend the shared owner, not a copied page. Where the shared component is still missing, use the rule and record its owning task in §6; do not claim an unbuilt component exists. New shared patterns enter §3 through WF-08. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:19] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:30] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:34]

### CSS architecture

**2.29** `src/app/layout.tsx` imports one stack, `src/styles/index.css`, and its order is part of the design:
1. the legacy partials and `mobile-clarity.css`;
2. the design layer: `design-tokens`, `design-system`, `design-workspaces`, `design-public`, `contacts-workspace`, `design-details`;
3. feature layers such as `mix-library`, `mega-mixes` and `phone-icons`;
4. the consistency layers `disclosures` and `popups`, after every feature layer.

[SHIPPED 9439fd6 src/styles/index.css:1-37] [SOURCE docs/design/DESIGN_CONSISTENCY_2026-09-23.md:7,34]

**2.30** New styles go where they belong:
- tokens only in `design-tokens.css`;
- shared controls and patterns in the design-layer file that owns them;
- styles for one component in a CSS module beside it, such as `WorkflowJourney.module.css`;
- no new legacy partials, page-specific colors or static inline `style` values (data-driven geometry is fine).

[SHIPPED 9439fd6 src/components/WorkflowJourney.module.css:1] [PROPOSED]

**2.31** Each component has one clear style owner. Fix the owning rule instead of stacking a later, more specific override. Shared defaults use zero-specificity `:where()` selectors so deliberate page rules still apply. [SOURCE docs/design/CONTACTS_FORENSIC_AUDIT_2026-09-19.md:74] [SHIPPED 9439fd6 src/styles/disclosures.css:9-10] [SHIPPED 9439fd6 src/styles/phone-icons.css:1-4]

**2.32** Spacing, type and corners each have one scale in `design-tokens.css`. Spacing is `--space-1` to `--space-8` (4, 8, 12, 16, 24, 32, 48 and 64px, with `--space-half` at 2px); type is the nine sizes of §3; the phone page gutter is `--page-gutter` (16px). Text sizes in the product MUST come from the type scale, and gaps SHOULD come from the spacing scale: a size between two steps is a mistake, not a new step. Public display headings keep their fluid sizes (§2.35). [OWNER 2026-12-13 D132] There is no z-index scale in the design layer yet; reuse the values in `base.css`. Do not add a new scale without WF-08. The motion scale is §2.39, added through WF-08 (D130). [SHIPPED 9439fd6 src/styles/base.css:24-42] [PROPOSED]

### Audit-derived visual patterns

**2.34** Reading text SHOULD target 65ch and MUST stay at or below 75ch: prose, lists of sentences, helper text and message boxes included. Constrain the reading block inside its wider workspace; the page cap is not a prose measure. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:21] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:107]

**2.35** Display type SHOULD use tracking no tighter than -0.03em and a line-height of at least 1.05 unless the matching design export deliberately specifies otherwise (§2.1, §2.33). Headings SHOULD use balanced wrapping and MUST NOT split a hyphenated word across lines. Display size MUST be capped with its column and change continuously across breakpoints; a wider viewport alone must not enlarge text in a column that has stopped growing. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:28] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:29] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:108]

**2.36** Hover styling MUST be inside `(hover: hover) and (pointer: fine)`. Touch/coarse-pointer layouts MUST hide keyboard-shortcut badges and replace desktop-only instructions with instructions the current input can use; do not infer input capability from viewport width alone. Keyboard focus styling stays independently available. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:32] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:66] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:86]

**2.37** Each view or independent task region MUST have at most one filled primary action. Tests and secondary actions use the secondary treatment. A primary create action MUST have a visible text label at every size. View-switch segments MUST look distinct from action buttons; at 320px their labels and actions MUST fit without collision, using wrapping or an accessible secondary-action menu while retaining the primary action. FAQ question triggers SHOULD be at least 16px and no smaller than their answers. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:67] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:58] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:95] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:44]

**2.38** Auth and system cards MUST share the logo/header anatomy and one leading action alignment. Action-to-helper spacing SHOULD be 12–16px. On phones the card SHOULD use the available width without a second nested card margin, while keeping safe-area padding. Geometry and width come from the archetype kit (JITM-07 §2.32), and state-aware headings/recovery from JITM-08 §2.39. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:47] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:48]


### Motion

**2.39** Motion uses these tokens, defined once in `src/styles/design-tokens.css` because motion has no theme:
- a drag follows the finger 1:1, with no duration or easing;
- `--motion-settle: 220ms` settles a committed gesture, and times the page transition that continues it; settles stay within 200–250ms;
- `--motion-cancel: 180ms` springs a cancelled gesture back;
- `--ease-settle: cubic-bezier(0.32, 0.72, 0, 1)` eases both; a script-driven settle MAY use a critically damped spring of the same duration instead.

Animate `transform` and `opacity`, never `transition: all`. Script reads the tokens from CSS instead of repeating the numbers. Reduced motion keeps the existing `.01ms` rule and makes every settle instant (JITM-10 §2.13, JITM-10 §2.26). The legacy `--motion-fast` in `base.css` stays legacy; new motion uses these tokens. [OWNER 2026-11-08 D130] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:123] [SHIPPED b9bfd1d6 src/styles/base.css:42,73-76]

## 3. Canonical implementations

**Tokens** (`src/styles/design-tokens.css`; export values in `docs/design/jump-in-the-mix-designs/tokens.css`):

| Group | Tokens | Origin |
|---|---|---|
| Surfaces | `--page`, `--surface`, `--raised`, `--selected` | Export |
| Lines | `--line`, `--border`, `--track`; `--field-border` (inputs, ≥3:1) | Export; shipped |
| Text | `--text`, `--text-2`, `--text-3`, `--on-violet`, `--toast`, `--toast-text` | Export |
| Violet | `--violet`, `--violet-text`, `--violet-mark`, `--violet-ink`, `--violet-wash` | Export |
| Status | `--late`, `--quiet`; `--status-{success,warning,danger}-{bg,ink}`, `--{success,warning,danger}-border` | Export; shipped |
| Waitlist band | `--band`, `--band-text`, `--band-text-2`, `--band-late`, `--band-success` | Shipped |
| Overlays | `--scrim`, `--shadow`, `--shadow-sheet`, `--shadow-sm`, `--shadow-md` | Shipped |
| Shape and type | `--radius-control`, `--radius-sheet`, `--radius-bubble`, `--radius`, `--radius-small`; `--font-ui`, `--font-voice` | Export; `--radius` and `--radius-small` shipped |
| Scales | `--space-half`, `--space-1` … `--space-8`, `--page-gutter`; `--type-caption` … `--type-display` | Shipped (D132) |
| Quiet selection | `--neutral-wash` | Shipped (D132) |
| Legacy aliases | `--ink`, `--muted`, `--brand`, `--on-brand`, `--brand-dark`, `--brand-soft`, `--focus`, `--link`, `--danger` and others | Map onto export tokens; new code prefers the export names, except for `--focus` and `--link`, which hold their color where §2.10 turns the violet roles to ink |

**Type roles from the export** (size/line-height/weight in px):

| Role | Phone | Tablet and desktop |
|---|---|---|
| Page title | 30/36/700 | 26/32/700 (list pane) |
| Detail title | 24/30/700 | 26/32 (Today), 28/34 (editors) |
| Popup and sheet title | 18/24/700 | 18/24/700 |
| Row name / meta / section label | 16/22/600 · 13/18/600 · 13/16/600 | Same; compact rows 15/20/600 |
| Tab label | 11/14/600 (export; shipped 12/500, open: §6) | — |
| Voice (Newsreader 400) | Preview 15/21 · draft 18/28 · Quick Add 19/28 | Draft 22/35 · Quick Add 24/36 |

**The type scale** (D132, row 43) replaces the export's sizes where they differ; the export still gives weights and line heights:

| Token | px | Used for |
|---|---|---|
| `--type-title` | 28 | The page title, the same on every screen |
| `--type-section` | 24 | A person's or a result's heading |
| `--type-heading` | 20 | Section headings |
| `--type-voice` | 18 | The person's own words, sheet titles |
| `--type-body` | 16 | Names, rows, fields, buttons |
| `--type-support` | 14 | Supporting sentences |
| `--type-meta` | 13 | Dates, hints, section labels |
| `--type-caption` | 12 | Tab labels, counts |
| `--type-display` | 32 | Public and wide-screen display |

Sources: `screens/Main.html`, `Review.html`, `QuickAdd.html`, `DesktopToday.html`, `DesktopMixes.html`, `DesktopQuickAdd.html` (line 21 of each).

Shared overlays and disclosures (O2; `src/styles/popups.css`, `src/styles/disclosures.css`): popup supporting text is 14px in `--text-2`; a disclosure summary is 14/600 with a trailing 16px chevron. Their behavior is JITM-08 §2.10 and JITM-08 §2.19.

**Stylesheets** (`src/styles/`): `design-tokens.css` (tokens) · `design-system.css` (controls, fields, notices, bubbles, dialogs, appearance switch, back link) · `design-workspaces.css` (frame, page widths, Today, Calendar, confirmations) · `design-public.css` (public pages) · `contacts-workspace.css` · `design-details.css` (pane refinements, short screens) · `mix-library.css`, `mega-mixes.css` · `phone-icons.css` (icon defaults, phone targets) · `disclosures.css` · `popups.css` · `invitations.css`. CSS modules in `src/components/*.module.css`, such as `WorkflowJourney.module.css`.

**Shared components** (`src/components/`):

| Purpose | Components |
|---|---|
| Frame and navigation | `AppShell`, `Nav` / `AccountNav`, `BackLink`, `ContactsBackLink`, `SettingsRow`, `MixLibraryHeader`, `MixLibraryNav`, `MixLibraryShell`, `TodayNavigation`, `Logo` |
| Overlays | `Sheet`, `ConfirmDialog`, `useConfirmDialog`, `ReviewDialog`, `QuickAdd`, `BrandTermsHelp` |
| Forms | `SaveBar`, `ActionForm`, `FormGuard`, `FormSubmitButton`, `RequiredFieldsNote`, `PasswordInput`, `TimezonePicker`, `WhenPicker`, `CopyField` |
| Feedback | `Notice`, `UrlErrorNotice`, `EmptyState`, `ResultCard`, `ProgressBar`, `PageSkeleton`, `PreparationNotice`, `ViewOnlySupportNotice` |
| Content | `AppIcon`, `AppearanceControl` / `AppearanceSync`, `MergeFieldText`, `MixBeatPreview`, `PortableOutline`, `SchedulePreview` |
| Public | `PublicLanding`, `PublicHeader`, `PublicFooter`, `PublicArticle`, `PublicDocument`, `PublicContents` |

**Reuse contract, verified in main at ef7a02c:**

| Role | Existing implementation and limits |
|---|---|
| Public header | `src/components/PublicHeader.tsx`; public reading shells are `PublicArticle.tsx` and `PublicDocument.tsx`. Header adoption landed in 5bc117b; Pricing coverage still belongs to UXA-14. |
| Table of contents | `src/components/PublicContents.tsx`; reuse it, but its phone collapse/alignment deviations remain open (UXB-01/UXA-15). |
| Save bar | `src/components/SaveBar.tsx` and the `.save-bar` rules in `src/styles/design-system.css`; landed in 338ae42, integrated at ef7a02c. Save/validation stay owned by the containing form. |
| Empty-state card | `src/components/EmptyState.tsx`; one icon, title, bubble hint and next action. |
| Display field chips | `src/components/MergeFieldText.tsx`; editor insertion remains UXA-08, so do not copy raw-key editors. |
| Skip link | Existing `.public-skip-link` pattern in `src/components/PublicLanding.tsx`, `PublicArticle.tsx`, `PublicDocument.tsx` and `AppShell.tsx`; no standalone SkipLink component exists. Verify its target and reachability (E-08). |
| Auth/system card; inline field error | Shared roles required by §2.28, but no reusable component of either role exists at this base; see §6 for owners. `ActionForm` is the failed-save container, not a field-error component. |

An existing file is a reuse starting point, not a certificate that all its states meet the standards. Before copying a neighbouring page, check the [drift baseline](../standards-audit-2026-09-28/DRIFT_BASELINE.md#design-audit-2026-11-08).

Export anatomy to match: flat rows with an inset hairline and a 40px initials avatar; segmented controls on `--surface` with a raised selected segment; 44px round icon buttons and close controls; primary buttons in `--violet`, bordered secondary buttons on `--raised`; 52×32 switches; 44px search fields on `--surface`; Beat tracks on `--track`; merge fields as wash chips inside Newsreader text.

## 4. Do / Don't

- **Do** add a token with light and dark values when no token fits, then use it by name.
- **Do** pair `--late` with words, as Today's "2 days overdue" label does, never a red dot alone.
- **Do** size a new icon with a rule scoped to its container, and check it in a screenshot.
- **Don't** mix a system color into a surface, as the completion card does with `Canvas` (§6).
- **Don't** write `font-weight: 750`. It renders as 700 and hides the real role.
- **Don't** rotate `arrowLeft` to mean "next". Add the glyph to `AppIcon`.
- **Don't** set a contact's name in Newsreader. Names are interface text.
- **Don't** fix a cascade conflict by appending a more specific selector to a later file.

## 5. Verification

- At the JITM-07 §5 widths, measure reading/display type, shared H1/ToC/card alignment, primary/action/view separation and touch hover/hints (§2.28, §2.34–§2.38). Check personal text and UI placeholders separately (§2.13); CSS case follows JITM-05.

- Compare the export tokens with `design-tokens.css`: the 25 light and 18 dark values match, and the two dark blocks are identical (`diff <(sed -n 77,112p src/styles/design-tokens.css) <(sed -n 117,152p src/styles/design-tokens.css)` prints nothing).
- Re-run the drift metrics for color literals, font families and icon sizing in `docs/standards-audit-2026-09-28/`; the counts should not rise.
- Browser suites: `e2e/design-adoption.spec.ts` (appearance switch), `e2e/design-consistency.spec.ts` (disclosures, confirmations), `e2e/a2-css-checks.spec.ts` (row sizes, waitlist band in both themes). The pixel baseline in `e2e/visual-fitment.spec.ts` covers legacy CSS only.
- Screenshots in light and dark against the export screens, following JITM-12 §2, inspected by eye.

## 6. Open decisions and known deviations

### Design audit 2026-11-08

Keep the white page token and single violet (§2.8), and flat cards (§2.19). Keep §2.13's own-wording uses and approved homepage display exception; E-12 does not authorize stripping them. Missing shared roles: auth/system card — UXB-02 job_56ed53bc1495 after UXA-15 job_2650d19a1f23; inline field error — UXA-16 job_30ad2b5af772. No implementation path is claimed for either. PublicContents exists but phone collapse/alignment is still UXB-01/UXA-15; display field chips exist but insertion/editing is UXA-08 job_738b06153234.

Open or partially resolved finding IDs and owners (details and landed evidence: [DRIFT_BASELINE](../standards-audit-2026-09-28/DRIFT_BASELINE.md#design-audit-2026-11-08)):

- E-04, E-13, E-14, M-08, E-06, V-07 — UXB-01 (job_fe7761baec35).
- E-12 — UXB-04 (job_a5a8516f1138).
- E-15, M-10, M-11 — UXA-15 (job_2650d19a1f23).
- E-17, A-13 — UXB-03 (job_a2a12aba8e5a).
- E-19, M-07 — UXB-02 (job_56ed53bc1495).
- A-05, A-22 — UXB-05 (job_c4544b060350).
- A-08 — UXA-07 (job_26e9425c8e09).
- A-23 — UXB-06 (job_9ca5b9672d9a).
- T-03, P-07 — UXB-07 (job_ca566cea09be).
- V-08 — UXA-06 (job_e5a211855a70).

Under §2.33 (D24), each unexplained difference below defaults to the export value, after an in-context comparison; a recorded reason can make the shipped value the standard instead.

- **`--accent`** has no dark value and no users (`src/styles/design-tokens.css:49`). Remove it or define it?
- **Export colors without tokens:** Beat dots (`#9A99AE`, `#B4B3C4`), the toast Undo (`#CFC9FF`), the selected track (`#CFCBFA`) and the landing's muted headline (`#8988A0`) (`screens/Main.html:21`, `TodaySent.html:21`, `Landing.html:21`). Tokenize them when those parts are built?
- **Chip selection:** filter chips invert to `--text` (`screens/Journey.html:21`); choice chips use the wash (`screens/DesktopCalendar.html:21`); shipped Marketplace chips use the wash (`src/styles/mega-mixes.css:50`). Which one is standard?
- **Confirmation look (open since 2026-09-24):** the completion card uses `Canvas` (`src/components/JumpWorkflow.module.css:15`), not the export's dark toast bubble (`screens/TodaySent.html:21`). The Quick Add capture uses `--surface` without a tail (`src/styles/design-system.css:126`), not the wash with a tail (`screens/QuickAdd.html:21`). The desktop Quick Add button has 12px corners (`src/styles/design-workspaces.css:7`), not 14/14/14/4 (`screens/DesktopToday.html:21`).
- **Type:** headings use 600 (`src/styles/design-system.css:6`), not 700; the phone page title is 28px (`src/styles/design-workspaces.css:152`), not 30px; landing headings run a step below the export (`src/styles/homepage.css:28,93`, open since 2026-09-24). The empty Today review heading uses Newsreader for app wording (`src/styles/design-workspaces.css:89`). The wordmark ships at 600 (`src/styles/design-system.css:6`), at 16px in the desktop public header (`src/styles/design-public.css:5`) and at 13px with a 26px mark in the phone public header (`src/styles/design-details.css:199-201`); the tablet app header shows the 42px base mark (`src/styles/base.css:86`). 107 `font-weight` declarations, mostly in legacy stylesheets, fall outside 400–700.
- **Tab labels:** 12px at 500, 700 when active (`src/styles/design-workspaces.css:134,140`); the export uses 11/14/600. The heavier active label is part of the non-color cue (§2.5, JITM-10 §2.7). Which size and weight is standard?
- **Staff corners** of 6–10px were never decided (`docs/design/DESIGN_CONSISTENCY_2026-09-23.md:65`).
- **Legacy CSS:** `base.css:2-50` keeps a second palette and the only spacing, type and z-index scales, plus the legacy `--motion-fast` (§2.39 is the motion scale); its `prefers-contrast` overrides (`:75`) are shadowed by `design-tokens.css`. Five dialog backdrops still carry literals that `popups.css:4` overrides. `invitations.css` loads after the consistency layers (`src/styles/index.css:38`).
- **Motion tokens (D130) are decided, not built:** at b9bfd1d6 `design-tokens.css` has no motion token. JITM-NAV-01 (job_626a96e3d44e) adds §2.39's tokens with the gesture engine.
- **Literals:** 53 color literals in CSS outside the tokens and 11 in UI code, including a `#dfe4ee` tag-dot fallback in five components (drift baseline metrics 1–2).
- **Icons:** `AppIcon` has no size prop; all 290 uses rely on CSS. `WhenPicker.tsx:42-43` draws its own chevrons; three pagers rotate `arrowLeft` (`src/app/(app)/mixes/page.tsx:74` and two others); the profession directory uses a "›" glyph (`src/styles/design-public.css:48`).
- **Journey visuals** live only in code: incoming lines use `--status-success-ink`, outgoing `--violet-mark`, selected lines 4px (`src/components/WorkflowJourney.module.css:192-197`). The module uses `--border` for many separators, against §2.12.

## 7. Changelog

- 1.0.0 — 2026-09-28 — Initial version.
- 1.1.0 — 2026-09-28 — Base 61d4df4. New §2.33: the export is the default for unexplained deviations, and a shipped value becomes standard only with a recorded reason (D24).

- 1.2.0 — 2026-11-09 — Base ef7a02c7b86d29d9c3ed5cab4928758166e24740. Add §2.34–§2.38; clarify §2.13, §2.16 and §2.28. Inventory actual public/ToC/save/empty/chip/skip roles and name missing-role owners; preserve export and owner exceptions.
- 1.3.0 — 2026-11-11 — Base b9bfd1d64674f4a70a017b058fe7ceb1ba42ba39. New §2.39: the motion tokens for gestures (drag 1:1, a 220ms settle, a 180ms cancel and one easing), from Kevin's 2026-11-08 approval of the native navigation spec ("Approve the swipe spec, go with section swipe", D130). §2.32 now points to it; §6 notes the tokens are decided and not yet in `design-tokens.css` (JITM-NAV-01).
- 2.0.0 — 2026-12-13 — Base cd168aaf. §2.10: violet is the main action's alone in the signed-in app. §2.32 and §3: one spacing scale and one type scale. §2.8 and §3 list the new tokens and the shared components `ResultCard`, `ProgressBar`, `PageSkeleton`, `SettingsRow` and `MixLibraryHeader` (D132, rows 42 and 43). Major because the violet roles change meaning.
