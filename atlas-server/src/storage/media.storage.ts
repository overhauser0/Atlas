// atlas-server/src/storage/media.storage.ts

import fs from 'node:fs/promises';
import path from 'node:path';

export interface MediaStorage {
  write(relativePath: string, buffer: Buffer): Promise<void>;
  read(relativePath: string): Promise<Buffer>;
  delete(relativePath: string): Promise<void>;
}

const getDefaultStorageDir = (): string =>
  path.resolve(process.env.MEDIA_STORAGE_DIR?.trim() || path.join(process.cwd(), 'uploads'));

/** ローカルファイルシステム上にメディアファイルを保存・読み出しするアダプタ。 */
export class LocalFsMediaStorage implements MediaStorage {
  private readonly baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = path.resolve(baseDir || getDefaultStorageDir());
  }

  resolveSafePath(relativePath: string): string {
    if (!relativePath || path.isAbsolute(relativePath) || relativePath.includes('\0')) {
      throw new Error(`Invalid storage path: ${relativePath}`);
    }
    const resolved = path.resolve(this.baseDir, relativePath);
    const relative = path.relative(this.baseDir, resolved);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error(`Storage path escapes base directory: ${relativePath}`);
    }
    return resolved;
  }

  async write(relativePath: string, buffer: Buffer): Promise<void> {
    const fullPath = this.resolveSafePath(relativePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);
  }

  async read(relativePath: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(relativePath);
    return await fs.readFile(fullPath);
  }

  async delete(relativePath: string): Promise<void> {
    const fullPath = this.resolveSafePath(relativePath);
    try {
      await fs.unlink(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        throw error;
      }
    }
  }
}

export const defaultMediaStorage: MediaStorage = new LocalFsMediaStorage();
