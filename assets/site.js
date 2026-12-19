{
/* ===== კონფიგურაცია: აქ ჩაწერეთ თქვენი მონაცემები ===== */
const CONFIG={
 phone:"",            // მაგ. "+995 5XX XX XX XX"
 whatsapp:"",         // მხოლოდ ციფრები, მაგ. "9955XXXXXXXX"
 email:"",            // მაგ. "info@smartcon.ge"
 address:"",          // მაგ. "თბილისი, ..."
 hours:"ორშ–შაბ, 10:00–19:00",
 formEndpoint:""      // ფორმის მისაღები მისამართი (მაგ. Formspree ან საკუთარი სერვერი)
};
/* საორიენტაციო ფასები ლარში (ჩაანაცვლეთ თქვენი ფასებით) */
const PRICE={
 ac:{7:1250,9:1350,12:1650,18:2350,24:2950,30:3800,36:4500,48:5900,60:7200},
 solarPerKwp:[[10,2600],[50,2300],[1e9,2000]],
 cctvPerCam:{2:350,4:450,8:650}
};
/* შესრულებული ობიექტები: დაამატეთ ჩანაწერები ამ სიაში */
const PROJECTS=[
 // {title:"ოფისი, ვაკე", city:"თბილისი", year:2025, tags:["ac","vent","net"], img:"img/office-vake.jpg", text:"1200 მ², VRF სისტემა, რეკუპერაცია, 80 ქსელის წერტილი"}
];
/* სატესტო ობიექტები: ჩანს მხოლოდ მაშინ, როცა PROJECTS ცარიელია. რეალური ობიექტების დამატების შემდეგ ავტომატურად ქრება */
const DEMO=[
 {title:"ბიზნეს-ცენტრი",city:"თბილისი",year:2025,tags:["ac","vent","fire","net"],img:"https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=640&h=480&fit=crop&q=70&auto=format",text:"VRF კონდიცირება, მომწოდებელ-გამწოვი ვენტილაცია, მისამართიანი სახანძრო სისტემა"},
 {title:"საცხოვრებელი კომპლექსი",city:"ბათუმი",year:2025,tags:["elec","fire","cctv"],img:"https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=640&h=480&fit=crop&q=70&auto=format",text:"ელ. ქსელები, სახანძრო სიგნალიზაცია, ეზოს ვიდეოკონტროლი"},
 {title:"მზის სადგური საწარმოსთვის",city:"რუსთავი",year:2024,tags:["solar","elec"],img:"https://images.unsplash.com/photo-1611365892117-00ac5ef43c90?w=640&h=480&fit=crop&q=70&auto=format",text:"სახურავის სადგური ნეტო-აღრიცხვით"},
 {title:"ოფისის სერვერული",city:"თბილისი",year:2024,tags:["net","elec"],img:"https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=640&h=480&fit=crop&q=70&auto=format",text:"სტრუქტურირებული ქსელი, Wi-Fi, სერვერული კარადა"},
 {title:"საწარმოს ელექტრომომარაგება",city:"ქუთაისი",year:2023,tags:["elec"],img:"https://images.unsplash.com/photo-1555963966-b7ae5404b6ed?w=640&h=480&fit=crop&q=70&auto=format",text:"ფარები, შემყვანი ხაზი, დამიწება"},
 {title:"სავაჭრო ცენტრი",city:"თბილისი",year:2023,tags:["vent","cold","cctv"],img:"https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=640&h=480&fit=crop&q=70&auto=format",text:"ვენტილაცია, სამაცივრო კამერები, ვიდეოკამერები"}
];
const BRANDS=[]; // მაგ. ["Daikin","Hikvision","Huawei"]

const SLUG={ac:"kondicireba",vent:"ventilacia",cold:"samacivro",elec:"eleqtroba",fire:"saxandzro",net:"qselebi",cctv:"videokamerebi",solar:"mzis-sadgurebi"};
const IMG={ac:"https://images.unsplash.com/photo-1497366216548-37526070297c?w=640&h=400&fit=crop&q=70&auto=format",vent:"https://images.unsplash.com/photo-1513828583688-c52646db42da?w=640&h=400&fit=crop&q=70&auto=format",cold:"https://images.unsplash.com/photo-1580982172477-9373ff52ae43?w=640&h=400&fit=crop&q=70&auto=format",elec:"https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=640&h=400&fit=crop&q=70&auto=format",fire:"https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=640&h=400&fit=crop&q=70&auto=format",net:"https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=640&h=400&fit=crop&q=70&auto=format",cctv:"https://images.unsplash.com/photo-1557597774-9d273605dfa9?w=640&h=400&fit=crop&q=70&auto=format",solar:"https://images.unsplash.com/photo-1509391366360-2e959784a276?w=640&h=400&fit=crop&q=70&auto=format"};
const SVC=[
 {id:"ac",t:"კონდიცირება და გათბობა",who:"ბინები, სახლები, ოფისები, სასტუმროები",l:["სპლიტ და მულტი-სპლიტ სისტემები","VRF/VRV ცენტრალური სისტემები","სითბური ტუმბოები და იატაკის გათბობა","ჩილერები და ფანკოილები"],calc:"ac",ic:'<rect x="3" y="5" width="18" height="8" rx="2"/><path d="M7 17v3M12 16v4M17 17v3M6 10h12"/>'},
 {id:"vent",t:"ვენტილაცია",who:"რესტორნები, ოფისები, სპორტდარბაზები, წარმოება",l:["მომწოდებელ-გამწოვი სისტემები","რეკუპერატორები სითბოს დაზოგვით","სამზარეულოს და პარკინგის გამწოვები","კვამლის გამწოვი სისტემები"],calc:"vent",ic:'<circle cx="12" cy="12" r="9"/><path d="M12 12c0-4 2-6 5-5M12 12c4 0 6 2 5 5M12 12c0 4-2 6-5 5M12 12c-4 0-6-2-5-5"/>'},
 {id:"cold",t:"სამაცივრო დანადგარები",who:"მარკეტები, საწყობები, რესტორნები, ფერმები",l:["მაცივარ და საყინულე კამერები","სამაცივრო აგრეგატები და ცენტრალური სისტემები","სავაჭრო სამაცივრო ვიტრინები","სერვისი და გაუმართაობის აღმოფხვრა"],calc:"cold",ic:'<path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 4l3 2 3-2M9 20l3-2 3 2"/>'},
 {id:"elec",t:"ელექტროობა და ავტომატიზაცია",who:"ყველა ტიპის ობიექტი",l:["შიდა და გარე ელ. ქსელები, ფარები","განათება და ავარიული განათება","შენობის მართვის სისტემა (BMS) და ჭკვიანი სახლი","დამიწება და მეხდაცვა"],calc:"elec",ic:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'},
 {id:"fire",t:"სახანძრო სიგნალიზაცია",who:"კომერციული და საზოგადოებრივი შენობები",l:["მისამართიანი და ზონური სისტემები","ხმოვანი გაფრთხილება და ევაკუაცია","ხანძარქრობის ავტომატური სისტემები","სახანძრო ინსპექციისთვის მზადება"],calc:"fire",ic:'<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-4 5-4 7-2-1-3-3-3-3-1 2-2 4-2 8 0 4 3 7 7 7z"/>'},
 {id:"net",t:"ქსელები და ინტერნეტი",who:"ოფისები, სასტუმროები, სახლები",l:["სტრუქტურირებული საკაბელო ქსელი","Wi-Fi დაფარვა მთელ შენობაზე","სერვერული და კომუნიკაციის კარადები","ოპტიკური ხაზები და დომოფონი"],calc:"net",ic:'<path d="M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0"/><circle cx="12" cy="20" r="1"/>'},
 {id:"cctv",t:"ვიდეოკამერები და დაცვა",who:"მაღაზიები, საწყობები, სახლები, კომპლექსები",l:["IP ვიდეოსათვალთვალო სისტემები","დაშვების კონტროლი და ტურნიკეტები","დაცვის სიგნალიზაცია","დისტანციური ყურება ტელეფონიდან"],calc:"cctv",ic:'<rect x="2" y="7" width="14" height="8" rx="2"/><path d="m16 10 5-3v8l-5-3M6 15v5M3 20h6"/>'},
 {id:"solar",t:"მზის ელექტროსადგურები",who:"სახლები, ბიზნესი, სოფლის მეურნეობა",l:["სახურავის და მიწის სადგურები","ქსელთან მიერთებული და ავტონომიური სისტემები","აკუმულატორები და ენერგიის შენახვა","დოკუმენტაცია ქსელთან მიერთებისთვის"],calc:"solar",ic:'<rect x="3" y="10" width="18" height="10"/><path d="M3 15h18M9 10v10M15 10v10M12 2v3M5 5l1.5 1.5M19 5l-1.5 1.5"/>'}
];
const SVCN=Object.fromEntries(SVC.map(s=>[s.id,s.t]));

const $=i=>document.getElementById(i);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nf=(x,d=0)=>Number(x).toLocaleString("ka-GE",{maximumFractionDigits:d,minimumFractionDigits:0});
const up=(arr,x)=>arr.find(a=>a>=x)??arr[arr.length-1];

/* ===== კალკულატორები ===== */
const sel=(id,label,opts,def=0)=>({id,label,type:"sel",opts,def});
const num=(id,label,def,min=0,step=1)=>({id,label,type:"num",def,min,step});
const CALCS=[
 {id:"ac",t:"კონდიციონერი",d:"ოთახისთვის საჭირო გაგრილების სიმძლავრე და შესაბამისი კონდიციონერის ზომა.",
  f:[num("area","ოთახის ფართი, მ²",25,1),num("h","ჭერის სიმაღლე, მ",2.8,2,0.1),sel("sun","მზის მხარე",[["ჩრდილიანი, ჩრდილოეთი",30],["საშუალო",35],["მზიანი, დიდი მინები",40]],1),num("ppl","ადამიანები ოთახში",2,0),sel("use","ოთახის დანიშნულება",[["საცხოვრებელი",100],["ოფისი",130],["კაფე, მაღაზია, დარბაზი",180]]),num("eq","ტექნიკა (კომპიუტერი, ტელევიზორი), ვტ",300,0,50)],
  run(v){const W=v.area*v.h*v.sun+v.ppl*v.use+v.eq;const kw=W/1000,btu=kw*3412;const sizes=[7,9,12,18,24,30,36,48,60];let rec,price,n=1;
   if(btu/1000<=60){rec=up(sizes,btu/1000);price=PRICE.ac[rec]}else{n=Math.ceil(btu/24000);rec=24;price=PRICE.ac[24]*n}
   return{big:["საჭირო სიმძლავრე",`${nf(kw,1)} კვტ`],rows:[["ბრიტანული სითბური ერთეული (BTU)",nf(btu)],["რეკომენდებული მოდელი",(n>1?n+" × ":"")+rec+" 000 BTU"],["ინვერტორული კლასი","რეკომენდებულია, ზოგავს 30–40%-მდე"],["საორიენტაციო ბიუჯეტი მონტაჟით",`${nf(price*.9)}–${nf(price*1.15)} ₾`]],note:n>1?"დიდი სივრცისთვის უმჯობესია მულტი-სპლიტ ან VRF სისტემა. ზუსტ გადაწყვეტას ინჟინერი შემოგთავაზებთ.":"ფასი მოიცავს სტანდარტულ მონტაჟს 3 მეტრამდე მილით."}}},
 {id:"vent",t:"ვენტილაცია",d:"საჭირო ჰაერცვლა (მ³/სთ), მთავარი ჰაერსატარის ზომა და დანადგარის ტიპი.",
  f:[num("area","ფართი, მ²",120,1),num("h","ჭერის სიმაღლე, მ",3,2,0.1),sel("type","სივრცის ტიპი",[["ოფისი",4,60],["რესტორნის დარბაზი",8,40],["კომერციული სამზარეულო",15,0],["სპორტდარბაზი",6,80],["საკონფერენციო დარბაზი",6,40],["მაღაზია",3,40],["საცხოვრებელი",1.5,30],["საწყობი",2,0],["მიწისქვეშა პარკინგი",6,0]]),num("ppl","ადამიანების რაოდენობა",15,0)],
  run(v,o){const [ach,rate]=o.type;const V=v.area*v.h;const q=Math.max(V*ach,v.ppl*rate);const Q=Math.ceil(q/50)*50;const A=Q/3600/5;const d=Math.sqrt(4*A/Math.PI)*1000;const rd=up([100,125,160,200,250,315,355,400,450,500,560,630,710,800,900,1000,1250],d);
   const kw=Q/3600*1.6*2;const rec=[2,4,6].includes(v.type)?"ცალკე გამწოვი სისტემა":Q<=6000?"რეკუპერატორი (სითბოს დაბრუნებით)":"ცენტრალური მომწოდებელ-გამწოვი დანადგარი რეკუპერაციით";
   return{big:["საჭირო ჰაერცვლა",`${nf(Q)} მ³/სთ`],rows:[["ჰაერცვლის ჯერადობა",`${nf(Q/V,1)} ჯერ საათში`],["მთავარი ჰაერსატარი (5 მ/წმ)",`Ø ${rd} მმ`],["რეკომენდებული დანადგარი",rec],["ვენტილატორების სიმძლავრე",`≈ ${nf(kw,1)} კვტ`]],note:"რეკუპერატორი ზამთარში გამავალი ჰაერის სითბოს 70–90%-ს აბრუნებს და გათბობის ხარჯს მნიშვნელოვნად ამცირებს."}}},
 {id:"cold",t:"სამაცივრე კამერა",d:"მაცივარი ან საყინულე კამერის გაგრილების სიმძლავრე და პანელების რაოდენობა.",
  f:[num("L","სიგრძე, მ",3,1,0.1),num("W","სიგანე, მ",2.5,1,0.1),num("H","სიმაღლე, მ",2.5,1.8,0.1),sel("mode","ტემპერატურა",[["+2…+6 °C, მაცივარი",45,"80–100"],["−18…−22 °C, საყინულე",75,"120–150"],["+8…+14 °C, ბოსტნეული, ღვინო",35,"60–80"]]),sel("door","კარის გაღება",[["იშვიათად",1],["საშუალოდ",1.2],["ხშირად",1.4]],1)],
  run(v,o){const V=v.L*v.W*v.H;const k=V<20?1.3:V<50?1.1:1;const kw=V*o.mode[0]*k*o.door[0]/1000;const S=2*(v.L*v.W+v.L*v.H+v.W*v.H);
   const t=kw<3?"მონობლოკი (კედელზე ან ჭერზე)":kw<15?"სპლიტ-სისტემა გარე აგრეგატით":"ცენტრალური სამაცივრო სადგური";
   return{big:["გაგრილების სიმძლავრე",`${nf(kw,1)} კვტ`],rows:[["კამერის მოცულობა",`${nf(V,1)} მ³`],["სენდვიჩ-პანელის ფართი",`${nf(S,1)} მ²`],["პანელის სისქე",`${o.mode[1]} მმ`],["აგრეგატის ტიპი",t]],note:"გათვლა ეფუძნება სტანდარტულ დატვირთვას. დიდი რაოდენობით თბილი პროდუქტის ჩატვირთვისას სიმძლავრე იზრდება."}}},
 {id:"elec",t:"ელექტროობა",d:"ობიექტის ელექტრო სიმძლავრე, ერთფაზა თუ სამფაზა, მთავარი ავტომატი და კაბელი.",
  f:[num("area","ფართი, მ²",150,1),sel("type","ობიექტის ტიპი",[["ბინა",40],["კერძო სახლი",50],["ოფისი",60],["მაღაზია",70],["რესტორანი, კაფე",150],["მცირე წარმოება",200]],1),num("ext","დამატებითი დიდი დატვირთვა (გათბობა, ქვაბი), კვტ",6,0,0.5),sel("ev","ელექტრომობილის დამტენი",[["არ არის",0],["7.4 კვტ",7.4],["11 კვტ",11],["22 კვტ",22]])],
  run(v,o){const base=v.area*o.type[0]/1000;const inst=base+v.ext+o.ev[0];const P=base*.6+v.ext*.8+o.ev[0];const three=P>11;const I=three?P*1000/(1.732*400*.95):P*1000/(230*.95);
   const br=up([16,20,25,32,40,50,63,80,100,125,160,200,250],I*1.1);const cab={16:2.5,20:4,25:4,32:6,40:10,50:10,63:16,80:25,100:35,125:50,160:70,200:95,250:120}[br];
   return{big:["საანგარიშო სიმძლავრე",`${nf(P,1)} კვტ`],rows:[["დადგმული სიმძლავრე",`${nf(inst,1)} კვტ`],["კვება",three?"სამფაზა, 400 ვ":"ერთფაზა, 230 ვ"],["საანგარიშო დენი",`${nf(I,1)} ა`],["მთავარი ავტომატი",`${br} ა`],["შემყვანი კაბელი (სპილენძი)",`${cab} მმ²`],["აუცილებელია","დიფერენციალური დაცვა და იმპულსური ძაბვისგან დაცვა"]],note:"კაბელის ზუსტი კვეთი დამოკიდებულია ხაზის სიგრძესა და გაყვანის წესზე. საბოლოოდ ინჟინერი ადგენს."}}},
 {id:"solar",t:"მზის სადგური",d:"სადგურის სიმძლავრე, პანელები, სახურავის ფართი, ფასი და ანაზღაურების ვადა.",
  f:[num("kwh","თვიური მოხმარება, კვტ·სთ",500,10,10),num("tar","ტარიფი, ₾ / კვტ·სთ",0.3,0.01,0.01),num("cov","მოხმარების დაფარვა, %",100,10,5),sel("reg","რეგიონი",[["აღმოსავლეთ საქართველო",1400],["დასავლეთ საქართველო",1250],["მთიანი რეგიონი",1450]]),sel("pw","პანელის სიმძლავრე",[["450 ვტ",450],["550 ვტ",550],["600 ვტ",600]],2)],
  run(v,o){const year=v.kwh*12*v.cov/100;const kwp=year/o.reg[0];const n=Math.ceil(kwp*1000/o.pw[0]);const real=n*o.pw[0]/1000;const prod=real*o.reg[0];const roof=n*2.6*1.15;
   const per=PRICE.solarPerKwp.find(([m])=>real<=m)[1];const cost=real*per;const save=prod*v.tar;const pb=cost/save;
   return{big:["სადგურის სიმძლავრე",`${nf(real,1)} კვტ`],rows:[["პანელების რაოდენობა",`${n} ცალი`],["საჭირო სახურავის ფართი",`≈ ${nf(roof)} მ²`],["წლიური გამომუშავება",`≈ ${nf(prod)} კვტ·სთ`],["წლიური დანაზოგი",`≈ ${nf(save)} ₾`],["საორიენტაციო ღირებულება",`≈ ${nf(cost)} ₾`],["ანაზღაურების ვადა",`≈ ${nf(pb,1)} წელი`],["25 წლის წმინდა მოგება",`≈ ${nf(save*25*0.93-cost)} ₾`]],note:"საქართველოში მოქმედებს ნეტო-აღრიცხვა: ზაფხულის ზედმეტი გამომუშავება ქსელში გადის და ზამთრის მოხმარებას ფარავს."}}},
 {id:"cctv",t:"ვიდეოკამერები",d:"ჩანაწერის შესანახი დისკი, ჩამწერის არხები და კომუტატორი.",
  f:[num("n","კამერების რაოდენობა",8,1),sel("res","გარჩევადობა",[["2 მპ (Full HD)",2],["4 მპ",4],["8 მპ (4K)",8]],1),num("days","ჩანაწერის შენახვა, დღე",30,1),sel("mode","ჩაწერის რეჟიმი",[["უწყვეტი",1],["მოძრაობისას",0.4]])],
  run(v,o){const mb=o.res[0];const tb=v.n*mb*86400*v.days*o.mode[0]/8/1e6;const hdd=up([1,2,4,6,8,10,12,16,20,24,32,40,48,64,80,96],tb*1.1);const ch=up([4,8,16,32,64,128,256],v.n);const sw=up([4,8,16,24,48],v.n);const pr=v.n*PRICE.cctvPerCam[mb];
   return{big:["საჭირო მეხსიერება",`${nf(tb,1)} ტბ`],rows:[["რეკომენდებული დისკები",`${hdd} ტბ`],["ჩამწერი (NVR)",`${ch} არხი`],["PoE კომუტატორი",`${sw} პორტი`],["PoE სიმძლავრე",`≈ ${Math.ceil(v.n*8*1.3)} ვტ`],["საორიენტაციო ბიუჯეტი მონტაჟით",`${nf(pr*.85)}–${nf(pr*1.2)} ₾`]],note:"გათვლილია H.265 კოდეკით. სისტემის ყურება შესაძლებელია ტელეფონიდან, ნებისმიერი ადგილიდან."}}},
 {id:"fire",t:"სახანძრო სიგნალიზაცია",d:"დეტექტორების, ღილაკების და სირენების საორიენტაციო რაოდენობა.",
  f:[num("area","ჯამური ფართი, მ²",600,10),num("rooms","ოთახების რაოდენობა",15,1),num("fl","სართულები",2,1),num("ex","გასასვლელები სართულზე",2,1),sel("h","ჭერის სიმაღლე",[["3.5 მ-მდე",60],["3.5–6 მ",70],["6 მ-ზე მეტი",80]])],
  run(v,o){const det=Math.max(v.rooms,Math.ceil(v.area/o.h[0]))+Math.ceil(v.fl*0.5);const mcp=v.fl*Math.max(2,v.ex);const snd=Math.ceil(v.area/150)+v.fl;const addr=det>32;
   return{big:["კვამლის დეტექტორები",`≈ ${det} ცალი`],rows:[["ხელით ასამოქმედებელი ღილაკი",`${mcp} ცალი`],["სირენა და შუქ-სიგნალი",`${snd} ცალი`],["სისტემის ტიპი",addr?"მისამართიანი":"ზონური (ანალოგური)"],[addr?"მარყუჟები":"ზონები",addr?`${Math.ceil(det/120)||1}`:`${Math.ceil(det/20)}`]],note:"საბოლოო რაოდენობა დგინდება პროექტით, მოქმედი ხანძარსაწინააღმდეგო ნორმების მიხედვით."}}},
 {id:"net",t:"ქსელი და Wi-Fi",d:"ქსელის წერტილები, Wi-Fi წვდომის წერტილები, კაბელი და სერვერული კარადა.",
  f:[num("wp","სამუშაო ადგილები",20,1),num("area","ფართი, მ²",400,10),num("extra","სხვა მოწყობილობა (პრინტერი, ტელევიზორი)",4,0),sel("wall","კედლები",[["თაბაშირ-მუყაო, ღია სივრცე",140],["აგური, ბეტონი",90]])],
  run(v,o){const pts=v.wp*2+v.extra;const ap=Math.max(1,Math.ceil(v.area/o.wall[0]));const ports=Math.ceil((pts+ap)*1.2);const sw=Math.ceil(ports/48);const cable=(pts+ap)*35;const box=Math.ceil(cable/305);const U=up([6,9,12,15,18,22,27,32,42],sw*2*1+sw*2+6);
   return{big:["ქსელის წერტილები",`${pts} + ${ap} Wi-Fi`],rows:[["კომუტატორის პორტები (მარაგით)",`${ports}`],["კომუტატორები",`${sw} × 48 პორტი`],["კაბელი (Cat6)",`≈ ${nf(cable)} მ, ${box} კოჭა`],["სერვერული კარადა",`${U}U`]],note:"სამუშაო ადგილზე ორი წერტილი: კომპიუტერი და IP ტელეფონი ან მეორე მოწყობილობა."}}}
];


/* ===== სერვისები (მთავარი გვერდი) ===== */
if($("svcGrid"))$("svcGrid").innerHTML=SVC.map(s=>`<article class="svc"><img src="${IMG[s.id]}" alt="${s.t}" loading="lazy" width="640" height="400"><div class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">${s.ic}</svg></div><h3><a class="plain" href="/services/${SLUG[s.id]}/">${s.t}</a></h3><div class="who">${s.who}</div><ul>${s.l.map(x=>`<li>${x}</li>`).join("")}</ul><a href="/services/${SLUG[s.id]}/">დაწვრილებით</a></article>`).join("");

/* ===== კალკულატორები ===== */
const state={};
const one=document.querySelector("[data-calc-one]");
const LIST=one?CALCS.filter(c=>c.id===one.dataset.calcOne):CALCS;
if($("panels")){
 if($("tabs")&&!one)$("tabs").innerHTML=LIST.map((c,i)=>`<button role="tab" id="t_${c.id}" aria-selected="${i?"false":"true"}" aria-controls="p_${c.id}">${c.t}</button>`).join("");
 $("panels").innerHTML=LIST.map((c,i)=>`<div class="panel${i?"":" on"}" role="tabpanel" id="p_${c.id}">
 <div><h3>${c.t}</h3><p class="desc" style="margin-bottom:16px">${c.d}</p><div class="fs">${c.f.map(f=>`<label>${f.label}${f.type==="num"?`<input id="${c.id}_${f.id}" type="number" inputmode="decimal" min="${f.min}" step="${f.step}" value="${f.def}">`:`<select id="${c.id}_${f.id}">${f.opts.map((o,j)=>`<option value="${j}"${j===f.def?" selected":""}>${o[0]}</option>`).join("")}</select>`}</label>`).join("")}</div></div>
 <div class="res" id="r_${c.id}" aria-live="polite"></div></div>`).join("");
 LIST.forEach(c=>{calc(c);$(`p_${c.id}`).addEventListener("input",()=>calc(c))});
}
function calc(c){const v={},o={};for(const f of c.f){const e=$(`${c.id}_${f.id}`);if(f.type==="num"){let x=parseFloat(e.value);if(!isFinite(x)||x<f.min)x=f.min;v[f.id]=x}else{const opt=f.opts[+e.value]||f.opts[0];o[f.id]=opt.slice(1);v[f.id]=opt[1]}}
 const r=c.run(v,o);state[c.id]=r;
 $(`r_${c.id}`).innerHTML=`<div class="big"><small>${r.big[0]}</small><b>${r.big[1]}</b></div><table>${r.rows.map(([k,x])=>`<tr><td>${k}</td><td>${x}</td></tr>`).join("")}</table><p class="note">${r.note}</p><p class="note">შედეგი საორიენტაციოა. ზუსტი გათვლა და ფასი ობიექტის დათვალიერების შემდეგ.</p><button class="btn y" type="button" data-send="${c.id}">ზუსტი შეთავაზების მოთხოვნა</button>`;}
function openTab(id){if(!$(`t_${id}`))return;LIST.forEach(c=>{const on=c.id===id;$(`t_${c.id}`).setAttribute("aria-selected",on);$(`p_${c.id}`).classList.toggle("on",on)})}
if($("tabs")){$("tabs").addEventListener("click",e=>{const b=e.target.closest("button");if(b)openTab(b.id.slice(2))});
$("tabs").addEventListener("keydown",e=>{if(!/Arrow(Left|Right)/.test(e.key))return;const i=LIST.findIndex(c=>$(`t_${c.id}`).getAttribute("aria-selected")==="true");const n=(i+(e.key==="ArrowRight"?1:-1)+LIST.length)%LIST.length;openTab(LIST[n].id);const t=$(`t_${LIST[n].id}`);t.focus();t.scrollIntoView({block:"nearest",inline:"nearest"})});}
if(location.hash.startsWith("#calc-"))openTab(location.hash.slice(6));
document.addEventListener("click",e=>{const g=e.target.closest("[data-go]");if(g)openTab(g.dataset.go);
 const s=e.target.closest("[data-send]");if(s){const c=CALCS.find(x=>x.id===s.dataset.send),r=state[c.id];
  const ip=c.f.map(f=>{const el=$(`${c.id}_${f.id}`);return`${f.label}: ${f.type==="num"?el.value:el.options[el.selectedIndex].text}`}).join("\n");
  $("f_svc").value=c.id;$("f_msg").value=`კალკულატორი: ${c.t}\n${ip}\n\nშედეგი: ${r.big[0]} ${r.big[1]}\n${r.rows.map(([k,x])=>`${k}: ${x}`).join("\n")}`;
  location.hash="contact";$("f_name").focus({preventScroll:true})}});

/* ===== სწრაფი მოთხოვნა (მთავარი გვერდის ზედა ნაწილი) ===== */
if($("quick")){$("q_svc").innerHTML=SVC.map(s=>`<option value="${s.id}">${s.t}</option>`).join("");
 $("quick").addEventListener("submit",e=>{e.preventDefault();const id=$("q_svc").value;$("f_svc").value=id;if($("q_area").value)$("f_area").value=$("q_area").value;location.hash="contact";$("f_name").focus({preventScroll:true})});}

/* ===== ობიექტები ===== */
if($("pgrid")){const fixed=$("pgrid").dataset.filter;let pf=fixed||"all";
 function renderProjects(){const demo=!PROJECTS.length;const list=(demo?DEMO:PROJECTS).filter(p=>pf==="all"||(p.tags||[]).includes(pf));
  if($("pfilt"))$("pfilt").innerHTML=[["all","ყველა"],...SVC.map(s=>[s.id,s.t])].map(([k,t])=>`<button type="button" data-pf="${k}" aria-pressed="${k===pf}">${t}</button>`).join("");
  $("pgrid").innerHTML=list.length?list.slice(0,fixed?3:99).map(p=>`<article class="proj"><div class="ph">${p.img?`<img src="${esc(p.img)}" alt="${esc(p.title)}" loading="lazy">`:"ფოტო"}</div><div class="tx"><h3>${esc(p.title)}</h3><div style="color:var(--mut);font-size:14px">${esc(p.city||"")}${p.year?" · "+esc(p.year):""}</div><p style="font-size:15px;margin:8px 0 0">${esc(p.text||"")}</p><div class="tags">${(p.tags||[]).map(t=>`<span>${esc(SVCN[t]||t)}</span>`).join("")}</div></div></article>`).join("")
  :`<p class="note">ამ მიმართულებით ობიექტი ჯერ არ არის დამატებული.</p>`;
  if($("pdemo"))$("pdemo").textContent=demo?"სატესტო ფოტოები და აღწერები, რომლებიც შესრულებული ობიექტების რეალური მასალით ჩანაცვლდება.":"";}
 if($("pfilt"))$("pfilt").addEventListener("click",e=>{const b=e.target.closest("[data-pf]");if(b){pf=b.dataset.pf;renderProjects()}});
 renderProjects();}
if($("brands"))$("brands").innerHTML=BRANDS.length?BRANDS.map(b=>`<span>${esc(b)}</span>`).join(""):`<span class="e">აქ ჩაჯდება პარტნიორი ბრენდების ლოგოები</span>`;

/* ===== კონტაქტი ===== */
const tel=CONFIG.phone?"tel:"+CONFIG.phone.replace(/\s/g,""):"#contact";
const wa=CONFIG.whatsapp?"https://wa.me/"+CONFIG.whatsapp:"#contact";
document.querySelectorAll("[data-tel]").forEach(a=>{a.href=tel;if(CONFIG.phone&&a.dataset.tel==="text")a.textContent=CONFIG.phone});
document.querySelectorAll("[data-wa]").forEach(a=>{a.href=wa});
$("f_svc").innerHTML=[["","აირჩიეთ"],...SVC.map(s=>[s.id,s.t]),["multi","რამდენიმე სისტემა ერთად"]].map(([k,t])=>`<option value="${k}">${t}</option>`).join("");
if($("lead").dataset.svc)$("f_svc").value=$("lead").dataset.svc;
const blank="დაემატება მალე";
$("cinfo").innerHTML=[["ტელეფონი",CONFIG.phone?`<a href="${esc(tel)}">${esc(CONFIG.phone)}</a>`:blank],["ელფოსტა",CONFIG.email?`<a href="mailto:${esc(CONFIG.email)}">${esc(CONFIG.email)}</a>`:blank],["მისამართი",CONFIG.address?esc(CONFIG.address):blank],["სამუშაო საათები",esc(CONFIG.hours)]].map(([k,x])=>`<dt>${k}</dt><dd>${x}</dd>`).join("");
$("fyear").textContent="© "+new Date().getFullYear()+" Smartcon";

$("lead").addEventListener("submit",async e=>{e.preventDefault();const m=$("fmsg");const d={name:$("f_name").value.trim(),phone:$("f_phone").value.trim(),service:$("f_svc").options[$("f_svc").selectedIndex].text,city:$("f_city").value.trim(),area:$("f_area").value.trim(),message:$("f_msg").value.trim()};
 m.style.display="block";
 if(!d.name||!d.phone){m.textContent="გთხოვთ, მიუთითოთ სახელი და ტელეფონი.";return}
 const txt=`სახელი: ${d.name}\nტელეფონი: ${d.phone}\nმიმართულება: ${d.service}\nქალაქი: ${d.city}\nფართი: ${d.area}\n\n${d.message}`;
 if(CONFIG.formEndpoint){try{const r=await fetch(CONFIG.formEndpoint,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(d)});if(!r.ok)throw 0;m.textContent="მადლობა! განაცხადი მიღებულია, ინჟინერი მალე დაგიკავშირდებათ.";e.target.reset();return}catch{m.textContent="გაგზავნა ვერ მოხერხდა. გთხოვთ, დაგვირეკოთ.";return}}
 const wa=CONFIG.whatsapp?`<a class="btn" style="background:#101418;color:#fff" href="https://wa.me/${esc(CONFIG.whatsapp)}?text=${encodeURIComponent(txt)}">გაგზავნა WhatsApp-ით</a> `:"";
 m.innerHTML=`ონლაინ გაგზავნა ჯერ არ არის ჩართული. დააკოპირეთ ტექსტი და გამოგვიგზავნეთ${CONFIG.phone?" ან დაგვირეკეთ: "+esc(CONFIG.phone):""}.<pre>${esc(txt)}</pre>${wa}<button class="btn" type="button" id="cpy" style="background:#fff;color:#101418">ტექსტის კოპირება</button>`;
 $("cpy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(txt);$("cpy").textContent="დაკოპირდა"}catch{$("cpy").textContent="მონიშნეთ და დააკოპირეთ ხელით"}});
});
}
