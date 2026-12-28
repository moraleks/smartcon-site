// Price list editor for the administrator. The server checks the role on every request.
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const sizes = {unit:t('სიმძლავრე, კვტ','Capacity, kW'),cooler:t('სიმძლავრე, კვტ','Capacity, kW')}
const rules = {
  once:t('ერთხელ თითო საკანზე','Once per room'),
  surface:t('პანელის ყოველ კვადრატულ მეტრზე','Per m² of panel'),
  floor:t('იატაკის ყოველ კვადრატულ მეტრზე','Per m² of floor'),
  capacity:t('სიმძლავრის ყოველ კილოვატზე','Per kW of capacity'),
  unit:t('დანადგარი, სიმძლავრის მიხედვით','Unit, chosen by capacity'),
  cooler:t('ჰაერგამაგრილებელი, სიმძლავრის მიხედვით','Air cooler, chosen by capacity'),
  percent:t('პროცენტი მთლიან თანხაზე','Percentage of the whole sum')
}
const measure = {surface:'₾ / '+t('მ','m')+'²',floor:'₾ / '+t('მ','m')+'²',capacity:'₾ / '+t('კვტ','kW'),percent:'%'}
const thicknesses = [40,50,80,100,120,150]
const types = {wall:t('კედლის პანელი','Wall panel'),roof:t('სახურავის პანელი','Roof panel')}
const grades = {economy:t('ეკონომ','Economy'),standard:t('სტანდარტული','Standard'),premium:t('პრემიუმ','Premium')}
const when = {all:t('ყველა საკანს','Every room'),above:t('მხოლოდ ნულს ზემოთ','Only above zero'),below:t('მხოლოდ საყინულეს','Only freezers')}
const options = list => Object.entries(list).map(([id,label]) => `<option value="${id}">${label}</option>`).join('')
const choice = (name, list) => `<div class="login-method" role="group" aria-label="${name}">${Object.entries(list).map(([id,label]) =>
  `<button type="button" value="${id}">${label}</button>`).join('')}</div>`
// An empty field is null and anything that is not a number is NaN.
function number(value) {
  const text = value.replace(/\s/g,'').replace(',','.')
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : text ? NaN : null
}
// Unsaved edits survive moving between cabinet sections.
let draft = null
export const forgetPrices = () => { draft = null }
addEventListener('beforeunload', event => { if (draft?.changed) event.preventDefault() })

export function pricesPage(render, request, message) {
  render(`<h2>${t('ფასები','Prices')}</h2><div id="prices"></div>`)
  if (draft?.changed) show()
  else request('prices', {}, data => { draft = data; show() })

  function show() {
    const root = document.getElementById('prices')
    if (!root) return
    root.innerHTML = `<p>${t('ჩაწერეთ ფასები ლარში. დასაწყისისთვის საკმარისია კედლის სტანდარტული პანელი და მომდევნო ხუთი პუნქტი.','Enter prices in lari. Standard wall panels and the next five items are enough to start.')}</p>
      <form id="price-form" novalidate><div id="price-panels"></div><div id="price-rows"></div>
      <button type="button" class="text-button" id="price-add">+ ${t('პუნქტის დამატება','Add an item')}</button>
      <button class="btn">${t('შენახვა','Save')}</button></form>`
    const rows = document.getElementById('price-rows')
    panels(document.getElementById('price-panels'))
    draft.items.filter(item => item.rule !== 'panel').forEach(add)
    document.getElementById('price-add').onclick = () => {
      const item = {name:'',en:'',rule:'once',when:'all',size:null,price:null}
      draft.items.push(item)
      draft.changed = true
      const row = add(item)
      row.querySelector('details').open = true
      row.querySelector('[name=name]').focus()
    }
    document.getElementById('price-form').onsubmit = event => {
      event.preventDefault()
      const wrong = event.target.querySelector('[aria-invalid=true]') ||
        [...rows.querySelectorAll('[name=name]')].find(field => !field.value.trim())
      if (wrong) {
        if (wrong.name === 'size') wrong.closest('details').open = true
        wrong.focus()
        return message(t('შეასწორეთ მონიშნული ველი.','Correct the highlighted field.'),true)
      }
      const sent = draft
      sent.changed = false
      request('savePrices', {items:sent.items,version:sent.version}, saved => {
        // Keep anything typed while the list was being saved.
        sent.version = saved.version
        message(t('ფასები შენახულია.','Prices saved.'))
      }, () => { sent.changed = true })
    }

    // One price for each type, grade and thickness. The list holds only the priced ones.
    function panels(root) {
      let type = 'wall', grade = 'standard'
      root.innerHTML = `<h3>${t('სენდვიჩ-პანელი','Sandwich panel')}</h3>
        ${choice(t('პანელის ადგილი','Where the panel goes'),types)}${choice(t('ხარისხი','Grade'),grades)}
        <p>${t('ფასი სისქის მიხედვით, ₾ / მ². რასაც არ ყიდით, ცარიელი დატოვეთ.','Price by thickness, ₾ / m². Leave the ones you do not sell empty.')}</p>
        <div class="panel-prices"></div>
        <p>${t('კალკულატორი ჯერ სტანდარტული პანელის ფასს იყენებს.','For now the calculator uses the standard panel prices.')}</p>`
      const find = size => draft.items.find(i => i.rule === 'panel' && i.type === type && i.grade === grade && i.size === size)
      const all = [...new Set([...thicknesses,...draft.items.filter(i => i.rule === 'panel').map(i => i.size)])].sort((a,b) => a-b)
      const fields = root.querySelector('.panel-prices')
      function fill() {
        for (const button of root.querySelectorAll('button')) button.setAttribute('aria-pressed',[type,grade].includes(button.value))
        fields.innerHTML = all.map(size => `<label>${size} ${t('მმ','mm')}<input data-size="${size}" inputmode="decimal" maxlength="12" autocomplete="off"></label>`).join('')
        for (const field of fields.querySelectorAll('input')) field.value = find(Number(field.dataset.size))?.price ?? ''
      }
      root.onclick = event => {
        const picked = event.target.closest('button')?.value
        if (!picked) return
        const wrong = fields.querySelector('[aria-invalid=true]')
        if (wrong) {
          wrong.focus()
          return message(t('შეასწორეთ მონიშნული ველი.','Correct the highlighted field.'),true)
        }
        if (picked in types) type = picked
        else grade = picked
        fill()
      }
      fields.oninput = event => {
        const size = Number(event.target.dataset.size), price = number(event.target.value), item = find(size)
        const valid = price === null || price <= 1e7
        event.target.setAttribute('aria-invalid',!valid)
        if (valid) message()
        draft.changed = true
        if (item) draft.items.splice(draft.items.indexOf(item),1)
        if (valid && price !== null) draft.items.push({rule:'panel',type,grade,size,price})
      }
      fill()
    }
    function add(item) {
      const row = document.createElement('div')
      row.className = 'price-row'
      row.innerHTML = `<label class="price-name">${t('დასახელება','Name')}<input name="name" maxlength="80"></label>
        <label><span class="measure"></span><input name="price" inputmode="decimal" maxlength="12" autocomplete="off"></label>
        <details><summary>${t('პუნქტის პარამეტრები','Item settings')}</summary><div class="fields">
        <label>${t('როგორ დაითვალოს','How to count it')}<select name="rule">${options(rules)}</select></label>
        <label>${t('რომელ საკანს ეხება','Which rooms')}<select name="when">${options(when)}</select></label>
        <label class="size"><span></span><input name="size" inputmode="decimal" maxlength="8" autocomplete="off"></label>
        <label>${t('დასახელება ინგლისურად','English name')}<input name="en" maxlength="80"></label></div>
        <button type="button" class="text-button remove">${t('პუნქტის წაშლა','Delete item')}</button></details>`
      const field = name => row.querySelector(`[name=${name}]`)
      for (const name of ['name','en','rule','when','price','size']) field(name).value = item[name] ?? ''
      const labels = () => {
        row.querySelector('.measure').textContent = (item.rule === 'percent' ? t('პროცენტი','Percent') : t('ფასი','Price'))+', '+(measure[item.rule] || '₾')
        row.querySelector('.size').hidden = !sizes[item.rule]
        row.querySelector('.size span').textContent = sizes[item.rule] || ''
      }
      const check = () => {
        const price = number(field('price').value), size = sizes[item.rule] ? number(field('size').value) : null
        item.price = price
        item.size = size
        field('price').setAttribute('aria-invalid',price !== null && !(price <= (item.rule === 'percent' ? 500 : 1e7)))
        field('size').setAttribute('aria-invalid',!!sizes[item.rule] && !(size >= .1 && size <= 1000))
      }
      row.addEventListener('input', event => {
        const {name,value} = event.target
        if (['name','en','rule','when'].includes(name)) item[name] = value
        draft.changed = true
        labels()
        check()
      })
      row.querySelector('.remove').onclick = () => {
        draft.items.splice(draft.items.indexOf(item),1)
        draft.changed = true
        row.remove()
        message(t('პუნქტი ამოღებულია. ცვლილება შენახვის შემდეგ ამოქმედდება.','Item removed. The change applies after you save.'))
      }
      labels()
      check()
      rows.append(row)
      return row
    }
  }
}
