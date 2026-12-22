# Changelog

All notable changes to the XIV Venue Manager dashboard are listed here, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Entries are dated, because the dashboard has no version numbers. Every user-visible change adds one plain-language line under `[Unreleased]`. Refactors, CI and docs-only changes are left out.

## [Unreleased]

### Added
- A Help button in the top bar of every dashboard page opens answers for that page, with search and a way to ask the team. (#462)
- Platform admins get a help editor at /admin/help. (#462)
- Platform admins can add a walkthrough video to a help entry, and it plays above the article. (#468)
- Platform admins get a venues page to open helper sessions and to suspend or lift a venue. (#473)

### Fixed
- Event titles are limited to 100 characters, as the API already requires. (#459)
- The Pot option for a role no longer says the pot is shared equally, because it can also be split by hours worked. (#469)
- The stock count in the sales picker only goes down for a Sale, matching what the API takes. (#471)

## [2026-12-15]

### Added
- Managers can correct a shift's end time and credit a missed shift from the day dialog on the Shifts page. (#457)
- Pot payroll can be split by hours worked instead of equally: pick the split before generating on a completed event. Each person's share follows the minutes they were clocked in, and anyone with no clocked time gets no share. (#434)
- Glyph Builder page: compose a message from the in-game symbols, see the length the Party Finder counts, and save or delete it. (#424)
- Glyph Builder warns when a message looks longer than the two lines the Party Finder box shows. It is an estimate, and can be a character or two out. (#431)
- Glyph Builder warns about emoji, which the Party Finder box cannot take. (#431)
- Pot Payroll can be switched on in venue Settings, and roles can then be set to Pot or Contractor. (#447)
- A hover tip on Pot Payroll Mode explains Standard, Pot and Contractor. (#449)
- A sale can be given a finance category, shown in the transaction history. (#448)
- Managers can delete a giveaway or raffle. (#444)
- Timeline has a compact view and search by keyword or date. (#439)

### Changed
- The Services page shows its counts on one line. (#445)
- Raffle winners' share is set in percent, and raffles show the exact split. (#444)
- On the Rooms page, Reserve and Release are icons with tooltips. (#443)
- The Discord role and channel pickers can be searched by typing. (#442)
- The venue page's Location card shows the address on one line, with a Copy teleport command button. (#437)
- Service and event pickers in the Log Sale dialog can be searched. (#438)

### Fixed
- An event that is running now shows under Upcoming, with its End button, instead of under Past. (#453)
- Live Mode's in-game commands panel now labels `/xvm start` and `/xvm end` as "Clock in" and "Clock out" instead of "Start event" and "End event". (#458)
- Applying or resetting the filters on the Patron Logs log tab no longer sends you back to Patron Profiles. (#452)
- A service a manager switches off no longer disappears from the Services page, so it can be switched back on. (#451)
- Logging a sale of a service that a running buyout covers no longer breaks the Sales page. It is confirmed as served under the buyout, left out of revenue, and takes one from stock. (#433)
- Venue Settings no longer shows the unsaved changes bar when nothing was changed. (#447)
- The icons on the venue Settings cards are all the same size. (#448)
- Ticking a task on the Overview page now saves. (#446)
- Staff members can see the roster on the Staff page again. It was empty for them. (#456)
- Managers can save venue Settings again. Revenue visibility stays owner-only. (#455)
- The Payroll page's blocked message no longer lists a personal rate or a primary role rate. Only the role's hourly rate counts. (#454)
- Staff only see the services their roles are granted when logging a sale. (#438)

## [2026-12-08]

### Added
- Copy a roster from another event: on an event with no roster, managers pick an earlier or later night and its positions and shifts are copied over, moved to the new date. This works for events synced from Partake, which could not copy a roster before.
- A Discord group in the venue sidebar, and sidebar groups that collapse. Only the group holding the current page starts open, and your choice is remembered in the browser.
- Activity Log page: managers can see who did what at the venue, in which part of the app, and when.
- Audit Log page: managers choose the channel that mirrors the server's Discord events, and which events it mirrors.
- Embeds page: write a rich embed beside a live preview that looks like Discord, then post it.
- Forms page: build applications and questionnaires, post them, and read the responses.
- Leveling page: the leaderboard, the XP rules and the tiers, with a way for managers to grant XP by hand.
- Profiles page: members' character sheets, with managers able to require approval, send a sheet back with a reason, and approve it.
- Quote Board page: set up the board and browse or remove its quotes.
- Sticky Messages page: set up the embeds the bot keeps at the bottom of a channel.
- Stream Alerts page: choose the Twitch streamers the bot announces, the channel, and a role to ping.
- VIPs page: tiers, members, perks and redemptions.
- Image reports page for platform admins: each reported banner, logo or gallery image is shown with the venue, the reason and the date. An admin keeps the image, which shows it again, or removes it, which deletes it and its file. (#428)
- Anyone can report a venue's banner or gallery image from the venue's page, with a reason. The image is hidden for everyone until a platform admin decides. (#429)
- XIV Auth as a fourth way to verify members, next to Off, Character exists and Code in bio. A venue picks it in its Verification settings, and members verify on a new page the bot's Verify button opens. (#425)

### Changed
- Venues marked 18+ are left out of the sitemap and ask search engines not to index them. Link previews for them show the site image instead of the venue banner.
- The Terms of Use now say explicit images are not allowed on any venue, 18+ venues included, and describe how to report an image and appeal. (#427)

### Fixed
- Shout Crafter's length counter now counts bytes the way the game does, including the `/sh ` that Copy adds. Symbols such as ♦ and accented letters take more than one, so a shout it showed as under 500 could be cut in game. (#430)

## [2026-12-01]

### Added
- Managers can copy a series roster into its later occurrences that have none. A confirmation comes first, and the result says how many occurrences were filled and how many already had a roster. (#380)
- A zoom slider and mouse-wheel zoom when you position a venue logo. (#416)
- The venue banner can now be positioned and zoomed before it saves. It is saved at 1200 × 630, and transparent areas become the dark page colour. (#416)
- Announcements on the website show text between double asterisks as bold, the way Discord does.

### Changed
- Delete shows on every event that is not already deleted, and its confirmation says the event's transactions, attendance and history are kept. A deleted event opened by link shows a Deleted badge and none of the edit actions, and its pot payout, if any, stays visible. (#402)

### Fixed
- Announcements on the website show a Discord channel mention as a clickable channel name instead of raw `<#…>` text. (#417)
- The logo position window no longer shows an empty box in Brave, and no longer crashes the page when you let go of the image. (#415)
- Shout Crafter recognises a DJ line that starts with a music emoji such as 🎵. (#413)

### Security
- Test tooling, the image storage client and two build libraries are updated to clear known security advisories. (#414)

## [2026-11-24]

### Added
- Staff and managers can leave a venue themselves from the venue overview, after a confirmation. The last owner cannot leave. (#411)
- An Auto-approve shift claims switch in Settings > Operations. It is off by default, and turning it on also approves the claims already waiting. (#382)
- A "Require the position to claim a shift" switch beside it, so a venue can limit claims to staff who hold the position. (#410)

### Changed
- Past open and unclocked shifts no longer show on the week and calendar views. Completed and active shifts stay as history. (#381)

### Security
- Next.js updated from 16.4.2 to 16.4.5, which fixes seven moderate advisories. (#409)

## [2026-11-17]

### Added
- The landing page describes three parts, the web dashboard, the Dalamud plugin and the XVM Bot, and shows the community Discord server widget. (#399)
- A Verification card in venue settings: the verified role, Captcha, the Lodestone check and Change Nickname, with plain-language warnings when something is half set up. (#372)
- The Rooms board has a status filter and icon actions. (#391)
- Log Sale shows the remaining stock, and managers can pick which event a sale is logged to. (#387, #396)
- Managers can reopen a completed task. (#393)
- Venue gallery images open in a slider. (#388)
- An /admin landing page with a card for each admin tool. Platform admins see a link to it in the user menu. (#397)
- A rebuilt maintenance page in the site's look. It shows whether the website, the plugin and the bot are working, and has an unplanned-maintenance mode with a reason and an expected return time. It reloads itself when the site is back. (#401)

### Changed
- Every new venue goes through the get-started wizard, and `/venues/new` redirects there. The wizard tells you when a venue's location and tags did not save. The sign-in page wording is clearer. (#400)
- Every back link is the same component with the same wording, "Back to ...". (#398)
- The empty week on the Shifts page points you at the event roster. (#383)
- The services catalogue is sorted alphabetically. (#394)
- The Rooms board uses the API's reserved room status. (#390)
- Required fields are marked on the payroll dialogs, and the ban form has its own padded card. (#395, #392)

### Removed
- Internal: the old Discord bots (Aetherlink and a role bot that was never deployed), which xvm-bot replaces. (#385)
- Internal: Prisma, now that every read and write goes through xvm-api. (#327)

[Unreleased]: https://github.com/xiv-venue-manager/xvm-dashboard/compare/main...dev
[2026-11-24]: https://github.com/xiv-venue-manager/xvm-dashboard/compare/933caf0...e0e1332
[2026-11-17]: https://github.com/xiv-venue-manager/xvm-dashboard/compare/6d4a7a5...933caf0
