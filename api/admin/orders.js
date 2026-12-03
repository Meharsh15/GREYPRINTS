const crypto=require("crypto");
const {ensureSchema}=require("../_db");
const statuses=["new","contacted","confirmed","in_production","dispatched","completed","cancelled"];
const reply=(res,status,body)=>{res.statusCode=status;res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify(body));};
function authorized(req){
 const raw=(req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("gs_admin="))?.slice(9);
 if(!raw||!process.env.ADMIN_SESSION_SECRET)return false;
 const [payload,sig]=raw.split(".");
 if(!payload||!sig)return false;
 const expected=crypto.createHmac("sha256",process.env.ADMIN_SESSION_SECRET).update(payload).digest("base64url");
 const a=Buffer.from(sig),b=Buffer.from(expected);
 if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return false;
 try{return JSON.parse(Buffer.from(payload,"base64url").toString()).exp>Date.now();}catch{return false;}
}
module.exports=async(req,res)=>{
 if(!authorized(req))return reply(res,401,{error:"Please sign in again"});
 try{
  const db=await ensureSchema();
  if(req.method==="GET"){
   const status=String(req.query?.status||"").trim(),q=String(req.query?.q||"").trim().slice(0,100);
   let sql="SELECT * FROM orders WHERE 1=1",args=[];
   if(status&&statuses.includes(status)){sql+=" AND status=?";args.push(status);}
   if(q){sql+=" AND (order_ref LIKE ? OR customer_name LIKE ? OR mobile LIKE ?)";args.push("%"+q+"%","%"+q+"%","%"+q+"%");}
   sql+=" ORDER BY created_at DESC LIMIT 250";
   const result=await db.execute({sql,args});
   return reply(res,200,{orders:result.rows});
  }
  if(req.method==="PATCH"){
   const body=typeof req.body==="string"?JSON.parse(req.body):(req.body||{});
   const status=String(body.status||"");
   if(!statuses.includes(status)||!body.orderRef)return reply(res,400,{error:"Invalid order update"});
   await db.execute({sql:"UPDATE orders SET status=?,admin_notes=?,updated_at=? WHERE order_ref=?",args:[status,String(body.adminNotes||"").slice(0,2000),new Date().toISOString(),String(body.orderRef).slice(0,40)]});
   return reply(res,200,{ok:true});
  }
  return reply(res,405,{error:"Method not allowed"});
 }catch(error){console.error("Admin orders error:",error);return reply(res,500,{error:"Could not load orders"});}
};
