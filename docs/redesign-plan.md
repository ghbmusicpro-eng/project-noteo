# NOTEO redesign plan

## Current state
- The repository is already on `feat/duolingo-style-redesign`.
- The redesign has begun: theme tokens, depth buttons, home screen, and the learning path are already implemented in `src/ui/`.
- The mockup pack is available in `Downloads/NOTEO-pack-complet.zip` and the page images are present in `noteo-assets/mockup-pages/`.
- The core music logic already exists and should be preserved unless a bug forces a change.

## What the redesign still needs
1. Audit the current UI files against the mockups and identify gaps in home, practice, games, videos, pieces, profile, settings, kids mode, and celebrations.
2. Add any missing shared UI components and polish the design system in `src/ui/theme.css`.
3. Implement or finish the remaining screens and responsive behavior for phone, tablet, and desktop.
4. Add or update tests for any new logic, especially passage splitting, streak / XP helpers, and catalog state handling.
5. Run the project checks again and verify the UI in the browser.

## Risks and constraints
- Do not change engraving behavior or the score rendering rules.
- Do not break the `Piece` schema without a versioned migration.
- Keep every user-facing string translated in EN / FR / ES.
- Keep the work small and incremental so each step can be verified.
- Avoid overwriting any existing local changes that are not part of this task.

## Validation
- `tsc --noEmit`
- `vitest run`
- `vite build`
- Browser check of the app after the UI step is complete
