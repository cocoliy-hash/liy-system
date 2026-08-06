import { DatabaseSync, backup as sqliteBackup } from "node:sqlite";
/**
 * Small compatibility layer for the subset of better-sqlite3 used by the bot.
 * It keeps the existing synchronous store API while relying only on Node's
 * built-in SQLite implementation, so managed hosts do not need node-gyp or native
 * dependency install scripts.
 */
export class SqliteDatabase {
    database;
    constructor(filename, options = {}) {
        this.database = new DatabaseSync(filename, {
            timeout: options.timeout ?? 5_000,
            enableForeignKeyConstraints: true,
        });
    }
    get open() {
        return this.database.isOpen;
    }
    exec(sql) {
        this.database.exec(sql);
        return this;
    }
    prepare(sql) {
        return this.database.prepare(sql);
    }
    pragma(source, options = {}) {
        const sql = `PRAGMA ${source}`;
        if (!options.simple && source.includes("=")) {
            this.database.exec(sql);
            return undefined;
        }
        const row = this.database.prepare(sql).get();
        if (options.simple)
            return row ? Object.values(row)[0] : undefined;
        return row;
    }
    transaction(fn) {
        return (...args) => {
            this.database.exec("BEGIN IMMEDIATE");
            try {
                const result = fn(...args);
                this.database.exec("COMMIT");
                return result;
            }
            catch (error) {
                try {
                    this.database.exec("ROLLBACK");
                }
                catch {
                    // Preserve the original failure if rollback itself cannot run.
                }
                throw error;
            }
        };
    }
    async backup(destination) {
        await sqliteBackup(this.database, destination);
    }
    close() {
        if (this.database.isOpen)
            this.database.close();
    }
}
//# sourceMappingURL=sqlite.js.map