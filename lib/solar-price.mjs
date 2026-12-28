import solar from '../assets/smartcon/solar.js'

// Prices of a solar station, entered by the administrator. They are items of the same list as the cold-room
// prices: {rule:'solar', id, price}. An item that is missing has the starting value below.
// The electricity prices are the GNERC tariffs for 1 July 2026 to 1 January 2027, in tetri per kWh:
// consumer prices with VAT, surplus prices without. Homes pay by how much they use in a month.
export const solarDefaults = {
  panel:null,inverter:null,pitched:null,flat:null,ground:null,work:null,project:null,battery:null,
  homeT1:20.04,homeT2:24.05,homeT3:28.54,businessT:35.26,surplusT:10.03,
  homeR1:19.73,homeR2:23.71,homeR3:28.23,businessR:35.71,surplusR:6.56,
  grow:3,care:1
}
// The cold-room calculator prices electricity with the business tariff in Tbilisi; the regional one is about 1% higher.
export const businessTariff = items => items.find(i => i.rule === 'solar' && i.id === 'businessT')?.price ?? solarDefaults.businessT
const percents = ['grow','care']
export function solarItem({id, price}) {
  if (typeof id !== 'string' || !Object.hasOwn(solarDefaults,id)) return null
  if (price !== null && !(typeof price === 'number' && price >= 0 && price <= (percents.includes(id) ? 20 : 1e7))) return null
  return {rule:'solar',id,price}
}

// Yearly return at which the savings are worth exactly what was paid, or null
function rate(cost, gains) {
  const value = r => gains.reduce((a,g,i) => a+g/(1+r)**(i+1),-cost)
  let low = -.5, high = 2
  if (value(low) < 0 || value(high) > 0) return null
  for (let i = 0; i < 60; i++) value((low+high)/2) > 0 ? low = (low+high)/2 : high = (low+high)/2
  return Math.round(low*1000)/1000
}

// total is null when a needed price is missing, and an engineer has to price the station.
// Single prices are never returned.
export function solarEstimate(x, items) {
  const price = {...solarDefaults,...Object.fromEntries(items.filter(i => i.rule === 'solar' && i.price !== null).map(i => [i.id,i.price]))}
  const r = solar.load(x), area = x.city === 'tbilisi' ? 'T' : 'R'
  const buy = price[x.user === 'business' ? 'business'+area : 'home'+area+(x.use <= 101 ? 1 : x.use <= 301 ? 2 : 3)]
  const parts = [[price.panel,r.kwp],[price.inverter,r.inverter],[price[x.place],r.kwp],[price.work,r.kwp],[price.project,1],
    ...x.bat ? [[price.battery,x.bat]] : []]
  const total = parts.some(([p]) => p === null) ? null : Math.round(parts.reduce((a,[p,n]) => a+p*n,0)/10)*10
  const saved = r.own*buy/100, earned = r.sold*price['surplus'+area]/100
  // Worn panels lower the bill less, and the grid price grows. The surplus price stays as it is now.
  const gains = Array.from({length:solar.years},(_,i) => {
    const left = (1-x.wear/100)**i
    return saved*left*(1+price.grow/100)**i+earned*left-(total ?? 0)*price.care/100
  })
  const offer = {total,saved:Math.round(saved),earned:Math.round(earned),lifetime:Math.round(gains.reduce((a,b) => a+b,0))}
  if (!total) return offer
  const balance = gains.reduce((list,g) => [...list,list.at(-1)+g],[-total])
  const turn = balance.findIndex(b => b >= 0)
  return {...offer,payback:turn > 0 ? Math.round((turn-balance[turn]/gains[turn-1])*10)/10 : null,
    rate:rate(total,gains),balance:balance.map(Math.round)}
}
