const { ensureSchema } = require("./_db");
module.exports = async (req, res) => {
  res.setHeader("Content-Type","application/json");
  res.setHeader("Cache-Control","no-store");
  if (req.method !== "GET") { res.statusCode=405; return res.end(JSON.stringify({ok:false,error:"Method not allowed"})); }
  try {
    const db=await ensureSchema();
    await db.execute("SELECT 1");
    res.statusCode=200;
    return res.end(JSON.stringify({ok:true,database:"connected",ordersTable:"ready"}));
  } catch (error) {
    console.error("Database health check failed:",error);
    res.statusCode=503;
    return res.end(JSON.stringify({ok:false,error:"Database connection failed"}));
  }
};
