// Read Excel OOXML worksheets using browser-native ZIP decompression.
const xml = text => {
  const doc = new DOMParser().parseFromString(text,"application/xml");
  if(doc.querySelector("parsererror")) throw new Error("Invalid Excel XML");
  return doc;
};
const tags=(node,name)=>Array.from(node.getElementsByTagNameNS("*",name));
async function unzip(file){
  const buf=await file.arrayBuffer(), v=new DataView(buf);
  let end=buf.byteLength-22;
  while(end>=Math.max(0,buf.byteLength-65557)&&v.getUint32(end,true)!==0x06054b50)end--;
  if(end<0||v.getUint32(end,true)!==0x06054b50)throw new Error("Invalid XLSX ZIP");
  const count=v.getUint16(end+10,true), entries=new Map(), decoder=new TextDecoder();
  let pos=v.getUint32(end+16,true), total=0;
  for(let i=0;i<count;i++){
    if(v.getUint32(pos,true)!==0x02014b50)throw new Error("Invalid ZIP directory");
    const method=v.getUint16(pos+10,true),size=v.getUint32(pos+20,true),expanded=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),offset=v.getUint32(pos+42,true);
    const name=decoder.decode(new Uint8Array(buf,pos+46,nl));pos+=46+nl+extra+comment;
    if(!name.startsWith("xl/")||!name.endsWith(".xml")&&!name.endsWith(".rels"))continue;
    total+=expanded;if(total>30*1024*1024)throw new Error("Workbook is too large");
    if(v.getUint32(offset,true)!==0x04034b50)throw new Error("Invalid ZIP entry");
    const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);
    const bytes=new Uint8Array(buf,start,size);
    let decoded;
    if(method===0)decoded=decoder.decode(bytes);
    else if(method===8){
      const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const chunks=[];let n=0;try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>expanded||n>30*1024*1024)throw new Error("Invalid expanded workbook size");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
      decoded=await new Blob(chunks).text();
    }else throw new Error("Unsupported Excel compression");
    entries.set(name,decoded);
  }
  return entries;
}
function csv(text){
  const rows=[];let row=[],cell="",quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(!quoted&&c===','){row.push(cell);cell="";}
    else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell="";}
    else cell+=c;
  }
  if(quoted)throw new Error("Unclosed CSV quotation");
  if(cell||row.length)rows.push([...row,cell]);return rows;
}
export async function readLeadSpreadsheet(file){
  if(file.size>5*1024*1024)throw new Error("Choose a file smaller than 5 MB");
  if(/\.csv$/i.test(file.name))return csv((await file.text()).replace(/^\uFEFF/,""));
  if(!/\.xlsx$/i.test(file.name))throw new Error("Choose .xlsx or .csv (save legacy .xls as .xlsx)");
  const files=await unzip(file), workbook=xml(files.get("xl/workbook.xml")||""), sheet=tags(workbook,"sheet")[0];
  const rels=xml(files.get("xl/_rels/workbook.xml.rels")||"");
  const rid=sheet?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")||sheet?.getAttribute("r:id");
  const target=tags(rels,"Relationship").find(r=>r.getAttribute("Id")===rid)?.getAttribute("Target");
  if(!target)throw new Error("Workbook has no worksheet");
  const path=target.startsWith("/")?target.slice(1):"xl/"+target.replace(/^\.\//,"");
  const shared=files.has("xl/sharedStrings.xml")?tags(xml(files.get("xl/sharedStrings.xml")),"si").map(si=>tags(si,"t").map(t=>t.textContent).join("")):[];
  return tags(xml(files.get(path)||""),"row").map(row=>{
    const cells=[];
    for(const c of tags(row,"c")){
      const letters=(c.getAttribute("r")||"").match(/^[A-Z]+/)?.[0];if(!letters)continue;
      let col=0;for(const char of letters)col=col*26+char.charCodeAt(0)-64;
      if(col>256)continue;
      const type=c.getAttribute("t"), val=tags(c,"v")[0]?.textContent||"";
      cells[col-1]=type==="s"?shared[Number(val)]||"":type==="inlineStr"?tags(c,"t").map(t=>t.textContent).join(""):val;
    }return cells;
  });
}
