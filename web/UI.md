# Shared website UI

Localized pages compose the same header and footer with `<!-- component:header -->`
and `<!-- component:footer -->`. Edit the six localized fragments in
`web/components/`; `render-page.js` loads them once on web startup and expands
these markers before compression. The existing push deployment restarts both
web instances to publish component changes.

Styles load in this order:

1. `css/site.css`: fonts, layout, base colors, buttons, header and footer.
2. Page styles such as `auth.css`, `board.min.css`, `user.css`, `query.css`.
3. `components.css`: compatibility styles for existing components.
4. `design-system.css`: the canonical theme tokens and shared component styles,
   appended by the renderer to every page. The old `grandmaster.css` is retired.

Use the palette variables instead of fixed white panels and black text. The
server sets `html[data-theme]` from the session; the header switches that attribute
and saves the preference with the existing endpoints. It no longer adds the old
monolithic light/dark stylesheets.

Keep page IDs and chess DOM elements stable: `game.min.js` and `u.js` use them to
attach controls. Navigation uses anchors; POST forms perform actions. The user
menu's `/profile` route redirects signed-in users to their public `/@/username`
page and anonymous users to `/login`.

## Lobby and dialogs

The lobby uses one responsive table for desktop and mobile, with separate join
and watch views. Creation shows an owned waiting challenge, an invite link, and
an explicit cancel action. The backend lists guest creators with a left join;
`isOwn` is computed from the session without exposing session IDs. Repeated
creation requests for the same settings reuse the pending challenge under a
short database advisory lock. Cancellation atomically checks ownership and
that no opponent has claimed the game. Both start and cancel events propagate
across web instances; status polling is a fallback when SSE is unavailable.

`dialogs.js` manages native dialogs with Escape/backdrop closing, a keyboard
focus loop and focus return. `dialog.css` provides shared fields and buttons;
`query.css` holds lobby layout rules. The three translated pages use the same
IDs, behavior and localized message dictionary in `lobby-text.js`.

CSS imports are versioned along with their dependencies, so changing a shared
header/layout stylesheet invalidates both the parent CSS URL and the imported
stylesheet URL after deployment.

## Game layout

`play.css` styles the game shell, player cards, clocks, history and controls;
`board.min.css` retains chessboard geometry and piece images. Desktop uses a board
with an adjacent history/clock column. Tablet and phone layouts place player
cards above and below the board, with actions and history underneath.

`gameUiState()` updates controls from the numeric game state and authenticated
socket role. Players see draw/resign actions, spectators and completed games
see links to start another game, and replay buttons become available after the
game. Clock highlights follow the turn, independently of player orientation.
Promotion choices use native buttons and keep their pointer events from
triggering board moves. Keep the board and clock IDs/classes stable: the move
code uses their measured geometry and orientation classes.

## Player profile

`/@/username` renders `ui/profile.js` (markup and all three languages), styled by
`user.css` and filled by `js/u.js`. `profile.js` serves the data:

- `GET /api/profile/NAME`: identity, rating curve, results by time control, fair play, live games
- `GET /api/profile/NAME/active`: live games only, refreshed every 15 seconds
- `GET /api/profile/NAME/games?filter=all|win|loss|draw&before=ID`: ten finished games a page

`userid1` is the creator of a game, not White; `color1` decides the side. Cancelled
games are left out. Final positions are rendered by the shared board when a row
scrolls into view, and live games use the shared live previews.

The fair-play card shows an automated 0-100 suspicion warning and the fraction of
sufficiently analysed games flagged. An unavailable value is a dash, never zero.
The copy distinguishes automated flags from confirmed cheating. Internal detector
reasons and session IDs are not part of the public response.

## UI system (2026 redesign)

`render-page.js` appends `design-system.css` and `ui.js` to every rendered HTML
page. `design-system.css` owns the two themes: light = Ivory Study, dark =
Midnight Observatory. Theme switching uses the existing `/light` and `/dark`
session endpoints. `ui.js` provides the single theme behavior used by the header
and settings page. No font files or external font requests are used; language
selectors choose installed Latin and Chinese font stacks.

The old `grandmaster.css` is retired from page loading. Legacy page CSS retains
layout and chess behavior; shared token/component rules finish the cascade.
Existing classes are compatibility aliases during migration, not new component
variants. Add reusable UI in the shared layer, and keep geometry in page CSS.

New page markup lives in `ui/pages.js`; `ui/components.js` provides shared
markup, and `ui/copy.js` holds English, Spanish and Chinese copy as data. Localized route files use `<!-- ui:name -->` markers. New layouts:
landing, database, training, drills, puzzles, analysis, research, report,
settings, account, ongoing and profile. Existing game, lobby, authentication,
terms and privacy layouts retain their behavior and receive shared themes.

Reusable primitives: `.ui-button` with primary/secondary/quiet/danger variants,
`.ui-panel`, `.ui-field`, `.ui-filters`, `.ui-tabs`, `.ui-table-wrap`,
`.ui-empty`, `.ui-actions`, `.ui-sidebar`, and `.ui-board` (static diagram).
The live board remains `cg-board`; shared board colors also apply there.
Layout primitives: `.ui-grid`, `.ui-grid-two`, `.ui-workbench`,
`.ui-sidebar-layout`, `.ui-report`. Z layers are named variables; dialogs use
native browser top-layer behavior. The site does not follow the device's reduced-motion setting.

Study, puzzle, archive and research routes currently provide UI and honest
empty states. They do not implement analysis engines, generated content,
archive queries or training sessions. Account and ongoing routes are entry
layouts awaiting authenticated data integration. Do not present sample data
as a user's real record or as engine research.

Board source, production builds, themes, movement and personal sound settings are
documented in [BOARD.md](BOARD.md).
