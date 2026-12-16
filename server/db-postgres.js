const { Pool } = require("pg");

const TABLE_COLUMNS = {
    products: ["id", "name", "category", "unit", "costPrice", "salePrice", "quantity", "minQuantity", "productType", "barcode", "branchId", "sku", "warehouseId", "warehouseName"],
    customers: ["id", "name", "phone", "address", "openingBalance", "creditLimit", "companyName", "branchId"],
    suppliers: ["id", "name", "phone", "address", "openingBalance", "companyName", "branchId"],
    sales_invoices: ["id", "customerId", "customerName", "companyName", "date", "paymentMethod", "total", "invoiceType", "status", "notes", "items", "printOptions", "branchId"],
    purchase_invoices: ["id", "supplierId", "supplierName", "companyName", "date", "paymentMethod", "total", "invoiceType", "status", "notes", "items", "branchId"],
    customer_payments: ["id", "customerId", "customerName", "amount", "date", "treasuryAccount", "notes", "status", "branchId", "fee", "isIntercompany", "targetBranchId", "targetBranchName", "sourceBranchId", "sourceBranchName", "targetCustomerId", "targetCustomerName", "mirrorPaymentId", "receivedByOtherBranch"],
    supplier_payments: ["id", "supplierId", "supplierName", "amount", "date", "treasuryAccount", "notes", "status", "isExpense", "expenseCategory", "branchId", "fee", "isIntercompany", "targetBranchId", "targetBranchName", "sourceBranchId", "sourceBranchName", "targetSupplierId", "targetSupplierName", "mirrorPaymentId", "paidByOtherBranch"],
    treasury_transfers: ["id", "date", "fromAccount", "toAccount", "amount", "fee", "notes", "status", "branchId", "isIntercompany", "fromBranchId", "fromBranchName", "toBranchId", "toBranchName", "mirrorTransferId"],
    expenses: ["id", "category", "description", "amount", "date", "branchId"],
    journal_entries: ["id", "date", "description", "referenceType", "referenceId", "lines", "createdAt", "branchId"],
    users: ["id", "username", "password", "fullName", "role", "permissions"],
    logs: ["id", "userId", "userName", "action", "timestamp"],
    quotations: ["id", "customerId", "customerName", "date", "validUntil", "total", "status", "notes", "items", "deliveryDuration", "branchId", "notesDetails", "expirationDate", "companyName", "delegateName", "showTotalInPrint", "version", "originalQuotationId", "createdAt", "updatedAt"],
    partners: ["id", "name", "sharePercentage", "openingBalance", "branchId"],
    partner_transactions: ["id", "partnerId", "type", "amount", "date", "description", "branchId"],
    accounts: ["id", "code", "name", "type", "parentId", "branchId"]
};

const BOOLEAN_COLS = new Set([
    "isIntercompany",
    "receivedByOtherBranch",
    "paidByOtherBranch",
    "isExpense",
    "showTotalInPrint"
]);

const NUMERIC_COLS = new Set([
    "costPrice", "salePrice", "quantity", "minQuantity", "openingBalance", "creditLimit",
    "total", "amount", "fee", "sharePercentage", "version"
]);

const JSON_COLS = new Set([
    "items", "lines", "permissions", "notesDetails", "printOptions"
]);

function quoteIdent(col) {
    return /^[a-z_][a-z0-9_]*$/.test(col) ? col : `"${col}"`;
}

function normalizeValue(col, val) {
    if (BOOLEAN_COLS.has(col)) {
        if (val === undefined || val === null || val === "") return false;
        return val === true || val === 1 || val === "1" || val === "true";
    }
    if (NUMERIC_COLS.has(col)) {
        if (val === undefined || val === null || val === "") {
            return col === "version" ? 1 : 0;
        }
        const n = Number(val);
        return Number.isFinite(n) ? n : 0;
    }
    if (JSON_COLS.has(col)) {
        if (val === undefined || val === null || val === "") {
            return col === "notesDetails" ? null : "[]";
        }
        if (typeof val === "string") {
            try {
                JSON.parse(val);
                return val;
            } catch {
                return col === "notesDetails" ? null : "[]";
            }
        }
        return JSON.stringify(val);
    }
    if (val === undefined) return null;
    return val;
}

function getRowValues(table, row) {
    const cols = TABLE_COLUMNS[table] || [];
    const branch = row.branchId || "main";
    return cols.map((col) => {
        if (col === "branchId") return branch;
        if (col === "status" && !row.status) {
            return table === "quotations" ? "pending" : "active";
        }
        if (col === "invoiceType" && !row.invoiceType) {
            return table === "sales_invoices" ? "sale" : "purchase";
        }
        if (col === "referenceType") {
            return row.referenceType || row.type || "Manual";
        }
        if (col === "showTotalInPrint") {
            return row.showTotalInPrint !== undefined ? Boolean(row.showTotalInPrint) : true;
        }
        return normalizeValue(col, row[col]);
    });
}

function normalizeRowOutput(row) {
    if (!row || typeof row !== "object") return row;
    const out = { ...row };
    for (const key of ["items", "lines", "permissions", "notesDetails", "printOptions"]) {
        if (typeof out[key] === "string") {
            try { out[key] = JSON.parse(out[key]); } catch { out[key] = key === "notesDetails" ? null : []; }
        }
    }
    for (const col of NUMERIC_COLS) {
        if (out[col] !== undefined && out[col] !== null && typeof out[col] === "string") {
            const n = Number(out[col]);
            if (Number.isFinite(n)) out[col] = n;
        }
    }
    return out;
}

class PostgresAdapter {
    constructor(connectionString) {
        this.pool = new Pool({
            connectionString,
            ssl: { rejectUnauthorized: false },
            max: 10,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 10000
        });
        this.pool.on("error", (err) => {
            console.error("⚠️ Supabase Pool Error:", err.message);
        });
    }

    async healthCheck() {
        const start = Date.now();
        try {
            const checkTables = ["products", "customers", "suppliers", "quotations", "sales_invoices", "purchase_invoices", "accounts", "journal_entries"];
            const countPromises = checkTables.map(async (tbl) => {
                const countRes = await this.pool.query(`SELECT COUNT(*)::int AS c FROM ${quoteIdent(tbl)}`);
                return [tbl, countRes.rows?.[0]?.c || 0];
            });
            const [entries, polRes] = await Promise.all([
                Promise.all(countPromises),
                this.pool.query(`SELECT COUNT(*)::int AS c FROM pg_policies WHERE schemaname = 'public'`)
            ]);

            const tableCounts = Object.fromEntries(entries);
            const totalCloudRecords = entries.reduce((sum, [, c]) => sum + c, 0);
            const policyCount = polRes.rows?.[0]?.c || 0;

            return {
                status: "OK",
                connected: true,
                database: "supabase",
                databaseLabel: "Supabase Cloud (PostgreSQL)",
                latencyMs: Date.now() - start,
                rlsStatus: policyCount >= 16 ? "ok" : "warning",
                policyCount,
                totalCloudRecords,
                tableCounts,
                timestamp: new Date().toISOString()
            };
        } catch (err) {
            const isPerm = err.code === "42501" || /permission|policy|rls/i.test(err.message || "");
            return {
                status: isPerm ? "PERMISSION_ERROR" : "ERROR",
                connected: false,
                database: "supabase",
                databaseLabel: "Supabase Cloud (PostgreSQL)",
                latencyMs: Date.now() - start,
                rlsStatus: isPerm ? "denied" : "unknown",
                totalCloudRecords: 0,
                tableCounts: {},
                error: err.message,
                timestamp: new Date().toISOString()
            };
        }
    }

    async seedDefaults() {
        const branchesToSeed = ["main", "branch_1792042133332", "factory"];
        for (const bId of branchesToSeed) {
            await this.pool.query(
                `INSERT INTO accounts (id, code, name, type, "parentId", "isSystem", "branchId")
                 VALUES ($1, '2102', 'جاري الشركات الشقيقة (الأطراف ذات العلاقة)', 'دائن', '21', true, $2)
                 ON CONFLICT (id) DO NOTHING`,
                ["acc_2102_" + bId, bId]
            );
        }
    }

    async getKv(key) {
        const res = await this.pool.query("SELECT value FROM kv_store WHERE key = $1", [key]);
        if (!res.rows || res.rows.length === 0) return [];
        const val = res.rows[0].value;
        if (typeof val === "string") {
            try { return JSON.parse(val); } catch { return []; }
        }
        return val ?? [];
    }

    async setKv(key, data) {
        const jsonVal = JSON.stringify(data === undefined ? [] : data);
        await this.pool.query(
            `INSERT INTO kv_store (key, value, "updatedAt")
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`,
            [key, jsonVal]
        );
    }

    async getAllKv() {
        const res = await this.pool.query("SELECT key, value FROM kv_store");
        const result = {};
        for (const row of res.rows || []) {
            if (typeof row.value === "string") {
                try { result[row.key] = JSON.parse(row.value); } catch { result[row.key] = row.value; }
            } else {
                result[row.key] = row.value;
            }
        }
        return result;
    }

    async selectTable(table, branch, branchTables) {
        let sql = `SELECT * FROM ${quoteIdent(table)}`;
        const params = [];
        if (branch && branch !== "all" && branchTables.includes(table)) {
            sql += ` WHERE ("branchId" = $1 OR ("branchId" IS NULL AND $2 = 'main'))`;
            params.push(branch, branch);
        }
        const res = await this.pool.query(sql, params);
        return (res.rows || []).map(normalizeRowOutput);
    }

    async getById(table, id) {
        const res = await this.pool.query(`SELECT * FROM ${quoteIdent(table)} WHERE id = $1`, [id]);
        return res.rows && res.rows[0] ? normalizeRowOutput(res.rows[0]) : null;
    }

    async upsertRow(table, data) {
        const cols = TABLE_COLUMNS[table];
        if (!cols || cols.length === 0) throw new Error(`Unsupported table: ${table}`);
        const values = getRowValues(table, data);
        const quotedCols = cols.map(quoteIdent);
        const placeholders = cols.map((col, idx) =>
            JSON_COLS.has(col) ? `$${idx + 1}::jsonb` : `$${idx + 1}`
        );
        const updates = cols
            .filter((c) => c !== "id")
            .map((c) => `${quoteIdent(c)} = EXCLUDED.${quoteIdent(c)}`);

        const sql = `
            INSERT INTO ${quoteIdent(table)} (${quotedCols.join(", ")})
            VALUES (${placeholders.join(", ")})
            ON CONFLICT (id) DO UPDATE SET ${updates.join(", ")}
        `;
        await this.pool.query(sql, values);
    }

    async updateRowById(table, id, data) {
        const rowData = { ...data, id: data.id || id };
        await this.upsertRow(table, rowData);
    }

    async deleteById(table, id) {
        const res = await this.pool.query(`DELETE FROM ${quoteIdent(table)} WHERE id = $1`, [id]);

        if (table === "sales_invoices") {
            await this.pool.query(
                `DELETE FROM purchase_invoices WHERE id = $1 OR id = $2 OR notes LIKE $3`,
                ["PUR-IC-" + id, id, "%فاتورة مبيعات #" + id + "%"]
            );
            await this.pool.query(
                `DELETE FROM journal_entries WHERE "referenceId" = $1 OR "referenceId" = $2 OR id = $3 OR id LIKE $4`,
                [id, "VOID-" + id, "JE-REV-" + id, "%-" + id + "%"]
            );
        } else if (table === "purchase_invoices") {
            if (id.startsWith("PUR-IC-")) {
                const salesId = id.replace("PUR-IC-", "");
                await this.pool.query(`DELETE FROM sales_invoices WHERE id = $1`, [salesId]);
            }
            await this.pool.query(
                `DELETE FROM journal_entries WHERE "referenceId" = $1 OR "referenceId" = $2 OR id = $3 OR "referenceId" LIKE $4`,
                [id, "VOID-" + id, "JE-" + id, "%-" + id + "%"]
            );
        } else if (table === "expenses") {
            await this.pool.query(
                `DELETE FROM journal_entries WHERE "referenceId" = $1 OR "referenceId" = $2 OR id = $3`,
                [id, "VOID-" + id, "JE-EXP-" + id]
            );
        } else if (table === "partner_transactions") {
            await this.pool.query(
                `DELETE FROM journal_entries WHERE "referenceId" = $1 OR "referenceId" = $2`,
                [id, "VOID-" + id]
            );
        } else if (table === "treasury_transfers") {
            const mirrorId = id.startsWith("TR-IC-") ? id.replace("TR-IC-", "") : "TR-IC-" + id;
            await this.pool.query(`DELETE FROM treasury_transfers WHERE id = $1`, [mirrorId]);
            await this.pool.query(
                `DELETE FROM journal_entries WHERE "referenceId" = $1 OR "referenceId" = $2 OR id = $3 OR id = $4`,
                [id, mirrorId, "JE-TR-" + id, "JE-TR-IC-" + id]
            );
        } else if (table === "supplier_payments") {
            const mirrorId = id.startsWith("SP-IC-") ? id.replace("SP-IC-", "") : "SP-IC-" + id;
            await this.pool.query(`DELETE FROM supplier_payments WHERE id = $1`, [mirrorId]);
            await this.pool.query(
                `DELETE FROM journal_entries WHERE "referenceId" = $1 OR "referenceId" = $2 OR id = $3 OR id = $4`,
                [id, mirrorId, "JE-SP-" + id, "JE-SP-IC-" + id]
            );
        } else if (table === "customer_payments") {
            const mirrorId = id.startsWith("CP-IC-") ? id.replace("CP-IC-", "") : "CP-IC-" + id;
            await this.pool.query(`DELETE FROM customer_payments WHERE id = $1`, [mirrorId]);
            await this.pool.query(
                `DELETE FROM journal_entries WHERE "referenceId" = $1 OR "referenceId" = $2 OR id = $3 OR id = $4`,
                [id, mirrorId, "JE-CP-" + id, "JE-CP-IC-" + id]
            );
        }

        return res.rowCount || 0;
    }

    async clearAll(tables) {
        const client = await this.pool.connect();
        try {
            await client.query("BEGIN");
            for (const table of tables) {
                await client.query(`DELETE FROM ${quoteIdent(table)}`);
            }
            await client.query("COMMIT");
        } catch (err) {
            await client.query("ROLLBACK");
            throw err;
        } finally {
            client.release();
        }
    }

    async close() {
        await this.pool.end();
    }
}

module.exports = { PostgresAdapter, TABLE_COLUMNS };
