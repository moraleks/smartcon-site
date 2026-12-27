import {test} from 'node:test'
import assert from 'node:assert/strict'
import coldroom from '../assets/smartcon/coldroom.js'
import {clean,defaults,estimate} from '../lib/estimate.mjs'

const make = extra => { const base={L:5,W:4,H:3,prod:'mix',...extra}; return {...coldroom.defaults(base),...base} }
// Test numbers, not real prices
const priced = defaults.map((item,i)=>({...item,price:[10,100,1000,5000,2,300,20,200,2000,6000,null][i]}))
const total = (room,list=priced) => estimate(room,list)?.total

test('the starting list is valid and quotes nothing',()=>{
  assert.deepEqual(clean(defaults),defaults)
  assert.equal(estimate(make(),defaults),null)
})
test('the total follows quantities, sizes and room type',()=>{
  // 94 m² of panel and 3.9 kW, so the 5 kW unit
  assert.equal(total(make()),2530)
  assert.equal(total(make({L:8,W:6})),Math.round((180*12+5400)/10)*10)
  assert.equal(total(make({L:2,W:2,H:2.4})),Math.round((27.2*12+100+1000+300)/10)*10)
  assert.equal(total(make({prod:'frozen'})),Math.round((94*22+200+2000+300)/10)*10)
  assert.equal(total(make({mm:100})),Math.round((94*22+100+1000+300)/10)*10)
  const markup=priced.map(i=>i.rule==='percent'?{...i,price:10}:i)
  assert.equal(total(make(),markup),Math.round((94*12+1400)*1.1/10)*10)
})
test('an engineer prices what the list cannot',()=>{
  assert.equal(estimate(make({L:20,W:20,H:5}),priced),null)
  assert.equal(estimate(make({mm:200}),priced),null)
  assert.equal(estimate(make({prod:'frozen',tp:10}),priced),null)
  assert.equal(estimate(make(),priced.filter(i=>i.rule!=='unit')),null)
  const cooler={...priced[2],rule:'cooler'}
  assert.equal(estimate(make({L:8,W:6}),[...priced,cooler]),null)
  assert.equal(total(make({L:2,W:2,H:2.4}),[...priced,cooler]),total(make({L:2,W:2,H:2.4}))+1000)
})
test('visitors see no prices or percentages',()=>{
  const result=estimate(make(),priced.map(i=>i.rule==='percent'?{...i,price:10}:i))
  assert.deepEqual(Object.keys(result).sort(),['lines','total'])
  for(const line of result.lines) assert.deepEqual(Object.keys(line),['name','en','quantity','unit'])
  assert.ok(!result.lines.some(l=>l.name==='ფასნამატი'))
})
test('invalid items and rooms are rejected',()=>{
  for(const bad of [{name:' '},{rule:'x'},{size:null},{price:-1},{price:'5'},{when:''},{en:null}]) assert.equal(clean([{...defaults[0],...bad}]),null,JSON.stringify(bad))
  assert.equal(clean(Array(61).fill(defaults[0])),null)
  const room=make({to:32})
  assert.ok(coldroom.valid(room))
  for(const bad of [{L:0},{L:'5'},{prod:'toString'},{to:90},{mm:81},{run:0},{sun:1},{ti:NaN}]) assert.ok(!coldroom.valid({...room,...bad}),JSON.stringify(bad))
})
