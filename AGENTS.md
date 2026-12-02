<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

# General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->

# UI & Component Library Rules (HeroUI Only)

- **Web (`apps/web/*`, `packages/ui/web`)**: ALWAYS use `@heroui/react` (HeroUI v3) and `@org/ui-web` components (`Card`, `Button`, `Input`, `TextField`, `Label`, `Form`, `Tabs`, `Alert`, `Table`, `Chip`, etc.). NEVER use raw HTML form controls (`<input>`, `<button>`, `<select>`, `<textarea>`) or other component libraries (MUI, Chakra, shadcn/ui, Ant Design).
- **Mobile (`apps/mobile/*`, `packages/ui/mobile`)**: ALWAYS use `heroui-native` and `@org/ui-mobile` components styled with Uniwind (`className`) — NEVER import `@heroui/react` or web UI into mobile apps.

# Fixed Application Ports

Keep these non-overlapping local development ports across all apps, CORS configs, and Playwright E2E suites:

| App               | Port   | Command                    |
| ----------------- | ------ | -------------------------- |
| `api`             | `3333` | `pnpm dev:api`             |
| `web-customer`    | `3000` | `pnpm dev:web:customer`    |
| `web-merchant`    | `3001` | `pnpm dev:web:merchant`    |
| `web-driver`      | `3002` | `pnpm dev:web:driver`      |
| `web-admin`       | `3003` | `pnpm dev:web:admin`       |
| `mobile-customer` | `8081` | `pnpm dev:mobile:customer` |
| `mobile-merchant` | `8082` | `pnpm dev:mobile:merchant` |
| `mobile-driver`   | `8083` | `pnpm dev:mobile:driver`   |
