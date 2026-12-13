import type { APIRoute } from 'astro';

export const prerender = false;

const WORKFLOW_API =
  'https://api.github.com/repos/EverMDesign/FJ-Solar-Products/actions/workflows/sync-products-daily.yml';
const COOLDOWN_MS = 3 * 60 * 1000;

const reply = (status: number, body: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Starts the product sync workflow on demand. Same gate as the banner page: the GHL location ID.
export const POST: APIRoute = async ({ request }) => {
  const LOCATION_ID = import.meta.env.LOCATION_ID;
  const GITHUB_SYNC_TOKEN = import.meta.env.GITHUB_SYNC_TOKEN;

  const body = await request.json().catch(() => ({}));
  if (!LOCATION_ID || body.locationId !== LOCATION_ID) {
    return reply(403, { error: 'Not authorized.' });
  }
  if (!GITHUB_SYNC_TOKEN) {
    return reply(500, { error: 'Sync is not connected yet. Ask your developer to finish setup.' });
  }

  const headers = {
    Authorization: `Bearer ${GITHUB_SYNC_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'website-sync-button',
  };

  try {
    // The last run doubles as the cooldown, so nothing needs to be stored here.
    const runsRes = await fetch(`${WORKFLOW_API}/runs?per_page=1`, { headers });
    if (!runsRes.ok) throw new Error(`List runs ${runsRes.status}: ${await runsRes.text()}`);
    const last = (await runsRes.json()).workflow_runs?.[0];
    if (last && (last.status !== 'completed' || Date.now() - Date.parse(last.created_at) < COOLDOWN_MS)) {
      return reply(429, { error: 'An update was just started. Wait a few minutes, then try again.' });
    }

    const res = await fetch(`${WORKFLOW_API}/dispatches`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ref: 'main' }),
    });
    if (!res.ok) throw new Error(`Dispatch ${res.status}: ${await res.text()}`);
  } catch (err) {
    console.error('Manual product sync failed:', err);
    return reply(502, { error: 'Could not start the update. Try again.' });
  }

  return reply(200, { message: 'Update started. Your changes should be live in about 5 minutes.' });
};
