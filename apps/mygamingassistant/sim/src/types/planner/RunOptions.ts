import type { SimApi } from '../api/SimApi';
import type { RunSettings } from './RunSettings';

/** A plan written to a file, from two downloaded files or from the website. */
export type RunOptions = RunSettings &
  ({ readonly exportPath: string; readonly guildPath: string } | { readonly api: SimApi });
