// Detailed cold-room calculator, shown in the account to signed-in visitors with a phone number.
const {products, limits, thicknesses, defaults, load} = coldroom
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const fmt = (v, digits = 1) => {
  const text = v.toLocaleString('en-US',{maximumFractionDigits:digits}).replace('-','−')
  return en ? text : text.replace(/,/g,' ').replace('.',',')
}
const kw = t('კვტ','kW'), m = t('მ','m'), kg = t('კგ','kg'), hours = t('სთ','h')
// id, label
const numbers = [
  ['L',t('სიგრძე','Length')+', '+m],['W',t('სიგანე','Width')+', '+m],['H',t('სიმაღლე','Height')+', '+m],
  ['ti',t('შენახვის ტემპერატურა','Storage temperature')+', °'],
  ['tp',t('შემოსული პროდუქტის ტემპერატურა','Incoming product temperature')+', °'],
  ['day',t('დღეში შემოდის','Arrives per day')+', '+kg],['stock',t('სულ ინახება','Total stored')+', '+kg],
  ['hrs',t('გაგრილების დრო','Cooling time')+', '+hours],['man',t('ადამიანის მუშაობა დღეში','People working per day')+', '+hours],
  ['lit',t('განათება დღეში','Lighting per day')+', '+hours],['run',t('აგრეგატის მუშაობა დღეში','Unit running per day')+', '+hours],
  ['safe',t('მარაგი','Safety margin')+', %']
]
const derived = ['ti','tp','day','stock','mm','run']
const input = id => {
  const [,label] = numbers.find(n => n[0] === id)
  return `<label>${label}<input id="c-${id}" inputmode="${id[0] === 't' ? 'text' : 'decimal'}" maxlength="10" autocomplete="off"></label>`
}
const select = (id, label, options) => `<label class="all">${label}<select id="c-${id}">${options.map(([v,text]) => `<option value="${v}">${text}</option>`).join('')}</select></label>`

export const coldroomHtml = `<h2>${t('სამაცივრო საკნის დეტალური კალკულატორი','Detailed cold-room calculator')}</h2>
  <div class="calc-grid"><form id="coldroom" novalidate>
    <div class="fields three">${input('L')}${input('W')}${input('H')}</div>
    <div class="fields">${select('prod',t('პროდუქტი','Product'),Object.entries(products).map(([id,p]) => [id,p[en?1:0]]))}
      ${input('ti')}${input('tp')}${input('day')}${input('stock')}
      ${select('place',t('სად დგას საკანი','Where the room stands'),[['25',t('შენობაში, გრილ სივრცეში','Indoors, cool space')],['32',t('შენობაში, კონდიციონერის გარეშე','Indoors, no air conditioning')],['35',t('ცხელ სამზარეულოში','In a hot kitchen')],['35s',t('გარეთ, მზეზე','Outdoors, in the sun')]])}
      ${select('door',t('კარი რამდენად ხშირად იღება','How often the door opens'),[['1',t('იშვიათად','Rarely')],['2',t('ჩვეულებრივად','Normally')],['3',t('ძალიან ხშირად','Very often')]])}</div>
    <details><summary>${t('დამატებითი მონაცემები','More settings')}</summary><div class="fields">
      ${select('mm',t('პანელის სისქე, მმ','Panel thickness, mm'),thicknesses.map(v => [v,v]))}
      ${select('floor',t('იატაკი','Floor'),[['1',t('თბოიზოლაციით','Insulated')],['0',t('თბოიზოლაციის გარეშე','Not insulated')]])}
      ${input('hrs')}${input('man')}${input('lit')}${input('run')}${input('safe')}</div></details>
    <button type="button" class="text-button" id="c-reset">${t('საწყისი მონაცემები','Reset')}</button>
  </form>
  <div class="calc-result"><p>${t('საჭირო სამაცივრო სიმძლავრე','Required refrigeration capacity')}</p>
    <strong id="c-kw" role="status"></strong><p id="c-warn"></p><div id="c-out"></div>
    <div id="c-price"><h3>${t('ხარჯთაღრიცხვა','Cost estimate')}</h3><div id="c-sum" role="status"></div>
    <button type="button" class="btn" id="c-ask">${t('ფასის დათვლა','Calculate the price')}</button></div></div></div>`

// estimate(room, done) asks the server for the price of the entered room.
export function startColdroom(room = {}, estimate) {
  const $ = id => document.getElementById('c-'+id)
  let own = {}, entered
  const read = id => {
    const text = $(id).value.trim().replace(',','.').replace('−','-')
    return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : NaN
  }
  function fill() {
    const size = {L:read('L'),W:read('W'),H:read('H')}
    const given = id => own[id] && !Number.isNaN(read(id)) ? read(id) : undefined
    const base = defaults({...size,prod:$('prod').value,ti:given('ti'),stock:given('stock')})
    for (const id of derived) if (!own[id] && !Number.isNaN(base[id])) $(id).value = base[id]
  }
  function update() {
    fill()
    let problem = ''
    const x = {prod:$('prod').value,to:parseInt($('place').value),sun:$('place').value.endsWith('s'),
      door:Number($('door').value),mm:Number($('mm').value),floor:$('floor').value === '1'}
    for (const [id,label] of numbers) {
      const [min,max] = limits[id]
      x[id] = read(id)
      const valid = x[id] >= min && x[id] <= max
      $(id).setAttribute('aria-invalid',!valid)
      if (!valid) problem ||= `${label}: ${t(`მიუთითეთ რიცხვი ${fmt(min)}-დან ${fmt(max)}-მდე.`,`enter a number from ${fmt(min)} to ${fmt(max)}.`)}`
    }
    $('warn').textContent = problem
    $('out').replaceChildren()
    // A price belongs to one set of inputs, so any change clears it.
    entered = problem ? null : x
    $('sum').replaceChildren()
    $('price').hidden = !!problem
    $('ask').hidden = false
    if (problem) { $('kw').textContent = '—'; return }
    const r = load(x), notes = []
    if (r.freezes) notes.push(t('პროდუქტი აქ იყინება. ამას ჩვეულებრივ ცალკე საყინულე დანადგარი სჭირდება.','The product freezes here. That usually needs a separate freezing unit.'))
    if (x.ti < 0 && !x.floor) notes.push(t('ნულს ქვემოთ იატაკის თბოიზოლაცია აუცილებელია.','Below zero the floor must be insulated.'))
    $('warn').textContent = notes.join(' ')
    $('kw').textContent = fmt(r.kw)+' '+kw
    const names = {wall:t('კედლები, ჭერი, იატაკი','Walls, ceiling, floor'),air:t('კარიდან შემოსული ჰაერი','Air through the door'),
      prod:t('პროდუქტის გაგრილება','Cooling the product'),work:t('ადამიანები და განათება','People and lighting'),fan:t('ვენტილატორი და გალღობა','Fans and defrost')}
    const list = [[t('საიზოლაციო პანელი','Insulated panels')+`, ${x.mm} ${t('მმ','mm')}`,fmt(r.panels)+' '+m+'²'],
      [t('სამაცივრე კარი','Cold-room door'),'1 '+t('ცალი','pc')],
      [t('სამაცივრე აგრეგატი','Refrigeration unit'),fmt(r.kw)+' '+kw],
      [t('ჰაერგამაგრილებელი','Air cooler'),fmt(r.kw)+' '+kw],
      [t('დუღილის ტემპერატურა, დაახლოებით','Evaporating temperature, about'),fmt(x.ti-8)+'°']]
    $('out').innerHTML = `<h3>${t('საიდან მოდის სითბო','Where the heat comes from')}</h3>
      ${Object.entries(r.heat).sort((a,b) => b[1]-a[1]).map(([id,v]) => `<div class="heat"><span>${names[id]}</span><b>${Math.round(v/r.total*100)}%</b><progress max="100" value="${v/r.total*100}" aria-hidden="true"></progress></div>`).join('')}
      <h3>${t('რა დაგჭირდებათ','What you will need')}</h3>
      <dl>${list.map(([a,b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>
      <p>${t('წინასწარი შეფასებაა. პანელის ფართობი შიდა ზომებით არის დათვლილი. საბოლოო არჩევანსა და ფასს ინჟინერი დაადასტურებს.','Preliminary estimate. Panel area uses the internal dimensions. An engineer confirms the final selection and price.')}</p>`
  }
  function reset(size = {}) {
    own = {}
    const start = {L:5,W:4,H:3,prod:'mix',place:'32',door:'2',floor:'1',hrs:24,man:2,lit:4,safe:10}
    for (const id in start) $(id).value = start[id]
    for (const id of ['L','W','H']) if (size[id] > 0) $(id).value = size[id]
    if (Object.hasOwn(products,size.prod)) $('prod').value = size.prod
    update()
  }
  document.getElementById('coldroom').addEventListener('input', event => {
    const id = event.target.id.slice(2)
    if (id === 'prod') for (const key of ['ti','tp','mm','run']) delete own[key]
    else if (derived.includes(id)) own[id] = event.target.value.trim() !== ''
    update()
  })
  document.getElementById('coldroom').onsubmit = event => event.preventDefault()
  $('ask').onclick = () => {
    const asked = entered
    estimate(asked, ({estimate:sum}) => {
      if (asked !== entered) return
      $('ask').hidden = true
      const units = {m2:m+'²',kw,pc:t('ცალი','pc')}
      $('sum').innerHTML = sum ? `<dl>${sum.lines.map(line => `<dt></dt><dd>${fmt(line.quantity)} ${units[line.unit]}</dd>`).join('')}
        <dt class="sum">${t('სულ, დაახლოებით','Total, approximately')}</dt><dd class="sum">${fmt(sum.total)} ₾</dd></dl>
        <p>${t('საბოლოო ფასს ინჟინერი ობიექტის ნახვის შემდეგ დაადასტურებს.','An engineer confirms the final price after seeing the site.')}</p>`
        : `<p>${t('ასეთი საკნის ფასს ინჟინერი ინდივიდუალურად დაითვლის. დაგვიკავშირდით.','An engineer prices a room like this individually. Please contact us.')}</p>`
      sum?.lines.forEach((line, i) => { $('sum').querySelectorAll('dt')[i].textContent = en && line.en || line.name })
    })
  }
  $('reset').onclick = () => reset()
  reset(room)
}
