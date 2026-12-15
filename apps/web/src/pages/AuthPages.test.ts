import { describe, expect, it } from 'vitest';
import { safeNext } from './AuthPages';

describe('safeNext (open-redirect guard)', () => {
  it.each([
    ['/courses/x', '/courses/x'],
    ['/learn/a/b?x=1', '/learn/a/b?x=1'],
    ['//evil.com', '/'],
    ['https://evil.com', '/'],
    ['javascript:alert(1)', '/'],
    [null, '/'],
  ])('%s → %s', (input, out) => expect(safeNext(input)).toBe(out));
});
