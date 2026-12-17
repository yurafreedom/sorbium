import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handle} from '../worker/leads.mjs';
const origin='https://sachenkolabs.tech';
const url='https://worker.invalid/api/requests';
const env={BOT_TOKEN:'mock-token',ID_CHAT:'-100123',LEAD_LIMITER:{limit:async()=>({success:true})}};
const lead={name:' Ім’я & <Test> ',contact:'@sample_user',lang:'uk'};
const request=(body=lead,headers={})=>new Request(url,{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1',...headers},
  body:typeof body==='string'?body:JSON.stringify(body)
});
const ok=()=>Response.json({ok:true,result:{message_id:10}});
test('workerd and production use the same compatibility date and flags',()=>{
  const config=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
  const production=config('../worker/wrangler.jsonc'), fixture=config('./wrangler.jsonc');
  assert.equal(fixture.compatibility_date,production.compatibility_date);
  assert.deepEqual(fixture.compatibility_flags,production.compatibility_flags);
});
test('browser preflight and public health expose no personal data',async()=>{
  const cors=await handle(new Request(url,{method:'OPTIONS',headers:{Origin:origin}}),env);
  assert.equal(cors.status,204);
  assert.equal(cors.headers.get('Access-Control-Allow-Origin'),origin);
  for(const vars of [{},env]){
    const r=await handle(new Request(new URL('/health',url)),vars);
    assert.deepEqual(await r.json(),{service:'sorbium-leads',ready:vars===env});
  }
});
test('immediately sends one plain text message, awaits Telegram receipt, hides reply',async()=>{
  for(const [lang,contact] of [['en','first+test@example.com'],['uk','@sample_user'],['ru','@example_user']]){
    let calls=0;
    const r=await handle(request({...lead,lang,contact}),env,async(endpoint,init)=>{
      calls++;
      assert.equal(endpoint,'https://api.telegram.org/botmock-token/sendMessage');
      assert.equal(init.method,'POST');
      assert.equal(init.redirect,'manual');
      const body=JSON.parse(init.body);
      assert.equal(body.chat_id,env.ID_CHAT);
      assert.ok(body.text.includes(contact) && body.text.includes(lead.name.trim()) && body.text.includes('Sorbium'));
      assert.ok(body.text.includes({en:'English',uk:'Українська',ru:'Русский'}[lang]));
      assert.equal(body.parse_mode,undefined);
      assert.equal(body.link_preview_options.is_disabled,true);
      return ok();
    });
    assert.equal(calls,1);assert.equal(r.status,200);
    assert.deepEqual(await r.json(),{delivered:true});
    assert.equal(r.headers.get('Cache-Control'),'no-store');
  }
});
test('no Telegram request for bad input, unrelated origins, missing secrets or throttled traffic',async()=>{
  let calls=0;
  for (const [req,status,vars=env] of [
    [request(lead,{Origin:'https://other.invalid'}),403],
    [request(lead,{'Content-Type':'text/plain'}),415],
    [request(),503,{}],
    [request('!'),400],[request('x'.repeat(4100)),413],[request(null),400],
    [request({...lead,website:'spam'}),400],[request({...lead,lang:'__proto__'}),400],
    [request({...lead,name:'Line\nInjected'}),400],[request({...lead,contact:'bad'}),400],
    [request(),429,{...env,LEAD_LIMITER:{limit:async()=>({success:false})}}]
  ]){
    const r=await handle(req,vars,async()=>{calls++;return ok()});
    assert.equal(r.status,status);assert.deepEqual(await r.json(),{delivered:false});
  }
  assert.equal(calls,0);
});
test('no false success or automatic resend on Telegram error, malformed result, or timeout',async()=>{
  for(const [send,expected] of [
    [()=>Response.json({ok:false}),502],[()=>Response.json({ok:true}),502],
    [()=>Response.json({ok:true,result:{message_id:10}},{status:307,headers:{Location:"https://elsewhere.invalid/"}}),502],
    [()=>new Response('bad gateway',{status:502}),502],[()=>new Response('',{status:429}),429],
    [()=>{throw new DOMException('Timeout','TimeoutError')},502]
  ]){
    let count=0;
    const r=await handle(request(),env,async()=>{count++;return send()});
    assert.equal(count,1);assert.equal(r.status,expected);assert.deepEqual(await r.json(),{delivered:false});
  }
});
