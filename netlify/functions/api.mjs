/**
 * Netlify web-function adapter for the existing ReplyPilot Request/Response API.
 * All user and admin routes remain implemented in api/index.js.
 */
import { GET, POST } from '../../api/index.js';

export default async function handler(request) {
  let response;
  if (request.method === 'GET') response = await GET(request);
  else if (request.method === 'POST') response = await POST(request);
  else response = Response.json({ok:false,error:'Method not allowed.'}, {status:405,headers:{allow:'GET, POST'}});

  // These headers must be applied to the FUNCTION response. Netlify TOML
  // static [[headers]] rules do not apply to serverless API responses.
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, {status:response.status,headers});
}

export const config = {path:'/api'};
