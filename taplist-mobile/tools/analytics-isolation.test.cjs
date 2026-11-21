const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const compiled=ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname,'../lib/analytics.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText
function harness(ready){
 const stored=new Map();let captures=0
 class SDK { constructor(){} debug(){} ready(){return ready()} optIn(){return Promise.resolve()} capture(){captures++;throw Error('capture unavailable')} }
 const module={exports:{}}
 const mocks={
  '@react-native-async-storage/async-storage':{setItem:async(k,v)=>stored.set(k,v)},
  'expo-constants':{expoConfig:{extra:{posthogApiKey:'local-test'}}},
  'react-native':{Platform:{OS:'ios'}},'posthog-react-native':{__esModule:true,default:SDK,PostHogPersistedProperty:{}},
  '@/lib/intelligenceAnalytics':{initializeIntelligence:async()=>{},observeIntelligenceClick:()=>{},setIntelligenceCity:()=>{},setIntelligenceConsent:async()=>{}}
 }
 vm.runInNewContext(compiled,{module,exports:module.exports,require:k=>{if(!mocks[k])throw Error(k);return mocks[k]},process:{env:{}},__DEV__:false})
 return {api:module.exports,stored,get captures(){return captures}}
}
test('a permanently pending optional SDK cannot hold first-launch preference completion',async()=>{
 const h=harness(()=>new Promise(()=>{}));let done=false
 h.api.setAnalyticsEnabled(true).then(()=>done=true)
 for(let n=0;n<20;n++)await Promise.resolve()
 assert.equal(done,true);assert.equal(h.stored.get('@taplist/analytics_enabled_v1'),'1')
 assert.doesNotThrow(()=>h.api.trackEvent('beer_opened',{tenant_id:'test'}));assert.equal(h.captures,1)
})
test('SDK rejection cannot fail preference save or business tracking',async()=>{
 const h=harness(()=>Promise.reject(Error('offline')))
 await h.api.setAnalyticsEnabled(true)
 for(let n=0;n<20;n++)await Promise.resolve()
 assert.doesNotThrow(()=>h.api.trackEvent('search_completed'))
})
