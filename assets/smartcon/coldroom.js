// Cold-room heat load, shared by the public estimate and the detailed calculator.
// Sources and assumptions: see "Cold-room calculator" in README.md.
var coldroom = (() => {
  // ka, en, storage °C, intake °C, heat capacity above and below freezing (kJ/kg·K),
  // latent heat (kJ/kg), freezing point °C, respiration at about 5 °C (W/t)
  const products = {
    mix:['შერეული პროდუქტი','Mixed food',3,10,3.5,1.85,250,-2,0],
    meat:['ახალი ხორცი','Fresh meat',0,7,3.22,1.67,255,-2,0],
    fish:['ახალი თევზი','Fresh fish',0,5,3.18,1.67,276,-2,0],
    milk:['რძე და რძის ნაწარმი','Milk and dairy',4,10,3.9,2.05,289,-1,0],
    fruit:['ვაშლი და მსგავსი ხილი','Apples and similar fruit',2,20,3.6,1.88,280,-2,22],
    veg:['კომბოსტო, სტაფილო და მსგავსი','Cabbage, carrots and similar',2,20,3.93,1.97,306,-1,44],
    drink:['სასმელი','Drinks',5,25,4.19,2.01,301,-2,0],
    frozen:['გაყინული პროდუქტი','Frozen food',-18,-12,3.2,1.67,255,-2,0],
    ice:['ნაყინი','Ice cream',-22,-16,3.3,1.88,222,-3,0]
  }
  // Room volume (m³), air changes per 24 h above 0 °C, below 0 °C
  const table = [[5.66,44,33.5],[14.16,26,20],[28.3,17.5,13.5],[56.6,12,9.3],[141.6,7.2,5.6],[283,4.9,3.8],[425,3.9,3]]
  function changes(volume, cold) {
    let i = 0
    while (i < table.length-2 && volume > table[i+1][0]) i++
    const a = table[i], b = table[i+1], k = cold ? 2 : 1
    return Math.exp(Math.log(a[k]) + Math.log(b[k]/a[k])*Math.log(volume/a[0])/Math.log(b[0]/a[0]))
  }
  function air(t, humidity) {
    const p = humidity*(t >= 0 ? 610.94*Math.exp(17.625*t/(t+243.04)) : 611.21*Math.exp(22.587*t/(t+273.86)))
    const water = .622*p/(101325-p)
    return {water, heat:1.006*t+water*(2501+1.86*t), density:353/(t+273.15)}
  }
  // Allowed input ranges, checked in the page and again on the server.
  const limits = {L:[1,60],W:[1,60],H:[1.8,12],ti:[-30,15],tp:[-30,60],day:[0,1e6],stock:[0,1e7],
    hrs:[1,72],man:[0,200],lit:[0,24],run:[8,24],safe:[0,50]}
  const thicknesses = [60,80,100,120,150,200]
  const grades = ['economy','standard','premium'] // panel grade, for the price only
  function valid(x) {
    return !!x && typeof x === 'object' && Object.hasOwn(products,x.prod) && [25,32,35].includes(x.to) &&
      [1,2,3].includes(x.door) && thicknesses.includes(x.mm) && (x.grade === undefined || grades.includes(x.grade)) && typeof x.sun === 'boolean' && typeof x.floor === 'boolean' &&
      Object.entries(limits).every(([id,[min,max]]) => typeof x[id] === 'number' && x[id] >= min && x[id] <= max)
  }
  // Values a visitor has not entered.
  function defaults({L,W,H,prod,ti,stock}) {
    const storage = ti ?? products[prod][2]
    const kept = stock ?? Math.round(L*W*H*200/50)*50
    return {ti:storage, tp:products[prod][3], stock:kept, day:Math.round(kept*.1/10)*10,
      mm:storage < 0 ? 120 : 80, run:storage < 2 ? 18 : 16,
      to:32, sun:false, door:2, floor:true, hrs:24, man:2, lit:4, safe:10}
  }
  function load(x) {
    const [,,,,above,below,latent,freezing,respiration] = products[x.prod]
    const volume = x.L*x.W*x.H, area = x.L*x.W, walls = 2*(x.L+x.W)*x.H
    const u = 1/(x.mm/1000/.023+.17), up = v => Math.max(0,v), heat = {} // kWh per day
    heat.wall = (u*walls*up(x.to-x.ti) + u*area*up(x.to+(x.sun?11:0)-x.ti) + (x.floor?u:1)*area*up(13-x.ti))*24/1000
    const out = air(x.to,.5), inside = air(x.ti,.85), water = up(out.water-inside.water)
    heat.air = volume*changes(volume,x.ti<0)*x.door*(out.density+inside.density)/2
      * up(out.heat-inside.heat+(x.ti<0 ? water*(334-2.1*x.ti) : 0))/3600
    const from = x.tp, to = x.ti
    const kj = from <= to ? 0 : to >= freezing ? above*(from-to) : from <= freezing ? below*(from-to)
      : above*(from-freezing)+latent+below*(freezing-to)
    heat.prod = x.day*kj/3600*24/x.hrs + (to >= freezing ? x.stock*respiration*24/1e6 : 0)
    heat.work = x.man*(272-6*to)/1000 + area*8*x.lit/1000
    heat.fan = (heat.wall+heat.air+heat.prod+heat.work)*(to < 0 ? .15 : .1)
    const total = Object.values(heat).reduce((a,b)=>a+b)
    const day = total*(1+x.safe/100)
    return {volume, area, heat, total, day, kw:day/x.run, freezes:from > freezing && to < freezing,
      panels:walls+area*(x.floor?2:1)}
  }
  // Electricity in kWh per day at the entered surrounding temperature: compressor, fans, defrost and lighting.
  function electricity(x) {
    const {heat,total,area} = load(x)
    const boils = x.ti-8, condenses = x.to+12
    // Share of the ideal efficiency that real units reach, fitted to rated units at −10 and −35 °C.
    const share = .43-.0032*Math.min(25,Math.max(0,-10-boils))
    const cop = share*(boils+273.15)/(condenses-boils)
    return total/cop + heat.fan + area*8*x.lit/1000
  }
  // The same room with each panel thickness: [mm, kWh per day]
  const usage = x => thicknesses.map(mm => [mm,electricity({...x,mm})])
  // The public page shows a band, because most inputs are assumed.
  function range(room) {
    const {kw} = load({...defaults(room),...room})
    return [Math.max(.5,Math.floor(kw*.8*2)/2), Math.ceil(kw*1.2*2)/2]
  }
  return {products, limits, thicknesses, grades, valid, changes, defaults, load, usage, range}
})()
if (typeof module === 'object') module.exports = coldroom // the server prices estimates with the same formula
