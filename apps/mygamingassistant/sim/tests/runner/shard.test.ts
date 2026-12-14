import { describe, expect, it } from 'vitest';
import { parseShard } from '../../src/runner/shard';

describe('parseShard', () => {
  it('reads index and count', () => {
    expect(parseShard('2/8')).toEqual({ index: 2, count: 8 });
  });

  it.each(['0/8', '9/8', '1', '1/0', 'a/b', '1/2/3', ''])('refuses %j', (text) => {
    expect(() => parseShard(text)).toThrow('--shard');
  });
});
