import fs from 'node:fs';
import path from 'node:path';
import { measureBytes } from './buildMinifier';

export interface CopiedAssetStat {
  name: string;
  bytes: number;
  gzipBytes: number;
}

const FORBIDDEN_NAMES = new Set(['.env', '.env.local', '.config', '.config.std', '.git', 'node_modules']);

function copyDirRecursiveSafe(
  srcDir: string,
  destDir: string,
  relPrefix: string,
  stats: CopiedAssetStat[],
): void {
  if (!fs.existsSync(srcDir)) return;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink() || entry.name.startsWith('.') || FORBIDDEN_NAMES.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const relName = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copyDirRecursiveSafe(srcPath, destPath, relName, stats);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const buf = fs.readFileSync(srcPath);
      fs.writeFileSync(destPath, buf);
      const { bytes, gzipBytes } = measureBytes(buf.toString('latin1'));
      stats.push({ name: relName, bytes, gzipBytes });
    }
  }
}

export function bundleProjectAssets(projectDir: string, outDir: string): CopiedAssetStat[] {
  const stats: CopiedAssetStat[] = [];
  const assetsSrc = path.join(projectDir, 'assets');
  if (fs.existsSync(assetsSrc) && fs.statSync(assetsSrc).isDirectory()) {
    copyDirRecursiveSafe(assetsSrc, path.join(outDir, 'assets'), 'assets', stats);
  }
  const publicSrc = path.join(projectDir, 'public');
  if (fs.existsSync(publicSrc) && fs.statSync(publicSrc).isDirectory()) {
    copyDirRecursiveSafe(publicSrc, outDir, '', stats);
  }
  return stats;
}

export function readProjectInterfaceSources(projectDir: string, mainSource: string): string {
  const parts = [mainSource];
  const interfacesDir = path.join(projectDir, 'interfaces');
  if (fs.existsSync(interfacesDir) && fs.statSync(interfacesDir).isDirectory()) {
    const entries = fs.readdirSync(interfacesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.arx') || entry.isSymbolicLink()) continue;
      parts.push(fs.readFileSync(path.join(interfacesDir, entry.name), 'utf8'));
    }
  }
  return parts.join('\n\n');
}
