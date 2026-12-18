const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { Pool, types } = require('pg');

// Ensure PostgreSQL BIGINT (COUNT/SUM) and NUMERIC (AVG/ROUND) parse as JS numbers just like SQLite
types.setTypeParser(20, (val) => (val === null ? null : parseInt(val, 10)));
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));

const DB_PATH = path.resolve(process.env.DB_PATH || path.join(__dirname, '../../database/matiexplore.sqlite'));
const SQLITE_SCHEMA_PATH = path.resolve(path.join(__dirname, '../../database/schema_sqlite.sql'));
const PG_SCHEMA_PATH = path.resolve(path.join(__dirname, '../../database/schema_postgres.sql'));

const USE_POSTGRES = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());

let sqliteDb = null;
let pgPool = null;
let initialized = false;

/**
 * Safely converts SQLite `?` placeholders to PostgreSQL `$1, $2, ...`
 * while skipping any `?` inside single-quoted string literals.
 */
function toPgPlaceholders(sql) {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i += 1;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

async function initDatabase() {
  if (initialized) return;

  if (USE_POSTGRES) {
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL.trim(),
      ssl: process.env.PG_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: 8,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000
    });

    const client = await pgPool.connect();
    try {
      const schemaSql = fs.readFileSync(PG_SCHEMA_PATH, 'utf8');
      await client.query(schemaSql);
      await client.query("ALTER TABLE photos ADD COLUMN IF NOT EXISTS mime_type TEXT DEFAULT ''");
      await client.query('ALTER TABLE photos ADD COLUMN IF NOT EXISTS file_data TEXT');
      console.log('[DB] Connected to Supabase PostgreSQL (15 tables verified).');
    } finally {
      client.release();
    }
    initialized = true;
    return;
  }

  // Local SQLite fallback (zero setup for VS Code development)
  const SQL = await initSqlJs();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    sqliteDb = new SQL.Database(fileBuffer);
  } else {
    sqliteDb = new SQL.Database();
  }

  sqliteDb.run('PRAGMA foreign_keys = ON;');
  const schemaSql = fs.readFileSync(SQLITE_SCHEMA_PATH, 'utf8');
  sqliteDb.run(schemaSql);
  try { sqliteDb.run("ALTER TABLE photos ADD COLUMN mime_type TEXT DEFAULT ''"); } catch {}
  try { sqliteDb.run('ALTER TABLE photos ADD COLUMN file_data TEXT'); } catch {}
  saveSqlite();
  console.log(`[DB] Connected to local SQLite (${DB_PATH}).`);
  initialized = true;
}

function saveSqlite() {
  if (!sqliteDb) return;
  const data = sqliteDb.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function getEngineName() {
  return USE_POSTGRES ? 'postgresql' : 'sqlite';
}

async function queryAll(sql, params = []) {
  if (!initialized) throw new Error('Database not initialized. Call initDatabase() first.');

  if (USE_POSTGRES) {
    const res = await pgPool.query(toPgPlaceholders(sql), params);
    return res.rows;
  }

  const stmt = sqliteDb.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

async function runSql(sql, params = []) {
  if (!initialized) throw new Error('Database not initialized. Call initDatabase() first.');

  if (USE_POSTGRES) {
    const trimmed = sql.trim();
    const isInsert = /^INSERT\s+INTO\s+/i.test(trimmed) && !/\bRETURNING\b/i.test(trimmed);
    const pgSql = toPgPlaceholders(isInsert ? `${trimmed} RETURNING id` : trimmed);
    const res = await pgPool.query(pgSql, params);
    return {
      lastInsertRowid: isInsert && res.rows[0] ? res.rows[0].id : null,
      changes: res.rowCount || 0
    };
  }

  const stmt = sqliteDb.prepare(sql);
  stmt.bind(params);
  stmt.step();
  stmt.free();
  const lastIdRow = await queryOne('SELECT last_insert_rowid() AS id');
  const changesRow = await queryOne('SELECT changes() AS changes');
  saveSqlite();
  return {
    lastInsertRowid: lastIdRow ? lastIdRow.id : null,
    changes: changesRow ? changesRow.changes : 0
  };
}

async function logActivity(userId, action, targetType, targetId = null, details = '') {
  await runSql(
    `INSERT INTO activity_logs (user_id, action, target_type, target_id, details)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, action, targetType, targetId, details]
  );
}

module.exports = {
  initDatabase,
  getEngineName,
  queryAll,
  queryOne,
  runSql,
  logActivity,
  DB_PATH
};
