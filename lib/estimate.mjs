import coldroom from '../assets/smartcon/coldroom.js'

// How the quantity of an item is counted. Sized items are alternatives: the smallest sufficient one is used.
const sized = ['panel','unit','cooler']
const rules = [...sized,'surface','floor','capacity','once','percent']
const text = (value, min) => typeof value === 'string' && value.trim().length >= min && value.length <= 80 && !/[\u0000-\u001f\u007f]/.test(value)
const within = (value, min, max) => typeof value === 'number' && value >= min && value <= max

// The starting list for the administrator. It holds no prices, so nothing is quoted until they are entered.
const item = (name, en, rule, when = 'all', size = null) => ({name,en,rule,when,size,price:null})
export const defaults = [
  item('სენდვიჩ-პანელი, 80 მმ','Sandwich panel, 80 mm','panel','all',80),
  item('სამაცივრე კარი','Cold-room door','once','above'),
  item('სამაცივრე დანადგარი, 5 კვტ','Refrigeration unit, 5 kW','unit','above',5),
  item('სამაცივრე დანადგარი, 10 კვტ','Refrigeration unit, 10 kW','unit','above',10),
  item('საკნის აწყობა','Room assembly','surface'),
  item('დანადგარის მონტაჟი და გაშვება','Unit installation and start-up','once'),
  item('სენდვიჩ-პანელი, 120 მმ','Sandwich panel, 120 mm','panel','all',120),
  item('საყინულის კარი','Freezer door','once','below'),
  item('საყინულე დანადგარი, 5 კვტ','Freezer unit, 5 kW','unit','below',5),
  item('საყინულე დანადგარი, 10 კვტ','Freezer unit, 10 kW','unit','below',10),
  item('ფასნამატი','Markup','percent')
]

// Returns the list with only the known fields, or null when something is wrong.
export function clean(items) {
  if (!Array.isArray(items) || items.length > 60) return null
  const valid = items.every(i => i && text(i.name,1) && text(i.en,0) && rules.includes(i.rule) && ['all','above','below'].includes(i.when) &&
    (sized.includes(i.rule) ? within(i.size,.1,1000) : i.size === null) && (i.price === null || within(i.price,0,i.rule === 'percent' ? 500 : 1e7)))
  return valid ? items.map(({name,en,rule,when,size,price}) => ({name:name.trim(),en:en.trim(),rule,when,size,price})) : null
}

// Returns null when an engineer has to price the room: a needed price is missing, no listed size
// is big enough, or the product freezes in the room and needs separate equipment.
export function estimate(room, items) {
  const result = coldroom.load(room)
  if (result.freezes) return null
  const fitting = items.filter(i => i.when === 'all' || (i.when === 'below') === room.ti < 0)
  const pick = (rule, need) => fitting.filter(i => i.rule === rule).sort((a,b) => a.size-b.size).find(i => i.size >= need)
  const chosen = {panel:pick('panel',room.mm),unit:pick('unit',result.kw),cooler:pick('cooler',result.kw)}
  // Coolers may be sold as part of the unit, so they are needed only when the list has them.
  if (!chosen.panel || !chosen.unit || (!chosen.cooler && items.some(i => i.rule === 'cooler'))) return null
  const quantity = {panel:result.panels,surface:result.panels,floor:result.area,capacity:result.kw}
  const lines = fitting.filter(i => i.rule !== 'percent' && (!sized.includes(i.rule) || chosen[i.rule] === i))
  if (lines.some(i => i.price === null)) return null
  const sum = lines.reduce((a,i) => a+i.price*(quantity[i.rule] ?? 1),0)
  const percent = fitting.filter(i => i.rule === 'percent').reduce((a,i) => a+(i.price ?? 0),0)
  // Percentages and single prices stay private.
  return {total:Math.round(sum*(1+percent/100)/10)*10,
    lines:lines.map(i => ({name:i.name,en:i.en,quantity:quantity[i.rule] ?? 1,
      unit:i.rule === 'capacity' ? 'kw' : i.rule in quantity ? 'm2' : 'pc'}))}
}
