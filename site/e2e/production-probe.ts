import { readFileSync } from 'node:fs';
import { request as requestHttps } from 'node:https';
import type { Request } from '@playwright/test';

const origin = 'https://app.owner-domain.net';
type Options = { headers?: Record<string, string>; data?: unknown; body?: Buffer };
type Probe = {
  body(): Promise<Buffer>;
  headers(): Record<string, string>;
  ok(): boolean;
  status(): number;
  text(): Promise<string>;
};

async function send(method: string, input: string, options: Options = {}, redirects = 0): Promise<Probe> {
  const target = new URL(input, origin);
  if (target.origin !== origin) throw new Error('Production test probes are restricted to the synthetic origin.');
  const port = Number(process.env.NEAR_TEST_TLS_PORT);
  const certificate = process.env.NEAR_TEST_TLS_CERTIFICATE;
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !certificate) {
    throw new Error('Use the owned production runtime runner.');
  }
  const headers: Record<string, string> = { ...options.headers, host: target.host };
  const body = options.body ?? (options.data === undefined ? undefined : Buffer.from(JSON.stringify(options.data)));
  if (body && options.data !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (body) headers['content-length'] = String(body.length);
  const result = await new Promise<{ status: number; headers: Record<string, string>; body: Buffer }>((resolve, reject) => {
    // Plain direct HTTPS avoids Node 24.24.0's pre-handshake CONNECT agent reset
    // (nodejs/node#68144). Only this per-run certificate is trusted; no DNS or proxy.
    const request = requestHttps({
      hostname: '127.0.0.1', port, servername: target.hostname,
      ca: readFileSync(certificate), method, headers, agent: false,
      path: target.pathname + target.search,
    }, response => {
      const chunks: Buffer[] = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => resolve({
        status: response.statusCode ?? 0,
        headers: Object.fromEntries(Object.entries(response.headers)
          .flatMap(([key, value]) => value === undefined ? [] : [[key, Array.isArray(value) ? value.join(', ') : value]])),
        body: Buffer.concat(chunks),
      }));
    });
    request.setTimeout(10_000, () => request.destroy(new Error('The synthetic HTTPS probe timed out.')));
    request.on('error', reject);
    request.end(body);
  });
  if ((method === 'GET' || method === 'HEAD') && [301, 302, 303, 307, 308].includes(result.status) && result.headers.location) {
    if (redirects === 5) throw new Error('Too many redirects in the synthetic HTTPS probe.');
    return send(method, new URL(result.headers.location, target).href, options, redirects + 1);
  }
  return {
    body: async () => result.body,
    headers: () => result.headers,
    ok: () => result.status >= 200 && result.status < 300,
    status: () => result.status,
    text: async () => result.body.toString('utf8'),
  };
}

export const probe = {
  get: (input: string, options?: Options) => send('GET', input, options),
  head: (input: string, options?: Options) => send('HEAD', input, options),
  post: (input: string, options?: Options) => send('POST', input, options),
};

export async function forwardBeforeDropping(request: Request) {
  const headers = await request.allHeaders();
  const response = await send(request.method(), request.url(), {
    headers,
    body: request.postDataBuffer() ?? undefined,
  });
  return response;
}
