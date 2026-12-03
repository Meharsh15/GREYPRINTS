const crypto=require("crypto");
const {PutObjectCommand}=require("@aws-sdk/client-s3");
const {getSignedUrl}=require("@aws-sdk/s3-request-presigner");
const {getR2,safeFilename,allowedTypes}=require("../_r2");
const reply=(res,status,body)=>{res.statusCode=status;res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify(body));};
module.exports=async(req,res)=>{
 if(req.method!=="POST")return reply(res,405,{error:"Method not allowed"});
 try{
  const body=typeof req.body==="string"?JSON.parse(req.body):(req.body||{});
  const name=safeFilename(body.filename),type=String(body.contentType||"").toLowerCase(),size=Number(body.size);
  if(!allowedTypes.has(type))return reply(res,400,{error:"Unsupported artwork format. Use PDF, PNG, JPG, TIFF, AI or EPS."});
  if(!Number.isInteger(size)||size<1||size>25*1024*1024)return reply(res,400,{error:"Each artwork file must be 25 MB or smaller."});
  const {client,bucket}=getR2(),key=`artwork/${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}-${name}`;
  const command=new PutObjectCommand({Bucket:bucket,Key:key,ContentType:type,Metadata:{originalname:name}});
  const uploadUrl=await getSignedUrl(client,command,{expiresIn:600});
  return reply(res,200,{ok:true,key,uploadUrl,expiresIn:600});
 }catch(error){console.error("R2 presign failed:",error);return reply(res,503,{error:"Artwork storage is not configured or unavailable."});}
};
