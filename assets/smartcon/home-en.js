
const $=id=>document.getElementById(id),icon=name=>'<svg class="i" aria-hidden="true"><use href="#i'+name+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i))
const services=[
['Heating and air conditioning','AirVent','We consider room size, use and insulation when choosing a room air conditioner, central heating or a multi-zone system.',0],
['Ventilation','Wind','Supply and extract ventilation for offices, kitchens and industrial facilities. Share your floor plan and the number of occupants.'],
['Refrigeration systems','Snowflake','Commercial refrigerators and cold rooms. We select equipment based on the product, daily throughput and storage temperature.',1],
['Electrical systems','Zap','Electrical wiring, distribution boards and lighting. Tell us the floor area and the equipment you plan to connect.'],
['Fire alarms and networks','Flame','Fire detection and alarms, low-current systems, network cabling and cabinets. Tell us the building type and the number of floors and workstations.'],
['CCTV and security','Cctv','Cameras, video storage and access control. Tell us which areas you need to secure.'],
['Solar power systems','Sun','Rooftop and ground-mounted solar panels. For an initial estimate, share your location, available space and annual energy use.',2],
['Smart buildings','Building2','Building automation. Heating, ventilation, lighting and energy use managed from one system. Tell us the building type and what you want to control.']
]
const projects=[
['Hotel','Climate control · Automation · Security','Individual room temperature controls, ventilation for shared spaces and central building monitoring.'],
['Office building','Ventilation · Electrical systems · Networks','Separate climate zones, power for workstations and a data network throughout the office.'],
['Logistics centre','Refrigeration · Monitoring · Solar power','Refrigerated storage zones, temperature monitoring and rooftop solar panels.']
]
const slides=[
['Engineering systems','all in one place','Heating, cooling, electrical and security systems for your home and business.','H'],
['One system','for your building','Manage climate, lighting and energy use with a building automation system.',9],
['Solar power','for your site','Estimate annual solar energy production and plan your installation.',7]
]
let current=0
function showSlide(n){
 current=(n+3)%3
 const [a,b,c,img]=slides[current]
 $('home').style.setProperty('--hero','var(--img'+img+')')
 $('intro').innerHTML='<div class="reveal"><div class="eyebrow">Design · Installation · Service</div><h1>'+a+'<br><span>'+b+'</span></h1><p>'+c+'</p><div class="actions"><button class="btn" data-quote="'+['',7,6][current]+'">Request a quote '+icon('ArrowUpRight')+'</button><a class="btn outline" href="#tools" data-tool="'+(current===2?2:0)+'">'+icon('Calculator')+' Calculators</a></div></div>'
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
 $('all').innerHTML=(more?'Show less':'<span>All<span class="long"> services</span></span>')+icon(more?'ArrowUp':'ArrowRight')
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
 ['Air conditioner capacity','AirVent',['Floor area (m²)','Cooling load (W/m²)'],[35,100],([a,b])=>a*b/1000,'kW','The load shown is an example. Actual capacity depends on ceiling height, sun exposure and insulation.','/en/account#register'],
 ['Cold room volume','Snowflake',['Length (m)','Width (m)','Height (m)'],[5,4,3],([a,b,c])=>a*b*c,'m³','This is the internal volume. To size the refrigeration unit, we also need the product quantity and temperature.','/en/account#coldroom'],
 ['Solar energy output','Sun',['Capacity (kWp)','Annual yield (kWh/kWp)'],[10,1300],([a,b])=>a*b,'kWh/year','The annual yield shown is an example. Replace it with an estimate for your location.','/en/account#solar']
]
let tool=0
$('toolList').innerHTML=tools.map(([name,ic],i)=>'<button class="tool" data-tool="'+i+'">'+icon(ic)+name+icon('ChevronRight')+'</button>').join('')
function update(){
 let t=tools[tool],vals=Array.from($('values').querySelectorAll('input'),e=>Number(e.value.trim().replace(',','.')))
 let ok=vals.every(v=>Number.isFinite(v)&&v>0&&v<=1000000)
 let ans=ok?t[4](vals).toLocaleString('en-GB',{maximumFractionDigits:3})+' '+t[5]:'Enter positive numbers'
 $('answer').textContent=ans;$('answer').style.fontSize=ok?'':'15px'
}
function calculator(n){
 tool=n
 const t=tools[n]
 Array.from($('toolList').children).forEach((b,i)=>{b.classList.toggle('active',i===n);b.setAttribute('aria-pressed',String(i===n))})
 $('values').innerHTML=t[2].map((label,i)=>'<label>'+label+'<input type="text" inputmode="decimal" maxlength="12" value="'+t[3][i]+'"></label>').join('')
 $('toolName').textContent=t[0];$('hint').textContent=t[6]
 $('getCalc').innerHTML=(n?'Register to get the detailed calculator':'Register to get the detailed calculators')+' '+icon('ArrowRight');update()
}
calculator(0);$('values').oninput=update
$('getCalc').onclick=()=>{
 // The cold-room calculator starts with the size entered here.
 if(tool===1)try{sessionStorage.setItem('smartcon-coldroom',JSON.stringify(Object.fromEntries(Array.from($('values').querySelectorAll('input'),(e,i)=>['LWH'[i],Number(e.value.trim().replace(',','.'))]))))}catch{}
 location.href=tools[tool][7]
}
$('questions').innerHTML=[
 ['What do I need for a quote?','Tell us which service you need, where the site is and its floor area. If you have a floor plan, you can email it to us.'],
 ['Can I request several systems at once?','Select “Multiple systems” and describe what you need in each space.'],
 ['Do I need to send drawings?','No. You can start with a brief description of the site and request a consultation.'],
 ['How accurate is the estimate?','The calculator gives a preliminary estimate based on your inputs. An engineer will confirm the specifications after assessing the site.']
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
 show(pic(i)+'<div class="kicker">'+(proj?'Sample project':'Services')+'</div><h2 id="dialogTitle">'+t[0]+'</h2><p class="sub">'+t[2]+'</p><button class="btn" id="ask">'+(proj?'Request a similar project':'Request a quote')+icon('ArrowUpRight')+'</button>'+(t[3]!==undefined?'<a class="link" href="#tools" data-tool="'+t[3]+'">Open calculator '+icon('Calculator')+'</a>':''))
 $('ask').onclick=()=>quote(proj?services.length:i,proj?t[0]+' — '+t[1]:'')
}
// The order of the options in the form
const requestServices=['kondicireba','ventilacia','samacivro','eleqtroba','saxandzro-qselebi','videokamerebi','mzis-sadgurebi','chkviani-shenobebi','several','advice']
function quote(id=-1,note='',call=false){
 show('<div class="kicker">Smartcon</div><h2 id="dialogTitle">'+(call?'Request a call':'Request a quote')+'</h2><form id="lead" novalidate><div class="fields"><label class="all">Service<select id="which">'+[...services.map(s=>s[0]),'Multiple systems','I need a consultation'].map((s,i)=>'<option '+((id<0?services.length+1:id)===i?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label>City or district<input required id="city" placeholder="e.g. Tbilisi" maxlength="70"></label><label>Phone<input type="tel" id="tel" required placeholder="+995 5XX XX XX XX" maxlength="24" autocomplete="tel"></label><label class="all">Additional information<textarea rows="3" id="notes" maxlength="3000" placeholder="Briefly describe the site"></textarea></label></div><button class="btn">Submit request '+icon('ArrowRight')+'</button></form>')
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
