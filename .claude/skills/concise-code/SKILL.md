---
name: concise-code
description: Coding style for Paper Gains AI. Use whenever writing or changing code in src/ or api/, and when reviewing code for readability.
---

# Concise code rules

- Make the smallest change that meets the plan. Don't refactor unrelated code.
- Reuse existing helpers in `src/engine`, `src/storage`, `src/utils` before writing new ones.
- No dead code, commented-out code, unused imports, or speculative options "for later".
- Name things clearly instead of explaining them with comments. Comment only the why of
  something surprising.
- Keep functions short and single-purpose; put calculation logic in `src/engine` (pure,
  testable) and keep components focused on display.
- Use the existing TypeScript types in `src/types`; avoid `any`.
- Follow the existing style: React function components and hooks, Tailwind/CSS variables.
- Every logic change gets a unit test next to the code (`*.test.ts`).
- No new dependency unless the plan says so.
- Never commit secrets, `.env` files, or real financial data; sample data must be fictional.
- Before finishing: `npm test`, `npm run lint`, `npm run build` all pass.
