# Practicing in the dashboard

On 2026-12-22 Kevin asked to remove account settings from the demo. He clarified that “it should have been the original dashboard just with certain functionality disabled for the demo” and “it should never really adjust actual datasets within the demo account, in case multiple people want to test the demo.” He wants future interface changes to carry over. This corrects the earlier interpretation of JITM-09 §2.67 as a separate read-only dashboard.

The homepage, trailer and local guided-demo link open `/demo`. The app and demo share the shell, Today queue, task cards, review sheets, draft fields, contact directory and profile components, Mix library and Beat preview. Each visitor sees Alex’s fictional clients at different points in the same quote follow-up Mix. Changing the person in the Mix preview shows the same wording filled in from different details.

The demo route supplies sample data and in-memory actions instead of the authenticated workspace’s reads, saves and handoffs. Visitors can edit wording, preview a text, email or call, record an outcome, defer or skip a Beat, and undo it. Previewing alone records nothing. Changes stay in that visit and disappear on Reset or refresh. The demo never creates a session or touches a signed-in visitor’s data. It has no account controls or links that contact people.

Older `/jumps?demo=1` bookmarks redirect to the demo. The separate “Try a draft” exercise retains its marked handoffs. Real sign-in and internal test fixtures are unchanged.

The regression checks in `e2e/demo-account.spec.ts` cover navigation, personalization, actions, isolation between tabs, reset, refresh and the absence of account or messaging requests. The signed-in homepage test checks that a visit to the demo preserves the owner’s original session.
