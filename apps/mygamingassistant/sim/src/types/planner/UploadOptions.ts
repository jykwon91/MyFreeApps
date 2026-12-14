import type { SimApi } from '../api/SimApi';
import type { RunSettings } from './RunSettings';

export type UploadOptions = RunSettings & { readonly api: SimApi };
