# Today pane alignment

On December 24, 2026, Kevin flagged the desktop layout. “The today screen's div alignment does not match. it is centered, while other pages have 3 sides.”

Today should follow Contacts and Mixes. On desktop, the queue starts beside navigation and the review begins at the directory divider. Wide screens show contact details in the right column. The editor stays readable on ultrawide screens.

The widths come from the existing Contacts and Mixes layouts. JITM-07 §2.15 governs the breakpoints. The demo regression in `e2e/demo-account.spec.ts` compares the same edges across all three views.
