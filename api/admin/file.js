const crypto=require("crypto");
const {GetObjectCommand,HeadObjectCommand}=require("@aws-sdk/client-s3");
const {getSignedUrl}=require("@aws-sdk/s3-request-presigner");
const {ensureSchema}=require("../_db");
const {getR2}=require("../_r2");
const reply=(res,status,body)=>{res.statusCode=status;res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify(body));};
function authorized(req){
 const raw=(req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("gs_admin="))?.slice(9);
 if(!raw||!process.env.ADMIN_SESSION_SECRET)return false;
 const [payload,sig]=raw.split(".");if(!payload||!sig)return false;
 const expected=crypto.createHmac("sha256",process.env.ADMIN_SESSION_SECRET).update(payload).digest("base64url");
 const a=Buffer.from(sig),b=Buffer.from(expected);if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return false;
 try{return JSON.parse(Buffer.from(payload,"base64url").toString()).exp>Date.now();}catch{return false;}
}
module.exports=async(req,res)=>{
 if(req.method!=="GET")return reply(res,405,{error:"Method not allowed"});
 if(!authorized(req))return reply(res,401,{error:"Please sign in again"});
 try{
  const orderRef=String(req.query?.orderRef||""),side=String(req.query?.side||"");
  if(!orderRef||!["front","back"].includes(side))return reply(res,400,{error:"Invalid file request"});
  const db=await ensureSchema(),result=await db.execute({sql:"SELECT front_artwork_key,back_artwork_key FROM orders WHERE order_ref=?",args:[orderRef]});
  if(!result.rows.length)return reply(res,404,{error:"Order not found"});
  const key=result.rows[0][side+"_artwork_key"];if(!key)return reply(res,404,{error:"No artwork file attached"});
  const {client,bucket}=getR2();await client.send(new HeadObjectCommand({Bucket:bucket,Key:key}));
  const url=await getSignedUrl(client,new GetObjectCommand({Bucket:bucket,Key:key}),{expiresIn:300});
  res.statusCode=302;res.setHeader("Cache-Control","no-store");res.setHeader("Location",url);return res.end();
 }catch(error){console.error("Artwork download failed:",error);return reply(res,503,{error:"Could not create artwork download link"});}
};
