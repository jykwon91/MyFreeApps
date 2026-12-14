import { describe, expect, it } from 'vitest';
import { CLIENT_ENCHANT_LIST, ITEMS_BY_ID, ITEM_SETS } from '../vendor/simforever/src/game/items/itemData';
import { CLIENT_ENCHANTS } from '../src/items/clientEnchants';
import { CLIENT_ITEMS } from '../src/items/clientItems';
import { ALL_IDS } from './clientData';
import { coverageReport } from './coverageReport';

describe('coverage report', () => {
  // `npm test -- -u` rewrites it after the data or the engine changes.
  it('is current', async () => {
    const report = coverageReport({
      ids: ALL_IDS,
      engine: ITEMS_BY_ID,
      client: CLIENT_ITEMS,
      sets: ITEM_SETS,
      clientEnchants: CLIENT_ENCHANTS,
      enchants: CLIENT_ENCHANT_LIST,
    });
    await expect(report).toMatchFileSnapshot('../data/coverage.md');
  });
});
