// Detailed solar station calculator, shown in the account to signed-in visitors with a phone number.
import {number} from './office.js'
import {solarWords, solarWarnings, solarStation, solarEnergy, solarMoney} from './solar-report.js'
import {downloadHtml, bindDownloads} from './download.js'
import {saveHtml, bindSave} from './save-result.js'
import {calculators} from './results.js'
const {limits, defaults, load} = solar
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const fmt = (v, digits) => number(v,en,digits)
const w = solarWords(en)
const derived = ['tilt','kw','profile'] // filled in until the visitor changes them
const optional = ['area','bat'] // empty means none
const input = (id, wide) => {
  const [,label,unit] = w.numbers.find(n => n[0] === id)
  return `<label${wide ? ' class="all"' : ''}>${label}, ${unit}<input id="s-${id}" inputmode="decimal" maxlength="10" autocomplete="off"${optional.includes(id) ? ` placeholder="${id === 'bat' ? t('არ არის','None') : t('თუ იცით','If known')}"` : ''}></label>`
}
const select = (id, wide) => {
  const [label,options] = w.choices[id]
  return `<label${wide ? ' class="all"' : ''}>${label}<select id="s-${id}">${Object.entries(options).map(([v,text]) => `<option value="${v}">${text}</option>`).join('')}</select></label>`
}

export const solarHtml = `<h2>${t('მზის სადგურის დეტალური კალკულატორი','Detailed solar calculator')}</h2>
  <div class="calc-grid"><form id="solar" novalidate>
    <h3>${t('ადგილი','Site')}</h3>
    <div class="fields">${select('city')}${select('place')}${select('dir',true)}${input('tilt')}${input('area')}${select('shade',true)}</div>
    <h3>${t('ელექტროენერგიის მოხმარება','Electricity use')}</h3>
    <div class="fields">${input('use')}${select('user')}${select('profile',true)}${select('season',true)}</div>
    <h3>${t('სადგური','Station')}</h3>
    <div class="fields">${input('cover',true)}${input('kw')}${input('bat')}</div>
    <details><summary>${t('დამატებითი მონაცემები','More settings')}</summary><div class="fields">
      ${['watt','size','loss','wear'].map(id => input(id)).join('')}</div></details>
    <button type="button" class="text-button" id="s-reset">${t('საწყისი მონაცემები','Reset')}</button>
  </form>
  <div class="calc-result"><p>${w.capacity}</p>
    <strong id="s-main" role="status"></strong><p id="s-warn"></p><div id="s-out"></div>
    <div id="s-price"><h3>${w.money}</h3><div id="s-sum" role="status"></div>
    <button type="button" class="btn" id="s-ask">${t('ფასისა და დანაზოგის დათვლა','Calculate the price and savings')}</button>
    <p id="s-hint">${t('დათვლილი ფასი შენახულ შედეგსა და ფაილშიც ჩაიწერება.','The calculated price is added to the saved result and the file.')}</p></div>
    ${saveHtml}${downloadHtml}</div></div>`

const list = rows => `<dl>${rows.map(([label,value,unit,kind]) => {
  const sum = kind === 'total' ? ' class="sum"' : ''
  return `<dt${sum}>${label}</dt><dd${sum}>${typeof value !== 'number' ? value : kind === 'percent' ? Math.round(value*100)+'%' : fmt(value)}${unit ? '\u00a0'+unit : ''}</dd>`
}).join('')}</dl>`
// A round number at or above the largest value, for the top of the scale
function top(value) {
  const step = 10**Math.floor(Math.log10(value))
  return [1,2,2.5,5,10].map(n => n*step).find(n => n >= value)
}
const bar = (x, y, width, height, name) => height < .5 ? '' :
  `<path class="${name}" d="M${x} ${y+height}v${-Math.max(0,height-3)}q0 ${-Math.min(3,height)} 3 ${-Math.min(3,height)}h${width-6}q3 0 3 ${Math.min(3,height)}v${Math.max(0,height-3)}z"/>`
const scale = (values, y) => values.map(v => `<line class="grid" x1="46" x2="400" y1="${y(v)}" y2="${y(v)}"/><text x="40" y="${y(v)+4}" text-anchor="end">${fmt(v)}</text>`).join('')
// Two bars for each month: what the station makes and what the building uses.
function monthChart(months) {
  const high = top(Math.max(...months.flat())), y = v => 170-v/high*155
  return `<h3>${w.monthly}, ${w.kwh}</h3>
    <div class="legend"><span class="key-made">${w.made}</span><span class="key-used">${w.used}</span></div>
    <svg class="chart" viewBox="0 0 400 194" role="group" aria-label="${w.monthly}">${scale([0,high/2,high],y)}${months.map(([made,used],i) => {
      const x = 48+i*29.3
      return `<g tabindex="0" role="img" data-month="${i}" aria-label="${w.months[i]}: ${w.made} ${fmt(made,0)}, ${w.used} ${fmt(used,0)}"><rect class="hit" x="${x}" y="10" width="29.3" height="182"/>
        ${bar(x+3,y(made),11,170-y(made),'made')}${bar(x+16,y(used),11,170-y(used),'used')}<text x="${x+15}" y="187" text-anchor="middle">${i+1}</text></g>`
    }).join('')}</svg><p class="chart-note" id="s-month"></p>`
}
// Money spent and saved so far, year by year
function moneyChart(balance) {
  const step = top((Math.max(0,...balance)-Math.min(...balance))/4)
  const low = Math.floor(Math.min(...balance)/step), high = Math.max(1,Math.ceil(Math.max(...balance)/step))
  const y = v => 12+(high*step-v)/((high-low)*step)*155, x = i => 58+i*13.4
  const lines = Array.from({length:high-low+1},(_,i) => (low+i)*step)
  const text = v => !v ? '0' : Math.abs(v) >= 1e4 || step >= 1e4 ? fmt(v/1000)+t(' ათ.','k') : fmt(v)
  return `<h3>${t('ჩადებული თანხის დაბრუნება, ₾','Return of the investment, ₾')}</h3>
    <svg class="chart" viewBox="0 0 400 194" role="group" aria-label="${t('დაგროვილი შედეგი წლების მიხედვით','Running balance by year')}">
      ${lines.map(v => `<line class="${v ? 'grid' : 'zero'}" x1="58" x2="396" y1="${y(v)}" y2="${y(v)}"/><text x="52" y="${y(v)+4}" text-anchor="end">${text(v)}</text>`).join('')}
      <polyline class="made-line" points="${balance.map((b,i) => x(i)+','+y(b)).join(' ')}"/>
      ${balance.map((b,i) => `<g data-year="${i}"><rect class="hit" x="${x(i)-6.7}" y="10" width="13.4" height="182"/><circle class="dot" cx="${x(i)}" cy="${y(b)}" r="4"/>${i%5 ? '' : `<text x="${x(i)}" y="187" text-anchor="middle">${i}</text>`}</g>`).join('')}</svg>
    <p class="chart-note" id="s-year"></p>`
}

// saved holds every input of a saved result.
// estimate(input, done) asks the server for the price and the savings.
export function startSolar(estimate, signedOut, saved) {
  const $ = id => document.getElementById('s-'+id)
  const form = document.getElementById('solar'), box = document.querySelector('.calc-result')
  const selects = Object.keys(w.choices)
  let own = {}, entered, result, price, seal
  const downloads = bindDownloads(box, () => [calculators.solar.file,calculators.solar.report({input:entered,result,estimate:price,date:Date.now()})])
  const saving = bindSave(box, () => entered && {calculator:'solar',input:entered,estimate:price,seal}, signedOut)
  const read = id => {
    const text = $(id).value.trim().replace(',','.')
    return !text && optional.includes(id) ? 0 : /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN
  }
  const ok = (id, v) => v >= limits[id][0] && v <= limits[id][1]
  function update() {
    const x = {}
    for (const id of selects) x[id] = $(id).value
    for (const [id] of w.numbers) x[id] = read(id)
    // Numbers that cannot be used yet are left out, so they do not spoil the suggested ones.
    const given = Object.fromEntries(Object.entries(x).filter(([id,v]) => (!derived.includes(id) || own[id]) && (typeof v === 'string' || ok(id,v))))
    const base = defaults(given)
    for (const id of derived) if (!own[id]) {
      x[id] = base[id]
      $(id).value = typeof base[id] === 'number' ? String(Math.round(base[id]*100)/100) : base[id]
    }
    let problem = ''
    for (const [id,label,unit] of w.numbers) {
      const valid = ok(id,x[id]), [min,max] = limits[id]
      $(id).setAttribute('aria-invalid',!valid)
      if (!valid) problem ||= `${label}, ${unit}: ${t(`მიუთითეთ რიცხვი ${fmt(min)}-დან ${fmt(max)}-მდე.`,`enter a number from ${fmt(min)} to ${fmt(max)}.`)}`
    }
    // A price belongs to one set of inputs, so any change clears it.
    entered = problem ? null : x
    price = seal = undefined
    $('sum').replaceChildren()
    $('price').hidden = !!problem
    $('ask').hidden = $('hint').hidden = false
    downloads.show(!problem)
    saving.show(!problem)
    $('warn').textContent = problem
    $('out').replaceChildren()
    if (problem) { $('main').textContent = '—'; return }
    const r = result = load(x)
    const parts = [[t('თვითონ იყენებთ','You use yourself'),r.own/r.made],[t('ქსელში მიდის','Sent to the grid'),r.sold/r.made]]
    $('main').textContent = `${fmt(r.kwp,2)} ${w.kwp}`
    $('warn').textContent = solarWarnings(x,r,en).join(' ')
    $('out').innerHTML = `${list(solarStation(x,r,en))}${monthChart(r.months)}
      <h3>${t('სად მიდის მზის ენერგია','Where the solar energy goes')}</h3>
      ${parts.map(([label,share]) => `<div class="heat"><span>${label}</span><b>${Math.round(share*100)}%</b><progress max="100" value="${share*100}" aria-hidden="true"></progress></div>`).join('')}
      <h3>${w.energy}</h3>${list(solarEnergy(x,r,en))}
      <p>${w.preliminary}</p>`
    show(new Date().getMonth())
  }
  // The line under a chart gives the numbers for the chosen month or year.
  function show(month, year) {
    if (month !== undefined) {
      const [made,used] = result.months[month]
      $('month').textContent = `${w.months[month]}: ${w.made} ${fmt(made,0)}, ${w.used} ${fmt(used,0)} ${w.kwh}`
      mark('month',month)
    }
    if (year !== undefined) {
      $('year').textContent = `${t('წელი','Year')} ${year}: ${fmt(price.balance[year],0)} ₾`
      mark('year',year)
    }
  }
  function mark(name, value) {
    for (const g of box.querySelectorAll(`[data-${name}]`)) g.classList.toggle('on',g.dataset[name] === String(value))
  }
  for (const type of ['pointerover','click','focusin']) box.addEventListener(type, event => {
    const g = event.target.closest('[data-month],[data-year]')
    if (g?.dataset.month) show(Number(g.dataset.month))
    else if (g) show(undefined,Number(g.dataset.year))
  })
  function fill(values) {
    for (const id of selects) $(id).value = values[id]
    for (const [id] of w.numbers) $(id).value = optional.includes(id) && !values[id] ? '' : values[id]
  }
  function reset() {
    own = {}
    fill(defaults({}))
    update()
  }
  form.addEventListener('input', event => {
    const id = event.target.id.slice(2)
    if (id === 'place') delete own.tilt
    if (id === 'user') delete own.profile
    if (id === 'cover') delete own.kw
    if (derived.includes(id)) own[id] = true
    update()
  })
  // An emptied field gets its suggested value back only after the visitor leaves it, so that a new number can be typed.
  form.addEventListener('focusout', event => {
    const id = event.target.id.slice(2)
    if (!derived.includes(id) || event.target.value.trim()) return
    delete own[id]
    update()
  })
  form.onsubmit = event => event.preventDefault()
  $('ask').onclick = () => {
    const asked = entered
    estimate(asked, ({estimate:sum,seal:proof}) => {
      if (asked !== entered) return
      price = sum
      seal = proof
      saving.show(true)
      $('ask').hidden = $('hint').hidden = true
      $('sum').innerHTML = `${list(solarMoney(sum,en))}${sum.balance ? moneyChart(sum.balance) : `<p>${w.byEngineer}</p>`}<p>${w.rules}</p>`
      if (sum.balance) show(undefined,Math.min(solar.years,Math.ceil(sum.payback ?? solar.years)))
    })
  }
  $('reset').onclick = reset
  if (!saved) return reset()
  fill(saved)
  own = Object.fromEntries(derived.map(id => [id,true]))
  update()
}
