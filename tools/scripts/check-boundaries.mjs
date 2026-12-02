import { execSync } from 'node:child_process';

const rawGraph = execSync('pnpm exec nx graph --print', {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});

const jsonStart = rawGraph.indexOf('{');
if (jsonStart === -1) {
  throw new Error('Failed to parse Nx project graph output.');
}

const { graph } = JSON.parse(rawGraph.slice(jsonStart));
const nodes = graph.nodes ?? {};
const dependencies = graph.dependencies ?? {};

const ALLOWED_SCOPES = {
  'scope:shared': new Set(['scope:shared']),
  'scope:api': new Set(['scope:shared', 'scope:api']),
  'scope:web': new Set(['scope:shared', 'scope:web']),
  'scope:mobile': new Set(['scope:shared', 'scope:mobile']),
};

const ALLOWED_TYPES = {
  'type:types': new Set(['type:types']),
  'type:constants': new Set(['type:types', 'type:constants']),
  'type:validation': new Set(['type:types', 'type:constants', 'type:validation']),
  'type:utils': new Set(['type:types', 'type:constants', 'type:utils']),
  'type:api-client': new Set([
    'type:types',
    'type:constants',
    'type:validation',
    'type:utils',
    'type:api-client',
  ]),
};

function findTag(tags, prefix) {
  return (tags ?? []).find((tag) => tag.startsWith(prefix));
}

const violations = [];

for (const [sourceName, edges] of Object.entries(dependencies)) {
  const sourceNode = nodes[sourceName];
  if (!sourceNode) continue;

  const sourceTags = sourceNode.data?.tags ?? [];
  const sourceScope = findTag(sourceTags, 'scope:');
  const sourceType = findTag(sourceTags, 'type:');

  for (const edge of edges) {
    const targetName = edge.target;
    const targetNode = nodes[targetName];
    if (!targetNode) continue;

    const targetTags = targetNode.data?.tags ?? [];
    const targetScope = findTag(targetTags, 'scope:');
    const targetType = findTag(targetTags, 'type:');

    if (sourceScope && targetScope && ALLOWED_SCOPES[sourceScope]) {
      if (!ALLOWED_SCOPES[sourceScope].has(targetScope)) {
        violations.push(
          `[Scope violation] ${sourceName} (${sourceScope}) cannot depend on ${targetName} (${targetScope})`,
        );
      }
    }

    if (sourceType && targetType && ALLOWED_TYPES[sourceType]) {
      if (!ALLOWED_TYPES[sourceType].has(targetType)) {
        violations.push(
          `[Layer violation] ${sourceName} (${sourceType}) cannot depend on ${targetName} (${targetType})`,
        );
      }
    }
  }
}

if (violations.length > 0) {
  console.error('Module boundary violations detected:');
  for (const violation of violations) {
    console.error(`  - ${violation}`);
  }
  process.exit(1);
}

console.log(`Boundary check passed (${Object.keys(nodes).length} projects checked).`);
