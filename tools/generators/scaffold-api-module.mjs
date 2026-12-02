import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rawName = process.argv[2];
if (!rawName || !/^[a-z][a-z0-9-]*$/.test(rawName)) {
  console.error('Usage: node tools/generators/scaffold-api-module.mjs <kebab-case-module>');
  process.exit(1);
}

const pascalName = rawName
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join('');

const moduleDir = resolve(process.cwd(), 'apps/api/src/app', rawName);
mkdirSync(moduleDir, { recursive: true });

const files = [
  {
    path: join(moduleDir, `${rawName}.controller.ts`),
    content: `import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ${pascalName}Service } from './${rawName}.service';

@ApiTags('${rawName}')
@Controller('${rawName}')
export class ${pascalName}Controller {
  constructor(private readonly service: ${pascalName}Service) {}

  @Get()
  @ApiOperation({ summary: 'List ${rawName} summary' })
  status() {
    return this.service.status();
  }
}
`,
  },
  {
    path: join(moduleDir, `${rawName}.service.ts`),
    content: `import { Injectable } from '@nestjs/common';
import { PrismaService } from '@org/database';

@Injectable()
export class ${pascalName}Service {
  constructor(private readonly prisma: PrismaService) {}

  status() {
    return { module: '${rawName}', databaseConnected: Boolean(this.prisma) };
  }
}
`,
  },
  {
    path: join(moduleDir, `${rawName}.spec.ts`),
    content: `import { describe, expect, it } from 'vitest';
import { ${pascalName}Service } from './${rawName}.service';

describe('${pascalName}Service', () => {
  it('reports module status', () => {
    const service = new ${pascalName}Service({} as never);
    expect(service.status()).toEqual({ module: '${rawName}', databaseConnected: true });
  });
});
`,
  },
];

for (const file of files) {
  if (existsSync(file.path)) {
    console.log(`Skipped existing: ${file.path}`);
    continue;
  }
  writeFileSync(file.path, file.content, 'utf8');
  console.log(`Created: ${file.path}`);
}
