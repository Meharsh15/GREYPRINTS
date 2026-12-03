const { randomUUID } = require("crypto");
const { ensureSchema } = require("./_db");
const { HeadObjectCommand } = require("@aws-sdk/client-s3");
const { getR2 } = require("./_r2");

const prices = {
  regular: { single: {100:300,200:450,300:600,500:750,1000:1000,2000:1800}, double: {100:400,200:600,300:800,500:1000,1000:1400,2000:2400} },
  texture: { single: {100:500,200:700,300:850,500:950,1000:1200,2000:2200}, double: {100:600,200:850,300:1100,500:1200,1000:1600,2000:3000} },
  shape: { single: {100:600,200:900,300:1200,500:1400,1000:1800,2000:2600}, double: {100:700,200:1000,300:1500,500:1600,1000:2000,2000:3000} },
  spotuv: { single: {100:1250,200:1800,300:2600,500:4250,1000:5500,2000:10000} }
};
const clean = (v, max=500) => String(v ?? "").trim().slice(0,max);
const reply = (res, status, body) => { res.statusCode=status; res.setHeader("Content-Type","application/json"); res.setHeader("Cache-Control","no-store"); res.end(JSON.stringify(body)); };

module.exports = async (req, res) => {
  if (req.method !== "POST") return reply(res,405,{error:"Method not allowed"});
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const name=clean(body.customerName,100), mobile=clean(body.mobile,20).replace(/\D/g,"");
    const address=clean(body.address,500), pincode=clean(body.pincode,6), city=clean(body.city,100), state=clean(body.state,100);
    const qty=Number(body.qty), style=clean(body.style,20), sides=clean(body.sides,10);
    if (!name || !/^\d{10}$/.test(mobile) || !address || !/^\d{6}$/.test(pincode) || !city || !state) return reply(res,400,{error:"Please provide valid customer and delivery details."});
    if (!Number.isInteger(qty) || !prices[style] || !prices[style][sides] || !prices[style][sides][qty]) return reply(res,400,{error:"Invalid card selection."});
    if (style==="spotuv" && sides!=="single") return reply(res,400,{error:"Spot UV is available as single-sided only."});
    const lamination=body.lamination===true, rounded=body.rounded===true;
    const cardPrice=prices[style][sides][qty], finishPrice=Math.ceil(qty/100)*100*((lamination?1:0)+(rounded?1:0));
    const deliveryPrice=qty>=1000?0:75, total=cardPrice+finishPrice+deliveryPrice;
    const artwork=body.artwork==="help"?"help":"ready";
    const frontKey=clean(body.frontArtworkKey,500),backKey=clean(body.backArtworkKey,500);
    if (artwork==="ready" && (!frontKey.startsWith("artwork/") || (sides==="double" && !backKey.startsWith("artwork/")))) return reply(res,400,{error:"Please upload your artwork files before submitting the order."});
    if (artwork==="help" && (frontKey || backKey)) return reply(res,400,{error:"Unexpected artwork upload."});
    if (artwork==="ready" && !clean(body.frontArtworkName,180)) return reply(res,400,{error:"Front artwork filename is required."});
    if (artwork==="ready" && sides==="double" && !clean(body.backArtworkName,180)) return reply(res,400,{error:"Back artwork filename is required for double-sided cards."});
    const now=new Date().toISOString(), id=randomUUID();
    const orderRef="GS"+now.slice(2,10).replace(/-/g,"")+randomUUID().slice(0,4).toUpperCase();
    const db=await ensureSchema();
    if (artwork==="ready") {
      const {client,bucket}=getR2();
      await client.send(new HeadObjectCommand({Bucket:bucket,Key:frontKey}));
      if (sides==="double") await client.send(new HeadObjectCommand({Bucket:bucket,Key:backKey}));
    }
    await db.execute({
      sql:`INSERT INTO orders (
        id,order_ref,created_at,updated_at,customer_name,mobile,address,pincode,city,state,
        quantity,card_style,printing_sides,lamination,rounded_corners,artwork_type,
        front_artwork_name,back_artwork_name,front_artwork_key,back_artwork_key,notes,card_price,finishing_price,delivery_price,total_before_gst,status
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'new')`,
      args:[id,orderRef,now,now,name,mobile,address,pincode,city,state,qty,style,sides,lamination?1:0,rounded?1:0,artwork,clean(body.frontArtworkName,180)||null,clean(body.backArtworkName,180)||null,frontKey||null,backKey||null,clean(body.notes,1500)||null,cardPrice,finishPrice,deliveryPrice,total]
    });
    return reply(res,201,{ok:true,orderRef,createdAt:now,amountBeforeGst:total});
  } catch (error) {
    console.error("Order save failed:",error);
    return reply(res,500,{error:"We could not save your order right now. Please try again or contact us on WhatsApp."});
  }
};
