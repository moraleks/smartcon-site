// Solar power station calculation, shared by the calculator page and the server.
// Sources and assumptions: see "Solar calculator" in README.md.
var solar = (() => {
  // ka, en, latitude, output of 1 kWp by month (kWh): facing south at 35°, 14% system losses, PVGIS
  const cities = {
    tbilisi:['თბილისი','Tbilisi',41.7,[70.9,77.7,105.3,112.7,127.4,133.2,138.9,138.6,118.9,94,71.3,67.5]],
    rustavi:['რუსთავი','Rustavi',41.55,[74.4,83.9,108.9,114.7,128.6,132.2,138,139,120.4,97.6,78.9,75.1]],
    kutaisi:['ქუთაისი','Kutaisi',42.27,[66.8,76.1,91.8,109.1,121,125.3,128.6,138.6,121.6,103.2,79.3,67.9]],
    batumi:['ბათუმი','Batumi',41.65,[62.2,70.4,87,104.6,115.8,110.1,109.1,111.2,100.8,88.8,72.4,65.4]]
  }
  const days = [31,28,31,30,31,30,31,31,30,31,30,31]
  const meanDay = [17,47,75,105,135,162,198,228,258,288,318,344]
  // Direction the panels face, degrees from south, west positive. ew: half to the east, half to the west.
  const directions = {s:[0],se:[-45],sw:[45],e:[-90],w:[90],ne:[-135],nw:[135],n:[180],ew:[-90,90]}
  const shades = {none:0,low:5,mid:12,high:25} // % of output lost
  const places = {pitched:30,flat:15,ground:35} // usual tilt
  const users = ['home','business']
  // Share of the day's energy used in each hour, and use at the weekend compared with a working day.
  const profiles = {
    evening:[[2,2,2,2,2,2,4,5,4,2,2,2,2,2,2,3,4,6,9,11,11,9,6,4],1.15],
    home:[[2,2,2,2,2,2,3,5,5,5,5,5,6,5,5,4,5,6,7,7,7,6,4,3],1.05],
    work:[[1,1,1,1,1,1,1,3,7,10,10,10,9,10,10,9,7,3,1,1,1,1,1,1],.3],
    always:[Array(24).fill(1),1]
  }
  const seasons = {
    even:Array(12).fill(1),
    winter:[1.6,1.5,1.25,.9,.7,.65,.7,.7,.7,.85,1.2,1.55],
    summer:[.8,.8,.8,.8,.95,1.3,1.6,1.6,1.2,.8,.8,.8]
  }
  const weather = [1.45,1.3,.5,1.05,1.4,.45,.85] // clear and cloudy days of a week, average 1
  const years = 25
  // Allowed input ranges, checked in the page and again on the server.
  const limits = {use:[10,200000],cover:[10,200],kw:[.2,500],area:[0,20000],tilt:[0,90],bat:[0,2000],
    watt:[250,800],size:[1,4],loss:[5,40],wear:[0,2]}
  const choices = {city:Object.keys(cities),place:Object.keys(places),dir:Object.keys(directions),shade:Object.keys(shades),
    user:users,profile:Object.keys(profiles),season:Object.keys(seasons)}
  function valid(x) {
    return !!x && typeof x === 'object' && Object.entries(choices).every(([id,list]) => typeof x[id] === 'string' && list.includes(x[id])) &&
      Object.entries(limits).every(([id,[min,max]]) => typeof x[id] === 'number' && x[id] >= min && x[id] <= max)
  }

  const rad = Math.PI/180, sin = v => Math.sin(v*rad), cos = v => Math.cos(v*rad)
  // Cosine of the angle between the sun and the normal of the panel (Duffie and Beckman 1.6.2)
  function facing(lat, tilt, azimuth, dec, hour) {
    return sin(dec)*sin(lat)*cos(tilt)-sin(dec)*cos(lat)*sin(tilt)*cos(azimuth)+cos(dec)*cos(lat)*cos(tilt)*cos(hour)+
      cos(dec)*sin(lat)*sin(tilt)*cos(azimuth)*cos(hour)+cos(dec)*sin(tilt)*sin(azimuth)*sin(hour)
  }
  // Energy on a tilted panel in each hour of an average day, kWh/m². clear is the share of
  // sunlight that passes the atmosphere. Diffuse share: Erbs. Hourly split: Collares-Pereira. Sky: Hay-Davies.
  function sunlight(lat, month, tilt, azimuth, clear) {
    const n = meanDay[month], dec = 23.45*sin(360*(284+n)/365)
    const set = Math.acos(-Math.tan(lat*rad)*Math.tan(dec*rad))/rad
    const outside = 24/Math.PI*1.367*(1+.033*cos(360*n/365))*(cos(lat)*cos(dec)*sin(set)+set*rad*sin(lat)*sin(dec))
    const total = clear*outside
    const share = set <= 81.4 ? 1.391-3.56*clear+4.189*clear**2-2.137*clear**3 : 1.311-3.022*clear+3.427*clear**2-1.821*clear**3
    return Array.from({length:24}, (_,h) => {
      const hour = (h+.5-12)*15
      if (Math.abs(hour) >= set) return 0
      const even = Math.PI/24*(cos(hour)-cos(set))/(sin(set)-set*rad*cos(set))
      const flat = total*even*(.409+.5016*sin(set-60)+(.6609-.4767*sin(set-60))*cos(hour))
      const cloudy = Math.min(flat,total*share*even), beam = flat-cloudy
      const high = Math.max(.05,facing(lat,0,0,dec,hour)), hit = Math.max(0,facing(lat,tilt,azimuth,dec,hour))
      // Glass reflects more light at a low angle.
      const passed = hit > .06 ? Math.max(0,1-.05*(1/hit-1)) : 0
      const ratio = hit/high*passed, direct = Math.min(1,beam/(outside*even || 1))
      return beam*ratio+cloudy*(direct*ratio+(1-direct)*(1+cos(tilt))/2)+flat*.2*(1-cos(tilt))/2
    })
  }
  const add = list => list.reduce((a,b) => a+b,0)
  // Panels turn less light into electricity on hot days. 14% system losses are included.
  const efficiency = month => .79+.04*cos((month-.5)*30)
  // Finds how clear the sky is from the known output at 35° south, so that output is matched exactly.
  const skies = {}
  function sky(city, month) {
    const [,,lat,output] = cities[city]
    skies[city] ||= output.map((known,m) => {
      let low = .1, high = .8
      for (let i = 0; i < 30; i++) {
        const middle = (low+high)/2
        if (add(sunlight(lat,m,35,0,middle))*days[m]*efficiency(m) < known) low = middle
        else high = middle
      }
      return low
    })
    return skies[city][month]
  }
  // Output of 1 kWp by month and hour of an average day, kWh, with 14% losses and no shade
  function yields({city,tilt,dir}) {
    const lat = cities[city][2], sides = directions[dir]
    return days.map((_,m) => {
      const parts = sides.map(azimuth => sunlight(lat,m,tilt,azimuth,sky(city,m)))
      return parts[0].map((_,h) => add(parts.map(p => p[h]))/sides.length*efficiency(m))
    })
  }
  const kept = x => (1-x.loss/100)/.86*(1-shades[x.shade]/100)
  // Ground or roof area for one m² of panel. Rows stand far enough apart to stay clear of each other's
  // shade at noon in midwinter. East-west rows stand back to back.
  function spread({city,place,dir,tilt}) {
    if (place === 'pitched') return 1.1
    if (dir === 'ew') return cos(tilt)*1.15
    return Math.max(1.1,cos(tilt)+sin(tilt)/Math.tan((90-cities[city][2]-23.45)*rad))
  }
  const room = x => x.area ? Math.floor(x.area/(x.size*spread(x))+1e-9) : Infinity
  const annual = x => add(yields(x).map((day,m) => add(day)*days[m]))*kept(x)

  // Values a visitor has not entered.
  function defaults(x) {
    const base = {city:'tbilisi',place:'pitched',dir:'s',shade:'none',user:'home',profile:x.user === 'business' ? 'work' : 'evening',season:'even',
      use:500,cover:80,area:0,bat:0,watt:580,size:2.6,loss:14,wear:.5}
    const all = {...base,...x}
    all.tilt = x.tilt ?? places[all.place]
    if (x.kw === undefined) {
      const wanted = Math.ceil(all.use*12*all.cover/100/annual(all)*1000/all.watt-1e-9)
      const most = Math.floor(limits.kw[1]*1000/all.watt)
      all.kw = Math.max(1,Math.min(wanted,room(all),most))*all.watt/1000
    }
    return all
  }

  // Follows energy hour by hour through a week of each month: panels, building, battery, grid.
  function flow(x, kwp) {
    const made = yields(x), [hours,weekend] = profiles[x.profile], whole = add(hours)
    const season = seasons[x.season], level = add(season.map((s,m) => s*days[m]))/365
    const week = (5+2*weekend)/7, oneWay = Math.sqrt(.9) // 90% of the energy put into a battery comes back
    return days.map((count,m) => {
      const daily = x.use*12/365*season[m]/level
      let charge = 0, sum
      // The first round only brings the battery to its usual level.
      for (let round = 0; round < 2; round++) {
        sum = {made:0,used:0,own:0,sold:0,bought:0}
        weather.forEach((sun,d) => {
          for (let h = 0; h < 24; h++) {
            const pv = made[m][h]*kwp*kept(x)*sun
            const load = daily*(d > 4 ? weekend : 1)/week*hours[h]/whole
            let own = Math.min(pv,load), extra = pv-own
            const stored = Math.min(extra,(x.bat-charge)/oneWay,x.bat*.5)
            charge += stored*oneWay
            const given = Math.min(load-own,charge*oneWay,x.bat*.5)
            charge -= given/oneWay
            own += given
            sum.made += pv
            sum.used += load
            sum.own += own
            sum.sold += extra-stored
            sum.bought += load-own
          }
        })
      }
      return Object.fromEntries(Object.entries(sum).map(([id,v]) => [id,v/7*count]))
    })
  }

  function load(x) {
    const panels = Math.max(1,Math.ceil(x.kw*1000/x.watt-1e-9)), kwp = panels*x.watt/1000
    const months = flow(x,kwp)
    const total = id => add(months.map(m => m[id]))
    const made = total('made'), used = total('used'), own = total('own'), sold = total('sold')
    const best = annual({...x,dir:'s',tilt:35,shade:'none'})*kwp
    return {panels,kwp,inverter:Math.ceil(kwp/1.2*2)/2,
      surface:panels*x.size,space:panels*x.size*spread(x),room:x.area ? room(x) : null,
      made,used,own,sold,bought:total('bought'),specific:made/kwp,quality:made/best,
      months:months.map(m => [m.made,m.used])}
  }
  return {cities,directions,shades,places,choices,limits,years,valid,defaults,load,annual,spread}
})()
if (typeof module === 'object') module.exports = solar // the server repeats the calculation when a result is saved
