import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, GitPullRequest, Trash2 } from 'lucide-react';
import type {
  BitbucketConnectionInput,
  BitbucketConnectionSettings,
  BitbucketConnectionTestResult,
} from '../../shared/types/release';

export interface BitbucketConnectionController {
  /** True only inside a Jira site, where per-site settings can be stored. */
  available: boolean;
  connection: BitbucketConnectionSettings | null;
  onSave: (input: BitbucketConnectionInput) => Promise<BitbucketConnectionTestResult>;
  onTest: () => Promise<BitbucketConnectionTestResult>;
  onClear: () => Promise<void>;
}

const inputClass =
  'w-full px-3 py-2 rounded-md border border-slate-300 text-sm text-[#172033] bg-white';

export function BitbucketConnectionCard({
  available,
  connection,
  onSave,
  onTest,
  onClear,
}: BitbucketConnectionController) {
  const [workspace, setWorkspace] = useState('');
  const [repositories, setRepositories] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | 'clear' | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    const repos = Array.isArray(connection?.repositories) ? connection.repositories : [];
    setWorkspace(connection?.workspace ?? '');
    setRepositories(repos.join(', '));
    setEmail(connection?.email ?? '');
  }, [connection]);

  const run = async (
    kind: 'save' | 'test' | 'clear',
    action: () => Promise<{ ok: boolean; message: string } | void>
  ) => {
    setBusy(kind);
    setResult(null);
    try {
      const outcome = await action();
      if (outcome) setResult(outcome);
      if (kind !== 'test') setToken('');
    } catch (err) {
      setResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Something went wrong.',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
      <div className="flex items-start gap-3">
        <GitPullRequest className="w-4 h-4 mt-0.5 text-[#6366F1]" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold text-[#172033]">
            Bitbucket Cloud connection (optional)
          </h2>
          <p className="text-xs text-[#667085]">
            Add your own read-only Bitbucket API token to include pull requests and pipelines in
            release scores. Saved for this Atlassian site only; the token is kept in Forge secret
            storage and is never shown again.
          </p>
        </div>
      </div>

      {!available && (
        <div className="px-3.5 py-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Open ShipShield inside a Jira site to connect Bitbucket. Standalone preview uses demo
          data only.
        </div>
      )}

      {result && (
        <div
          role="status"
          className={`flex items-start gap-2 px-3.5 py-2.5 rounded-md border text-xs ${
            result.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {result.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
          )}
          <span>{result.message}</span>
        </div>
      )}

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run('save', () =>
            onSave({ workspace, repositories, email, token: token || undefined })
          );
        }}
      >
        <fieldset disabled={!available || busy !== null} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bb-workspace" className="block text-xs font-medium text-[#475467] mb-1">
                Workspace ID
              </label>
              <input
                id="bb-workspace"
                className={inputClass}
                value={workspace}
                onChange={(e) => setWorkspace(e.target.value)}
                placeholder="my-workspace"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="bb-repos" className="block text-xs font-medium text-[#475467] mb-1">
                Repositories (comma separated)
              </label>
              <input
                id="bb-repos"
                className={inputClass}
                value={repositories}
                onChange={(e) => setRepositories(e.target.value)}
                placeholder="web-app, api-service"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="bb-email" className="block text-xs font-medium text-[#475467] mb-1">
                Atlassian account email
              </label>
              <input
                id="bb-email"
                type="email"
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="bb-token" className="block text-xs font-medium text-[#475467] mb-1">
                API token
              </label>
              <input
                id="bb-token"
                type="password"
                className={inputClass}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={connection?.tokenSaved ? 'Saved. Leave blank to keep it.' : 'Paste token'}
                autoComplete="new-password"
              />
            </div>
          </div>

          <p className="text-xs text-[#667085]">
            Create the token at id.atlassian.com → Security → API tokens → "Create API token with
            scopes" → Bitbucket, with read access to Repositories, Pull requests, and Pipelines
            only. The token owner must be able to open the listed repositories.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {busy === 'save' ? 'Saving and testing...' : 'Save & test connection'}
            </button>
            {connection && (
              <>
                <button
                  type="button"
                  onClick={() => void run('test', onTest)}
                  className="px-4 py-2 rounded-md border border-slate-300 text-xs font-semibold text-[#172033] cursor-pointer disabled:opacity-60"
                >
                  {busy === 'test' ? 'Testing...' : 'Test connection'}
                </button>
                <button
                  type="button"
                  onClick={() => void run('clear', async () => {
                    await onClear();
                    return { ok: true, message: 'Bitbucket disconnected and token deleted.' };
                  })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-red-200 text-xs font-semibold text-red-700 cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Disconnect &amp; delete token</span>
                </button>
              </>
            )}
          </div>
        </fieldset>
      </form>
    </section>
  );
}
