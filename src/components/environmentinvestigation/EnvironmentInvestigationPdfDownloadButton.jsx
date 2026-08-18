import React,{useCallback,useEffect,useMemo,useState}from"react"
import {pdf}from"@react-pdf/renderer"
import {Loader2,Download}from"lucide-react"
import {supabase}from"../../utils/supabaseClient"
import EnvironmentInvestigationReportPdf from"./EnvironmentInvestigationReportPdf"

const STORAGE_BUCKET="deviation-evidence"

const getEvidenceFolder=(summaryData={})=>{
  const deviationId=String(summaryData?.deviationUid||"").trim()
  const capaRef=String(summaryData?.capaRef||"").trim()

  if(deviationId) return `deviations/${deviationId}`
  if(capaRef) return `capa/${capaRef.replace(/\s+/g,"-")}`
  return "unlinked-capa"
}

export default function EnvironmentInvestigationPdfDownloadButton({
  summaryData,
  containment,
  investigation,
  rootCause,
  capa,
  closure,
  reportData,
  className=""
}){
  const[evidenceFiles,setEvidenceFiles]=useState([])
  const[busy,setBusy]=useState(false)

  const evidenceFolder=useMemo(()=>{
    return getEvidenceFolder(summaryData)
  },[summaryData])

  const loadEvidenceFiles=useCallback(async()=>{
    const{data,error}=await supabase.storage
      .from(STORAGE_BUCKET)
      .list(evidenceFolder,{
        limit:100,
        sortBy:{column:"name",order:"asc"}
      })

    if(error) throw error

    return(data||[]).filter((item)=>item.name&&item.name!==".emptyFolderPlaceholder")
  },[evidenceFolder])

  useEffect(()=>{
    let mounted=true

    loadEvidenceFiles()
      .then((files)=>{
        if(!mounted) return
        setEvidenceFiles(files)
      })
      .catch(()=>{
        if(!mounted) return
        setEvidenceFiles([])
      })

    return()=>{
      mounted=false
    }
  },[loadEvidenceFiles])

  const handleDownload=useCallback(async()=>{
    try{
      setBusy(true)

      const latestEvidence=await loadEvidenceFiles().catch(()=>evidenceFiles)

      const doc=(
        <EnvironmentInvestigationReportPdf
          summaryData={summaryData}
          containment={containment}
          investigation={investigation}
          rootCause={rootCause}
          capa={capa}
          closure={closure}
          reportData={reportData}
          evidenceFiles={latestEvidence}
        />
      )

      const blob=await pdf(doc).toBlob()
      const fileName=`${summaryData?.deviationNo||"deviation-report"}.pdf`
      const fileUrl=URL.createObjectURL(blob)

      const link=document.createElement("a")
      link.href=fileUrl
      link.download=fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      setTimeout(()=>{
        URL.revokeObjectURL(fileUrl)
      },1000)
    }finally{
      setBusy(false)
    }
  },[
    summaryData,
    containment,
    investigation,
    rootCause,
    capa,
    closure,
    reportData,
    evidenceFiles,
    loadEvidenceFiles
  ])

  return(
    <button
      type="button"
      onClick={handleDownload}
      disabled={busy}
      className={className||"inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"}
    >
      {busy?<Loader2 className="h-4 w-4 animate-spin"/>:<Download className="h-4 w-4"/>}
      {busy?"Generating PDF...":"Export PDF"}
    </button>
  )
}