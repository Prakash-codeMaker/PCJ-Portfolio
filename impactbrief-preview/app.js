
const $=id=>document.getElementById(id),copy=x=>JSON.parse(JSON.stringify(x));
const seed={records:[
{id:"REG-001",centre:"Hadapsar Reading Club",period:"Nov 2026",planned:20,held:18,reach:72,attendance:81,source:"CSV-READ-01"},
{id:"REG-002",centre:"Katraj Learning Circle",period:"Nov 2026",planned:18,held:16,reach:64,attendance:76,source:"CSV-READ-02"},
{id:"REG-003",centre:"Warje Community Library",period:"Nov 2026",planned:16,held:14,reach:58,attendance:79,source:"CSV-READ-03"}],
notes:[
{id:"NOTE-001",centre:"Hadapsar Reading Club",category:"Programme delivery",date:"2026-11-22",text:"Two sessions were cancelled because the community room was unavailable. The team is checking an alternate space."},
{id:"NOTE-002",centre:"Katraj Learning Circle",category:"Data quality",date:"2026-11-26",text:"Follow-up reading assessments are missing for part of the cohort. Do not infer learning improvement until records are reconciled."},
{id:"NOTE-003",centre:"Aundh Community Reading Hub",category:"Programme delivery",date:"2026-12-08",text:"The December register records 11 of 12 planned sessions delivered. The field coordinator reports that room access was unavailable for one scheduled session; a replacement session has not yet been confirmed."},
{id:"NOTE-004",centre:"Pashan Reading Group",category:"Data quality",date:"2026-12-10",text:"Follow-up reading assessments are missing for part of the December cohort. Baseline and follow-up results have not been paired; no learning improvement should be inferred until records are reconciled."},
{id:"NOTE-005",centre:"Yerwada Community Library",category:"Data quality",date:"2026-12-12",text:"The field team mentioned a newly active reading group at Yerwada, but no December centre-period register row has been supplied. Confirm whether it belongs in this reporting period before adding reach."}],
tasks:[
{id:"ACT-001",title:"Confirm whether missed Hadapsar sessions were rescheduled",owner:"Programme manager",due:"2026-12-18",done:false,source:"NOTE-001"},
{id:"ACT-002",title:"Reconcile missing follow-up assessment records",owner:"Learning lead",due:"2026-12-20",done:false,source:"NOTE-002"},
{id:"ACT-003",title:"Agree a weekly source-reference format with centre teams",owner:"Centre coordinators",due:"2026-12-22",done:true,source:"DATA-QUALITY"},
{id:"ACT-004",title:"Confirm whether the Aundh session was rescheduled",owner:"Programme manager",due:"2026-12-18",done:false,source:"NOTE-003"},
{id:"ACT-005",title:"Reconcile December reading assessment records",owner:"Learning lead",due:"2026-12-20",done:false,source:"NOTE-004"},
{id:"ACT-006",title:"Request and verify the Yerwada December register",owner:"Centre coordinator",due:"2026-12-19",done:false,source:"NOTE-005"}]};
let state=load(),reviewed=false,pending=[],period="Nov 2026",importSession=null,aiReviewState=null,aiReviewBusy=false,aiReviewStatusText="Ready when you are. Choose a reporting period, check the data-use confirmation and run the review.";
function load(){
  try {
    for (const key of ["impactbrief_v5", "impactbrief_v4"]) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const checked = ImpactBriefCore.validateWorkspace(parsed && parsed.state ? parsed.state : parsed);
      if (checked.ok) {
        if (key !== "impactbrief_v5") localStorage.setItem("impactbrief_v5", JSON.stringify(checked.workspace));
        return checked.workspace;
      }
    }
  } catch (error) { console.warn("Saved workspace could not be restored.", error); }
  return Object.assign(copy(seed), { version: 5, review: null });
}
const collaboration = { enabled:false,role:null,session:null,platformAdmin:false,version:null,hydrating:false,paused:false,timer:null,queue:Promise.resolve(),bootstrapToken:"",invitationToken:"" };
function collabMessage(message,isError=false){const bar=$("collabStatus");bar.hidden=!message;bar.textContent=message||"";bar.className="collab-status"+(isError?" error":"");}
function authError(message){$("authError").textContent=message||"";}
function authMode(mode,description){
  $("authGate").hidden=false;$("loginForm").hidden=mode!=="login";$("setupForm").hidden=mode!=="setup";$("acceptForm").hidden=mode!=="accept";
  $("authTitle").textContent=mode==="setup"?"Create your shared workspace":mode==="accept"?"Join your team":"Sign in to your workspace";
  $("authDescription").textContent=description||(mode==="setup"?"Create the first owner account for this workspace.":mode==="accept"?"Complete your invitation to join the shared workspace.":"Your team's records are stored in a shared workspace.");authError("");
}
async function collabRequest(path,options={}){
  const response=await fetch(path,{credentials:"same-origin",...options,headers:{"content-type":"application/json",...(options.headers||{})}});
  let body={};try{body=await response.json();}catch{}if(!response.ok)throw new Error(body.error||"The workspace request failed.");return body;
}
function applyCollaborationSession(session){
  collaboration.enabled=true;collaboration.session=session;collaboration.role=session.role;collaboration.platformAdmin=session.platformAdmin===true;collaboration.version=session.version;
  $("authGate").hidden=false;
  $("loginForm").hidden=true;$("setupForm").hidden=true;$("acceptForm").hidden=true;
  $("authTitle").textContent="Opening your workspace";
  $("authDescription").textContent="Loading the latest shared records and checking your access…";
  authError("");
  $("accountPill").hidden=true;$("accountLabel").textContent=session.user.displayName+" · "+session.workspace.name+" · "+session.role;$("teamRoleBadge").textContent=session.role.toUpperCase();
  const workspaceName=$("workspace").querySelector("b");if(workspaceName)workspaceName.textContent=session.workspace.name;
  const workspaceMeta=$("workspace").querySelector("small");if(workspaceMeta)workspaceMeta.textContent="Shared team workspace";
  const workspaceMark=$("workspace").querySelector(".workspace-mark");if(workspaceMark)workspaceMark.textContent=session.workspace.name.split(/\s+/).slice(0,2).map(word=>word[0]||"").join("").toUpperCase();
  $("workspacePrivacyTitle").textContent="●  SHARED WORKSPACE";
  $("workspacePrivacyText").textContent="Changes sync to the team workspace. Access is controlled by your assigned role.";
  const topBadge=document.querySelectorAll(".top-right .demo")[0];if(topBadge)topBadge.textContent="● SHARED WORKSPACE";
}
function applyRoleRestrictions(){
  if(collaboration.role==="viewer"){
    document.querySelectorAll(".content button,.content input,.content textarea,.content select").forEach(el=>{
      if(!["period","recordSearch","taskFilter","workspaceSwitch","switchWorkspaceButton"].includes(el.id))el.disabled=true;
    });
  }
}
async function hydrateSharedWorkspace(){
  const result=await collabRequest("/api/collab/state",{method:"GET",headers:{}});
  collaboration.hydrating=true;state=result.state;collaboration.version=result.version;reviewed=Boolean(state.review);
  try{localStorage.setItem("impactbrief_v5",JSON.stringify(state));}catch{}
  all();applyRoleRestrictions();collaboration.hydrating=false;
  const app=document.querySelector(".app");if(app)app.removeAttribute("inert");
  $("accountPill").hidden=false;$("authGate").hidden=true;
  collabMessage("Shared workspace connected · version "+result.version+". Changes are saved for your team.");
}
async function bootCollaboration(){
  if(typeof fetch!=="function")return;
  const params=typeof window.location?.hash==="string"?new URLSearchParams(window.location.hash.slice(1)):new URLSearchParams();
  collaboration.bootstrapToken=params.get("bootstrap")||"";collaboration.invitationToken=params.get("invite")||"";
  if(collaboration.bootstrapToken||collaboration.invitationToken)if(typeof history!=="undefined"&&typeof history.replaceState==="function")history.replaceState(null,"",window.location.pathname);
  let status;
  try{
    status=await collabRequest("/api/collab/status",{method:"GET",headers:{}});
    if(collaboration.invitationToken){authMode("accept","An invitation is ready. Set your name and password to join.");$("acceptName").focus();return;}
    if(status.setupRequired&&collaboration.bootstrapToken){authMode("setup","This one-time link creates the first workspace owner. Choose your own credentials.");$("setupName").focus();return;}
    if(status.setupRequired){authMode("login","The owner setup link is required to initialise the first workspace.");return;}
    const current=await collabRequest("/api/collab/session",{method:"GET",headers:{}});applyCollaborationSession(current.session);await hydrateSharedWorkspace();
  }catch(error){if(error.message.includes("Sign in to access")){authMode("login");return;}authMode("login","The shared workspace is currently unavailable. Check your connection and retry.");authError(error.message);}
}
async function submitLogin(event){
  event.preventDefault();authError("");
  try{const result=await collabRequest("/api/collab/sign-in",{method:"POST",body:JSON.stringify({email:$("loginEmail").value,password:$("loginPassword").value})});applyCollaborationSession(result.session);await hydrateSharedWorkspace();}
  catch(error){authError(error.message);}
}
async function submitSetup(event){
  event.preventDefault();authError("");if(!collaboration.bootstrapToken){authError("The one-time setup link is missing or has expired.");return;}
  try{
    const result=await collabRequest("/api/collab/bootstrap",{method:"POST",body:JSON.stringify({token:collaboration.bootstrapToken,email:$("setupEmail").value,displayName:$("setupName").value,workspaceName:$("setupWorkspace").value,password:$("setupPassword").value,initialState:Object.assign(copy(seed),{version:5,review:null})})});
    collaboration.bootstrapToken="";applyCollaborationSession(result.session);await hydrateSharedWorkspace();history.replaceState(null,"",window.location.pathname);
  }catch(error){authError(error.message);}
}
async function submitInvitation(event){
  event.preventDefault();authError("");if(!collaboration.invitationToken){authError("The invitation link is missing or invalid.");return;}
  try{
    const result=await collabRequest("/api/collab/invite/accept",{method:"POST",body:JSON.stringify({token:collaboration.invitationToken,displayName:$("acceptName").value,password:$("acceptPassword").value})});
    collaboration.invitationToken="";applyCollaborationSession(result.session);await hydrateSharedWorkspace();history.replaceState(null,"",window.location.pathname);
  }catch(error){authError(error.message);}
}
async function signOutWorkspace(){
  if(collaboration.timer)clearTimeout(collaboration.timer);
  try{await collabRequest("/api/collab/sign-out",{method:"POST",body:"{}"});}catch{}
  collaboration.enabled=false;collaboration.session=null;collaboration.version=null;collaboration.role=null;collaboration.platformAdmin=false;collaboration.paused=false;
  const app=document.querySelector(".app");if(app)app.setAttribute("inert","");
  try{localStorage.removeItem("impactbrief_v5");localStorage.removeItem("impactbrief_v4");}catch{}
  state=Object.assign(copy(seed),{version:5,review:null});reviewed=false;aiReviewState=null;all();
  $("accountPill").hidden=true;authMode("login","You have signed out. The local workspace cache has been cleared.");
}
function queueRemoteSave(){
  if(!collaboration.enabled||collaboration.hydrating||collaboration.paused||collaboration.role==="viewer")return;if(collaboration.timer)clearTimeout(collaboration.timer);
  collaboration.timer=setTimeout(()=>{collaboration.timer=null;const snapshot=JSON.stringify(state);
    collaboration.queue=collaboration.queue.then(async()=>{
      if(!collaboration.enabled||collaboration.paused||collaboration.version===null)return;
      try{
        const result=await collabRequest("/api/collab/state",{method:"PUT",body:JSON.stringify({expectedVersion:collaboration.version,state:JSON.parse(snapshot)})});
        collaboration.version=result.version;collabMessage("All changes saved to the shared workspace · version "+result.version+".");if(snapshot!==JSON.stringify(state))queueRemoteSave();
      }catch(error){
        if(error.message.includes("version_conflict")){collaboration.paused=true;const bar=$("collabStatus");bar.hidden=false;bar.className="collab-status error";bar.innerHTML='<span>A teammate saved a newer version. Your local edits remain saved.</span> <button type="button" onclick="reloadSharedWorkspace()">Load latest shared version</button>';return;}
        collabMessage(error.message+" Your local copy is still saved in this browser.",true);
      }
    }).catch(()=>collabMessage("Shared save failed. Your local copy remains available.",true));
  },450);
}
async function reloadSharedWorkspace(){
  try{const result=await collabRequest("/api/collab/state",{method:"GET",headers:{}});collaboration.hydrating=true;collaboration.paused=false;state=result.state;collaboration.version=result.version;localStorage.setItem("impactbrief_v5",JSON.stringify(state));all();collaboration.hydrating=false;collabMessage("Loaded the latest shared version "+result.version+".");}
  catch(error){collabMessage(error.message,true);}
}
async function submitProspectEnquiry(event){
 event.preventDefault();const status=$("prospectFormStatus"),button=$("prospectSubmit");
 status.textContent="Sending your walkthrough request…";status.className="site-lead-status";button.disabled=true;
 const payload={fullName:$("prospectName").value,workEmail:$("prospectEmail").value,organization:$("prospectOrganization").value,
  jobTitle:$("prospectRole").value,organizationType:$("prospectOrgType").value,programmeScale:$("prospectScale").value,
  reportingFrequency:$("prospectCadence").value,primaryNeed:$("prospectNeed").value,timeline:$("prospectTimeline").value,
  consent:$("prospectConsent").checked,website:$("prospectWebsite").value};
 try{
  const response=await fetch("/api/collab/public-enquiries",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
  let result={};try{result=await response.json();}catch{}
  if(!response.ok)throw new Error(result.error||"Your request could not be submitted. Check the fields and try again.");
  $("prospectForm").reset();status.textContent="Thank you. Your walkthrough request has been received. The ImpactBrief team can now review your organisation's needs.";status.className="site-lead-status success";
 }catch(error){status.textContent=error.message||"Something went wrong. Please try again.";status.className="site-lead-status error";}
 finally{button.disabled=false;}
}
let enquiryCache=[];
function enquiryStatusLabel(value){return ({new:"New",reviewing:"Reviewing",qualified:"Qualified",contacted:"Contacted",not_fit:"Not a fit",closed:"Closed"})[value]||value;}
function enquiryDate(value){const date=new Date(value);return Number.isNaN(date.getTime())?"Date unavailable":date.toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"});}
function renderEnquiryList(){
 const query=String($("enquirySearch")?.value||"").trim().toLowerCase(),filter=$("enquiryFilter")?.value||"all";
 const list=enquiryCache.filter(item=>(filter==="all"||item.status===filter)&&[item.full_name,item.work_email,item.organization,item.job_title].some(value=>String(value||"").toLowerCase().includes(query)));
 $("enquiryInboxCount").textContent=enquiryCache.length+" REQUEST"+(enquiryCache.length===1?"":"S");
 const fresh=enquiryCache.filter(item=>item.status==="new").length,badge=$("enquiryNavCount");badge.hidden=!fresh;badge.textContent=String(fresh);
 $("enquiryInbox").innerHTML=list.map(item=>{
  const orgType=({ngo:"NGO / nonprofit",foundation:"Foundation",csr:"CSR / corporate",government:"Government",social_enterprise:"Social enterprise",other:"Other"})[item.organization_type]||item.organization_type;
  const need=({reporting:"Programme reporting",evidence_quality:"Evidence quality",team_coordination:"Team coordination",outcomes:"Outcomes",governance:"Governance",other:"Other"})[item.primary_need]||item.primary_need;
  const timeline=({exploring:"Exploring",within_3_months:"Within 3 months",within_6_months:"Within 6 months",later:"Later"})[item.timeline]||item.timeline;
  return '<article class="enquiry-card"><div class="enquiry-card-top"><div><span class="enquiry-kicker">'+esc(enquiryDate(item.submitted_at))+'</span><h3>'+esc(item.organization)+'</h3><p>'+esc(item.full_name)+(item.job_title?" · "+esc(item.job_title):"")+'</p></div><span class="enquiry-status-chip '+esc(item.status)+'">'+esc(enquiryStatusLabel(item.status))+'</span></div><div class="enquiry-meta"><a href="mailto:'+esc(item.work_email)+'">'+esc(item.work_email)+'</a><span>'+esc(orgType)+'</span><span>'+esc(item.programme_scale)+" centres · "+esc(item.reporting_frequency)+'</span><span>'+esc(need)+'</span><span>'+esc(timeline)+'</span></div><div class="enquiry-manage"><label>Status<select class="form" data-enquiry-status="'+esc(item.id)+'">'+["new","reviewing","qualified","contacted","not_fit","closed"].map(status=>'<option value="'+status+'"'+(item.status===status?" selected":"")+'>'+enquiryStatusLabel(status)+'</option>').join("")+'</select></label><label>Private internal notes<textarea class="form" rows="2" maxlength="2000" data-enquiry-notes="'+esc(item.id)+'" placeholder="Qualification decision or next action…">'+esc(item.internal_notes||"")+'</textarea></label><button class="btn primary" type="button" onclick="saveEnquiry(\''+esc(item.id)+'\')">Save update</button></div></article>';
 }).join("")||'<div class="empty">No walkthrough requests match this view.</div>';
}
async function loadEnquiries(){
 const panel=$("prospectInboxPanel");if(!collaboration.platformAdmin){panel.hidden=true;return;}
 panel.hidden=false;$("enquiryInboxStatus").textContent="Loading requests…";$("enquiryInboxStatus").className="enquiry-inbox-status";
 try{
  const result=await collabRequest("/api/collab/enquiries",{method:"GET",headers:{}});
  enquiryCache=result.enquiries||[];
  $("enquiryInboxStatus").textContent=enquiryCache.length?"Requests are visible only to the ImpactBrief platform administrator.":"No walkthrough requests have arrived yet.";
  renderEnquiryList();
 }catch(error){$("enquiryInboxStatus").textContent=error.message;$("enquiryInboxStatus").className="enquiry-inbox-status error";}
}
async function saveEnquiry(id){
 const status=document.querySelector('[data-enquiry-status="'+id+'"]'),notes=document.querySelector('[data-enquiry-notes="'+id+'"]');
 if(!status||!notes)return;
 try{
  await collabRequest("/api/collab/enquiries/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify({status:status.value,internalNotes:notes.value})});
  const item=enquiryCache.find(row=>row.id===id);if(item){item.status=status.value;item.internal_notes=notes.value;}
  toast("Walkthrough request updated.");renderEnquiryList();
 }catch(error){toast(error.message);}
}

async function loadTeam(){
  if(!collaboration.enabled)return;
  try{
    const [members,workspaces]=await Promise.all([
      collabRequest("/api/collab/members",{method:"GET",headers:{}}),
      collabRequest("/api/collab/workspaces",{method:"GET",headers:{}})
    ]);
    const selector=$("workspaceSwitch");
    selector.innerHTML=workspaces.workspaces.map(workspace=>'<option value="'+esc(workspace.id)+'">'+esc(workspace.name)+' · '+esc(workspace.role.toUpperCase())+'</option>').join("");
    selector.value=collaboration.session?.workspace?.id||"";
    $("switchWorkspaceButton").disabled=workspaces.workspaces.length<2;
    $("workspaceSwitchHint").textContent=workspaces.workspaces.length<2
      ?"Your account currently belongs to one workspace."
      :"Switching changes which workspace this browser session opens; it does not copy or merge records.";
    const isOwner=collaboration.role==="owner";
    if(collaboration.platformAdmin)await loadEnquiries();else $("prospectInboxPanel").hidden=true;
    $("teamMembers").innerHTML=members.members.map(member=>{
      const isSelf=member.id===collaboration.session?.user?.id;
      const canManage=isOwner&&!isSelf&&member.role!=="owner";
      const controls=canManage
        ?'<div class="member-controls"><select class="form" data-member-role="'+esc(member.id)+'" aria-label="Role for '+esc(member.displayName)+'">'+
          ["admin","editor","viewer"].map(role=>'<option value="'+role+'"'+(member.role===role?" selected":"")+'>'+role.toUpperCase()+'</option>').join("")+
          '</select><button class="btn" type="button" onclick="updateMemberRole(\''+esc(member.id)+'\')">Save</button><button class="linkbtn danger-link" type="button" onclick="removeWorkspaceMember(\''+esc(member.id)+'\')">Remove</button></div>'
        :'<span class="status">'+esc(member.role.toUpperCase()+(isSelf?" · YOU":""))+'</span>';
      return '<div class="team-member"><div class="team-member-main"><b>'+esc(member.displayName)+'</b><small>'+esc(member.email)+'</small></div>'+controls+'</div>';
    }).join("")||'<div class="empty">No members yet.</div>';
    let audit={events:[]};
    if(["owner","admin"].includes(collaboration.role))audit=await collabRequest("/api/collab/audit",{method:"GET",headers:{}});
    $("teamAudit").innerHTML=audit.events.map(event=>{
      const details=(event.metadata.changes||[]).map(change=>{
        const collection={records:"Register",notes:"Field note",tasks:"Follow-up",review:"Review"}[change.collection]||change.collection;
        return '<small class="audit-change">'+esc(collection)+' '+esc(change.id)+' · '+esc(change.action)+' · fields: '+esc((change.fields||[]).join(", ")||"metadata")+'</small>';
      }).join("");
      const counts=event.metadata.counts?Object.entries(event.metadata.counts).filter(([,count])=>count>0).map(([key,count])=>key+": "+count).join(" · "):"";
      const membership=event.type==="membership_role_changed"
        ?'<small class="audit-change">Role changed: '+esc(event.metadata.from)+' → '+esc(event.metadata.to)+' · sessions revoked: '+esc(event.metadata.sessions_revoked??0)+'</small>'
        :event.type==="membership_removed"
          ?'<small class="audit-change">Removed role: '+esc(event.metadata.role)+' · sessions revoked: '+esc(event.metadata.sessions_revoked)+'</small>'
          :"";
      return '<div class="team-member"><div><b>'+esc(event.type.replace(/_/g," "))+'</b><small>'+esc(event.actor)+' · '+esc(new Date(event.createdAt).toLocaleString())+'</small>'+ (counts?'<small>'+esc(counts)+'</small>':"")+details+membership+'</div><span class="audit-meta">'+esc(event.metadata.version?"v"+event.metadata.version:"")+'</span></div>';
    }).join("")||'<div class="empty">Audit history is visible to owners and administrators.</div>';
    $("inviteButton").disabled=!["owner","admin"].includes(collaboration.role);
    $("inviteEmail").disabled=$("inviteButton").disabled;
    $("inviteRole").disabled=$("inviteButton").disabled;
    const adminOption=$("inviteRole").querySelector('option[value="admin"]');
    if(adminOption)adminOption.disabled=collaboration.role!=="owner";
    $("backupDownloadButton").disabled=!isOwner;
    $("restoreBackupFile").disabled=!isOwner;
    $("restoreBackupPassphrase").disabled=!isOwner;
    $("restoreConfirmation").disabled=!isOwner;
    $("backupRestoreButton").disabled=!isOwner||!selectedRecoveryFile;
  }catch(error){$("teamMembers").textContent=error.message;}
}
async function switchWorkspace(){
  const workspaceId=$("workspaceSwitch").value;
  if(!workspaceId||workspaceId===collaboration.session?.workspace?.id)return;
  try{
    await collabRequest("/api/collab/workspace/switch",{method:"POST",body:JSON.stringify({workspaceId})});
    window.location.reload();
  }catch(error){toast(error.message);}
}
async function updateMemberRole(memberId){
  const control=document.querySelector('[data-member-role="'+memberId+'"]');
  if(!control)return;
  try{
    const result=await collabRequest("/api/collab/members/"+encodeURIComponent(memberId),{
      method:"PATCH",body:JSON.stringify({role:control.value})
    });
    toast(result.unchanged?"Role is already set.":"Member role updated; their workspace sessions were signed out.");
    await loadTeam();
  }catch(error){toast(error.message);}
}
async function removeWorkspaceMember(memberId){
  const row=document.querySelector('[data-member-role="'+memberId+'"]')?.closest(".team-member");
  const name=row?.querySelector(".team-member-main b")?.textContent||"this member";
  if(!window.confirm("Remove "+name+" from this workspace? Their active sessions for this workspace will be revoked."))return;
  try{
    await collabRequest("/api/collab/members/"+encodeURIComponent(memberId),{method:"DELETE"});
    toast("Member removed from this workspace.");
    await loadTeam();
  }catch(error){toast(error.message);}
}
const BACKUP_FORMAT="impactbrief-encrypted-workspace-backup";
const BACKUP_AAD="ImpactBrief encrypted workspace backup v1";
const BACKUP_ITERATIONS=600000;
let selectedRecoveryFile=null;
function backupStatus(message,isError=false){const el=$("backupStatus");el.textContent=message||"";el.className="backup-status"+(isError?" error":"");}
function bytesToBase64(bytes){let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);}
function base64ToBytes(value){if(typeof value!=="string"||value.length>8_000_000)throw new Error("Encrypted backup contains an invalid field.");const binary=atob(value),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return bytes;}
async function deriveBackupKey(passphrase,salt,usage){
 const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(passphrase),"PBKDF2",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:BACKUP_ITERATIONS,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,[usage]);
}
async function encryptWorkspaceBackup(backup,passphrase){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await deriveBackupKey(passphrase,salt,"encrypt");
 const plaintext=new TextEncoder().encode(JSON.stringify(backup));
 const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(BACKUP_AAD),tagLength:128},key,plaintext);
 return {format:BACKUP_FORMAT,schemaVersion:1,cipher:"AES-256-GCM",kdf:"PBKDF2-SHA256",iterations:BACKUP_ITERATIONS,salt:bytesToBase64(salt),iv:bytesToBase64(iv),ciphertext:bytesToBase64(new Uint8Array(ciphertext))};
}
async function decryptWorkspaceBackup(envelope,passphrase){
 if(!envelope||envelope.format!==BACKUP_FORMAT||envelope.schemaVersion!==1||envelope.cipher!=="AES-256-GCM"||envelope.kdf!=="PBKDF2-SHA256"||envelope.iterations!==BACKUP_ITERATIONS)
  throw new Error("This is not a supported ImpactBrief encrypted recovery file.");
 const salt=base64ToBytes(envelope.salt),iv=base64ToBytes(envelope.iv),ciphertext=base64ToBytes(envelope.ciphertext);
 if(salt.length!==16||iv.length!==12||ciphertext.length<16||ciphertext.length>5*1024*1024)throw new Error("Encrypted recovery file failed its size or format checks.");
 const key=await deriveBackupKey(passphrase,salt,"decrypt");let plaintext;
 try{plaintext=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(BACKUP_AAD),tagLength:128},key,ciphertext);}
 catch{throw new Error("Decryption failed. Check the passphrase and file integrity.");}
 let backup;try{backup=JSON.parse(new TextDecoder().decode(plaintext));}catch{throw new Error("Decrypted backup is not valid JSON.");}
 if(backup?.format!=="impactbrief-workspace-backup"||backup.schemaVersion!==1)throw new Error("The decrypted file is not a supported workspace backup.");
 return backup;
}
function saveEncryptedFile(envelope){
 const blob=new Blob([JSON.stringify(envelope,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),anchor=document.createElement("a");
 anchor.href=url;anchor.download="impactbrief-encrypted-backup-"+new Date().toISOString().slice(0,10)+".json";
 document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function downloadEncryptedWorkspaceBackup(){
 if(collaboration.role!=="owner"){backupStatus("Only the workspace owner can create this backup.",true);return;}
 const passphrase=$("backupPassphrase").value,confirm=$("backupPassphraseConfirm").value;
 if(passphrase.length<16){backupStatus("Use a backup passphrase of at least 16 characters.",true);return;}
 if(passphrase!==confirm){backupStatus("The two passphrases do not match.",true);return;}
 if(!globalThis.crypto?.subtle){backupStatus("This browser does not support secure encryption. Use a current browser over HTTPS.",true);return;}
 const button=$("backupDownloadButton");button.disabled=true;
 try{
  backupStatus("Preparing workspace data and encrypting it in this browser…");
  const backup=await collabRequest("/api/collab/backup",{method:"GET",headers:{}});
  const encrypted=await encryptWorkspaceBackup(backup,passphrase);saveEncryptedFile(encrypted);
  $("backupPassphrase").value="";$("backupPassphraseConfirm").value="";
  backupStatus("Encrypted backup downloaded. Keep the file and passphrase separately; neither is stored by ImpactBrief.");
 }catch(error){backupStatus(error.message,true);}finally{button.disabled=false;}
}
function selectWorkspaceRecoveryFile(input){
 selectedRecoveryFile=input.files?.[0]||null;
 $("backupRestoreButton").disabled=!selectedRecoveryFile||collaboration.role!=="owner";
 backupStatus(selectedRecoveryFile?"Selected "+selectedRecoveryFile.name+". Enter its passphrase and the confirmation phrase to restore.":"No recovery file selected.");
}
async function restoreEncryptedWorkspaceBackup(){
 if(collaboration.role!=="owner"){backupStatus("Only the workspace owner can restore a backup.",true);return;}
 const file=selectedRecoveryFile,passphrase=$("restoreBackupPassphrase").value;
 if(!file){backupStatus("Choose an encrypted recovery file first.",true);return;}
 if(file.size>7*1024*1024){backupStatus("Recovery file is larger than 7 MB.",true);return;}
 if(passphrase.length<16){backupStatus("Enter the backup passphrase (at least 16 characters).",true);return;}
 if($("restoreConfirmation").value.trim()!=="RESTORE WORKSPACE"){backupStatus('Type exactly "RESTORE WORKSPACE" to confirm replacement of shared records.',true);return;}
 if(!window.confirm("Restore this file over the current shared registers, field notes, follow-up actions and review metadata? This cannot be undone from inside ImpactBrief."))return;
 const button=$("backupRestoreButton");button.disabled=true;
 try{
  backupStatus("Decrypting and validating the recovery file…");
  const envelope=JSON.parse(await file.text()),backup=await decryptWorkspaceBackup(envelope,passphrase);
  const restored=await collabRequest("/api/collab/backup/restore",{method:"POST",body:JSON.stringify({backup,expectedVersion:collaboration.version,confirmation:"RESTORE WORKSPACE"})});
  $("restoreBackupPassphrase").value="";$("restoreConfirmation").value="";$("restoreBackupFile").value="";selectedRecoveryFile=null;
  if(restored.unchanged){backupStatus("The backup matches the current shared records. No changes were needed.");return;}
  const checked=ImpactBriefCore.validateWorkspace(backup.state);
  if(!checked.ok)throw new Error(checked.errors.slice(0,3).join(" "));
  collaboration.hydrating=true;state=checked.workspace;reviewed=Boolean(state.review);collaboration.version=restored.version;
  localStorage.setItem("impactbrief_v5",JSON.stringify(state));all();collaboration.hydrating=false;
  backupStatus("Workspace restored successfully. Shared version "+restored.version+" is now active; the restore was recorded in the audit history.");
  collabMessage("Recovery completed · shared workspace version "+restored.version+".");
 }catch(error){
  backupStatus(error.message,true);
  if(error.message.includes("version_conflict"))backupStatus("The workspace changed after this page loaded. Reload the latest shared version, then retry the restore.",true);
 }finally{button.disabled=!selectedRecoveryFile||collaboration.role!=="owner";}
}
async function createWorkspaceInvite(){
  $("inviteResult").textContent="";
  try{
    const result=await collabRequest("/api/collab/invitations",{method:"POST",body:JSON.stringify({email:$("inviteEmail").value,role:$("inviteRole").value})});
    $("inviteResult").innerHTML='<b>Invitation created for '+esc(result.email)+'.</b><div class="invite-url">'+esc(result.inviteUrl)+'</div><button class="btn" type="button" onclick="copyInviteLink()">Copy invitation link</button>';
    window.currentInviteUrl=result.inviteUrl;$("inviteEmail").value="";await loadTeam();
  }catch(error){$("inviteResult").textContent=error.message;}
}
function copyInviteLink(){if(window.currentInviteUrl&&navigator.clipboard?.writeText)navigator.clipboard.writeText(window.currentInviteUrl).then(()=>toast("Invitation link copied.")).catch(()=>toast("Copy failed; select the link above."));}
if($("prospectForm"))$("prospectForm").addEventListener("submit",submitProspectEnquiry);
if($("enquiryFilter"))$("enquiryFilter").addEventListener("change",renderEnquiryList);
if($("enquirySearch"))$("enquirySearch").addEventListener("input",renderEnquiryList);
$("loginForm").addEventListener("submit",submitLogin);$("setupForm").addEventListener("submit",submitSetup);$("acceptForm").addEventListener("submit",submitInvitation);$("signOutButton").addEventListener("click",signOutWorkspace);

function save(){
  const checked = ImpactBriefCore.validateWorkspace(state);
  if (!checked.ok) { toast("Changes were not saved: " + checked.errors[0]); return false; }
  try {
    localStorage.setItem("impactbrief_v5", JSON.stringify(checked.workspace));
    state = checked.workspace;
    queueRemoteSave();
    return true;
  } catch (error) { toast("Browser storage is unavailable or full. Export a backup before continuing."); return false; }
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");clearTimeout(window.tt);window.tt=setTimeout(()=>$("toast").classList.remove("show"),2400)}
const icons={warn:'<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v4m0 3h.01"/>',check:'<path d="m5 12 4 4L19 6"/>',file:'<path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/>',db:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>'};
function ico(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(icons[k]||icons.file)+'</svg>'}
function go(page){
  const target = $("page-" + page);
  if (!target) return;
  document.querySelectorAll(".page").forEach(node => node.classList.remove("active"));
  target.classList.add("active");
  document.querySelectorAll(".nav button").forEach(button => {
    const isActive = button.dataset.page === page;
    button.classList.toggle("active", isActive);
    if (isActive) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  $("crumb").textContent = page.toUpperCase();
  if (page === "team") loadTeam();
  if (page === "trends") renderTrends();
  if (page === "signals") renderSignals();
  if (page === "data") renderData();
  if (page === "journal") renderJournal();
  if (page === "reports") report();
  if (page === "actions") renderActions();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
// The sidebar is the primary way to move between workspace sections.
document.querySelectorAll(".nav button").forEach(button => {
  button.addEventListener("click", () => go(button.dataset.page));
});

function total(){ return ImpactBriefCore.aggregateRecords(state.records, period); }
function signals(){ return ImpactBriefCore.deriveSignals(state.records, state.notes, period); }
function periodLabel(value) {
  const match = /^([A-Za-z]{3})\s+(\d{4})$/.exec(String(value || "").trim());
  if (!match) return String(value || "");
  const monthNames = { Jan:"January", Feb:"February", Mar:"March", Apr:"April", May:"May", Jun:"June", Jul:"July", Aug:"August", Sep:"September", Oct:"October", Nov:"November", Dec:"December" };
  return (monthNames[match[1]] || match[1]) + " " + match[2];
}
function refreshPeriodOptions() {
  const select = $("period"), periods = ImpactBriefCore.listReportingPeriods(state.records);
  if (period !== "All periods" && !periods.includes(period)) period = periods.length ? periods[periods.length - 1] : "All periods";
  select.innerHTML = periods.map(value => '<option value="' + esc(value) + '">' + esc(periodLabel(value)) + '</option>').join("") + '<option value="All periods">All periods</option>';
  select.value = period;
}
function renderTrends() {
  const series = ImpactBriefCore.buildPeriodTrend(state.records);
  const latest = series.length ? series[series.length - 1] : null;
  const metrics = $("trendMetrics");
  if (!latest) {
    metrics.innerHTML = '<div class="metric"><div class="metric-top">Reporting periods</div><div class="metric-value">0</div><div class="metric-note">Import or add centre records to begin a trend.</div></div>';
    $("trendChart").innerHTML = '<div class="empty">No period data is available yet.</div>';
    $("trendTable").innerHTML = '<div class="empty">The trend table will appear when records are added.</div>';
    $("trendWindowStatus").textContent = "NO DATA";
    return;
  }
  metrics.innerHTML = [
    ["Latest reporting period", periodLabel(latest.period), series.length + " period" + (series.length === 1 ? "" : "s") + " recorded"],
    ["Delivery rate", latest.deliveryPercent.toFixed(1) + "%", latest.held + " sessions held / " + latest.planned + " planned"],
    ["Mean attendance", latest.meanAttendancePercent.toFixed(1) + "%", "Simple mean of centre-level percentages"],
    ["Reach entries", latest.reachEntries.toLocaleString("en-IN"), "Centre-reported entries; not deduplicated"]
  ].map(item => '<div class="metric"><div class="metric-top">' + esc(item[0]) + '</div><div class="metric-value">' + esc(item[1]) + '</div><div class="metric-note">' + esc(item[2]) + '</div></div>').join("");
  $("trendChart").innerHTML = series.slice(-12).reverse().map(item => {
    const width = Math.max(0, Math.min(100, item.deliveryPercent));
    return '<div class="trend-row"><div class="trend-period">' + esc(periodLabel(item.period)) + '<small>' + item.centreCount + ' centre' + (item.centreCount === 1 ? "" : "s") + '</small></div><div class="trend-track" role="img" aria-label="' + esc(item.deliveryPercent.toFixed(1) + "% delivery rate") + '"><div class="trend-fill" style="width:' + width + '%"></div></div><div class="trend-value">' + item.deliveryPercent.toFixed(1) + '%<small>' + item.held + '/' + item.planned + ' held</small></div></div>';
  }).join("");
  const rows = series.slice(-24).reverse();
  $("trendTable").innerHTML = '<div class="table-wrap"><table class="trend-table"><thead><tr><th>Reporting period</th><th>Centres</th><th>Held / planned</th><th>Delivery</th><th>Mean attendance</th><th>Reach entries</th></tr></thead><tbody>' +
    rows.map(item => '<tr><td class="primary-text">' + esc(periodLabel(item.period)) + '</td><td>' + item.centreCount + '</td><td>' + item.held + ' / ' + item.planned + '</td><td>' + item.deliveryPercent.toFixed(1) + '%</td><td>' + item.meanAttendancePercent.toFixed(1) + '%</td><td>' + item.reachEntries.toLocaleString("en-IN") + '</td></tr>').join("") +
    '</tbody></table></div>' + (series.length > 24 ? '<div class="footnote">Showing the latest 24 periods. The CSV export contains all ' + series.length + ' periods.</div>' : '');
  $("trendWindowStatus").textContent = "LATEST " + Math.min(series.length, 12) + " PERIODS";
}
function exportTrendsCSV() {
  const rows = ImpactBriefCore.buildPeriodTrend(state.records);
  if (!rows.length) { toast("There are no reporting periods to export yet."); return; }
  const quote = value => '"' + String(value).replace(/"/g, '""') + '"';
  const header = ["Reporting period", "Centre count", "Sessions held", "Sessions planned", "Delivery rate (%)", "Mean attendance (%)", "Reach entries"];
  const lines = [header, ...rows.map(item => [item.period, item.centreCount, item.held, item.planned, item.deliveryPercent, item.meanAttendancePercent, item.reachEntries])];
  download("impactbrief-period-trends.csv", lines.map(line => line.map(quote).join(",")).join("\r\n"), "text/csv;charset=utf-8");
  toast("Period trends exported as CSV.");
}
function kpis(){let t=total();$("metrics").innerHTML=[["Reach entries",t.reach,"Centre-reported, not deduplicated","users"],["Sessions delivered",t.held+"/"+t.planned,"Completed / planned","check"],["Mean attendance",Math.round(t.avg)+"%","Simple average per centre","clock"],["Reporting centres",t.rs.length,"Records in selected period","db"]].map(x=>'<div class="metric"><div class="metric-top">'+x[0]+'<span class="metric-icon">'+ico(x[3])+'</span></div><div class="metric-value">'+x[1]+'</div><div class="metric-note">'+x[2]+'</div></div>').join("")}
function overview(){let t=total();kpis();const pulseRate=t.planned?Math.max(0,Math.min(100,Math.round(100*t.held/t.planned))):0;const pulseCentres=new Set(t.rs.map(record=>record.centre)).size;$("heroPulsePeriod").textContent=period==="All periods"?"All reporting periods":periodLabel(period);$("heroPulseRate").textContent=pulseRate+"%";$("heroPulseRing").style.background="conic-gradient(#d9efa9 "+pulseRate+"%, rgba(215,236,205,.16) "+pulseRate+"%)";$("heroPulseHeld").innerHTML=t.held+' <i>/ '+t.planned+'</i>';$("heroPulseCentres").textContent=pulseCentres;$("heroPulseCaption").textContent=pulseCentres?"Calculated from "+pulseCentres+" reporting centre"+(pulseCentres===1?"":"s"):"Add centre records to calculate delivery";$("heroPulseStatus").textContent=pulseCentres?"REGISTER DATA":"NO REGISTER DATA";$("delivery").innerHTML=t.rs.map(r=>'<div class="barrow"><div class="barlabel">'+esc(r.centre.split(" ")[0])+'<small>'+esc(r.centre)+'</small></div><div class="track"><div class="fill" style="width:'+(r.planned?100*r.held/r.planned:0)+'%"></div></div><div class="barvalue"><b>'+r.held+'</b> / '+r.planned+'</div></div>').join("")||'<div class="empty">No records in this period.</div>';
let ss=signals();$("signalCount").textContent=ss.filter(s=>s.level!=="clear").length;$("signalPreview").innerHTML=ss.slice(0,2).map(s=>'<div class="signal"><div class="signal-icon '+(s.level==="attention"?"red":s.level==="clear"?"green":"")+'">'+ico(s.level==="attention"?"warn":s.level==="clear"?"check":"clock")+'</div><div class="signal-copy"><b>'+esc(s.title)+'</b><p>'+esc(s.text)+'</p><div class="signal-meta">'+esc(s.type)+' · '+esc(s.source)+'</div></div></div>').join("");
$("portfolio").innerHTML=t.rs.map(r=>'<tr><td class="primary-text">'+esc(r.centre)+'<div class="mono">'+r.id+'</div></td><td>'+r.held+' / '+r.planned+'</td><td>'+r.reach+'</td><td>'+r.attendance+'%</td><td><span class="status '+(r.attendance<70?"warn":"")+'">'+(r.attendance<70?"REVIEW":"RECORDED")+'</span></td></tr>').join("");
$("latestNotes").innerHTML=state.notes.slice(0,2).map(n=>'<div class="signal"><div class="signal-icon green">'+ico("file")+'</div><div class="signal-copy"><b>'+esc(n.centre)+'</b><p>'+esc(n.text)+'</p><div class="signal-meta">'+n.id+' · '+n.date+'</div></div></div>').join("")||'<div class="empty">No field notes yet.</div>';
$("pipeline").innerHTML=[["db","Capture","Registers + field notes"],["check","Validate","Quality checks"],["clock","Interpret","Signals + questions"],["file","Communicate","Evidence-led brief"],["check","Follow through","Owned actions"]].map(x=>'<div class="step"><div class="step-icon">'+ico(x[0])+'</div><b>'+x[1]+'</b><small>'+x[2]+'</small></div>').join("")}
function fieldSynthesis(){return ImpactBriefCore.synthesizeFieldNotes(state.notes,state.records,period)}
function evidenceGuidance(note){
  const text=String(note.text||"").toLowerCase();
  if(!note.registerRecords.length){
    return {
      supported:"A field observation exists, but no centre-period register row matched it. Keep it visible as context; do not include it in register totals.",
      next:"Confirm the centre name, reporting period and source register before aggregating reach or delivery."
    };
  }
  if(/missing|incomplete|assessment|baseline|follow-up/.test(text)){
    return {
      supported:"The note reports an assessment-record gap. A register match confirms context only; it does not establish a reading outcome or learning gain.",
      next:"Reconcile baseline and follow-up records for the same cohort before calculating any change."
    };
  }
  if(/cancelled|canceled|unavailable|venue|reschedul|disruption/.test(text)){
    const record=note.registerRecords[0];
    return {
      supported:"The register reports "+record.held+" of "+record.planned+" sessions held, and the note describes a delivery constraint. The available data does not confirm whether a make-up session occurred.",
      next:"Ask the centre whether the missed session was rescheduled, then update the register with a source reference."
    };
  }
  return {
    supported:"A centre-period register row is linked to this observation. The link supplies context, but does not independently verify the observation.",
    next:"Open the original note and register source with the centre team before using this as a finding."
  };
}
function renderFieldSynthesis(){
  const result=fieldSynthesis();
  $("fieldSynthesisCount").textContent=result.noteCount+" FIELD NOTE"+(result.noteCount===1?"":"S");
  const notes=result.themes.flatMap(theme=>theme.notes);
  const linked=notes.filter(note=>note.registerRecords.length>0);
  const unmatched=notes.filter(note=>note.registerRecords.length===0);
  const coverage='<div class="evidence-coverage"><div><span>Register-linked notes</span><b>'+linked.length+' / '+notes.length+'</b></div><div><span>Unmatched notes</span><b>'+unmatched.length+'</b></div><div><span>Matching rule</span><b>Exact centre + period</b></div></div>';
  if(!result.themes.length){
    $("fieldSynthesisContent").innerHTML=coverage+'<div class="empty">No field notes match this reporting period yet. Add a note in the Field notes section to build an evidence summary.</div>';
    return;
  }
  $("fieldSynthesisContent").innerHTML=coverage+result.themes.map(theme=>{
    const noteRows=theme.notes.map(note=>{
      const register=note.registerRecords.length
        ? note.registerRecords.map(record=>'<div class="theme-register"><b>Related register</b><span>'+esc(record.id)+' · '+esc(record.held)+'/'+esc(record.planned)+' sessions · '+esc(record.attendance)+'% attendance · '+esc(record.source)+'</span></div>').join("")
        : '<div class="theme-register"><b>Related register</b><span>No centre-period record matched this note by exact centre name.</span></div>';
      const guidance=evidenceGuidance(note);
      const guidanceHtml='<div class="evidence-guidance"><div><b>What this supports</b><p>'+esc(guidance.supported)+'</p></div><div><b>Next verification step</b><p>'+esc(guidance.next)+'</p></div></div>';
      return '<article class="theme-note"><div class="theme-note-meta"><b>'+esc(note.centre)+'</b><span>'+esc(note.date)+' · '+esc(note.id)+'</span></div><p>'+esc(note.text)+'</p>'+register+guidanceHtml+'<button class="btn" onclick="createActionFromNote(&#39;'+esc(note.id)+'&#39;)">Create follow-up ↗</button></article>';
    }).join("");
    return '<section class="theme-group"><div class="theme-group-head"><div><b>'+esc(theme.label)+'</b><span>'+theme.noteCount+' source note'+(theme.noteCount===1?"":"s")+'</span></div><span class="chip">REVIEW THE SOURCES</span></div><p class="theme-explainer">Themes are grouped by a transparent keyword/category dictionary. Review each original source; grouping is not an AI judgement, verification or measure of prevalence.</p>'+noteRows+'</section>';
  }).join("");
}
function createActionFromNote(noteId){
  const note=state.notes.find(item=>item.id===noteId);
  if(!note)return;
  taskModal({action:"Review field observation at "+note.centre,owner:"Programme manager",source:note.id});
}
function renderSignals(){
  $("insightGrid").innerHTML=signals().map(s=>'<article class="insight"><div class="insight-head"><div class="insight-icon">'+ico(s.level==="attention"?"warn":s.level==="clear"?"check":"clock")+'</div><div><div class="eyebrow">'+esc(s.type)+' · '+s.id+'</div><h3>'+esc(s.title)+'</h3></div><span class="status '+(s.level==="attention"?"red":s.level==="watch"?"warn":"")+'" style="margin-left:auto">'+s.level.toUpperCase()+'</span></div><p>'+esc(s.text)+'</p><div class="why"><b>Why this appeared</b><br>'+esc(s.why)+'<br><span class="mono">SOURCE: '+esc(s.source)+'</span></div><div class="insight-foot"><span class="signal-meta">Rule-based check · review with your team</span><button class="btn" onclick="fromSignal(&#39;'+s.id+'&#39;)">Create follow-up ↗</button></div></article>').join("");
  renderFieldSynthesis();
}
function renderData(){let q=($("recordSearch").value||"").toLowerCase();$("recordRows").innerHTML=state.records.filter(r=>(r.centre+" "+r.source+" "+r.id).toLowerCase().includes(q)).map(r=>'<tr><td class="primary-text">'+esc(r.centre)+'<div class="mono">'+r.id+'</div></td><td>'+esc(r.period)+'</td><td>'+r.planned+'</td><td>'+r.held+'</td><td>'+r.reach+'</td><td>'+r.attendance+'%</td><td class="mono">'+esc(r.source)+'</td><td><button class="btn" onclick="editRecord(&#39;'+r.id+'&#39;)">Edit</button> <button class="btn" onclick="removeRecord(&#39;'+r.id+'&#39;)">×</button></td></tr>').join("")||'<tr><td colspan="8">No matching records.</td></tr>';let seen={},dup=0;state.records.forEach(r=>{let k=r.centre+"|"+r.period;seen[k]=(seen[k]||0)+1});dup=Object.values(seen).filter(x=>x>1).length;let missing=state.records.filter(r=>!r.period||!r.source).length,coverage=state.records.length?Math.round(100*(state.records.length-missing)/state.records.length):0;$("healthStatus").textContent=dup?"REVIEW REQUIRED":"RULE CHECKS";$("healthStatus").className="status "+(dup?"warn":"");$("health").innerHTML='<div class="metric-value" style="font-size:25px">'+coverage+'%</div><div class="panel-sub">Source and period fields present</div><div class="track" style="margin:10px 0"><div class="fill" style="width:'+coverage+'%"></div></div><div class="evidence"><span>Records in register</span><b>'+state.records.length+'</b></div><div class="evidence"><span>Missing source / period</span><b>'+missing+'</b></div><div class="evidence"><span>Duplicate centre-period groups</span><b>'+dup+'</b></div><div class="evidence"><span>Matched assessment pairs</span><b>Not supplied</b></div><p class="panel-sub" style="line-height:1.7">Rule checks are not independent verification.</p>'}
function renderJournal(){$("noteCount").textContent=state.notes.length+" ENTRIES";$("journal").innerHTML=state.notes.map(n=>{let d=new Date(n.date+"T00:00:00");return '<div class="entry"><div class="date">'+d.toLocaleString("en",{month:"short"}).toUpperCase()+'<b>'+d.getDate()+'</b>'+d.getFullYear()+'</div><div class="entry-body"><b>'+esc(n.centre)+'</b><p>'+esc(n.text)+'</p><div class="entry-foot"><span class="chip">'+esc(n.category)+'</span><span class="mono">'+n.id+'</span><button class="btn" onclick="editNote(&#39;'+n.id+'&#39;)">Edit</button><button class="btn" onclick="removeNote(&#39;'+n.id+'&#39;)">Remove</button></div></div></div>'}).join("")||'<div class="empty">No field notes yet.</div>'}

function aiCitations(ids){
  return (Array.isArray(ids)?ids:[]).map(id=>'<span class="ai-citation">['+esc(id)+']</span>').join(" ");
}
function aiSeverityClass(value){
  const severity=String(value||"low").toLowerCase();
  return ["critical","high","medium","low"].includes(severity)?severity:"low";
}
function renderAIReviewPanel(){
  const status=$("aiReviewStatus"),results=$("aiReviewResults");
  const button=$("aiReviewButton"),exportButton=$("aiReviewExport");
  if(!status||!results||!button)return;
  status.textContent=aiReviewBusy?"Running the live evidence review…":aiReviewStatusText;
  button.disabled=aiReviewBusy;
  button.textContent=aiReviewBusy?"Review in progress…":"✦ Run live evidence review";
  if(exportButton)exportButton.disabled=!aiReviewState||aiReviewBusy;
  if(!aiReviewState){results.innerHTML="";return;}
  const data=aiReviewState,review=data.review||{},audit=data.sourceAudit||{},metrics=data.metrics||{};
  const modelLabel=data.model==="openai/gpt-oss-20b"?"GPT-OSS 20B · Groq":(data.model||"Live model");
  const metricCards=[
    ["Register rows",metrics.registerRows??0],
    ["Sessions held / planned",(metrics.sessionsHeld??0)+" / "+(metrics.sessionsPlanned??0)],
    ["Delivery rate",(metrics.deliveryRatePercent??0)+"%"],
    ["Reach entries",metrics.reachEntries??0],
    ["Mean attendance",(metrics.meanAttendancePercent??0)+"%"],
    ["Notes linked",String(metrics.registerLinkedNotes??0)+" / "+(metrics.fieldNotes??0)]
  ].map(item=>'<div class="ai-review-metric"><span>'+esc(item[0])+'</span><b>'+esc(item[1])+'</b></div>').join("");
  const summary=review.draftSummary
    ? '<div class="ai-review-section"><h4>Draft interpretation</h4><p>'+esc(review.draftSummary.text)+'</p><div class="ai-citations">'+aiCitations(review.draftSummary.sourceIds)+'</div></div>'
    : "";
  const claims=(review.claims||[]).map(item=>
    '<article class="ai-review-item"><div class="ai-item-meta"><span>'+esc(String(item.kind||"claim").replace(/_/g," "))+'</span></div><p>'+esc(item.text)+'</p><div class="ai-citations">'+aiCitations(item.sourceIds)+'</div></article>'
  ).join("")||'<p class="ai-review-empty">No additional claims were drafted. Review the source material directly.</p>';
  const findings=(review.findings||[]).map(item=>
    '<article class="ai-finding"><div class="ai-finding-head"><b>'+esc(item.title)+'</b><span class="ai-severity '+aiSeverityClass(item.severity)+'">'+esc(item.severity)+'</span></div><p>'+esc(item.detail)+'</p><div class="ai-citations">'+aiCitations(item.sourceIds)+'</div><div class="ai-verification"><b>Ask the team</b><p>'+esc(item.verificationQuestion)+'</p></div></article>'
  ).join("")||'<div class="ai-review-empty">No material scrutiny findings were returned. This does not mean the data or programme is error-free.</div>';
  const actions=(review.actions||[]).map((item,index)=>
    '<article class="ai-owner-action"><div><b>'+esc(item.title)+'</b><p>'+esc(item.ownerRole)+' · '+esc(item.why)+'</p><div class="ai-citations">'+aiCitations(item.sourceIds)+'</div></div><button class="btn" onclick="createActionFromAI('+index+')">Create action</button></article>'
  ).join("")||'<p class="ai-review-empty">No follow-up actions were suggested.</p>';
  const questions=(review.openQuestions||[]).map(item=>'<li>'+esc(item)+'</li>').join("");
  const limitations=(review.limitations||[]).map(item=>'<li>'+esc(item)+'</li>').join("");
  const rejected=Number(audit.rejectedItemCount||0),invalid=Number(audit.invalidCitationCount||0);
  const sourceAudit='<div class="ai-audit-strip"><b>Source audit</b><span>'+esc(audit.citedSourceCount??0)+' / '+esc(audit.totalSourceCount??0)+' source IDs cited · '+esc(audit.citationCoveragePercent??0)+'% coverage</span><span>'+esc(audit.uncitedRegisterIds?.length??0)+' register rows and '+esc(audit.uncitedNoteIds?.length??0)+' notes not cited</span><span>'+rejected+' model item(s) excluded by source-ID checks'+(invalid?" ("+invalid+" invalid or mismatched citation(s)).":".")+'</span></div>';
  results.innerHTML=
    '<div class="ai-review-results-head"><b>AI scrutiny draft</b><span>'+esc(modelLabel)+' · '+esc(data.generatedAt||"")+'</span></div>'+
    '<div class="ai-review-metrics">'+metricCards+'</div>'+summary+
    '<div class="ai-review-section"><h4>Source-cited statements</h4>'+claims+'</div>'+
    '<div class="ai-review-section"><h4>Potential reporting risks to verify</h4>'+findings+'</div>'+
    '<div class="ai-review-section"><h4>Suggested follow-up actions</h4>'+actions+'</div>'+
    (questions?'<div class="ai-review-section"><h4>Open questions</h4><ul>'+questions+'</ul></div>':"")+
    (limitations?'<div class="ai-review-section"><h4>Model-stated limitations</h4><ul>'+limitations+'</ul></div>':"")+
    sourceAudit+
    '<p class="ai-review-method">'+esc(data.methodNote||"AI output is a draft. Check all statements against original sources.")+'</p>';
}
async function runAIReview(){
  if(aiReviewBusy)return;
  if(!$("aiPrivacyCheck")?.checked){
    toast("Confirm that the selected evidence is fictional or properly de-identified before sending it for review.");
    return;
  }
  const totals=total();
  const notes=fieldSynthesis().themes.flatMap(theme=>theme.notes).map(note=>({
    id:note.id,centre:note.centre,date:note.date,category:note.category,text:note.text
  }));
  const records=totals.rs.map(record=>({
    id:record.id,centre:record.centre,period:record.period,planned:record.planned,
    held:record.held,reach:record.reach,attendance:record.attendance,source:record.source
  }));
  if(!records.length&&!notes.length){
    aiReviewStatusText="There are no records or field notes in this reporting period to review.";
    renderAIReviewPanel();return;
  }
  if(records.length>150||notes.length>60){
    aiReviewStatusText="This review is limited to 150 register rows and 60 field notes. Select one month or a smaller batch.";
    renderAIReviewPanel();return;
  }
  aiReviewBusy=true;aiReviewState=null;
  aiReviewStatusText="Sending the selected, de-identified evidence to the live model…";
  renderAIReviewPanel();
  try{
    const response=await fetch("/api/ai-review",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({period,records,notes})
    });
    let data={};try{data=await response.json()}catch{}
    if(!response.ok)throw new Error(data.error||("AI review request failed ("+response.status+")."));
    if(!data.review||!data.sourceAudit||!data.metrics)throw new Error("The model response was incomplete. No records were changed; please retry.");
    aiReviewState=data;
    aiReviewStatusText="Review completed. Check each source citation and verification question before sharing.";
    aiReviewBusy=false;report();
    toast("AI evidence review completed. Human verification is still required.");
  }catch(error){
    aiReviewBusy=false;
    aiReviewStatusText=String(error?.message||"Live AI review is temporarily unavailable.");
    renderAIReviewPanel();
  }
}
function createActionFromAI(index){
  const action=aiReviewState?.review?.actions?.[index];
  if(!action)return;
  taskModal({action:action.title,owner:action.ownerRole||"Programme manager",source:(action.sourceIds||[]).slice(0,2).join(",")||"AI-REVIEW"});
}
function downloadAIReview(){
  if(!aiReviewState)return;
  download("impactbrief-ai-evidence-review.json",JSON.stringify(aiReviewState,null,2),"application/json");
  toast("AI review and source audit exported.");
}
function buildAIReportHtml(){
  if(!aiReviewState)return "";
  const review=aiReviewState.review||{},audit=aiReviewState.sourceAudit||{};
  const summary=review.draftSummary
    ? '<p>'+esc(review.draftSummary.text)+'</p><p class="mono">SOURCES: '+esc(review.draftSummary.sourceIds.join(", "))+'</p>'
    : "";
  const claims=(review.claims||[]).map(item=>
    '<div class="report-observation"><p>'+esc(item.text)+'</p><p class="mono">'+esc(item.kind.replace(/_/g," "))+' · SOURCES: '+esc(item.sourceIds.join(", "))+'</p></div>'
  ).join("");
  const findings=(review.findings||[]).map(item=>
    '<div class="report-observation"><b>'+esc(item.severity.toUpperCase())+' · '+esc(item.title)+'</b><p>'+esc(item.detail)+'</p><p class="mono">SOURCES: '+esc(item.sourceIds.join(", "))+'</p><p><b>Verify:</b> '+esc(item.verificationQuestion)+'</p></div>'
  ).join("");
  const actions=(review.actions||[]).map(item=>
    '<div class="report-observation"><b>'+esc(item.title)+'</b><p>'+esc(item.ownerRole)+' · '+esc(item.why)+'</p><p class="mono">SOURCES: '+esc(item.sourceIds.join(", "))+'</p></div>'
  ).join("");
  return '<div class="paper-section"><h3>07 / AI-assisted evidence scrutiny</h3><p><b>DRAFT ONLY — '+esc(aiReviewState.model||"AI model")+'</b>. This model review has not been independently verified. Check every citation against the original register or field note.</p>'+
    summary+(claims?'<h4>Source-cited statements</h4>'+claims:"")+
    (findings?'<h4>Potential risks to verify</h4>'+findings:"")+
    (actions?'<h4>Suggested follow-up</h4>'+actions:"")+
    '<p class="mono">SOURCE AUDIT: '+esc(audit.citedSourceCount??0)+'/'+esc(audit.totalSourceCount??0)+' sources cited; '+esc(audit.rejectedItemCount??0)+' items excluded by citation validation. No AI sign-off.</p></div>';
}

function report(){
  const t=total(),ss=signals().filter(signal=>signal.level!=="clear"),synthesis=fieldSynthesis();
  const visibleNoteIds=new Set(synthesis.themes.flatMap(theme=>theme.notes.map(note=>note.id)));
  const allThemeNotes=synthesis.themes.flatMap(theme=>theme.notes);
  const linkedNoteCount=allThemeNotes.filter(note=>note.registerRecords.length>0).length;
  const centreCount=new Set(allThemeNotes.map(note=>note.centre.trim().toLowerCase()).filter(Boolean)).size;
  const noteThemes=synthesis.themes.length?synthesis.themes.map(theme=>{
    const matched=theme.notes.filter(note=>note.registerRecords.length>0).length;
    const themeCentres=new Set(theme.notes.map(note=>note.centre.trim().toLowerCase()).filter(Boolean)).size;
    const notes=theme.notes.map(note=>{
      const register=note.registerRecords.length
        ? '<p class="mono">RELATED REGISTER: '+note.registerRecords.map(record=>esc(record.id)+' ('+record.held+'/'+record.planned+' sessions; '+record.attendance+'% attendance; '+esc(record.source)+')').join("; ")+'</p>'
        : '<p class="mono">NO MATCHING CENTRE-PERIOD REGISTER ROW</p>';
      const guidance=evidenceGuidance(note);
      const guidanceHtml='<div class="evidence-guidance"><div><b>What this supports</b><p>'+esc(guidance.supported)+'</p></div><div><b>Next verification step</b><p>'+esc(guidance.next)+'</p></div></div>';
      return '<div class="report-observation"><div class="evidence"><span>'+esc(note.centre)+' · '+esc(note.id)+' · '+esc(note.date)+'</span><b>'+esc(note.category)+'</b></div><p>'+esc(note.text)+'</p>'+register+guidanceHtml+'</div>';
    }).join("");
    return '<div class="report-theme"><h4>'+esc(theme.label)+' · '+theme.noteCount+' note'+(theme.noteCount===1?"":"s")+' · '+themeCentres+' centre'+(themeCentres===1?"":"s")+' · '+matched+'/'+theme.noteCount+' register-linked</h4>'+notes+'</div>';
  }).join(""):'<p>No field notes are available for this reporting period.</p>';
  const unmatchedNotes=allThemeNotes.filter(note=>note.registerRecords.length===0);
  const unmatchedSummary=unmatchedNotes.length
    ? '<p class="mono">UNMATCHED NOTE IDS: '+unmatchedNotes.map(note=>esc(note.id)).join(", ")+'</p>'
    : '<p class="mono">No unmatched field notes for this reporting period.</p>';
  const followUps=ss.length?'<ul>'+ss.map(signal=>'<li><b>'+esc(signal.title)+':</b> '+esc(signal.text)+' <span class="mono">['+esc(signal.source)+']</span></li>').join("")+'</ul>':'<p>No configured rule-based flags were triggered. This does not prove data completeness.</p>';
  const aiReportHtml=aiReviewState?buildAIReportHtml():"";
  $("paper").innerHTML=
    '<div class="paper-brand"><div><b>impactbrief / MONTHLY PROGRAMME UPDATE</b><br><small>COMMUNITY READING PROGRAMME</small></div><small style="text-align:right">SAMPLE REPORT · '+esc(period.toUpperCase())+'<br>GENERATED LOCALLY</small></div>'+
    '<div class="eyebrow">PROGRAMME UPDATE / 001</div><h2>Monthly update: what we know so far.</h2>'+
    '<p class="paper-lede">A working summary of the sample figures and field notes for your monthly check-in. Confirm anything unclear with the centre team before sharing. The figures are fictional.</p>'+
    '<div class="paper-stats"><div class="paper-stat"><b>'+t.reach+'</b><span>Centre-reported reach entries</span></div><div class="paper-stat"><b>'+t.held+' / '+t.planned+'</b><span>Sessions held / planned</span></div><div class="paper-stat"><b>'+Math.round(t.avg)+'%</b><span>Simple mean attendance</span></div></div>'+
    '<div class="paper-section"><h3>01 / Delivery and participation</h3><p>The register contains '+t.held+' completed sessions against '+t.planned+' planned sessions across '+t.rs.length+' centre records, a delivery rate of '+Math.round(t.delivery)+'%. It also contains '+t.reach+' centre-reported reach entries. These entries are not deduplicated and should not be described as unique participants.</p></div>'+
    '<div class="paper-section"><h3>02 / Themes in field notes</h3><p>'+esc(synthesis.noteCount)+' field note(s) are grouped by their recorded category and text keywords across '+centreCount+' centre(s). Exact centre-name and period matching linked '+linkedNoteCount+' of '+synthesis.noteCount+' note(s) to register records. Unmatched notes remain visible; they are not folded into register totals. This is an organising aid, not an AI judgement, verification or a measure of prevalence or impact.</p><div class="report-coverage"><b>Evidence-linkage check</b><span>'+linkedNoteCount+' / '+synthesis.noteCount+' notes linked · '+unmatchedNotes.length+' unmatched</span>'+unmatchedSummary+'</div>'+noteThemes+'</div>'+
    '<div class="paper-section"><h3>03 / What needs follow-up</h3>'+followUps+'</div>'+
    '<div class="paper-section"><h3>04 / Outcome evidence and limitations</h3><p>No matched baseline and follow-up assessment dataset is included in this demonstration. No learning gain, causal effect or programme impact estimate is calculated. Attendance and reach are implementation measures, not proof of improved reading ability.</p></div>'+
    '<div class="paper-section"><h3>05 / Evidence register</h3>'+t.rs.map(r=>'<div class="evidence"><span>'+esc(r.centre)+' · '+esc(r.id)+'</span><b class="mono">'+esc(r.source)+'</b></div>').join("")+state.notes.filter(n=>visibleNoteIds.has(n.id)).map(n=>'<div class="evidence"><span>'+esc(n.centre)+' · '+esc(n.id)+'</span><b class="mono">FIELD NOTE</b></div>').join("")+'</div>'+
    '<div class="paper-section"><h3>06 / What to do next</h3><p>Follow up with the centre teams on delivery constraints and missing assessments. Keep each source reference with any changes, then ask a programme lead to check this summary before sharing.</p></div>'+
    aiReportHtml+
    '<div class="footnote">IMPACTBRIEF · EVIDENCE BEFORE CLAIMS · FICTIONAL DEMONSTRATION DATA</div>';
  $("reviewStatus").textContent=reviewed?"LOCALLY REVIEWED":"NOT REVIEWED";
  $("reviewStatus").className="status "+(reviewed?"":"warn");
  renderAIReviewPanel();
}
function renderActions(){let open=state.tasks.filter(t=>!t.done).length,done=state.tasks.length-open;$("actionMetrics").innerHTML=[["Open actions",open],["Completed",done],["Total tracked",state.tasks.length],["Signals to review",signals().filter(s=>s.level!=="clear").length]].map(x=>'<div class="metric"><div class="metric-top">'+x[0]+'</div><div class="metric-value">'+x[1]+'</div><div class="metric-note">Current workspace</div></div>').join("");let f=$("taskFilter").value;let list=state.tasks.filter(t=>f==="all"||(f==="open"&&!t.done)||(f==="done"&&t.done));$("taskRows").innerHTML=list.map(t=>'<div class="action-row '+(t.done?"done":"")+'"><input type="checkbox" '+(t.done?"checked":"")+' onchange="toggleTask(&#39;'+t.id+'&#39;)"><div><div class="action-title">'+esc(t.title)+'</div><div class="action-detail">'+esc(t.owner)+' · Due '+esc(t.due)+' · '+esc(t.source)+'</div></div><span class="status '+(t.done?"":"warn")+'">'+(t.done?"DONE":"OPEN")+'</span></div>').join("")||'<div class="empty">No actions in this view.</div>';$("suggestions").innerHTML=signals().filter(s=>s.level!=="clear").map(s=>'<div class="signal"><div class="signal-icon">'+ico("warn")+'</div><div class="signal-copy"><b>'+esc(s.action)+'</b><p>'+esc(s.owner)+' · '+esc(s.source)+'</p><button class="btn" onclick="fromSignal(&#39;'+s.id+'&#39;)">Add action</button></div></div>').join("")||'<div class="empty">No open suggestions.</div>'}
function nextId(prefix,arr){return prefix+"-"+String(Math.max(0,...arr.map(x=>parseInt(x.id.split("-").pop(),10)||0))+1).padStart(3,"0")}
function modal(title,body){$("modalTitle").textContent=title;$("modalBody").innerHTML=body;$("modalBack").classList.add("open")}function closeModal(){$("modalBack").classList.remove("open")}
function recordModal(r){modal(r?"Edit centre record":"Add centre record",'<div class="field"><label>Centre name</label><input class="form" id="mCentre" value="'+esc(r?.centre||"")+'"></div><div class="formgrid"><div class="field"><label>Period</label><input class="form" id="mPeriod" value="'+esc(r?.period||"Nov 2026")+'"></div><div class="field"><label>Source reference</label><input class="form" id="mSource" value="'+esc(r?.source||"MANUAL")+'"></div><div class="field"><label>Sessions planned</label><input class="form" id="mPlanned" type="number" min="0" value="'+(r?.planned??18)+'"></div><div class="field"><label>Sessions held</label><input class="form" id="mHeld" type="number" min="0" value="'+(r?.held??16)+'"></div><div class="field"><label>Reach entries</label><input class="form" id="mReach" type="number" min="0" value="'+(r?.reach??50)+'"></div><div class="field"><label>Attendance %</label><input class="form" id="mAttend" type="number" min="0" max="100" value="'+(r?.attendance??75)+'"></div></div><div class="actions"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveRecord(&#39;'+(r?.id||"")+'&#39;)">Save record</button></div>')}
function saveRecord(id){let centre=$("mCentre").value.trim(),p=$("mPeriod").value.trim(),src=$("mSource").value.trim(),planned=+$("mPlanned").value,held=+$("mHeld").value,reach=+$("mReach").value,attendance=+$("mAttend").value;if(!centre||!p||!src||![planned,held,reach,attendance].every(Number.isFinite)||planned<0||held<0||held>planned||reach<0||attendance<0||attendance>100){toast("Check required fields and numeric ranges.");return}let dupe=state.records.some(x=>x.id!==id&&x.centre.toLowerCase()===centre.toLowerCase()&&x.period.toLowerCase()===p.toLowerCase());if(dupe&&!confirm("A centre-period record already exists. Add another row anyway?"))return;let v={id:id||nextId("REG",state.records),centre,period:p,source:src,planned,held,reach,attendance};if(id)state.records[state.records.findIndex(x=>x.id===id)]=v;else state.records.push(v);save();invalidate();closeModal();all();toast("Centre record saved.")}
function editRecord(id){let r=state.records.find(x=>x.id===id);if(r)recordModal(r)}function removeRecord(id){if(!confirm("Remove "+id+" from the local register?"))return;state.records=state.records.filter(r=>r.id!==id);save();invalidate();all();toast("Record removed.")}
function noteModal(n){modal(n?"Edit field note":"Add a field note",'<div class="field"><label>Centre</label><input id="mNoteCentre" class="form" value="'+esc(n?.centre||"Hadapsar Reading Club")+'"></div><div class="formgrid"><div class="field"><label>Category</label><select id="mNoteCat" class="form">'+["Programme delivery","Learning observation","Data quality","Safeguarding / concern"].map(c=>'<option '+(n?.category===c?"selected":"")+'>'+c+'</option>').join("")+'</select></div><div class="field"><label>Date</label><input id="mNoteDate" type="date" class="form" value="'+esc(n?.date||"2026-12-15")+'"></div></div><div class="field"><label>Observation</label><textarea id="mNoteText" class="form" rows="4">'+esc(n?.text||"")+'</textarea><small>Do not include names, phone numbers, addresses or participant case details.</small></div><div class="actions"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveNote(&#39;'+(n?.id||"")+'&#39;)">Save field note</button></div>')}
function saveNote(id){let centre=$("mNoteCentre").value.trim(),text=$("mNoteText").value.trim(),date=$("mNoteDate").value,category=$("mNoteCat").value;if(!centre||!text||!date){toast("Complete all required fields.");return}if(/\b\d{10}\b|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text)){toast("Possible phone or email detected. Remove it first.");return}let v={id:id||nextId("NOTE",state.notes),centre,text,date,category};if(id)state.notes[state.notes.findIndex(x=>x.id===id)]=v;else state.notes.unshift(v);save();invalidate();closeModal();all();toast("Field observation saved locally.")}
function editNote(id){let n=state.notes.find(x=>x.id===id);if(n)noteModal(n)}function removeNote(id){if(!confirm("Remove this field note?"))return;state.notes=state.notes.filter(n=>n.id!==id);save();invalidate();all();toast("Field note removed.")}
function taskModal(s){modal("Create follow-up action",'<div class="field"><label>Action</label><input id="mTask" class="form" value="'+esc(s?.action||"")+'" placeholder="What needs to happen next?"></div><div class="formgrid"><div class="field"><label>Owner</label><input id="mOwner" class="form" value="'+esc(s?.owner||"Programme manager")+'"></div><div class="field"><label>Due date</label><input id="mDue" type="date" class="form" value="2026-12-20"></div></div><div class="field"><label>Evidence reference</label><input id="mSource" class="form" value="'+esc(s?.source||"WORKSPACE")+'"></div><div class="actions"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveTask()">Create action</button></div>')}
function saveTask(){let title=$("mTask").value.trim(),owner=$("mOwner").value.trim(),due=$("mDue").value,source=$("mSource").value.trim();if(!title||!owner||!due){toast("Add an action, owner and due date.");return}state.tasks.unshift({id:nextId("ACT",state.tasks),title,owner,due,source:source||"WORKSPACE",done:false});save();closeModal();renderActions();toast("Action created.")}
function fromSignal(id){let s=signals().find(x=>x.id===id);if(s)taskModal(s)}function toggleTask(id){let t=state.tasks.find(x=>x.id===id);if(!t)return;t.done=!t.done;save();renderActions();toast(t.done?"Action completed.":"Action reopened.")}
function parseCSV(text){ return ImpactBriefCore.parseCSV(text); }
const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;
const IMPORT_REQUIRED_FIELDS = ["centre","planned","held","reach","attendance"];
const IMPORT_FIELD_LABELS = {
  centre:"Centre / site name",
  period:"Reporting period",
  planned:"Sessions planned",
  held:"Sessions held",
  reach:"Reach entries",
  attendance:"Attendance (%)",
  source:"Source reference (optional)"
};
function importSlug(value){
  return String(value||"").normalize("NFKD").replace(/[^A-Za-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,24).toUpperCase()||"SHEET";
}
function detectImportHeaderRow(rows){
  let bestIndex=0,bestScore=-1;
  const limit=Math.min(rows.length,30);
  for(let index=0;index<limit;index++){
    const row=Array.isArray(rows[index])?rows[index]:[];
    const mapping=ImpactBriefCore.suggestImportMapping(row);
    const requiredScore=IMPORT_REQUIRED_FIELDS.reduce((score,field)=>score+(mapping[field]>=0?1:0),0);
    const filled=row.filter(cell=>String(cell==null?"":cell).trim()!=="").length;
    const score=requiredScore*10+Math.min(filled,8);
    if(score>bestScore){bestScore=score;bestIndex=index;}
    if(requiredScore===IMPORT_REQUIRED_FIELDS.length)break;
  }
  return bestIndex;
}
function sheetRowsFromWorkbook(workbook,sheetName){
  if(!window.XLSX||!workbook||!workbook.Sheets[sheetName])throw new Error("The selected workbook sheet could not be read.");
  return window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName],{
    header:1,raw:false,defval:"",blankrows:true,dateNF:"mmm yyyy"
  });
}
function showImportSession(rows,details){
  if(!Array.isArray(rows)||rows.length<2)throw new Error("The selected sheet must contain a header row and at least one data row.");
  if(rows.length>5002)throw new Error("This sheet has more than 5,000 data rows. Split it into smaller imports.");
  const headerIndex=detectImportHeaderRow(rows);
  importSession={
    fileName:details.fileName||"spreadsheet",
    type:details.type||"CSV",
    sheetName:details.sheetName||"CSV",
    sheetNames:details.sheetNames||[],
    workbook:details.workbook||null,
    rows,
    headerIndex,
    mapping:ImpactBriefCore.suggestImportMapping(rows[headerIndex]||[]),
    fallbackPeriod:period
  };
  pending=[];
  $("preview").style.display="none";
  $("preview").innerHTML="";
  renderImportSetup();
}
function renderImportSetup(){
  if(!importSession)return;
  const headers=(importSession.rows[importSession.headerIndex]||[]).map((value,index)=>{
    const label=String(value==null?"":value).trim()||"(blank header)";
    return {index,label};
  });
  const sheetControl=importSession.sheetNames.length>1
    ? '<div class="field"><label for="importSheet">Worksheet</label><select class="form" id="importSheet" onchange="onImportSheetChange(this.value)">'+
      importSession.sheetNames.map(name=>'<option value="'+esc(name)+'" '+(name===importSession.sheetName?"selected":"")+'>'+esc(name)+'</option>').join("")+
      '</select></div>'
    : '<div class="field"><label>Source sheet</label><div class="import-static">'+esc(importSession.sheetName)+'</div></div>';
  const headerOptions=importSession.rows.slice(0,Math.min(importSession.rows.length,30)).map((row,index)=>{
    const sample=row.slice(0,4).map(value=>String(value==null?"":value).trim()).filter(Boolean).join(" · ").slice(0,70)||"Blank row";
    return '<option value="'+index+'" '+(index===importSession.headerIndex?"selected":"")+'>Row '+(index+1)+' — '+esc(sample)+'</option>';
  }).join("");
  const mappingFields=Object.keys(IMPORT_FIELD_LABELS).map(field=>{
    const selected=importSession.mapping[field];
    const options='<option value="-1">Not mapped</option>'+headers.map(header=>
      '<option value="'+header.index+'" '+(selected===header.index?"selected":"")+'>Column '+(header.index+1)+' — '+esc(header.label)+'</option>'
    ).join("");
    return '<div class="field mapping-field"><label for="map-'+field+'">'+IMPORT_FIELD_LABELS[field]+'</label><select class="form" id="map-'+field+'" onchange="onImportMappingChange(\''+field+'\',this.value)">'+options+'</select></div>';
  }).join("");
  $("importSetup").style.display="block";
  $("importSetup").innerHTML=
    '<div class="import-setup-head"><div><b>Review spreadsheet structure</b><p>'+esc(importSession.fileName)+' · '+esc(importSession.type)+' · processed in this browser</p></div><button class="btn" onclick="cancelImport()">Cancel</button></div>'+
    '<div class="formgrid import-meta">'+sheetControl+
    '<div class="field"><label for="importHeaderRow">Header row</label><select class="form" id="importHeaderRow" onchange="onImportHeaderChange(this.value)">'+headerOptions+'</select></div>'+
    '<div class="field"><label for="importDefaultPeriod">Default period for blank cells</label><input class="form" id="importDefaultPeriod" value="'+esc(importSession.fallbackPeriod)+'" placeholder="e.g. Nov 2026"></div></div>'+
    '<div class="mapping-heading"><b>Match columns to programme fields</b><span>We suggest matches; check them before preview.</span></div>'+
    '<div class="formgrid mapping-grid">'+mappingFields+'</div>'+
    '<div class="import-help">Required: centre, sessions planned, sessions held, reach entries and attendance. Reporting period and source reference can be mapped or safely defaulted. Dates formatted as month/year are normalised; percentage values such as 85% or 0.85 are converted to 85.</div>'+
    '<div class="actions" style="margin-top:12px"><button class="btn primary" onclick="previewImportRows()">Preview validated rows →</button></div>';
}
function onImportSheetChange(sheetName){
  if(!importSession||!importSession.workbook)return;
  try{
    const rows=sheetRowsFromWorkbook(importSession.workbook,sheetName);
    importSession.sheetName=sheetName;
    importSession.rows=rows;
    importSession.headerIndex=detectImportHeaderRow(rows);
    importSession.mapping=ImpactBriefCore.suggestImportMapping(rows[importSession.headerIndex]||[]);
    renderImportSetup();
  }catch(error){toast("Worksheet error: "+error.message)}
}
function onImportHeaderChange(value){
  if(!importSession)return;
  const index=Number(value);
  if(!Number.isInteger(index)||index<0||index>=importSession.rows.length)return;
  importSession.headerIndex=index;
  importSession.mapping=ImpactBriefCore.suggestImportMapping(importSession.rows[index]||[]);
  renderImportSetup();
}
function onImportMappingChange(field,value){
  if(!importSession)return;
  const index=Number(value);
  importSession.mapping[field]=Number.isInteger(index)?index:-1;
}
function previewImportRows(){
  if(!importSession)return;
  const fallbackPeriod=$("importDefaultPeriod").value.trim();
  const result=ImpactBriefCore.prepareImportRows(
    importSession.rows,
    importSession.mapping,
    {
      headerIndex:importSession.headerIndex,
      fallbackPeriod,
      sourcePrefix:importSlug(importSession.fileName)+"-"+importSlug(importSession.sheetName),
      existingRecords:state.records
    }
  );
  if(!result.ok){toast(result.error);return}
  pending=result.accepted;
  $("preview").style.display="block";
  const issueList=result.issues.length
    ? '<details class="import-issues" open><summary>'+result.issues.length+' row(s) need correction or were skipped</summary><ul>'+result.issues.slice(0,30).map(issue=>"<li>"+esc(issue)+"</li>").join("")+"</ul>"+
      (result.issues.length>30?'<p class="panel-sub">Showing the first 30 issues. Correct the source workbook and import again to inspect the rest.</p>':"")+
      "</details>"
    : '<p class="panel-sub">Every populated data row passed the current checks. No duplicate centre-period pairs were found.</p>';
  const tableRows=pending.slice(0,100).map(record=>"<tr><td>"+esc(record.centre)+"</td><td>"+esc(record.period)+"</td><td>"+record.planned+"</td><td>"+record.held+"</td><td>"+record.reach+"</td><td>"+record.attendance+"%</td><td>"+esc(record.source)+"</td></tr>").join("");
  const more=pending.length>100?'<p class="panel-sub">Showing the first 100 of '+pending.length+' accepted rows. All accepted rows will be imported after confirmation.</p>':"";
  $("preview").innerHTML=
    '<div class="import-result-summary"><div><b>'+pending.length+' row(s) ready to import</b><span>'+result.issues.length+' excluded · '+result.blankRows+' blank row(s) ignored</span></div><span class="status '+(pending.length?"":"warn")+'">'+(pending.length?"READY TO REVIEW":"NO VALID ROWS")+'</span></div>'+
    issueList+
    '<div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Centre</th><th>Period</th><th>Plan</th><th>Held</th><th>Reach</th><th>Attendance</th><th>Source</th></tr></thead><tbody>'+tableRows+'</tbody></table></div>'+more+
    '<div class="actions" style="margin-top:10px"><button class="btn" onclick="cancelImport()">Cancel import</button><button class="btn primary" onclick="confirmImport()" '+(pending.length?"":"disabled")+'>Import '+pending.length+' valid row(s)</button></div>';
}
function handleImportFile(file){
  if(!file)return;
  if(file.size>IMPORT_MAX_FILE_BYTES){toast("File is larger than 5 MB. Split the workbook into smaller files before importing.");return}
  const name=String(file.name||"").toLowerCase();
  if(name.endsWith(".csv")||file.type==="text/csv"){
    const reader=new FileReader();
    reader.onerror=()=>toast("The CSV file could not be read.");
    reader.onload=()=>{
      try{
        const rows=parseCSV(String(reader.result||""));
        showImportSession(rows,{fileName:file.name||"upload.csv",type:"CSV",sheetName:"CSV"});
      }catch(error){importSession=null;$("importSetup").style.display="none";toast("CSV error: "+error.message)}
    };
    reader.readAsText(file);
    return;
  }
  if(!/\.(xlsx|xls|xlsm|xlsb)$/i.test(name)){
    toast("Choose a CSV or Excel workbook (.xlsx, .xls, .xlsm or .xlsb).");
    return;
  }
  if(!window.XLSX||typeof window.XLSX.read!=="function"){
    toast("Excel support could not load. CSV import is still available; check your connection and reload for Excel support.");
    return;
  }
  const reader=new FileReader();
  reader.onerror=()=>toast("The Excel workbook could not be read.");
  reader.onload=()=>{
    try{
      const workbook=window.XLSX.read(reader.result,{type:"array",cellDates:true,cellText:true});
      const sheetNames=Array.isArray(workbook.SheetNames)?workbook.SheetNames:[];
      if(!sheetNames.length)throw new Error("No worksheets were found in this workbook.");
      const sheetName=sheetNames[0];
      const rows=sheetRowsFromWorkbook(workbook,sheetName);
      showImportSession(rows,{fileName:file.name||"workbook.xlsx",type:"Excel",sheetName,sheetNames,workbook});
    }catch(error){importSession=null;$("importSetup").style.display="none";toast("Excel import error: "+error.message)}
  };
  reader.readAsArrayBuffer(file);
}
function readCSV(file){handleImportFile(file)}
function confirmImport(){
  if(!pending.length)return;
  const valid=ImpactBriefCore.prepareImportRows(
    importSession.rows,importSession.mapping,
    {headerIndex:importSession.headerIndex,fallbackPeriod:$("importDefaultPeriod").value.trim(),sourcePrefix:importSlug(importSession.fileName)+"-"+importSlug(importSession.sheetName),existingRecords:state.records}
  );
  if(!valid.ok){toast(valid.error);return}
  valid.accepted.forEach(record=>state.records.push({...record,id:nextId("REG",state.records)}));
  const count=valid.accepted.length;
  if(!save())return;
  pending=[];importSession=null;
  $("preview").style.display="none";$("preview").innerHTML="";
  $("importSetup").style.display="none";$("importSetup").innerHTML="";
  $("csv").value="";
  invalidate();all();toast(count+" records imported. Select the matching month above to review linked field notes.");
}
function cancelImport(){
  pending=[];importSession=null;
  $("preview").style.display="none";$("preview").innerHTML="";
  $("importSetup").style.display="none";$("importSetup").innerHTML="";
  $("csv").value="";
}

function download(name,data,type){let blob=new Blob([data],{type:type||"text/plain"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),900)}
function sampleCSV(){download("impactbrief-sample.csv","centre,period,sessions_planned,sessions_held,reach_entries,attendance,source\nDemo Centre,Nov 2026,10,9,30,78,SAMPLE-01","text/csv")}
function sampleXLSX(){
  if(!window.XLSX||!window.XLSX.utils){toast("Excel support is not available. Reload with an internet connection and try again.");return}
  const workbook=window.XLSX.utils.book_new();
  const guide=window.XLSX.utils.aoa_to_sheet([
    ["IMPACTBRIEF — SAMPLE WORKBOOK"],
    ["All figures and centre names in this workbook are fictional."],
    ["Choose the Monthly Register worksheet when importing programme records."],
    ["The register headers are on row 2 to demonstrate header-row detection."],
    ["Attendance examples include both a percentage string and a decimal ratio."],
    ["After import, select December 2026 in the top reporting-period filter."],
    ["Three December field notes are already in the fictional workspace: two match these centre names; one is deliberately unmatched."],
    ["All names and figures are fictional. No personal or participant-level information is included."]
  ]);
  const register=window.XLSX.utils.aoa_to_sheet([
    ["COMMUNITY READING PROGRAMME — MONTHLY REGISTER"],
    ["Centre Name","Reporting Month","Planned Sessions","Sessions Delivered","Reach Entries","Attendance %","Source Reference"],
    ["Aundh Community Reading Hub","December 2026",12,11,38,"86%","SAMPLE-AUNDH-DEC"],
    ["Pashan Reading Group","2026-12-01",10,9,31,0.8,"SAMPLE-PASHAN-DEC"]
  ]);
  window.XLSX.utils.book_append_sheet(workbook,guide,"Read Me");
  window.XLSX.utils.book_append_sheet(workbook,register,"Monthly Register");
  const bytes=window.XLSX.write(workbook,{bookType:"xlsx",type:"array"});
  download("impactbrief-sample-workbook.xlsx",bytes,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  toast("Fictional Excel sample workbook downloaded.");
}
function downloadReport(){report();download("impactbrief-report.html",'<!doctype html><meta charset="utf-8"><body style="font:14px Arial;max-width:850px;margin:32px auto;padding:20px">'+$("paper").innerHTML+"</body>","text/html");toast("Report downloaded.")}
function downloadAIDraftPrompt(){
  const totals=total();
  const synthesis=fieldSynthesis();
  const notes=synthesis.themes.flatMap(theme=>theme.notes).map(note=>{
    const guidance=evidenceGuidance(note);
    return {
      note_id:note.id,
      centre:note.centre,
      date:note.date,
      category:note.category,
      observation:note.text,
      linked_register_records:note.registerRecords.map(record=>({
        record_id:record.id,
        period:record.period,
        source_reference:record.source
      })),
      evidence_boundary:guidance.supported,
      next_verification_step:guidance.next
    };
  });
  const evidence={
    reporting_period:period,
    register_summary:{
      register_record_count:totals.rs.length,
      sessions_planned:totals.planned,
      sessions_held:totals.held,
      delivery_rate_percent:Number(totals.delivery.toFixed(1)),
      reach_entries_centre_reported_not_deduplicated:totals.reach,
      mean_attendance_percent_simple_centre_mean:Number(totals.avg.toFixed(1))
    },
    register_records:totals.rs.map(record=>({
      record_id:record.id,
      centre:record.centre,
      period:record.period,
      sessions_planned:record.planned,
      sessions_held:record.held,
      reach_entries:record.reach,
      attendance_percent:record.attendance,
      source_reference:record.source
    })),
    field_notes:notes,
    unmatched_note_ids:notes.filter(note=>note.linked_register_records.length===0).map(note=>note.note_id),
    rule_based_review_flags:signals().filter(signal=>signal.level!=="clear").map(signal=>({
      flag_id:signal.id,title:signal.title,description:signal.text,source_id:signal.source,review_action:signal.action
    }))
  };
  const instructions=[
    "IMPACTBRIEF - EVIDENCE-ONLY AI DRAFTING HANDOFF",
    "This file was created locally by ImpactBrief. The app did not contact an AI service or upload this data.",
    "Privacy gate: use only fictional or appropriately de-identified programme data in any external AI tool. Do not paste names, contact details, health details or identifiable participant stories.",
    "",
    "ROLE",
    "Act as a cautious monitoring-and-evaluation report writing assistant. You are a drafting aid, not an auditor, verifier or evaluator.",
    "",
    "NON-NEGOTIABLE EVIDENCE RULES",
    "1. Use only facts explicitly present in the JSON evidence below. Do not invent a number, source, event, participant outcome or explanation.",
    "2. Attach one or more supplied source IDs to every factual statement: [REG-...] for register rows and [NOTE-...] for field notes.",
    "3. Keep register facts separate from field-reported observations. A centre-name and period match provides context; it does not independently verify the note.",
    "4. Keep unmatched notes visible as unresolved evidence gaps. Do not include their values in register totals or infer a match.",
    "5. Describe reach only as centre-reported entries, not unique people. Describe attendance as a simple mean of centre percentages, not participant-weighted.",
    "6. Do not claim reading gains, programme impact, attribution or causality. No paired baseline/follow-up outcome dataset is supplied.",
    "7. For missing or conflicting evidence, write 'not established in the supplied data' and propose a verification question.",
    "8. Label any interpretation as a question or hypothesis, never as a verified finding.",
    "",
    "OUTPUT",
    "Draft a concise monthly programme update with: (a) confirmed register figures, (b) field observations with source IDs, (c) unmatched or incomplete evidence, (d) next verification steps, and (e) a short limitations note. Include a source ID beside every claim. End with a checklist for a human programme manager to verify before sharing.",
    "",
    "EVIDENCE JSON",
    JSON.stringify(evidence,null,2)
  ];
  download("impactbrief-evidence-only-ai-draft-prompt.txt",instructions.join("\n"),"text/plain;charset=utf-8");
  toast("Evidence-only prompt downloaded locally. No AI service was contacted.");
}

function exportWorkspace(){ download("impactbrief-backup.json", JSON.stringify({ version: 5, state }, null, 2), "application/json"); }
function resetDemo(){
  if (!confirm("Reset this browser to the original fictional demo?")) return;
  state = Object.assign(copy(seed), { version: 5, review: null });
  reviewed = false;
  save(); all(); toast("Fictional demo restored.");
}
function signOff(){
  const reviewer = $("reviewer").value.trim(), date = $("reviewDate").value;
  if (!reviewer || reviewer.length > 120 || !ImpactBriefCore.isValidDate(date) || !$("reviewCheck").checked) {
    toast("Enter a reviewer, a valid date and confirm the review checklist."); return;
  }
  state.review = { reviewer, date };
  reviewed = true;
  if (!save()) { state.review = null; reviewed = false; return; }
  $("reviewStatus").textContent = "LOCALLY REVIEWED";
  $("reviewStatus").className = "status";
  $("reviewMsg").textContent = "Local self-attestation by " + reviewer + " on " + date + ". Not independent verification.";
  report(); toast("Local review recorded in this browser.");
}
function openCmd(){$("commandBack").classList.add("open");$("commandInput").value="";cmdRender();$("commandInput").focus()}function closeCmd(){$("commandBack").classList.remove("open")}
const pages=[["Overview","overview"],["Trends","trends"],["Review points","signals"],["Centre records","data"],["Field notes","journal"],["Reports","reports"],["Actions","actions"],["Team & access","team"],["How it works","workflow"],["Trust & methodology","method"]];
function cmdRender(){let q=$("commandInput").value.toLowerCase();$("commandList").innerHTML=pages.filter(x=>x[0].toLowerCase().includes(q)).map(x=>'<button onclick="go(&#39;'+x[1]+'&#39;);closeCmd()">↗ &nbsp; '+x[0]+'</button>').join("")||'<p style="font-size:10px;color:#888;padding:8px">No matching page.</p>'}
$("searchOpen").onclick=openCmd;$("commandInput").oninput=cmdRender;$("commandBack").onclick=e=>{if(e.target===$("commandBack"))closeCmd()};document.addEventListener("keydown",e=>{if(e.key==="/"&&!["INPUT","TEXTAREA"].includes(document.activeElement.tagName)){e.preventDefault();openCmd()}if(e.key==="Escape"){closeCmd();closeModal()}});
$("period").onchange=e=>{period=e.target.value==="All periods"?"All periods":e.target.value;aiReviewState=null;aiReviewStatusText="Reporting period changed. Run the live review again for this selection.";overview();renderTrends();renderSignals();report()};
$("recordSearch").oninput=renderData;$("taskFilter").onchange=renderActions;$("csv").onchange=e=>{if(e.target.files[0])handleImportFile(e.target.files[0])};
$("restore").onchange=e=>{let f=e.target.files[0];if(!f)return;let rd=new FileReader();rd.onload=()=>{try{let x=JSON.parse(rd.result),s=x.state||x;if(!Array.isArray(s.records)||!Array.isArray(s.notes)||!Array.isArray(s.tasks))throw Error("Backup structure not recognised.");state=s;save();invalidate();all();toast("Workspace restored.")}catch(err){toast("Restore failed: "+err.message)}e.target.value=""};rd.readAsText(f)};
$("drop").ondragover=e=>{e.preventDefault();$("drop").classList.add("drag")};$("drop").ondragleave=()=> $("drop").classList.remove("drag");$("drop").ondrop=e=>{e.preventDefault();$("drop").classList.remove("drag");const file=e.dataTransfer.files[0];if(file)handleImportFile(file);else toast("Choose a CSV or Excel workbook.")};
function invalidate(){
  aiReviewState = null;
  aiReviewStatusText = "Workspace changed. Run the live review again against the updated evidence.";
  reviewed = false;
  state.review = null;
  $("reviewMsg").textContent = "Workspace changed. Review the refreshed brief again.";
  save();
}
function all(){refreshPeriodOptions();overview();renderTrends();renderSignals();renderData();renderJournal();report();renderActions();applyRoleRestrictions()}

function restoreBackup(file){
  const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
  if (!file) return;
  if (file.size > MAX_BACKUP_BYTES) { toast("Backup is larger than 5 MB and was not restored."); return; }
  const reader = new FileReader();
  reader.onerror = () => toast("Backup file could not be read.");
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      const checked = ImpactBriefCore.validateWorkspace(parsed && parsed.state ? parsed.state : parsed);
      if (!checked.ok) throw new Error(checked.errors.slice(0,3).join(" "));
      state = checked.workspace;
      reviewed = Boolean(state.review);
      if (!save()) return;
      all();
      $("reviewMsg").textContent = state.review
        ? "Local self-attestation by " + state.review.reviewer + " on " + state.review.date + ". Not independent verification."
        : "";
      toast("Validated backup restored.");
    } catch (error) { toast("Backup rejected: " + error.message); }
    finally { $("restore").value = ""; }
  };
  reader.readAsText(file);
}
$("restore").onchange = event => restoreBackup(event.target.files[0]);
if (state.review) {
  reviewed = true;
  $("reviewMsg").textContent = "Local self-attestation by " + state.review.reviewer + " on " + state.review.date + ". Not independent verification.";
}
const today = new Date();
$("reviewDate").value = [today.getFullYear(), String(today.getMonth()+1).padStart(2,"0"), String(today.getDate()).padStart(2,"0")].join("-");

all();
if (typeof fetch === "function") bootCollaboration();
