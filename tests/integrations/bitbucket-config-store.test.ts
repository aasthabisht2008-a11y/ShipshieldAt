import { beforeEach, describe, expect, it, vi } from 'vitest';

const data = new Map<string, unknown>();
const secrets = new Map<string, unknown>();

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => data.get(k),
    set: async (k: string, v: unknown) => void data.set(k, v),
    delete: async (k: string) => void data.delete(k),
    getSecret: async (k: string) => secrets.get(k),
    setSecret: async (k: string, v: unknown) => void secrets.set(k, v),
    deleteSecret: async (k: string) => void secrets.delete(k),
  },
}));

import {
  clearBitbucketConnection,
  getBitbucketConfig,
  getBitbucketConnectionSettings,
  parseRepositories,
  saveBitbucketConnection,
} from '../../src/backend/storage/bitbucketConfigStore';

const input = {
  workspace: 'acme',
  repositories: 'web, acme/api\napi',
  email: 'dev@acme.io',
  token: 'secret-token',
};

beforeEach(() => {
  data.clear();
  secrets.clear();
});

describe('Bitbucket per-installation config store', () => {
  it('parses, de-duplicates, and strips workspace prefixes from repositories', () => {
    expect(parseRepositories('web, acme/api\napi')).toEqual(['web', 'api']);
  });

  it('keeps the token in secret storage and never returns it to the UI', async () => {
    const saved = await saveBitbucketConnection(input);
    expect(saved).toEqual({
      workspace: 'acme',
      repositories: ['web', 'api'],
      email: 'dev@acme.io',
      tokenSaved: true,
    });
    expect(JSON.stringify([...data.values()])).not.toContain('secret-token');
    expect(secrets.get('bitbucket:token')).toBe('secret-token');
    expect(JSON.stringify(await getBitbucketConnectionSettings())).not.toContain('secret-token');
    expect((await getBitbucketConfig())?.token).toBe('secret-token');
  });

  it('keeps the existing token when the token field is left blank', async () => {
    await saveBitbucketConnection(input);
    await saveBitbucketConnection({ ...input, repositories: 'web', token: '' });
    expect((await getBitbucketConfig())?.token).toBe('secret-token');
    expect((await getBitbucketConfig())?.repositories).toEqual(['web']);
  });

  it('rejects bad input and a first save without a token', async () => {
    await expect(saveBitbucketConnection({ ...input, token: '' })).rejects.toThrow(/token/i);
    await expect(saveBitbucketConnection({ ...input, workspace: 'bad space!' })).rejects.toThrow(/workspace/i);
    await expect(saveBitbucketConnection({ ...input, email: 'nope' })).rejects.toThrow(/email/i);
    await expect(saveBitbucketConnection({ ...input, repositories: '' })).rejects.toThrow(/repository/i);
  });

  it('deletes both the settings and the token on disconnect', async () => {
    await saveBitbucketConnection(input);
    await clearBitbucketConnection();
    expect(await getBitbucketConfig()).toBeNull();
    expect(await getBitbucketConnectionSettings()).toBeNull();
    expect(secrets.size).toBe(0);
  });
});
