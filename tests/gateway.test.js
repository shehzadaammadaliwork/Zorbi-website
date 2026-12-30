const assert = require('node:assert/strict'), {test} = require('node:test'), http = require('node:http');
const {createServer,safeBooking} = require('../server');
const listen = s => new Promise(r=>s.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+s.address().port)));
test('tenant scoped gateway allows only booking paths, strips untrusted fields and keeps private lookup inaccessible', async t=>{
 let forwarded=[];
 const upstream=http.createServer(async(req,res)=>{
  let raw='';for await(const c of req)raw+=c;
  forwarded.push({url:req.url,key:req.headers['x-tenant-key'],body:raw&&JSON.parse(raw)});
  res.setHeader('Content-Type','application/json');
  if(req.url==='/api/zones')res.end(JSON.stringify({success:true,data:[{id:1,tenant_id:22}]}));
  else if(req.url.startsWith('/api/admission-plans'))res.end(JSON.stringify({success:true,data:[{id:1,tenant_id:23}]}));
  else {res.statusCode=201;res.end(JSON.stringify({success:true,data:{bookingId:'WB-TEST',status:'UNPAID',estimatedAmount:1000,privateField:'hidden'}}));}
 });
 const base=await listen(upstream),site=createServer({crmBase:base,crmKey:'test-key',tenantId:22,origins:'https://zorbikidsclub.com'}),url=await listen(site);
 t.after(()=>{site.close();upstream.close();});
 assert.equal((await fetch(url+'/')).status,200);
 assert.equal((await fetch(url+'/book-now.html',{redirect:'manual'})).status,301);
 assert.equal((await fetch(url+'/book-now')).status,200);
 assert.equal((await fetch(url+'/.git/config')).status,404);
 assert.equal((await fetch(url+'/api/customer-lookup?phone=03000000000')).status,404);
 assert.equal((await fetch(url+'/api/customers')).status,404);
 assert.equal(forwarded.length,0);
 let zones=await fetch(url+'/api/zones?tenant_id=23');assert.equal(zones.status,200);assert.equal(forwarded[0].url,'/api/zones');
 assert.equal((await fetch(url+'/api/admission-plans?zoneId=1&tenant_id=23')).status,502);
 const data={phone:'03000000000',name:'Synthetic Guardian',planId:1,zoneId:1,ageGroup:'child',children:[{name:'Synthetic Child'}],tenant_id:23,branchId:999};
 const headers={'Content-Type':'application/json',Origin:'https://zorbikidsclub.com'};
 assert.equal((await fetch(url+'/api/bookings',{method:'POST',headers:{...headers,Origin:'https://other.invalid'},body:JSON.stringify(data)})).status,403);
 const booked=await fetch(url+'/api/bookings',{method:'POST',headers,body:JSON.stringify(data)});assert.equal(booked.status,201);
 assert.deepEqual((await booked.json()).data,{bookingId:'WB-TEST',status:'UNPAID',estimatedAmount:1000});
 assert.equal(forwarded.length,3);assert.equal(forwarded[2].key,'test-key');assert.equal(forwarded[2].body.tenant_id,undefined);assert.equal(forwarded[2].body.branchId,undefined);
 const js=await (await fetch(url+'/assets/js/booking.js')).text();assert(!js.includes('pk_live_'));assert(!js.includes('/api/customer-lookup'));assert(!js.includes('test-key'));
});
test('rejects invalid data and validates no-key fail closed',async t=>{assert.equal(safeBooking({}),null);const s=createServer({crmKey:''});const u=await listen(s);t.after(()=>s.close());assert.equal((await fetch(u+'/api/zones')).status,503);});
