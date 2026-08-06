import { DatabaseSync, backup as sqliteBackup, type StatementSync } from "node:sqlite";

interface PragmaOptions {
  simple?: boolean;
}

/**
 * Small compatibility layer for the subset of better-sqlite3 used by the bot.
 * It keeps the existing synchronous store API while relying only on Node's
 * built-in SQLite implementation, so managed hosts do not need node-gyp or native
 * dependency install scripts.
 */
export class SqliteDatabase {
  private readonly database: DatabaseSync;

  constructor(filename: string, options: { timeout?: number } = {}) {
    this.database = new DatabaseSync(filename, {
      timeout: options.timeout ?? 5_000,
      enableForeignKeyConstraints: true,
    });
  }

  get open(): boolean {
    return this.database.isOpen;
  }

  exec(sql: string): this {
    this.database.exec(sql);
    return this;
  }

  prepare(sql: string): StatementSync {
    return this.database.prepare(sql);
  }

  pragma(source: string, options: PragmaOptions = {}): unknown {
    const sql = `PRAGMA ${source}`;
    if (!options.simple && source.includes("=")) {
      this.database.exec(sql);
      return undefined;
    }

    const row = this.database.prepare(sql).get() as Record<string, unknown> | undefined;
    if (options.simple) return row ? Object.values(row)[0] : undefined;
    return row;
  }

  transaction<Args extends unknown[], Result>(fn: (...args: Args) => Result): (...args: Args) => Result {
    return (...args: Args): Result => {
      this.database.exec("BEGIN IMMEDIATE");
      try {
        const result = fn(...args);
        this.database.exec("COMMIT");
        return result;
      } catch (error) {
        try {
          this.database.exec("ROLLBACK");
        } catch {
          // Preserve the original failure if rollback itself cannot run.
        }
        throw error;
      }
    };
  }

  async backup(destination: string): Promise<void> {
    await sqliteBackup(this.database, destination);
  }

  close(): void {
    if (this.database.isOpen) this.database.close();
  }
}
