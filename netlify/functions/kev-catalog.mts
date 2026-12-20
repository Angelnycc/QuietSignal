import { fetchPublicCatalog } from '../../intelligence/fetch-public'

// This endpoint is shared by the two public sites. It only returns the
// validated public edition. The browser compares it to its last good copy.
export default async function catalogResponse(request: Request) {
  const headers = {
    'Access-Control-Allow-Origin': 'https://angelnycc.github.io',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  }
  if (request.method !== 'GET' || new URL(request.url).search)
    return new Response(null, { status: 400, headers })
  try {
    const next = await fetchPublicCatalog(fetch, 12000)
    return Response.json(next, {
      headers: { ...headers, 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=300' },
    })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
