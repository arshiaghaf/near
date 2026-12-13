import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import assets from '../server/protected/asset-files.json' with { type: 'json' };

const projectRoot = process.cwd();
const destination = path.join(projectRoot, '.open-next', 'assets', '__bm_private');
await mkdir(destination, { recursive: true });
await Promise.all(Object.entries(assets).map(([assetId, filename]) => copyFile(
  path.join(projectRoot, 'protected-assets', 'monkey', filename),
  path.join(destination, `${assetId}.png`),
)));
