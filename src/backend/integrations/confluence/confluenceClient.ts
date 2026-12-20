import api, { route } from '@forge/api';
import type { IntegrationStatus, NormalizedConfluenceDoc } from '../../../shared/types/release';
import {
  classifyConfluenceDocType,
  extractIssueKeysFromText,
  extractVersionMention,
} from '../../engine/normalization';

export interface ConfluenceFetchResult {
  docs: NormalizedConfluenceDoc[];
  status: IntegrationStatus;
}

export async function fetchConfluenceReleaseDocs(
  projectKey: string,
  versionName: string,
  siteBaseUrl?: string
): Promise<ConfluenceFetchResult> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanVersion = versionName.replace(/"/g, '').trim();
  const cleanProject = projectKey.replace(/"/g, '').trim();

  // Conservative CQL matching requiring both release version text or project release doc keywords
  const cql = `type = "page" AND (title ~ "${cleanVersion}" OR text ~ "${cleanVersion}") AND (title ~ "release" OR title ~ "test" OR title ~ "known" OR title ~ "deploy" OR title ~ "${cleanProject}") ORDER BY lastmodified DESC`;

  try {
    const res = await api
      .asUser()
      .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=15&expand=space,version,body.view`, {
        headers: { Accept: 'application/json' },
      });

    if (res.status === 401 || res.status === 403) {
      return {
        docs: [],
        status: {
          platform: 'confluence',
          label: 'Confluence Cloud',
          connectionStatus: 'permission_denied',
          permissionStatus: 'denied',
          lastSuccessfulSync: null,
          lastError: `Confluence search permission denied (HTTP ${res.status}).`,
          dataCoverage: 0,
          freshnessMinutes: null,
          sourceMechanism: '@forge/api asUser().requestConfluence CQL',
        },
      };
    }

    if (!res.ok) {
      return {
        docs: [],
        status: {
          platform: 'confluence',
          label: 'Confluence Cloud',
          connectionStatus: 'error',
          permissionStatus: 'not_configured',
          lastSuccessfulSync: null,
          lastError: `Confluence API returned HTTP ${res.status}.`,
          dataCoverage: 0,
          freshnessMinutes: null,
          sourceMechanism: '@forge/api asUser().requestConfluence CQL',
        },
      };
    }

    const payload = (await res.json()) as {
      results?: Array<{
        id?: string;
        title?: string;
        space?: { key?: string };
        version?: { when?: string };
        body?: { view?: { value?: string } };
        _links?: { webui?: string };
      }>;
    };

    const docs: NormalizedConfluenceDoc[] = [];
    for (const item of payload.results ?? []) {
      if (!item.id || !item.title) continue;
      const htmlBody = item.body?.view?.value ?? '';
      const plainText = htmlBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const updatedIso = item.version?.when ?? nowIso;
      const updatedMs = Date.parse(updatedIso);
      const daysSinceUpdated = Number.isFinite(updatedMs)
        ? Math.max(0, Math.round((nowMs - updatedMs) / 86_400_000))
        : 0;

      docs.push({
        id: String(item.id),
        title: item.title,
        spaceKey: item.space?.key ?? 'UNKNOWN',
        docType: classifyConfluenceDocType(item.title),
        versionMentioned: extractVersionMention(`${item.title} ${plainText.slice(0, 800)}`),
        mentionedIssueKeys: extractIssueKeysFromText(`${item.title} ${plainText}`, cleanProject),
        lastUpdatedAt: updatedIso,
        daysSinceUpdated,
        url:
          siteBaseUrl && item._links?.webui
            ? `${siteBaseUrl.replace(/\/$/, '')}/wiki${item._links.webui}`
            : undefined,
        excerpt: plainText.slice(0, 240),
      });
    }

    return {
      docs,
      status: {
        platform: 'confluence',
        label: 'Confluence Cloud',
        connectionStatus: 'connected',
        permissionStatus: 'granted',
        lastSuccessfulSync: nowIso,
        lastError: null,
        dataCoverage: 100,
        freshnessMinutes: 0,
        sourceMechanism: '@forge/api asUser().requestConfluence CQL',
      },
    };
  } catch (error) {
    return {
      docs: [],
      status: {
        platform: 'confluence',
        label: 'Confluence Cloud',
        connectionStatus: 'error',
        permissionStatus: 'not_configured',
        lastSuccessfulSync: null,
        lastError: error instanceof Error ? error.message : 'Confluence search failed',
        dataCoverage: 0,
        freshnessMinutes: null,
        sourceMechanism: '@forge/api asUser().requestConfluence CQL',
      },
    };
  }
}
