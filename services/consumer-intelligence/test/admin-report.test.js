import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from '../src/server.js'
import { reportScope, visitScope } from '../src/admin-report.js'
import { config } from './data.js'

test('report scope bounds windows and rejects ambiguous or arbitrary query parameters',()=>{
  assert.equal(reportScope(new URLSearchParams(),Date.parse('2026-11-12T00:00:00Z')).from,'2026-11-05T00:00:00.000Z')
  for(const query of ['days=90','days=7&days=30','application=anything','sql=select','from=2020']) assert.throws(()=>reportScope(new URLSearchParams(query)))
})
test('anonymous and ordinary authenticated users cannot read internal aggregates',async()=>{
  let reads=0, roleChecks=0
  const server=createServer({pool:{connect(){reads++;throw new Error('unexpected data read')}},config,
    supabase:{authorize:async token=>({token,user_key:'private'}),rpc:async(name,body,token)=>{roleChecks++;assert.equal(name,'is_super_admin');assert.equal(token,'ordinary');return false}},log:()=>{}})
  server.listen(0,'127.0.0.1');await once(server,'listening')
  try{
    const url=`http://127.0.0.1:${server.address().port}/api/internal/v1/intelligence-report`
    assert.equal((await fetch(url)).status,401)
    assert.equal((await fetch(url,{headers:{Authorization:'Bearer ordinary'}})).status,403)
    assert.equal(reads,0);assert.equal(roleChecks,1)
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})

test('admin preflight allows the configured origin without making report data public',async()=>{
  const origin='https://no-menu-app.pages.dev'
  const server=createServer({pool:{connect(){throw new Error('unexpected report query')}},
    config:{...config,corsOrigins:new Set([origin])},log:()=>{}})
  server.listen(0,'127.0.0.1');await once(server,'listening')
  try {
    const url=`http://127.0.0.1:${server.address().port}/api/internal/v1/intelligence-report?days=7&application=all`
    const preflight=await fetch(url,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}})
    assert.equal(preflight.status,204)
    assert.equal(preflight.headers.get('access-control-allow-origin'),origin)
    assert.match(preflight.headers.get('access-control-allow-headers'),/Authorization/)
    const anonymous=await fetch(url,{headers:{Origin:origin}})
    assert.equal(anonymous.status,401)
    assert.equal(anonymous.headers.get('access-control-allow-origin'),origin)
    const denied=await fetch(url,{method:'OPTIONS',headers:{Origin:'https://untrusted.example'}})
    assert.equal(denied.status,403)
    assert.equal(denied.headers.get('access-control-allow-origin'),null)
  } finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})

test('visit calendar starts at Beijing midnight and includes today, independent of legacy windows',()=>{
  const scope=reportScope(new URLSearchParams('days=7&application=consumer_web'),Date.parse('2026-11-18T04:00:00Z'))
  assert.equal(visitScope(scope).from,'2026-11-11T16:00:00.000Z')
  assert.equal(visitScope({...scope,days:1}).from,'2026-11-17T16:00:00.000Z')
  assert.equal(visitScope(scope).until,scope.until)
})

test('account activity cannot bypass admin role or accept arbitrary reference query',async()=>{
 let allowed=false, resolved=0
 const server=createServer({pool:{connect(){throw Error('must not read')}},config,
  supabase:{authorize:async token=>({token,user_key:'admin'}),rpc:async name=>{if(name==='is_super_admin')return allowed;resolved++;throw Error('must not resolve')}},log:()=>{}})
 server.listen(0,'127.0.0.1');await once(server,'listening')
 try{
  const base=`http://127.0.0.1:${server.address().port}/api/internal/v1/intelligence-report`
  assert.equal((await fetch(base+'?user_ref=0123456789abcdef',{headers:{Authorization:'Bearer test'}})).status,403)
  allowed=true
  for(const suffix of ['?user_ref=bad','?user_ref=0123456789abcdef&days=7','?user_ref=0123456789abcdef&user_ref=0123456789abcdef'])
   assert.equal((await fetch(base+suffix,{headers:{Authorization:'Bearer test'}})).status,400)
  assert.equal(resolved,0)
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
})
