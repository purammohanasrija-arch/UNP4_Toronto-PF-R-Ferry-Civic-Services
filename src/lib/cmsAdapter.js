/**
 * Optional Headless CMS Adapter (Strapi / Contentful)
 *
 * Hydrates parks, recreation programs, and seasonal news/events from an external
 * Headless CMS when configured via environment variables, while falling back cleanly
 * to the built-in municipal catalog so zero-config deployments remain self-contained.
 */

export function getCmsConfig() {
  const strapiUrl = (process.env.STRAPI_URL || '').trim().replace(/\/+$/, '');
  const strapiToken = (process.env.STRAPI_API_TOKEN || '').trim();
  const contentfulSpaceId = (process.env.CONTENTFUL_SPACE_ID || '').trim();
  const contentfulToken = (process.env.CONTENTFUL_ACCESS_TOKEN || '').trim();
  const contentfulEnv = (process.env.CONTENTFUL_ENVIRONMENT || 'master').trim();

  if (strapiUrl) {
    return {
      provider: 'strapi',
      configured: true,
      strapiUrl,
      strapiToken,
    };
  }

  if (contentfulSpaceId && contentfulToken) {
    return {
      provider: 'contentful',
      configured: true,
      contentfulSpaceId,
      contentfulToken,
      contentfulEnv,
    };
  }

  return {
    provider: 'built-in',
    configured: false,
  };
}

async function fetchStrapiCollection(baseUrl, token, endpoint) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${baseUrl}/api/${endpoint}?pagination[pageSize]=100`, { headers });
  if (!res.ok) {
    throw new Error(`Strapi ${endpoint} returned HTTP ${res.status}`);
  }
  const payload = await res.json();
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  return rows.map((item) => (item?.attributes ? { id: String(item.id), ...item.attributes } : item));
}

async function fetchContentfulEntries(spaceId, env, token, contentType) {
  const url = `https://cdn.contentful.com/spaces/${encodeURIComponent(spaceId)}/environments/${encodeURIComponent(env)}/entries?content_type=${encodeURIComponent(contentType)}&limit=100`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Contentful ${contentType} returned HTTP ${res.status}`);
  }
  const payload = await res.json();
  const items = Array.isArray(payload?.items) ? payload.items : [];
  return items.map((entry) => ({
    id: entry?.sys?.id || '',
    ...(entry?.fields || {}),
  }));
}

export async function hydrateFromHeadlessCms({ parks, programs, newsEvents }) {
  const config = getCmsConfig();
  if (!config.configured) {
    return {
      provider: 'built-in',
      synced: false,
      counts: {
        parks: parks.length,
        programs: programs.length,
        newsEvents: newsEvents.length,
      },
      lastSyncedAt: null,
    };
  }

  try {
    let remoteParks = [];
    let remotePrograms = [];
    let remoteNews = [];

    if (config.provider === 'strapi') {
      [remoteParks, remotePrograms, remoteNews] = await Promise.all([
        fetchStrapiCollection(config.strapiUrl, config.strapiToken, 'parks').catch(() => []),
        fetchStrapiCollection(config.strapiUrl, config.strapiToken, 'programs').catch(() => []),
        fetchStrapiCollection(config.strapiUrl, config.strapiToken, 'news-events').catch(() => []),
      ]);
    } else if (config.provider === 'contentful') {
      [remoteParks, remotePrograms, remoteNews] = await Promise.all([
        fetchContentfulEntries(
          config.contentfulSpaceId,
          config.contentfulEnv,
          config.contentfulToken,
          'parkFacility'
        ).catch(() => []),
        fetchContentfulEntries(
          config.contentfulSpaceId,
          config.contentfulEnv,
          config.contentfulToken,
          'recreationProgram'
        ).catch(() => []),
        fetchContentfulEntries(
          config.contentfulSpaceId,
          config.contentfulEnv,
          config.contentfulToken,
          'newsEvent'
        ).catch(() => []),
      ]);
    }

    if (remoteParks.length > 0) parks.splice(0, parks.length, ...remoteParks);
    if (remotePrograms.length > 0) programs.splice(0, programs.length, ...remotePrograms);
    if (remoteNews.length > 0) newsEvents.splice(0, newsEvents.length, ...remoteNews);

    return {
      provider: config.provider,
      synced: true,
      counts: {
        parks: parks.length,
        programs: programs.length,
        newsEvents: newsEvents.length,
      },
      lastSyncedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      provider: config.provider,
      synced: false,
      error: err instanceof Error ? err.message : 'CMS sync failed; using built-in catalog.',
      counts: {
        parks: parks.length,
        programs: programs.length,
        newsEvents: newsEvents.length,
      },
      lastSyncedAt: null,
    };
  }
}
