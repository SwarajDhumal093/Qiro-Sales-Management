import test from 'node:test';
import assert from 'node:assert/strict';
import {mapLeadImportRows as map} from '../src/lib/leadImportMapping.js';
import {enableLeadLocationAtLogin,captureLeadOnSave,clearLeadLocationConsent} from '../src/lib/leadLocationConsent.js';
test('company only Excel header mapping and defaults',()=>{
  const [row]=map([['Company name','Mail ID','Mobile number'],['ABC Industries','test@example.com','09876543210']]);
  assert.equal(row.status,'Ready');
  assert.deepEqual([row.body.full_name,row.body.company,row.body.email,row.body.phone,row.body.status,row.body.contact_status,row.body.engagement_status],['ABC Industries','ABC Industries','test@example.com','09876543210','NEW','New','NOT_CONNECTED']);
});
test('full template remains compatible and malformed rows rejected',()=>{
  assert.equal(map([['Full Name','Interest Status','Status'],['Person','Interested','Existing Contact']])[0].body.contact_status,'Existing Contact');
  assert.equal(map([['Name','Interest Status'],['Person','Not Connected']])[0].body.engagement_status,'NOT_CONNECTED');
  assert.equal(map([['Company name','Mail ID'],['ABC','bad']])[0].status,'Invalid');
  assert.equal(map([['Company','Mobile'],['','123']])[0].status,'Invalid');
});
test('permission requested only after login opt-in; fresh save reading only when granted',async()=>{
  let calls=0,state='granted';const memory=new Map();
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k),removeItem:k=>memory.delete(k)}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{permissions:{query:async()=>({state})},geolocation:{getCurrentPosition:ok=>{calls++;ok({coords:{latitude:18+calls/100,longitude:73,accuracy:10}});}}}});
  const user={id:7,role:'SALES_PERSON'};
  await enableLeadLocationAtLogin(user,false);assert.equal(calls,0);
  assert.equal(await captureLeadOnSave(user),null);
  await enableLeadLocationAtLogin(user,true);assert.equal(calls,1);
  const fresh=await captureLeadOnSave(user);assert.equal(calls,2);assert.equal(fresh.latitude,18.02);assert.equal(fresh.resolve_area,true);
  state='prompt';assert.equal(await captureLeadOnSave(user),null);assert.equal(calls,2);
  state='granted';assert.equal(await captureLeadOnSave({id:8,role:'SALES_PERSON'}),null);
  clearLeadLocationConsent();assert.equal(await captureLeadOnSave(user),null);
});
