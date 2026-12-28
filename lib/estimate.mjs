import coldroom from '../assets/smartcon/coldroom.js'
import { solarItem } from './solar-price.mjs'

// How the quantity of an item is counted. Sized items are alternatives: the smallest sufficient one is used.
const sized = ['unit','cooler']
const rules = [...sized,'surface','floor','capacity','once','percent']
const text = (value, min) => typeof value === 'string' && value.trim().length >= min && value.length <= 80 && !/[\u0000-\u001f\u007f]/.test(value)
const within = (value, min, max) => typeof value === 'number' && value >= min && value <= max

// Panels have a price for each type, grade and thickness, and a name made from them. Only priced ones are kept.
const types = {wall:['კედლის პანელი','Wall panel'],roof:['სახურავის პანელი','Roof panel']}
const grades = {economy:['ეკონომ','economy'],standard:['სტანდარტული','standard'],premium:['პრემიუმ','premium']}
// Lists saved before types and grades existed hold plain panels, which count as standard wall panels.
function panel({type = 'wall', grade = 'standard', size, price}) {
  if (!Object.hasOwn(types,type) || !Object.hasOwn(grades,grade) || !within(size,.1,1000) || (price !== null && !within(price,0,1e7))) return null
  return {name:`${types[type][0]}, ${grades[grade][0]}, ${size} მმ`,en:`${types[type][1]}, ${grades[grade][1]}, ${size} mm`,
    rule:'panel',when:'all',size,price,type,grade}
}

// The starting list for the administrator. It holds no prices, so nothing is quoted until they are entered.
const item = (name, en, rule, when = 'all', size = null) => ({name,en,rule,when,size,price:null})
export const defaults = [
  item('სამაცივრე კარი','Cold-room door','once','above'),
  item('სამაცივრე დანადგარი, 5 კვტ','Refrigeration unit, 5 kW','unit','above',5),
  item('სამაცივრე დანადგარი, 10 კვტ','Refrigeration unit, 10 kW','unit','above',10),
  item('საკნის აწყობა','Room assembly','surface'),
  item('დანადგარის მონტაჟი და გაშვება','Unit installation and start-up','once'),
  item('საყინულის კარი','Freezer door','once','below'),
  item('საყინულე დანადგარი, 5 კვტ','Freezer unit, 5 kW','unit','below',5),
  item('საყინულე დანადგარი, 10 კვტ','Freezer unit, 10 kW','unit','below',10),
  item('ფასნამატი','Markup','percent')
]

// Returns the list with only the known fields, or null when something is wrong.
const special = {panel,solar:solarItem} // these have their own fields
export function clean(items) {
  if (!Array.isArray(items) || items.length > 140) return null
  const valid = items.every(i => Object.hasOwn(special,i?.rule) ? special[i.rule](i) : i && text(i.name,1) && text(i.en,0) && rules.includes(i.rule) && ['all','above','below'].includes(i.when) &&
    (sized.includes(i.rule) ? within(i.size,.1,1000) : i.size === null) && (i.price === null || within(i.price,0,i.rule === 'percent' ? 500 : 1e7)))
  return valid ? items.filter(i => !Object.hasOwn(special,i.rule) || i.price !== null).map(i => Object.hasOwn(special,i.rule) ? special[i.rule](i) :
    {name:i.name.trim(),en:i.en.trim(),rule:i.rule,when:i.when,size:i.size,price:i.price}) : null
}

// Returns null when an engineer has to price the room: a needed price is missing, no listed size
// is big enough, or the product freezes in the room and needs separate equipment.
export function estimate(room, list) {
  const items = list.filter(i => i.rule !== 'solar')
  const result = coldroom.load(room)
  if (result.freezes) return null
  const fitting = items.filter(i => i.when === 'all' || (i.when === 'below') === room.ti < 0)
  const pick = (rule, need) => fitting.filter(i => i.rule === rule).sort((a,b) => a.size-b.size).find(i => i.size >= need)
  // Panels of the chosen grade, in the smallest priced thickness that is enough. Without roof prices the wall panel covers the ceiling too.
  const sheet = type => items.filter(i => i.rule === 'panel' && i.type === type && i.grade === (room.grade ?? 'standard') && i.price !== null && i.size >= room.mm)
    .sort((a,b) => a.size-b.size)[0]
  const wall = sheet('wall'), roof = sheet('roof')
  const chosen = {unit:pick('unit',result.kw),cooler:pick('cooler',result.kw)}
  // Coolers may be sold as part of the unit, so they are needed only when the list has them.
  if (!wall || !chosen.unit || (!chosen.cooler && items.some(i => i.rule === 'cooler'))) return null
  const quantity = {surface:result.panels,floor:result.area,capacity:result.kw}
  const others = fitting.filter(i => !['percent','panel'].includes(i.rule) && (!sized.includes(i.rule) || chosen[i.rule] === i))
  if (others.some(i => i.price === null)) return null
  const lines = [[wall,result.panels-(roof ? result.area : 0)],...(roof ? [[roof,result.area]] : []),
    ...others.map(i => [i,quantity[i.rule] ?? 1])]
  const sum = lines.reduce((a,[i,count]) => a+i.price*count,0)
  const percent = fitting.filter(i => i.rule === 'percent').reduce((a,i) => a+(i.price ?? 0),0)
  // Percentages and single prices stay private.
  return {total:Math.round(sum*(1+percent/100)/10)*10,
    lines:lines.map(([i,count]) => ({name:i.name,en:i.en,quantity:count,
      unit:i.rule === 'capacity' ? 'kw' : i.rule === 'panel' || i.rule in quantity ? 'm2' : 'pc'}))}
}
