**Homepage conversion events**

`PublicConversionEvents` exposes a vendor-neutral browser event, `jitm:conversion`, on the homepage, the five profession pages and the registration page. It does not send network requests, create cookies, assign visitor identifiers, or store analytics. A chosen collector must subscribe before hydration to receive the initial page-view event. There is no analytics service configured by this change.

| Event name | Trigger | Optional fields |
| --- | --- | --- |
| `homepage_view` | Homepage or profession page mount/navigation | — |
| `sample_engaged` | First sample interaction during this page visit | `placement: sample` |
| `handoff_requested` | User activates a native sample text, email or phone link | `placement: sample`, `channel: text/email/phone` |
| `qr_requested` | User requests a code to scan on another device | `placement: sample`, `channel: text/phone` |
| `signup_start` | User activates a same-origin registration or waitlist link, including a situation link | `placement: header/hero/sample/workflow/closing/footer` when known |
| `registration_view` | Registration mount/navigation | — |
| `signup_submit` | A registration form submits | `placement: registration` |

All events include `version: relationships-v1` and the coarse viewport category `compact` (up to 760 CSS pixels) or `wide`. Payloads exclude draft text, subjects, contact details, form values, URLs, and query strings. Do Not Track and Global Privacy Control suppress these hooks. React development Strict Mode may repeat initial page-view effects; measure on the production build.

A local observer can subscribe before hydration.

```js
window.addEventListener("jitm:conversion", ({ detail }) => {
  // Pass only this documented payload to the selected analytics collector.
});
```

`handoff_requested` records intent only. `qr_requested` records the request to display a code. Neither proves that an app opened, a code was scanned or a message was sent. Tab changes and Copy do not count as handoffs. `signup_start` records a link click. `signup_submit` covers the account form only. Neither proves waitlist confirmation, admission or account creation.

Use completed server-side records for activation. Never infer account creation from an onboarding page view. Adding a collector, visitor identity or retention policy needs a separate decision.

The homepage tests verify that demo engagement is emitted once, native handoffs are distinct from signup, and edited messages never enter the event payload. The existing demo tests also verify that interactions make no server mutations.

Profession landing pages (`/for/<profession>`) emit the same `relationships-v1` events with an added `route` field holding the profession slug. The `sample_engaged` and `handoff_requested` events there refer to that profession’s examples. The route comes from the profession allowlist. The situation ID and query parameters never enter the event.
