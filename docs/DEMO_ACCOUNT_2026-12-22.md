# View-only demo account

On 2026-12-22 Kevin asked to remove account settings before deployment. “The demo needs to be a demo account with functionality disabled and not the full webapp.” This decision applies to the account preview in JITM-09 §2.67.

The homepage, trailer and local guided-demo link open `/demo`. Visitors can see who is due today, read fictional contact notes and compare how a single quote follow-up Mix fills the text, email and call Beats for different clients. Only the selected view, client and Beat change. Refreshing starts again with John.

The route sits outside the authenticated layout. It has no sign-in action, workspace identifier, settings, editable records, sending links or scheduling. Older `/jumps?demo=1` bookmarks redirect to the preview. The homepage’s separate “Try a draft” exercise retains its editable examples and marked handoffs. Real sign-in and the internal test fixtures are unchanged.

The regression checks in `e2e/demo-account.spec.ts` cover the three views, navigation and the absence of a new session or account access. The sign-in page test covers the removal of prefilled credentials. No schema, worker, billing or access policy changes are needed.
