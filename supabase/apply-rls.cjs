const fs = require('fs');
const path = require('path');
require(path.join(__dirname, '..', 'server', 'node_modules', 'dotenv')).config({ path: path.join(__dirname, '..', 'server', '.env') });
const { Client } = require(path.join(__dirname, '..', 'server', 'node_modules', 'pg'));

async function main() {
    const dbUrl = process.argv[2] || process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
    if (!dbUrl || dbUrl.includes('[YOUR-DATABASE-PASSWORD]')) {
        console.error('❌ Missing DATABASE_URL');
        process.exit(1);
    }
    const sql = fs.readFileSync(path.join(__dirname, 'rls_and_realtime.sql'), 'utf8');
    const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
    await client.connect();
    await client.query(sql);
    const rls = await client.query("SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
    const pol = await client.query("SELECT tablename, policyname FROM pg_policies WHERE schemaname='public'");
    const rt = await client.query("SELECT tablename FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public'");
    console.log('✅ RLS enabled tables:', rls.rows.filter(r => r.rowsecurity).length, '/', rls.rows.length);
    console.log('✅ Active policies:', pol.rows.length);
    console.log('✅ Realtime enabled tables:', rt.rows.length);
    await client.end();
}
main().catch(err => { console.error('❌ Error:', err.message); process.exit(1); });
