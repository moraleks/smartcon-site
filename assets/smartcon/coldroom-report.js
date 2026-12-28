// Cold-room wording shared by the calculator page and the downloaded files.
import {number} from './office.js'
export const words = en => {
  const t = (ka, english) => en ? english : ka
  const m = t('მ','m'), kg = t('კგ','kg'), hours = t('სთ','h')
  return {
    kw:t('კვტ','kW'),m,mm:t('მმ','mm'),pc:t('ცალი','pc'),
    // id, label, unit
    numbers:[
      ['L',t('სიგრძე','Length'),m],['W',t('სიგანე','Width'),m],['H',t('სიმაღლე','Height'),m],
      ['ti',t('შენახვის ტემპერატურა','Storage temperature'),'°'],
      ['tp',t('შემოსული პროდუქტის ტემპერატურა','Incoming product temperature'),'°'],
      ['day',t('დღეში შემოდის','Arrives per day'),kg],['stock',t('სულ ინახება','Total stored'),kg],
      ['hrs',t('გაგრილების დრო','Cooling time'),hours],['man',t('ადამიანის მუშაობა დღეში','People working per day'),hours],
      ['lit',t('განათება დღეში','Lighting per day'),hours],['run',t('აგრეგატის მუშაობა დღეში','Unit running per day'),hours],
      ['safe',t('მარაგი','Safety margin'),'%']
    ],
    product:t('პროდუქტი','Product'),
    place:t('სად დგას საკანი','Where the room stands'),
    places:[['25',t('შენობაში, გრილ სივრცეში','Indoors, cool space')],['32',t('შენობაში, კონდიციონერის გარეშე','Indoors, no air conditioning')],['35',t('ცხელ სამზარეულოში','In a hot kitchen')],['35s',t('გარეთ, მზეზე','Outdoors, in the sun')]],
    door:t('კარი რამდენად ხშირად იღება','How often the door opens'),
    doors:[['1',t('იშვიათად','Rarely')],['2',t('ჩვეულებრივად','Normally')],['3',t('ძალიან ხშირად','Very often')]],
    panel:t('პანელის სისქე','Panel thickness'),
    grade:t('პანელის ხარისხი','Panel grade'),
    grades:[['economy',t('ეკონომ','Economy')],['standard',t('სტანდარტული','Standard')],['premium',t('პრემიუმ','Premium')]],
    floor:t('იატაკი','Floor'),
    floors:[['1',t('თბოიზოლაციით','Insulated')],['0',t('თბოიზოლაციის გარეშე','Not insulated')]],
    capacity:t('საჭირო სამაცივრო სიმძლავრე','Required refrigeration capacity'),
    sources:t('საიდან მოდის სითბო','Where the heat comes from'),
    heat:{wall:t('კედლები, ჭერი, იატაკი','Walls, ceiling, floor'),air:t('კარიდან შემოსული ჰაერი','Air through the door'),
      prod:t('პროდუქტის გაგრილება','Cooling the product'),work:t('ადამიანები და განათება','People and lighting'),fan:t('ვენტილატორი და გალღობა','Fans and defrost')},
    energy:t('დახარჯული ელექტროენერგია','Electricity used'),
    costByThickness:t('ხარჯი თვეში, პანელის სისქის მიხედვით','Cost per month, by panel thickness'),
    byThickness:t('თვეში, პანელის სისქის მიხედვით','Per month, by panel thickness'),
    energyNote:t('ელექტროენერგია დაახლოებით არის დათვლილი, საკნის გარშემო მითითებული ტემპერატურისთვის. გრილ თვეებში ხარჯი ნაკლებია.','Electricity is approximate, for the chosen temperature around the room. Cooler months use less.'),
    needs:t('რა დაგჭირდებათ','What you will need'),
    price:t('ხარჯთაღრიცხვა','Cost estimate'),
    total:t('სულ, დაახლოებით','Total, approximately'),
    byEngineer:t('ასეთი საკნის ფასს ინჟინერი ინდივიდუალურად დაითვლის. დაგვიკავშირდით.','An engineer prices a room like this individually. Please contact us.'),
    afterVisit:t('საბოლოო ფასს ინჟინერი ობიექტის ნახვის შემდეგ დაადასტურებს.','An engineer confirms the final price after seeing the site.'),
    preliminary:t('წინასწარი შეფასებაა. პანელის ფართობი შიდა ზომებით არის დათვლილი. საბოლოო არჩევანსა და ფასს ინჟინერი დაადასტურებს.','Preliminary estimate. Panel area uses the internal dimensions. An engineer confirms the final selection and price.')
  }
}
export function warnings(room, result, en) {
  const notes = []
  if (result.freezes) notes.push(en ? 'The product freezes here. That usually needs a separate freezing unit.' : 'პროდუქტი აქ იყინება. ამას ჩვეულებრივ ცალკე საყინულე დანადგარი სჭირდება.')
  if (room.ti < 0 && !room.floor) notes.push(en ? 'Below zero the floor must be insulated.' : 'ნულს ქვემოთ იატაკის თბოიზოლაცია აუცილებელია.')
  return notes
}
// What the room needs: label, value, unit
export function needs(room, result, en) {
  const w = words(en), t = (ka, english) => en ? english : ka
  return [[t('საიზოლაციო პანელი','Insulated panels')+`, ${room.mm} ${w.mm}`,result.panels,w.m+'²'],
    [t('სამაცივრე კარი','Cold-room door'),1,w.pc],
    [t('სამაცივრე აგრეგატი','Refrigeration unit'),result.kw,w.kw],
    [t('ჰაერგამაგრილებელი','Air cooler'),result.kw,w.kw],
    [t('დუღილის ტემპერატურა, დაახლოებით','Evaporating temperature, about'),room.ti-8,'°']]
}
// Electricity rows: label, value, unit. usage comes from coldroom.usage(). tariff is in tetri per kWh;
// without it the costs are left out.
export function energyUse(room, usage, en, tariff, currency = '₾') {
  const w = words(en), t = (ka, english) => en ? english : ka
  const unit = t('კვტ·სთ','kWh'), day = usage.find(([mm]) => mm === room.mm)[1]
  const cost = value => Math.round(value*30*tariff/100)
  const each = (count, measure) => usage.map(([mm,value]) => [`${mm} ${w.mm}${mm === room.mm ? t(' (არჩეული)',' (chosen)') : ''}`,count(value),measure])
  return {chosen:[[t('დღეში, დაახლოებით','Per day, about'),Math.round(day*10)/10,unit],[t('თვეში, დაახლოებით','Per month, about'),Math.round(day*30),unit],
      ...tariff ? [[t('ხარჯი თვეში, დაახლოებით','Cost per month, about'),cost(day),currency]] : []],
    compared:each(value => Math.round(value*30),unit),
    costs:tariff ? each(cost,currency) : null,
    notes:[w.energyNote,...tariff ? [t(`ხარჯი ბიზნესის ტარიფით არის დათვლილი: ერთი კილოვატსაათი ${number(tariff,en,2)} თეთრი.`,`The cost uses the business tariff: ${number(tariff,en,2)} tetri per kWh.`)] : []]}
}

// Turns one calculation into a report for office.js.
// estimate: undefined when no price was asked for, null when an engineer has to price the room.
export function coldroomReport({room, result, usage, estimate, tariff, date, details = []}, products, en) {
  const w = words(en), t = (ka, english) => en ? english : ka
  const round = v => Math.round(v*10)/10
  const option = (list, id) => list.find(o => o[0] === id)[1]
  const inputs = [...w.numbers.map(([id,label,unit]) => id === 'safe' ? [label,room.safe/100,'','percent'] : [label,room[id],unit])]
  inputs.splice(3,0,[w.product,products[room.prod][en ? 1 : 0],''])
  inputs.push([w.place,option(w.places,room.to+(room.sun ? 's' : '')),''],[w.door,option(w.doors,String(room.door)),''],
    [w.panel,room.mm,w.mm],...room.grade ? [[w.grade,option(w.grades,room.grade),'']] : [],[w.floor,option(w.floors,room.floor ? '1' : '0'),''])
  const units = {m2:w.m+'²',kw:w.kw,pc:w.pc}
  const energy = energyUse(room,usage,en,tariff,t('ლარი','GEL'))
  const sections = [
    {title:w.energy,rows:energy.chosen},{title:w.byThickness,rows:energy.compared},
    ...energy.costs ? [{title:w.costByThickness,rows:energy.costs}] : [],
    {title:w.needs,rows:needs(room,result,en).map(([label,value,unit]) => [label,round(value),unit])}
  ]
  if (estimate) sections.push({title:w.price,rows:[...estimate.lines.map(line => [en && line.en || line.name,round(line.quantity),units[line.unit]]),
    [w.total,estimate.total,t('ლარი','GEL'),'total']]})
  sections.push({title:t('შეყვანილი მონაცემები','Entered data'),rows:inputs},
    {title:w.sources,rows:Object.entries(result.heat).sort((a,b) => b[1]-a[1]).map(([id,v]) => [w.heat[id],Math.round(v/result.total*100)/100,'','percent'])})
  return {en,date,details,title:t('სამაცივრო საკნის გაანგარიშება','Cold-room calculation'),
    headline:[w.capacity,round(result.kw),w.kw],warnings:warnings(room,result,en),sections,
    notes:[w.preliminary,...energy.notes,...estimate ? [w.afterVisit] : estimate === null ? [w.byEngineer] : []]}
}
