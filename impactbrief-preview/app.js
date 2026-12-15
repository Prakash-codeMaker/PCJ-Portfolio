
const $=id=>document.getElementById(id),copy=x=>JSON.parse(JSON.stringify(x));
const seed={records:[
{id:"REG-001",centre:"Hadapsar Reading Club",period:"Nov 2026",planned:20,held:18,reach:72,attendance:81,source:"CSV-READ-01"},
{id:"REG-002",centre:"Katraj Learning Circle",period:"Nov 2026",planned:18,held:16,reach:64,attendance:76,source:"CSV-READ-02"},
{id:"REG-003",centre:"Warje Community Library",period:"Nov 2026",planned:16,held:14,reach:58,attendance:79,source:"CSV-READ-03"}],
notes:[
{id:"NOTE-001",centre:"Hadapsar Reading Club",category:"Programme delivery",date:"2026-11-22",text:"Two sessions were cancelled because the community room was unavailable. The team is checking an alternate space."},
{id:"NOTE-002",centre:"Katraj Learning Circle",category:"Data quality",date:"2026-11-26",text:"Follow-up reading assessments are missing for part of the cohort. Do not infer learning improvement until records are reconciled."}],
tasks:[
{id:"ACT-001",title:"Confirm whether missed Hadapsar sessions were rescheduled",owner:"Programme manager",due:"2026-12-18",done:false,source:"NOTE-001"},
{id:"ACT-002",title:"Reconcile missing follow-up assessment records",owner:"Learning lead",due:"2026-12-20",done:false,source:"NOTE-002"},
{id:"ACT-003",title:"Agree a weekly source-reference format with centre teams",owner:"Centre coordinators",due:"2026-12-22",done:true,source:"DATA-QUALITY"}]};
let state=load(),reviewed=false,pending=[],period="Nov 2026";
function load(){try{let s=JSON.parse(localStorage.getItem("impactbrief_v4"));if(s&&Array.isArray(s.records)&&Array.isArray(s.notes)&&Array.isArray(s.tasks))return s}catch(e){}return copy(seed)}
function save(){localStorage.setItem("impactbrief_v4",JSON.stringify(state))}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");clearTimeout(window.tt);window.tt=setTimeout(()=>$("toast").classList.remove("show"),2400)}
const icons={warn:'<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v4m0 3h.01"/>',check:'<path d="m5 12 4 4L19 6"/>',file:'<path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/>',db:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>'};
function ico(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(icons[k]||icons.file)+'</svg>'}
function go(page){document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));$("page-"+page).classList.add("active");document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===page));$("crumb").textContent=page.toUpperCase();if(page==="signals")renderSignals();if(page==="data")renderData();if(page==="journal")renderJournal();if(page==="reports")renderReport();if(page==="actions")renderActions();window.scrollTo({top:0,behavior:"smooth"})}
document.querySelectorAll(".nav button").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));
function total(){let rs=state.records.filter(r=>period==="All periods"||r.period===period),planned=rs.reduce((a,r)=>a+r.planned,0),held=rs.reduce((a,r)=>a+r.held,0),reach=rs.reduce((a,r)=>a+r.reach,0);return{rs,planned,held,reach,avg:rs.length?rs.reduce((a,r)=>a+r.attendance,0)/rs.length:0,delivery:planned?held/planned*100:0}}
function signals(){let o=[];let n=state.notes.find(x=>/missing|incomplete|not recorded/i.test(x.text));if(n)o.push({id:"SIG-01",level:"attention",type:"DATA COMPLETENESS",title:"Outcome evidence is incomplete",text:"Some follow-up assessments are missing. Learning improvement cannot be estimated until records are matched.",why:"A field note explicitly mentions incomplete follow-up assessments.",source:n.id,action:"Reconcile baseline and follow-up assessments",owner:"Learning lead"});let d=state.notes.find(x=>/cancelled|unavailable|disruption/i.test(x.text));if(d)o.push({id:"SIG-02",level:"watch",type:"DELIVERY CONTINUITY",title:"A delivery disruption needs closure",text:"A field update mentions cancelled sessions or an unavailable venue. Confirm whether activities were rescheduled.",why:"A field note describes a delivery constraint.",source:d.id,action:"Confirm rescheduled sessions with the centre",owner:"Programme manager"});if(total().rs.some(r=>r.attendance<70))o.push({id:"SIG-03",level:"watch",type:"PARTICIPATION",title:"Attendance below review threshold",text:"At least one centre reports attendance below 70%. Explore timing, access and register completeness before drawing conclusions.",why:"A centre-level attendance value is below the demo 70% review threshold.",source:"PROGRAMME-REGISTER",action:"Review attendance pattern with the centre",owner:"Centre coordinator"});let seen={},dupe=false;state.records.forEach(r=>{let k=r.centre+"|"+r.period;if(seen[k])dupe=true;seen[k]=1});if(dupe)o.push({id:"SIG-04",level:"attention",type:"DATA INTEGRITY",title:"Duplicate centre-period records detected",text:"Multiple rows represent the same centre and reporting period. Reconcile them before aggregation.",why:"Repeated centre-period combinations exist in the programme register.",source:"PROGRAMME-REGISTER",action:"Reconcile duplicate register rows",owner:"Data coordinator"});if(!o.length)o.push({id:"SIG-00",level:"clear",type:"DATA QUALITY",title:"No open rule-based flags",text:"No configured check was triggered. This does not prove data completeness or programme effectiveness.",why:"No configured rule was triggered.",source:"WORKSPACE",action:"Schedule a periodic data review",owner:"Programme manager"});return o}
function kpis(){let t=total();$("metrics").innerHTML=[["Reach entries",t.reach,"Centre-reported, not deduplicated","users"],["Sessions delivered",t.held+"/"+t.planned,"Completed / planned","check"],["Mean attendance",Math.round(t.avg)+"%","Simple average per centre","clock"],["Reporting centres",t.rs.length,"Records in selected period","db"]].map(x=>'<div class="metric"><div class="metric-top">'+x[0]+'<span class="metric-icon">'+ico(x[3])+'</span></div><div class="metric-value">'+x[1]+'</div><div class="metric-note">'+x[2]+'</div></div>').join("")}
function overview(){let t=total();kpis();$("delivery").innerHTML=t.rs.map(r=>'<div class="barrow"><div class="barlabel">'+esc(r.centre.split(" ")[0])+'<small>'+esc(r.centre)+'</small></div><div class="track"><div class="fill" style="width:'+(r.planned?100*r.held/r.planned:0)+'%"></div></div><div class="barvalue"><b>'+r.held+'</b> / '+r.planned+'</div></div>').join("")||'<div class="empty">No records in this period.</div>';
let ss=signals();$("signalCount").textContent=ss.filter(s=>s.level!=="clear").length;$("signalPreview").innerHTML=ss.slice(0,2).map(s=>'<div class="signal"><div class="signal-icon '+(s.level==="attention"?"red":s.level==="clear"?"green":"")+'">'+ico(s.level==="attention"?"warn":s.level==="clear"?"check":"clock")+'</div><div class="signal-copy"><b>'+esc(s.title)+'</b><p>'+esc(s.text)+'</p><div class="signal-meta">'+esc(s.type)+' · '+esc(s.source)+'</div></div></div>').join("");
$("portfolio").innerHTML=t.rs.map(r=>'<tr><td class="primary-text">'+esc(r.centre)+'<div class="mono">'+r.id+'</div></td><td>'+r.held+' / '+r.planned+'</td><td>'+r.reach+'</td><td>'+r.attendance+'%</td><td><span class="status '+(r.attendance<70?"warn":"")+'">'+(r.attendance<70?"REVIEW":"RECORDED")+'</span></td></tr>').join("");
$("latestNotes").innerHTML=state.notes.slice(0,2).map(n=>'<div class="signal"><div class="signal-icon green">'+ico("file")+'</div><div class="signal-copy"><b>'+esc(n.centre)+'</b><p>'+esc(n.text)+'</p><div class="signal-meta">'+n.id+' · '+n.date+'</div></div></div>').join("")||'<div class="empty">No field notes yet.</div>';
$("pipeline").innerHTML=[["db","Capture","Registers + field notes"],["check","Validate","Quality checks"],["clock","Interpret","Signals + questions"],["file","Communicate","Evidence-led brief"],["check","Follow through","Owned actions"]].map(x=>'<div class="step"><div class="step-icon">'+ico(x[0])+'</div><b>'+x[1]+'</b><small>'+x[2]+'</small></div>').join("")}
function renderSignals(){$("insightGrid").innerHTML=signals().map(s=>'<article class="insight"><div class="insight-head"><div class="insight-icon">'+ico(s.level==="attention"?"warn":s.level==="clear"?"check":"clock")+'</div><div><div class="eyebrow">'+esc(s.type)+' · '+s.id+'</div><h3>'+esc(s.title)+'</h3></div><span class="status '+(s.level==="attention"?"red":s.level==="watch"?"warn":"")+'" style="margin-left:auto">'+s.level.toUpperCase()+'</span></div><p>'+esc(s.text)+'</p><div class="why"><b>Why this appeared</b><br>'+esc(s.why)+'<br><span class="mono">SOURCE: '+esc(s.source)+'</span></div><div class="insight-foot"><span class="signal-meta">RULE-BASED · NOT AI</span><button class="btn" onclick="fromSignal(&#39;'+s.id+'&#39;)">Create follow-up ↗</button></div></article>').join("")}
function renderData(){let q=($("recordSearch").value||"").toLowerCase();$("recordRows").innerHTML=state.records.filter(r=>(r.centre+" "+r.source+" "+r.id).toLowerCase().includes(q)).map(r=>'<tr><td class="primary-text">'+esc(r.centre)+'<div class="mono">'+r.id+'</div></td><td>'+esc(r.period)+'</td><td>'+r.planned+'</td><td>'+r.held+'</td><td>'+r.reach+'</td><td>'+r.attendance+'%</td><td class="mono">'+esc(r.source)+'</td><td><button class="btn" onclick="editRecord(&#39;'+r.id+'&#39;)">Edit</button> <button class="btn" onclick="removeRecord(&#39;'+r.id+'&#39;)">×</button></td></tr>').join("")||'<tr><td colspan="8">No matching records.</td></tr>';let seen={},dup=0;state.records.forEach(r=>{let k=r.centre+"|"+r.period;seen[k]=(seen[k]||0)+1});dup=Object.values(seen).filter(x=>x>1).length;let missing=state.records.filter(r=>!r.period||!r.source).length,coverage=state.records.length?Math.round(100*(state.records.length-missing)/state.records.length):0;$("healthStatus").textContent=dup?"REVIEW REQUIRED":"RULE CHECKS";$("healthStatus").className="status "+(dup?"warn":"");$("health").innerHTML='<div class="metric-value" style="font-size:25px">'+coverage+'%</div><div class="panel-sub">Source and period fields present</div><div class="track" style="margin:10px 0"><div class="fill" style="width:'+coverage+'%"></div></div><div class="evidence"><span>Records in register</span><b>'+state.records.length+'</b></div><div class="evidence"><span>Missing source / period</span><b>'+missing+'</b></div><div class="evidence"><span>Duplicate centre-period groups</span><b>'+dup+'</b></div><div class="evidence"><span>Matched assessment pairs</span><b>Not supplied</b></div><p class="panel-sub" style="line-height:1.7">Rule checks are not independent verification.</p>'}
function renderJournal(){$("noteCount").textContent=state.notes.length+" ENTRIES";$("journal").innerHTML=state.notes.map(n=>{let d=new Date(n.date+"T00:00:00");return '<div class="entry"><div class="date">'+d.toLocaleString("en",{month:"short"}).toUpperCase()+'<b>'+d.getDate()+'</b>'+d.getFullYear()+'</div><div class="entry-body"><b>'+esc(n.centre)+'</b><p>'+esc(n.text)+'</p><div class="entry-foot"><span class="chip">'+esc(n.category)+'</span><span class="mono">'+n.id+'</span><button class="btn" onclick="editNote(&#39;'+n.id+'&#39;)">Edit</button><button class="btn" onclick="removeNote(&#39;'+n.id+'&#39;)">Remove</button></div></div></div>'}).join("")||'<div class="empty">No field notes yet.</div>'}
function report(){let t=total(),ss=signals();$("paper").innerHTML='<div class="paper-brand"><div><b>impactbrief / PROGRAMME INTELLIGENCE</b><br><small>AFTER-SCHOOL READING PROGRAMME</small></div><small style="text-align:right">DEMO REPORT · '+period.toUpperCase()+'<br>GENERATED LOCALLY</small></div><div class="eyebrow">PROGRAMME UPDATE / 001</div><h2>What the current records tell us.</h2><p class="paper-lede">A concise view of recorded delivery and reach, with operational context and gaps that need verification. All records in this preview are fictional.</p><div class="paper-stats"><div class="paper-stat"><b>'+t.reach+'</b><span>Centre-reported reach entries</span></div><div class="paper-stat"><b>'+t.held+' / '+t.planned+'</b><span>Sessions held / planned</span></div><div class="paper-stat"><b>'+Math.round(t.avg)+'%</b><span>Simple mean attendance</span></div></div><div class="paper-section"><h3>01 / Delivery and participation</h3><p>The register contains '+t.held+' completed sessions against '+t.planned+' planned sessions across '+t.rs.length+' centre records, a delivery rate of '+Math.round(t.delivery)+'%. It also contains '+t.reach+' centre-reported reach entries. These entries are not deduplicated and should not be described as unique participants.</p></div><div class="paper-section"><h3>02 / What needs follow-up</h3><ul>'+ss.filter(s=>s.level!=="clear").map(s=>'<li><b>'+esc(s.title)+':</b> '+esc(s.text)+' <span class="mono">['+esc(s.source)+']</span></li>').join("")+'</ul></div><div class="paper-section"><h3>03 / Outcome evidence and limitations</h3><p>No matched baseline and follow-up assessment dataset is included in this demonstration. No learning gain, causal effect or programme impact estimate is calculated. Attendance and reach are implementation measures, not proof of improved reading ability.</p></div><div class="paper-section"><h3>04 / Evidence register</h3>'+t.rs.map(r=>'<div class="evidence"><span>'+esc(r.centre)+' · '+r.id+'</span><b class="mono">'+esc(r.source)+'</b></div>').join("")+state.notes.map(n=>'<div class="evidence"><span>'+esc(n.centre)+' · '+n.id+'</span><b class="mono">FIELD NOTE</b></div>').join("")+'</div><div class="paper-section"><h3>05 / Recommended next step</h3><p>Reconcile missing assessments, confirm the delivery disruption has been addressed, and maintain source references as records change. The programme team should validate every claim before publication.</p></div><div class="footnote">IMPACTBRIEF · EVIDENCE BEFORE CLAIMS · FICTIONAL DEMONSTRATION DATA</div>';$("reviewStatus").textContent=reviewed?"LOCALLY REVIEWED":"NOT REVIEWED";$("reviewStatus").className="status "+(reviewed?"":"warn")}
function renderActions(){let open=state.tasks.filter(t=>!t.done).length,done=state.tasks.length-open;$("actionMetrics").innerHTML=[["Open actions",open],["Completed",done],["Total tracked",state.tasks.length],["Signals to review",signals().filter(s=>s.level!=="clear").length]].map(x=>'<div class="metric"><div class="metric-top">'+x[0]+'</div><div class="metric-value">'+x[1]+'</div><div class="metric-note">Current workspace</div></div>').join("");let f=$("taskFilter").value;let list=state.tasks.filter(t=>f==="all"||(f==="open"&&!t.done)||(f==="done"&&t.done));$("taskRows").innerHTML=list.map(t=>'<div class="action-row '+(t.done?"done":"")+'"><input type="checkbox" '+(t.done?"checked":"")+' onchange="toggleTask(&#39;'+t.id+'&#39;)"><div><div class="action-title">'+esc(t.title)+'</div><div class="action-detail">'+esc(t.owner)+' · Due '+esc(t.due)+' · '+esc(t.source)+'</div></div><span class="status '+(t.done?"":"warn")+'">'+(t.done?"DONE":"OPEN")+'</span></div>').join("")||'<div class="empty">No actions in this view.</div>';$("suggestions").innerHTML=signals().filter(s=>s.level!=="clear").map(s=>'<div class="signal"><div class="signal-icon">'+ico("warn")+'</div><div class="signal-copy"><b>'+esc(s.action)+'</b><p>'+esc(s.owner)+' · '+esc(s.source)+'</p><button class="btn" onclick="fromSignal(&#39;'+s.id+'&#39;)">Add action</button></div></div>').join("")||'<div class="empty">No open suggestions.</div>'}
function all(){overview();renderSignals();renderData();renderJournal();report();renderActions()}
function invalidate(){reviewed=false;$("reviewMsg").textContent="Workspace changed. Review the refreshed brief again."}
function nextId(prefix,arr){return prefix+"-"+String(Math.max(0,...arr.map(x=>parseInt(x.id.split("-").pop(),10)||0))+1).padStart(3,"0")}
function modal(title,body){$("modalTitle").textContent=title;$("modalBody").innerHTML=body;$("modalBack").classList.add("open")}function closeModal(){$("modalBack").classList.remove("open")}
function recordModal(r){modal(r?"Edit centre record":"Add centre record",'<div class="field"><label>Centre name</label><input class="form" id="mCentre" value="'+esc(r?.centre||"")+'"></div><div class="formgrid"><div class="field"><label>Period</label><input class="form" id="mPeriod" value="'+esc(r?.period||"Nov 2026")+'"></div><div class="field"><label>Source reference</label><input class="form" id="mSource" value="'+esc(r?.source||"MANUAL")+'"></div><div class="field"><label>Sessions planned</label><input class="form" id="mPlanned" type="number" min="0" value="'+(r?.planned??18)+'"></div><div class="field"><label>Sessions held</label><input class="form" id="mHeld" type="number" min="0" value="'+(r?.held??16)+'"></div><div class="field"><label>Reach entries</label><input class="form" id="mReach" type="number" min="0" value="'+(r?.reach??50)+'"></div><div class="field"><label>Attendance %</label><input class="form" id="mAttend" type="number" min="0" max="100" value="'+(r?.attendance??75)+'"></div></div><div class="actions"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveRecord(&#39;'+(r?.id||"")+'&#39;)">Save record</button></div>')}
function saveRecord(id){let centre=$("mCentre").value.trim(),p=$("mPeriod").value.trim(),src=$("mSource").value.trim(),planned=+$("mPlanned").value,held=+$("mHeld").value,reach=+$("mReach").value,attendance=+$("mAttend").value;if(!centre||!p||!src||![planned,held,reach,attendance].every(Number.isFinite)||planned<0||held<0||held>planned||reach<0||attendance<0||attendance>100){toast("Check required fields and numeric ranges.");return}let dupe=state.records.some(x=>x.id!==id&&x.centre.toLowerCase()===centre.toLowerCase()&&x.period.toLowerCase()===p.toLowerCase());if(dupe&&!confirm("A centre-period record already exists. Add another row anyway?"))return;let v={id:id||nextId("REG",state.records),centre,period:p,source:src,planned,held,reach,attendance};if(id)state.records[state.records.findIndex(x=>x.id===id)]=v;else state.records.push(v);save();invalidate();closeModal();all();toast("Centre record saved.")}
function editRecord(id){let r=state.records.find(x=>x.id===id);if(r)recordModal(r)}function removeRecord(id){if(!confirm("Remove "+id+" from the local register?"))return;state.records=state.records.filter(r=>r.id!==id);save();invalidate();all();toast("Record removed.")}
function noteModal(n){modal(n?"Edit field note":"Capture a field observation",'<div class="field"><label>Centre</label><input id="mNoteCentre" class="form" value="'+esc(n?.centre||"Hadapsar Reading Club")+'"></div><div class="formgrid"><div class="field"><label>Category</label><select id="mNoteCat" class="form">'+["Programme delivery","Learning observation","Data quality","Safeguarding / concern"].map(c=>'<option '+(n?.category===c?"selected":"")+'>'+c+'</option>').join("")+'</select></div><div class="field"><label>Date</label><input id="mNoteDate" type="date" class="form" value="'+esc(n?.date||"2026-12-15")+'"></div></div><div class="field"><label>Observation</label><textarea id="mNoteText" class="form" rows="4">'+esc(n?.text||"")+'</textarea><small>Do not include names, phone numbers, addresses or participant case details.</small></div><div class="actions"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveNote(&#39;'+(n?.id||"")+'&#39;)">Save field note</button></div>')}
function saveNote(id){let centre=$("mNoteCentre").value.trim(),text=$("mNoteText").value.trim(),date=$("mNoteDate").value,category=$("mNoteCat").value;if(!centre||!text||!date){toast("Complete all required fields.");return}if(/\b\d{10}\b|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text)){toast("Possible phone or email detected. Remove it first.");return}let v={id:id||nextId("NOTE",state.notes),centre,text,date,category};if(id)state.notes[state.notes.findIndex(x=>x.id===id)]=v;else state.notes.unshift(v);save();invalidate();closeModal();all();toast("Field observation saved locally.")}
function editNote(id){let n=state.notes.find(x=>x.id===id);if(n)noteModal(n)}function removeNote(id){if(!confirm("Remove this field note?"))return;state.notes=state.notes.filter(n=>n.id!==id);save();invalidate();all();toast("Field note removed.")}
function taskModal(s){modal("Create follow-up action",'<div class="field"><label>Action</label><input id="mTask" class="form" value="'+esc(s?.action||"")+'" placeholder="What needs to happen next?"></div><div class="formgrid"><div class="field"><label>Owner</label><input id="mOwner" class="form" value="'+esc(s?.owner||"Programme manager")+'"></div><div class="field"><label>Due date</label><input id="mDue" type="date" class="form" value="2026-12-20"></div></div><div class="field"><label>Evidence reference</label><input id="mSource" class="form" value="'+esc(s?.source||"WORKSPACE")+'"></div><div class="actions"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveTask()">Create action</button></div>')}
function saveTask(){let title=$("mTask").value.trim(),owner=$("mOwner").value.trim(),due=$("mDue").value,source=$("mSource").value.trim();if(!title||!owner||!due){toast("Add an action, owner and due date.");return}state.tasks.unshift({id:nextId("ACT",state.tasks),title,owner,due,source:source||"WORKSPACE",done:false});save();closeModal();renderActions();toast("Action created.")}
function fromSignal(id){let s=signals().find(x=>x.id===id);if(s)taskModal(s)}function toggleTask(id){let t=state.tasks.find(x=>x.id===id);if(!t)return;t.done=!t.done;save();renderActions();toast(t.done?"Action completed.":"Action reopened.")}
function parseCSV(text){let rows=[],row=[],field="",q=false;for(let i=0;i<text.length;i++){let c=text[i],n=text[i+1];if(c==='"'&&q&&n==='"'){field+='"';i++}else if(c==='"')q=!q;else if(c===","&&!q){row.push(field);field=""}else if((c==="\n"||c==="\r")&&!q){if(c==="\r"&&n==="\n")i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field=""}else field+=c}row.push(field);if(row.some(x=>x.trim()))rows.push(row);return rows}
function readCSV(file){let rd=new FileReader();rd.onload=()=>{try{let rows=parseCSV(String(rd.result));let h=rows.shift().map(x=>x.trim().toLowerCase());let index=names=>h.findIndex(x=>names.includes(x));let ix={centre:index(["centre","center","site"]),period:index(["period","month"]),planned:index(["sessions_planned","planned"]),held:index(["sessions_held","held","sessions"]),reach:index(["reach_entries","reach","reached"]),attendance:index(["attendance","attendance_pct"]),source:index(["source","source_reference"])};let missing=["centre","planned","held","reach","attendance"].filter(k=>ix[k]<0);if(missing.length)throw Error("Missing columns: "+missing.join(", "));pending=rows.map((r,i)=>({centre:(r[ix.centre]||"").trim(),period:(ix.period<0?"Nov 2026":r[ix.period]||"Nov 2026").trim(),planned:Number(r[ix.planned]),held:Number(r[ix.held]),reach:Number(r[ix.reach]),attendance:Number(r[ix.attendance]),source:(ix.source<0?"CSV-"+(i+1):r[ix.source]||"CSV-"+(i+1))})).filter(r=>r.centre&&r.period&&[r.planned,r.held,r.reach,r.attendance].every(Number.isFinite)&&r.planned>=0&&r.held>=0&&r.held<=r.planned&&r.reach>=0&&r.attendance>=0&&r.attendance<=100);$("preview").style.display="block";$("preview").innerHTML='<div class="signal"><div class="signal-icon green">✓</div><div class="signal-copy"><b>'+pending.length+' valid rows in preview</b><p>Invalid rows are excluded. Review duplicate centre-period records before import.</p></div></div><div class="table-wrap"><table><thead><tr><th>Centre</th><th>Period</th><th>Plan</th><th>Held</th><th>Reach</th><th>Attendance</th></tr></thead><tbody>'+pending.map(r=>'<tr><td>'+esc(r.centre)+'</td><td>'+esc(r.period)+'</td><td>'+r.planned+'</td><td>'+r.held+'</td><td>'+r.reach+'</td><td>'+r.attendance+'%</td></tr>').join("")+'</tbody></table></div><div class="actions" style="margin-top:9px"><button class="btn" onclick="cancelImport()">Cancel</button><button class="btn primary" onclick="confirmImport()" '+(!pending.length?"disabled":"")+'>Import valid rows</button></div>'}catch(e){toast("CSV error: "+e.message)}};rd.readAsText(file)}
function confirmImport(){pending.forEach(r=>state.records.push({...r,id:nextId("REG",state.records)}));let n=pending.length;pending=[];$("preview").style.display="none";$("csv").value="";save();invalidate();all();toast(n+" records imported.")}
function cancelImport(){pending=[];$("preview").style.display="none";$("csv").value=""}
function download(name,data,type){let blob=new Blob([data],{type:type||"text/plain"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),900)}
function sampleCSV(){download("impactbrief-sample.csv","centre,period,sessions_planned,sessions_held,reach_entries,attendance,source\nDemo Centre,Nov 2026,10,9,30,78,SAMPLE-01","text/csv")}
function downloadReport(){report();download("impactbrief-report.html",'<!doctype html><meta charset="utf-8"><body style="font:14px Arial;max-width:850px;margin:32px auto;padding:20px">'+$("paper").innerHTML+"</body>","text/html");toast("Report downloaded.")}
function exportWorkspace(){download("impactbrief-backup.json",JSON.stringify({version:4,state},null,2),"application/json")}
function resetDemo(){if(!confirm("Reset this browser to the original fictional demo?"))return;state=copy(seed);reviewed=false;save();all();toast("Fictional demo restored.")}
function signOff(){if(!$("reviewer").value.trim()||!$("reviewCheck").checked){toast("Enter reviewer and confirm the review checklist.");return}reviewed=true;$("reviewStatus").textContent="LOCALLY REVIEWED";$("reviewStatus").className="status";$("reviewMsg").textContent="Local self-attestation by "+$("reviewer").value+" on "+$("reviewDate").value+". Not independent verification.";toast("Local review recorded.")}
function openCmd(){$("commandBack").classList.add("open");$("commandInput").value="";cmdRender();$("commandInput").focus()}function closeCmd(){$("commandBack").classList.remove("open")}
const pages=[["Overview","overview"],["Intelligence","signals"],["Data room","data"],["Field journal","journal"],["Reports","reports"],["Actions","actions"],["How it works","workflow"],["Trust & methodology","method"]];
function cmdRender(){let q=$("commandInput").value.toLowerCase();$("commandList").innerHTML=pages.filter(x=>x[0].toLowerCase().includes(q)).map(x=>'<button onclick="go(&#39;'+x[1]+'&#39;);closeCmd()">↗ &nbsp; '+x[0]+'</button>').join("")||'<p style="font-size:10px;color:#888;padding:8px">No matching page.</p>'}
$("searchOpen").onclick=openCmd;$("commandInput").oninput=cmdRender;$("commandBack").onclick=e=>{if(e.target===$("commandBack"))closeCmd()};document.addEventListener("keydown",e=>{if(e.key==="/"&&!["INPUT","TEXTAREA"].includes(document.activeElement.tagName)){e.preventDefault();openCmd()}if(e.key==="Escape"){closeCmd();closeModal()}});
$("period").onchange=e=>{period=e.target.value==="All periods"?"All periods":"Nov 2026";overview();report()};
$("recordSearch").oninput=renderData;$("taskFilter").onchange=renderActions;$("csv").onchange=e=>{if(e.target.files[0])readCSV(e.target.files[0])};
$("restore").onchange=e=>{let f=e.target.files[0];if(!f)return;let rd=new FileReader();rd.onload=()=>{try{let x=JSON.parse(rd.result),s=x.state||x;if(!Array.isArray(s.records)||!Array.isArray(s.notes)||!Array.isArray(s.tasks))throw Error("Backup structure not recognised.");state=s;save();invalidate();all();toast("Workspace restored.")}catch(err){toast("Restore failed: "+err.message)}e.target.value=""};rd.readAsText(f)};
$("drop").ondragover=e=>{e.preventDefault();$("drop").classList.add("drag")};$("drop").ondragleave=()=> $("drop").classList.remove("drag");$("drop").ondrop=e=>{e.preventDefault();$("drop").classList.remove("drag");let f=e.dataTransfer.files[0];if(f&&f.name.toLowerCase().endsWith(".csv"))readCSV(f);else toast("Please drop a CSV file.")};
function invalidate(){reviewed=false;$("reviewMsg").textContent="Workspace changed. Review the refreshed brief again."}
function all(){overview();renderSignals();renderData();renderJournal();report();renderActions()}

/* Hardened data, import and recovery layer. Core functions are shared with the Node test suite. */
function load(){
  try {
    for (const key of ["impactbrief_v5", "impactbrief_v4"]) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const candidate = parsed && parsed.state ? parsed.state : parsed;
      const checked = ImpactBriefCore.validateWorkspace(candidate);
      if (checked.ok) {
        if (key !== "impactbrief_v5") localStorage.setItem("impactbrief_v5", JSON.stringify(checked.workspace));
        return checked.workspace;
      }
    }
  } catch (error) {
    console.warn("Saved workspace could not be restored; starting with the fictional sample.", error);
  }
  return Object.assign(copy(seed), { version: 5, review: null });
}
function save(){
  const checked = ImpactBriefCore.validateWorkspace(state);
  if (!checked.ok) {
    toast("Changes were not saved: " + checked.errors[0]);
    return false;
  }
  try {
    localStorage.setItem("impactbrief_v5", JSON.stringify(checked.workspace));
    state = checked.workspace;
    return true;
  } catch (error) {
    toast("Browser storage is unavailable or full. Export a backup before continuing.");
    return false;
  }
}
function total(){ return ImpactBriefCore.aggregateRecords(state.records, period); }
function signals(){ return ImpactBriefCore.deriveSignals(state.records, state.notes, period); }
function parseCSV(text){ return ImpactBriefCore.parseCSV(text); }
function go(page){
  const target = $("page-" + page);
  if (!target) return;
  document.querySelectorAll(".page").forEach(node => node.classList.remove("active"));
  target.classList.add("active");
  document.querySelectorAll(".nav button").forEach(button => button.classList.toggle("active", button.dataset.page === page));
  $("crumb").textContent = page.toUpperCase();
  if (page === "signals") renderSignals();
  if (page === "data") renderData();
  if (page === "journal") renderJournal();
  if (page === "reports") report();
  if (page === "actions") renderActions();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function readCSV(file){
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  if (!file) return;
  if (file.size > MAX_FILE_BYTES) {
    toast("CSV is larger than 2 MB. Split it into smaller files and import them separately.");
    return;
  }

  const reader = new FileReader();
  reader.onerror = () => toast("The CSV file could not be read.");
  reader.onload = () => {
    try {
      const rows = parseCSV(String(reader.result || ""));
      if (rows.length < 2) throw new Error("The file must contain a header and at least one data row.");

      const headers = rows[0].map(value => String(value).trim().toLowerCase().replace(/[\s-]+/g, "_"));
      if (headers.some(header => !header)) throw new Error("The header row contains an empty column name.");
      if (new Set(headers).size !== headers.length) throw new Error("The header row contains duplicate column names.");

      const aliases = {
        centre: ["centre", "center", "site"],
        period: ["period", "month"],
        planned: ["sessions_planned", "planned"],
        held: ["sessions_held", "held", "sessions"],
        reach: ["reach_entries", "reach", "reached"],
        attendance: ["attendance", "attendance_pct"],
        source: ["source", "source_reference"]
      };
      const indices = {};
      for (const [field, names] of Object.entries(aliases)) {
        const matches = headers.reduce((found, header, index) => names.includes(header) ? found.concat(index) : found, []);
        if (matches.length > 1) throw new Error("Multiple columns map to the same field: " + field + ".");
        indices[field] = matches.length ? matches[0] : -1;
      }
      const required = ["centre", "planned", "held", "reach", "attendance"];
      const missing = required.filter(field => indices[field] < 0);
      if (missing.length) throw new Error("Missing required columns: " + missing.join(", ") + ".");

      const issues = [];
      const accepted = [];
      const knownPairs = new Set(state.records.map(record =>
        String(record.centre).trim().toLocaleLowerCase() + "|" + String(record.period).trim().toLocaleLowerCase()
      ));

      rows.slice(1).forEach((row, offset) => {
        const line = offset + 2;
        if (row.length !== headers.length) {
          issues.push("Row " + line + ": expected " + headers.length + " columns, found " + row.length + ".");
          return;
        }
        const read = field => indices[field] < 0 ? "" : String(row[indices[field]] == null ? "" : row[indices[field]]).trim();
        const candidate = {
          centre: read("centre"),
          period: read("period") || "Nov 2026",
          planned: read("planned"),
          held: read("held"),
          reach: read("reach"),
          attendance: read("attendance"),
          source: read("source") || "CSV-ROW-" + line
        };
        const checked = ImpactBriefCore.validateRecord(candidate);
        if (!checked.ok) {
          issues.push("Row " + line + ": " + checked.errors.join(" "));
          return;
        }
        const key = checked.record.centre.toLocaleLowerCase() + "|" + checked.record.period.toLocaleLowerCase();
        if (knownPairs.has(key)) {
          issues.push("Row " + line + ": duplicate centre and reporting period; skipped to avoid double counting.");
          return;
        }
        knownPairs.add(key);
        accepted.push(checked.record);
      });

      pending = accepted;
      $("preview").style.display = "block";
      const errorList = issues.length
        ? '<details style="margin-top:9px"><summary>' + issues.length + ' row(s) need correction or were skipped</summary><ul style="font-size:9px;line-height:1.7;color:#8b5c42;padding-left:18px">' +
          issues.slice(0, 20).map(issue => "<li>" + esc(issue) + "</li>").join("") +
          "</ul>" + (issues.length > 20 ? '<p class="panel-sub">Showing the first 20 issues. Correct the source file and re-import to see the remaining rows.</p>' : "") + "</details>"
        : '<p class="panel-sub">Every data row passed the current checks; no duplicate centre-period pairs were found.</p>';

      $("preview").innerHTML =
        '<div class="signal"><div class="signal-icon ' + (accepted.length ? "green" : "") + '">✓</div><div class="signal-copy"><b>' +
        accepted.length + " row(s) ready to import</b><p>" + issues.length +
        " row(s) excluded. No data is added until you confirm.</p></div></div>" + errorList +
        '<div class="table-wrap" style="margin-top:9px"><table><thead><tr><th>Centre</th><th>Period</th><th>Plan</th><th>Held</th><th>Reach</th><th>Attendance</th><th>Source</th></tr></thead><tbody>' +
        accepted.map(record => "<tr><td>" + esc(record.centre) + "</td><td>" + esc(record.period) + "</td><td>" +
          record.planned + "</td><td>" + record.held + "</td><td>" + record.reach + "</td><td>" +
          record.attendance + "%</td><td>" + esc(record.source) + "</td></tr>").join("") +
        '</tbody></table></div><div class="actions" style="margin-top:10px"><button class="btn" onclick="cancelImport()">Cancel</button><button class="btn primary" onclick="confirmImport()" ' +
        (accepted.length ? "" : "disabled") + '>Import ' + accepted.length + ' valid row(s)</button></div>';
    } catch (error) {
      pending = [];
      $("preview").style.display = "none";
      toast("CSV error: " + error.message);
    }
  };
  reader.readAsText(file);
}
function invalidate(){
  reviewed = false;
  state.review = null;
  $("reviewMsg").textContent = "Workspace changed. Review the refreshed brief again.";
  save();
}
function signOff(){
  const reviewer = $("reviewer").value.trim();
  const date = $("reviewDate").value;
  if (!reviewer || reviewer.length > 120 || !ImpactBriefCore.isValidDate(date) || !$("reviewCheck").checked) {
    toast("Enter a reviewer, a valid date and confirm the review checklist.");
    return;
  }
  state.review = { reviewer, date };
  reviewed = true;
  if (!save()) {
    state.review = null;
    reviewed = false;
    return;
  }
  $("reviewStatus").textContent = "LOCALLY REVIEWED";
  $("reviewStatus").className = "status";
  $("reviewMsg").textContent = "Local self-attestation by " + reviewer + " on " + date + ". Not independent verification.";
  report();
  toast("Local review recorded in this browser.");
}
function exportWorkspace(){
  download("impactbrief-backup.json", JSON.stringify({ version: 5, state }, null, 2), "application/json");
}
function resetDemo(){
  if (!confirm("Reset this browser to the original fictional demo?")) return;
  state = Object.assign(copy(seed), { version: 5, review: null });
  reviewed = false;
  save();
  all();
  toast("Fictional demo restored.");
}
function restoreBackup(file){
  const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
  if (!file) return;
  if (file.size > MAX_BACKUP_BYTES) {
    toast("Backup is larger than 5 MB and was not restored.");
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => toast("Backup file could not be read.");
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      const candidate = parsed && parsed.state ? parsed.state : parsed;
      const checked = ImpactBriefCore.validateWorkspace(candidate);
      if (!checked.ok) throw new Error(checked.errors.slice(0, 3).join(" "));
      state = checked.workspace;
      reviewed = Boolean(state.review);
      if (!save()) return;
      all();
      $("reviewMsg").textContent = state.review
        ? "Local self-attestation by " + state.review.reviewer + " on " + state.review.date + ". Not independent verification."
        : "";
      toast("Validated backup restored.");
    } catch (error) {
      toast("Backup rejected: " + error.message);
    } finally {
      $("restore").value = "";
    }
  };
  reader.readAsText(file);
}

if (state.review) {
  reviewed = true;
  if ($("reviewMsg")) $("reviewMsg").textContent = "Local self-attestation by " + state.review.reviewer + " on " + state.review.date + ". Not independent verification.";
}
if ($("reviewDate")) {
  const today = new Date();
  $("reviewDate").value = [today.getFullYear(), String(today.getMonth()+1).padStart(2,"0"), String(today.getDate()).padStart(2,"0")].join("-");
}
$("restore").onchange = event => restoreBackup(event.target.files[0]);
all();
