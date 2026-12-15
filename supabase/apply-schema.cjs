const fs = require('fs');
const path = require('path');

let Client;
try {
    ({ Client } = require(path.join(__dirname, '..', 'server', 'node_modules', 'pg')));
} catch (e) {
    ({ Client } = require('pg'));
}

async function applySchema() {
    const dbUrl = process.argv[2] || process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
    if (!dbUrl || dbUrl.includes('[YOUR-DATABASE-PASSWORD]')) {
        console.error('❌ Please provide a valid PostgreSQL connection string (with the real database password).');
        console.error('Usage: node supabase/apply-schema.cjs "postgresql://user:password@host:5432/postgres"');
        process.exit(1);
    }

    const schemaPath = path.join(__dirname, 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');

    const client = new Client({
        connectionString: dbUrl,
        ssl: { rejectUnauthorized: false }
    });

    try {
        console.log('🔌 Connecting to Supabase PostgreSQL...');
        await client.connect();
        console.log('✅ Connected successfully.');

        console.log('🛠️ Executing supabase/schema.sql...');
        await client.query(sql);
        console.log('✅ Schema applied successfully.');

        const res = await client.query(`
            SELECT tablename
            FROM pg_tables
            WHERE schemaname = 'public'
            ORDER BY tablename;
        `);

        console.log(`\n📋 Tables in public schema (${res.rows.length}):`);
        res.rows.forEach((row, i) => {
            console.log(`  ${i + 1}. ${row.tablename}`);
        });
    } catch (err) {
        console.error('❌ Error applying schema:', err.message);
        process.exitCode = 1;
    } finally {
        await client.end().catch(() => {});
    }
}

applySchema();
