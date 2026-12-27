import { LevelCode } from "../domain/models/content";
import { CatalogueResult } from "./ports";

export interface CatalogueSources {
  remote(level: LevelCode): Promise<CatalogueResult | null>;
  readCache(level: LevelCode): Promise<CatalogueResult | null>;
  writeCache(level: LevelCode, result: CatalogueResult): Promise<void>;
  bundled(level: LevelCode): CatalogueResult;
}

/**
 * One loader is one run of the app. A level loads from the cache, or the bundle when the cache is missing or
 * unreadable, and keeps that result for the whole run, so the network is never waited for and nothing changes
 * under an open screen. The published catalogue is fetched in the background and only written to the cache,
 * for the next launch. A level is fetched once per run unless the fetch or the cache write fails.
 */
export function createCatalogueLoader(sources: CatalogueSources) {
  const local = new Map<LevelCode, Promise<CatalogueResult>>();
  const fetched = new Set<LevelCode>();

  async function readLocal(level: LevelCode): Promise<CatalogueResult> {
    try {
      const cached = await sources.readCache(level);
      if (cached) return { ...cached, source: "cache" };
    } catch {
      // A missing or unreadable cache falls back to the shipped catalogue.
    }
    return sources.bundled(level);
  }

  async function refresh(level: LevelCode): Promise<void> {
    if (fetched.has(level)) return;
    fetched.add(level);
    try {
      const remote = await sources.remote(level);
      if (remote) await sources.writeCache(level, remote);
    } catch {
      fetched.delete(level);
    }
  }

  return async (level: LevelCode): Promise<CatalogueResult> => {
    if (!local.has(level)) local.set(level, readLocal(level));
    const result = await local.get(level)!;
    void refresh(level);
    return result;
  };
}
