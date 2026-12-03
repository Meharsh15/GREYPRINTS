const { S3Client } = require("@aws-sdk/client-s3");
let client;
function getR2(){
  const account=process.env.R2_ACCOUNT_ID,key=process.env.R2_ACCESS_KEY_ID,secret=process.env.R2_SECRET_ACCESS_KEY;
  if(!account||!key||!secret||!process.env.R2_BUCKET_NAME) throw new Error("R2 storage environment variables are not configured");
  if(!client) client=new S3Client({region:"auto",endpoint:`https://${account}.r2.cloudflarestorage.com`,credentials:{accessKeyId:key,secretAccessKey:secret}});
  return {client,bucket:process.env.R2_BUCKET_NAME};
}
function safeFilename(name){return String(name||"artwork").normalize("NFKC").replace(/[^a-zA-Z0-9._-]+/g,"_").slice(-120)||"artwork";}
const allowedTypes=new Set(["application/pdf","image/png","image/jpeg","image/tiff","application/postscript","application/illustrator","application/eps"]);
module.exports={getR2,safeFilename,allowedTypes};
