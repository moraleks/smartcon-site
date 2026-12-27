// Price list editor for the administrator. The server checks the role on every request.
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const sizes = {panel:t('სისქე, მმ','Thickness, mm'),unit:t('სიმძლავრე, კვტ','Capacity, kW'),cooler:t('სიმძლავრე, კვტ','Capacity, kW')}
const rules = {
  once:t('ერთხელ თითო საკანზე','Once per room'),
  surface:t('პანელის ყოველ კვადრატულ მეტრზე','Per m² of panel'),
  floor:t('იატაკის ყოველ კვადრატულ მეტრზე','Per m² of floor'),
  capacity:t('სიმძლავრის ყოველ კილოვატზე','Per kW of capacity'),
  panel:t('პანელი, სისქის მიხედვით','Panel, chosen by thickness'),
  unit:t('დანადგარი, სიმძლავრის მიხედვით','Unit, chosen by capacity'),
  cooler:t('ჰაერგამაგრილებელი, სიმძლავრის მიხედვით','Air cooler, chosen by capacity'),
  percent:t('პროცენტი მთლიან თანხაზე','Percentage of the whole sum')
}
const measure = {panel:'₾ / '+t('მ','m')+'²',surface:'₾ / '+t('მ','m')+'²',floor:'₾ / '+t('მ','m')+'²',capacity:'₾ / '+t('კვტ','kW'),percent:'%'}
const when = {all:t('ყველა საკანს','Every room'),above:t('მხოლოდ ნულს ზემოთ','Only above zero'),below:t('მხოლოდ საყინულეს','Only freezers')}
const options = list => Object.entries(list).map(([id,label]) => `<option value="${id}">${label}</option>`).join('')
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
    root.innerHTML = `<p>${t('ჩაწერეთ ფასები ლარში. დასაწყისისთვის პირველი ექვსიც საკმარისია.','Enter prices in lari. The first six are enough to start.')}</p>
      <form id="price-form" novalidate><div id="price-rows"></div>
      <button type="button" class="text-button" id="price-add">+ ${t('პუნქტის დამატება','Add an item')}</button>
      <button class="btn">${t('შენახვა','Save')}</button></form>`
    const rows = document.getElementById('price-rows')
    draft.items.forEach(add)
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
      const wrong = rows.querySelector('[aria-invalid=true]') ||
        [...rows.querySelectorAll('[name=name]')].find(field => !field.value.trim())
      if (wrong) {
        wrong.closest('.price-row').querySelector('details').open ||= wrong.name === 'size'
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
        const read = name => {
          const text = field(name).value.replace(/\s/g,'').replace(',','.')
          return /^\d+(\.\d+)?$/.test(text) ? Number(text) : text ? NaN : null
        }
        const price = read('price'), size = sizes[item.rule] ? read('size') : null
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
