// Solar station wording shared by the calculator page and the downloaded files.
export const solarWords = en => {
  const t = (ka, english) => en ? english : ka
  const kwh = t('კვტსთ','kWh'), kwp = t('კვტპ','kWp'), m2 = t('მ²','m²')
  return {
    kwh,kwp,m2,kw:t('კვტ','kW'),pc:t('ცალი','pc'),
    // id, label, unit
    numbers:[
      ['area',t('თავისუფალი ფართობი','Free area'),m2],['tilt',t('დახრის კუთხე','Tilt'),'°'],
      ['use',t('მოხმარება თვეში','Use per month'),kwh],
      ['cover',t('მოხმარების რა ნაწილი დაიფაროს','Share of use to cover'),'%'],
      ['kw',t('სადგურის სიმძლავრე','Station size'),kwp],['bat',t('აკუმულატორის ტევადობა','Battery capacity'),kwh],
      ['watt',t('ერთი პანელის სიმძლავრე','Panel power'),t('ვტ','W')],['size',t('ერთი პანელის ფართობი','Panel area'),m2],
      ['loss',t('სისტემის დანაკარგი','System losses'),'%'],['wear',t('პანელის ცვეთა წელიწადში','Panel wear per year'),'%']
    ],
    choices:{
      city:[t('უახლოესი ქალაქი','Nearest city'),Object.fromEntries(Object.entries(solar.cities).map(([id,c]) => [id,c[en ? 1 : 0]]))],
      place:[t('სად დადგება','Where it will stand'),{pitched:t('დახრილ სახურავზე','On a pitched roof'),flat:t('ბრტყელ სახურავზე','On a flat roof'),ground:t('მიწაზე','On the ground')}],
      dir:[t('საით უყურებს პანელი','Direction the panels face'),{s:t('სამხრეთი','South'),se:t('სამხრეთ-აღმოსავლეთი','South-east'),sw:t('სამხრეთ-დასავლეთი','South-west'),
        e:t('აღმოსავლეთი','East'),w:t('დასავლეთი','West'),ew:t('ნახევარი აღმოსავლეთით, ნახევარი დასავლეთით','Half east, half west'),
        ne:t('ჩრდილო-აღმოსავლეთი','North-east'),nw:t('ჩრდილო-დასავლეთი','North-west'),n:t('ჩრდილოეთი','North')}],
      shade:[t('ჩრდილი','Shade'),{none:t('არ არის','None'),low:t('მცირე, დილით ან საღამოს','Slight, morning or evening'),mid:t('საშუალო, ხე ან მეზობელი შენობა','Medium, a tree or a building'),high:t('ძლიერი, დღის დიდ ნაწილში','Heavy, much of the day')}],
      user:[t('ვინ იყენებს','Type of customer'),{home:t('საცხოვრებელი სახლი','Home'),business:t('ბიზნესი','Business')}],
      profile:[t('როდის იხარჯება ენერგია','When energy is used'),{evening:t('ძირითადად საღამოს','Mostly in the evening'),home:t('მთელი დღე, ვიღაც სახლშია','All day, someone is at home'),
        work:t('სამუშაო საათებში','During working hours'),always:t('თანაბრად, დღე და ღამე','Evenly, day and night')}],
      season:[t('მოხმარება წლის განმავლობაში','Use through the year'),{even:t('თითქმის თანაბარი','Almost even'),winter:t('ზამთარში მეტი, დენით გათბობა','More in winter, electric heating'),summer:t('ზაფხულში მეტი, კონდიცირება','More in summer, cooling')}]
    },
    months:t('იანვარი თებერვალი მარტი აპრილი მაისი ივნისი ივლისი აგვისტო სექტემბერი ოქტომბერი ნოემბერი დეკემბერი',
      'January February March April May June July August September October November December').split(' '),
    capacity:t('სადგურის სიმძლავრე','Station size'),
    station:t('სადგური','Station'),energy:t('ენერგია წელიწადში','Energy per year'),money:t('ფასი და სარგებელი','Price and savings'),
    monthly:t('გამომუშავება თვეების მიხედვით','Output by month'),
    made:t('გამომუშავება','Output'),used:t('მოხმარება','Use'),
    years:t('წელი','years'),
    byEngineer:t('ამ სადგურის ფასს ინჟინერი ინდივიდუალურად დაითვლის. დაგვიკავშირდით.','An engineer prices this station individually. Please contact us.'),
    preliminary:t('წინასწარი შეფასებაა. რეალური გამომუშავება ამინდზე, ჩრდილსა და მონტაჟზეა დამოკიდებული. საბოლოო პროექტს ინჟინერი ობიექტის ნახვის შემდეგ ადგენს.',
      'Preliminary estimate. Actual output depends on weather, shade and installation. An engineer prepares the final design after seeing the site.'),
    rules:t('დანაზოგი დათვლილია ნეტო დარიცხვის წესით, რომელიც 2027 წლის 1 იანვრიდან ახალ სადგურებზე მოქმედებს: ქსელში მიცემული ენერგია მოხმარებულზე იაფად ფასდება. გამოყენებულია გაანგარიშების დღეს მოქმედი ტარიფები, მათი ზრდა კი სავარაუდოა.',
      'Savings follow net billing, which applies to new stations from 1 January 2027: energy sent to the grid is paid less than energy taken from it. It uses the tariffs in force on the day of the calculation and an assumed growth rate.')
  }
}
export function solarWarnings(x, r, en) {
  const t = (ka, english) => en ? english : ka, notes = []
  if (r.room !== null && r.panels > r.room) notes.push(t(`ამდენი პანელი მითითებულ ფართობზე ვერ დაეტევა. ეტევა ${r.room}.`,`This many panels will not fit in the given area. It holds ${r.room}.`))
  if (r.quality < .75) notes.push(t('ამ მდებარეობით სადგური ბევრ ენერგიას კარგავს. სჯობს სხვა მხარე ან კუთხე შეარჩიოთ.','This position loses a lot of energy. Consider another direction or tilt.'))
  if (r.made > r.used*1.1) notes.push(t('სადგური მოხმარებაზე მეტს გამოიმუშავებს. ზედმეტი ენერგია ქსელში იაფად იყიდება.','The station makes more than you use. The surplus is sold to the grid at a low price.'))
  return notes
}
// Rows for the page and the files: label, value, unit, kind
export function solarStation(x, r, en) {
  const w = solarWords(en), t = (ka, english) => en ? english : ka
  return [[t('პანელების რაოდენობა','Number of panels'),r.panels,w.pc],
    [t('ინვერტორის სიმძლავრე, დაახლოებით','Inverter power, approximately'),r.inverter,w.kw],
    ...x.bat ? [[t('აკუმულატორი','Battery'),x.bat,w.kwh]] : [],
    [t('საჭირო ფართობი','Area needed'),Math.ceil(r.space),w.m2],
    [t('გამომუშავება საუკეთესო მდებარეობასთან შედარებით','Output compared with the best position'),Math.round(r.quality*100)/100,'','percent']]
}
export function solarEnergy(x, r, en) {
  const w = solarWords(en), t = (ka, english) => en ? english : ka
  return [[w.made,Math.round(r.made),w.kwh],
    [t('ერთი კილოვატი პანელი გამოიმუშავებს','Output of one kilowatt of panels'),Math.round(r.specific),w.kwh],
    [t('თვითონ იყენებთ','You use yourself'),Math.round(r.own),w.kwh],
    [t('ქსელში მიდის','Sent to the grid'),Math.round(r.sold),w.kwh],
    [t('ქსელიდან მოდის','Taken from the grid'),Math.round(r.bought),w.kwh],
    [t('მზე ფარავს თქვენს მოხმარებას','Solar covers your use'),Math.round(r.own/r.used*100)/100,'','percent']]
}
// sum is the server's estimate. Its total is null when an engineer has to price the station.
export function solarMoney(sum, en) {
  const w = solarWords(en), t = (ka, english) => en ? english : ka
  return [...sum.total ? [[t('სადგურის ფასი, დაახლოებით','Station price, approximately'),sum.total,'₾','total']] : [],
    [t('ნაკლები გადასახადი წელიწადში','Lower bills per year'),sum.saved,'₾'],
    [t('ქსელში მიცემულიდან წელიწადში','From energy sent to the grid, per year'),sum.earned,'₾'],
    ...sum.total ? [
      sum.payback === null ? [t('უკუგების ვადა','Payback time'),t('25 წელზე მეტი','More than 25 years'),''] : [t('უკუგების ვადა','Payback time'),sum.payback,w.years],
      ...sum.rate === null ? [] : [[t('წლიური სარგებელი ჩადებულ თანხაზე','Yearly return on the investment'),Math.round(sum.rate*100)/100,'','percent']],
      [t('სუფთა მოგება 25 წელიწადში','Net gain over 25 years'),sum.lifetime-sum.total,'₾','total']]
      : [[t('სულ სარგებელი 25 წელიწადში','Total benefit over 25 years'),sum.lifetime,'₾','total']]]
}
export function solarReport({input:x, result:r, estimate, date, details = []}, en) {
  const w = solarWords(en), t = (ka, english) => en ? english : ka
  const optional = ['area','bat']
  return {en,date,details,title:t('მზის ელექტროსადგურის გაანგარიშება','Solar station calculation'),
    headline:[w.capacity,Math.round(r.kwp*10)/10,w.kwp],warnings:solarWarnings(x,r,en),
    sections:[
      {title:w.station,rows:solarStation(x,r,en)},
      {title:w.energy,rows:solarEnergy(x,r,en)},
      ...estimate ? [{title:w.money,rows:solarMoney(estimate,en)}] : [],
      {title:w.monthly,rows:r.months.map(([made],i) => [w.months[i],Math.round(made),w.kwh])},
      {title:t('შეყვანილი მონაცემები','Inputs'),rows:[...Object.entries(w.choices).map(([id,[label,options]]) => [label,options[x[id]],'']),
        ...w.numbers.filter(([id]) => x[id] || !optional.includes(id)).map(([id,label,unit]) => [label,x[id],unit])]}
    ],
    notes:[w.preliminary,...estimate ? [w.rules,...estimate.total ? [] : [w.byEngineer]] : []]}
}
