import {useState} from "react";
import {Upload, Download} from "lucide-react";
import {Modal, PrimaryButton, SubtleButton} from "../components/crm/form";
import {readLeadSpreadsheet} from "../lib/leadSpreadsheet";
import {mapLeadImportRows} from "../lib/leadImportMapping";
import {api} from "../lib/api";
import {invalidate} from "../lib/crm-store";

const headers=["Name","Company","Email","Phone","WhatsApp","Source","Interest Status","Contact Status","Website","Value","Middleman Name","Notes"];
function template(){
  const url=URL.createObjectURL(new Blob([headers.join(",")+"\r\n"],{type:"text/csv"}));
  const a=document.createElement("a");a.href=url;a.download="lead-import-template.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function InsertLeads({open,onClose,sources}){
  const [rows,setRows]=useState([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
  const select=async file=>{
    setRows([]);setLoaded(false);setError("");if(!file)return;setBusy(true);
    try{
      const matrix=await readLeadSpreadsheet(file);
      const parsed=mapLeadImportRows(matrix,sources);
      setRows(parsed);setLoaded(true);
    }catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const insert=async()=>{
    setBusy(true);setError("");
    try{for(const row of rows.filter(r=>r.status==="Ready")){
      let status="Imported",issues=[];
      try{await api.post("/leads",row.body);}catch(e){status="Failed";issues=[e.message];}
      setRows(prev=>prev.map(r=>r.line===row.line?{...r,status,issues}:r));
    }}finally{invalidate();setBusy(false);}
  };
  return <Modal open={open} title="Insert Leads" wide onClose={busy?undefined:onClose}>
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Upload an Excel (.xlsx) or CSV file. The first worksheet must contain column headings. A name is optional if a company name is supplied; the company is used as the initial lead name. Missing status defaults to New and interest status to Not Connected. Salesperson imports are assigned to your account. You can edit all imported lead details afterwards. Format telephone columns as text to preserve leading zeros.</p>
      <div className="flex flex-wrap gap-3"><SubtleButton type="button" onClick={template}><Download size={16}/> Download template</SubtleButton><label className="attendance-button cursor-pointer"><Upload size={16}/> Choose spreadsheet<input type="file" accept=".xlsx,.csv" className="sr-only" disabled={busy} onChange={e=>select(e.target.files[0])}/></label></div>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      {loaded&&<><p className="text-sm font-semibold">{rows.length} rows · {rows.filter(r=>r.status==="Ready").length} ready · {rows.filter(r=>r.status==="Imported").length} imported · {rows.filter(r=>["Invalid","Failed"].includes(r.status)).length} errors</p>
      <div className="max-h-64 overflow-auto rounded-xl border"><table className="w-full text-sm"><thead><tr><th className="p-2 text-left">Row</th><th className="p-2 text-left">Lead</th><th className="p-2 text-left">Interest</th><th className="p-2 text-left">Result</th></tr></thead><tbody>{rows.map(r=><tr key={r.line} className="border-t"><td className="p-2">{r.line}</td><td className="p-2">{r.name||"—"}</td><td className="p-2">{r.body.engagement_status?.replace(/_/g," ")}</td><td className="p-2">{r.status}{r.issues.length?": "+r.issues.join("; "):""}</td></tr>)}</tbody></table></div></>}
      <div className="flex justify-end gap-2"><SubtleButton type="button" disabled={busy} onClick={onClose}>Close</SubtleButton><PrimaryButton type="button" busy={busy} disabled={busy||!rows.some(r=>r.status==="Ready")} onClick={insert}>Insert Leads</PrimaryButton></div>
    </div>
  </Modal>;
}
