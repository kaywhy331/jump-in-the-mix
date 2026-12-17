# Nine UX laws audit, December 13, 2026

Every customer screen of the signed-in app, sign-in, setup and the public pages, checked against nine UX laws. Kevin approved the fixes on 2026-12-13 (D132 in the [owner decisions](../standards-audit-2026-09-28/OWNER_DECISIONS.md)).

## How it was done

- Base: `main` at cd168aaf, as a production build on a local throwaway database with sample people, at 390×844 in the light theme.
- 61 of 64 customer pages, plus their sheets and flow steps, and a quick scan of 22 staff pages.
- Not checked: the hosted lead form, the hosted review page, one open support conversation, dark mode, tablets, desktop, real phones and screen readers.

## The nine laws

1. **Jakob:** standard navigation, nothing clever.
2. **Hick:** one main action and at most five choices per screen.
3. **Fitts:** the main button is at least 44px tall, close to full width, in the bottom third.
4. **Von Restorff:** the main button is the only element in the accent color.
5. **Doherty:** every tap shows a response within 400ms; no blank screen and no bare spinner.
6. **Miller:** at most five fields at a time.
7. **Goal-gradient:** short flows show a progress bar that starts partly filled.
8. **Aesthetic-usability:** one spacing scale, one type scale, one accent.
9. **Peak-end:** the last screen shows what the person got.

## Findings

Effort: 1 is a small change on one screen, 2 rebuilds one screen or flow, 3 covers many screens. ‡ changes a recorded rule. † overlaps a phone task filed on 2026-12-04.

| Screen | Law broken | What's wrong | The fix | Effort |
|---|---|---|---|---|
| 1. Home and job pages | Hick, Fitts | Try the demo, Join the waitlist and Join compete; 9 choices in view; on Home the main button is 42% wide at mid-screen | One full-width Try the demo; waitlist as text link; no header Join on first view † | 1 |
| 2. Waitlist, after sending | Peak-end | Title still says Join the waitlist; main button becomes Request confirmation again | Check your inbox screen, step 1 ticked, resend as small link | 1 |
| 3. Invitation needed (register, no link) | Fitts | Join the waitlist is 39% wide | Full width; Sign in as text link | 1 |
| 4. Create account, Verify email, Setup | Goal-gradient | Three linked screens, no progress shown | One 3-part bar, Account already ticked | 2 |
| 5. Verify email | Hick | The only filled button resends an email just sent | Main button opens the inbox (Gmail, Outlook, iCloud); resend as text link | 2 |
| 6. Setup, first follow-up | Miller, Fitts | 7 fields on one page 2.4 screens long; Start is 2.2 screens down | 3 steps: person, business, follow-up; button fixed at bottom ‡ (JITM-09 2.20) | 3 |
| 7. Setup, whole pipeline | Miller, Fitts, Goal-gradient | 9 fields plus 7 day boxes; Review my setup is 3.1 screens down; no progress | Ask pipeline and working hours; keep the rest as defaults behind Change; add bar | 2 |
| 8. Today, right after setup | Peak-end, Von Restorff | Green note's only link sells the Mega-Mix, not the follow-up; list opens with a filter on | Plan-ready card: text today, call Dec 18, one full-width Review; Mega-Mix offer after first send | 2 |
| 9. Today, setup skipped | Hick | Four next steps at once, two with nothing behind them | Keep only Add a person | 1 |
| 10. Today, work due | Hick, Fitts | No main button; small equal Review on each card's right edge; 11 choices | First card gets full-width Review; tap other cards to open † | 2 |
| 11. Today, card menu | Hick | 9 choices, 7 of equal weight | Tomorrow, Pick a day, Skip; rest under More | 2 |
| 12. Review sheet | Hick | 12 controls, incl. an Email option with no address | Hide unusable channels; join Snooze and Skip under Later ‡ (JITM-08 2.3) | 2 |
| 13. Return from Messages app | Doherty | Full-screen Checking your account covers Today until the server answers | Keep title, tab bar and grey rows; or skip the check after a short absence ‡ (privacy, JITM-08 2.44) | 2 |
| 14. Did you send it? | Goal-gradient, Fitts | Says Step 3, steps 1 and 2 never shown; Sent is 18% wide | Review, Send, Record bar with two parts filled; full-width Sent † | 1 |
| 15. Today, all done | Peak-end, Fitts | Only You're caught up; big button opens work due days later | Today's result: who you contacted, what is next | 2 |
| 16. Today, Done list | Fitts | Reopen runs off the right edge (bug) | Put it under the text, inside the card | 1 |
| 17. Contacts | Jakob, Hick | Empty Needs review 0 box sits above the title; add is icon only | Hide at zero; Add with a label † | 1 |
| 18. Add a contact | Miller | 7 fields | Name, phone, email first; rest under More details | 2 |
| 19. Contact saved | Peak-end | Contact added, then Nothing scheduled; next step far below | Riley is saved, with one button: Plan a follow-up | 2 |
| 20. Contact profile | Hick, Aesthetic | 14 choices in view; Review is a pill, all other buttons are not | Later dates in a closed list; standard button shape | 2 |
| 21. Edit contact | Jakob, Aesthetic | Back arrow on the right, left everywhere else; stacked save bar covers fields | Same header and save bar as Add a contact | 1 |
| 22. Quick Add, saved | Peak-end | Saved together and a Done button; no name, no date | Show it: Dana Ortiz, call Tue Dec 15, 10:00 AM † | 1 |
| 23. Import contacts | Hick, Goal-gradient, Aesthetic | First step has no main button; finished bar is browser blue and fills half the card | Filled Choose a file; sample as link; full-width violet bar, partly filled at start | 1 |
| 24. Mixes and Marketplace | Jakob, Hick | Up to 4 rows of tabs; up to 28 choices; Marketplace lights no bottom tab | One tab row; rest in Filter; keep Mixes lit † | 3 |
| 25. Mix editor | Miller, Fitts | 10 fields; Start 22% wide near the top; Save 3.4 screens down | Edit one Beat at a time; fixed full-width button † | 3 |
| 26. Set up your Mix | Goal-gradient, Peak-end | Step 1 of 3 is text only; ends in the editor with Your copy is ready to edit | Bar; end card: 3 messages over 7 days, Choose who starts | 2 |
| 27. Mega-Mix preview | Fitts | Set up this journey is 6.2 screens down, 45% wide | Fixed full-width button | 1 |
| 28. Pipeline is ready | Hick | 13 Start buttons under the main button | Close that list by default | 1 |
| 29. Invite added to Today | Hick | Same invitation twice, plus an invite banner | One card, one button | 1 |
| 30. Journey | Hick, Aesthetic | 17 choices, no main action, codes like A1.a, title is Mixes | Title Journey; People first; map and counts behind Options † | 3 |
| 31. Calendar and New event | Hick, Fitts | 18 choices; New event at the top; form opens under the agenda; Save event 26% wide | New event at bottom; form as its own sheet, full-width Save † | 2 |
| 32. More | Hick, Jakob | 11 rows; Journey and Calendar sit among settings | Journey and Calendar as two large tiles on top; rest grouped † | 1 |
| 33. Sign in | Hick | Two filled buttons of equal weight; Forgot password is 20 px tall | Sign in filled, email link outlined; 44 px link | 1 |
| 34. My business | Miller | 9 fields on one page | Three short screens: details, services, signatures | 2 |
| 35. Personal preferences | Miller, Hick | 11 fields, 5 save bars, 4.8 screens | Five rows, each opens its own short screen | 2 |
| 36. Saved date types, Support, Help, Lead sources, Review inquiries | Hick | Two filled or several equal buttons each | One filled button per screen; others as links | 1 |
| 37. Signed out, Offline, Not found, link pages | Fitts | Main button 22 to 55% wide, mid-screen | Full width | 1 |
| 38. Staff admin (quick scan) | Hick, Miller | Up to 19 choices in view; library draft form has 13 fields | Leave; internal tool | 3 |
| 39. All screens: taps | Doherty | Phone tap flash is off and almost no button has a pressed style | One pressed style for buttons, rows, tabs | 1 |
| 40. All screens: page changes | Doherty | Slow test: 6 of 10 taps showed no change at 400 ms; other 4 showed text only | Grey placeholder rows on every page † (Contacts only) | 2 |
| 41. All screens: save bars | Fitts | Save shares its row with Cancel, about 42% wide | Full-width Save; Cancel as text ‡ (JITM-08 2.23) | 2 |
| 42. All signed-in screens: colour | Von Restorff | Violet also marks links, icons, tabs, chosen rows, notes and Quick Add | Filled violet for the main action only ‡ (JITM-06 2.10) | 3 |
| 43. All screens: sizes | Aesthetic | 59 text sizes, 35 gap sizes; titles 22, 24, 28, 30 px; left edge 16, 18, 20 px | One type scale, one spacing scale, one page header † | 3 |

## What was not changed

- Row 38: the staff screens stay as they are. They are an internal tool.
- Row 13: the account check stays. Only what shows while it runs changed.
