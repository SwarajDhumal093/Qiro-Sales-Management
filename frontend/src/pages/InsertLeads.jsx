import {useState} from "react";
import {Upload, Download} from "lucide-react";
import {Modal, PrimaryButton, SubtleButton} from "../components/crm/form";
import {readLeadSpreadsheet} from "../lib/leadSpreadsheet";
import {api} from "../lib/api";
import {invalidate} from "../lib/crm-store";

const normal=v=>String(v??"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"");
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
      const matrix=(await readLeadSpreadsheet(file)).filter(r=>r.some(v=>String(v??"").trim()));
      if(matrix.length<2)throw new Error("Add a header row and at least one lead.");
      if(matrix.length>501)throw new Error("Maximum 500 leads per import.");
      const names=matrix[0].map(normal);
      if(!names.some(n=>["name","fullname","firstname","leadname"].includes(n)))throw new Error("Missing Name or Full Name column.");
      const parsed=matrix.slice(1).map((cells,i)=>{
        const get=(...keys)=>{const idx=names.findIndex(n=>keys.includes(n));const val=String(cells[idx]??"").trim();return val==="—"?"":val;};
        const name=get("name","fullname","leadname")||[get("firstname"),get("lastname")].filter(Boolean).join(" ");
        const source=get("source","leadsource"), sourceRow=sources.find(s=>normal(s.name??s.source_name)===normal(source));
        const interest=get("intereststatus","interest","engagementstatus");
        const interestCode=interest?({interested:"INTERESTED",leastinterested:"LEAST_INTERESTED",notinterested:"NOT_INTERESTED",leadprogress:"LEAD_PROGRESS",quoted:"QUOTED"}[normal(interest)]):"LEAD_PROGRESS";
        const value=get("value","amount"), middleman=get("middlemanname"), email=get("email");
        const issues=[];
        if(!name)issues.push("Missing name");
        if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))issues.push("Invalid email");
        if(source&&!sourceRow&&normal(source)!=="notset"&&source!=="—")issues.push("Unknown source");
        if(sourceRow&&["middleman","referral"].includes(normal(sourceRow.name??sourceRow.source_name))&&!middleman)issues.push("Middleman name required");
        if(!interestCode)issues.push("Invalid interest status");
        if(value&&(!Number.isFinite(Number(value))||Number(value)<0))issues.push("Invalid value");
        return {line:i+2,name,issues,status:issues.length?"Invalid":"Ready",body:{full_name:name,company:get("company","companyname"),email,phone:get("phone","phonenumber","mobile"),whatsapp:get("whatsapp","whatsappnumber"),website:get("website"),source_id:sourceRow?.id,engagement_status:interestCode,contact_status:get("contactstatus")||"New",status:"NEW",amount:value||undefined,middleman_name:middleman,notes:get("notes"),first_call_notes:get("firstcallnotes","firstcalldiscussion")}};
      });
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
      <p className="text-sm text-muted-foreground">Upload an Excel (.xlsx) or CSV file. The first worksheet must contain column headings. Leads are assigned to your account and start in New stage. Format telephone columns as text to preserve leading zeros.</p>
      <div className="flex flex-wrap gap-3"><SubtleButton type="button" onClick={template}><Download size={16}/> Download template</SubtleButton><label className="attendance-button cursor-pointer"><Upload size={16}/> Choose spreadsheet<input type="file" accept=".xlsx,.csv" className="sr-only" disabled={busy} onChange={e=>select(e.target.files[0])}/></label></div>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      {loaded&&<><p className="text-sm font-semibold">{rows.length} rows · {rows.filter(r=>r.status==="Ready").length} ready · {rows.filter(r=>r.status==="Imported").length} imported · {rows.filter(r=>["Invalid","Failed"].includes(r.status)).length} errors</p>
      <div className="max-h-64 overflow-auto rounded-xl border"><table className="w-full text-sm"><thead><tr><th className="p-2 text-left">Row</th><th className="p-2 text-left">Lead</th><th className="p-2 text-left">Result</th></tr></thead><tbody>{rows.map(r=><tr key={r.line} className="border-t"><td className="p-2">{r.line}</td><td className="p-2">{r.name||"—"}</td><td className="p-2">{r.status}{r.issues.length?": "+r.issues.join("; "):""}</td></tr>)}</tbody></table></div></>}
      <div className="flex justify-end gap-2"><SubtleButton type="button" disabled={busy} onClick={onClose}>Close</SubtleButton><PrimaryButton type="button" busy={busy} disabled={busy||!rows.some(r=>r.status==="Ready")} onClick={insert}>Insert Leads</PrimaryButton></div>
    </div>
  </Modal>;
}
