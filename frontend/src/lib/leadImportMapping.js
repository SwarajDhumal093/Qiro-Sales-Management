const normal=v=>String(v??"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"");
const nameKeys=["name","fullname","firstname","leadname","contactname","customername"];
const companyKeys=["company","companyname","businessname","organisation","organization"];
const interests={interested:"INTERESTED",leastinterested:"LEAST_INTERESTED",notinterested:"NOT_INTERESTED",notconnected:"NOT_CONNECTED",leadprogress:"LEAD_PROGRESS",quoted:"QUOTED"};
export function mapLeadImportRows(input,sources=[]){
  const matrix=input.filter(r=>r.some(v=>String(v??"").trim()));
  if(matrix.length<2)throw new Error("Add a header row and at least one lead.");
  if(matrix.length>501)throw new Error("Maximum 500 leads per import.");
  const names=matrix[0].map(normal);
  if(!names.some(n=>[...nameKeys,...companyKeys].includes(n)))throw new Error("Missing Name or Company Name column.");
  return matrix.slice(1).map((cells,i)=>{
    const get=(...keys)=>{
      for(const key of keys){
        const idx=names.indexOf(key),val=String(cells[idx]??"").trim();
        if(val&&val!=="—")return val;
      }
      return "";
    };
    const company=get(...companyKeys);
    const contactName=get("name","fullname","leadname","contactname","customername")||[get("firstname"),get("lastname")].filter(Boolean).join(" ");
    const name=contactName||company;
    const source=get("source","leadsource"),sourceRow=sources.find(s=>normal(s.name??s.source_name)===normal(source));
    const interest=get("intereststatus","interest","engagementstatus","interestedstatus");
    const interestCode=interest?interests[normal(interest)]:"NOT_CONNECTED";
    const value=get("value","amount"),middleman=get("middlemanname"),email=get("email","emailid","mailid","mail","emailaddress");
    const phone=get("phone","phonenumber","mobile","mobilenumber","mobileno","phoneno","contactnumber","contactno");
    const issues=[];
    if(!name)issues.push("Missing name or company");
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))issues.push("Invalid email");
    if(source&&!sourceRow&&normal(source)!=="notset")issues.push("Unknown source");
    if(sourceRow&&["middleman","referral"].includes(normal(sourceRow.name??sourceRow.source_name))&&!middleman)issues.push("Middleman name required");
    if(!interestCode)issues.push("Invalid interest status");
    if(value&&(!Number.isFinite(Number(value))||Number(value)<0))issues.push("Invalid value");
    return {line:i+2,name,issues,status:issues.length?"Invalid":"Ready",body:{
      // Company is a visible fallback, not a fabricated contact person.
      full_name: name,company,email,phone,whatsapp:get("whatsapp","whatsappnumber"),website:get("website"),
      source_id:sourceRow?.id,engagement_status:interestCode,contact_status:get("contactstatus","status")||"New",status:"NEW",
      amount:value||undefined,middleman_name:middleman,notes:get("notes"),first_call_notes:get("firstcallnotes","firstcalldiscussion")
    }};
  });
}
