# Glyph Builder page

Issue: xiv-venue-manager/xvm-dashboard#335. Builds on the symbol font, `GlyphIcon` and symbol catalog from #421, and on the "Discord" sidebar group from #420.

## Goal

A page where a venue member composes a Party Finder description from text and FFXIV symbols, sees what it will look like, and copies it. Managers also save messages by name for the venue.

## Access

- Route `/dashboard/[slug]/glyph-builder`, a new item in the "Discord" sidebar group, visible to every member.
- Members open saved messages, edit in the box, and copy. Save, rename and delete show for OWNER and MANAGER only. xvm-api enforces the same split, so hiding the buttons is courtesy.

## Rules shared with the bot and API

From FroggeSchemas `glyph_builder.py`; the page must match them exactly.

- A message is an ordered list of tokens: `{type: "text", value}` or `{type: "symbol", value: <catalog key>}`.
- Rendered string: text values verbatim, each symbol replaced by its codepoint, a key missing from the catalog skipped.
- Length: text counts its own length, each known symbol counts 3. Cap 192, from in-game testing of the Party Finder description box.
- Confirmed in game on 2026-12-05 with GlyphProbe: 20 letters leave 172 of 192, and 20 of a boxed letter, of an extra (BoxedE) each leave 132, and the box-drawing line tested (U+2500) also left 132. Every symbol kind costs 3. The catalog's box-drawing symbols are the heavy lines from U+2501, same Unicode block; U+2501 itself is still to be re-checked.
- The description box also shows only about two lines. A paste of 117 letters stopped there with 75 left. The counter bounds characters, not width, so the page tells people a long message may not fit on screen even under the cap.
- A PATCH replaces the whole token list. Up to 100 messages a venue, names unique ignoring case.

## Editor

- A text box holds one string. Symbols are real characters drawn with the game font: `font-family` lists `--font-ffxiv-glyphs` first, then the page font, so letters fall through to the page font.
- A palette inserts the chosen symbol at the caret. Nobody types codes.
- Backspace, selection, paste and undo are the browser's. Every catalog symbol is one UTF-16 unit.
- The 14 box-drawing symbols are ordinary Unicode, not in the subset font, so they draw in the fallback font. Cosmetic only.
- A typed or pasted box-drawing character counts as a symbol (3), the same as a symbol token.

### Conversion

`textToTokens(text)` walks the string once. A character whose codepoint is in the catalog becomes a symbol token; the runs between become text tokens, with no empty text token. `tokensToText(tokens)` is the rendered string. Saving sends `textToTokens`; opening loads `tokensToText`. A round trip is the identity for any string.

`glyphLength(text)` is the counter: `length - symbols + 3 * symbols`. It equals the bot's `rendered_length` for the matching tokens.

## Layout

- Left: saved messages, each with name and used/192. "New message" at the top, and "n of 100".
- Right, top: name field, text box, counter (neutral, amber from 90%, red over 192), Copy. Managers also get Save and Delete.
- Right, bottom: palette. A group dropdown (the 17 catalog categories are shown as 12 display groups in `lib/glyph-groups.ts`, because the bot splits some sets only to fit Discord's 15-button limit), a search-by-name field that searches every category, a grid of `GlyphIcon` buttons with the symbol name as tooltip and accessible label. All 179 symbols appear; the extras sit in their own categories.
- Over 192: Save is disabled and the counter is red. Copy stays enabled.
- Stacks to one column on narrow screens.

## Saved messages

- Opening one replaces the box. With unsaved edits, ask first.
- Save: POST for a new message, PATCH with the full token list for an existing one.
- A duplicate name (409) shows next to the name field. Other failures show in an Alert, as the rooms board does.
- Delete asks for confirmation. Rename is a name edit plus Save.

## Code

- `lib/glyph-message.ts`: `textToTokens`, `tokensToText`, `glyphLength`, `GLYPH_MESSAGE_LIMIT = 192`, `GLYPH_SYMBOL_COST = 3`, token types. Pure, no React.
- `lib/api/xvm-api.ts`: `listGlyphMessages`, `createGlyphMessage`, `updateGlyphMessage`, `deleteGlyphMessage`, shaped like `listRooms` and friends.
- `app/api/venues/[venueId]/glyph-messages` route handlers (collection and `[messageId]`), shaped like the rooms routes.
- `app/dashboard/[slug]/glyph-builder/page.tsx`: server page that loads the list, as the rooms page does, then renders the board.
- `components/glyph-builder-board.tsx` (list, name, counter, actions) and `components/glyph-palette.tsx` (tabs, search, grid).
- `components/venue-sidebar.tsx`: the nav item in the Discord group.
- `docs/SHARED_ASSETS.md`: rows for the new lib and components.

## Testing

- Vitest on `lib/glyph-message.ts`: round trip, stale keys skipped, box-drawing characters, adjacent text merged, no empty text tokens, the 192 boundary, a length check against hand-computed bot values.
- Vitest on the route handlers and API wrappers, following the existing rooms tests.
- Live check on the local dev server: insert, backspace, copy, save, reopen, over-limit, duplicate name, member view.
- The in-game cost check is done (see Rules). After the page is built, paste one saved message from it into the description box and confirm the box's "left" number equals 192 minus the page's counter.
- `pnpm run typecheck`, `pnpm run lint`, and the full `vitest run`.

## Out of scope

- A chip editor, and Discord emoji or bot module work. Allegro owns the bot side; the 52 extras have no bot emoji yet.
- A shared-catalog route from xvm-api. The dashboard hosts the catalog (#421); xvm-api#273 should be reworded or closed.
- Sharing messages across venues.
