# Page index and test key

[Audit and recommendations](../INTERACTION_DESIGN_AUDIT_2026-12-24.md) · [Full matrix](matrix.csv) · [Evidence and corrections](findings.csv) · [Interactions](interactions.csv) · [Screen measurements](measurements.csv) · [Response samples](timings.csv) · [Reading candidates](reading.csv)

Each row represents one example. The 29 columns follow the supplied order. **F** is an observed problem, **R** a review candidate, **S** a screen or sample with no specific issue flagged, **N** a relevant behavior without sufficient evidence, and **–** a test outside the observed state. A screen can have several observations for one principle. The matrix shows the strongest one. S is limited to the captured evidence. A blank result never certifies a page.

## Coverage by principle

| ID | Check | F | R | S | N | – |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| P01 | Familiar navigation | 13 | 11 | 148 | 0 | 14 |
| P02 | One primary action | 10 | 6 | 170 | 0 | 0 |
| P03 | Target size and reach | 67 | 78 | 20 | 0 | 21 |
| P04 | One accent | 6 | 5 | 175 | 0 | 0 |
| P05 | Immediate feedback | 0 | 0 | 6 | 180 | 0 |
| P06 | Five visible fields | 10 | 0 | 120 | 0 | 56 |
| P07 | Visible progress | 0 | 3 | 9 | 31 | 143 |
| P08 | Shared visual system | 96 | 0 | 90 | 0 | 0 |
| P09 | Useful finish | 0 | 2 | 3 | 160 | 21 |
| P10 | Helpful defaults | 1 | 0 | 129 | 0 | 56 |
| P11 | Label proximity | 0 | 1 | 129 | 0 | 56 |
| P12 | Clear regions | 4 | 6 | 176 | 0 | 0 |
| P13 | Purposeful width | 8 | 16 | 108 | 0 | 54 |
| P14 | Flexible input | 1 | 2 | 0 | 127 | 56 |
| P15 | Resume work | 0 | 5 | 7 | 146 | 28 |
| P16 | Priority order | 0 | 13 | 173 | 0 | 0 |
| P17 | Simplest control | 6 | 3 | 177 | 0 | 0 |
| P18 | Scannable headings | 20 | 2 | 164 | 0 | 0 |
| P19 | Clear action names | 27 | 1 | 158 | 0 | 0 |
| P20 | Readable chunks | 2 | 79 | 105 | 0 | 0 |
| P21 | Plain language | 9 | 1 | 176 | 0 | 0 |
| P22 | Consistent terms | 14 | 1 | 171 | 0 | 0 |
| P23 | Necessary words | 14 | 8 | 164 | 0 | 0 |
| P24 | Clear loss | 0 | 4 | 7 | 22 | 153 |
| P25 | Supportive errors | 3 | 1 | 32 | 117 | 33 |
| P26 | Neutral exits | 0 | 0 | 73 | 0 | 113 |
| P27 | Consequences before committing | 1 | 3 | 19 | 90 | 73 |
| P28 | Positive settings | 1 | 0 | 38 | 0 | 147 |
| P29 | One idea per message | 7 | 4 | 175 | 0 | 0 |

Each row above totals 186. Interaction examples have a separate table and are excluded from those counts. Use [principles.csv](principles.csv) for the test behind each number.

## Owner

| ID | Page or state | Flags | Review |
| --- | --- | --- | --- |
| 001 | `/account/billing` | — | P20 |
| 002 | `/account` | — | P20 |
| 003 | `/account/preferences/profile` | P19 | P03 |
| 004 | `/account/preferences/scheduling` | P19 | — |
| 005 | `/account/preferences/starting-mixes` | P19 | P03 P13 P20 |
| 006 | `/account/preferences/quiet-days` | P13 P19 | P03 P20 |
| 007 | `/account/preferences/phone-numbers` | P19 | P03 |
| 008 | `/account/preferences` | — | P20 |
| 009 | `/account/tickets/[ticketId]` | P08 | P03 P20 |
| 010 | `/account/tickets` | P08 | P03 P20 |
| 011 | `/calendar` | P08 | P03 P16 |
| 012 | `/contacts/[contactId]/edit` | P06 P13 | P14 |
| 013 | `/contacts/[contactId]` | P19 | P03 P23 P24 P27 |
| 014 | `/contacts/archived` | — | P03 |
| 015 | `/contacts/custom-fields` | P08 | P03 P13 P19 P20 P24 |
| 016 | `/contacts/duplicates` | — | P03 P20 |
| 017 | `/contacts/from-phone` | — | P20 |
| 018 | `/contacts/import` | P10 P14 P21 P25 | P03 |
| 019 | `/contacts/new` | P03 P19 | P14 P15 |
| 020 | `/contacts` | P02 P04 P08 P19 | P01 P03 P12 P23 P24 P27 |
| 021 | `/contacts/review` | — | P20 P23 P29 |
| 022 | `/help` | — | — |
| 023 | `/journey` | P08 | P03 P20 |
| 024 | `/jumps` | — | P01 P03 P16 |
| 025 | `/marketplace` | P01 P18 | — |
| 026 | `/mixes/[mixId]/edit` | P03 P19 | P20 |
| 027 | `/mixes/mega` | P01 P18 P19 | P03 |
| 028 | `/mixes/new` | P01 P18 | P20 |
| 029 | `/mixes` | P08 P19 | P01 P03 P12 P20 |
| 030 | `/mixes/system` | P08 | P03 P07 P15 |
| 031 | `/more` | — | P16 |
| 032 | `/settings/business/details` | P13 P19 | P03 |
| 033 | `/settings/business/services` | P19 | P03 |
| 034 | `/settings/business/signatures` | P13 P19 | P03 P11 P20 |
| 035 | `/settings/business` | — | — |
| 036 | `/settings/connections` | P03 P08 | P13 P20 |
| 037 | `/settings/journey` | P08 P13 P18 P20 P21 P29 | P03 |
| 038 | `/settings/jump-date-types` | P08 | P03 P13 |
| 039 | `/settings/new-contacts` | P19 P21 P28 P29 | P03 P20 |
| 040 | `/settings/notifications` | P08 P13 P19 P22 P23 | P20 |
| 041 | `/settings` | — | — |
| 042 | `/settings/sending` | P13 | P20 |
| 043 | `/templates/[sharedMixId]/use` | P19 | P03 P13 |
| 044 | `/templates/journeys` | P22 P23 | P20 |
| 045 | `/templates` | P01 P18 | P20 |
| 094 | `/onboarding` | P08 | P03 P09 P18 P29 |
| 109 | `/onboarding?again=1` | P19 | P03 P09 P13 P15 |
| 110 | `/jumps?view=compact` | — | P01 P03 P16 P23 |
| 111 | `/jumps?range=all&status=pending` | — | P01 P03 P16 |
| 112 | `/jumps?q=zznone` | P18 P23 P29 | — |
| 113 | `/contacts?q=zznone` | P02 P04 P08 P19 | P01 P03 P12 |
| 114 | `/contacts?group=[record]` | P02 P04 P08 P19 | P01 P03 P12 P23 P24 P27 |
| 115 | `/calendar?view=week` | P08 | P03 P16 |
| 116 | `/calendar?view=agenda` | P08 | P03 P16 |
| 117 | `/calendar?new=1` | P06 P17 P21 P22 P25 P29 | P03 P20 |
| 118 | `/calendar?settings=1` | P01 P18 | P20 P29 |
| 119 | `/journey?view=people` | P08 | P03 |
| 120 | `/journey?contactId=[contactId]` | P08 | P03 |
| 121 | `/journey?tools=setup` | P01 P02 P08 P12 P17 P18 P22 P23 | P20 |
| 122 | `/journey?tools=results` | P01 P02 P08 P12 P17 P18 P22 P23 | P20 |
| 123 | `/mixes?q=zznone` | P17 P19 P23 P29 | P01 P03 P12 |
| 124 | `/account?section=security` | P08 P13 | P03 |
| 125 | `/account?section=privacy` | P18 P21 | P03 P20 |
| 129 | `/journey?mix=[record]` | P08 | P03 P20 |
| 130 | `/journey?start=1&mix=[record]` | P01 P02 P03 P08 P12 P17 P18 P22 P23 | P13 P20 |
| 131 | `/mixes/mega?new=1` | P01 P08 P18 P19 | P03 |
| 132 | `/calendar?filter=blocks` | P08 | P03 P16 |
| 133 | `/jumps?range=due&status=done` | P18 P23 P29 | — |
| 134 | `/jumps?range=week&status=pending` | — | P01 P03 P16 |
| 135 | `/account?section=overview` | — | P20 |
| 136 | `/journey?view=map` | P08 | P03 P20 |
| 137 | `/journey?view=list` | P08 | P03 |
| 138 | `/calendar?view=week&filter=followups` | P08 | P03 P16 |
| 139 | `/templates?mix=[record]` | P01 P18 P22 | P20 |
| 140 | `/jumps?jump=[record]&range=all` | — | P01 P03 P16 |
| 141 | `/account/preferences/scheduling?journeySetup=1` | P19 | P20 |
| 174 | `/calendar?date=2026-12-23&view=month&filter=all&followups=2026-12-23&page=1` | P08 | P03 P16 |
| 175 | `/contacts?mix=[example]` | P02 P04 P08 P19 | P01 P03 P12 |
| 176 | `/journey?mix=[example]&beat=[example]` | P08 | P03 P20 |
| 177 | `/journey?touchpoint=quiet-days` | P01 P02 P12 P17 P18 P22 P23 | P20 |
| 178 | `/journey?view=insights` | P08 | P03 |
| 179 | `/marketplace?item=[example]` | P01 P18 | P03 P21 P22 |
| 180 | `/mixes/new?custom=1` | P06 | P13 |
| 181 | `/templates/journeys?journey=consultant` | P22 P23 | P20 |
| 182 | `/templates/journeys?journey=contractor` | P22 P23 | P20 |
| 183 | `/templates/journeys?journey=photographer` | P22 P23 | P20 |
| 184 | `/templates/journeys?journey=real-estate` | P22 P23 | P20 |
| 185 | `/templates/journeys?journey=recruiter` | P22 P23 | P20 |

## Public

| ID | Page or state | Flags | Review |
| --- | --- | --- | --- |
| 076 | `/account/deleted` | — | P03 |
| 077 | `/auth/magic` | — | P03 P20 |
| 078 | `/contact` | — | P20 |
| 079 | `/demo` | P01 P22 | P03 P16 |
| 080 | `/faq` | — | P20 |
| 081 | `/features/follow-up-reminders` | — | P03 P20 |
| 082 | `/follow-up-templates/estimate-follow-up` | — | P03 P20 |
| 083 | `/follow-up-templates` | — | P03 P20 |
| 084 | `/follow-up-templates/proposal-follow-up` | — | P03 P20 |
| 085 | `/for/real-estate-agents` | — | P02 P03 P04 P20 |
| 086 | `/for/consultants` | — | P02 P03 P04 P20 |
| 087 | `/for/photographers` | — | P02 P03 P04 P20 |
| 088 | `/for/contractors` | — | P02 P03 P04 P20 |
| 089 | `/for/independent-recruiters` | — | P02 P03 P04 P20 |
| 090 | `/forgot-password` | — | P18 P25 P29 |
| 091 | `/lead/[connectionId]` | P06 | P03 |
| 092 | `/login` | — | P03 |
| 093 | `/offline` | — | P03 P20 |
| 095 | `/` | — | P03 P20 |
| 096 | `/pricing` | — | P20 |
| 097 | `/privacy` | — | P20 |
| 098 | `/register` | P18 P20 P29 | P03 |
| 099 | `/reset-password` | — | P03 |
| 100 | `/review/[token]` | — | P03 |
| 101 | `/security` | — | P20 |
| 102 | `/signed-out` | — | P03 |
| 103 | `/staff/accept` | — | — |
| 104 | `/terms` | — | P20 |
| 105 | `/verify-email/pending` | P19 P25 | P03 P20 |
| 106 | `/waitlist/confirm` | — | P03 |
| 107 | `/waitlist/leave` | — | P03 |
| 108 | `/waitlist` | — | P03 P07 P15 |
| 126 | `/unknown-example` | — | P03 |
| 127 | `/review/unavailable` | — | — |
| 186 | `/waitlist?scenario=[example]` | — | P03 P07 P15 |

## Staff

| ID | Page or state | Flags | Review |
| --- | --- | --- | --- |
| 046 | `/account/admin-mfa` | P03 P08 | P20 |
| 047 | `/admin/access-denied` | P03 P08 | — |
| 048 | `/admin/access/[inviteId]` | P03 P08 | P13 P20 |
| 049 | `/admin/access` | P03 P08 | — |
| 050 | `/admin/admission` | P03 P06 P08 | P20 |
| 051 | `/admin/audit` | P03 P08 P18 P21 | P13 |
| 052 | `/admin/email` | P03 P08 | P20 |
| 053 | `/admin/email/recovery/[deliveryId]` | P03 P08 | P20 |
| 054 | `/admin/email/recovery` | P03 P08 | — |
| 055 | `/admin/email/suppressions/[suppressionId]` | P03 P06 P08 | P13 P20 |
| 056 | `/admin/email/suppressions` | P03 P08 | — |
| 057 | `/admin/marketplace` | P03 P08 | P20 |
| 058 | `/admin/operations/alerts` | P03 P08 | — |
| 059 | `/admin/operations` | P03 P08 | P20 |
| 060 | `/admin` | P03 P08 | P20 |
| 061 | `/admin/reports/exports` | P03 P08 | — |
| 062 | `/admin/reports/history/[snapshotId]` | P03 P08 | — |
| 063 | `/admin/reports/history` | P03 P08 | — |
| 064 | `/admin/reports` | P03 P08 | — |
| 065 | `/admin/settings` | P02 P03 P04 P06 P08 | — |
| 066 | `/admin/support/[ticketId]` | P02 P03 P04 P06 P08 P19 P21 P27 | P20 |
| 067 | `/admin/support` | P03 P08 | — |
| 068 | `/admin/system-mix` | P03 P08 | P20 |
| 069 | `/admin/team` | P03 P08 | P02 P17 P23 |
| 070 | `/admin/templates/[sharedMixId]/edit` | P03 P06 P08 | P13 |
| 071 | `/admin/templates/new` | P03 P06 P08 | P13 |
| 072 | `/admin/templates` | P03 P08 P19 | P20 |
| 073 | `/admin/users/[userId]` | P03 P08 | P13 |
| 074 | `/admin/users` | P03 P08 | P13 |
| 075 | `/admin/waitlist` | P03 P08 | P20 |
| 128 | `/admin/reports?view=live` | P03 P08 | — |
| 142 | `/admin/audit?scope=platform` | P03 P08 P18 P21 | P13 |
| 143 | `/admin/audit?scope=workspace` | P03 P08 P18 P21 | — |
| 144 | `/admin/marketplace?view=hidden` | P03 P08 | P20 |
| 145 | `/admin/marketplace?view=reviewed` | P03 P08 | P20 |
| 146 | `/admin/operations/alerts?view=acknowledged` | P03 P08 | — |
| 147 | `/admin/operations/alerts?view=all` | P03 P08 | — |
| 148 | `/admin/operations/alerts?view=open` | P03 P08 | — |
| 149 | `/admin/operations?view=health` | P03 P08 | P20 |
| 150 | `/admin/operations?view=jobs` | P03 P08 | P20 |
| 151 | `/admin/operations?view=maintenance` | P03 P08 | P20 |
| 152 | `/admin/reports/history/[snapshotId]?view=content` | P03 P08 | — |
| 153 | `/admin/reports/history/[snapshotId]?view=engagement` | P03 P08 | — |
| 154 | `/admin/reports/history/[snapshotId]?view=growth` | P03 P08 | — |
| 155 | `/admin/reports/history/[snapshotId]?view=operations` | P03 P08 | — |
| 156 | `/admin/reports/history?view=activity` | P03 P08 | — |
| 157 | `/admin/reports/history?view=storage` | P03 P08 | — |
| 158 | `/admin/reports?view=content` | P03 P08 | — |
| 159 | `/admin/reports?view=engagement` | P03 P08 | — |
| 160 | `/admin/reports?view=growth` | P03 P08 | — |
| 161 | `/admin/reports?view=operations` | P03 P08 | — |
| 162 | `/admin/support?view=all` | P03 P08 | — |
| 163 | `/admin/support?view=attention` | P03 P08 | — |
| 164 | `/admin/support?view=mine` | P03 P08 | — |
| 165 | `/admin/support?view=unassigned` | P03 P08 | — |
| 166 | `/admin/support?view=waiting` | P03 P08 | — |
| 167 | `/admin/team?view=add` | P03 P08 | — |
| 168 | `/admin/team?view=invitations` | P03 P08 | P17 P23 |
| 169 | `/admin/team?view=roster` | P03 P08 | P17 P23 |
| 170 | `/admin/waitlist?view=delivery` | P03 P08 | — |
| 171 | `/admin/waitlist?view=history` | P03 P08 | P20 |
| 172 | `/admin/waitlist?view=waiting` | P03 P08 | P20 |
| 173 | `/admin/waitlist?view=waves` | P03 P08 | — |

## Interaction

| ID | Page or state | Flags | Review |
| --- | --- | --- | --- |
| quick | `Quick Add` | P19 | — |
| quickreview | `Quick Add` | — | P10 |
| escape | `Quick Add` | — | — |
| nav | `Contacts` | — | — |
| contactmenu | `Contacts` | — | — |
| filters | `Today` | — | — |
| tools | `Journey` | — | — |
| mixmenu | `Mixes` | — | — |
| validation | `Contacts` | — | — |
| skip | `Contacts` | — | — |
| loading | `Contacts` | — | — |
| lost | `Today` | — | — |
| recovered | `Today` | — | — |
| firstdemo | `Demo` | — | — |
| outcome | `Demo` | — | — |
| demochoice | `Demo` | — | — |
| demofinish | `Demo` | — | — |
| democontacts | `Demo` | — | — |
| demomixes | `Demo` | — | — |
| demotoday | `Demo` | — | — |
| faq | `Public` | — | — |
| signedout | `Account` | — | — |
