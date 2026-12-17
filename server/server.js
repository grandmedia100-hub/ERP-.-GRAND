require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const { PostgresAdapter } = require("./db-postgres");

const app = express();
const PORT = process.env.PORT || 4000;
const SUPABASE_DB_URL = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || "";
const usePostgres = Boolean(SUPABASE_DB_URL && !SUPABASE_DB_URL.includes("[YOUR-DATABASE-PASSWORD]"));
const pgDb = usePostgres ? new PostgresAdapter(SUPABASE_DB_URL) : null;

if (usePostgres) {
    console.log("☁️ وضع القاعدة السحابية مفعّل: Supabase PostgreSQL هو المصدر الرئيسي للبيانات");
    pgDb.seedDefaults().catch((err) => console.error("خطأ في تهيئة بيانات Supabase الأساسية:", err.message));
} else {
    console.log("💾 وضع القاعدة المحلية: SQLite");
}

app.use(cors());
app.use(bodyParser.json({ limit: "50mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "50mb" }));

// Serve built frontend (for Electron & production)
const fs = require("fs");
const distPath = process.env.DIST_PATH || path.join(__dirname, "..", "dist");
if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
}

const dataDir = process.env.MEDIAHIVE_DATA_DIR || __dirname;
if (!fs.existsSync(dataDir)) {
    try { fs.mkdirSync(dataDir, { recursive: true }); } catch (e) {}
}
const dbPath = path.join(dataDir, "mediahive-clean.db");
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error("خطأ في الاتصال بقاعدة البيانات:", err.message);
    } else {
        console.log("تم الاتصال بقاعدة البيانات");
        db.run("PRAGMA journal_mode = WAL;");
        db.run("PRAGMA synchronous = NORMAL;");
        db.run("PRAGMA cache_size = 10000;");
        db.run("PRAGMA temp_store = MEMORY;");
        db.configure("busyTimeout", 5000);
        initializeDatabase();
        
        // Dynamic column migrations
        db.run("ALTER TABLE quotations ADD COLUMN deliveryDuration TEXT;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN notesDetails TEXT;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN expirationDate TEXT;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN companyName TEXT;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN delegateName TEXT;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN showTotalInPrint INTEGER DEFAULT 1;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN version INTEGER DEFAULT 1;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN originalQuotationId TEXT;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN createdAt TEXT;", (e) => {});
        db.run("ALTER TABLE quotations ADD COLUMN updatedAt TEXT;", (e) => {});
        db.run("ALTER TABLE customers ADD COLUMN companyName TEXT;", (e) => {});
        db.run("ALTER TABLE suppliers ADD COLUMN companyName TEXT;", (e) => {});
        db.run("ALTER TABLE products ADD COLUMN productType TEXT;", (e) => {});
        db.run("ALTER TABLE products ADD COLUMN barcode TEXT;", (e) => {});
        db.run("ALTER TABLE products ADD COLUMN sku TEXT;", (e) => {});
        db.run("ALTER TABLE products ADD COLUMN warehouseId TEXT;", (e) => {});
        db.run("ALTER TABLE products ADD COLUMN warehouseName TEXT;", (e) => {});

        // BranchId migrations
        const branchTables = [
            "products", "customers", "suppliers", "sales_invoices", "purchase_invoices",
            "customer_payments", "supplier_payments", "expenses", "journal_entries",
            "quotations", "partners", "partner_transactions", "accounts", "treasury_transfers"
        ];
        branchTables.forEach(t => {
            db.run(`ALTER TABLE ${t} ADD COLUMN branchId TEXT DEFAULT 'main';`, (e) => {});
        });

        // Inter-company Treasury Migrations
        db.run("ALTER TABLE treasury_transfers ADD COLUMN fee REAL DEFAULT 0;", (e) => {});
        db.run("ALTER TABLE treasury_transfers ADD COLUMN isIntercompany INTEGER DEFAULT 0;", (e) => {});
        db.run("ALTER TABLE treasury_transfers ADD COLUMN fromBranchId TEXT;", (e) => {});
        db.run("ALTER TABLE treasury_transfers ADD COLUMN fromBranchName TEXT;", (e) => {});
        db.run("ALTER TABLE treasury_transfers ADD COLUMN toBranchId TEXT;", (e) => {});
        db.run("ALTER TABLE treasury_transfers ADD COLUMN toBranchName TEXT;", (e) => {});
        db.run("ALTER TABLE treasury_transfers ADD COLUMN mirrorTransferId TEXT;", (e) => {});

        db.run("ALTER TABLE supplier_payments ADD COLUMN fee REAL DEFAULT 0;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN isIntercompany INTEGER DEFAULT 0;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN targetBranchId TEXT;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN targetBranchName TEXT;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN sourceBranchId TEXT;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN sourceBranchName TEXT;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN targetSupplierId TEXT;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN targetSupplierName TEXT;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN mirrorPaymentId TEXT;", (e) => {});
        db.run("ALTER TABLE supplier_payments ADD COLUMN paidByOtherBranch INTEGER DEFAULT 0;", (e) => {});

        db.run("ALTER TABLE customer_payments ADD COLUMN fee REAL DEFAULT 0;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN isIntercompany INTEGER DEFAULT 0;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN targetBranchId TEXT;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN targetBranchName TEXT;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN sourceBranchId TEXT;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN sourceBranchName TEXT;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN targetCustomerId TEXT;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN targetCustomerName TEXT;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN mirrorPaymentId TEXT;", (e) => {});
        db.run("ALTER TABLE customer_payments ADD COLUMN receivedByOtherBranch INTEGER DEFAULT 0;", (e) => {});

        // Auto-seed account 2102 (Inter-company current account) for main and branches
        const branchesToSeed = ['main', 'branch_1792042133332', 'factory'];
        branchesToSeed.forEach(bId => {
            db.run("INSERT OR IGNORE INTO accounts (id, code, name, type, parentId, branchId) VALUES (?, '2102', 'جاري الشركات الشقيقة (الأطراف ذات العلاقة)', 'دائن', '21', ?)",
                ['acc_2102_' + bId, bId], (e) => {});
        });
    }
});

const BRANCH_TABLES = [
    "products", "customers", "suppliers", "sales_invoices", "purchase_invoices",
    "customer_payments", "supplier_payments", "expenses", "journal_entries",
    "quotations", "partners", "partner_transactions", "accounts", "treasury_transfers"
];

const ALLOWED_TABLES = Array.from(new Set([
    ...BRANCH_TABLES,
    "users", "logs"
]));

function initializeDatabase() {
    db.exec(`
    CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT, unit TEXT, costPrice REAL, salePrice REAL, quantity REAL DEFAULT 0, minQuantity REAL DEFAULT 0, productType TEXT, barcode TEXT, branchId TEXT DEFAULT 'main', sku TEXT, warehouseId TEXT, warehouseName TEXT);
    CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT, address TEXT, openingBalance REAL DEFAULT 0, creditLimit REAL DEFAULT 0, companyName TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS suppliers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT, address TEXT, openingBalance REAL DEFAULT 0, companyName TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS sales_invoices (id TEXT PRIMARY KEY, customerId TEXT, customerName TEXT, companyName TEXT, date TEXT, paymentMethod TEXT, total REAL, invoiceType TEXT DEFAULT "sale", status TEXT DEFAULT "active", notes TEXT, items TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS purchase_invoices (id TEXT PRIMARY KEY, supplierId TEXT, supplierName TEXT, companyName TEXT, date TEXT, paymentMethod TEXT, total REAL, invoiceType TEXT DEFAULT "purchase", status TEXT DEFAULT "active", notes TEXT, items TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS customer_payments (id TEXT PRIMARY KEY, customerId TEXT, customerName TEXT, amount REAL, date TEXT, treasuryAccount TEXT, notes TEXT, status TEXT DEFAULT "active", branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS supplier_payments (id TEXT PRIMARY KEY, supplierId TEXT, supplierName TEXT, amount REAL, date TEXT, treasuryAccount TEXT, notes TEXT, status TEXT DEFAULT "active", isExpense INTEGER DEFAULT 0, expenseCategory TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS treasury_transfers (id TEXT PRIMARY KEY, date TEXT, fromAccount TEXT, toAccount TEXT, amount REAL, fee REAL DEFAULT 0, notes TEXT, status TEXT DEFAULT "active", branchId TEXT DEFAULT 'main', isIntercompany INTEGER DEFAULT 0, fromBranchId TEXT, fromBranchName TEXT, toBranchId TEXT, toBranchName TEXT, mirrorTransferId TEXT);
    CREATE TABLE IF NOT EXISTS expenses (id TEXT PRIMARY KEY, category TEXT, description TEXT, amount REAL, date TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS journal_entries (id TEXT PRIMARY KEY, date TEXT, description TEXT, referenceType TEXT, referenceId TEXT, lines TEXT, createdAt TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE, password TEXT, fullName TEXT, role TEXT, permissions TEXT);
    CREATE TABLE IF NOT EXISTS logs (id TEXT PRIMARY KEY, userId TEXT, userName TEXT, action TEXT, timestamp TEXT);
    CREATE TABLE IF NOT EXISTS quotations (id TEXT PRIMARY KEY, customerId TEXT, customerName TEXT, date TEXT, validUntil TEXT, total REAL, status TEXT DEFAULT "pending", notes TEXT, items TEXT, deliveryDuration TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS partners (id TEXT PRIMARY KEY, name TEXT, sharePercentage REAL, openingBalance REAL DEFAULT 0, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS partner_transactions (id TEXT PRIMARY KEY, partnerId TEXT, type TEXT, amount REAL, date TEXT, description TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, code TEXT, name TEXT, type TEXT, parentId TEXT, branchId TEXT DEFAULT 'main');
    CREATE TABLE IF NOT EXISTS kv_store (key TEXT PRIMARY KEY, value TEXT);
    `, (err) => {
        if (err) console.error("خطأ في انشاء الجداول:", err.message);
        else console.log("تم انشاء جميع الجداول بنجاح");
    });
}

// Health Check (with live DB latency sensor)
app.get("/api/health", async (req, res) => {
    if (usePostgres && pgDb) {
        const health = await pgDb.healthCheck();
        return res.status(health.connected ? 200 : 503).json(health);
    }
    const start = Date.now();
    db.get("SELECT 1 AS ok", [], (err) => {
        if (err) {
            return res.status(503).json({
                status: "ERROR",
                connected: false,
                database: "sqlite",
                databaseLabel: "SQLite (Local)",
                latencyMs: Date.now() - start,
                error: err.message,
                timestamp: new Date().toISOString()
            });
        }
        res.json({
            status: "OK",
            connected: true,
            database: "sqlite",
            databaseLabel: "SQLite (Local)",
            latencyMs: Date.now() - start,
            timestamp: new Date().toISOString()
        });
    });
});

// KV store routes for complex data (warehouses, stockTransactions, treasuryTransfers, etc.)
app.get("/api/kv/:key", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            const val = await pgDb.getKv(req.params.key);
            return res.json(val);
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }
    db.get("SELECT value FROM kv_store WHERE key = ?", [req.params.key], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.json([]);
        try { res.json(JSON.parse(row.value)); } catch(e) { res.json([]); }
    });
});

app.post("/api/kv/:key", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            await pgDb.setKv(req.params.key, req.body);
            return res.json({ success: true });
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }
    const value = JSON.stringify(req.body);
    db.run(
        "INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [req.params.key, value],
        (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        }
    );
});

// Bulk KV Store export - get ALL kv_store entries
app.get("/api/kv-all", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            const result = await pgDb.getAllKv();
            return res.json(result);
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }
    db.all("SELECT key, value FROM kv_store", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const result = {};
        (rows || []).forEach(row => {
            try { result[row.key] = JSON.parse(row.value); }
            catch(e) { result[row.key] = row.value; }
        });
        res.json(result);
    });
});

// Full Export - ALL SQL tables (all branches) + ALL KV store data
app.get("/api/backup/full-export", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            const allTables = {};
            for (const table of ALLOWED_TABLES) {
                allTables[table] = await pgDb.selectTable(table, "all", BRANCH_TABLES);
            }
            const kvData = await pgDb.getAllKv();
            return res.json({
                meta: {
                    exportedAt: new Date().toISOString(),
                    version: 2,
                    format: "full-export",
                    database: "supabase"
                },
                tables: allTables,
                kvStore: kvData
            });
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }
    const allTables = {};
    const tables = ALLOWED_TABLES;
    let completed = 0;

    tables.forEach(table => {
        db.all("SELECT * FROM " + table, [], (err, rows) => {
            if (err) { allTables[table] = []; }
            else {
                allTables[table] = (rows || []).map(row => {
                    if (row.items) { try { row.items = JSON.parse(row.items); } catch(e) { row.items = []; } }
                    if (row.lines) { try { row.lines = JSON.parse(row.lines); } catch(e) { row.lines = []; } }
                    if (row.permissions) { try { row.permissions = JSON.parse(row.permissions); } catch(e) { row.permissions = []; } }
                    if (row.notesDetails) { try { row.notesDetails = JSON.parse(row.notesDetails); } catch(e) { row.notesDetails = []; } }
                    return row;
                });
            }
            completed++;
            if (completed === tables.length) {
                // Now get KV store
                db.all("SELECT key, value FROM kv_store", [], (kvErr, kvRows) => {
                    const kvData = {};
                    if (!kvErr && kvRows) {
                        kvRows.forEach(row => {
                            try { kvData[row.key] = JSON.parse(row.value); }
                            catch(e) { kvData[row.key] = row.value; }
                        });
                    }
                    res.json({
                        meta: {
                            exportedAt: new Date().toISOString(),
                            version: 2,
                            format: "full-export"
                        },
                        tables: allTables,
                        kvStore: kvData
                    });
                });
            }
        });
    });
});

function persistRow(table, rowData, label) {
    if (usePostgres && pgDb) {
        pgDb.upsertRow(table, rowData)
            .then(() => { if (label) console.log(label); })
            .catch((err) => console.error(`خطأ في المزامنة السحابية (${table}):`, err.message));
        return;
    }
    const cols = getTableColumns(table);
    const placeholders = cols.map(() => "?").join(",");
    const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(",")}) VALUES (${placeholders})`;
    db.run(sql, getRowValues(table, rowData), function(err) {
        if (err) console.error(`خطأ في المزامنة (${table}):`, err);
        else if (label) console.log(label);
    });
}

// Centralized Inter-Company Mirroring Function
function mirrorSalesToPurchase(salesInvoice, sourceBranchId) {
    if (!salesInvoice || !salesInvoice.id) return;
    
    // Resolve target branch:
    let targetBranchId = salesInvoice.targetBranchId;
    if (!targetBranchId && salesInvoice.customerId && salesInvoice.customerId.startsWith('ic_')) {
        targetBranchId = salesInvoice.customerId.replace('ic_', '');
    }
    
    const custText = ((salesInvoice.customerName || '') + ' ' + (salesInvoice.companyName || '')).toLowerCase();
    
    // Auto-detect target branch by name if not specified:
    if (!targetBranchId) {
        if (custText.includes('المصنع') || custText.includes('مصنع')) {
            targetBranchId = 'factory';
        } else if (custText.includes('برو') || custText.includes('بروباك')) {
            targetBranchId = 'branch_1792042133332'; // Pro Pack
        } else if (custText.includes('جراند') || custText.includes('ميديا')) {
            targetBranchId = 'main'; // Grand Media
        }
    }
    
    // If targetBranchId is still not found or matches sourceBranch, do nothing
    if (!targetBranchId || targetBranchId === sourceBranchId) {
        return;
    }
    
    const sourceBranchName = getBranchName(sourceBranchId);
    const purchaseInvoiceId = 'PUR-IC-' + salesInvoice.id;
    
    const purchaseInvoice = {
        id: purchaseInvoiceId,
        supplierId: sourceBranchId,
        supplierName: sourceBranchName,
        companyName: sourceBranchName,
        date: salesInvoice.date || new Date().toISOString().split('T')[0],
        paymentMethod: salesInvoice.paymentMethod || 'اجل',
        total: Number(salesInvoice.total) || 0,
        invoiceType: salesInvoice.invoiceType === 'return' ? 'return' : 'purchase',
        status: salesInvoice.status || 'active',
        notes: `حركة بينية واردة آلياً من (${sourceBranchName}) - فاتورة مبيعات #${salesInvoice.id}`,
        items: salesInvoice.items || [],
        branchId: targetBranchId
    };
    
    persistRow(
        "purchase_invoices",
        purchaseInvoice,
        `تم مزامنة فاتورة الشراء المقابلة ${purchaseInvoiceId} تلقائياً في فرع ${targetBranchId} (الحالة: ${purchaseInvoice.status})`
    );
}

function getAccountId(name) {
    switch (name) {
        case 'الخزينة الرئيسية': return '1101';
        case 'البنك الاهلى': return '1102';
        case 'بنك فيصل': return '1102';
        case 'فودافون كاش': return '1102';
        case 'انستاباى': return '1102';
        default: return '1101';
    }
}

function getBranchName(branchId) {
    if (branchId === 'main') return 'جراند ميديا';
    if (branchId === 'factory') return 'المصنع';
    if (branchId === 'branch_1792042133332') return 'برو باك';
    return branchId || 'الفرع';
}

function mirrorTreasuryTransfer(transfer, sourceBranchId) {
    if (!transfer || !transfer.id || transfer.id.startsWith('TR-IC-')) return;
    if (!transfer.isIntercompany) return;

    let targetBranchId = transfer.toBranchId;
    if (!targetBranchId || targetBranchId === sourceBranchId) return;

    const sourceBranchName = transfer.fromBranchName || getBranchName(sourceBranchId);
    const targetBranchName = transfer.toBranchName || getBranchName(targetBranchId);
    const mirrorTransferId = 'TR-IC-' + transfer.id;

    const mirrorTransfer = {
        id: mirrorTransferId,
        date: transfer.date || new Date().toISOString().split('T')[0],
        fromAccount: transfer.fromAccount,
        toAccount: transfer.toAccount,
        amount: Number(transfer.amount) || 0,
        fee: 0,
        notes: `تحويل بيني وارد من ${sourceBranchName} [${transfer.fromAccount}] - ${transfer.notes || ''}`,
        status: transfer.status || 'active',
        branchId: targetBranchId,
        isIntercompany: 1,
        fromBranchId: sourceBranchId,
        fromBranchName: sourceBranchName,
        toBranchId: targetBranchId,
        toBranchName: targetBranchName,
        mirrorTransferId: transfer.id
    };

    persistRow("treasury_transfers", mirrorTransfer, `تمت مزامنة التحويل البيني ${mirrorTransferId} في فرع ${targetBranchId}`);

    // Mirror Journal Entries
    // Source JE: Debit Intercompany (2102), Debit Fee (5201), Credit Source Treasury (fromAccount)
    const sourceJE = {
        id: 'JE-TR-' + transfer.id,
        date: transfer.date || new Date().toISOString().split('T')[0],
        description: `تحويل بيني إلى ${targetBranchName} (${transfer.toAccount})`,
        referenceType: 'Manual',
        referenceId: transfer.id,
        lines: [
            { accountId: '2102', accountName: `جاري شركة ${targetBranchName}`, debit: Number(transfer.amount) || 0, credit: 0 },
            ...(Number(transfer.fee) > 0 ? [{ accountId: '5201', accountName: 'مصاريف وعمولات بنكية', debit: Number(transfer.fee), credit: 0 }] : []),
            { accountId: getAccountId(transfer.fromAccount), accountName: transfer.fromAccount, debit: 0, credit: (Number(transfer.amount) || 0) + (Number(transfer.fee) || 0) }
        ],
        createdAt: new Date().toISOString(),
        branchId: sourceBranchId
    };
    persistRow("journal_entries", sourceJE);

    // Target JE: Debit Dest Treasury (toAccount), Credit Intercompany (2102)
    const targetJE = {
        id: 'JE-TR-IC-' + transfer.id,
        date: transfer.date || new Date().toISOString().split('T')[0],
        description: `تحويل بيني وارد من ${sourceBranchName} (${transfer.fromAccount})`,
        referenceType: 'Manual',
        referenceId: mirrorTransferId,
        lines: [
            { accountId: getAccountId(transfer.toAccount), accountName: transfer.toAccount, debit: Number(transfer.amount) || 0, credit: 0 },
            { accountId: '2102', accountName: `جاري شركة ${sourceBranchName}`, debit: 0, credit: Number(transfer.amount) || 0 }
        ],
        createdAt: new Date().toISOString(),
        branchId: targetBranchId
    };
    persistRow("journal_entries", targetJE);
}

function mirrorSupplierPayment(payment, sourceBranchId) {
    if (!payment || !payment.id || payment.id.startsWith('SP-IC-')) return;
    if (!payment.isIntercompany) return;

    let targetBranchId = payment.targetBranchId;
    if (!targetBranchId || targetBranchId === sourceBranchId) return;

    const sourceBranchName = payment.sourceBranchName || getBranchName(sourceBranchId);
    const targetBranchName = payment.targetBranchName || getBranchName(targetBranchId);
    const mirrorPaymentId = 'SP-IC-' + payment.id;
    const targetSupplierName = payment.targetSupplierName || payment.supplierName;
    const targetSupplierId = payment.targetSupplierId || payment.supplierId;

    const mirrorPayment = {
        id: mirrorPaymentId,
        supplierId: targetSupplierId,
        supplierName: targetSupplierName,
        amount: Number(payment.amount) || 0,
        date: payment.date || new Date().toISOString().split('T')[0],
        treasuryAccount: `محفظة/خزينة ${sourceBranchName} (${payment.treasuryAccount})`,
        notes: `سداد بيني من ${sourceBranchName} (${payment.treasuryAccount}) - ${payment.notes || ''}`,
        status: payment.status || 'active',
        isExpense: 0,
        expenseCategory: '',
        branchId: targetBranchId,
        fee: 0,
        isIntercompany: 1,
        targetBranchId: targetBranchId,
        targetBranchName: targetBranchName,
        sourceBranchId: sourceBranchId,
        sourceBranchName: sourceBranchName,
        targetSupplierId: targetSupplierId,
        targetSupplierName: targetSupplierName,
        mirrorPaymentId: payment.id,
        paidByOtherBranch: 1
    };

    persistRow("supplier_payments", mirrorPayment, `تمت مزامنة سند الصرف البيني ${mirrorPaymentId} في فرع ${targetBranchId}`);

    // Source JE: Debit 2102 (جاري شركة target), Credit fromAccount
    const sourceJE = {
        id: 'JE-SP-' + payment.id,
        date: payment.date || new Date().toISOString().split('T')[0],
        description: `سداد بيني لمورد (${targetSupplierName}) نيابة عن ${targetBranchName}`,
        referenceType: 'Manual',
        referenceId: payment.id,
        lines: [
            { accountId: '2102', accountName: `جاري شركة ${targetBranchName}`, debit: Number(payment.amount) || 0, credit: 0 },
            ...(Number(payment.fee) > 0 ? [{ accountId: '5201', accountName: 'مصاريف وعمولات بنكية', debit: Number(payment.fee), credit: 0 }] : []),
            { accountId: getAccountId(payment.treasuryAccount), accountName: payment.treasuryAccount, debit: 0, credit: (Number(payment.amount) || 0) + (Number(payment.fee) || 0) }
        ],
        createdAt: new Date().toISOString(),
        branchId: sourceBranchId
    };
    persistRow("journal_entries", sourceJE);

    // Target JE: Debit 2101 (مورد - target), Credit 2102 (جاري شركة source)
    const targetJE = {
        id: 'JE-SP-IC-' + payment.id,
        date: payment.date || new Date().toISOString().split('T')[0],
        description: `سداد مسجل للمورد (${targetSupplierName}) من خلال ${sourceBranchName} (${payment.treasuryAccount})`,
        referenceType: 'Manual',
        referenceId: mirrorPaymentId,
        lines: [
            { accountId: '2101', accountName: `مورد - ${targetSupplierName}`, debit: Number(payment.amount) || 0, credit: 0 },
            { accountId: '2102', accountName: `جاري شركة ${sourceBranchName}`, debit: 0, credit: Number(payment.amount) || 0 }
        ],
        createdAt: new Date().toISOString(),
        branchId: targetBranchId
    };
    persistRow("journal_entries", targetJE);
}

function mirrorCustomerPayment(payment, sourceBranchId) {
    if (!payment || !payment.id || payment.id.startsWith('CP-IC-')) return;
    if (!payment.isIntercompany) return;

    let targetBranchId = payment.targetBranchId;
    if (!targetBranchId || targetBranchId === sourceBranchId) return;

    const sourceBranchName = payment.sourceBranchName || getBranchName(sourceBranchId);
    const targetBranchName = payment.targetBranchName || getBranchName(targetBranchId);
    const mirrorPaymentId = 'CP-IC-' + payment.id;
    const targetCustomerName = payment.targetCustomerName || payment.customerName;
    const targetCustomerId = payment.targetCustomerId || payment.customerId;

    const mirrorPayment = {
        id: mirrorPaymentId,
        customerId: targetCustomerId,
        customerName: targetCustomerName,
        amount: Number(payment.amount) || 0,
        date: payment.date || new Date().toISOString().split('T')[0],
        treasuryAccount: `محفظة/خزينة ${sourceBranchName} (${payment.treasuryAccount})`,
        notes: `تحصيل بيني عبر ${sourceBranchName} (${payment.treasuryAccount}) - ${payment.notes || ''}`,
        status: payment.status || 'active',
        branchId: targetBranchId,
        fee: 0,
        isIntercompany: 1,
        targetBranchId: targetBranchId,
        targetBranchName: targetBranchName,
        sourceBranchId: sourceBranchId,
        sourceBranchName: sourceBranchName,
        targetCustomerId: targetCustomerId,
        targetCustomerName: targetCustomerName,
        mirrorPaymentId: payment.id,
        receivedByOtherBranch: 1
    };

    persistRow("customer_payments", mirrorPayment, `تمت مزامنة سند القبض البيني ${mirrorPaymentId} في فرع ${targetBranchId}`);

    // Source JE: Debit fromAccount, Credit 2102 (جاري شركة target)
    const sourceJE = {
        id: 'JE-CP-' + payment.id,
        date: payment.date || new Date().toISOString().split('T')[0],
        description: `تحصيل بيني من عميل (${targetCustomerName}) لصالح ${targetBranchName}`,
        referenceType: 'Manual',
        referenceId: payment.id,
        lines: [
            { accountId: getAccountId(payment.treasuryAccount), accountName: payment.treasuryAccount, debit: Number(payment.amount) || 0, credit: 0 },
            { accountId: '2102', accountName: `جاري شركة ${targetBranchName}`, debit: 0, credit: Number(payment.amount) || 0 }
        ],
        createdAt: new Date().toISOString(),
        branchId: sourceBranchId
    };
    persistRow("journal_entries", sourceJE);

    // Target JE: Debit 2102 (جاري شركة source), Credit 1103 (عميل - target)
    const targetJE = {
        id: 'JE-CP-IC-' + payment.id,
        date: payment.date || new Date().toISOString().split('T')[0],
        description: `تحصيل مسجل للعميل (${targetCustomerName}) عبر ${sourceBranchName} (${payment.treasuryAccount})`,
        referenceType: 'Manual',
        referenceId: mirrorPaymentId,
        lines: [
            { accountId: '2102', accountName: `جاري شركة ${sourceBranchName}`, debit: Number(payment.amount) || 0, credit: 0 },
            { accountId: '1103', accountName: `عميل - ${targetCustomerName}`, debit: 0, credit: Number(payment.amount) || 0 }
        ],
        createdAt: new Date().toISOString(),
        branchId: targetBranchId
    };
    persistRow("journal_entries", targetJE);
}

// Inter-Company Mirroring API Endpoint (Manual/Direct trigger)
app.post("/api/intercompany/mirror-invoice", (req, res) => {
    const { salesInvoice, sourceBranchId, targetBranchId } = req.body;
    if (!salesInvoice) {
        return res.status(400).json({ error: "Missing salesInvoice" });
    }
    mirrorSalesToPurchase(salesInvoice, sourceBranchId || salesInvoice.branchId || 'main');
    res.json({ success: true, mirroredPurchaseInvoiceId: 'PUR-IC-' + salesInvoice.id });
});

// Sync routes
app.get("/api/sync", async (req, res) => {
    const branch = req.query.branch;
    if (usePostgres && pgDb) {
        try {
            const data = {};
            for (const table of ALLOWED_TABLES) {
                data[table] = await pgDb.selectTable(table, branch, BRANCH_TABLES);
            }
            return res.json(data);
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }

    const data = {};
    const tables = ALLOWED_TABLES;
    let completed = 0;
    tables.forEach(table => {
        let sql = "SELECT * FROM " + table;
        let params = [];
        if (branch && branch !== 'all' && BRANCH_TABLES.includes(table)) {
            sql += " WHERE (branchId = ? OR (branchId IS NULL AND ? = 'main'))";
            params.push(branch, branch);
        }
        db.all(sql, params, (err, rows) => {
            if (err) { data[table] = []; }
            else {
                data[table] = rows.map(row => {
                    if (row.items) { try { row.items = JSON.parse(row.items); } catch(e) { row.items = []; } }
                    if (row.lines) { try { row.lines = JSON.parse(row.lines); } catch(e) { row.lines = []; } }
                    if (row.permissions) { try { row.permissions = JSON.parse(row.permissions); } catch(e) { row.permissions = []; } }
                    if (row.notesDetails) { try { row.notesDetails = JSON.parse(row.notesDetails); } catch(e) { row.notesDetails = []; } }
                    return row;
                });
            }
            completed++;
            if (completed === tables.length) res.json(data);
        });
    });
});

app.post("/api/clearAll", async (req, res) => {
    const tables = [...ALLOWED_TABLES, "kv_store"];
    if (usePostgres && pgDb) {
        try {
            await pgDb.clearAll(tables);
            console.log("تم تفريغ جميع البيانات من القاعدة السحابية");
            return res.json({ success: true });
        } catch (err) {
            return res.status(500).json({ success: false, error: err.message });
        }
    }
    db.serialize(() => {
        db.run("BEGIN TRANSACTION");
        tables.forEach(table => db.run("DELETE FROM " + table));
        db.run("COMMIT", (err) => {
            if (err) { db.run("ROLLBACK"); return res.status(500).json({ success: false, error: err.message }); }
            console.log("تم تفريغ جميع البيانات");
            res.json({ success: true });
        });
    });
});

// Upload / Migrate Local Device Data (Tables + KV Store) to Cloud/Active Database
app.post("/api/migration/upload-local", async (req, res) => {
    try {
        const { tables = {}, kvStore = {}, branches } = req.body || {};
        let uploadedRows = 0;
        let uploadedKvKeys = 0;
        let renamedCollisions = 0;

        for (const [tableName, rows] of Object.entries(tables)) {
            if (!ALLOWED_TABLES.includes(tableName) || !Array.isArray(rows)) continue;
            for (const rawRow of rows) {
                if (!rawRow || !rawRow.id) continue;
                const row = { ...rawRow };
                if (usePostgres && pgDb) {
                    const existing = await pgDb.getById(tableName, row.id);
                    if (existing) {
                        const isDifferentEntity =
                            (existing.name && row.name && existing.name !== row.name) ||
                            (existing.customerName && row.customerName && existing.customerName !== row.customerName) ||
                            (existing.supplierName && row.supplierName && existing.supplierName !== row.supplierName) ||
                            (existing.total !== undefined && row.total !== undefined && Number(existing.total) !== Number(row.total) && existing.date !== row.date);
                        if (isDifferentEntity && tableName !== "accounts" && tableName !== "users") {
                            row.id = `${row.id}-DEV-${Date.now().toString().slice(-4)}-${Math.random().toString(36).substring(2, 5)}`;
                            renamedCollisions++;
                        }
                    }
                    await pgDb.upsertRow(tableName, row);
                } else {
                    const cols = getTableColumns(tableName);
                    const placeholders = cols.map(() => "?").join(",");
                    const sql = `INSERT OR REPLACE INTO ${tableName} (${cols.join(",")}) VALUES (${placeholders})`;
                    await new Promise((resolve, reject) => {
                        db.run(sql, getRowValues(tableName, row), (err) => (err ? reject(err) : resolve()));
                    });
                }
                uploadedRows++;
            }
        }

        for (const [kvKey, kvVal] of Object.entries(kvStore)) {
            if (!kvKey) continue;
            if (usePostgres && pgDb) {
                let valueToSave = kvVal;
                if (Array.isArray(kvVal)) {
                    const existingArr = await pgDb.getKv(kvKey);
                    if (Array.isArray(existingArr) && existingArr.length > 0) {
                        const mergedMap = new Map(existingArr.map((x) => [x?.id || JSON.stringify(x), x]));
                        kvVal.forEach((x) => mergedMap.set(x?.id || JSON.stringify(x), x));
                        valueToSave = Array.from(mergedMap.values());
                    }
                }
                await pgDb.setKv(kvKey, valueToSave);
            } else {
                const valueStr = JSON.stringify(kvVal);
                await new Promise((resolve, reject) => {
                    db.run(
                        "INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                        [kvKey, valueStr],
                        (err) => (err ? reject(err) : resolve())
                    );
                });
            }
            uploadedKvKeys++;
        }

        if (usePostgres && pgDb && Array.isArray(branches)) {
            for (const b of branches) {
                if (!b || !b.id || !b.name) continue;
                await pgDb.pool.query(
                    `INSERT INTO branches (id, name, "isActive") VALUES ($1, $2, true)
                     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
                    [b.id, b.name]
                );
            }
        }

        res.json({
            success: true,
            database: usePostgres ? "supabase" : "sqlite",
            uploadedRows,
            uploadedKvKeys,
            renamedCollisions
        });
    } catch (err) {
        console.error("خطأ أثناء رفع البيانات المحلية:", err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// --- Database Backup & Restore Points API ---
async function buildPostgresFullExport() {
    const allTables = {};
    for (const table of ALLOWED_TABLES) {
        allTables[table] = await pgDb.selectTable(table, "all", BRANCH_TABLES);
    }
    const kvData = await pgDb.getAllKv();
    return {
        meta: {
            exportedAt: new Date().toISOString(),
            version: 3,
            format: "full-export",
            database: "supabase"
        },
        tables: allTables,
        kvStore: kvData
    };
}

async function createPostgresSnapshot(snapshotType = "manual", createdBy = "النظام", maxKeep = 30) {
    const exportData = await buildPostgresFullExport();
    const summary = {};
    let totalRecords = 0;
    for (const [tbl, rows] of Object.entries(exportData.tables || {})) {
        const count = Array.isArray(rows) ? rows.length : 0;
        summary[tbl] = count;
        totalRecords += count;
    }
    summary.kvKeys = Object.keys(exportData.kvStore || {}).length;

    const id = `SNAP-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const createdAt = new Date().toISOString();
    await pgDb.pool.query(
        `INSERT INTO backup_snapshots (id, "createdAt", "snapshotType", "createdBy", "isPinned", "totalRecords", summary, data)
         VALUES ($1, $2, $3, $4, false, $5, $6::jsonb, $7::jsonb)`,
        [id, createdAt, snapshotType, createdBy, totalRecords, JSON.stringify(summary), JSON.stringify(exportData)]
    );

    if (snapshotType.startsWith("auto_")) {
        await pgDb.pool.query(
            `DELETE FROM backup_snapshots
             WHERE id IN (
                 SELECT id FROM backup_snapshots
                 WHERE "isPinned" = false AND "snapshotType" LIKE 'auto_%'
                 ORDER BY "createdAt" DESC
                 OFFSET $1
             )`,
            [maxKeep]
        );
    }

    return { id, snapshot: id, createdAt, totalRecords, summary };
}

async function restorePostgresFull(tables = {}, kvStore = {}, createSafetySnapshot = true, createdBy = "استعادة") {
    if (createSafetySnapshot) {
        try { await createPostgresSnapshot("pre_restore", createdBy); } catch (e) {}
    }

    await pgDb.clearAll([...ALLOWED_TABLES, "kv_store"]);

    let restoredRows = 0;
    let failedRows = 0;
    const errors = [];

    for (const [tableName, rows] of Object.entries(tables)) {
        if (!ALLOWED_TABLES.includes(tableName) || !Array.isArray(rows)) continue;
        for (const row of rows) {
            if (!row || !row.id) continue;
            try {
                await pgDb.upsertRow(tableName, row);
                restoredRows++;
            } catch (err) {
                failedRows++;
                errors.push(`${tableName}[${row.id}]: ${err.message}`);
            }
        }
    }

    for (const [kvKey, kvVal] of Object.entries(kvStore || {})) {
        if (!kvKey) continue;
        try {
            await pgDb.setKv(kvKey, kvVal);
        } catch (err) {
            errors.push(`kv_store[${kvKey}]: ${err.message}`);
        }
    }

    return { success: true, restoredRows, failedRows, errors };
}

app.post("/api/backup/restore-full", async (req, res) => {
    const { tables = {}, kvStore = {}, createSafetySnapshot = true, createdBy = "المستخدم" } = req.body || {};
    if (usePostgres && pgDb) {
        try {
            const result = await restorePostgresFull(tables, kvStore, createSafetySnapshot, createdBy);
            return res.json(result);
        } catch (err) {
            return res.status(500).json({ success: false, error: err.message });
        }
    }
    try {
        await new Promise((resolve, reject) => {
            db.serialize(() => {
                db.run("BEGIN TRANSACTION");
                [...ALLOWED_TABLES, "kv_store"].forEach(t => db.run("DELETE FROM " + t));
                db.run("COMMIT", (err) => (err ? reject(err) : resolve()));
            });
        });
        let restoredRows = 0;
        for (const [tableName, rows] of Object.entries(tables)) {
            if (!ALLOWED_TABLES.includes(tableName) || !Array.isArray(rows)) continue;
            const cols = getTableColumns(tableName);
            const placeholders = cols.map(() => "?").join(",");
            const sql = `INSERT OR REPLACE INTO ${tableName} (${cols.join(",")}) VALUES (${placeholders})`;
            for (const row of rows) {
                if (!row || !row.id) continue;
                await new Promise((resolve) => {
                    db.run(sql, getRowValues(tableName, row), () => { restoredRows++; resolve(); });
                });
            }
        }
        for (const [kvKey, kvVal] of Object.entries(kvStore || {})) {
            if (!kvKey) continue;
            await new Promise((resolve) => {
                db.run(
                    "INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    [kvKey, JSON.stringify(kvVal)],
                    () => resolve()
                );
            });
        }
        res.json({ success: true, restoredRows, failedRows: 0, errors: [] });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get("/api/backup/download-db", (req, res) => {
    const fs = require("fs");
    if (!fs.existsSync(dbPath)) {
        return res.status(404).json({ error: "Database file not found" });
    }
    const dateStr = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    res.download(dbPath, `mediahive-backup-${dateStr}.db`);
});

app.post("/api/backup/create-snapshot", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            const { snapshotType = "manual", createdBy = "المستخدم", maxKeep = 30 } = req.body || {};
            const snap = await createPostgresSnapshot(snapshotType, createdBy, maxKeep);
            return res.json({ success: true, ...snap });
        } catch (err) {
            return res.status(500).json({ success: false, error: err.message });
        }
    }
    const fs = require("fs");
    const backupsDir = path.join(dataDir, "backups");
    if (!fs.existsSync(backupsDir)) {
        fs.mkdirSync(backupsDir, { recursive: true });
    }
    const dateStr = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const targetFile = path.join(backupsDir, `snapshot_${dateStr}.db`);
    
    db.run("PRAGMA wal_checkpoint(TRUNCATE);", () => {
        try {
            fs.copyFileSync(dbPath, targetFile);
            const stats = fs.statSync(targetFile);
            res.json({
                success: true,
                filename: path.basename(targetFile),
                snapshot: path.basename(targetFile),
                sizeBytes: stats.size,
                sizeMB: (stats.size / (1024 * 1024)).toFixed(2),
                createdAt: new Date().toISOString()
            });
        } catch (copyErr) {
            res.status(500).json({ error: copyErr.message });
        }
    });
});

app.get("/api/backup/list-snapshots", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            const r = await pgDb.pool.query(
                `SELECT id, "createdAt", "snapshotType", "createdBy", "isPinned", "totalRecords", summary
                 FROM backup_snapshots
                 ORDER BY "createdAt" DESC
                 LIMIT 60`
            );
            return res.json({ snapshots: r.rows || [] });
        } catch (err) {
            return res.status(500).json({ error: err.message, snapshots: [] });
        }
    }
    const fs = require("fs");
    const backupsDir = path.join(dataDir, "backups");
    if (!fs.existsSync(backupsDir)) {
        return res.json({ snapshots: [] });
    }
    const files = fs.readdirSync(backupsDir).filter(f => f.endsWith(".db"));
    const snapshots = files.map(filename => {
        const fullPath = path.join(backupsDir, filename);
        const stats = fs.statSync(fullPath);
        return {
            filename,
            name: filename,
            sizeMB: (stats.size / (1024 * 1024)).toFixed(2),
            size: stats.size,
            createdAt: stats.mtime,
            mtime: stats.mtime
        };
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({ snapshots });
});

app.post("/api/backup/restore-snapshot", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            const snapId = req.body?.id || req.body?.filename;
            if (!snapId) return res.status(400).json({ error: "Snapshot ID required" });
            const r = await pgDb.pool.query(`SELECT id, data FROM backup_snapshots WHERE id = $1`, [snapId]);
            if (!r.rows || r.rows.length === 0) return res.status(404).json({ error: "Snapshot not found" });
            const snapData = r.rows[0].data || {};
            const result = await restorePostgresFull(snapData.tables || {}, snapData.kvStore || {}, true, req.body?.createdBy || "استعادة زمنية");
            return res.json(result);
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }
    const { filename } = req.body;
    if (!filename) return res.status(400).json({ error: "Filename required" });
    const fs = require("fs");
    const snapshotPath = path.join(__dirname, "backups", filename);
    if (!fs.existsSync(snapshotPath)) {
        return res.status(404).json({ error: "Snapshot file not found" });
    }
    const rollbackPath = path.join(__dirname, "backups", `pre_restore_${Date.now()}.db`);
    try {
        fs.copyFileSync(dbPath, rollbackPath);
        fs.copyFileSync(snapshotPath, dbPath);
        res.json({ success: true, message: "تمت استعادة نقطة الاستعادة بنجاح" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post("/api/backup/toggle-pin", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            const { id, isPinned } = req.body || {};
            await pgDb.pool.query(`UPDATE backup_snapshots SET "isPinned" = $1 WHERE id = $2`, [Boolean(isPinned), id]);
            return res.json({ success: true });
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }
    res.json({ success: false });
});

app.delete("/api/backup/snapshot/:id", async (req, res) => {
    if (usePostgres && pgDb) {
        try {
            await pgDb.pool.query(`DELETE FROM backup_snapshots WHERE id = $1`, [req.params.id]);
            return res.json({ success: true });
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }
    res.json({ success: false });
});

// Generic Table CRUD with Branch Support & Automated Mirroring
app.get("/api/:table", async (req, res) => {
    const table = req.params.table;
    if (!ALLOWED_TABLES.includes(table)) return res.status(400).json({ error: "Invalid table" });

    const branch = req.query.branch;
    if (usePostgres && pgDb) {
        try {
            const rows = await pgDb.selectTable(table, branch, BRANCH_TABLES);
            return res.json(rows);
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }

    let sql = "SELECT * FROM " + table;
    let params = [];

    if (branch && branch !== 'all' && BRANCH_TABLES.includes(table)) {
        sql += " WHERE (branchId = ? OR (branchId IS NULL AND ? = 'main'))";
        params.push(branch, branch);
    }

    db.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows.map(row => {
            if (row.items) { try { row.items = JSON.parse(row.items); } catch(e) {} }
            if (row.lines) { try { row.lines = JSON.parse(row.lines); } catch(e) {} }
            if (row.permissions) { try { row.permissions = JSON.parse(row.permissions); } catch(e) {} }
            if (row.notesDetails) { try { row.notesDetails = JSON.parse(row.notesDetails); } catch(e) {} }
            return row;
        }));
    });
});

app.post("/api/:table", async (req, res) => {
    const table = req.params.table;
    if (!ALLOWED_TABLES.includes(table)) return res.status(400).json({ error: "Invalid table" });
    const data = req.body;
    if (req.query.branch && !data.branchId) {
        data.branchId = req.query.branch;
    }

    // 1. Sanitize Primary Key ID to prevent destructive collisions on '0', 'PINV-0', or empty
    const rawIdStr = String(data.id || '').trim();
    if (!rawIdStr || rawIdStr === '0' || rawIdStr === 'PINV-0' || rawIdStr === 'null' || rawIdStr === 'undefined') {
        const prefix = table.split('_').map(w => w[0].toUpperCase()).join('');
        data.id = `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    }

    // 2. Strict Journal Entry Validation: Debits MUST equal Credits
    if (table === "journal_entries") {
        let lines = [];
        try { lines = typeof data.lines === 'string' ? JSON.parse(data.lines) : (data.lines || []); } catch(e) {}
        const sumDebit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
        const sumCredit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
        if (lines.length > 0 && Math.abs(sumDebit - sumCredit) > 0.05) {
            console.error(`⛔ خطأ محاسبي حرج: محاولة ترحيل قيد غير متوازن! مدين: ${sumDebit} / دائن: ${sumCredit}`);
            return res.status(400).json({ 
                error: `قيد اليومية غير متوازن! إجمالي المدين (${sumDebit.toFixed(2)}) لا يتساوى مع إجمالي الدائن (${sumCredit.toFixed(2)})` 
            });
        }
    }

    // 3. Collision Protection: Check if this ID already belongs to a DIFFERENT entity
    const partnerCol = (table.includes('purchase') || table.includes('supplier')) ? 'supplierId' : 'customerId';
    const isPartnerTable = ['purchase_invoices', 'sales_invoices', 'customer_payments', 'supplier_payments'].includes(table);

    if (usePostgres && pgDb) {
        try {
            if (table === "journal_entries" && data.id) {
                const existing = await pgDb.getById("journal_entries", data.id);
                if (existing && existing.id === data.id) {
                    const existingLines = JSON.stringify(existing.lines || []);
                    const incomingLines = typeof data.lines === 'string' ? data.lines : JSON.stringify(data.lines || []);
                    if (existing.description !== data.description || existingLines !== incomingLines) {
                        data.id = `${data.id}-${Date.now().toString().slice(-4)}-${Math.random().toString(36).substring(2, 6)}`;
                    }
                }
            } else if (isPartnerTable && data[partnerCol]) {
                const existing = await pgDb.getById(table, data.id);
                if (existing && existing[partnerCol] && existing[partnerCol] !== data[partnerCol]) {
                    data.id = `${data.id}-${Date.now().toString().slice(-4)}`;
                }
            }

            await pgDb.upsertRow(table, data);

            if (table === "sales_invoices") {
                mirrorSalesToPurchase(data, data.branchId || req.query.branch || 'main');
            } else if (table === "treasury_transfers") {
                mirrorTreasuryTransfer(data, data.branchId || req.query.branch || 'main');
            } else if (table === "supplier_payments") {
                mirrorSupplierPayment(data, data.branchId || req.query.branch || 'main');
            } else if (table === "customer_payments") {
                mirrorCustomerPayment(data, data.branchId || req.query.branch || 'main');
            }

            return res.json({ success: true, id: data.id });
        } catch (err) {
            console.error(`Error inserting into ${table} (Supabase):`, err);
            return res.status(500).json({ error: err.message });
        }
    }

    const cols = getTableColumns(table);
    const placeholders = cols.map(() => "?").join(",");
    const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(",")}) VALUES (${placeholders})`;

    const executeInsert = () => {
        db.run(sql, getRowValues(table, data), function(err) {
            if (err) {
                console.error(`Error inserting into ${table}:`, err);
                return res.status(500).json({ error: err.message });
            }
            // Auto-mirror entities
            if (table === "sales_invoices") {
                mirrorSalesToPurchase(data, data.branchId || req.query.branch || 'main');
            } else if (table === "treasury_transfers") {
                mirrorTreasuryTransfer(data, data.branchId || req.query.branch || 'main');
            } else if (table === "supplier_payments") {
                mirrorSupplierPayment(data, data.branchId || req.query.branch || 'main');
            } else if (table === "customer_payments") {
                mirrorCustomerPayment(data, data.branchId || req.query.branch || 'main');
            }
            res.json({ success: true, id: data.id });
        });
    };

    if (table === "journal_entries" && data.id) {
        db.get("SELECT id, description, lines FROM journal_entries WHERE id = ?", [data.id], (err, existing) => {
            if (existing && existing.id === data.id) {
                const existingLines = existing.lines || '[]';
                const incomingLines = typeof data.lines === 'string' ? data.lines : JSON.stringify(data.lines || []);
                if (existing.description !== data.description || existingLines !== incomingLines) {
                    console.warn(`⚠️ منع تضارب قيد يومية: المعرّف ${data.id} مستخدم لقيد آخر! تم توليد معرّف جديد لتفادي الاستبدال.`);
                    data.id = `${data.id}-${Date.now().toString().slice(-4)}-${Math.random().toString(36).substring(2, 6)}`;
                }
            }
            executeInsert();
        });
    } else if (isPartnerTable && data[partnerCol]) {
        db.get(`SELECT id, ${partnerCol} FROM ${table} WHERE id = ?`, [data.id], (err, existing) => {
            if (existing && existing[partnerCol] && existing[partnerCol] !== data[partnerCol]) {
                // ID collision with a DIFFERENT partner! Give it a safe unique suffix to avoid overwriting!
                console.warn(`⚠️ منع تضارب معرّف: المعرّف ${data.id} كان سيستبدل سجل شريك آخر! تم توليد معرّف فريد.`);
                data.id = `${data.id}-${Date.now().toString().slice(-4)}`;
            }
            executeInsert();
        });
    } else {
        executeInsert();
    }
});

app.put("/api/:table/:id", async (req, res) => {
    const table = req.params.table;
    const id = req.params.id;
    if (!ALLOWED_TABLES.includes(table)) return res.status(400).json({ error: "Invalid table" });
    const data = req.body;
    if (req.query.branch && !data.branchId) {
        data.branchId = req.query.branch;
    }

    // Strict Journal Entry Validation on Update: Debits MUST equal Credits
    if (table === "journal_entries") {
        let lines = [];
        try { lines = typeof data.lines === 'string' ? JSON.parse(data.lines) : (data.lines || []); } catch(e) {}
        const sumDebit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
        const sumCredit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
        if (lines.length > 0 && Math.abs(sumDebit - sumCredit) > 0.05) {
            console.error(`⛔ خطأ محاسبي حرج في التعديل: محاولة ترحيل قيد غير متوازن! مدين: ${sumDebit} / دائن: ${sumCredit}`);
            return res.status(400).json({ 
                error: `قيد اليومية غير متوازن! إجمالي المدين (${sumDebit.toFixed(2)}) لا يتساوى مع إجمالي الدائن (${sumCredit.toFixed(2)})` 
            });
        }
    }

    if (usePostgres && pgDb) {
        try {
            await pgDb.updateRowById(table, id, data);
            if (table === "sales_invoices") {
                mirrorSalesToPurchase(data, data.branchId || req.query.branch || 'main');
            } else if (table === "treasury_transfers") {
                mirrorTreasuryTransfer(data, data.branchId || req.query.branch || 'main');
            } else if (table === "supplier_payments") {
                mirrorSupplierPayment(data, data.branchId || req.query.branch || 'main');
            } else if (table === "customer_payments") {
                mirrorCustomerPayment(data, data.branchId || req.query.branch || 'main');
            }
            return res.json({ success: true, id: data.id || id });
        } catch (err) {
            console.error(`Error updating in ${table} (Supabase):`, err);
            return res.status(500).json({ error: err.message });
        }
    }

    const cols = getTableColumns(table);
    const placeholders = cols.map(() => "?").join(",");
    const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(",")}) VALUES (${placeholders})`;

    db.serialize(() => {
        db.run("DELETE FROM " + table + " WHERE id = ?", [id]);
        db.run(sql, getRowValues(table, data), function(err) {
            if (err) {
                console.error(`Error updating in ${table}:`, err);
                return res.status(500).json({ error: err.message });
            }
            // Auto-mirror on update/void
            if (table === "sales_invoices") {
                mirrorSalesToPurchase(data, data.branchId || req.query.branch || 'main');
            } else if (table === "treasury_transfers") {
                mirrorTreasuryTransfer(data, data.branchId || req.query.branch || 'main');
            } else if (table === "supplier_payments") {
                mirrorSupplierPayment(data, data.branchId || req.query.branch || 'main');
            } else if (table === "customer_payments") {
                mirrorCustomerPayment(data, data.branchId || req.query.branch || 'main');
            }
            res.json({ success: true, id: data.id });
        });
    });
});

app.delete("/api/:table/:id", async (req, res) => {
    const table = req.params.table;
    const id = req.params.id;
    if (!ALLOWED_TABLES.includes(table)) return res.status(400).json({ error: "Invalid table" });

    if (usePostgres && pgDb) {
        try {
            const deleted = await pgDb.deleteById(table, id);
            return res.json({ success: true, deleted });
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }

    db.run("DELETE FROM " + table + " WHERE id = ?", [id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        
        // If a sales invoice is deleted, automatically delete any mirrored purchase invoice and linked journal entries!
        if (table === "sales_invoices") {
            db.run("DELETE FROM purchase_invoices WHERE id = ? OR id = ? OR notes LIKE ?", [
                "PUR-IC-" + id,
                id,
                "%فاتورة مبيعات #" + id + "%"
            ], (delErr) => {
                if (!delErr) console.log(`تم حذف فواتير المشتريات المقابلة المرتبطة بفاتورة المبيعات ${id}`);
            });
            // 🛡️ Cascade delete Journal Entries associated with this sales invoice
            db.run("DELETE FROM journal_entries WHERE referenceId = ? OR referenceId = ? OR id = ? OR id LIKE ?", [
                id, 'VOID-' + id, 'JE-REV-' + id, '%-' + id + '%'
            ], (delErr) => {
                if (!delErr) console.log(`🛡️ تم تنظيف قيود اليومية المرتبطة بفاتورة المبيعات ${id}`);
            });
        }

        // If a mirrored purchase invoice is deleted, also delete the corresponding sales invoice
        if (table === "purchase_invoices") {
            if (id.startsWith("PUR-IC-")) {
                const salesId = id.replace("PUR-IC-", "");
                db.run("DELETE FROM sales_invoices WHERE id = ?", [salesId], (delErr) => {
                    if (!delErr) console.log(`تم حذف فاتورة المبيعات الأصلية المقابلة ${salesId}`);
                });
            }
            // 🛡️ Cascade delete Journal Entries associated with this purchase invoice
            db.run("DELETE FROM journal_entries WHERE referenceId = ? OR referenceId = ? OR id = ? OR referenceId LIKE ?", [
                id, 'VOID-' + id, 'JE-' + id, '%-' + id + '%'
            ], (delErr) => {
                if (!delErr) console.log(`🛡️ تم تنظيف قيود اليومية المرتبطة بفاتورة المشتريات ${id}`);
            });
        }

        if (table === "expenses") {
            // 🛡️ Cascade delete Journal Entries associated with this expense
            db.run("DELETE FROM journal_entries WHERE referenceId = ? OR referenceId = ? OR id = ?", [
                id, 'VOID-' + id, 'JE-EXP-' + id
            ], (delErr) => {
                if (!delErr) console.log(`🛡️ تم تنظيف قيود اليومية المرتبطة بالمصروف ${id}`);
            });
        }

        if (table === "partner_transactions") {
            // 🛡️ Cascade delete Journal Entries associated with this partner transaction
            db.run("DELETE FROM journal_entries WHERE referenceId = ? OR referenceId = ?", [
                id, 'VOID-' + id
            ], (delErr) => {
                if (!delErr) console.log(`🛡️ تم تنظيف قيود اليومية المرتبطة بمعاملة الشريك ${id}`);
            });
        }

        // Cascading delete for transfers
        if (table === "treasury_transfers") {
            const mirrorId = id.startsWith("TR-IC-") ? id.replace("TR-IC-", "") : "TR-IC-" + id;
            db.run("DELETE FROM treasury_transfers WHERE id = ?", [mirrorId]);
            db.run("DELETE FROM journal_entries WHERE referenceId = ? OR referenceId = ? OR id = ? OR id = ?", [
                id, mirrorId, 'JE-TR-' + id, 'JE-TR-IC-' + id
            ]);
        }

        // Cascading delete for supplier payments
        if (table === "supplier_payments") {
            const mirrorId = id.startsWith("SP-IC-") ? id.replace("SP-IC-", "") : "SP-IC-" + id;
            db.run("DELETE FROM supplier_payments WHERE id = ?", [mirrorId]);
            db.run("DELETE FROM journal_entries WHERE referenceId = ? OR referenceId = ? OR id = ? OR id = ?", [
                id, mirrorId, 'JE-SP-' + id, 'JE-SP-IC-' + id
            ]);
        }

        // Cascading delete for customer payments
        if (table === "customer_payments") {
            const mirrorId = id.startsWith("CP-IC-") ? id.replace("CP-IC-", "") : "CP-IC-" + id;
            db.run("DELETE FROM customer_payments WHERE id = ?", [mirrorId]);
            db.run("DELETE FROM journal_entries WHERE referenceId = ? OR referenceId = ? OR id = ? OR id = ?", [
                id, mirrorId, 'JE-CP-' + id, 'JE-CP-IC-' + id
            ]);
        }

        res.json({ success: true, deleted: this.changes });
    });
});

function getTableColumns(table) {
    switch (table) {
        case "products": return ["id", "name", "category", "unit", "costPrice", "salePrice", "quantity", "minQuantity", "productType", "barcode", "branchId", "sku", "warehouseId", "warehouseName"];
        case "customers": return ["id", "name", "phone", "address", "openingBalance", "creditLimit", "companyName", "branchId"];
        case "suppliers": return ["id", "name", "phone", "address", "openingBalance", "companyName", "branchId"];
        case "sales_invoices": return ["id", "customerId", "customerName", "companyName", "date", "paymentMethod", "total", "invoiceType", "status", "notes", "items", "branchId"];
        case "purchase_invoices": return ["id", "supplierId", "supplierName", "companyName", "date", "paymentMethod", "total", "invoiceType", "status", "notes", "items", "branchId"];
        case "customer_payments": return ["id", "customerId", "customerName", "amount", "date", "treasuryAccount", "notes", "status", "branchId", "fee", "isIntercompany", "targetBranchId", "targetBranchName", "sourceBranchId", "sourceBranchName", "targetCustomerId", "targetCustomerName", "mirrorPaymentId", "receivedByOtherBranch"];
        case "supplier_payments": return ["id", "supplierId", "supplierName", "amount", "date", "treasuryAccount", "notes", "status", "isExpense", "expenseCategory", "branchId", "fee", "isIntercompany", "targetBranchId", "targetBranchName", "sourceBranchId", "sourceBranchName", "targetSupplierId", "targetSupplierName", "mirrorPaymentId", "paidByOtherBranch"];
        case "treasury_transfers": return ["id", "date", "fromAccount", "toAccount", "amount", "fee", "notes", "status", "branchId", "isIntercompany", "fromBranchId", "fromBranchName", "toBranchId", "toBranchName", "mirrorTransferId"];
        case "expenses": return ["id", "category", "description", "amount", "date", "branchId"];
        case "journal_entries": return ["id", "date", "description", "referenceType", "referenceId", "lines", "createdAt", "branchId"];
        case "users": return ["id", "username", "password", "fullName", "role", "permissions"];
        case "logs": return ["id", "userId", "userName", "action", "timestamp"];
        case "quotations": return ["id", "customerId", "customerName", "date", "validUntil", "total", "status", "notes", "items", "deliveryDuration", "branchId", "notesDetails", "expirationDate", "companyName", "delegateName", "showTotalInPrint", "version", "originalQuotationId", "createdAt", "updatedAt"];
        case "partners": return ["id", "name", "sharePercentage", "openingBalance", "branchId"];
        case "partner_transactions": return ["id", "partnerId", "type", "amount", "date", "description", "branchId"];
        case "accounts": return ["id", "code", "name", "type", "parentId", "branchId"];
        default: return [];
    }
}

function getRowValues(table, row) {
    const branch = row.branchId || "main";
    switch (table) {
        case "products": return [row.id, row.name, row.category, row.unit, row.costPrice, row.salePrice, row.quantity, row.minQuantity, row.productType, row.barcode, branch, row.sku || "", row.warehouseId || "", row.warehouseName || ""];
        case "customers": return [row.id, row.name, row.phone, row.address, row.openingBalance, row.creditLimit, row.companyName, branch];
        case "suppliers": return [row.id, row.name, row.phone, row.address, row.openingBalance, row.companyName, branch];
        case "sales_invoices": return [row.id, row.customerId, row.customerName, row.companyName, row.date, row.paymentMethod, row.total, row.invoiceType, row.status, row.notes, JSON.stringify(row.items || []), branch];
        case "purchase_invoices": return [row.id, row.supplierId, row.supplierName, row.companyName, row.date, row.paymentMethod, row.total, row.invoiceType, row.status, row.notes, JSON.stringify(row.items || []), branch];
        case "customer_payments": return [
            row.id, row.customerId, row.customerName, Number(row.amount) || 0, row.date, row.treasuryAccount, row.notes || "", row.status || "active", branch,
            Number(row.fee) || 0, row.isIntercompany ? 1 : 0, row.targetBranchId || "", row.targetBranchName || "", row.sourceBranchId || "", row.sourceBranchName || "",
            row.targetCustomerId || "", row.targetCustomerName || "", row.mirrorPaymentId || "", row.receivedByOtherBranch ? 1 : 0
        ];
        case "supplier_payments": return [
            row.id, row.supplierId, row.supplierName, Number(row.amount) || 0, row.date, row.treasuryAccount, row.notes || "", row.status || "active",
            row.isExpense ? 1 : 0, row.expenseCategory || "", branch, Number(row.fee) || 0, row.isIntercompany ? 1 : 0, row.targetBranchId || "", row.targetBranchName || "",
            row.sourceBranchId || "", row.sourceBranchName || "", row.targetSupplierId || "", row.targetSupplierName || "", row.mirrorPaymentId || "", row.paidByOtherBranch ? 1 : 0
        ];
        case "treasury_transfers": return [
            row.id, row.date, row.fromAccount, row.toAccount, Number(row.amount) || 0, Number(row.fee) || 0, row.notes || "", row.status || "active", branch,
            row.isIntercompany ? 1 : 0, row.fromBranchId || "", row.fromBranchName || "", row.toBranchId || "", row.toBranchName || "", row.mirrorTransferId || ""
        ];
        case "expenses": return [row.id, row.category, row.description, row.amount, row.date, branch];
        case "journal_entries": return [row.id, row.date, row.description, row.referenceType || row.type || "Manual", row.referenceId, JSON.stringify(row.lines || []), row.createdAt, branch];
        case "users": return [row.id, row.username, row.password, row.fullName, row.role, JSON.stringify(row.permissions || [])];
        case "logs": return [row.id, row.userId, row.userName, row.action, row.timestamp];
        case "quotations": return [row.id, row.customerId, row.customerName, row.date, row.validUntil, row.total, row.status, row.notes, JSON.stringify(row.items || []), row.deliveryDuration || "", branch, typeof row.notesDetails === 'object' ? JSON.stringify(row.notesDetails) : (row.notesDetails || ""), row.expirationDate || "", row.companyName || "", row.delegateName || "", row.showTotalInPrint !== undefined ? (row.showTotalInPrint ? 1 : 0) : 1, row.version || 1, row.originalQuotationId || "", row.createdAt || "", row.updatedAt || ""];
        case "partners": return [row.id, row.name, row.sharePercentage, row.openingBalance, branch];
        case "partner_transactions": return [row.id, row.partnerId, row.type, row.amount, row.date, row.description, branch];
        case "accounts": return [row.id, row.code, row.name, row.type, row.parentId, branch];
        default: return [];
    }
}

// SPA Fallback - serve index.html for any non-API route (for Electron & production)
app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api/")) {
        const indexFile = path.join(distPath, "index.html");
        if (fs.existsSync(indexFile)) {
            return res.sendFile(indexFile);
        }
    }
    next();
});

app.listen(PORT, () => {
    console.log("الخادم يعمل على المنفذ " + PORT);
});

process.on("SIGINT", async () => {
    if (pgDb) {
        try { await pgDb.close(); } catch (e) {}
    }
    db.close(() => { process.exit(0); });
});
