import { describe, expect, it } from 'vitest';
import { ITEMS_BY_ID } from '../vendor/simforever/src/game/items/itemData';
import { CLIENT_ITEMS } from '../src/items/clientItems';
import { ALL_IDS } from './clientData';
import { coverageReport } from './coverageReport';

describe('coverage report', () => {
  // `npm test -- -u` rewrites it after the data or the engine changes.
  it('is current', async () => {
    const report = coverageReport(ALL_IDS, ITEMS_BY_ID, CLIENT_ITEMS);
    await expect(report).toMatchFileSnapshot('../data/coverage.md');
  });
});
