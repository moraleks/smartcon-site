import {test} from 'node:test'
import assert from 'node:assert/strict'
import solar from '../assets/smartcon/solar.js'
import {calculators} from '../lib/calculators.mjs'
import {clean as cleanPrices,defaults as coldItems,estimate} from '../lib/estimate.mjs'
import {solarDefaults,solarEstimate} from '../lib/solar-price.mjs'
import coldroom from '../assets/smartcon/coldroom.js'
globalThis.solar = solar
const {solarReport} = await import('../assets/smartcon/solar-report.js')
const {cities,choices,limits,defaults,load,annual,valid} = solar
const calc = extra => load(defaults(extra))
const near = (a,b,part = .001) => assert.ok(Math.abs(a/b-1) < part,`${a} is not near ${b}`)

test('the output matches PVGIS at the reference position',()=>{
  for (const [city,[,,,months]] of Object.entries(cities)) {
    const r = calc({city,tilt:35,use:2000})
    r.months.forEach(([made],i) => near(made,months[i]*r.kwp))
  }
})
test('the best tilt and the loss in other positions are plausible',()=>{
  const at = (dir,tilt) => annual({city:'tbilisi',shade:'none',loss:14,dir,tilt})
  const best = Array.from({length:91},(_,i) => i).sort((a,b) => at('s',b)-at('s',a))[0]
  assert.ok(best >= 32 && best <= 38,best)
  near(at('e',30),at('w',30))
  near(at('ew',20),at('e',20))
  const order = ['s','se','e','ne','n'].map(dir => at(dir,30))
  assert.deepEqual(order,[...order].sort((a,b) => b-a))
})
test('energy is neither lost nor created',()=>{
  for (const profile of choices.profile) for (const season of choices.season) {
    const r = calc({profile,season,user:'home'})
    near(r.own+r.sold,r.made)
    near(r.own+r.bought,r.used)
    near(r.used,6000)
    const stored = calc({profile,season,bat:5})
    assert.ok(stored.own > r.own && stored.own+stored.sold < stored.made)
  }
})
test('self-sufficiency is near the usual figures for homes',()=>{
  // 1 kWp for each MWh of use: about 30% without a battery, about 60% with 1 kWh of battery
  const home = {use:5000/12,kw:5,watt:500}
  const share = r => r.own/r.used
  assert.ok(share(calc(home)) > .24 && share(calc(home)) < .36)
  assert.ok(share(calc({...home,bat:5})) > .52 && share(calc({...home,bat:5})) < .68)
})
test('each input moves the output the right way',()=>{
  const base = {use:1000,kw:10}, {made} = calc(base)
  for (const extra of [{shade:'mid'},{dir:'n'},{loss:20},{city:'batumi'}]) assert.ok(calc({...base,...extra}).made < made,JSON.stringify(extra))
})
// Test numbers, not real prices
const prices = {panel:900,inverter:400,pitched:200,flat:300,ground:350,work:500,project:1000,battery:800}
const items = extra => cleanPrices(Object.entries({...prices,...extra}).map(([id,price]) => ({rule:'solar',id,price})))
test('the station price follows its parts and stays private',()=>{
  const x = defaults({use:1000,kw:11.6}), r = load(x), offer = solarEstimate(x,items())
  assert.equal(offer.total,Math.round((11.6*1600+r.inverter*400+1000)/10)*10)
  near(solarEstimate({...x,place:'flat'},items()).total-offer.total,1160,.01)
  near(solarEstimate({...x,bat:10},items()).total-offer.total,8000,.01)
  assert.doesNotMatch(JSON.stringify(offer),/price|panel|work/)
})
test('without a needed price the savings remain and an engineer prices the station',()=>{
  const x = defaults({use:1000})
  for (const list of [[],items({work:null})]) {
    const offer = solarEstimate(x,list)
    assert.equal(offer.total,null)
    assert.ok(offer.saved > 0 && offer.earned > 0 && offer.lifetime > 0 && !('balance' in offer))
  }
  assert.ok(solarEstimate(x,items({battery:null})).total)
  assert.equal(solarEstimate({...x,bat:5},items({battery:null})).total,null)
})
test('the tariff follows the place, the customer and the monthly use',()=>{
  const paid = x => { const input = defaults(x); return solarEstimate(input,[]).saved/load(input).own*100 }
  near(paid({use:300}),24.05,.01)
  near(paid({use:500}),28.54,.01)
  near(paid({use:500,city:'batumi'}),28.23,.01)
  near(paid({use:500,user:'business'}),35.26,.01)
  near(solarEstimate(defaults({}),items({homeT3:57.08})).saved,2*solarEstimate(defaults({}),[]).saved,.01)
})
test('the balance crosses zero at the payback time',()=>{
  const x = defaults({use:3000,user:'business'}), offer = solarEstimate(x,items()), i = Math.floor(offer.payback)
  assert.ok(offer.balance[i] < 0 && offer.balance[i+1] >= 0 && offer.rate > 0)
  assert.ok(Math.abs(offer.balance.at(-1)+offer.total-offer.lifetime) <= 1)
  assert.equal(solarEstimate(x,items({panel:1e5})).payback,null)
})
test('solar prices are checked and leave the cold-room estimate alone',()=>{
  for (const bad of [{id:'toString',price:1},{id:'panel',price:-1},{id:'panel',price:'5'},{id:'care',price:21},{price:1}]) assert.equal(cleanPrices([{rule:'solar',...bad}]),null)
  assert.ok(Object.keys(solarDefaults).every(id => cleanPrices([{rule:'solar',id,price:1}])))
  const base = {L:5,W:4,H:3,prod:'mix'}, room = {...coldroom.defaults(base),...base}
  const cold = cleanPrices([{rule:'panel',type:'wall',grade:'standard',size:80,price:10},...coldItems.map(i => ({...i,price:10}))])
  assert.ok(estimate(room,cold))
  assert.deepEqual(estimate(room,[...cold,...items()]),estimate(room,cold))
})
test('the suggested station covers the chosen share and fits the area',()=>{
  const r = calc({use:1000,cover:100})
  assert.ok(r.made >= r.used && r.made-r.used < r.specific*.58)
  const small = calc({use:1000,area:20})
  assert.ok(small.space <= 20 && small.panels === small.room)
  assert.ok(valid(defaults({use:200000,cover:200})))
  assert.ok(valid(defaults({use:10,cover:10,watt:250})))
})
test('the server keeps only known inputs in the allowed ranges',()=>{
  const x = defaults({}), {clean} = calculators.solar
  assert.deepEqual(clean({...x,extra:1}),clean(x))
  for (const [id,[min,max]] of Object.entries(limits)) for (const v of [min-1,max+1,'5',NaN,null]) assert.equal(clean({...x,[id]:v}),null,id)
  for (const id of Object.keys(choices)) for (const v of ['toString',['s'],undefined]) assert.equal(clean({...x,[id]:v}),null,id)
  assert.equal(clean(null),null)
})
test('the report covers every option without Latin letters in Georgian',()=>{
  for (const [id,list] of Object.entries(choices)) for (const v of list) for (const list of [null,[],items(),items({panel:1e5})]) for (const en of [true,false]) {
    const input = defaults({[id]:v,bat:list ? 5 : 0,area:10,kw:8})
    const report = solarReport({input,result:load(input),estimate:list ? solarEstimate(input,list) : undefined,date:0},en)
    for (const {rows} of report.sections) for (const [label,value] of rows) assert.ok(label && (typeof value === 'string' ? value : Number.isFinite(value)),label)
    if (!en) assert.doesNotMatch([report.title,...report.headline,...report.warnings,...report.notes,...report.sections.flatMap(s => [s.title,...s.rows.flatMap(row => row.slice(0,3))])].join(' '),/[a-z]/i)
  }
})
