// Detailed cold-room calculator, shown in the account to signed-in visitors with a phone number.
import {number} from './office.js'
import {words, warnings, needs, energyUse} from './coldroom-report.js'
import {downloadHtml, bindDownloads} from './download.js'
import {saveHtml, bindSave} from './save-result.js'
import {calculators, electricityTariff} from './results.js'
const {products, limits, thicknesses, defaults, load, usage} = coldroom
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const fmt = v => number(v,en)
const w = words(en)
const {kw, m, numbers} = w
const derived = ['tp','day','stock','mm','run']
// Room temperatures to choose from. A product starts at the nearest one that is not warmer than it needs.
const temperatures = [5,0,-2,-15,-18,-20]
const degrees = v => (v > 0 ? '+' : v < 0 ? '−' : '')+fmt(Math.abs(v))+' °C'
const suited = prod => temperatures.find(v => v <= products[prod][2]) ?? temperatures.at(-1)
const input = id => {
  const [,label,unit] = numbers.find(n => n[0] === id)
  return `<label>${label}, ${unit}<input id="c-${id}" inputmode="${id[0] === 't' ? 'text' : 'decimal'}" maxlength="10" autocomplete="off"></label>`
}
const select = (id, label, options, width = 'all') => `<label class="${width}">${label}<select id="c-${id}">${options.map(([v,text]) => `<option value="${v}">${text}</option>`).join('')}</select></label>`

export const coldroomHtml = `<h2>${t('სამაცივრო საკნის დეტალური კალკულატორი','Detailed cold-room calculator')}</h2>
  <div class="calc-grid"><form id="coldroom" novalidate>
    <div class="fields three">${input('L')}${input('W')}${input('H')}</div>
    <div class="fields">${select('prod',w.product,Object.entries(products).map(([id,p]) => [id,p[en?1:0]]))}
      ${select('ti',numbers.find(n => n[0] === 'ti')[1],temperatures.map(v => [v,degrees(v)]),'half')}${input('tp')}${input('day')}${input('stock')}
      ${select('place',w.place,w.places)}
      ${select('door',w.door,w.doors)}
      ${select('grade',w.grade,w.grades)}
      ${select('mm',w.panel+', '+w.mm,thicknesses.map(v => [v,v]))}
      ${select('floor',w.floor,w.floors)}
      ${input('hrs')}${input('man')}${input('lit')}${input('run')}${input('safe')}</div>
    <button type="button" class="text-button" id="c-reset">${t('საწყისი მონაცემები','Reset')}</button>
  </form>
  <div class="calc-result"><p>${w.capacity}</p>
    <strong id="c-kw" role="status"></strong><p id="c-warn"></p><div id="c-energy"></div><div id="c-out"></div>
    <div id="c-price"><h3>${w.price}</h3><div id="c-sum" role="status"></div>
    <button type="button" class="btn" id="c-ask">${t('ფასის დათვლა','Calculate the price')}</button>
    <p id="c-hint">${t('დათვლილი ფასი შენახულ შედეგსა და ფაილშიც ჩაიწერება.','The calculated price is added to the saved result and the file.')}</p></div>
    ${saveHtml}${downloadHtml}</div></div>`

// estimate(room, done) asks the server for the price of the entered room. saved holds every input of a saved result.
export function startColdroom(room = {}, estimate, signedOut, saved) {
  const $ = id => document.getElementById('c-'+id)
  let own = {}, entered, price, seal, tariff
  const downloads = bindDownloads(document.querySelector('.calc-result'), () => [calculators.coldroom.file,
    calculators.coldroom.report({input:entered,result:load(entered),estimate:price,tariff,date:Date.now()})])
  const saving = bindSave(document.querySelector('.calc-result'), () => entered && {calculator:'coldroom',input:entered,estimate:price,seal}, signedOut)
  const read = id => {
    const text = $(id).value.trim().replace(',','.').replace('−','-')
    return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : NaN
  }
  function fill() {
    const size = {L:read('L'),W:read('W'),H:read('H')}
    if (!own.ti) $('ti').value = suited($('prod').value)
    const given = id => own[id] && !Number.isNaN(read(id)) ? read(id) : undefined
    const base = defaults({...size,prod:$('prod').value,ti:read('ti'),stock:given('stock')})
    for (const id of derived) if (!own[id] && !Number.isNaN(base[id])) $(id).value = base[id]
  }
  const rows = list => `<dl>${list.map(([label,value,unit]) => `<dt>${label}</dt><dd>${fmt(value)}${unit === '°' ? '' : ' '}${unit}</dd>`).join('')}</dl>`
  function showEnergy() {
    if (!entered) { $('energy').replaceChildren(); return }
    const {chosen,compared,costs,notes} = energyUse(entered,usage(entered),en,tariff)
    $('energy').innerHTML = `<h3>${w.energy}</h3>${rows(chosen)}<h3>${w.byThickness}</h3>
      ${costs ? `<dl class="costs">${compared.map(([label,value,unit],i) => `<dt>${label}</dt><dd>${fmt(value)} ${unit}</dd><dd>${fmt(costs[i][1])} ${costs[i][2]}</dd>`).join('')}</dl>` : rows(compared)}
      <p>${notes.join(' ')}</p>`
  }
  function update() {
    fill()
    let problem = ''
    const x = {prod:$('prod').value,to:parseInt($('place').value),sun:$('place').value.endsWith('s'),
      door:Number($('door').value),mm:Number($('mm').value),grade:$('grade').value,floor:$('floor').value === '1'}
    for (const [id,label,unit] of numbers) {
      const [min,max] = limits[id]
      x[id] = read(id)
      const valid = x[id] >= min && x[id] <= max
      $(id).setAttribute('aria-invalid',!valid)
      if (!valid) problem ||= `${label}, ${unit}: ${t(`მიუთითეთ რიცხვი ${fmt(min)}-დან ${fmt(max)}-მდე.`,`enter a number from ${fmt(min)} to ${fmt(max)}.`)}`
    }
    $('warn').textContent = problem
    $('out').replaceChildren()
    // A price belongs to one set of inputs, so any change clears it.
    entered = problem ? null : x
    price = seal = undefined
    showEnergy()
    downloads.show(!problem)
    saving.show(!problem)
    $('hint').hidden = false
    $('sum').replaceChildren()
    $('price').hidden = !!problem
    $('ask').hidden = false
    if (problem) { $('kw').textContent = '—'; return }
    const r = load(x)
    $('warn').textContent = warnings(x,r,en).join(' ')
    $('kw').textContent = fmt(r.kw)+' '+kw
    $('out').innerHTML = `<h3>${w.sources}</h3>
      ${Object.entries(r.heat).sort((a,b) => b[1]-a[1]).map(([id,v]) => `<div class="heat"><span>${w.heat[id]}</span><b>${Math.round(v/r.total*100)}%</b><progress max="100" value="${v/r.total*100}" aria-hidden="true"></progress></div>`).join('')}
      <h3>${w.needs}</h3>
      ${rows(needs(x,r,en))}
      <p>${w.preliminary}</p>`
  }
  function reset(size = {}) {
    own = {}
    const start = {L:5,W:4,H:3,prod:'mix',place:'32',door:'2',grade:'standard',floor:'1',hrs:24,man:2,lit:4,safe:10}
    for (const id in start) $(id).value = start[id]
    for (const id of ['L','W','H']) if (size[id] > 0) $(id).value = size[id]
    if (Object.hasOwn(products,size.prod)) $('prod').value = size.prod
    update()
  }
  document.getElementById('coldroom').addEventListener('input', event => {
    const id = event.target.id.slice(2)
    if (id === 'prod') for (const key of ['ti','tp','mm','run']) delete own[key]
    else if (id === 'ti') own.ti = true
    else if (derived.includes(id)) own[id] = true
    update()
  })
  // An emptied field gets its suggested value back only after the visitor leaves it, so that a new number can be typed.
  document.getElementById('coldroom').addEventListener('focusout', event => {
    const id = event.target.id.slice(2)
    if (!derived.includes(id) || event.target.value.trim()) return
    delete own[id]
    update()
  })
  document.getElementById('coldroom').onsubmit = event => event.preventDefault()
  $('ask').onclick = () => {
    const asked = entered
    estimate(asked, ({estimate:sum,seal:proof}) => {
      if (asked !== entered) return
      $('ask').hidden = true
      const units = {m2:m+'²',kw,pc:w.pc}
      price = sum
      seal = proof
      saving.show(true)
      $('hint').hidden = true
      $('sum').innerHTML = sum ? `<dl>${sum.lines.map(line => `<dt></dt><dd>${fmt(line.quantity)} ${units[line.unit]}</dd>`).join('')}
        <dt class="sum">${w.total}</dt><dd class="sum">${fmt(sum.total)} ₾</dd></dl>
        <p>${w.afterVisit}</p>`
        : `<p>${w.byEngineer}</p>`
      sum?.lines.forEach((line, i) => { $('sum').querySelectorAll('dt')[i].textContent = en && line.en || line.name })
    })
  }
  $('reset').onclick = () => reset()
  reset(room)
  // The cost appears when the tariff arrives. The rest of the page does not wait for it.
  electricityTariff().then(value => {
    tariff = value
    if ($('energy')) showEnergy()
  })
  if (saved) {
    // Results saved before this list may have another temperature.
    if (!temperatures.includes(saved.ti)) $('ti').add(new Option(degrees(saved.ti),saved.ti))
    for (const [id] of numbers) $(id).value = saved[id]
    $('prod').value = saved.prod
    $('place').value = saved.to+(saved.sun ? 's' : '')
    $('door').value = saved.door
    $('mm').value = saved.mm
    $('grade').value = saved.grade ?? 'standard'
    $('floor').value = saved.floor ? '1' : '0'
    own = Object.fromEntries(['ti',...derived].map(id => [id,true]))
    update()
  }
}
