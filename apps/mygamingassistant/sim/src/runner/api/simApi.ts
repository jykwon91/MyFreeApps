import { LOCAL_HOSTS, REQUEST_TIMEOUT_MS } from '../../config/simApi';
import type { CacheMember } from '../../types/api/CacheMember';
import type { SimApi } from '../../types/api/SimApi';
import type { SubmissionResponse } from '../../types/api/SubmissionResponse';
import { guildMembers, simMembers } from '../readInputs';
import { ApiError } from './ApiError';

/** The API's address, refused when the token would travel unencrypted. */
function apiBase(address: string): string {
  const url = new URL(address);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))) {
    throw new Error('--api must be an https address (http only on this machine)');
  }
  return url.href.replace(/\/+$/, '');
}

/** `address` is the API root, e.g. https://example.org/api. */
export function simApi(address: string, token: string): SimApi {
  const base = apiBase(address);

  async function request<T>(method: 'GET' | 'POST', path: string, auth: boolean, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${base}${path}`, {
        method,
        headers: {
          ...(auth && { Authorization: `Bearer ${token}` }),
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        // A redirect would send the token somewhere it wasn't meant to go.
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new ApiError(method, path, null);
    }
    if (!response.ok) {
      const detail: unknown = await response.json().then(
        (error: { detail?: unknown }) => error.detail,
        () => undefined,
      );
      // Only a string code: a validation error's detail quotes what was sent.
      throw new ApiError(method, path, response.status, typeof detail === 'string' ? detail : undefined);
    }
    return (await response.json()) as T;
  }

  return {
    async inputs() {
      const exported = await request<{ guild_slug: string; unavailable: unknown[] }>(
        'GET', '/wow/sim-export/members', true,
      );
      // Who knows which recipe is the public guild Help data.
      const help = await request<unknown>(
        'GET', `/wow/guilds/${encodeURIComponent(exported.guild_slug)}/help`, false,
      );
      return {
        members: simMembers(exported, 'the sim export'),
        unavailable: exported.unavailable,
        guild: guildMembers(help, 'the guild help data'),
      };
    },
    cache: async () => (await request<{ members: CacheMember[] }>('GET', '/wow/sim-export/cache', true)).members,
    post: (submission) => request<SubmissionResponse>('POST', '/wow/sim-export/results', true, submission),
  };
}
