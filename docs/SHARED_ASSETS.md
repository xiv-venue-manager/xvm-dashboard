# Shared assets

Look here before building something. Everything below already exists in `apps/web` on `dev`. If you add a reusable piece, add a line here in the same PR.

Paths are relative to `apps/web`. Names are the real exports.

## UI primitives (`components/ui/`)

`alert`, `alert-dialog`, `avatar`, `badge`, `button`, `calendar`, `card`, `checkbox`, `dialog`, `dropdown-menu`, `input`, `label`, `popover`, `select`, `sheet`, `switch`, `table`, `textarea`, `tooltip`.

House-specific:

| Component | Use it for |
|---|---|
| `data-table` (`DataTable`, `DataTableColumn`) | Tables with per-column `hideOnMobile` and alignment |
| `date-time-picker` | A date and time field |
| `multi-select` (`MultiSelect`) | A dropdown that lets several options be ticked, built on `dropdown-menu`, with the selected labels on the trigger |
| `stat-readout` | A labelled figure with an icon variant (`blue`, `success`, `warning`, `default`) |
| `crystal-divider` | The XIV section divider |
| `loading-spinner` | A spinner |
| `ui/tooltip` (`TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent`) | A hover and keyboard-focus label for an icon-only control. The content portals and is dismissed on Escape |

## Feature components (`components/`)

| Component | Use it for |
|---|---|
| `server-time` | Every displayed time. Server Time (UTC) is the default, never a raw date formatter. Re-exports `formatServerTime`, `formatServerTimeRange`, `formatLocalTimeRange` |
| `pill-toggle` (`PillToggle`) | A row of pill buttons that picks one value, such as the 30 days, 90 days and All time switch on Analytics and Sales. Other pages still carry their own inline copy of this markup |
| `venue-context` | The active venue, via React context |
| `venue-switcher`, `venue-layout`, `venue-sidebar`, `navbar` | Page chrome |
| `item-search-combobox` | Searching game items |
| `discord-picker` | `RolePicker`, `ChannelPicker`, `DiscordOptionPicker`, `useDiscordOptions`: choose a Discord role or channel from the venue's server. `RolePicker` takes `forVerification` to hide roles with a moderation power, for the role the bot gives every verified member. Use these instead of a hand-rolled dropdown or a paste-an-id field. `DiscordOptionPicker` takes an optional `actions` slot: buttons shown in the field's own row, straight after the input or dropdown |
| `discord-settings-card` | `DiscordSettingsCard`: the honeypot, events and rooms channels on the venue settings page, each a `DiscordOptionPicker` with Save and Clear, over `/api/venues/[venueId]/discord/settings` |
| `verification-settings-card` | `VerificationSettingsCard`: verified role, captcha, Lodestone check and Change Nickname for a venue's Discord server, over the same settings route as the channels card. Its warnings come from `verificationWarnings` in `lib/venue-verification` |
| `user-picker` | `UserPicker`: find a Discord member by typing part of the name, with entering an id as the fallback. Keyed to a venue |
| `team-row` (`TeamRow`) | One person on the Meet the team page: photo or initials, name, role chip, bio. Used by `/team` and the live preview in `/team/edit` |
| `discord-members` | `MemberChip`, `useResolvedMembers`: put names and avatars on Discord ids a page already holds. `useResolvedMembers` asks the members route once per id, in as many requests as its cap needs; `MemberChip` renders whatever label the caller decided on. This is for a table of saved ids — `user-picker` is for choosing a new one |
| `emoji-picker` | `EmojiPicker`: an emoji field — a text input that still takes a typed or pasted value, with a picker beside it. `source="venue"` offers that venue's custom emoji, `source="application"` the bot's own, for a platform surface with no venue to scope to. Unicode either way |
| `emoji-glyph` | `EmojiGlyph`: render a stored emoji value. A custom emoji is `<:name:id>` markup, which shows as literal text anywhere it is not passed through this |
| `glyph-icon` | `GlyphIcon`: draw an in-game FFXIV symbol (private-use codepoints U+E020 to U+E0DB) with the self-hosted glyph font in `app/fonts/ffxiv-glyphs.woff2`. Pass the codepoint and a `label` for screen readers; no label map lives here, the caller supplies the catalog name |
| `glyph-palette` | `GlyphPalette`: group dropdown, name search and a grid of `glyph-icon` buttons for the whole symbol catalog; calls `onInsert(symbol)` and keeps the editor's caret on click |
| `glyph-builder-board` | `GlyphBuilderBoard`: the Glyph Builder page body. Saved-message list, name, game-font textarea, live counter, Copy, and manager-only Save and Delete against `/api/venues/[venueId]/glyph-messages` |
| `image-cropper` (`ImageCropper`) | Position and zoom a picked image inside a fixed frame, and get a JPEG blob at an exact output size. Takes `frameWidth`, `aspect`, `outputWidth`, `outputHeight`, `previewWidth`, `saving`, `onConfirm`, `onCancel`. The venue logo (200 px frame, 256 x 256 out) and the banner (360 px frame, 1200 x 630 out) both use it. Transparent areas become the dark page colour. The maths is in `lib/crop` |
| `venue-gallery` (`VenueGallery`) | The public venue gallery: a grid of tiles that opens a large slider with previous, next and arrow keys. The slider image links to the file in a new tab |
| `role-badge`, `breadcrumb`, `venue-eyebrow`, `copy-address-button` | Small display pieces |
| `analytics/` | Charts |

**Do not build on `picker-field`.** It is an unwired port from Frogge with its own tokens and URLs, and nothing uses it. Its header comment says so.

## Helpers (`lib/`)

| File | Exports | Notes |
|---|---|---|
| `utils` | `cn` | Class names |
| `api-fetch` | `apiFetch`, `ApiError` | Client fetch. `ApiError.status` is 0 for a network failure |
| `poll-until` | `pollUntil` | Poll with an interval and a timeout |
| `use-mounted` | `useMounted` | Hydration-safe client check |
| `help-video` | `helpVideoProblem` | Checks a chosen help video against the API's rules (an MP4, not empty, 8 MB at most) in the browser before it is uploaded |
| `validation` | `SNOWFLAKE_PATTERN`, `validators` | zod validators. Use these for any Discord id. A snowflake is a string, never a number |
| `format` | `formatGil`, `formatGilCompact` | Gil amounts |
| `sale-events` | `pickSaleEvents`, `RECENT_SALE_EVENT_LIMIT` | Which events the Log Sale form offers: the live one (the latest-starting `ACTIVE` event that has an id, the same rule the server uses to attach a sale) and up to 10 recent completed ones |
| `sort-by-name` | `sortByName` | A copy of a list sorted by `name`: case-insensitive, numbers in order (Room 2 before Room 10), and equal names keep their order. The services catalogue uses it |
| `gallery-nav` | `stepIndex` | Previous and next with wrap-around, for the venue gallery slider |
| `leveling` | `RULE_SOURCES`, `sourceLabel`, `xpForLevel`, `formatCooldown`, `withStanding`, `awardSchema`, `settingsBodySchema`, `ruleCreateSchema`, `ruleUpdateSchema`, `tierCreateSchema`, `tierUpdateSchema` | The Leveling page: names for each XP source, the level curve, and the zod bodies its routes accept |
| `forms` | `QUESTION_TYPES`, `QUESTION_TYPE_LABELS`, `parseOptions`, `optionsProblem`, `orderedQuestions`, `readAnswers`, `answersInQuestionOrder`, `formUpdateSchema`, `questionCreateSchema`, `questionUpdateSchema` | The Forms page: question types and limits, options parsing, reading the bot's untyped stored answers in question order, and the zod bodies its routes accept |
| `profiles` | `RACES`, `CLANS`, `clanChoices`, `GENDERS`, `PRONOUNS`, `ORIENTATIONS`, `SYNC_TOOLS`, `chosen`, `pronounsToString`, `pronounLabel`, `profileUpdateSchema`, `rejectSchema` | The Profiles page: the bot's pick-lists, so a sheet reads the same in Discord and here, plus the zod bodies its routes accept |
| `vips` | `REPEATABILITY_LABELS`, `VIP_POST_LABELS`, `vipTimeLeft`, `endOfDayIso`, `isoToDay`, `tierCreateSchema`, `perkCreateSchema`, `grantSchema`, `vipUpdateSchema`, `settingsSchema`, `postCreateSchema` | The VIPs page: how long a VIP has left, the expiry date round trip, and the zod bodies its routes accept. A grant resolves the Discord user to a person on the server first |
| `stock-label` | `stockLabel` | "N left" or "Out of stock" for a service's stock count, null when it is not tracked. The Log Sale dropdown uses it |
| `room-status` | `roomStatusBadge`, `canReserve`, `canRelease`, `ROOM_FILTERS`, `filterRooms` | What the rooms board shows, offers and filters by for each status xvm-api sends: `available`, `reserved`, `locked`, `disabled`. A reserved room is `reserved`, never `occupied` |
| `server-time` | `getServerTimeLabel`, `formatServerTime`, `formatServerTimeRange`, `formatLocalTimeRange`, `getServerTimeIntlOptions` | |
| `local-day` | `localDayKey`, `localHourLabel`, `browserTimeZone`, `localTimeInput`, `endOfLocalDayUtc` | Calendar days in a given timezone |
| `shift-format` | `fmtHour`, `statusBadgeClass`, `toShiftRow`, `staffNameOf`, ... | Shift display |
| `shift-end` | `endAfterStart`, `formatWorked` | Turning a time of day into a shift end, and a worked-time label |
| `discord-picker-state` | `pickerProblem`, `offeredRoles`, `canReturnToList`, `canReturnToSearch`, `showsManualEntry`, `initials`, `MIN_MEMBER_QUERY`, `memberQueryReady`, `memberSearchProblem`, `channelProblem` | The tested rules behind the Discord pickers. `canReturnToList` and `canReturnToSearch` are the way-back rules, `initials` is the avatar fallback (the first two letters or digits of a name, `#` when it has none) used by `discord-guild-connect` and `user-picker`, and `MIN_MEMBER_QUERY` is the 2 character floor for a member search. Put picker decisions here, not in the component. `channelProblem` is what to say about one saved channel when its list can't load or doesn't hold it, worded for that channel |
| `event-status` (`lib/api/`) | `deriveEventStatus`, `hasEnded`, `EventStatus` | An event's status from its times (DRAFT, PUBLISHED, ACTIVE, COMPLETED, CANCELLED), and `hasEnded`, the rule for Past versus Upcoming: an event is past only once its end has passed, so a running event stays under Upcoming. Split event lists by `hasEnded`, not by `startTime` |
| `patron-log-query` | `patronLogQuery`, `PATRON_LOG_RESET_QUERY`, `PatronLogFilters` | The Patron Logs filter URL. Every filter push carries `tab=log`, so applying or resetting filters stays on the log tab instead of falling back to Patron Profiles |
| `discord-member-state` | `unresolvedIds`, `batches`, `memberLabel`, `MAX_RESOLVE` | The tested rules behind `discord-members`. Keyed on *asked*, not *found*: `getGuildMembers` omits a member who has left, so "do we have a name yet" re-requests them on every render. `batches` splits a list at `MAX_RESOLVE`, the members route's cap for one request — cap at the request, never in `unresolvedIds`, or the overflow is dropped instead of asked for |
| `emoji` | `DiscordEmojiOption`, `customEmojiCdnUrl`, `customEmojiMarkup`, `parseCustomEmojiMarkup`, `twemojiCdnUrl` | Emoji resolution behind `emoji-picker` and `emoji-glyph`. Client-safe on purpose: `DiscordEmojiOption` lives here rather than in `discord-rest`, which holds the bot token and must stay out of a Client Component's imports. `twemojiCdnUrl` answers null for anything that is not an emoji — it is gated on `twemoji.test` so a plain string cannot come back as a CDN URL built from its own letters |
| `glyph-symbols` | `GLYPH_CATEGORIES`, `allGlyphSymbols`, `glyphSymbolByKey`, `GlyphSymbol`, `GlyphCategory` | The Glyph Builder symbol catalog: key, name and codepoint per symbol. The 127 `shared: true` symbols are copied from FroggeSchemas `glyph_symbols.py`, the bot's catalog, with the same keys; the 52 `shared: false` extras exist only here until the shared catalog adds them (names follow Dalamud `SeIconChar`, except the six under "Other Symbols", which are not in that enum but were checked to render in the game font). Draw one with `glyph-icon` |
| `glyph-groups` | `GLYPH_GROUPS`, `GlyphGroup` | How the palette shows the catalog: 3 display groups, each listing the `glyph-symbols` categories it combines (the bot's Discord-sized splits such as Boxed Letters 1 and 2 are merged here). Display only: catalog keys, codepoints and shared flags are untouched. A test fails if a catalog category is in no group or in two |
| `glyph-message` | `textToTokens`, `tokensToText`, `glyphLength`, `insertAt`, `counterTone`, `GLYPH_MESSAGE_LIMIT`, `GLYPH_SYMBOL_COST` | Glyph Builder message rules. A message is one string whose symbols are real private-use characters; `textToTokens` turns it into xvm-api tokens (text runs and symbol keys) and `tokensToText` is the inverse. `glyphLength` charges text 1 and each symbol 3, the game's Party Finder rule, confirmed in game; the cap is 192 |
| `api/glyph-message-input` | `glyphNameSchema`, `glyphTokensSchema` | zod input schemas for the glyph-message route handlers |
| `discord-invite` | `DISCORD_BOT_INVITE_URL` | The link that installs the bot. It names only `client_id`, so the Developer Portal's install settings decide its scopes and permissions. `NEXT_PUBLIC_DISCORD_APPLICATION_ID` is baked in at build time |
| `connect-discord` | `guildIdFrom`, `signInUrl`, `ownedVenues`, `hasLiveServer`, `connectView`, `connectServer`, `ConnectView`, `ConnectServer`, `ConnectableVenue` | Connecting a Discord server to a venue: the `/connect/discord` page's rules, and the one call that page and the get-started wizard share. `signInUrl` builds a sign-in link that returns to a path, query and all |
| `discord-user` | `discordGrantFrom`, `discordGrantFromPage`, `listManageableGuilds`, `administersGuild` | The signed-in person's own Discord grant, from a route's request or a server page's cookies, and the servers it says they manage. Server only |
| `display-name` | `resolveDisplayName` | The one order for what to call a staff member |
| `roles` | `canManageVenue`, `isVenueOwner` | OWNER and MANAGER tier checks |
| `callback-url` | `signInCallbackUrl` | Where sign-in returns to. Link to `/auth/signin?callbackUrl=<path>`; anything but a same-origin path falls back to `/dashboard` |
| `sign-in-reason` | `DELETION_REASON`, `DELETION_SIGN_IN_URL`, `signInNotice` | The one reason code and notice text for a session ended by a pending deletion. Redirect to `DELETION_SIGN_IN_URL`; the sign-in page passes `?reason=` to `signInNotice`, which answers null for an unknown or missing reason |
| `redis-cache` | `getCached`, `setCache`, `getOrSet`, `invalidateCache`, `cacheKeys`, `cacheTTL` | Cache-aside. `getOrSet` cannot skip caching a failure, use `getCached` and `setCache` for that |
| `rate-limit`, `middleware/with-rate-limit` | `withRateLimit`, `checkLimit`, `budgets` | Wrap an API route handler |
| `storage` | `getUploadUrl`, `deleteObject`, `keyFromUrl` | MinIO |
| `sse/` | `venue-events`, `sale-visibility` | Live venue events |

## xvm-api layer (`lib/api/`)

| File | Use it for |
|---|---|
| `xvm-api` | The typed client: every xvm-api call, plus `XvmApiError` and `xvmErrorMessage` |
| `xvm-api-store` | `getValidXvmApiToken`, `xvmApiErrorResponse`, `isXvmAuthFailure`, `getValidXvmApiPersonId` |
| `xvm-page-read` | `xvmPageReader`, `xvmPersonReader`: the safe pattern for a server page read |
| `venue-access` | `requireVenueRole`, `atLeast`, `roleInVenue`, `myVenueRoles`: venue role gates, resolved from xvm-api |
| `venue-guild` | `requireVenueGuild`, `discordFailureResponse`, `wantsRefresh`: the venue's Discord server for a signed-in caller (#157) |
| `*-shape`, `position-convert`, `task-convert` | Mappers from xvm-api rows to what the UI expects. Look for one before writing another |

`lib/discord-rest.ts` holds the Discord REST fetchers and the role-safety helpers (`unsafeRoleReason`, `elevatedRoleReason`, `filterAssignableRoles`). It is server only, because it sits beside the bot token.

## Design tokens (`app/globals.css`)

shadcn colour variables (`--background`, `--primary`, `--card`, and so on), `--xiv-blue`, `--xiv-blue-border`, `--xiv-blue-dim`, `--xiv-navy`, `--fg-subtle`, `--fg-faint`, and a `--ctp-*` scale. There are no light-mode tokens. Use the variables, not raw colours.

## Types

`packages/types` (`models`, `enums`, `venue-settings`) and `lib/types/`.

## Going away

These still work but sit on Prisma, which is being removed. Do not build new things on them: `lib/prisma`, the Prisma-backed parts of `lib/api/xvm-api-store` (the credential table), and `lib/shift-bot`. See `docs/PRISMA_MIGRATION_MANIFEST.md`.

## What does not exist

No shared hooks (`hooks/` is empty) and no test utilities. The package has no jsdom, so a component cannot be unit-tested. Put decisions in a pure `lib/` file and test that, as `lib/pending-invites` does.
