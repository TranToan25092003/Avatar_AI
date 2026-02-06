---
trigger: glob
globs: *.ts, *.tsx
---

# Repository Guidelines

## Project Structure & Module Organization

- `src/` houses app code:
  - `pages/` for route-level screens (for example, `AvatarDetect.tsx`).
  - `hooks/` for custom React hooks; `hooks/test/` contains experimental helpers.
  - `helper/` for shared utilities (face tracking, alignment).
  - `types/` for TypeScript models.
  - `config/` for runtime configuration like `avatarConfig.ts`.
  - `assets/` for audio, video, and SVG files.
- `public/` is for static files served as-is.
- `index.html` and `vite.config.ts` define the Vite entry and build config.
- `.env` holds Vite runtime variables and is gitignored.

## Build, Test, and Development Commands

Prefer `pnpm` (lockfile present).

- `pnpm dev` starts the Vite dev server with HMR.
- `pnpm build` runs `tsc -b` and produces a production build.
- `pnpm lint` runs ESLint across the project.
- `pnpm preview` serves the built app locally.

## Coding Style & Naming Conventions

- TypeScript + React: use `.tsx` for components/pages and `.ts` for hooks/helpers/types.
- Follow the existing formatting style (double quotes, semicolons, and small indents in `src/`).
- ESLint rules live in `eslint.config.js`; fix lint issues before pushing.
- Tailwind CSS is enabled via `@import "tailwindcss"` in `src/index.css`; keep global CSS minimal.

## Testing Guidelines

- No automated test runner is configured and there is no `test` script.
- `src/hooks/test/` is for manual or experimental utilities, not CI tests.
- If you add tests, introduce a `pnpm test` script and document the framework and naming pattern.

## Commit & Pull Request Guidelines

- Recent history uses short, present-tense messages and occasional Conventional Commit style scopes, for example `feat (scope): ...` or `fix (scope): ...`.
- Keep commits focused and include the area in the subject when relevant.
- PRs should include a brief summary, linked issue if applicable, and screenshots for UI changes; note commands you ran (for example, `pnpm lint`, `pnpm build`).

## Security & Configuration Tips

- Store runtime secrets in `.env` only; do not commit keys.
- Vite expects the `VITE_` prefix, for example:
  - `VITE_ELEVENLABS_API_KEY=your_key`
  - `VITE_BACKEND_URL=http://localhost:8000`
