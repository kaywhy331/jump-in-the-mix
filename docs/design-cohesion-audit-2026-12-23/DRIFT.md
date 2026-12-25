# Design drift measurements · December 23, 2026 UTC

**VERIFIED-CODE** · Replayed the twelve measurement groups in the [September baseline](../standards-audit-2026-09-28/DRIFT_BASELINE.md) against `0bcc0322` using the documented preamble and the same source exclusions. The scratch-file cleanup commands were omitted. Counts help locate inconsistent patterns. A match can be a legitimate exception, a test or a repeated use of a shared component.

| Group | Metric | 9439fd6 | 0bcc0322 | Interpretation |
|---|---|---:|---:|---|
| 1 | Color literals outside the token stylesheet | 53 | 48 | Five fewer. CSS modules stayed at two. |
| 2 | Color literals in typed source | 42 | 46 | Four more. Email markup accounts for 31. |
| 3 | Native confirmation calls | 2 | 2 | Both are in FormGuard. The bare-call scan grew from 10 to 13. |
| 4 | Exact lower-case follow-up and plural candidate strings | 296 | 320 | Increased usage. No campaign or important date candidates. Plan and Plans total 78 case-insensitive matches. The scan includes pricing. |
| 5 | Inline SVG outside AppIcon | 4 | 15 | Eleven more matches. Separate illustrations and tests from functional icons before consolidating. |
| 6 | CSS font declarations outside the token source | 27 | 30 | Twenty-five reference a variable, three inherit and two specify a family. |
| 7 | Style files and imports | 37 / 36 | 44 / 43 | All partials imported in both snapshots. Modules increased from 9 to 12. |
| 8 | Forced CSS overrides in shared styles | 38 | 40 | Two more. Modules held at two. |
| 9 | Inline style objects | 30 in 20 files | 51 in 34 files | Some represent measured geometry or changing progress. Check static spacing before moving rules. |
| 10 | Page templates and API routes | 90 / 50 | 98 / 52 | 39 app, 30 staff, one staff acceptance page and 28 others. The audit groups onboarding with owners. |
| 11 | AppIcon instances without explicit dimensions | 290 / 290 | 381 / 381 | Sizing still comes from CSS. Single-line SVG rules rose from 108 to 149. |
| 12 | Pixel breakpoint occurrences | 195 | 227 | Distinct widths rose from 40 to 44. The historical filter reports 89 in its set and 138 outside it, up from 126 outside. |

**INFERRED** · Prioritize shared controls, action placement and pane widths over reducing raw totals. The September breakpoint set predates some approved layouts. The literal and vocabulary searches count candidates, not confirmed product defects. The related review notes in the previous baseline are retained as historical evidence.

## Reproduction and scope

Use the named commit with the documented route tree and local production build. Render public pages signed out. Use isolated synthetic owner and verified staff examples. Visit the route or state in [pages.csv](pages.csv), substituting fixture IDs for placeholders. Compare mobile and desktop captures in both themes. The interactive gallery uses the same IDs as this inventory.

- [Page and state inventory](pages.csv) has 186 rows. A candidate count examines the main area and includes selected styling checks. Check visibility, hit areas and actual color before promoting a candidate to a finding.
- [Measured configurations](sizes.csv) has 114 rows. Each reports all 186 views after merging repeated checks for unsettled layouts. Zoom and text size are distinct. Device input is emulated.
- [Interaction inventory](interactions.csv) has 22 rows. Each was recorded at desktop and phone sizes in light mode.
- [Accessibility sample](accessibility.csv) has 58 rows. The rule scanner ran within each tested page to avoid triggering the account lock by opening a second tab. Its threshold is lower than the app's 44px control and 48px primary standards.
- The local gallery carries the synthetic screenshots and is intentionally separate from this evidence index. Test logs, raw route parameters and fixture IDs are excluded.
