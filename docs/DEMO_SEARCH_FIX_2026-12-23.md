# Demo contact search — December 23, 2026

The production checks for [PR 271](https://github.com/kaywhy331/jump-in-the-mix/pull/271) found that a search could finish after a visitor pressed Exit demo. The app returned to the demo and added the search to the address bar. This affected the Contacts directory on both phone and desktop.

## Decision

1. Keep the fictional contact filter in the current tab. When the directory has its own search callback, opt out of the shared URL search handler. The signed-in Contacts directory continues to use the shared handler. This lets a visitor find the right person, review the draft and leave the demo without a pending search changing the page.

## Verification

- VERIFIED-RUNTIME. The regression test advances the browser clock past the search delay. On the released build at `27f9724`, both profiles issued a search request. On branch `fix/demo-contact-search`, both filtered immediately, kept the query out of requests and navigation, and exited to the homepage.
- VERIFIED-RUNTIME. Static checks, production build, typecheck, three demo unit tests and 15 browser cases passed. The existing signed-in contact search case runs on desktop only. The first standalone test launch lacked static assets. The comparison used the full production build on both sides.
- NOT RUN. The full local suite and physical devices. The check targeted the shared search handler, demo, trailer and signed-in directory. No data migration or settings change is needed.
