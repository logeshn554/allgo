# Workspace Generators & Scaffolding

- **Create a new NestJS module**:
  ```bash
  pnpm nx g @nx/nest:module apps/api/src/app/<name>/<name> --no-interactive
  node tools/generators/scaffold-api-module.mjs <name>
  ```
- **Create a new shared library in `libs/`**:
  Mirror any existing `libs/<name>` template (`package.json`, `tsconfig.json`, `tsconfig.lib.json`) and run `pnpm install && pnpm nx sync`.
