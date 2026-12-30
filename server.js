"use strict";
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const root = __dirname;
const routes = new Set(["/", "/about", "/book-now", "/play-zones", "/birthday-parties", "/faq", "/contact"]);
const aliases = {"/index":"/","/index-2":"/","/program":"/play-zones","/program-details":"/play-zones","/programs":"/play-zones","/price-list":"/play-zones","/team":"/about","/team-details":"/about","/news":"/about","/news-details":"/about","/faqs":"/faq","/contact-us":"/contact","/book":"/book-now","/booking":"/book-now","/birthday":"/birthday-parties","/parties":"/birthday-parties","/party":"/birthday-parties"};
const mime = {".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".gif":"image/gif",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf",".ico":"image/x-icon",".txt":"text/plain; charset=utf-8",".xml":"application/xml; charset=utf-8",".webmanifest":"application/manifest+json"};
const publicFiles = new Set(["/robots.txt","/sitemap.xml","/llms.txt","/site.webmanifest"]);
function json(res,status,obj) {
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(obj));
}
const error = (res,status,message) => json(res,status,{success:false,message});
const integer = n => Number.isSafeInteger(n)&&n>0;
function safeBooking(v) {
  if(!v||typeof v!=="object"||Array.isArray(v)) return null;
  const {phone,name,planId,zoneId,ageGroup,children}=v;
  if(typeof phone!=="string"||!/^\+?[0-9\s-]{10,20}$/.test(phone)||typeof name!=="string"||!name.trim()||name.length>100||!integer(planId)||(zoneId!=null&&!integer(zoneId))||typeof ageGroup!=="string"||!ageGroup||ageGroup.length>20||!Array.isArray(children)||children.length<1||children.length>10) return null;
  if(children.some(c=>!c||typeof c.name!=="string"||!c.name.trim()||c.name.length>100))return null;
  return {phone,name:name.trim(),planId,zoneId:zoneId??null,ageGroup,children:children.map(c=>({name:c.name.trim(),ageGroup}))};
}
function createServer(options={}) {
  const crmBase = (options.crmBase??process.env.CRM_BASE_URL??"https://creamy-utopia-api.easyspawn.com").replace(/\/$/,"");
  const crmKey = options.crmKey??process.env.CRM_TENANT_KEY??"";
  const tenantId = Number(options.tenantId??process.env.CRM_TENANT_ID??22);
  const origins = new Set((options.origins??process.env.WEB_ORIGINS??"https://zorbikidsclub.com,https://www.zorbikidsclub.com,https://zorbi-kids-club-web.preview.easyspawn.com").split(","));
  let minute = 0, counts = new Map();
  return http.createServer(async (req,res)=>{
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options","SAMEORIGIN");
    let url;
    try {url=new URL(req.url,"http://local");} catch {return error(res,400,"Invalid request");}
    if(url.pathname==="/healthz")return json(res,200,{ok:true,crmConfigured:Boolean(crmKey),tenant:tenantId});
    if(url.pathname.startsWith("/api/")){
      const isZones = req.method==="GET"&&url.pathname==="/api/zones";
      const isPlans = req.method==="GET"&&url.pathname==="/api/admission-plans";
      const isBooking = req.method==="POST"&&url.pathname==="/api/bookings";
      if(!isZones&&!isPlans&&!isBooking)return error(res,404,"Not available");
      if(!crmKey||tenantId!==22)return error(res,503,"Booking service is not configured");
      if(isBooking&&!origins.has(req.headers.origin))return error(res,403,"Origin not allowed");
      const current=Math.floor(Date.now()/60000);if(current!==minute){counts.clear();minute=current;}
      const bucket=(isBooking?"booking":"read"),max=isBooking?50:600;
      counts.set(bucket,(counts.get(bucket)||0)+1);if(counts.get(bucket)>max)return error(res,429,"Please try again shortly");
      let target = url.pathname, body;
      if(isPlans){const id=Number(url.searchParams.get("zoneId"));if(!integer(id))return error(res,422,"Choose a valid zone");target+="?zoneId="+id;}
      if(isBooking){
        if(!(req.headers["content-type"]||"").startsWith("application/json"))return error(res,415,"JSON required");
        let raw="";try{for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>16384)return error(res,413,"Request too large");}
        const parsed=safeBooking(JSON.parse(raw));if(!parsed)return error(res,422,"Check booking details");body=JSON.stringify(parsed);}catch{return error(res,400,"Invalid booking");}
      }
      try{
        const upstream=await fetch(crmBase+target,{method:req.method,headers:{"X-Tenant-Key":crmKey,"Accept":"application/json",...(body?{"Content-Type":"application/json"}:{})},body,redirect:"error",signal:AbortSignal.timeout(12000)});
        const payload=await upstream.json();
        if(!upstream.ok)return error(res,upstream.status===422?422:upstream.status===429?429:502,"Booking service could not complete the request");
        if(!payload.success)return error(res,502,"Booking service unavailable");
        if(!isBooking){
          if(!Array.isArray(payload.data)||payload.data.some(x=>x.tenant_id!=null&&Number(x.tenant_id)!==tenantId))return error(res,502,"Booking data unavailable");
          return json(res,200,{success:true,data:payload.data});
        }
        const d=payload.data;if(!d||typeof d.bookingId!=="string")return error(res,502,"Booking confirmation unavailable");
        return json(res,upstream.status,{success:true,data:{bookingId:d.bookingId,status:d.status,estimatedAmount:d.estimatedAmount}});
      }catch{return error(res,502,"Booking service unavailable");}
    }
    if(!["GET","HEAD"].includes(req.method))return error(res,405,"Method not allowed");
    let pathname;try{pathname=decodeURIComponent(url.pathname);}catch{return error(res,400,"Invalid URL");}
    if(pathname.includes("..")||pathname.includes("\\")||pathname.includes("\0"))return error(res,404,"Not found");
    let clean=pathname!=="/"?pathname.replace(/\/$/,"").replace(/\.html$/i,""):pathname;
    if(aliases[clean])clean=aliases[clean];
    const sendFile=async(file,status=200)=>{try{const data=await fs.readFile(path.join(root,file));res.writeHead(status,{"Content-Type":mime[path.extname(file).toLowerCase()]||"application/octet-stream","Cache-Control":file.endsWith(".html")?"no-cache":"public, max-age=3600"});res.end(req.method==="HEAD"?undefined:data);}catch{if(status===404)return error(res,404,"Not found");return sendFile("404.html",404);}};
    if(routes.has(clean)){if(clean!==pathname){res.writeHead(301,{Location:clean+url.search});return res.end();}return sendFile(clean==="/"?"index.html":clean.slice(1)+".html");}
    if(publicFiles.has(pathname)||(/^\/assets\/[a-zA-Z0-9_./ -]+$/.test(pathname)&&Object.hasOwn(mime,path.extname(pathname).toLowerCase())))return sendFile(pathname.slice(1));
    return sendFile("404.html",404);
  });
}
module.exports={createServer,safeBooking};
if(require.main===module)createServer().listen(Number(process.env.PORT||3000),"0.0.0.0");
