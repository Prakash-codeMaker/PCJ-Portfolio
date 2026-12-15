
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
  if(!aiReviewState){
    results.innerHTML="";
    return;
  }
  const data=aiReviewState,review=data.review||{},audit=data.sourceAudit||{},metrics=data.metrics||{};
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
  const rejected=Number(audit.rejectedItemCount||0);
  const invalid=Number(audit.invalidCitationCount||0);
  const sourceAudit='<div class="ai-audit-strip"><b>Source audit</b><span>'+esc(audit.citedSourceCount??0)+' / '+esc(audit.totalSourceCount??0)+' source IDs cited · '+esc(audit.citationCoveragePercent??0)+'% coverage</span><span>'+esc(audit.uncitedRegisterIds?.length??0)+' register rows and '+esc(audit.uncitedNoteIds?.length??0)+' notes not cited</span><span>'+rejected+' model item(s) excluded by source-ID checks'+(invalid?" ("+invalid+" invalid or mismatched citation(s)).":".")+'</span></div>';
  results.innerHTML=
    '<div class="ai-review-results-head"><b>AI scrutiny draft</b><span>'+esc(data.model||"Live model")+' · '+esc(data.generatedAt||"")+'</span></div>'+
    '<div class="ai-review-metrics">'+metricCards+'</div>'+
    summary+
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
  aiReviewBusy=true;
  aiReviewState=null;
  aiReviewStatusText="Sending the selected, de-identified evidence to the live model…";
  renderAIReviewPanel();
  try{
    const response=await fetch("/api/ai-review",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({period,records,notes})
    });
    let data={};
    try{data=await response.json()}catch{}
    if(!response.ok)throw new Error(data.error||("AI review request failed ("+response.status+")."));
    if(!data.review||!data.sourceAudit||!data.metrics)throw new Error("The model response was incomplete. No records were changed; please retry.");
    aiReviewState=data;
    aiReviewStatusText="Review completed. Check each source citation and verification question before sharing.";
    aiReviewBusy=false;
    report();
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
  taskModal({
    action:action.title,
    owner:action.ownerRole||"Programme manager",
    source:(action.sourceIds||[]).slice(0,2).join(",")||"AI-REVIEW"
  });
}
function downloadAIReview(){
  if(!aiReviewState)return;
  download("impactbrief-ai-evidence-review.json",JSON.stringify(aiReviewState,null,2),"application/json");
  toast("AI review and source audit exported.");
}
function buildAIReportHtml(){
  if(!aiReviewState)return "";
  const review=aiReviewState.review||{};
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
    summary+((claims)?'<h4>Source-cited statements</h4>'+claims:"")+
    ((findings)?'<h4>Potential risks to verify</h4>'+findings:"")+
    ((actions)?'<h4>Suggested follow-up</h4>'+actions:"")+
    '<p class="mono">SOURCE AUDIT: '+esc(aiReviewState.sourceAudit.citedSourceCount)+'/'+esc(aiReviewState.sourceAudit.totalSourceCount)+' sources cited; '+esc(aiReviewState.sourceAudit.rejectedItemCount)+' items excluded by citation validation. No AI sign-off.</p></div>';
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