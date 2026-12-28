import {test} from 'node:test'
import assert from 'node:assert/strict'
import coldroom from '../assets/smartcon/coldroom.js'
import {clean,defaults,estimate} from '../lib/estimate.mjs'

const make = extra => { const base={L:5,W:4,H:3,prod:'mix',...extra}; return {...coldroom.defaults(base),...base} }
// Test numbers, not real prices
const panel = (size,price,type='wall',grade='standard') => ({rule:'panel',type,grade,size,price})
const priced = clean([panel(120,20),panel(80,10),...defaults.map((item,i)=>({...item,price:[100,1000,5000,2,300,200,2000,6000,null][i]}))])
const unit = priced.find(i=>i.rule==='unit')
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
test('panels are priced by type, grade and thickness',()=>{
  const list=extra=>[...priced,...clean(extra)]
  // 20 m² of ceiling takes the roof panel, 74 m² of walls and floor the wall panel
  const roofed=estimate(make(),list([panel(100,30,'roof')]))
  assert.equal(roofed.total,Math.round((74*10+20*30+94*2+1400)/10)*10)
  assert.deepEqual(roofed.lines.slice(0,2).map(l=>[l.name,l.quantity,l.unit]),[['კედლის პანელი, სტანდარტული, 80 მმ',74,'m2'],['სახურავის პანელი, სტანდარტული, 100 მმ',20,'m2']])
  // Other grades and too thin panels change nothing, and an empty price means the size is not sold.
  assert.equal(total(make(),list([panel(80,1,'wall','economy'),panel(80,99,'roof','premium'),panel(50,1),panel(50,1,'roof')])),2530)
  assert.equal(total(make(),priced.filter(i=>i.size!==80)),Math.round((94*22+1400)/10)*10)
  assert.equal(estimate(make(),priced.filter(i=>i.rule!=='panel')),null)
  // The chosen grade sets the price. Without prices for it an engineer answers.
  const premium=list([panel(80,50,'wall','premium'),panel(80,70,'roof','premium')])
  assert.equal(total(make({grade:'premium'}),premium),Math.round((74*50+20*70+94*2+1400)/10)*10)
  assert.equal(total(make({grade:'standard'}),premium),2530)
  assert.equal(estimate(make({grade:'economy'}),premium),null)
  assert.ok(!coldroom.valid(make({grade:'x'})))
  // Panels in lists saved before types and grades existed
  const old={name:'სენდვიჩ-პანელი, 80 მმ',en:'Sandwich panel, 80 mm',rule:'panel',when:'all',size:80}
  assert.deepEqual(clean([{...old,price:10},{...old,size:120,price:null}]),clean([panel(80,10)]))
  for(const bad of [{type:'x'},{grade:'toString'},{size:null},{price:'5'},{price:-1}]) assert.equal(clean([{...panel(80,10),...bad}]),null,JSON.stringify(bad))
})
test('an engineer prices what the list cannot',()=>{
  assert.equal(estimate(make({L:20,W:20,H:5}),priced),null)
  assert.equal(estimate(make({mm:200}),priced),null)
  assert.equal(estimate(make({prod:'frozen',tp:10}),priced),null)
  assert.equal(estimate(make(),priced.filter(i=>i.rule!=='unit')),null)
  const cooler={...unit,rule:'cooler'}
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
  for(const bad of [{name:' '},{rule:'x'},{size:null},{price:-1},{price:'5'},{when:''},{en:null}]) assert.equal(clean([{...defaults[1],...bad}]),null,JSON.stringify(bad))
  assert.equal(clean(Array(141).fill(defaults[0])),null)
  const room=make({to:32})
  assert.ok(coldroom.valid(room))
  for(const bad of [{L:0},{L:'5'},{prod:'toString'},{to:90},{mm:81},{run:0},{sun:1},{ti:NaN}]) assert.ok(!coldroom.valid({...room,...bad}),JSON.stringify(bad))
})
