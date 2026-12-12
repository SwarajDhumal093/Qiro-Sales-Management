const test = require("node:test");
const assert = require("node:assert/strict");
const {prepareLeadLocations,point} = require("../src/services/leadLocation");
const employee = {id:7,role:"SALES_PERSON"};
const device = {latitude:18.5,longitude:73.8,accuracy:12,consent:true,captured_by:99};
test("device permission and server authenticated identity",async()=>{
  const result = await prepareLeadLocations({salesperson_location:device},employee);
  assert.equal(result.salesperson.captured_by,7);
  assert.equal(result.client,null);
  assert.equal((await prepareLeadLocations({salesperson_location:{...device,consent:false}},employee)).salesperson,null);
  assert.equal((await prepareLeadLocations({salesperson_location:device},{id:1,role:"ADMIN"})).salesperson,null);
});
test("visit confirmation alone copies device point to client",async()=>{
  const result=await prepareLeadLocations({salesperson_location:device,client_location:{use_visit_location:true}},employee);
  assert.equal(result.client.source,"confirmed_visit");
  assert.equal(result.client.latitude,18.5);
  assert.equal(result.client.verified,false);
});
test("invalid coordinates rejected; address still saved",async()=>{
  assert.equal(point({latitude:91,longitude:4}),null);
  assert.equal(point({latitude:"",longitude:4}),null);
  assert.equal(point({latitude:null,longitude:4}),null);
  assert.deepEqual(point({latitude:0,longitude:0}),{latitude:0,longitude:0});
  const result=await prepareLeadLocations({client_location:{city:"Pune"},salesperson_location:{...device,latitude:999}},employee);
  assert.equal(result.client.city,"Pune");
  assert.equal(result.salesperson,null);
});
test("configured geocoding produces estimates and falls back on failure",async()=>{
  const old=process.env.LEAD_GEOCODER_URL, oldFetch=global.fetch;
  process.env.LEAD_GEOCODER_URL="https://geocoder.example.test";
  global.fetch=async url=>{assert.equal(url.searchParams.get("q"),"Business Park, Pune");return {ok:true,json:async()=>[{lat:"18.51",lon:"73.81",display_name:"Business Park",address:{city:"Pune",state:"Maharashtra",postcode:"411001"}}]};};
  try {
    const payload={client_location:{address:"Business Park",city:"Pune",lookup:true}};
    let result=await prepareLeadLocations(payload,employee);
    assert.equal(result.client.source,"geocoded_estimate");
    assert.equal(result.client.pincode,"411001");
    global.fetch=async()=>{throw Error("offline")};
    result=await prepareLeadLocations(payload,employee);
    assert.equal(result.client.source,"manual");
  } finally {global.fetch=oldFetch;if(old===undefined)delete process.env.LEAD_GEOCODER_URL;else process.env.LEAD_GEOCODER_URL=old;}
});
test("Geoapify forward and confirmed-business reverse routes",async()=>{
  const old=process.env.GEOAPIFY_API_KEY, oldFetch=global.fetch;
  process.env.GEOAPIFY_API_KEY="test-only";
  let routes=[];
  global.fetch=async url=>{
    routes.push(url.pathname);
    assert.equal(url.hostname,"api.geoapify.com");
    assert.equal(url.searchParams.get("apiKey"),"test-only");
    return {ok:true,json:async()=>({results:[{lat:18.51,lon:73.81,formatted:"Business Park, Pune",city:"Pune",postcode:"411001"}]})};
  };
  try {
    const r=await prepareLeadLocations({client_location:{address:"Business Park",lookup:true}},employee);
    assert.equal(r.client.provider,"geoapify");
    assert.equal(r.client.city,"Pune");
    const v=await prepareLeadLocations({client_location:{use_visit_location:true,lookup:true},salesperson_location:device},employee);
    assert.equal(v.client.latitude,device.latitude);
    assert.deepEqual(routes,["/v1/geocode/search","/v1/geocode/reverse"]);
    await prepareLeadLocations({salesperson_location:device},employee);
    assert.equal(routes.length,2);
  } finally {global.fetch=oldFetch;if(old===undefined)delete process.env.GEOAPIFY_API_KEY;else process.env.GEOAPIFY_API_KEY=old;}
});
test("employee area lookup explicitly opted in, rounded, and no street retained",async()=>{
  const old=process.env.GEOAPIFY_API_KEY, oldFetch=global.fetch;
  process.env.GEOAPIFY_API_KEY="test-only";
  let calls=0;
  global.fetch=async url=>{
    calls++;
    assert.equal(url.searchParams.get("lat"),"18.52");
    assert.equal(url.searchParams.get("lon"),"73.86");
    return {ok:true,json:async()=>({results:[{lat:18.52,lon:73.86,formatted:"Example street",city:"Pune",state:"Maharashtra",postcode:"411001"}]})};
  };
  try {
    const d={...device,latitude:18.51999,longitude:73.8567};
    await prepareLeadLocations({salesperson_location:d},employee);
    assert.equal(calls,0);
    const r=await prepareLeadLocations({salesperson_location:{...d,resolve_area:true}},employee);
    assert.equal(r.salesperson.city,"Pune");
    assert.equal(r.salesperson.state,"Maharashtra");
    assert.equal(r.salesperson.address,undefined);
    assert.equal(r.salesperson.pincode,undefined);
    assert.equal(r.salesperson.latitude,d.latitude);
    assert.equal(calls,1);
    global.fetch=async()=>{throw Error("offline")};
    const failed=await prepareLeadLocations({salesperson_location:{...d,resolve_area:true}},employee);
    assert.equal(failed.salesperson.latitude,d.latitude);
    assert.equal(failed.salesperson.city,undefined);
  } finally {global.fetch=oldFetch;if(old===undefined)delete process.env.GEOAPIFY_API_KEY;else process.env.GEOAPIFY_API_KEY=old;}
});
