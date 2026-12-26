# Connecting and organizing calendars

This local change follows the Journey and phone work at 85456161. It keeps the calendar model in JITM-09 §2.62.

## Owner workflow

Choose **Add calendar** from a new Calendar, or **All calendars → Add or manage calendars** when a calendar is connected. Settings → Calendar connections opens the same page.

1. Choose Google Calendar, Outlook, Apple Calendar, another calendar link, or a file.
2. Paste the calendar link or choose the file. Review the suggested name, color, optional group and time zone. Select **Connect calendar** or **Import availability**.
3. Repeat for other calendars. Multiple calendars can use the same provider. Each connection counts toward the existing limit of 20.

For recurring updates, use the calendar’s iCalendar link. The worker checks eligible subscriptions about every 15 minutes. A file imports one snapshot. Each refresh includes busy time from the previous 31 days through the next 366 days. Edit the original event with the provider.

The guides link to provider-specific instructions for [Google Calendar](https://support.google.com/calendar/answer/37648?hl=en), [Outlook](https://support.microsoft.com/en-us/outlook/share-your-calendar-in-outlook-on-the-web) and [iCloud on iPhone](https://support.apple.com/guide/iphone/iph7613c4fb/ios). Keep private addresses out of support requests and screenshots. Consider file import when publishing a calendar would expose private details.

## Viewing and booking

Under **Organize**, rename a calendar, change its group or choose one of eight colors. These edits leave its URL and busy times intact. The same colors mark events in Month, Week, Agenda and day details. The source name remains available without relying on color.

Use **Only** beside a calendar or a group to focus on it. Check additional calendars to combine them. **Show all** restores the complete schedule. The browser remembers exclusions for the account, so adding another calendar makes it visible by default. Event search includes calendar and group names.

Jump in the Mix remains a single source for local appointments, blocks and follow-ups. Activity filters and calendar visibility are separate. Selecting appointments or follow-ups restores the local source. Booking and conflict checks always include hidden busy time. A filter changes visibility only.

## Engineering and rollback

Migration `20261226202000_calendar_organization` adds nullable provider, groupName and color columns to CalendarConnection. Existing subscriptions and file imports work without a backfill. An older app can ignore the new fields on rollback. Retain those columns to preserve organization choices.

Connection creation reserves a pending row under a workspace lock, with a limit and normalized link check. Network access occurs after the transaction. Credentials remain encrypted. Only a successful first read enables that calendar. Presentation changes use the signed-in workspace and target only an enabled connection.

The local verification uses synthetic calendars, mocked provider responses and browser fixtures. Check real account sharing permissions, refresh timing and mobile handoff with consenting test owners before release. No provider sign-in, two-way editing or external account setup was added.
