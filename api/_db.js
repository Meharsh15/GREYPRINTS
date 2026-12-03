const { createClient } = require("@libsql/client");

let client;
let initialized;

function getClient() {
  if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
    throw new Error("Turso environment variables are not configured");
  }
  if (!client) {
    client = createClient({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN
    });
  }
  return client;
}

async function ensureSchema() {
  if (!initialized) {
    initialized = (async () => {
      const db = getClient();
      await db.execute(`
        CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY,
          order_ref TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          customer_name TEXT NOT NULL,
          mobile TEXT NOT NULL,
          address TEXT NOT NULL,
          pincode TEXT NOT NULL,
          city TEXT NOT NULL,
          state TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          card_style TEXT NOT NULL,
          printing_sides TEXT NOT NULL,
          lamination INTEGER NOT NULL DEFAULT 0,
          rounded_corners INTEGER NOT NULL DEFAULT 0,
          artwork_type TEXT NOT NULL,
          front_artwork_name TEXT,
          back_artwork_name TEXT,
          notes TEXT,
          card_price INTEGER NOT NULL,
          finishing_price INTEGER NOT NULL,
          delivery_price INTEGER NOT NULL,
          total_before_gst INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'new',
          admin_notes TEXT
        )
      `);
      await db.execute("CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at)");
      await db.execute("CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)");
      await db.execute("CREATE INDEX IF NOT EXISTS idx_orders_mobile ON orders(mobile)");
      for (const column of ["front_artwork_key TEXT","back_artwork_key TEXT"]) {
        try { await db.execute("ALTER TABLE orders ADD COLUMN " + column); } catch (error) {
          if (!String(error.message || "").toLowerCase().includes("duplicate column")) throw error;
        }
      }
    })().catch((error) => {
      initialized = null;
      throw error;
    });
  }
  await initialized;
  return getClient();
}

module.exports = { getClient, ensureSchema };
