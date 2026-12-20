import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBitbucketCloud, type BitbucketConfig } from '../../src/backend/integrations/bitbucket/bitbucketClient';

const run = (n: number, branch: string, result: string) => ({
  build_number: n,
  state: { name: 'COMPLETED', result: { name: result } },
  target: { ref_name: branch },
});

const CONFIG: BitbucketConfig = {
  workspace: 'ws',
  repositories: ['repo'],
  email: 'a@example.com',
  token: 'test',
};

function stub(handler: (path: string) => unknown) {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = handler(new URL(url).pathname);
    return body === 403
      ? new Response('', { status: 403 })
      : new Response(JSON.stringify(body));
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Bitbucket client', () => {
  it('reads reviewers per PR and keeps only the latest run per branch', async () => {
    stub((path) => {
      if (path.endsWith('/pipelines'))
        return {
          values: [
            run(4, 'main', 'SUCCESSFUL'),
            run(3, 'release/2.5', 'FAILED'),
            run(2, 'release/2.5', 'FAILED'),
            run(1, 'main', 'FAILED'),
          ],
        };
      if (path.endsWith('/pullrequests')) return { values: [{ id: 7 }] };
      if (path.endsWith('/pullrequests/7'))
        return {
          id: 7,
          state: 'OPEN',
          source: { branch: { name: 'feature/nova-1' } },
          participants: [{ role: 'REVIEWER', approved: false, user: { display_name: 'R' } }],
        };
      return {};
    });

    const result = await fetchBitbucketCloud([{ key: 'NOVA-1' } as never], 2, CONFIG);

    expect(result.status.dataCoverage).toBe(100);
    expect(result.pullRequests[0].reviewDataAvailable).toBe(true);
    expect(result.pipelines.map((p) => [p.branch, p.state, p.repeatedFailureCount])).toEqual([
      ['main', 'SUCCESSFUL', 0],
      ['release/2.5', 'FAILED', 2],
    ]);
  });

  it('names the missing scope on HTTP 403', async () => {
    stub(() => 403);
    const result = await fetchBitbucketCloud([], 2, CONFIG);
    expect(result.status.connectionStatus).toBe('permission_denied');
    expect(result.status.lastError).toContain('read:repository:bitbucket');
  });

  it('never calls Bitbucket and reports "not connected" without saved credentials', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    // Global env vars must not be used as a credential source.
    vi.stubEnv('BITBUCKET_API_TOKEN', 'developer-token');
    const result = await fetchBitbucketCloud([], 2, null);
    vi.unstubAllEnvs();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.status.connectionStatus).toBe('disconnected');
    expect(result.status.lastError).toContain('optional');
  });
});
