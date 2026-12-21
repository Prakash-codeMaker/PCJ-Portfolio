import { createHash, createHmac } from "node:crypto";
import { gzipSync } from "node:zlib";

const sha256 = value => createHash("sha256").update(value).digest("hex");
const hmac = (key, value, encoding) => createHmac("sha256", key).update(value).digest(encoding);
const encode = value => encodeURIComponent(value).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());

function canonicalQuery(url) {
  return [...url.searchParams.entries()]
    .map(([k,v]) => [encode(k),encode(v)])
    .sort((a,b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
    .map(([k,v]) => k + "=" + v).join("&");
}
function signS3(method, url, body, contentType) {
  const accessKey=process.env.AWS_ACCESS_KEY_ID,secretKey=process.env.AWS_SECRET_ACCESS_KEY,region=process.env.AWS_REGION;
  if(!accessKey||!secretKey||!region)throw new Error("Object storage credentials are not configured.");
  const amzDate=new Date().toISOString().replace(/[:-]|\.\d{3}/g,""),dateStamp=amzDate.slice(0,8);
  const payloadHash=sha256(body||Buffer.alloc(0));
  const headers={host:url.host,"x-amz-content-sha256":payloadHash,"x-amz-date":amzDate};
  if(contentType)headers["content-type"]=contentType;
  const names=Object.keys(headers).sort(),canonicalHeaders=names.map(n=>n+":"+String(headers[n]).trim()+"\n").join(""),signedHeaders=names.join(";");
  const canonicalUri=url.pathname.split("/").map((part,index)=>index===0?"":encode(decodeURIComponent(part))).join("/");
  const canonicalRequest=[method,canonicalUri,canonicalQuery(url),canonicalHeaders,signedHeaders,payloadHash].join("\n");
  const scope=dateStamp+"/"+region+"/s3/aws4_request";
  const stringToSign="AWS4-HMAC-SHA256\n"+amzDate+"\n"+scope+"\n"+sha256(canonicalRequest);
  const kDate=hmac("AWS4"+secretKey,dateStamp),kRegion=hmac(kDate,region),kService=hmac(kRegion,"s3"),kSigning=hmac(kService,"aws4_request");
  headers.authorization="AWS4-HMAC-SHA256 Credential="+accessKey+"/"+scope+", SignedHeaders="+signedHeaders+", Signature="+hmac(kSigning,stringToSign,"hex");
  return headers;
}
async function s3Request(method,key,body,contentType,query){
  const endpoint=process.env.AWS_ENDPOINT_URL_S3,bucket=process.env.BACKUP_BUCKET;
  if(!endpoint||!bucket)throw new Error("Object storage endpoint or bucket is not configured.");
  const url=new URL(endpoint);url.pathname="/"+encode(bucket)+(key?"/"+key.split("/").map(encode).join("/"):"");
  if(query)for(const [k,v] of Object.entries(query))url.searchParams.set(k,v);
  const response=await fetch(url,{method,headers:signS3(method,url,body,contentType),body:method==="PUT"?body:undefined});
  if(!response.ok)throw new Error("Object storage "+method+" failed ("+response.status+"): "+(await response.text()).slice(0,400));
  return response;
}
async function listBackupKeys(){
  const xml=await (await s3Request("GET","",null,null,{"list-type":"2","prefix":"daily/"})).text();
  return [...xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map(m=>m[1].replaceAll("&amp;","&").replaceAll("&lt;","<").replaceAll("&gt;",">"));
}
async function pruneOldBackups(now){
  const keepDays=Math.max(7,Math.min(90,Number(process.env.BACKUP_RETENTION_DAYS)||30)),cutoff=now.getTime()-keepDays*86400000,keys=await listBackupKeys();
  let deleted=0;
  for(const key of keys){
    const match=key.match(/^daily\/(\d{4}-\d{2}-\d{2})\//);
    if(match){const day=Date.parse(match[1]+"T00:00:00Z");if(Number.isFinite(day)&&day<cutoff){await s3Request("DELETE",key,Buffer.alloc(0),null,null);deleted++;}}
  }
  return {listed:keys.length,deleted,keepDays};
}
async function runBackup(sourceToken){
  const sourceBase=process.env.IMPACTBRIEF_BACKUP_SOURCE_URL;
  if(!sourceBase||!sourceToken)throw new Error("Backup source configuration is incomplete.");
  const sourceUrl=new URL("/api/collab/internal-backup/"+encode(sourceToken),sourceBase);
  const response=await fetch(sourceUrl,{method:"POST",headers:{"authorization":"Bearer "+sourceToken,"content-type":"application/json","accept":"application/json"},body:JSON.stringify({source:"scheduled-neon-function"})});
  if(!response.ok)throw new Error("ImpactBrief logical export failed with HTTP "+response.status+".");
  const backup=await response.json();
  if(backup?.format!=="impactbrief-postgres-logical-backup"||backup?.schemaVersion!==1||!backup?.tables||!backup?.schema||!backup?.counts)
    throw new Error("ImpactBrief returned an unsupported or incomplete logical backup.");
  const json=Buffer.from(JSON.stringify(backup)),compressed=gzipSync(json,{level:9}),checksum=sha256(compressed),now=new Date();
  const day=now.toISOString().slice(0,10),stamp=now.toISOString().replace(/[:-]|\.\d{3}/g,"");
  const key="daily/"+day+"/impactbrief-"+stamp+".json.gz";
  await s3Request("PUT",key,compressed,"application/gzip",null);
  const retention=await pruneOldBackups(now);
  return {ok:true,objectKey:key,sha256:checksum,compressedBytes:compressed.length,uncompressedBytes:json.length,tableCounts:backup.counts,retention};
}
const handler={async fetch(request){
  const url=new URL(request.url);
  if(url.pathname==="/health")return Response.json({service:"impactbrief-db-backup",status:"ready"});
  const match=url.pathname.match(/^\/run\/([A-Za-z0-9_-]{48,128})$/);
  if(!match)return Response.json({error:"Not found."},{status:404});
  if(!["GET","POST"].includes(request.method))return Response.json({error:"Method not allowed."},{status:405});
  try{const result=await runBackup(match[1]);console.log("ImpactBrief backup completed",JSON.stringify(result));return Response.json(result);}
  catch(error){console.error("ImpactBrief backup failed",String(error?.message||error).slice(0,500));return Response.json({ok:false,error:"Scheduled database backup failed. Check Neon Function logs."},{status:500});}
}};
export default handler;
