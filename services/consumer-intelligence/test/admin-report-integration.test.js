import test from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { ingestBatch } from '../src/collector.js'
import { migrate } from '../src/migrate.js'
import { adminReport, reportScope, accountActivity } from '../src/admin-report.js'

const url=new URL(process.env.CI_TEST_DATABASE_URL)
if(url.hostname!=='127.0.0.1'||!['55432','55433'].includes(url.port)||url.pathname!=='/nomenu_ci_test')throw new Error('Dedicated local test DB only')
test('real SQL: event scope, ordered exposure, same-beer TAP, global visits and private output',async()=>{
  const admin=new pg.Pool({connectionString:url.toString()})
  const database='nomenu_ci_test_'+randomUUID().replaceAll('-','')
  await admin.query(`CREATE DATABASE "${database}"`);await admin.end();url.pathname='/'+database
  const pool=new pg.Pool({connectionString:url.toString()})
  try{
    await migrate(pool)
    const now=Date.now(),at=ms=>new Date(now+ms).toISOString(),install=randomUUID(),session=randomUUID(),tenant=randomUUID(),product=randomUUID(),instance=randomUUID(),item='card'
    const consumer={venue_experiences:[1,2].map(i=>({id:randomUUID(),user_key:'secret-user',tenant_id:tenant,product_id:product,source_drink_id:randomUUID(),created_at:at(-2000+i),first_drank_at:at(-2000+i)}))}
    for(const [scope,payload] of [['catalog',{active_cycles:[{tenant_id:tenant,tenant_name:'Test bar',tenant_slug:'test-bar'}]}],['consumer',consumer]])await pool.query('INSERT INTO ci.projections(scope,generation,source_as_of,digest,payload) VALUES($1,$2,$3,$4,$5)',[scope,randomUUID(),at(-1000),'digest',payload])
    async function event(name,offset,application='taplist'){
      await pool.query(`INSERT INTO ci.events(event_id,installation_id,session_id,occurred_at,received_at,raw,enrichment,identity_state,resolved_user_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[randomUUID(),install,session,at(offset),at(offset+1000),{event_name:name,feed:{feed_instance_id:instance,item_id:item}}, {client:{application},mode:'for_you',surface:'home',ranking_version:'test',tenant_id:tenant,product_id:product},'resolved','secret-user'])
    }
    await event('feed_item_impression',-10000);await event('feed_item_opened',-8000);await event('beer_opened',-5000,'miniprogram')
    const scope=reportScope(new URLSearchParams('days=7&application=taplist'),now)
    const report=await adminReport(pool,scope)
    assert.equal(report.summary.events,2);assert.equal(report.feed[0].impressions,1);assert.equal(report.feed[0].opened_after_impression,1)
    assert.equal(report.feed_taps[0].identified_clicks,1);assert.equal(report.feed_taps[0].matched_taps,2);assert.equal(report.feed_taps[0].clicks_with_tap,1)
    assert.equal(report.business.taps.records,2);assert.equal(report.business.assisted,null)
    assert.equal(report.venues[0].name,'Test bar')
    for(const secret of [install,session,'secret-user',instance])assert.ok(!JSON.stringify(report).includes(secret))
    assert.equal(report.beers[0].product_id,product)
    assert.equal(report.cities[0].city,'unknown')
    await pool.query('INSERT INTO ci.assisted_visit_projection VALUES(true,$1,$2,$1,$3)',[at(-1000),randomUUID(),{visits:[{user_key:'secret-user',evidence:[{event_id:'secret-evidence'}],tenant_id:tenant,first_tap_created_at:at(-2000),tap_count:2,matched_windows:{'24h':false,'48h':true,'72h':true}}]}])
    await pool.query(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='ci_api') THEN CREATE ROLE ci_api; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='ci_worker') THEN CREATE ROLE ci_worker; END IF; END $$`)
    await pool.query(await readFile(new URL('../db/runtime-grants.sql',import.meta.url),'utf8'))
    const client=await pool.connect()
    try {
      await client.query('SET ROLE ci_api')
      await assert.rejects(client.query('SELECT * FROM ci.assisted_visit_projection'),e=>e.code==='42501')
      const restrictedPool={connect:async()=>({query:(...args)=>client.query(...args),release:()=>{}})}
      const restricted=await adminReport(restrictedPool,scope)
      assert.deepEqual(restricted.business.assisted,{'24':0,'48':1,'72':1})
      assert.equal(restricted.business.venues[0].taps,2)
      assert.ok(!JSON.stringify(restricted).includes('secret-user'))
      assert.ok(!JSON.stringify(restricted).includes('secret-evidence'))
    } finally { await client.query('RESET ROLE');client.release() }
    // Click before impression is not an exposed-item conversion.
    await pool.query("UPDATE ci.events SET occurred_at=$1 WHERE raw->>'event_name'='feed_item_impression'",[at(-7000)])
    assert.equal((await adminReport(pool,scope)).feed[0].opened_after_impression,0)
    // Actual collector + SQL: midnight, duplicates, anonymous, opt-in rollout,
    // same identifier in separate channels, same account across channels.
    const clock=Date.parse('2026-11-18T04:00:00Z'), visitInstall=randomUUID(), visitSession=randomUUID()
    async function visit(app,time,environment='release',language) {
      const event={event_id:randomUUID(),event_name:'consumer_visit',schema_version:1,
        occurred_at:time,session_started_at:time,session_id:visitSession,environment,...(language&&{language})}
      const batch={batch_id:randomUUID(),installation_id:visitInstall,client:{application:app,platform:'test',app_version:'test'},events:[event]}
      const accepted=await ingestBatch(pool,batch,clock)
      assert.equal(accepted.accepted.length,1)
      assert.equal((await ingestBatch(pool,batch,clock)).duplicates.length,1)
      return event.event_id
    }
    await visit('miniprogram','2026-11-17T15:59:59Z','release','zh')
    const one=await visit('miniprogram','2026-11-17T16:00:00Z','release','en')
    await visit('miniprogram','2026-11-18T01:00:00Z','release','en')
    const two=await visit('taplist','2026-11-18T02:00:00Z','release','zh')
    await visit('consumer_web','2026-11-18T02:00:00Z')
    await visit('taplist','2026-11-18T03:00:00Z','develop')
    await pool.query("UPDATE ci.events SET resolved_user_key='shared-account',identity_state='resolved' WHERE event_id=ANY($1::uuid[])",[ [one,two] ])
    const today=await adminReport(pool,reportScope(new URLSearchParams('days=1'),clock))
    assert.deepEqual(today.visits.summary,{opens:0,menu_opens:0,actions:0,engaged_visitors:0,visitors:3,sessions:3,accounts:1,english_visitors:1,english_sessions:1,english_accounts:1,unknown_language_sessions:1})
    const account=await accountActivity(pool,'shared-account',clock)
    assert.equal(account.channels.length,2)
    assert.ok(!JSON.stringify(account).includes('shared-account'))
    assert.ok(!JSON.stringify(account).includes(visitInstall))
    assert.equal(today.visits.daily.length,1);assert.equal(today.visits.daily[0].day,'2026-11-18')
    assert.equal(today.visits.channels.length,3)
    assert.equal(today.visits.channels.find(x=>x.channel==='consumer_web').accounts,0)
    assert.ok(!JSON.stringify(today.visits).includes(visitInstall))
    assert.ok(!JSON.stringify(today.visits).includes('shared-account'))
    const mini=await adminReport(pool,reportScope(new URLSearchParams('days=7&application=miniprogram'),clock))
    assert.equal(mini.visits.daily.length,2);assert.equal(mini.visits.summary.visitors,1)
    // New release behavior without a visit marker still belongs in the daily denominator.
    const actionInstall=randomUUID(),actionSession=randomUUID()
    const activity={event_id:randomUUID(),event_name:'consumer_action',schema_version:1,environment:'release',
      action:'tap_succeeded',created_drink:false,created_venue:false,session_id:actionSession,
      session_started_at:'2026-11-18T03:00:00Z',occurred_at:'2026-11-18T03:00:00Z'}
    const batch={batch_id:randomUUID(),installation_id:actionInstall,client:{application:'taplist',platform:'test',app_version:'test'},events:[activity]}
    assert.equal((await ingestBatch(pool,batch,clock)).accepted.length,1)
    assert.equal((await ingestBatch(pool,batch,clock)).duplicates.length,1)
    batch.events=[{...activity,event_id:randomUUID(),event_name:'consumer_open'}];delete batch.events[0].action;delete batch.events[0].created_drink;delete batch.events[0].created_venue
    assert.equal((await ingestBatch(pool,batch,clock)).accepted.length,1)
    batch.events=[{...activity,event_id:randomUUID(),environment:'develop'}]
    assert.equal((await ingestBatch(pool,batch,clock)).accepted.length,1)
    const enriched=await adminReport(pool,reportScope(new URLSearchParams('days=1'),clock))
    assert.equal(enriched.visits.summary.visitors,4)
    assert.equal(enriched.visits.summary.opens,1)
    assert.equal(enriched.visits.summary.actions,1)
    assert.equal(enriched.visits.summary.engaged_visitors,1)
    assert.equal(enriched.visits.behaviors[0].action,'tap_succeeded')
    assert.equal(enriched.visits.behaviors[0].events,1)
    assert.ok(!JSON.stringify(enriched.visits).includes(actionInstall))
    // Entry attribution uses only the recorded tenant, with catalog slug enrichment.
    const uncatalogued=randomUUID()
    for (const tenantId of [tenant,tenant,uncatalogued,null]) {
      batch.events=[{event_id:randomUUID(),event_name:'consumer_entry',schema_version:1,
        environment:'release',action:'code_resolved',source:'qr',placement:'venue',
        ...(tenantId ? {tenant_id:tenantId} : {}),session_id:actionSession,
        session_started_at:'2026-11-18T03:00:00Z',occurred_at:'2026-11-18T03:00:00Z'}]
      assert.equal((await ingestBatch(pool,batch,clock)).accepted.length,1)
    }
    const entries=(await adminReport(pool,reportScope(new URLSearchParams('days=1'),clock))).visits.entries
    assert.equal(entries.find(x=>x.tenant_id===tenant).tenant_slug,'test-bar')
    assert.equal(entries.find(x=>x.tenant_id===tenant).events,2)
    assert.equal(entries.find(x=>x.tenant_id===uncatalogued).tenant_slug,null)
    assert.equal(entries.find(x=>x.action==='code_resolved'&&!x.tenant_id).tenant_slug,null)
    assert.equal(entries.find(x=>x.action==='consumer_open').events,1)
    const noHistory=await adminReport(pool,reportScope(new URLSearchParams('days=1'),Date.parse('2026-11-01T04:00:00Z')))
    assert.deepEqual(noHistory.visits.daily,[])
    const empty=await adminReport(pool,reportScope(new URLSearchParams('application=unknown'),now))
    assert.equal(empty.summary.events,0);assert.equal(empty.summary.delay_p95,null);assert.equal(empty.feed.length,0)
    // The same isolated DB verifies the additive public QR resolver contract.
    await pool.query(`CREATE TABLE public.tenants(id uuid PRIMARY KEY,slug text,status text,is_public_visible boolean);
      CREATE TABLE public.tenant_qr_links(tenant_id uuid,tenant_slug text,qr_code text,placement text,version int,enabled boolean);
      DO $$ BEGIN
        IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
        IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
      END $$`)
    await pool.query("INSERT INTO public.tenants VALUES($1,'test-bar','active',true)",[tenant])
    await pool.query("INSERT INTO public.tenant_qr_links VALUES($1,'test-bar','ABCDEFG2','venue',1,true)",[tenant])
    const migration=await readFile(new URL('../../../supabase/migrations/20261126000601_resolve_public_qr_link_tenant_id.sql',import.meta.url),'utf8')
    await pool.query(migration);await pool.query(migration)
    const resolve=async code=>(await pool.query('SELECT public.resolve_public_qr_link($1) AS result',[code])).rows[0].result
    const valid=await resolve(' abcdefg2 ')
    assert.deepEqual(valid,{ok:true,tenant_id:tenant,tenant_slug:'test-bar',qr_code:'ABCDEFG2',placement:'venue',version:1})
    assert.deepEqual(await resolve('bad'),{ok:false,code:'bad_request'})
    assert.deepEqual(await resolve('ABCDEFG3'),{ok:false,code:'not_found'})
    for (const [table,column,value,restore] of [
      ['tenants','is_public_visible',false,true],['tenants','status','inactive','active'],
      ['tenant_qr_links','enabled',false,true],['tenant_qr_links','placement','table','venue'],
      ['tenant_qr_links','tenant_slug','wrong-slug','test-bar'],
    ]) {
      await pool.query(`UPDATE public.${table} SET ${column}=$1`,[value])
      assert.deepEqual(await resolve('ABCDEFG2'),{ok:false,code:'not_found'})
      await pool.query(`UPDATE public.${table} SET ${column}=$1`,[restore])
    }
    const anonymous=await pool.connect()
    try {
      await anonymous.query('SET ROLE anon')
      assert.equal((await anonymous.query("SELECT public.resolve_public_qr_link('ABCDEFG2') AS result")).rows[0].result.tenant_id,tenant)
      await assert.rejects(anonymous.query('SELECT * FROM public.tenant_qr_links'),e=>e.code==='42501')
    } finally {await anonymous.query('RESET ROLE');anonymous.release()}
  }finally{await pool.end()}
})
