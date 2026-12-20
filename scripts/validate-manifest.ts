import fs from 'node:fs';
import path from 'node:path';
import { load as loadYaml } from 'js-yaml';

interface ForgeManifest {
  app?: {
    id?: string;
    runtime?: { name?: string };
    rovo?: { tag?: string; description?: string; keywords?: string[] };
  };
  modules?: Record<string, Array<Record<string, unknown>>>;
  resources?: Array<{ key?: string; path?: string }>;
  permissions?: { scopes?: string[] };
}

export function validateForgeManifest(manifestPath = path.resolve(process.cwd(), 'manifest.yml')): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!fs.existsSync(manifestPath)) {
    return { valid: false, errors: [`Missing manifest.yml at ${manifestPath}`], warnings };
  }

  const raw = fs.readFileSync(manifestPath, 'utf8');
  const doc = loadYaml(raw) as ForgeManifest;

  if (!doc || typeof doc !== 'object') {
    return { valid: false, errors: ['manifest.yml did not parse into an object'], warnings };
  }

  if (!doc.app?.id) errors.push('Missing app.id');
  if (doc.app?.id?.includes('00000000-0000-0000-0000-000000000000')) {
    warnings.push('app.id uses placeholder UUID — run `forge register` before deploying.');
  }
  if (!doc.app?.runtime?.name) errors.push('Missing app.runtime.name');

  const modules = doc.modules ?? {};
  const functions = new Set((modules.function ?? []).map((f) => String(f.key)));
  const actions = new Set((modules.action ?? []).map((a) => String(a.key)));
  const resources = new Set((doc.resources ?? []).map((r) => String(r.key)));

  for (const page of [...(modules['jira:projectPage'] ?? []), ...(modules['jira:globalPage'] ?? [])]) {
    if (!resources.has(String(page.resource))) {
      errors.push(`Jira module ${String(page.key)} references missing resource '${String(page.resource)}'`);
    }
    const resolver = page.resolver as { function?: string } | undefined;
    if (!resolver?.function || !functions.has(resolver.function)) {
      errors.push(`Jira module ${String(page.key)} references missing resolver function '${resolver?.function ?? ''}'`);
    }
  }

  for (const action of modules.action ?? []) {
    if (!functions.has(String(action.function))) {
      errors.push(`Action '${String(action.key)}' references missing function '${String(action.function)}'`);
    }
  }

  for (const agent of modules['rovo:agent'] ?? []) {
    const agentActions = (agent.actions as string[] | undefined) ?? [];
    for (const actionKey of agentActions) {
      if (!actions.has(actionKey)) {
        errors.push(`Rovo agent '${String(agent.key)}' references undefined action '${actionKey}'`);
      }
    }
  }

  const mcpModules = modules['rovo:mcp'] ?? [];
  if (mcpModules.length > 1) {
    errors.push('Forge allows at most one rovo:mcp module per app');
  }
  if (mcpModules.length === 1) {
    if (!doc.app?.rovo?.tag || !doc.app?.rovo?.description) {
  errors.push('app.rovo.tag and app.rovo.description are required when rovo:mcp is declared');
}
    const tools = (mcpModules[0].tools as string[] | undefined) ?? [];
    for (const toolKey of tools) {
      if (!actions.has(toolKey)) {
        errors.push(`rovo:mcp tool '${toolKey}' does not match any modules.action key`);
      }
    }
  }

  const scopes = doc.permissions?.scopes ?? [];
  const hasSiteScope = scopes.some((s) => s.includes('jira') || s.includes('confluence'));
  const hasBitbucketWorkspaceScope = scopes.some((s) => s.includes(':bitbucket'));
  if (hasSiteScope && hasBitbucketWorkspaceScope) {
    errors.push('Forge forbids combining Bitbucket workspace scopes with Jira/Confluence site scopes in one manifest');
  }

  return { valid: errors.length === 0, errors, warnings };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = validateForgeManifest();
  console.log('Manifest validation:', result);
  if (!result.valid) process.exit(1);
}
