import {test} from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'

const context = vm.createContext({})
vm.runInContext(fs.readFileSync('assets/smartcon/coldroom.js','utf8'),context)
const {products,changes,defaults,load,usage,range} = context.coldroom
const room = {L:5,W:4,H:3,prod:'mix'}
const calc = extra => load({...defaults({...room,...extra}),...room,...extra})

test('air changes follow the source table',()=>{
  assert.ok(Math.abs(changes(28.3,false)-17.5)<.01)
  assert.ok(Math.abs(changes(56.6,true)-9.3)<.01)
  assert.ok(changes(1000,false)<3.9)
})
test('capacity stays near the manufacturer freezer table',()=>{
  // Side in feet (8 ft high), table capacity in BTU/h at 0 °F
  for(const [side,btu] of [[6,4522],[10,7980],[20,19842],[40,55479]]) {
    const L=side*.3048, volume=side*side*8*.0283168
    const {kw}=load({...defaults({...room,prod:'frozen'}),prod:'frozen',L,W:L,H:2.438,ti:-17.8,tp:-12.2,stock:0,
      day:side*side*8*.4536,to:35,sun:true,mm:100,run:18,man:24*volume/708,lit:24})
    const ratio=kw/(btu*.000293071)
    assert.ok(ratio>1 && ratio<1.3,side+' ft: '+ratio)
  }
})
test('each input moves the result the right way',()=>{
  const {kw}=calc()
  for(const extra of [{to:35},{door:3},{day:5000},{ti:0},{mm:60},{L:8},{run:12},{floor:false}]) assert.ok(calc(extra).kw>kw,JSON.stringify(extra))
  assert.ok(calc({prod:'frozen',tp:10}).freezes)
  assert.ok(!calc({prod:'frozen'}).freezes)
  const {heat,total}=calc()
  assert.ok(Math.abs(Object.values(heat).reduce((a,b)=>a+b)-total)<1e-9)
})
test('the public range surrounds the calculated value for every product',()=>{
  for(const prod of Object.keys(products)) {
    const [low,high]=range({...room,prod}), {kw}=calc({prod})
    assert.ok(low<kw && kw<high)
  }
})
test('electricity falls with thicker panels and stays near rated units',()=>{
  for(const prod of ['mix','frozen']) {
    const x={...defaults({...room,prod}),...room,prod,lit:0}, list=usage(x)
    for(let i=1;i<list.length;i++) assert.ok(list[i][1]<list[i-1][1])
    const {heat,total}=load(x), cop=total/(list.find(([mm])=>mm===x.mm)[1]-heat.fan)
    assert.ok(prod==='mix' ? cop>2.07 && cop<2.9 : cop>1.1 && cop<1.6,prod+': '+cop)
  }
})
