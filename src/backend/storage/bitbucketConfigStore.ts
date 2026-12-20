import { kvs } from '@forge/kvs';
import type { BitbucketConfig } from '../integrations/bitbucket/bitbucketClient';
import type {
  BitbucketConnectionInput,
  BitbucketConnectionSettings,
} from '../../shared/types/release';

// Forge storage is isolated per app installation, so everything stored here
// belongs to one Atlassian site only. The token goes into Forge secret storage
// and is never returned to the browser.
const CONNECTION_KEY = 'bitbucket:connection';
const TOKEN_KEY = 'bitbucket:token';

const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_REPOSITORIES = 10;

interface StoredConnection {
  workspace: string;
  repositories: string[];
  email: string;
}

export function parseRepositories(value: string | string[]): string[] {
  const parts = Array.isArray(value) ? value : value.split(/[\s,;]+/);
  const slugs = parts
    .map((part) => part.trim())
    // Accept "workspace/repo" as well as "repo".
    .map((part) => part.split('/').filter(Boolean).pop() ?? '')
    .filter(Boolean);
  return [...new Set(slugs)];
}

export function validateConnectionInput(
  input: BitbucketConnectionInput,
  hasStoredToken: boolean
): { connection: StoredConnection; token?: string } {
  const workspace = (input.workspace ?? '').trim();
  const email = (input.email ?? '').trim();
  const repositories = parseRepositories(input.repositories ?? '');
  const token = (input.token ?? '').trim();

  if (!SLUG.test(workspace)) {
    throw new Error('Enter a valid Bitbucket workspace ID (letters, numbers, dots, dashes, underscores).');
  }
  if (repositories.length === 0) {
    throw new Error('Enter at least one repository name.');
  }
  if (repositories.length > MAX_REPOSITORIES) {
    throw new Error(`Track at most ${MAX_REPOSITORIES} repositories.`);
  }
  if (!repositories.every((slug) => SLUG.test(slug))) {
    throw new Error('Repository names may only contain letters, numbers, dots, dashes, and underscores.');
  }
  if (!EMAIL.test(email)) {
    throw new Error('Enter the Atlassian account email that owns the API token.');
  }
  if (!token && !hasStoredToken) {
    throw new Error('Paste a Bitbucket API token to connect.');
  }

  return {
    connection: { workspace, repositories, email },
    token: token || undefined,
  };
}

async function readToken(): Promise<string | null> {
  const token = await kvs.getSecret<string>(TOKEN_KEY);
  return token ? String(token) : null;
}

/** Full configuration including the token. Backend use only. */
export async function getBitbucketConfig(): Promise<BitbucketConfig | null> {
  const [connection, token] = await Promise.all([
    kvs.get<StoredConnection>(CONNECTION_KEY),
    readToken(),
  ]);
  if (!connection || !token) return null;
  return { ...connection, token };
}

/** Safe view for the UI: says whether a token exists, never what it is. */
export async function getBitbucketConnectionSettings(): Promise<BitbucketConnectionSettings | null> {
  const [connection, token] = await Promise.all([
    kvs.get<StoredConnection>(CONNECTION_KEY),
    readToken(),
  ]);
  if (!connection) return null;
  return { ...connection, tokenSaved: Boolean(token) };
}

export async function saveBitbucketConnection(
  input: BitbucketConnectionInput
): Promise<BitbucketConnectionSettings> {
  const hasStoredToken = Boolean(await readToken());
  const { connection, token } = validateConnectionInput(input, hasStoredToken);

  if (token) await kvs.setSecret(TOKEN_KEY, token);
  await kvs.set(CONNECTION_KEY, connection);

  return { ...connection, tokenSaved: true };
}

export async function clearBitbucketConnection(): Promise<void> {
  await kvs.delete(CONNECTION_KEY);
  await kvs.deleteSecret(TOKEN_KEY);
}
