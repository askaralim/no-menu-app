import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture, validate } from './validation.js'
test('consumer activity rejects incompatible actions and private payloads',()=>{
  const base={...fixture('consumer_visit'),event_name:'consumer_open'}
  const check=x=>validate('events/event.schema.json',x).ok
  assert.equal(check(base),true)
  for(const fields of [{url:'secret'},{user_id:'secret'},{action:'menu_loaded'},{environment:'production'}]) assert.equal(check({...base,...fields}),false)
  assert.equal(check({...base,event_name:'consumer_action',action:'tap_succeeded',created_drink:false,created_venue:false}),true)
  assert.equal(check({...base,event_name:'consumer_action',action:'menu_loaded'}),false)
  assert.equal(check({...base,event_name:'consumer_entry',action:'code_visible',source:'qr',placement:'table'}),true)
  assert.equal(check({...base,event_name:'consumer_entry',action:'code_visible',placement:'arbitrary'}),false)
})
