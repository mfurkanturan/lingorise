import { BackupSharePort, Clock, LocalProgressRepository } from "./ports";

export const BACKUP_VERSION = "2.2.0";
export function createDataManagement(local: LocalProgressRepository, backup: BackupSharePort, clock: Clock) {
  async function exportUserDataJSON() {
    const exportedAt = new Date(clock.wallNow()).toISOString();
    return JSON.stringify({ version: BACKUP_VERSION, exportedAt, data: await local.load() }, null, 2);
  }
  return {
    exportUserDataJSON,
    async importUserDataJSON(json: string) {
      try {
        const parsed = JSON.parse(json);
        // The backup's counter source belongs to the installation that made it.
        // Restored here, this copy counts under a source of its own, so XP
        // earned on both devices still adds up; the per-source totals stay.
        const { counterSource: _counterSource, ...data } = parsed.data || parsed;
        await local.save(data);
        return await local.load();
      } catch {
        throw new Error("Geçersiz yedekleme dosyası formatı.");
      }
    },
    async exportBackup() {
      const json = await exportUserDataJSON();
      return await backup.export(json) ? null : json;
    },
  };
}
