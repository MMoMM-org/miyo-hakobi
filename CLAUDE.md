# MiYo Hakobi

Scheduled file ferry between local filesystem and your Obsidian vault — import voice memos / snippets / etc. into your inbox, export folders / tags / notes to external locations.

@~/Kouzou/standards/general.md

## Project Files
@~/Kouzou/projects/miyo/team.md

## Memory & Context
@docs/ai/memory/memory.md

## Routing Rules
- Repo conventions/style → docs/ai/memory/general.md
- Tool/CI/build knowledge → docs/ai/memory/tools.md
- Domain/business rules → docs/ai/memory/domain.md
- Architectural decisions → docs/ai/memory/decisions.md
- Current focus/blockers → docs/ai/memory/context.md
- Bugs/fixes → docs/ai/memory/troubleshooting.md

## Build Commands
```bash
npm run build        # TypeScript check + esbuild production build
npm test             # vitest unit tests
npm run lint         # eslint with obsidianmd rules
npm run dev          # esbuild watch mode (development)
npm run test:watch   # vitest watch mode
npm run test:coverage # vitest with v8 coverage
```

## Rules
- More than 2 files: short plan in chat; features via `/xdd`. No self-started Plan Mode (see `~/Kouzou/standards/general.md`)
- Commit after every completed task
- When changes affect other repos → create handoff in _outbox/
