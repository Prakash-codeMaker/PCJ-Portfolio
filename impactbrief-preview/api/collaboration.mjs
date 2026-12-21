import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";
import { createRequire } from "node:module";

const { Pool } = pg;
const scrypt = promisify(scryptCallback);
const Core = createRequire(import.meta.url)("../core.js");
const COOKIE = "__Host-impactbrief_session";
const TTL = 7 * 24 * 60 * 60 * 1000;
const loginAttempts = new Map();
const publicEnquiryAttempts = new Map();
let pool;

function db() {
  if (!process.env.DATABASE_URL) throw new Error("database_not_configured");
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw new Error("session_secret_not_configured");
  if (!pool) pool = new Pool({
    connectionString: process.env.DATABASE_URL, max: 5,
    idleTimeoutMillis: 30000, connectionTimeoutMillis: 7000,
    ssl: { rejectUnauthorized: true }
  });
  return pool;
}
const hash = value => createHmac("sha256", process.env.SESSION_SECRET).update(String(value)).digest("hex");
const equal = (a,b) => {
  const x=Buffer.from(String(a||"")),y=Buffer.from(String(b||""));
  return x.length===y.length && x.length>0 && timingSafeEqual(x,y);
};
const origin = () => String(process.env.APP_ORIGIN||"").replace(/\/+$/,"");
const emailOf = value => String(value||"").trim().toLowerCase();
const validEmail = value => value.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const nameOf = value => String(value||"").trim().replace(/\s+/g," ").slice(0,120);
const passwordValid = value => typeof value==="string" && value.length>=12 && value.length<=200;

function send(res,status,body,headers={}) {
  res.writeHead(status,{
    "content-type":"application/json; charset=utf-8",
    "cache-control":"no-store",
    "x-content-type-options":"nosniff",
    "referrer-policy":"no-referrer",
    "cross-origin-resource-policy":"same-origin",
    ...headers
  });
  res.end(JSON.stringify(body));
}
function cookie(token,maxAge=Math.floor(TTL/1000)) {
  return COOKIE+"="+token+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+maxAge;
}
function readCookie(req) {
  for(const item of String(req.headers.cookie||"").split(";")){
    const i=item.indexOf("=");
    if(i>=0 && item.slice(0,i).trim()===COOKIE) return item.slice(i+1).trim();
  }
  return "";
}
function sameOrigin(req) {
  return !!origin() && String(req.headers.origin||"")===origin() && req.headers["sec-fetch-site"]!=="cross-site";
}
async function readJson(req,maxBytes=5*1024*1024) {
  const chunks=[]; let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>maxBytes) throw Object.assign(new Error("Request body is too large."),{status:413});
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString("utf8")||"{}");}
  catch{throw Object.assign(new Error("Invalid JSON body."),{status:400});}
}
const ENQUIRY_STATUSES = ["new","reviewing","qualified","contacted","not_fit","closed"];
const ENQUIRY_ORG_TYPES = ["ngo","foundation","csr","government","social_enterprise","other"];
const ENQUIRY_SCALES = ["1-5","6-20","21-50","51+","not_sure"];
const ENQUIRY_CADENCES = ["monthly","quarterly","mixed","manual","other"];
const ENQUIRY_NEEDS = ["reporting","evidence_quality","team_coordination","outcomes","governance","other"];
const ENQUIRY_TIMELINES = ["exploring","within_3_months","within_6_months","later"];
const cleanText = (value,max) => String(value??"").trim().replace(/\s+/g," ").slice(0,max);
export function validatePublicEnquiry(input) {
  const invalid = message => { throw Object.assign(new Error(message), { status: 400 }); };
  if(!input||typeof input!=="object"||Array.isArray(input)) invalid("Complete the required fields.");
  const fullName=cleanText(input.fullName,120),workEmail=emailOf(input.workEmail);
  const organization=cleanText(input.organization,160),jobTitle=cleanText(input.jobTitle,100);
  if(!fullName||String(input.fullName).trim().length>120) invalid("Enter your name (up to 120 characters).");
  if(!validEmail(workEmail)) invalid("Enter a valid work email address.");
  if(!organization||String(input.organization).trim().length>160) invalid("Enter your organisation name (up to 160 characters).");
  if(String(input.jobTitle||"").trim().length>100) invalid("Your role must be 100 characters or fewer.");
  if(!ENQUIRY_ORG_TYPES.includes(input.organizationType)) invalid("Choose a valid organisation type.");
  if(!ENQUIRY_SCALES.includes(input.programmeScale)) invalid("Choose an approximate programme scale.");
  if(!ENQUIRY_CADENCES.includes(input.reportingFrequency)) invalid("Choose a reporting frequency.");
  if(!ENQUIRY_NEEDS.includes(input.primaryNeed)) invalid("Choose the area where your team needs the most help.");
  if(!ENQUIRY_TIMELINES.includes(input.timeline)) invalid("Choose a planning timeframe.");
  if(input.consent!==true) invalid("Please agree that ImpactBrief may use these details to respond to your request.");
  return {fullName,workEmail,organization,jobTitle,organizationType:input.organizationType,
    programmeScale:input.programmeScale,reportingFrequency:input.reportingFrequency,
    primaryNeed:input.primaryNeed,timeline:input.timeline};
}
export function validateEnquiryUpdate(input) {
  const invalid = message => { throw Object.assign(new Error(message), { status: 400 }); };
  if(!input||typeof input!=="object"||Array.isArray(input)) invalid("Choose a valid request update.");
  if(!ENQUIRY_STATUSES.includes(input.status)) invalid("Choose a valid enquiry status.");
  if(typeof input.internalNotes!=="string"||input.internalNotes.length>2000) invalid("Internal notes must be 2,000 characters or fewer.");
  return {status:input.status,internalNotes:input.internalNotes.trim()};
}
function checkPublicEnquiryRate(req) {
  const ip=String(req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim().slice(0,80)||"unknown",now=Date.now();
  const recent=(publicEnquiryAttempts.get(ip)||[]).filter(timestamp=>now-timestamp<60*60*1000);
  if(recent.length>=5){publicEnquiryAttempts.set(ip,recent);return false;}
  recent.push(now);publicEnquiryAttempts.set(ip,recent);
  if(publicEnquiryAttempts.size>1500)for(const [key,values] of publicEnquiryAttempts){if(!values.some(timestamp=>now-timestamp<60*60*1000))publicEnquiryAttempts.delete(key);if(publicEnquiryAttempts.size<=1200)break;}
  return true;
}

async function hashPassword(password) {
  const salt=randomBytes(16);
  const value=Buffer.from(await scrypt(password,salt,64,{N:16384,r:8,p:1,maxmem:64*1024*1024}));
  return "scrypt$16384$8$1$"+salt.toString("hex")+"$"+value.toString("hex");
}
async function verifyPassword(password,encoded) {
  const [algorithm,n,r,p,saltHex,hashHex]=String(encoded||"").split("$");
  if(algorithm!=="scrypt"||! /^[0-9a-f]{32}$/i.test(saltHex||"")||! /^[0-9a-f]{128}$/i.test(hashHex||"")) return false;
  const salt=Buffer.from(saltHex,"hex"), expected=Buffer.from(hashHex,"hex");
  const derived=Buffer.from(await scrypt(password,salt,expected.length,{N:Number(n),r:Number(r),p:Number(p),maxmem:64*1024*1024}));
  return derived.length===expected.length&&timingSafeEqual(derived,expected);
}
function checkLoginRate(req) {
  const ip=String(req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim().slice(0,80), now=Date.now();
  const recent=(loginAttempts.get(ip)||[]).filter(t=>now-t<900000);
  if(recent.length>=8){loginAttempts.set(ip,recent);return false;}
  recent.push(now);loginAttempts.set(ip,recent);
  if(loginAttempts.size>1500) for(const [key,values] of loginAttempts){if(!values.some(t=>now-t<900000))loginAttempts.delete(key);if(loginAttempts.size<=1200)break;}
  return true;
}
function validateState(input) {
  const checked=Core.validateWorkspace(input);
  if(!checked.ok) throw Object.assign(new Error(checked.errors.slice(0,3).join(" ")),{status:422});
  return checked.workspace;
}
async function createSession(client,userId,workspaceId,res) {
  const token=randomBytes(32).toString("base64url"), expires=new Date(Date.now()+TTL);
  await client.query("INSERT INTO app_sessions(token_hash,user_id,workspace_id,expires_at) VALUES($1,$2,$3,$4)",[hash(token),userId,workspaceId,expires]);
  res.setHeader("set-cookie",cookie(token));
}
function sessionRequest(req,res) {
  const header=String(res.getHeader("set-cookie")||""), token=header.split(";")[0].slice(COOKIE.length+1);
  return {headers:{...req.headers,cookie:COOKIE+"="+token}};
}
async function sessionFor(req) {
  const token=readCookie(req);
  if(!token||token.length>200)return null;
  const result=await db().query(
    "SELECT u.id user_id,u.email,u.display_name,w.id workspace_id,w.name workspace_name,m.role,ws.version,EXISTS(SELECT 1 FROM platform_admins pa WHERE pa.user_id=u.id) platform_admin "+
    "FROM app_sessions s JOIN app_users u ON u.id=s.user_id AND u.disabled_at IS NULL "+
    "JOIN workspace_memberships m ON m.workspace_id=s.workspace_id AND m.user_id=u.id "+
    "JOIN workspaces w ON w.id=m.workspace_id JOIN workspace_state ws ON ws.workspace_id=w.id "+
    "WHERE s.token_hash=$1 AND s.expires_at>now() LIMIT 1",
    [hash(token)]
  );
  if(!result.rowCount)return null;
  const r=result.rows[0];
  return {user:{id:r.user_id,email:r.email,displayName:r.display_name},workspace:{id:r.workspace_id,name:r.workspace_name},role:r.role,version:Number(r.version),platformAdmin:Boolean(r.platform_admin)};
}

export const LOGICAL_BACKUP_TABLES = [
  { name: "app_users", order: "id" },
  { name: "platform_admins", order: "user_id" },
  { name: "workspaces", order: "id" },
  { name: "workspace_memberships", order: "workspace_id,user_id" },
  { name: "workspace_state", order: "workspace_id" },
  { name: "workspace_invitations", order: "id" },
  { name: "workspace_audit_events", order: "id" },
  { name: "public_enquiries", order: "submitted_at,id" }
];

async function buildLogicalDatabaseBackup() {
  const client=await db().connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const meta=await client.query("SELECT current_database() database_name,current_setting('server_version') postgres_version,now() captured_at");
    const columns=await client.query(
      "SELECT table_name,column_name,ordinal_position,data_type,udt_name,is_nullable,column_default "+
      "FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position"
    );
    const constraints=await client.query(
      "SELECT conrelid::regclass::text table_name,conname,contype,pg_get_constraintdef(oid) definition "+
      "FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1,2"
    );
    const indexes=await client.query(
      "SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname"
    );
    const sequences=await client.query(
      "SELECT schemaname,sequencename,data_type,start_value,min_value,max_value,increment_by,cycle,last_value "+
      "FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename"
    );
    const tables={},counts={};
    for(const table of LOGICAL_BACKUP_TABLES){
      const result=await client.query("SELECT * FROM public."+table.name+" ORDER BY "+table.order);
      tables[table.name]=result.rows;counts[table.name]=result.rowCount;
    }
    await client.query("COMMIT");
    return {
      format:"impactbrief-postgres-logical-backup",schemaVersion:1,capturedAt:meta.rows[0].captured_at,
      database:{name:meta.rows[0].database_name,postgresVersion:meta.rows[0].postgres_version},
      source:{service:"ImpactBrief",kind:"Neon Postgres",region:"aws-ap-southeast-1"},
      tables,counts,
      schema:{columns:columns.rows,constraints:constraints.rows,indexes:indexes.rows,sequences:sequences.rows},
      excluded:{app_sessions:"Intentionally omitted. All users must sign in again after a database restore; live session tokens are never resurrected."},
      notes:[
        "This is a consistent logical data backup, not a PostgreSQL physical/base backup.",
        "Restore schema from a matching Neon snapshot/migration set, then import the listed table rows in foreign-key order.",
        "Password hashes and invitation token hashes are included; plaintext passwords and invitation secrets are not stored in the database."
      ]
    };
  } catch(error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally { client.release(); }
}

export function validateWorkspaceBackupPayload(input, expectedWorkspaceId) {
  const invalid = message => { throw Object.assign(new Error(message), { status: 400 }); };
  if (!input || typeof input !== "object" || Array.isArray(input)) invalid("Backup payload must be a JSON object.");
  if (input.format !== "impactbrief-workspace-backup" || input.schemaVersion !== 1)
    invalid("This backup format or version is not supported.");
  if (!input.workspace || String(input.workspace.id || "") !== String(expectedWorkspaceId))
    invalid("This backup belongs to a different workspace. Restore it from the matching workspace account.");
  if (!Number.isSafeInteger(Number(input.sourceVersion)) || Number(input.sourceVersion) < 1)
    invalid("Backup source version is invalid.");
  if (!input.exportedAt || !Number.isFinite(Date.parse(input.exportedAt)))
    invalid("Backup export timestamp is invalid.");
  return {state:validateState(input.state),sourceVersion:Number(input.sourceVersion),exportedAt:new Date(input.exportedAt).toISOString()};
}

export function membershipManagementDecision({ actorRole, actorId, targetId, targetRole, action, requestedRole }) {
  if (actorRole !== "owner") return { ok: false, code: "owner_required" };
  if (String(actorId) === String(targetId)) return { ok: false, code: "cannot_manage_self" };
  if (targetRole === "owner") return { ok: false, code: "owner_is_protected" };
  if (!["role", "remove"].includes(action)) return { ok: false, code: "invalid_action" };
  if (action === "role" && !["admin", "editor", "viewer"].includes(requestedRole)) return { ok: false, code: "invalid_role" };
  return { ok: true };
}

export function summarizeWorkspaceChanges(previous, next) {
  const definitions = [
    { collection: "records", fields: ["centre", "period", "source", "planned", "held", "reach", "attendance"] },
    { collection: "notes", fields: ["centre", "category", "date", "text"] },
    { collection: "tasks", fields: ["title", "owner", "due", "source", "done"] }
  ];
  const changes = [];
  const counts = { records: 0, notes: 0, tasks: 0, review: 0 };

  for (const definition of definitions) {
    const before = new Map((Array.isArray(previous?.[definition.collection]) ? previous[definition.collection] : []).map(item => [String(item.id), item]));
    const after = new Map((Array.isArray(next?.[definition.collection]) ? next[definition.collection] : []).map(item => [String(item.id), item]));
    const ids = new Set([...before.keys(), ...after.keys()]);
    for (const id of ids) {
      const oldItem = before.get(id);
      const newItem = after.get(id);
      let action = "";
      let fields = [];
      if (!oldItem && newItem) {
        action = "created";
        fields = definition.fields.filter(field => Object.hasOwn(newItem, field));
      } else if (oldItem && !newItem) {
        action = "deleted";
        fields = definition.fields.filter(field => Object.hasOwn(oldItem, field));
      } else if (oldItem && newItem) {
        fields = definition.fields.filter(field => JSON.stringify(oldItem[field]) !== JSON.stringify(newItem[field]));
        if (fields.length) action = "updated";
      }
      if (action) {
        counts[definition.collection] += 1;
        changes.push({ collection: definition.collection, id, action, fields });
      }
    }
  }

  const oldReview = previous?.review ?? null;
  const newReview = next?.review ?? null;
  if (JSON.stringify(oldReview) !== JSON.stringify(newReview)) {
    const fields = ["reviewer", "date"].filter(field => JSON.stringify(oldReview?.[field]) !== JSON.stringify(newReview?.[field]));
    counts.review = 1;
    changes.push({ collection: "review", id: "review", action: !oldReview ? "created" : !newReview ? "cleared" : "updated", fields });
  }

  return {
    total: changes.length,
    counts,
    items: changes.slice(0, 60),
    truncated: Math.max(0, changes.length - 60)
  };
}

async function audit(client,workspaceId,actorId,type,objectType,objectId,metadata={}) {
  await client.query(
    "INSERT INTO workspace_audit_events(workspace_id,actor_id,event_type,object_type,object_id,metadata) VALUES($1,$2,$3,$4,$5,$6::jsonb)",
    [workspaceId,actorId||null,type,objectType||null,objectId||null,JSON.stringify(metadata)]
  );
}
async function bootstrap(res,input) {
  const configured=String(process.env.IMPACTBRIEF_SETUP_TOKEN||"");
  const expiry=process.env.IMPACTBRIEF_SETUP_EXPIRES_AT?Date.parse(process.env.IMPACTBRIEF_SETUP_EXPIRES_AT):0;
  if(!configured||!equal(input.token,configured)||(expiry&&Date.now()>expiry)) return send(res,403,{error:"The one-time setup link is invalid or has expired."});
  const email=emailOf(input.email),displayName=nameOf(input.displayName),workspaceName=nameOf(input.workspaceName);
  if(!validEmail(email)||!displayName||!workspaceName||!passwordValid(input.password)) return send(res,400,{error:"Enter a valid email, name, workspace name and password of at least 12 characters."});
  const state=validateState(input.initialState),password=await hashPassword(input.password),client=await db().connect();
  let user,workspace;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(761289041)");
    const count=await client.query("SELECT count(*)::int count FROM app_users");
    if(count.rows[0].count!==0){await client.query("ROLLBACK");return send(res,409,{error:"Initial setup has already been completed. Sign in instead."});}
    const u=await client.query("INSERT INTO app_users(email,display_name,password_hash) VALUES($1,$2,$3) RETURNING id,email,display_name",[email,displayName,password]);
    user=u.rows[0];
    await client.query("INSERT INTO platform_admins(user_id) VALUES($1)",[user.id]);
    const w=await client.query("INSERT INTO workspaces(name,created_by) VALUES($1,$2) RETURNING id,name",[workspaceName,user.id]);
    workspace=w.rows[0];
    await client.query("INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES($1,$2,'owner')",[workspace.id,user.id]);
    await client.query("INSERT INTO workspace_state(workspace_id,version,state,updated_by) VALUES($1,1,$2::jsonb,$3)",[workspace.id,JSON.stringify(state),user.id]);
    await audit(client,workspace.id,user.id,"workspace_created","workspace",workspace.id,{records:state.records.length,notes:state.notes.length,actions:state.tasks.length});
    await createSession(client,user.id,workspace.id,res);
    await client.query("COMMIT");
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  return send(res,201,{ok:true,session:{user:{id:user.id,email:user.email,displayName:user.display_name},workspace:{id:workspace.id,name:workspace.name},role:"owner",version:1,platformAdmin:true}});
}
async function signIn(req,res,input) {
  if(!checkLoginRate(req))return send(res,429,{error:"Too many sign-in attempts. Try again in 15 minutes."});
  const email=emailOf(input.email);
  if(!validEmail(email)||typeof input.password!=="string")return send(res,400,{error:"Enter a valid email and password."});
  const found=await db().query(
    "SELECT u.id,u.email,u.display_name,u.password_hash,m.workspace_id "+
    "FROM app_users u JOIN workspace_memberships m ON m.user_id=u.id "+
    "WHERE u.email=$1 AND u.disabled_at IS NULL "+
    "ORDER BY m.created_at,m.workspace_id LIMIT 1",[email]
  );
  const user=found.rows[0],ok=user?await verifyPassword(input.password,user.password_hash):false;
  if(!ok)return send(res,401,{error:"Email or password is incorrect."});
  const client=await db().connect();
  try{await client.query("BEGIN");await client.query("DELETE FROM app_sessions WHERE user_id=$1 AND expires_at<now()",[user.id]);await createSession(client,user.id,user.workspace_id,res);await client.query("COMMIT");}
  catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  return send(res,200,{ok:true,session:await sessionFor(sessionRequest(req,res))});
}
async function acceptInvite(req,res,input) {
  const token=String(input.token||"");
  if(token.length<20||token.length>200)return send(res,400,{error:"Invalid invitation link."});
  const client=await db().connect();let user,invite;
  try{
    await client.query("BEGIN");
    const found=await client.query("SELECT id,workspace_id,email,role,expires_at,accepted_at FROM workspace_invitations WHERE token_hash=$1 FOR UPDATE",[hash(token)]);
    invite=found.rows[0];
    if(!invite||invite.accepted_at||new Date(invite.expires_at).getTime()<=Date.now()){await client.query("ROLLBACK");return send(res,410,{error:"This invitation is expired or has already been used."});}
    const active=readCookie(req);
    if(active){
      const existing=await client.query("SELECT id,email,display_name FROM app_users WHERE id=(SELECT user_id FROM app_sessions WHERE token_hash=$1 AND expires_at>now()) AND disabled_at IS NULL FOR UPDATE",[hash(active)]);
      if(existing.rowCount&&existing.rows[0].email!==invite.email){await client.query("ROLLBACK");return send(res,403,{error:"Sign in with the email address this invitation was sent to."});}
      user=existing.rows[0]||null;
    }
    if(!user){
      const dupe=await client.query("SELECT id FROM app_users WHERE email=$1",[invite.email]);
      if(dupe.rowCount){await client.query("ROLLBACK");return send(res,409,{error:"An account already exists for this email. Sign in first, then reopen the invitation link."});}
      const name=nameOf(input.displayName);
      if(!name||!passwordValid(input.password)){await client.query("ROLLBACK");return send(res,400,{error:"Enter your name and a password of at least 12 characters."});}
      const hashed=await hashPassword(input.password);
      const created=await client.query("INSERT INTO app_users(email,display_name,password_hash) VALUES($1,$2,$3) RETURNING id,email,display_name",[invite.email,name,hashed]);
      user=created.rows[0];
    }
    await client.query("INSERT INTO workspace_memberships(workspace_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(workspace_id,user_id) DO NOTHING",[invite.workspace_id,user.id,invite.role]);
    await client.query("UPDATE workspace_invitations SET accepted_at=now() WHERE id=$1",[invite.id]);
    await audit(client,invite.workspace_id,user.id,"invitation_accepted","membership",user.id,{role:invite.role});
    if(active) await client.query("DELETE FROM app_sessions WHERE token_hash=$1",[hash(active)]);
    await createSession(client,user.id,invite.workspace_id,res);
    await client.query("COMMIT");
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  return send(res,200,{ok:true,session:await sessionFor(sessionRequest(req,res))});
}
async function createInvite(session,input) {
  const email=emailOf(input.email),role=String(input.role||"viewer");
  if(!validEmail(email))return {status:400,body:{error:"Enter a valid email address."}};
  if(!["admin","editor","viewer"].includes(role))return {status:400,body:{error:"Choose admin, editor or viewer."}};
  if(session.role!=="owner"&&role==="admin")return {status:403,body:{error:"Only the workspace owner can invite administrators."}};
  const token=randomBytes(32).toString("base64url"),expires=new Date(Date.now()+7*24*60*60*1000),client=await db().connect();
  try{
    await client.query("BEGIN");
    const existing=await client.query("SELECT 1 FROM workspace_memberships m JOIN app_users u ON u.id=m.user_id WHERE m.workspace_id=$1 AND u.email=$2",[session.workspace.id,email]);
    if(existing.rowCount){await client.query("ROLLBACK");return {status:409,body:{error:"That person is already a member of this workspace."}};}
    await client.query("INSERT INTO workspace_invitations(workspace_id,email,role,token_hash,expires_at,created_by) VALUES($1,$2,$3,$4,$5,$6)",[session.workspace.id,email,role,hash(token),expires,session.user.id]);
    await audit(client,session.workspace.id,session.user.id,"invitation_created","invitation",null,{email,role});
    await client.query("COMMIT");
    return {status:201,body:{ok:true,email,role,expiresAt:expires,inviteUrl:origin()+"/#invite="+encodeURIComponent(token)}};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}

export async function handleCollaboration(req,res,url) {
  const path=url.pathname.replace(/\/+$/,""),method=req.method||"GET";
  try{
    if(path==="/api/collab/internal-backup"&&method==="POST"){
      const expected=String(process.env.IMPACTBRIEF_INTERNAL_BACKUP_TOKEN||"");
      const supplied=String(req.headers.authorization||"").startsWith("Bearer ")?String(req.headers.authorization).slice(7):"";
      if(!expected||!equal(supplied,expected)||req.headers.origin)
        return send(res,401,{error:"Not authorized."});
      const backup=await buildLogicalDatabaseBackup();
      return send(res,200,backup,{"content-disposition":'attachment; filename="impactbrief-logical-backup.json"',"cache-control":"no-store"});
    }
    if(path==="/api/collab/status"&&method==="GET"){
      const r=await db().query("SELECT EXISTS(SELECT 1 FROM app_users) has_users");
      return send(res,200,{setupRequired:!r.rows[0].has_users,invitationOnly:true});
    }
    if(path==="/api/collab/health"&&method==="GET"){await db().query("SELECT 1");return send(res,200,{status:"ok",database:"connected"});}
    if(path==="/api/collab/public-enquiries"&&method==="POST"){
      if(!sameOrigin(req))return send(res,403,{error:"Cross-origin requests are not allowed."});
      if(!checkPublicEnquiryRate(req))return send(res,429,{error:"Too many walkthrough requests from this connection. Please try again later."},{"retry-after":"3600"});
      const input=await readJson(req,12000);
      if(cleanText(input.website,200))return send(res,202,{ok:true});
      const enquiry=validatePublicEnquiry(input);
      const result=await db().query(
        "INSERT INTO public_enquiries(full_name,work_email,organization,job_title,organization_type,programme_scale,reporting_frequency,primary_need,timeline,consented_at) "+
        "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()) RETURNING id",
        [enquiry.fullName,enquiry.workEmail,enquiry.organization,enquiry.jobTitle,enquiry.organizationType,enquiry.programmeScale,enquiry.reportingFrequency,enquiry.primaryNeed,enquiry.timeline]
      );
      return send(res,201,{ok:true,reference:result.rows[0].id});
    }
    if(["POST","PUT","PATCH","DELETE"].includes(method)&&!sameOrigin(req))return send(res,403,{error:"Cross-origin requests are not allowed."});
    if(path==="/api/collab/bootstrap"&&method==="POST")return await bootstrap(res,await readJson(req));
    if(path==="/api/collab/sign-in"&&method==="POST")return await signIn(req,res,await readJson(req));
    if(path==="/api/collab/invite/accept"&&method==="POST")return await acceptInvite(req,res,await readJson(req));
    if(path==="/api/collab/sign-out"&&method==="POST"){
      const token=readCookie(req);if(token)await db().query("DELETE FROM app_sessions WHERE token_hash=$1",[hash(token)]);
      return send(res,200,{ok:true},{"set-cookie":cookie("",0)});
    }
    const session=await sessionFor(req);
    if(!session)return send(res,401,{error:"Sign in to access this workspace."});
    if(path==="/api/collab/session"&&method==="GET")return send(res,200,{session});
    if(path==="/api/collab/enquiries"&&method==="GET"){
      if(!session.platformAdmin)return send(res,403,{error:"Prospective-organisation enquiries are restricted to the ImpactBrief platform administrator."});
      const result=await db().query(
        "SELECT id,full_name,work_email,organization,job_title,organization_type,programme_scale,reporting_frequency,primary_need,timeline,status,internal_notes,submitted_at,updated_at "+
        "FROM public_enquiries ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'reviewing' THEN 1 WHEN 'qualified' THEN 2 WHEN 'contacted' THEN 3 ELSE 4 END,submitted_at DESC LIMIT 250"
      );
      return send(res,200,{enquiries:result.rows});
    }
    const enquiryMatch=new RegExp("^/api/collab/enquiries/([0-9a-f-]{36})$","i").exec(path);
    if(enquiryMatch&&method==="PATCH"){
      if(!session.platformAdmin)return send(res,403,{error:"Only the ImpactBrief platform administrator can manage prospective-organisation enquiries."});
      const changes=validateEnquiryUpdate(await readJson(req,6000)),client=await db().connect();
      try{
        await client.query("BEGIN");
        const current=await client.query("SELECT status,internal_notes FROM public_enquiries WHERE id=$1 FOR UPDATE",[enquiryMatch[1]]);
        if(!current.rowCount){await client.query("ROLLBACK");return send(res,404,{error:"Walkthrough request not found."});}
        const before=current.rows[0];
        if(before.status===changes.status&&before.internal_notes===changes.internalNotes){
          await client.query("COMMIT");
          return send(res,200,{ok:true,unchanged:true});
        }
        await client.query("UPDATE public_enquiries SET status=$1,internal_notes=$2,updated_at=now(),updated_by=$3 WHERE id=$4",
          [changes.status,changes.internalNotes,session.user.id,enquiryMatch[1]]);
        await audit(client,session.workspace.id,session.user.id,"public_enquiry_updated","public_enquiry",enquiryMatch[1],{
          status_from:before.status,status_to:changes.status,internal_notes_changed:before.internal_notes!==changes.internalNotes
        });
        await client.query("COMMIT");
        return send(res,200,{ok:true,status:changes.status});
      }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
    }
    if(path==="/api/collab/workspaces"&&method==="GET"){
      const r=await db().query(
        "SELECT w.id,w.name,m.role,m.created_at joined_at FROM workspace_memberships m "+
        "JOIN workspaces w ON w.id=m.workspace_id WHERE m.user_id=$1 ORDER BY m.created_at,w.name",
        [session.user.id]
      );
      return send(res,200,{workspaces:r.rows.map(row=>({id:row.id,name:row.name,role:row.role,joinedAt:row.joined_at}))});
    }
    if(path==="/api/collab/workspace/switch"&&method==="POST"){
      const input=await readJson(req),workspaceId=String(input.workspaceId||"");
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId))
        return send(res,400,{error:"Choose a valid workspace."});
      if(workspaceId===session.workspace.id)return send(res,200,{ok:true,session});
      const client=await db().connect();
      try{
        await client.query("BEGIN");
        const membership=await client.query("SELECT role FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 FOR UPDATE",[workspaceId,session.user.id]);
        if(!membership.rowCount){await client.query("ROLLBACK");return send(res,403,{error:"You are not a member of that workspace."});}
        const token=readCookie(req);
        if(token)await client.query("DELETE FROM app_sessions WHERE token_hash=$1",[hash(token)]);
        await createSession(client,session.user.id,workspaceId,res);
        await client.query("COMMIT");
      }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
      return send(res,200,{ok:true,session:await sessionFor(sessionRequest(req,res))});
    }
    if(path==="/api/collab/backup"&&method==="GET"){
      if(session.role!=="owner")return send(res,403,{error:"Only the workspace owner can create a recovery backup."});
      const client=await db().connect();let backup;
      try{
        await client.query("BEGIN");
        const result=await client.query(
          "SELECT w.id workspace_id,w.name workspace_name,s.version,s.state "+
          "FROM workspaces w JOIN workspace_state s ON s.workspace_id=w.id WHERE w.id=$1",
          [session.workspace.id]
        );
        if(!result.rowCount){await client.query("ROLLBACK");return send(res,404,{error:"Workspace data was not found."});}
        const row=result.rows[0];
        backup={format:"impactbrief-workspace-backup",schemaVersion:1,exportedAt:new Date().toISOString(),
          workspace:{id:row.workspace_id,name:row.workspace_name},sourceVersion:Number(row.version),state:row.state};
        await audit(client,session.workspace.id,session.user.id,"workspace_backup_exported","workspace_state",session.workspace.id,{
          source_version:Number(row.version),
          records:Array.isArray(row.state.records)?row.state.records.length:0,
          notes:Array.isArray(row.state.notes)?row.state.notes.length:0,
          actions:Array.isArray(row.state.tasks)?row.state.tasks.length:0
        });
        await client.query("COMMIT");
      }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
      return send(res,200,backup);
    }
    if(path==="/api/collab/backup/restore"&&method==="POST"){
      if(session.role!=="owner")return send(res,403,{error:"Only the workspace owner can restore a recovery backup."});
      const input=await readJson(req);
      if(input.confirmation!=="RESTORE WORKSPACE")return send(res,400,{error:'Type "RESTORE WORKSPACE" to confirm this replacement.'});
      const expected=Number(input.expectedVersion);
      if(!Number.isSafeInteger(expected)||expected<1)return send(res,400,{error:"A valid current workspace version is required."});
      const restored=validateWorkspaceBackupPayload(input.backup,session.workspace.id);
      const client=await db().connect();
      try{
        await client.query("BEGIN");
        const current=await client.query("SELECT version,state FROM workspace_state WHERE workspace_id=$1 FOR UPDATE",[session.workspace.id]);
        if(!current.rowCount){await client.query("ROLLBACK");return send(res,404,{error:"Workspace data was not found."});}
        const currentVersion=Number(current.rows[0].version);
        if(currentVersion!==expected){await client.query("ROLLBACK");return send(res,409,{error:"version_conflict",expectedVersion:expected,currentVersion});}
        const changes=summarizeWorkspaceChanges(current.rows[0].state,restored.state);
        if(changes.total===0){await client.query("COMMIT");return send(res,200,{ok:true,unchanged:true,version:currentVersion,changes:0});}
        const updated=await client.query(
          "UPDATE workspace_state SET state=$1::jsonb,version=version+1,updated_by=$2,updated_at=now() WHERE workspace_id=$3 AND version=$4 RETURNING version,updated_at",
          [JSON.stringify(restored.state),session.user.id,session.workspace.id,expected]
        );
        if(!updated.rowCount){await client.query("ROLLBACK");return send(res,409,{error:"version_conflict",expectedVersion:expected,currentVersion});}
        await audit(client,session.workspace.id,session.user.id,"workspace_backup_restored","workspace_state",session.workspace.id,{
          backup_source_version:restored.sourceVersion,backup_exported_at:restored.exportedAt,
          previous_version:currentVersion,resulting_version:Number(updated.rows[0].version),
          change_count:changes.total,counts:changes.counts
        });
        await client.query("COMMIT");
        return send(res,200,{ok:true,restored:true,version:Number(updated.rows[0].version),updatedAt:updated.rows[0].updated_at,changes:changes.total});
      }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
    }
    if(path==="/api/collab/state"&&method==="GET"){
      const r=await db().query("SELECT version,state,updated_at FROM workspace_state WHERE workspace_id=$1",[session.workspace.id]);
      if(!r.rowCount)return send(res,404,{error:"Workspace state not found."});
      return send(res,200,{version:Number(r.rows[0].version),state:r.rows[0].state,updatedAt:r.rows[0].updated_at,role:session.role});
    }
    if(path==="/api/collab/state"&&method==="PUT"){
      if(!["owner","admin","editor"].includes(session.role))return send(res,403,{error:"Your role is read-only."});
      const input=await readJson(req),expected=Number(input.expectedVersion);
      if(!Number.isSafeInteger(expected)||expected<1)return send(res,400,{error:"A valid workspace version is required."});
      const state=validateState(input.state),client=await db().connect();
      try{
        await client.query("BEGIN");
        const current=await client.query("SELECT version,state,updated_at FROM workspace_state WHERE workspace_id=$1 FOR UPDATE",[session.workspace.id]);
        if(!current.rowCount){
          await client.query("ROLLBACK");
          return send(res,404,{error:"Workspace state not found."});
        }
        const currentVersion=Number(current.rows[0].version);
        if(currentVersion!==expected){
          await client.query("ROLLBACK");
          return send(res,409,{error:"version_conflict",expectedVersion:expected,currentVersion});
        }
        const changes=summarizeWorkspaceChanges(current.rows[0].state,state);
        if(changes.total===0){
          await client.query("COMMIT");
          return send(res,200,{ok:true,version:currentVersion,updatedAt:current.rows[0].updated_at,unchanged:true});
        }
        const updated=await client.query("UPDATE workspace_state SET state=$1::jsonb,version=version+1,updated_by=$2,updated_at=now() WHERE workspace_id=$3 AND version=$4 RETURNING version,updated_at",[JSON.stringify(state),session.user.id,session.workspace.id,expected]);
        if(!updated.rowCount){
          await client.query("ROLLBACK");
          return send(res,409,{error:"version_conflict",expectedVersion:expected,currentVersion});
        }
        await audit(client,session.workspace.id,session.user.id,"workspace_state_updated","workspace_state",session.workspace.id,{
          version:Number(updated.rows[0].version),
          counts:changes.counts,
          change_count:changes.total,
          changes:changes.items,
          changes_truncated:changes.truncated
        });
        await client.query("COMMIT");
        return send(res,200,{ok:true,version:Number(updated.rows[0].version),updatedAt:updated.rows[0].updated_at,changes:changes.total});
      }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
    }
    const managedMemberMatch=path.match(/^\/api\/collab\/members\/([0-9a-f-]{36})$/i);
    if(managedMemberMatch&&["PATCH","DELETE"].includes(method)){
      const targetId=managedMemberMatch[1];
      const input=method==="PATCH"?await readJson(req):{};
      const requestedRole=method==="PATCH"?String(input.role||""):"";
      const client=await db().connect();
      try{
        await client.query("BEGIN");
        await client.query("SELECT id FROM workspaces WHERE id=$1 FOR UPDATE",[session.workspace.id]);
        const actor=await client.query("SELECT role FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2 FOR UPDATE",[session.workspace.id,session.user.id]);
        if(!actor.rowCount||actor.rows[0].role!=="owner"){
          await client.query("ROLLBACK");
          return send(res,403,{error:"Only the workspace owner can change member roles or remove members."});
        }
        const target=await client.query(
          "SELECT m.role,u.email FROM workspace_memberships m JOIN app_users u ON u.id=m.user_id "+
          "WHERE m.workspace_id=$1 AND m.user_id=$2 FOR UPDATE OF m",
          [session.workspace.id,targetId]
        );
        if(!target.rowCount){await client.query("ROLLBACK");return send(res,404,{error:"Workspace member not found."});}
        const decision=membershipManagementDecision({
          actorRole:actor.rows[0].role,actorId:session.user.id,targetId,targetRole:target.rows[0].role,
          action:method==="PATCH"?"role":"remove",requestedRole
        });
        if(!decision.ok){
          await client.query("ROLLBACK");
          const status=decision.code==="owner_required"?403:decision.code==="invalid_role"?400:409;
          const messages={
            owner_required:"Only the workspace owner can manage membership.",
            cannot_manage_self:"You cannot change or remove your own membership.",
            owner_is_protected:"The workspace owner cannot be changed or removed in this release.",
            invalid_role:"Choose administrator, editor or viewer."
          };
          return send(res,status,{error:messages[decision.code]||"That membership change is not allowed."});
        }
        if(method==="PATCH"){
          if(target.rows[0].role===requestedRole){
            await client.query("COMMIT");
            return send(res,200,{ok:true,unchanged:true,role:requestedRole});
          }
          await client.query("UPDATE workspace_memberships SET role=$1 WHERE workspace_id=$2 AND user_id=$3",[requestedRole,session.workspace.id,targetId]);
          const revoked=await client.query("DELETE FROM app_sessions WHERE user_id=$1 AND workspace_id=$2",[targetId,session.workspace.id]);
          await audit(client,session.workspace.id,session.user.id,"membership_role_changed","membership",targetId,{
            from:target.rows[0].role,to:requestedRole,sessions_revoked:revoked.rowCount
          });
          await client.query("COMMIT");
          return send(res,200,{ok:true,role:requestedRole,sessionsRevoked:revoked.rowCount});
        }
        const revoked=await client.query("DELETE FROM app_sessions WHERE user_id=$1 AND workspace_id=$2",[targetId,session.workspace.id]);
        await client.query("DELETE FROM workspace_invitations WHERE workspace_id=$1 AND email=$2 AND accepted_at IS NULL",[session.workspace.id,target.rows[0].email]);
        await client.query("DELETE FROM workspace_memberships WHERE workspace_id=$1 AND user_id=$2",[session.workspace.id,targetId]);
        await audit(client,session.workspace.id,session.user.id,"membership_removed","membership",targetId,{role:target.rows[0].role,sessions_revoked:revoked.rowCount});
        await client.query("COMMIT");
        return send(res,200,{ok:true,removed:true,sessionsRevoked:revoked.rowCount});
      }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
    }
    if(path==="/api/collab/members"&&method==="GET"){
      const r=await db().query("SELECT u.id,u.email,u.display_name,m.role,m.created_at FROM workspace_memberships m JOIN app_users u ON u.id=m.user_id WHERE m.workspace_id=$1 ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'editor' THEN 2 ELSE 3 END,u.email",[session.workspace.id]);
      return send(res,200,{members:r.rows.map(row=>({id:row.id,email:row.email,displayName:row.display_name,role:row.role,joinedAt:row.created_at}))});
    }
    if(path==="/api/collab/invitations"&&method==="POST"){
      if(!["owner","admin"].includes(session.role))return send(res,403,{error:"Only workspace owners and administrators can invite members."});
      const r=await createInvite(session,await readJson(req));return send(res,r.status,r.body);
    }
    if(path==="/api/collab/audit"&&method==="GET"){
      if(!["owner","admin"].includes(session.role))return send(res,403,{error:"Audit history is restricted to workspace owners and administrators."});
      const r=await db().query("SELECT e.id,e.event_type,e.object_type,e.object_id,e.metadata,e.created_at,u.email actor_email,u.display_name actor_name FROM workspace_audit_events e LEFT JOIN app_users u ON u.id=e.actor_id WHERE e.workspace_id=$1 ORDER BY e.id DESC LIMIT 100",[session.workspace.id]);
      return send(res,200,{events:r.rows.map(row=>({id:row.id,type:row.event_type,objectType:row.object_type,objectId:row.object_id,metadata:row.metadata,createdAt:row.created_at,actor:row.actor_name||row.actor_email||"System"}))});
    }
    return send(res,404,{error:"Not found."});
  }catch(error){
    const status=Number(error?.status)||500;
    if(status>=500)console.error("ImpactBrief collaboration error:",error?.code||error?.message||"unknown");
    const message=status===413?"Request body is too large.":status===400?"The request body is invalid.":status===422?String(error.message||"Workspace data failed validation."):status===500?"The collaboration service is temporarily unavailable.":String(error.message||"Request failed.");
    return send(res,status,{error:message});
  }
}
