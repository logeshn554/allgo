import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const openApiUrl = process.env['OPENAPI_URL'] ?? 'http://localhost:3333/docs-json';
const outFile = resolve(process.cwd(), 'docs/openapi.json');

async function main() {
  const response = await fetch(openApiUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch OpenAPI JSON from ${openApiUrl}: HTTP ${response.status}`);
  }
  const spec = await response.json();
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');
  console.log(`Exported OpenAPI spec to ${outFile}`);
  console.log(
    'Tip: generate typed paths with `pnpm dlx openapi-typescript docs/openapi.json -o libs/api-client/src/lib/openapi.types.ts`',
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
