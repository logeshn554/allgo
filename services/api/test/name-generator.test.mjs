import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RESERVED_HANDLES,
  generateFriendlyDisplayName,
  generateUniqueHandle,
  isHandleTaken,
  normalizeHandleInput,
  slugifyHandle,
  validateHandle,
} from '../dist/common/utils/name-generator.js';

test('generateFriendlyDisplayName returns Adjective Noun 4-digit-number', () => {
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const name = generateFriendlyDisplayName();
    assert.match(name, /^[A-Z][a-z]+ [A-Z][a-z]+ \d{4}$/);
    seen.add(name);
  }
  assert.ok(seen.size > 1, 'Expected varied random names');
});

test('slugifyHandle normalizes spaces, punctuation, and @ prefix', () => {
  assert.equal(slugifyHandle('  @Swift Panda 4821  '), 'swift-panda-4821');
  assert.equal(slugifyHandle('Spice___Garden!!'), 'spice_garden');
  assert.equal(slugifyHandle('---Hello   World---'), 'hello-world');
  const short = slugifyHandle('ab');
  assert.ok(short.length >= 3 && short.length <= 30);
});

test('validateHandle accepts valid handles and rejects invalid or reserved ones', () => {
  assert.deepEqual(validateHandle('@swift-panda-4821'), {
    valid: true,
    normalized: 'swift-panda-4821',
  });
  assert.deepEqual(validateHandle('arun_99'), {
    valid: true,
    normalized: 'arun_99',
  });

  assert.equal(validateHandle('').valid, false);
  assert.equal(validateHandle('ab').valid, false);
  assert.equal(validateHandle('a'.repeat(31)).valid, false);
  assert.equal(validateHandle('-bad-start').valid, false);
  assert.equal(validateHandle('bad-end-').valid, false);
  assert.equal(validateHandle('bad handle!').valid, false);

  for (const reserved of ['admin', 'subscriptions', 'brand', 'u', 'api']) {
    assert.ok(RESERVED_HANDLES.has(reserved));
    const res = validateHandle(reserved);
    assert.equal(res.valid, false, `Expected ${reserved} to be rejected`);
  }
});

test('normalizeHandleInput strips leading @ and lowercases', () => {
  assert.equal(normalizeHandleInput('  @@My_Store  '), 'my_store');
});

test('isHandleTaken checks users, merchants, and outlets', async () => {
  const takenSet = new Set(['swift-panda-4821']);
  const mockDb = {
    async query(sql, params) {
      const candidate = String(params?.[0] || '').toLowerCase();
      if (sql.includes('FROM merchants') && takenSet.has(candidate)) {
        return { rows: [{ '?column?': 1 }] };
      }
      return { rows: [] };
    },
  };

  assert.equal(await isHandleTaken(mockDb, 'swift-panda-4821'), true);
  assert.equal(await isHandleTaken(mockDb, 'fresh-mango-1234'), false);
  assert.equal(await isHandleTaken(mockDb, 'admin'), true);
});

test('generateUniqueHandle appends random suffix on collision', async () => {
  const mockDb = {
    async query(_sql, params) {
      const candidate = String(params?.[0] || '').toLowerCase();
      if (candidate === 'swift-panda') {
        return { rows: [{ '?column?': 1 }] };
      }
      return { rows: [] };
    },
  };

  const handle = await generateUniqueHandle(mockDb, 'Swift Panda');
  assert.match(handle, /^swift-panda-\d{4}$/);
  assert.notEqual(handle, 'swift-panda');
});
