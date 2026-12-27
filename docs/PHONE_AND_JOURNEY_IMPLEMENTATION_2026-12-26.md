# Phone review and Journey

Local implementation review, December 26, 2026. Based on 3fa02b18. This candidate has no production activation.

## Try the workflow

1. Open Journey, choose a Mix, then a Beat and a person. “Why is … here?” uses saved activity, the current Beat and its due time. “What happens next” previews the conditions on each path. Previewing leaves everyone in place.
2. Choose **Review a reply**, or open **Settings → Phone & assistants → Try Quick Add** after a call. The direct path is `/jumps/capture`.
3. Speak or paste “Remind me to send Sam the estimate Friday morning.” Choose the right Sam, review the time and method, then save. A matching open task can be moved. The receipt links to the actual follow-up and offers Undo.
4. For someone on a Beat with a 14-day revisit choice, try “Could you check back in two weeks?” An unambiguous match can suggest the saved outcome. Compare its destination and delay with the note. Choose a separate reminder to leave the Beat open.
5. A single-item notification resolves an opaque receipt after sign-in. The same person, task, pending status and scheduled occurrence must still be current. The owner opens the draft in Today, sends through the usual app and confirms the outcome on return. Grouped notifications open Today.

The client rechecks reminders when it returns to the foreground. A changed reminder or workflow version also blocks stale writes. The existing workflow worker processes confirmed decisions. The date on the review estimates when the configured transition becomes eligible. The destination Beat can have additional scheduling rules.

## Connecting a device or assistant

Use **Settings → Phone & assistants** for the [iPhone Shortcut setup](https://support.apple.com/guide/shortcuts/request-your-first-api-apd58d46713f/ios), [installed Android share target](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target) and downloadable [local MCP connector](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio). Paste is available independently of sharing support. Use selected text only. The app has no background listener, inbox reader or call recorder.

A shortcut or local assistant uses its own revocable key for one workspace owner. Keys expire after 90 days. Store the value in the private settings of the connecting client. Never include it in a prompt or URL. The server retains only its hash. Regenerating or disconnecting removes unopened drafts for that connection.

The default grant accepts `prepare_follow_up`. Optional read access enables `get_today` for up to ten due items and `explain_journey` for one exact saved name. Responses may contain personal information. The owner chooses which service receives that information. There is no hosted AI service, bulk operation or assistant write to customer records. Local interpretation uses the existing date parser. An external assistant may propose review fields. The original words stay available for comparison.

Unopened reviews are encrypted, usable once for ten minutes and tied to the signed-in account and workspace. Claiming a draft deletes the stored review. Expired rows are cleared by the existing retention job. A user who closes a claimed draft without saving must share it again. Customer changes require a separate confirmation. Review actions use protected server actions or the existing outcome endpoint. New one-time reminders stay manual.

## Schema and rollback

Migration `20261226183500_phone_connections` creates PhoneConnection and PhoneReview plus their indexes and foreign keys. The local upgrade and a fresh database both succeeded. The previous app ignores both tables. It continues to see confirmed reminders and outcomes through the ordinary application tables. A rollback should disable connection traffic, revoke grants, clear outstanding short-lived reviews, and keep the additive schema until a separate migration review. Rolling back application code leaves prior confirmations intact.

## Evidence and remaining checks

- Static validation, type checking and the production build passed. The focused run passed 99 tests in 15 files. Six Playwright cases passed across desktop and mobile Chromium.
- The initial full run had 3,175 passes, 73 failures and 70 skips. Matching failure names reproduced for 72 cases on the original source in separate local databases. The remaining settings count assertion now covers the added destination. Three reproduced path-sensitive checks now use portable paths. All four corrected checks passed in the focused run. The full suite remains unqualified on Windows.
- Browser and local connector checks covered ambiguous contact selection, moving and restoring a reminder, sharing a reply, confirming and reopening a Beat, a one-use encrypted review, revoked access, current and stale notification links and the sign-in return path. No messages went to customers.
- NOT RUN on physical iPhone or Android hardware, a live push provider or a third-party assistant account. Verify install, share sheet, voice permission, private lock-screen notifications, return from the messaging app and lost connectivity on both devices before release. The local connector covers reviewed drafts and optional summaries. Broader assistant actions remain planned.

References include JITM-00 §2.3, §2.5 and §2.6, JITM-01 §2.25–2.26, JITM-11 §2.26 and §2.28, JITM-12 §2.9, JITM-13 §2.15 and JITM-16 §2.5.
