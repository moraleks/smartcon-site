// Fire alarms and networks: one page with two calculators, in Georgian and English.
const $=id=>document.getElementById(id)
const icon=n=>'<svg class="i" aria-hidden="true"><use href="#i'+n+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i))
const en=document.documentElement.lang==='en',t=(ka,english)=>en?english:ka
const pcs=t('ცალი','pcs')
// Field: label, unit, default, minimum (0 or 1 for whole numbers, null for any number from 0), maximum
const items=[{
 title:t('სახანძრო სიგნალიზაცია','Fire alarms'),
 fields:[[t('დეტექტორები','Detectors'),pcs,0,0],[t('ხელის ღილაკები','Manual call points'),pcs,0,0],[t('მაუწყებლები','Alarm devices'),pcs,0,0],[t('მართვის პანელები','Control panels'),pcs,0,0]],
 results:[[t('პროექტში აღრიცხული ჯამი','Total devices in the design'),pcs]],
 compute:([a,b,c,d])=>[a+b+c+d],
 empty:t('ჩაწერეთ რაოდენობები არსებული პროექტიდან. თუ პროექტი ჯერ არ გაქვთ, პირდაპირ შეავსეთ ფორმა.','Enter the quantities from your existing design. If you do not have a design yet, go straight to the form.')
},{
 title:t('კაბელირება და ქსელები','Cabling and networks'),
 fields:[[t('სამუშაო ადგილები','Workstations'),pcs,20,0],[t('პორტი ერთ ადგილზე','Ports per workstation'),pcs,2,1],[t('სხვა პორტები','Other ports'),pcs,6,0],[t('საშუალო მარშრუტი','Average run length'),t('მ','m'),22],[t('მარაგი','Allowance'),'%',10,null,100]],
 results:[[t('კაბელი მარაგით','Cable including allowance'),t('მ','m')],[t('პორტების ჯამი','Total ports'),t('პორტი','ports')]],
 compute:([a,p,e,l,r])=>[Math.ceil((a*p+e)*l*(1+r/100)),a*p+e],
 empty:t('გამოთვლისთვის მიუთითეთ მინიმუმ ერთი წერტილი.','Enter at least one point to calculate the total.')
}]
const format=x=>x>0&&x<.001?t('< 0,001','< 0.001'):x.toLocaleString(en?'en-GB':'ka-GE',{maximumFractionDigits:3})
const calculators=items.map((item,n)=>{
 const root=document.querySelector('[data-calc="'+n+'"]')
 const fields=[...root.querySelectorAll('[data-fields] input')],out=root.querySelector('.out'),add=root.querySelector('[data-add]')
 const include=document.querySelector('[data-include="'+n+'"]')
 const me={item,root,include,summary:'',bad:null}
 function calc(){
  let message=''
  me.bad=null;me.summary=''
  const numbers=fields.map((field,i)=>{
   const [label,,,min,max=1000000]=item.fields[i]
   const whole=typeof min==='number',zero=min===0||min===null
   const raw=field.value.trim().replace(',','.'),v=Number(raw)
   const valid=/^\d+(\.\d+)?$/.test(raw)&&v<=max&&(zero?v>=0:v>0)&&(!whole||Number.isInteger(v))
   field.setAttribute('aria-invalid',!valid)
   if(!valid&&!me.bad){
    me.bad=field
    message=en
     ?label+' — enter '+(whole?'a whole number ':'a number ')+(zero?'from 0 to ':whole?'from 1 to ':'greater than zero and up to ')+format(max)+'.'
     :label+' — მიუთითეთ '+(whole?'მთელი რიცხვი ':'რიცხვი ')+(zero?'0-დან ':whole?'1-დან ':'ნულზე მეტი, მაქსიმუმ ')+format(max)+(zero||whole?'-მდე':'')+'.'
   }
   return v
  })
  const results=item.compute(numbers)
  if(!me.bad&&!results[0]){me.bad=fields[0];message=item.empty}
  out.replaceChildren()
  add.setAttribute('aria-disabled',String(Boolean(me.bad)))
  if(me.bad){
   const el=document.createElement('div')
   el.className='error';el.textContent=message;out.append(el)
  }else{
   const lines=item.fields.map(([label,unit],i)=>label+' — '+fields[i].value.trim()+' '+unit)
   results.forEach((v,i)=>{
    const [label,unit]=item.results[i],value=format(v)+' '+unit
    const row=document.createElement('div'),strong=document.createElement('strong')
    if(i)row.className='secondary';else strong.className='resultMain'
    strong.textContent=value;row.append(label+' ',strong);out.append(row)
    lines.push(label+' — '+value)
   })
   me.summary=lines.join('\n')
  }
  refresh()
 }
 root.querySelector('.reset').onclick=()=>{fields.forEach((e,i)=>e.value=item.fields[i][2]);include.checked=false;calc()}
 root.querySelector('[data-fields]').addEventListener('input',()=>{include.checked=true;calc()})
 include.onchange=()=>refresh()
 add.onclick=e=>{
  if(me.bad){e.preventDefault();me.bad.focus();return}
  include.checked=true;refresh()
 }
 me.calc=calc
 return me
})
function refresh(){
 const brief=$('brief'),chosen=calculators.filter(c=>c.include.checked)
 brief.hidden=!chosen.length
 brief.replaceChildren()
 chosen.forEach((c,i)=>{
  const edit=document.createElement('a')
  edit.href='#'+c.root.id;edit.className='link';edit.textContent=t('გამოთვლის შეცვლა','Edit calculation')
  brief.append((i?'\n\n':'')+c.item.title+'\n'+(c.summary||t('გამოთვლა დაუსრულებელია. შეასწორეთ მონაცემები ან გამორთეთ შედეგის დართვა.','The calculation is incomplete. Correct the inputs or uncheck the option to include the estimate.')),edit)
 })
}
calculators.forEach(c=>c.calc())
const modal=$('modal')
$('file').onchange=()=>$('fileLabel').textContent=$('file').files[0]?.name||t('ნახაზის ან ფოტოს დამატება','Attach a drawing or photo')
$('order').onsubmit=e=>{
 e.preventDefault()
 const city=$('city'),tel=$('tel')
 city.setCustomValidity(city.value.trim()?'':t('მიუთითეთ ქალაქი ან რაიონი.','Enter your city or district.'))
 tel.setCustomValidity(/^\+?\d{9,15}$/.test(tel.value.replace(/[\s()\-]/g,''))?'':t('მიუთითეთ ტელეფონის ნომერი, 9–15 ციფრი.','Enter a phone number with 9–15 digits.'))
 if(!e.target.reportValidity())return
 const chosen=calculators.filter(c=>c.include.checked),unfinished=chosen.find(c=>!c.summary)
 if(unfinished){location.hash=unfinished.root.id;unfinished.bad.focus();return}
 const text=[t('Smartcon · ფასის მოთხოვნა','Smartcon · Request a quote'),t('სახანძრო სიგნალიზაცია და ქსელები','Fire alarms and networks'),'',t('ქალაქი / რაიონი','City or district')+' — '+city.value.trim(),t('ტელეფონი','Phone')+' — '+tel.value.trim(),t('ობიექტი','Building type')+' — '+$('building').value]
 for(const c of chosen)text.push('',t('წინასწარი გამოთვლა','Preliminary estimate')+' · '+c.item.title,c.summary)
 if($('notes').value.trim())text.push('',t('დამატებითი ინფორმაცია','Additional information'),$('notes').value.trim())
 if($('file').files.length)text.push('',t('დანართის სახელი','Attachment name')+' — '+$('file').files[0].name)
 $('review').textContent=text.join('\n')
 $('download').href=URL.createObjectURL(new Blob(['\uFEFF',text.join('\r\n')],{type:'text/plain;charset=utf-8'}))
 modal.showModal()
}
$('order').addEventListener('input',e=>e.target.setCustomValidity?.(''))
$('close').onclick=$('edit').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal)modal.close()}
modal.onclose=()=>{URL.revokeObjectURL($('download').href);$('download').removeAttribute('href')}
