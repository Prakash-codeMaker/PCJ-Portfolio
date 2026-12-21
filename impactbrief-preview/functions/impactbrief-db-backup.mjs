import { createHash, createHmac } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";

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

const TABLES = [
  { name:"app_users", order:"id" },
  { name:"platform_admins", order:"user_id" },
  { name:"workspaces", order:"id" },
  { name:"workspace_memberships", order:"workspace_id,user_id" },
  { name:"workspace_state", order:"workspace_id" },
  { name:"workspace_invitations", order:"id" },
  { name:"workspace_audit_events", order:"id" },
  { name:"public_enquiries", order:"submitted_at,id" }
];

function buildLogicalBackupQuery() {
  const tableData=TABLES.map(table =>
    "'" + table.name + "', COALESCE((SELECT json_agg(to_jsonb(t) ORDER BY " +
    table.order.split(",").map(col=>"t."+col).join(",") +
    ") FROM public."+table.name+" t), '[]'::json)"
  ).join(",\n");
  const counts=TABLES.map(table =>
    "'" + table.name + "', (SELECT count(*) FROM public."+table.name+")"
  ).join(",\n");
  return [
    "SELECT json_build_object(",
    "  'format','impactbrief-postgres-logical-backup',",
    "  'schemaVersion',1,",
    "  'capturedAt',now(),",
    "  'database',json_build_object('name',current_database(),'postgresVersion',current_setting('server_version')),",
    "  'source',json_build_object('service','ImpactBrief','kind','Neon Postgres','region','aws-ap-southeast-1'),",
    "  'tables',json_build_object(" + tableData + "),",
    "  'counts',json_build_object(" + counts + "),",
    "  'schema',json_build_object(",
    "    'columns',COALESCE((SELECT json_agg(to_jsonb(c) ORDER BY c.table_name,c.ordinal_position) FROM information_schema.columns c WHERE c.table_schema='public'),'[]'::json),",
    "    'constraints',COALESCE((SELECT json_agg(json_build_object('table_name',conrelid::regclass::text,'name',conname,'type',contype,'definition',pg_get_constraintdef(oid)) ORDER BY conrelid::regclass::text,conname) FROM pg_constraint WHERE connamespace='public'::regnamespace),'[]'::json),",
    "    'indexes',COALESCE((SELECT json_agg(json_build_object('table_name',tablename,'name',indexname,'definition',indexdef) ORDER BY tablename,indexname) FROM pg_indexes WHERE schemaname='public'),'[]'::json),",
    "    'sequences',COALESCE((SELECT json_agg(to_jsonb(s) ORDER BY s.sequencename) FROM pg_sequences s WHERE s.schemaname='public'),'[]'::json)",
    "  ),",
    "  'excluded',json_build_object('app_sessions','Intentionally omitted. All users must sign in again after a database restore; live session tokens are never resurrected.'),",
    "  'notes',json_build_array('This is a consistent logical data backup, not a PostgreSQL physical/base backup.','Restore schema from a matching Neon snapshot/migration set, then import the listed table rows in foreign-key order.','Password hashes and invitation token hashes are included; plaintext passwords and invitation secrets are not stored in the database.')",
    ")::text AS backup;"
  ].join("\n");
}

async function readLogicalDatabaseBackup() {
  const connectionString=process.env.DATABASE_URL;
  if(!connectionString)throw new Error("Neon did not inject DATABASE_URL into this function deployment.");
  const dbUrl=new URL(connectionString);
  const apiHost=dbUrl.hostname.replace(/^[^.]+\./,"api.");
  const endpoint="https://"+apiHost+"/sql";
  const response=await fetch(endpoint,{
    method:"POST",
    headers:{
      "content-type":"application/json",
      "Neon-Connection-String":connectionString,
      "Neon-Raw-Text-Output":"true",
      "Neon-Array-Mode":"true",
      "Neon-Batch-Isolation-Level":"RepeatableRead",
      "Neon-Batch-Read-Only":"true"
    },
    body:JSON.stringify({queries:[{query:buildLogicalBackupQuery(),params:[]}]})
  });
  const raw=await response.text();
  if(!response.ok)throw new Error("Neon SQL export failed with HTTP "+response.status+": "+raw.slice(0,500));
  let result;
  try{result=JSON.parse(raw);}catch{throw new Error("Neon SQL export returned invalid JSON.");}
  const backupText=result?.results?.[0]?.rows?.[0]?.[0];
  if(typeof backupText!=="string")throw new Error("Neon SQL export did not return a backup document.");
  const backup=JSON.parse(backupText);
  if(backup?.format!=="impactbrief-postgres-logical-backup"||backup?.schemaVersion!==1||!backup?.tables||!backup?.schema||!backup?.counts)
    throw new Error("Neon returned an unsupported or incomplete logical backup.");
  return backup;
}

async function runBackup() {
  const backup=await readLogicalDatabaseBackup();
  const json=Buffer.from(JSON.stringify(backup)),compressed=gzipSync(json,{level:9}),checksum=sha256(compressed),now=new Date();
  const day=now.toISOString().slice(0,10),stamp=now.toISOString().replace(/[:-]|\.\d{3}/g,"");
  const key="daily/"+day+"/impactbrief-"+stamp+".json.gz";
  await s3Request("PUT",key,compressed,"application/gzip",null);
  const storedResponse=await s3Request("GET",key,null,null,null);
  const storedCompressed=Buffer.from(await storedResponse.arrayBuffer());
  const storedChecksum=sha256(storedCompressed);
  if(storedChecksum!==checksum)throw new Error("Uploaded backup SHA-256 verification failed.");
  let storedBackup;
  try{storedBackup=JSON.parse(gunzipSync(storedCompressed).toString("utf8"));}
  catch{throw new Error("Uploaded backup failed gzip or JSON integrity verification.");}
  if(storedBackup?.format!=="impactbrief-postgres-logical-backup"||storedBackup?.schemaVersion!==1||!storedBackup?.tables)
    throw new Error("Uploaded backup content failed format verification.");
  const retention=await pruneOldBackups(now);
  return {
    ok:true,verified:true,objectKey:key,sha256:storedChecksum,
    compressedBytes:storedCompressed.length,uncompressedBytes:json.length,
    tableCounts:storedBackup.counts,retention
  };
}

const handler={async fetch(request){
  const url=new URL(request.url);
  if(url.pathname==="/health")return Response.json({
    service:"impactbrief-db-backup",status:"ready",
    databaseConfigured:Boolean(process.env.DATABASE_URL),
    storageConfigured:Boolean(process.env.AWS_ACCESS_KEY_ID&&process.env.AWS_SECRET_ACCESS_KEY&&process.env.AWS_ENDPOINT_URL_S3)
  });
  const match=url.pathname.match(/^\/run\/([A-Za-z0-9_-]{48,128})$/);
  if(!match)return Response.json({error:"Not found."},{status:404});
  if(!["GET","POST"].includes(request.method))return Response.json({error:"Method not allowed."},{status:405});
  try{
    const result=await runBackup();
    console.log("ImpactBrief backup completed",JSON.stringify(result));
    return Response.json(result);
  }catch(error){
    console.error("ImpactBrief backup failed",String(error?.message||error).slice(0,500));
    return Response.json({ok:false,error:"Scheduled database backup failed. Check Neon Function logs."},{status:500});
  }
}};
export default handler;
