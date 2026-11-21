import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {valid} from '../../src/schema.js'
test('beer route events require anchor and bounded source, and reject personal/location data',()=>{
 for(const event_name of ['beer_route_impression','beer_route_map_opened']){
  const event={event_id:randomUUID(),event_name,schema_version:1,occurred_at:new Date().toISOString(),session_id:randomUUID(),session_started_at:new Date().toISOString(),source:'bar_detail',selected_city_code:null,tenant_id:randomUUID()}
  assert.equal(valid('events/event.schema.json',event),true)
  assert.equal(valid('events/event.schema.json',{...event,source:'beer_detail'}),true)
  for(const change of [{tenant_id:undefined},{source:'unknown'},{latitude:31},{address:'private'},{schema_version:2}])assert.equal(valid('events/event.schema.json',{...event,...change}),false)
 }
})
