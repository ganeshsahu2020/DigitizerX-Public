import React,{useMemo}from"react"
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Image
}from"@react-pdf/renderer"

const DIGITIZERX_LOGO_URL="https://ytxycgbspkejhgwssxnw.supabase.co/storage/v1/object/public/branding/digitizerx-logo.png"

const styles=StyleSheet.create({
  page:{
    paddingTop:28,
    paddingBottom:34,
    paddingHorizontal:28,
    backgroundColor:"#ffffff",
    color:"#0f172a",
    fontSize:10,
    lineHeight:1.5
  },
  headerWrap:{
    borderWidth:1,
    borderColor:"#cbd5e1",
    marginBottom:14
  },
  headerTop:{
    flexDirection:"row",
    justifyContent:"space-between",
    alignItems:"flex-start",
    padding:16,
    borderBottomWidth:1,
    borderBottomColor:"#cbd5e1"
  },
  brandWrap:{
    flexDirection:"row",
    flexGrow:1,
    flexShrink:1,
    paddingRight:12
  },
  logoBox:{
    width:56,
    height:56,
    borderWidth:1,
    borderColor:"#cbd5e1",
    borderRadius:8,
    alignItems:"center",
    justifyContent:"center",
    marginRight:12,
    padding:6
  },
  logo:{
    width:40,
    height:40
  },
  brandText:{
    flexGrow:1,
    flexShrink:1
  },
  eyebrow:{
    fontSize:8,
    color:"#0369a1",
    textTransform:"uppercase",
    fontWeight:700
  },
  title:{
    fontSize:17,
    fontWeight:700,
    color:"#0f172a",
    marginTop:4
  },
  subtitle:{
    fontSize:9,
    color:"#475569",
    marginTop:6,
    lineHeight:1.6
  },
  metaBox:{
    width:188,
    borderWidth:1,
    borderColor:"#cbd5e1",
    backgroundColor:"#f8fafc",
    borderRadius:8,
    padding:10
  },
  metaTitle:{
    fontSize:8,
    fontWeight:700,
    textTransform:"uppercase",
    color:"#475569",
    marginBottom:6
  },
  metaRow:{
    fontSize:8.8,
    color:"#334155",
    marginBottom:4,
    lineHeight:1.45
  },
  metaLabel:{
    fontWeight:700,
    color:"#0f172a"
  },
  summaryStrip:{
    flexDirection:"row",
    flexWrap:"wrap",
    padding:12
  },
  summaryCard:{
    width:"20%",
    padding:4
  },
  summaryCardInner:{
    borderWidth:1,
    borderColor:"#cbd5e1",
    borderRadius:8,
    backgroundColor:"#f8fafc",
    padding:10,
    minHeight:56
  },
  summaryLabel:{
    fontSize:7,
    fontWeight:700,
    textTransform:"uppercase",
    color:"#64748b"
  },
  summaryValue:{
    marginTop:4,
    fontSize:9,
    fontWeight:700,
    color:"#0f172a",
    lineHeight:1.35
  },
  section:{
    borderWidth:1,
    borderColor:"#cbd5e1",
    marginBottom:14,
    padding:16
  },
  sectionTitle:{
    fontSize:10,
    fontWeight:700,
    color:"#0f172a",
    marginBottom:10
  },
  sectionRule:{
    height:1,
    backgroundColor:"#e2e8f0",
    marginBottom:12
  },
  narrativeCard:{
    borderWidth:1,
    borderColor:"#dbe3ee",
    borderRadius:8,
    padding:12,
    marginBottom:8,
    backgroundColor:"#ffffff"
  },
  narrativeLabel:{
    fontSize:8,
    fontWeight:700,
    textTransform:"uppercase",
    color:"#64748b",
    marginBottom:6
  },
  narrativeText:{
    fontSize:9.2,
    color:"#1e293b",
    lineHeight:1.7
  },
  metricGrid:{
    flexDirection:"row",
    flexWrap:"wrap",
    marginHorizontal:-4
  },
  metricItemThird:{
    width:"33.3333%",
    paddingHorizontal:4,
    paddingBottom:8
  },
  metricItemHalf:{
    width:"50%",
    paddingHorizontal:4,
    paddingBottom:8
  },
  metricBox:{
    borderWidth:1,
    borderColor:"#dbe3ee",
    borderRadius:8,
    backgroundColor:"#f8fafc",
    padding:10,
    minHeight:56
  },
  metricLabel:{
    fontSize:7.5,
    fontWeight:700,
    textTransform:"uppercase",
    color:"#64748b"
  },
  metricValue:{
    marginTop:4,
    fontSize:9,
    fontWeight:700,
    color:"#0f172a",
    lineHeight:1.35
  },
  subsection:{
    marginBottom:12
  },
  subsectionTitle:{
    fontSize:9,
    fontWeight:700,
    color:"#0f172a",
    marginBottom:8
  },
  softPanel:{
    borderWidth:1,
    borderColor:"#dbe3ee",
    borderRadius:8,
    backgroundColor:"#f8fafc",
    padding:12
  },
  table:{
    borderWidth:1,
    borderColor:"#cbd5e1",
    borderRadius:8
  },
  tableHeader:{
    flexDirection:"row",
    backgroundColor:"#f8fafc",
    borderBottomWidth:1,
    borderBottomColor:"#cbd5e1"
  },
  tableRow:{
    flexDirection:"row",
    borderBottomWidth:1,
    borderBottomColor:"#e2e8f0"
  },
  th:{
    paddingVertical:8,
    paddingHorizontal:8,
    fontSize:8,
    fontWeight:700,
    color:"#475569",
    textTransform:"uppercase"
  },
  td:{
    paddingVertical:8,
    paddingHorizontal:8,
    fontSize:8.8,
    color:"#334155",
    lineHeight:1.4
  },
  colIdx:{
    width:"10%"
  },
  colFile:{
    width:"50%"
  },
  colCat:{
    width:"20%"
  },
  colSize:{
    width:"20%"
  },
  certificationText:{
    borderWidth:1,
    borderColor:"#dbe3ee",
    borderRadius:8,
    backgroundColor:"#f8fafc",
    padding:12,
    fontSize:9,
    color:"#334155",
    lineHeight:1.7
  },
  signatureRow:{
    flexDirection:"row",
    marginHorizontal:-5,
    marginTop:12
  },
  signatureCol:{
    width:"33.3333%",
    paddingHorizontal:5
  },
  signatureBox:{
    borderWidth:1,
    borderColor:"#cbd5e1",
    borderRadius:8,
    padding:12,
    minHeight:90
  },
  signatureTitle:{
    fontSize:8,
    fontWeight:700,
    color:"#475569",
    textTransform:"uppercase"
  },
  signatureLine:{
    marginTop:42,
    borderTopWidth:1,
    borderTopColor:"#cbd5e1",
    paddingTop:6,
    fontSize:8,
    color:"#64748b"
  },
  pageNumber:{
    position:"absolute",
    bottom:12,
    left:28,
    right:28,
    textAlign:"center",
    fontSize:8,
    color:"#64748b"
  }
})

const getSafeText=(value,fallback="—")=>{
  const safe=String(value||"").trim()
  return safe||fallback
}

const formatLabel=(value)=>{
  if(!value) return "—"
  return String(value)
    .replace(/_/g," ")
    .replace(/\b\w/g,(char)=>char.toUpperCase())
}

const formatDateTime=(value)=>{
  if(!value) return "—"
  const date=new Date(value)
  if(Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString()
}

const formatValueWithUnit=(value,unit)=>{
  if(value==null||value==="") return "—"
  return `${value}${unit?` ${unit}`:""}`
}

const getFileCategory=(fileName,mimeType="")=>{
  const safeName=String(fileName||"").toLowerCase()
  const safeMime=String(mimeType||"").toLowerCase()

  if(safeMime.startsWith("image/")||/\.(png|jpg|jpeg|gif|webp|bmp|svg)$/.test(safeName)){
    return "image"
  }

  if(safeMime.startsWith("video/")||/\.(mp4|mov|avi|mkv|webm)$/.test(safeName)){
    return "video"
  }

  return "document"
}

const buildSentence=(parts=[],fallback="")=>{
  const clean=parts
    .map((item)=>String(item||"").trim())
    .filter(Boolean)

  if(clean.length===0) return fallback

  return clean
    .map((item)=>{
      const normalized=item.replace(/\s+/g," ").trim()
      if(/[.!?]$/.test(normalized)) return normalized
      return `${normalized}.`
    })
    .join(" ")
}

const SummaryCard=({label,value})=>(
  <View style={styles.summaryCard}>
    <View style={styles.summaryCardInner}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  </View>
)

const MetricBlock=({label,value,half=false})=>(
  <View style={half?styles.metricItemHalf:styles.metricItemThird}>
    <View style={styles.metricBox}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  </View>
)

const NarrativeSection=({title,text})=>(
  <View style={styles.narrativeCard} wrap={false}>
    <Text style={styles.narrativeLabel}>{title}</Text>
    <Text style={styles.narrativeText}>{getSafeText(text,"Not yet drafted.")}</Text>
  </View>
)

const SectionHeader=({children})=>(
  <>
    <Text style={styles.sectionTitle}>{children}</Text>
    <View style={styles.sectionRule}/>
  </>
)

export default function EnvironmentInvestigationReportPdf({
  summaryData={},
  containment={},
  investigation={},
  rootCause={},
  capa={},
  closure={},
  reportData={},
  evidenceFiles=[]
}){
  const stageCompletionPercent=useMemo(()=>{
    const checks=[
      Boolean(String(containment?.initialContainmentAction||containment?.comment||"").trim()),
      Boolean(String(investigation?.problemStatement||"").trim()&&String(investigation?.actualCause||"").trim()),
      Boolean(String(investigation?.actualCause||rootCause?.why5||rootCause?.fishboneMethod||"").trim()),
      Boolean(String(capa?.correctiveAction||"").trim()&&String(capa?.preventiveAction||"").trim()),
      Boolean(String(closure?.finalClosureNote||closure?.closureComment||"").trim())
    ]

    const done=checks.filter(Boolean).length
    return Math.round((done/checks.length)*100)
  },[containment,investigation,rootCause,capa,closure])

  const derivedReportNarrative=useMemo(()=>{
    const executiveSummaryFallback=`Deviation ${getSafeText(summaryData?.deviationNo,"Pending generation")} was opened for ${getSafeText(summaryData?.roomId,"the affected room")} based on ${formatLabel(summaryData?.alertType)} with severity ${formatLabel(summaryData?.alertSeverity)}. Containment, investigation, root cause review, CAPA, and closure activities were performed in DigitizerX.`

    const chronologyFallback=buildSentence([
      containment?.initialContainmentAction&&`Containment started with ${containment.initialContainmentAction}`,
      containment?.comment&&`Containment comment recorded: ${containment.comment}`,
      investigation?.openingComment&&`Investigation opening noted: ${investigation.openingComment}`,
      investigation?.problemStatement&&`Problem statement established: ${investigation.problemStatement}`,
      investigation?.actualCause&&`Cause evaluation concluded: ${investigation.actualCause}`,
      capa?.correctiveAction&&`Corrective action defined: ${capa.correctiveAction}`,
      capa?.preventiveAction&&`Preventive action defined: ${capa.preventiveAction}`,
      closure?.finalClosureNote&&`Closure note recorded: ${closure.finalClosureNote}`
    ],"Chronology not yet finalized.")

    const impactConclusionFallback=buildSentence([
      investigation?.impactAssessment&&`Overall impact assessment: ${investigation.impactAssessment}`,
      investigation?.areaImpact&&`Area impact: ${investigation.areaImpact}`,
      investigation?.productImpact&&`Product impact: ${investigation.productImpact}`,
      investigation?.batchImpact&&`Batch impact: ${investigation.batchImpact}`
    ],"Impact conclusion not yet finalized.")

    const rootCauseConclusionFallback=buildSentence([
      investigation?.actualCause&&`Actual cause: ${investigation.actualCause}`,
      rootCause?.why5&&`5 Whys conclusion: ${rootCause.why5}`,
      rootCause?.fishboneMethod&&`Fishbone pathway: ${rootCause.fishboneMethod}`,
      rootCause?.evidenceNotes&&`Supporting evidence: ${rootCause.evidenceNotes}`
    ],"Root cause conclusion not yet finalized.")

    const capaSummaryFallback=buildSentence([
      capa?.correctiveAction&&`Corrective action: ${capa.correctiveAction}`,
      capa?.preventiveAction&&`Preventive action: ${capa.preventiveAction}`,
      capa?.owner&&`CAPA owner: ${capa.owner}`,
      capa?.dueDate&&`Due date: ${capa.dueDate}`,
      capa?.completionDate&&`Completion date: ${capa.completionDate}`,
      capa?.effectivenessCriteria&&`Effectiveness criteria: ${capa.effectivenessCriteria}`,
      capa?.effectivenessResult&&`Effectiveness result: ${formatLabel(capa.effectivenessResult)}`,
      (summaryData?.evidenceCount||evidenceFiles.length)>0&&`Supporting evidence files attached: ${summaryData?.evidenceCount||evidenceFiles.length}`
    ],"CAPA summary not yet finalized.")

    const closureSummaryFallback=buildSentence([
      closure?.normalizedAt&&`Normalized at: ${closure.normalizedAt}`,
      closure?.normalizedValue&&`Normalized value: ${closure.normalizedValue}`,
      closure?.finalDisposition&&`Final disposition: ${closure.finalDisposition}`,
      closure?.finalClosureNote&&`Final closure note: ${closure.finalClosureNote}`,
      closure?.lessonLearned&&`Lesson learned: ${closure.lessonLearned}`,
      closure?.closureComment&&`Closure comment: ${closure.closureComment}`
    ],"Closure summary not yet finalized.")

    return{
      executiveSummary:getSafeText(reportData?.executiveSummary,"")||executiveSummaryFallback,
      chronology:getSafeText(reportData?.chronology,"")||chronologyFallback,
      impactConclusion:getSafeText(reportData?.impactConclusion,"")||impactConclusionFallback,
      rootCauseConclusion:getSafeText(reportData?.rootCauseConclusion,"")||rootCauseConclusionFallback,
      capaSummary:getSafeText(reportData?.capaSummary,"")||capaSummaryFallback,
      closureSummary:getSafeText(reportData?.closureSummary,"")||closureSummaryFallback
    }
  },[
    summaryData,
    containment,
    investigation,
    rootCause,
    capa,
    closure,
    reportData,
    evidenceFiles
  ])

  return(
    <Document
      title={`Deviation Report - ${getSafeText(summaryData?.deviationNo,"Pending")}`}
      author="DigitizerX"
      subject="Environmental Deviation Investigation Report"
      creator="DigitizerX"
      producer="@react-pdf/renderer"
      keywords="DigitizerX, GMP, Deviation, Investigation, CAPA, Root Cause"
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.headerWrap} wrap={false}>
          <View style={styles.headerTop}>
            <View style={styles.brandWrap}>
              <View style={styles.logoBox}>
                <Image src={DIGITIZERX_LOGO_URL} style={styles.logo}/>
              </View>

              <View style={styles.brandText}>
                <Text style={styles.eyebrow}>DigitizerX GMP Report</Text>
                <Text style={styles.title}>Environmental Deviation Investigation Report</Text>
                <Text style={styles.subtitle}>
                  Controlled deviation report covering event context, investigation narrative, root cause analysis, CAPA actions, closure verification, evidence register, and approval workflow.
                </Text>
              </View>
            </View>

            <View style={styles.metaBox}>
              <Text style={styles.metaTitle}>Report Metadata</Text>
              <Text style={styles.metaRow}><Text style={styles.metaLabel}>Deviation: </Text>{getSafeText(summaryData?.deviationNo,"Pending generation")}</Text>
              <Text style={styles.metaRow}><Text style={styles.metaLabel}>Investigation: </Text>{getSafeText(summaryData?.investigationRef,"Pending generation")}</Text>
              <Text style={styles.metaRow}><Text style={styles.metaLabel}>CAPA: </Text>{getSafeText(summaryData?.capaRef,"Pending generation")}</Text>
              <Text style={styles.metaRow}><Text style={styles.metaLabel}>Printed: </Text>{formatDateTime(new Date().toISOString())}</Text>
            </View>
          </View>

          <View style={styles.summaryStrip}>
            <SummaryCard label="Current Status" value={getSafeText(summaryData?.eventStatus,"Under Investigation")}/>
            <SummaryCard label="Alert Type" value={formatLabel(summaryData?.alertType)}/>
            <SummaryCard label="Alert Severity" value={formatLabel(summaryData?.alertSeverity)}/>
            <SummaryCard label="Room ID" value={getSafeText(summaryData?.roomId)}/>
            <SummaryCard label="Completion" value={`${stageCompletionPercent}%`}/>
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeader>1. Executive Summary</SectionHeader>
          <NarrativeSection title="Executive Summary" text={derivedReportNarrative.executiveSummary}/>
          <NarrativeSection title="Chronology" text={derivedReportNarrative.chronology}/>
          <NarrativeSection title="Impact Conclusion" text={derivedReportNarrative.impactConclusion}/>
          <NarrativeSection title="Root Cause Conclusion" text={derivedReportNarrative.rootCauseConclusion}/>
          <NarrativeSection title="CAPA Summary" text={derivedReportNarrative.capaSummary}/>
          <NarrativeSection title="Closure Summary" text={derivedReportNarrative.closureSummary}/>
        </View>

        <View style={styles.section} wrap={false}>
          <SectionHeader>2. Event Context</SectionHeader>

          <View style={styles.metricGrid}>
            <MetricBlock label="Room ID" value={getSafeText(summaryData?.roomId)}/>
            <MetricBlock label="Sensor ID" value={getSafeText(summaryData?.sensorId)}/>
            <MetricBlock label="Event UID" value={getSafeText(summaryData?.eventUid)}/>
            <MetricBlock label="Opened At" value={formatDateTime(summaryData?.openedAt)}/>
            <MetricBlock label="Actual Value" value={formatValueWithUnit(summaryData?.actualValue,summaryData?.actualUnit)}/>
            <MetricBlock label="Limit Value" value={formatValueWithUnit(summaryData?.limitValue,summaryData?.limitUnit)}/>
            <MetricBlock label="Temperature" value={summaryData?.eventTemperature!=null?`${summaryData.eventTemperature} °C`:"—"}/>
            <MetricBlock label="Humidity" value={summaryData?.eventHumidity!=null?`${summaryData.eventHumidity} %`:"—"}/>
            <MetricBlock label="Differential Pressure" value={summaryData?.eventDifferentialPressure!=null?`${summaryData.eventDifferentialPressure} Pa`:"—"}/>
            <MetricBlock label="Assigned Department" value={getSafeText(summaryData?.assignedDepartment||investigation?.assignedDepartment)}/>
            <MetricBlock label="Assigned To" value={getSafeText(summaryData?.assignedToName||investigation?.assignedToName)}/>
            <MetricBlock label="Target Closure Date" value={getSafeText(summaryData?.targetClosureDate||investigation?.targetClosureDate,"—")}/>
          </View>

          <NarrativeSection
            title="Event Message / Effect Statement"
            text={investigation?.problemStatement||investigation?.openingComment||summaryData?.eventMessage||"Environmental deviation under investigation"}
          />
        </View>

        <View style={styles.section} break>
          <SectionHeader>3. Containment</SectionHeader>
          <NarrativeSection title="Initial Containment Action" text={containment?.initialContainmentAction}/>
          <NarrativeSection title="Containment Comment" text={containment?.comment}/>

          <View style={styles.metricGrid}>
            <MetricBlock half label="Door Closure Checked" value={containment?.doorClosureChecked?"Yes":"No"}/>
            <MetricBlock half label="AHU Checked" value={containment?.ahuChecked?"Yes":"No"}/>
            <MetricBlock half label="Pressure Cascade Checked" value={containment?.pressureCascadeChecked?"Yes":"No"}/>
            <MetricBlock half label="Room Entry Restricted" value={containment?.roomEntryRestricted?"Yes":"No"}/>
            <MetricBlock half label="Material Exposure Assessed" value={containment?.materialExposureAssessed?"Yes":"No"}/>
            <MetricBlock half label="Supervisor Informed" value={containment?.supervisorInformed?"Yes":"No"}/>
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeader>4. Investigation</SectionHeader>
          <NarrativeSection title="Opening Comment" text={investigation?.openingComment}/>
          <NarrativeSection title="Problem Statement" text={investigation?.problemStatement}/>
          <NarrativeSection title="Impact Assessment" text={investigation?.impactAssessment}/>
          <NarrativeSection title="Suspected Cause" text={investigation?.suspectedCause}/>
          <NarrativeSection title="Actual Cause" text={investigation?.actualCause}/>
          <NarrativeSection
            title="Area / Product / Batch Impact"
            text={buildSentence([
              investigation?.areaImpact&&`Area impact: ${investigation.areaImpact}`,
              investigation?.productImpact&&`Product impact: ${investigation.productImpact}`,
              investigation?.batchImpact&&`Batch impact: ${investigation.batchImpact}`
            ],"No area, product, or batch impact noted.")}
          />

          <View style={styles.metricGrid}>
            <MetricBlock half label="Risk Rating" value={getSafeText(investigation?.riskRating,"Medium")}/>
            <MetricBlock half label="Assigned Department" value={getSafeText(investigation?.assignedDepartment)}/>
          </View>
        </View>

        <View style={styles.section} wrap={false}>
          <SectionHeader>5. Root Cause Analysis</SectionHeader>

          <View style={styles.metricGrid}>
            <MetricBlock half label="Method Type" value={getSafeText(rootCause?.methodType,"5whys")}/>
            <MetricBlock half label="Primary Cause" value={getSafeText(investigation?.actualCause||rootCause?.why5||rootCause?.fishboneMethod)}/>
          </View>

          <NarrativeSection title="5 Whys Root" text={rootCause?.why5}/>
          <NarrativeSection title="Fishbone Pathway" text={rootCause?.fishboneMethod}/>
          <NarrativeSection title="Evidence Notes" text={rootCause?.evidenceNotes}/>
          <NarrativeSection title="Timeline Notes" text={rootCause?.timelineNotes}/>
        </View>

        <View style={styles.section} break>
          <SectionHeader>6. CAPA Plan</SectionHeader>

          <View style={styles.metricGrid}>
            <MetricBlock label="CAPA Owner" value={getSafeText(capa?.owner,"Unassigned")}/>
            <MetricBlock label="Due Date" value={getSafeText(capa?.dueDate,"Pending")}/>
            <MetricBlock label="Completion Date" value={getSafeText(capa?.completionDate,"Pending")}/>
            <MetricBlock label="Effectiveness Review Date" value={getSafeText(capa?.effectivenessReviewDate,"Pending")}/>
            <MetricBlock label="Effectiveness Result" value={formatLabel(capa?.effectivenessResult||"pending")}/>
            <MetricBlock label="Effectiveness Required" value={capa?.effectivenessRequired?"Yes":"No"}/>
          </View>

          <NarrativeSection title="Corrective Action" text={capa?.correctiveAction}/>
          <NarrativeSection title="Preventive Action" text={capa?.preventiveAction}/>
          <NarrativeSection title="Effectiveness Criteria" text={capa?.effectivenessCriteria}/>
        </View>

        <View style={styles.section} wrap={false}>
          <SectionHeader>7. Closure Verification</SectionHeader>

          <View style={styles.metricGrid}>
            <MetricBlock label="Normalized At" value={getSafeText(closure?.normalizedAt,"Pending")}/>
            <MetricBlock label="Normalized Value" value={getSafeText(closure?.normalizedValue,"Pending")}/>
            <MetricBlock label="Investigation Completed By" value={getSafeText(closure?.investigationCompletedBy,"Pending")}/>
            <MetricBlock label="QA Approved By" value={getSafeText(closure?.qaApprovedBy,"Pending")}/>
            <MetricBlock label="Closure Category" value={getSafeText(closure?.closureCategory,"Closed")}/>
            <MetricBlock label="Final Disposition" value={getSafeText(closure?.finalDisposition,"Accepted")}/>
          </View>

          <NarrativeSection title="Final Closure Note" text={closure?.finalClosureNote}/>
          <NarrativeSection title="Lesson Learned" text={closure?.lessonLearned}/>
          <NarrativeSection title="Closure Comment" text={closure?.closureComment}/>
        </View>

        <View style={styles.section} break>
          <SectionHeader>8. Evidence Register</SectionHeader>

          {evidenceFiles.length===0?(
            <View style={styles.softPanel}>
              <Text style={styles.narrativeText}>No evidence uploaded for this deviation.</Text>
            </View>
          ):(
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.th,styles.colIdx]}>#</Text>
                <Text style={[styles.th,styles.colFile]}>File Name</Text>
                <Text style={[styles.th,styles.colCat]}>Category</Text>
                <Text style={[styles.th,styles.colSize]}>Size</Text>
              </View>

              {evidenceFiles.map((file,index)=>(
                <View
                  key={file.id||file.name||index}
                  style={styles.tableRow}
                  wrap={false}
                >
                  <Text style={[styles.td,styles.colIdx]}>{index+1}</Text>
                  <Text style={[styles.td,styles.colFile]}>{file.name}</Text>
                  <Text style={[styles.td,styles.colCat]}>{getFileCategory(file.name,file.metadata?.mimetype||"").toUpperCase()}</Text>
                  <Text style={[styles.td,styles.colSize]}>{file.metadata?.size?`${Math.ceil(file.metadata.size/1024)} KB`:"—"}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.section} wrap={false}>
          <SectionHeader>9. GMP Certification and Approval</SectionHeader>

          <Text style={styles.certificationText}>
            This report consolidates event context, containment, investigation, root cause review, CAPA planning, closure verification, evidence register, and executive narrative into a single professional DigitizerX GMP-style document suitable for QA review, management visibility, archival printing, and PDF export.
          </Text>

          <View style={styles.signatureRow}>
            <View style={styles.signatureCol}>
              <View style={styles.signatureBox}>
                <Text style={styles.signatureTitle}>Prepared By</Text>
                <Text style={styles.signatureLine}>Name / Signature / Date</Text>
              </View>
            </View>

            <View style={styles.signatureCol}>
              <View style={styles.signatureBox}>
                <Text style={styles.signatureTitle}>Reviewed By</Text>
                <Text style={styles.signatureLine}>QA Review / Signature / Date</Text>
              </View>
            </View>

            <View style={styles.signatureCol}>
              <View style={styles.signatureBox}>
                <Text style={styles.signatureTitle}>Approved By</Text>
                <Text style={styles.signatureLine}>Final Approval / Signature / Date</Text>
              </View>
            </View>
          </View>
        </View>

        <Text
          style={styles.pageNumber}
          render={({pageNumber,totalPages})=>`Page ${pageNumber} of ${totalPages}`}
          fixed
        />
      </Page>
    </Document>
  )
}