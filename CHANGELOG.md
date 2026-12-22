# Changelog

## Unreleased

### Added
- Card filtering by title or description, with dragging paused while a filter is on.
- Validated JSON import and JSON export of board data.
- Light and dark theme toggle that is remembered between visits.
- Board switcher and board creation.
- Keyboard drag-and-drop announcements.
- CI runs lint, typecheck, tests, and the build on every push and pull request.

### Fixed
- New boards start with the To Do, In Progress, and Done columns.
- Vite, Vitest, and the React plugin are upgraded, with patched transitive packages pinned, to
  resolve security advisories.
- ESLint moves to 9 with a flat config, which clears the remaining dev-tooling advisories.
- Esc cancels the inline add card, add column, new board and rename column forms, discarding the
  draft, and focus returns to the button that opened the form (or the column heading after a
  rename).
- Confirm dialogs expose their message as the dialog's accessible description, so a screen reader
  reads what deleting will do, not only the title.
- Vite 6.4.6 and semver 6.3.2 clear the dev-server and ReDoS advisories in the dev tooling.
- Import refuses a file over 10 MB before reading it, since local storage could never hold it
  and reading it stalled the tab.

## 0.1.0

Local-first Kanban boards in the browser, with editable columns, drag-and-drop, full keyboard
operation, a theme toggle, and JSON import and export.
