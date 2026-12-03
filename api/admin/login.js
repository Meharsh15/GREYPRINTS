const crypto=require("crypto");
const reply=(res,status,body)=>{res.statusCode=status;res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify(body));};
const safeEqual=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
module.exports=async(req,res)=>{
 if(req.method!=="POST")return reply(res,405,{error:"Method not allowed"});
 const username=process.env.ADMIN_USERNAME,password=process.env.ADMIN_PASSWORD,secret=process.env.ADMIN_SESSION_SECRET;
 if(!username||!password||!secret)return reply(res,503,{error:"Admin login is not configured. Add ADMIN_USERNAME, ADMIN_PASSWORD and ADMIN_SESSION_SECRET in Vercel."});
 try{
  const body=typeof req.body==="string"?JSON.parse(req.body):(req.body||{});
  if(!safeEqual(body.username||"",username)||!safeEqual(body.password||"",password))return reply(res,401,{error:"Incorrect password"});
  const payload=Buffer.from(JSON.stringify({exp:Date.now()+12*60*60*1000})).toString("base64url");
  const sig=crypto.createHmac("sha256",secret).update(payload).digest("base64url");
  res.setHeader("Set-Cookie",`gs_admin=${payload}.${sig}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`);
  return reply(res,200,{ok:true});
 }catch(e){return reply(res,400,{error:"Invalid request"});}
};
