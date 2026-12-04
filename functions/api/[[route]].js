// Cloudflare Pages copy: one backend. Every /api/* call is proxied to the
// canonical Vercel deployment, which owns the AI Gateway, Blob storage and crons.
const ORIGIN = 'https://plugged-in-nikkimasanis-projects.vercel.app';

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.PLUGGED_API_ORIGIN || ORIGIN);
  const init = { method: request.method, headers: new Headers(request.headers), redirect: 'follow' };
  init.headers.delete('host');
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer();
  const res = await fetch(target, init);
  const headers = new Headers(res.headers);
  headers.set('x-plugged-in-proxy', 'cloudflare');
  return new Response(res.body, { status: res.status, headers });
}
