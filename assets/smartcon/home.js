
const $=id=>document.getElementById(id),icon=name=>'<svg class="i" aria-hidden="true"><use href="#i'+name+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i))
const services=[
['გათბობა და კონდიცირება','AirVent','ოთახის კონდიციონერი, ცენტრალური გათბობა ან მრავალზონიანი სისტემა — შერჩევისას გავითვალისწინებთ სივრცის ზომას, დანიშნულებასა და თბოიზოლაციას.',0],
['ვენტილაცია','Wind','ჰაერის მიწოდებისა და გაწოვის სისტემები ოფისისთვის, სამზარეულოსა და საწარმოო სივრცისთვის. გააზიარეთ სივრცის გეგმა და ადამიანების რაოდენობა.'],
['სამაცივრე სისტემები','Snowflake','კომერციული მაცივრები და სამაცივრე კამერები. შერჩევისთვის მნიშვნელოვანია პროდუქტის ტიპი, დღიური დატვირთვა და შენახვის ტემპერატურა.',1],
['ელექტროობა','Zap','ელექტროგაყვანილობა, გამანაწილებელი ფარები და განათება. მიუთითეთ ფართობი და მოწყობილობები, რომელთა ჩართვასაც გეგმავთ.'],
['სახანძრო სიგნალიზაცია და ქსელები','Flame','ხანძრის აღმოჩენისა და შეტყობინების სისტემები, სუსტი დენები, ქსელის კაბელები და კარადები. მიუთითეთ ობიექტის ტიპი, სართულებისა და სამუშაო ადგილების რაოდენობა.'],
['ვიდეომეთვალყურეობა და უსაფრთხოება','Cctv','კამერები, ვიდეოჩანაწერების შენახვა და დაშვების კონტროლი. მოგვწერეთ რომელი ზონების დაცვა გჭირდებათ.'],
['მზის ელექტროსადგურები','Sun','მზის პანელების სისტემები სახურავსა და მიწაზე. პირველადი შეფასებისთვის გამოგვადგება მდებარეობა, თავისუფალი ფართობი და ენერგიის წლიური მოხმარება.',2],
['ჭკვიანი შენობები','Building2','შენობის ავტომატიზაცია. გათბობის, ვენტილაციის, განათებისა და ენერგიის მოხმარების მართვა ერთი სისტემიდან. მიუთითეთ შენობის ტიპი და რისი მართვა გსურთ.']
]
const projects=[
['სასტუმრო','კლიმატი · ავტომატიზაცია · უსაფრთხოება','ნომრების ტემპერატურის ინდივიდუალური მართვა, საერთო სივრცეების ვენტილაცია და შენობის ცენტრალური მონიტორინგი.'],
['საოფისე შენობა','ვენტილაცია · ელექტროობა · ქსელები','საოფისე სივრცის დაყოფა კლიმატურ ზონებად, სამუშაო ადგილების კვება და მონაცემთა ქსელი.'],
['ლოგისტიკური ცენტრი','გაგრილება · მონიტორინგი · მზის ენერგია','საწყობის სამაცივრე ზონები, ტემპერატურის მონიტორინგი და სახურავზე მზის პანელების განთავსება.']
]
const slides=[
['საინჟინრო სისტემები','ერთ სივრცეში','გათბობა, გაგრილება, ელექტროობა და უსაფრთხოება თქვენი სახლისა და ბიზნესისთვის.','H'],
['შენობის მართვა','ერთი სისტემით','მართეთ კლიმატი, განათება და ენერგიის მოხმარება შენობის ავტომატიზაციის სისტემით.',9],
['მზის ენერგია','თქვენი ობიექტისთვის','შეაფასეთ მზის ელექტროსადგურის წლიური გამომუშავება და დაგეგმეთ პროექტი.',7]
]
let current=0
function showSlide(n){
 current=(n+3)%3
 const [a,b,c,img]=slides[current]
 $('home').style.setProperty('--hero','var(--img'+img+')')
 $('intro').innerHTML='<div class="reveal"><div class="eyebrow">პროექტირება · მონტაჟი · სერვისი</div><h1>'+a+'<br><span>'+b+'</span></h1><p>'+c+'</p><div class="actions"><button class="btn" data-quote="'+['',7,6][current]+'">ფასის მოთხოვნა '+icon('ArrowUpRight')+'</button><a class="btn outline" href="#tools" data-tool="'+(current===2?2:0)+'">'+icon('Calculator')+' კალკულატორები</a></div></div>'
 if(current===0) $('intro').querySelector('h1').classList.add('engineering-title')
 $('current').textContent='0'+(current+1)
 $('bar').style.width=(current+1)*100/3+'%'
}
showSlide(0)
$('next').onclick=()=>showSlide(current+1)
$('prev').onclick=()=>showSlide(current-1)
let touch
$('home').addEventListener('touchstart',e=>touch=e.touches[0],{passive:true})
$('home').addEventListener('touchend',e=>{let t=e.changedTouches[0],dx=t.clientX-touch.clientX;if(Math.abs(dx)>65&&Math.abs(t.clientY-touch.clientY)<45)showSlide(current-Math.sign(dx))},{passive:true})
function pic(i,badge=''){return '<span class="pic" style="--photo:var(--img'+i+')">'+(badge?'<span class="cardicon">'+icon(badge)+'</span>':'')+'</span>'}
function card(i,title,detail=''){return '<button class="card" data-detail="'+i+'">'+pic(i,i<8?services[i][1]:'')+'<span class="cardbody"><span>'+title+(detail?'<small>'+detail+'</small>':'')+'</span>'+icon('ArrowUpRight')+'</span></button>'}
$('examples').innerHTML=projects.map(([title,d],i)=>card(i+8,title,d)).join('')
function expand(more){
 $('all').setAttribute('aria-expanded',String(more))
 $('all').innerHTML=(more?'შემცირება':'<span>ყველა<span class="long"> მომსახურება</span></span>')+icon(more?'ArrowUp':'ArrowRight')
 Array.from($('servicesGrid').children).slice(4).forEach(e=>e.hidden=!more)
}
expand(false)
$('all').onclick=()=>expand($('all').getAttribute('aria-expanded')!=='true')
const items=[...document.querySelectorAll('.navitem:not(#mediaMenu)')]
function active(){
 let k=items.filter(e=>$(e.dataset.section||e.hash.slice(1)).getBoundingClientRect().top<155).pop()
 items.forEach(e=>e.classList.toggle('on',e===k))
}
addEventListener('scroll',active,{passive:true});active()
// The last value is where the button leads: the detailed calculator, or registration while there is none.
const tools=[
 ['კონდიციონერის სიმძლავრე','AirVent',['ფართობი (მ²)','დატვირთვა (ვტ/მ²)'],[35,100],([a,b])=>a*b/1000,'კვტ','დატვირთვა მხოლოდ მაგალითია. ზუსტი სიმძლავრე დამოკიდებულია ჭერის სიმაღლეზე, მზის სხივებსა და თბოიზოლაციაზე.','/account#register'],
 ['სამაცივრე კამერის მოცულობა','Snowflake',['სიგრძე (მ)','სიგანე (მ)','სიმაღლე (მ)'],[5,4,3],([a,b,c])=>a*b*c,'მ³','შიდა გეომეტრიული მოცულობაა. აგრეგატის შესარჩევად საჭიროა პროდუქტის რაოდენობა და ტემპერატურაც.','/account#coldroom'],
 ['მზის სადგურის გამომუშავება','Sun',['სიმძლავრე (კვტპ)','წლიური კვტსთ / კვტპ'],[10,1300],([a,b])=>a*b,'კვტსთ / წელი','მაგალითში გამოყენებულია პირობითი წლიური გამომუშავება. ჩაანაცვლეთ თქვენი მდებარეობისთვის შეფასებული მაჩვენებლით.','/account#solar']
]
let tool=0
$('toolList').innerHTML=tools.map(([name,ic],i)=>'<button class="tool" data-tool="'+i+'">'+icon(ic)+name+icon('ChevronRight')+'</button>').join('')
function update(){
 let t=tools[tool],vals=Array.from($('values').querySelectorAll('input'),e=>Number(e.value.trim().replace(',','.')))
 let ok=vals.every(v=>Number.isFinite(v)&&v>0&&v<=1000000)
 let ans=ok?t[4](vals).toLocaleString('ka-GE',{maximumFractionDigits:3})+' '+t[5]:'შეიყვანეთ დადებითი რიცხვები'
 $('answer').textContent=ans;$('answer').style.fontSize=ok?'':'15px'
}
function calculator(n){
 tool=n
 const t=tools[n]
 Array.from($('toolList').children).forEach((b,i)=>{b.classList.toggle('active',i===n);b.setAttribute('aria-pressed',String(i===n))})
 $('values').innerHTML=t[2].map((label,i)=>'<label>'+label+'<input type="text" inputmode="decimal" maxlength="12" value="'+t[3][i]+'"></label>').join('')
 $('toolName').textContent=t[0];$('hint').textContent=t[6]
 $('getCalc').innerHTML=(n?'დარეგისტრირდით და მიიღეთ დეტალური კალკულატორი':'დარეგისტრირდით და მიიღეთ დეტალური კალკულატორები')+' '+icon('ArrowRight');update()
}
calculator(0);$('values').oninput=update
$('getCalc').onclick=()=>{
 // The cold-room calculator starts with the size entered here.
 if(tool===1)try{sessionStorage.setItem('smartcon-coldroom',JSON.stringify(Object.fromEntries(Array.from($('values').querySelectorAll('input'),(e,i)=>['LWH'[i],Number(e.value.trim().replace(',','.'))]))))}catch{}
 location.href=tools[tool][7]
}
$('questions').innerHTML=[
 ['რა მჭირდება ფასის გასაგებად?','მიუთითეთ მომსახურება, ობიექტის მდებარეობა და ფართობი. თუ გაქვთ გეგმა, გამოგზავნეთ ელფოსტაზე.'],
 ['შეიძლება რამდენიმე სისტემის ერთად შეკვეთა?','აირჩიეთ „რამდენიმე სისტემა“ და აღწერეთ, რა გჭირდებათ თითოეული სივრცისთვის.'],
 ['აუცილებელია თუ არა ნახაზის გამოგზავნა?','არა. პირველ ეტაპზე შეგიძლიათ მოკლედ აღწეროთ ობიექტი და მოითხოვოთ კონსულტაცია.'],
 ['რამდენად ზუსტია კალკულატორის შედეგი?','კალკულატორი თქვენს მონაცემებზე დაყრდნობით აჩვენებს წინასწარ შეფასებას. ტექნიკურ პარამეტრებს ინჟინერი ობიექტის შესწავლის შემდეგ აზუსტებს.']
].map(([a,b])=>'<details><summary>'+a+icon('Plus')+'</summary><p>'+b+'</p></details>').join('')
const modal=$('modal')
function show(html){
 $('content').innerHTML=html
 if(!modal.open)modal.showModal()
 modal.scrollTop=0;$('close').focus({preventScroll:true})
}
$('close').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal)modal.close()}
function detail(i){
 const proj=i>=8,t=proj?projects[i-8]:services[i]
 show(pic(i)+'<div class="kicker">'+(proj?'საილუსტრაციო პროექტი':'მომსახურება')+'</div><h2 id="dialogTitle">'+t[0]+'</h2><p class="sub">'+t[2]+'</p><button class="btn" id="ask">'+(proj?'მსგავსი პროექტის მოთხოვნა':'ფასის მოთხოვნა')+icon('ArrowUpRight')+'</button>'+(t[3]!==undefined?'<a class="link" href="#tools" data-tool="'+t[3]+'">კალკულატორის გახსნა '+icon('Calculator')+'</a>':''))
 $('ask').onclick=()=>quote(proj?services.length:i,proj?t[0]+' — '+t[1]:'')
}
// The order of the options in the form
const requestServices=['kondicireba','ventilacia','samacivro','eleqtroba','saxandzro-qselebi','videokamerebi','mzis-sadgurebi','chkviani-shenobebi','several','advice']
function quote(id=-1,note='',call=false){
 show('<div class="kicker">Smartcon</div><h2 id="dialogTitle">'+(call?'ზარის მოთხოვნა':'ფასის მოთხოვნა')+'</h2><form id="lead" novalidate><div class="fields"><label class="all">მომსახურება<select id="which">'+[...services.map(s=>s[0]),'რამდენიმე სისტემა','მჭირდება კონსულტაცია'].map((s,i)=>'<option '+((id<0?services.length+1:id)===i?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label>ქალაქი / რაიონი<input required id="city" placeholder="მაგ. თბილისი" maxlength="70"></label><label>ტელეფონი<input type="tel" id="tel" required placeholder="+995 5XX XX XX XX" maxlength="24" autocomplete="tel"></label><label class="all">დამატებითი ინფორმაცია<textarea rows="3" id="notes" maxlength="3000" placeholder="მოკლედ აღწერეთ ობიექტი"></textarea></label></div><button class="btn">მოთხოვნის გაგზავნა '+icon('ArrowRight')+'</button></form>')
 $('notes').value=note
 const form=$('lead')
 prepareRequest(form)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!validContact(form,$('city'),$('tel')))return
  if(!await sendRequest(form,{kind:call?'call':'quote',service:requestServices[$('which').selectedIndex],city:$('city').value,phone:$('tel').value,notes:$('notes').value}))return
  show('<div class="success">'+icon('CircleCheck')+'<h2 id="dialogTitle">'+requestText.sent+'</h2><p class="sub">'+requestText.thanks+'</p><button class="btn" id="done">'+requestText.close+'</button></div>')
  $('done').onclick=()=>modal.close()
 }
}
document.addEventListener('click',e=>{
 let b=e.target.closest('a,button')
 if(!b)return
 if(b.hasAttribute('data-detail'))detail(+b.dataset.detail)
 if(b.hasAttribute('data-quote'))quote(b.dataset.quote===''?-1:+b.dataset.quote)
 if(b.hasAttribute('data-contact'))quote(-1,'',true)
 if(b.hasAttribute('data-tool')){if(modal.open)modal.close();calculator(+b.dataset.tool)}
})
// Links to #quote and #contact, also from other pages, open the request form.
function openRequest(){
 if(location.hash!=='#quote'&&location.hash!=='#contact')return
 quote(-1,'',location.hash==='#contact')
 history.replaceState(null,'',location.pathname+location.search)
}
addEventListener('hashchange',openRequest);openRequest()
