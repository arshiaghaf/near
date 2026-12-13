import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveRequestAuthority } from '@/server/identity/authority';
import { noStoreHeaders } from '@/server/identity/request';
import { getProtectedAssetBinding } from '@/server/identity/runtime';
import {
  isProtectedAssetId,
  protectedAssetFiles,
} from '@/server/protected/presentation';

export const dynamic = 'force-dynamic';

const unavailable = () => new Response('Not found', {
  status: 404,
  headers: noStoreHeaders('text/plain; charset=utf-8'),
});

async function serve(
  request: Request,
  context: { params: Promise<{ assetId: string }> },
  includeBody: boolean,
) {
  const authority = await resolveRequestAuthority(request);
  if (!authority.authorized) return unavailable();
  const { assetId } = await context.params;
  if (!isProtectedAssetId(assetId)) return unavailable();
  const headers = noStoreHeaders('image/png');
  const binding = getProtectedAssetBinding();
  if (process.env.NODE_ENV !== 'development' && binding) {
    const asset = await binding.fetch(
      new Request(`https://assets.invalid/__bm_private/${assetId}.png`, {
        method: includeBody ? 'GET' : 'HEAD',
      }),
    );
    if (!asset.ok) return unavailable();
    // Forward only the body and its length, never the asset binding's cache headers.
    const length = asset.headers.get('Content-Length');
    if (length !== null) headers.set('Content-Length', length);
    return new Response(includeBody ? asset.body : null, { headers });
  }

  try {
    const bytes = await readFile(path.join(
      process.cwd(),
      'protected-assets',
      'monkey',
      protectedAssetFiles[assetId],
    ));
    headers.set('Content-Length', String(bytes.byteLength));
    return new Response(includeBody ? bytes : null, { headers });
  } catch {
    return unavailable();
  }
}

export function GET(
  request: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  return serve(request, context, true);
}

export function HEAD(
  request: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  return serve(request, context, false);
}
