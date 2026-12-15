const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "server", ".env") });
const sqlite3 = require(path.join(__dirname, "..", "server", "node_modules", "sqlite3")).verbose();
const { PostgresAdapter, TABLE_COLUMNS } = require(path.join(__dirname, "..", "server", "db-postgres"));

const ALLOWED_TABLES = Object.keys(TABLE_COLUMNS);

function allSqlite(db, sql) {
    return new Promise((resolve, reject) => {
        db.all(sql, [], (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

async function main() {
    const dbUrl = process.argv[2] || process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
    if (!dbUrl || dbUrl.includes("[YOUR-DATABASE-PASSWORD]")) {
        console.error("❌ Please configure DATABASE_URL in server/.env or pass it as an argument.");
        process.exit(1);
    }

    const sqlitePath = path.join(__dirname, "..", "server", "mediahive-clean.db");
    if (!fs.existsSync(sqlitePath)) {
        console.error("❌ Local SQLite file not found:", sqlitePath);
        process.exit(1);
    }

    // 1. Create local backup (.db + .json) in server/backups/
    const backupsDir = path.join(__dirname, "..", "server", "backups");
    if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const dbBackupPath = path.join(backupsDir, `pre_cloud_backup_${stamp}.db`);
    const jsonBackupPath = path.join(backupsDir, `pre_cloud_backup_${stamp}.json`);

    fs.copyFileSync(sqlitePath, dbBackupPath);
    console.log("💾 Local DB file backed up to:", dbBackupPath);

    const sqliteDb = new sqlite3.Database(sqlitePath, sqlite3.OPEN_READONLY);
    const pgDb = new PostgresAdapter(dbUrl);

    try {
        const health = await pgDb.healthCheck();
        if (!health.connected) {
            throw new Error("Cannot connect to Supabase: " + health.error);
        }
        console.log(`☁️ Connected to Supabase (${health.latencyMs} ms)`);

        const exportJson = { meta: { exportedAt: new Date().toISOString(), source: "mediahive-clean.db" }, tables: {}, kvStore: {} };
        let totalRows = 0;

        for (const table of ALLOWED_TABLES) {
            let rows = [];
            try {
                rows = await allSqlite(sqliteDb, `SELECT * FROM ${table}`);
            } catch (e) {
                console.warn(`⚠️ Skipping missing local table ${table}:`, e.message);
                continue;
            }
            exportJson.tables[table] = rows;
            for (const row of rows) {
                await pgDb.upsertRow(table, row);
                totalRows++;
            }
            if (rows.length > 0) {
                console.log(`  ✅ ${table}: uploaded ${rows.length} rows`);
            }
        }

        // KV Store
        let kvRows = [];
        try {
            kvRows = await allSqlite(sqliteDb, "SELECT key, value FROM kv_store");
        } catch (e) {}

        for (const kv of kvRows) {
            let parsed = kv.value;
            try { parsed = JSON.parse(kv.value); } catch (e) {}
            exportJson.kvStore[kv.key] = parsed;
            await pgDb.setKv(kv.key, parsed);
            console.log(`  ✅ kv_store[${kv.key}]: uploaded`);
        }

        fs.writeFileSync(jsonBackupPath, JSON.stringify(exportJson, null, 2), "utf8");
        console.log("📄 Local JSON backup saved to:", jsonBackupPath);
        console.log(`\n🎉 Migration complete! Total SQL rows uploaded: ${totalRows}, KV keys: ${kvRows.length}`);
    } finally {
        sqliteDb.close();
        await pgDb.close();
    }
}

main().catch((err) => {
    console.error("❌ Migration failed:", err);
    process.exit(1);
});
