
const $=id=>document.getElementById(id)
const icon=n=>'<svg class="i" aria-hidden="true"><use href="#i'+n+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i))
const item={"slug":"refrigeration","title":"კომერციული გაგრილება და სამაცივრე კამერები","fields":[["შიდა სიგრძე","მ",5,undefined,60],["შიდა სიგანე","მ",4,undefined,60],["შიდა სიმაღლე","მ",3,undefined,12]],"choice":"პროდუქტი","results":[["სავარაუდო სამაცივრო სიმძლავრე","კვტ"],["კამერის მოცულობა","მ³"],["იატაკის ფართობი","მ²"]]}, compute=([L,W,H])=>[coldroom.range({L,W,H,prod:$('product').value}).map(format).join('–'),L*W*H,L*W]
const fields=Array.from($('calcFields').querySelectorAll('input'))
const choice=$('calcFields').querySelector('select')
const format=x=>x>0&&x<.001?'< 0,001':x.toLocaleString('ka-GE',{maximumFractionDigits:3})
let summary='',bad=null
function refresh(){
 const brief=$('brief')
 brief.hidden=!$('include').checked
 brief.textContent=summary||'გამოთვლა დაუსრულებელია. შეასწორეთ მონაცემები ან გამორთეთ შედეგის დართვა.'
 let edit=document.createElement('a')
 edit.href='#calc';edit.className='link';edit.textContent='გამოთვლის შეცვლა'
 brief.append(edit)
}
function calc(){
 const out=$('out')
 let message=''
 bad=null
 const numbers=fields.map((field,i)=>{
  const [label,unit,def,min,max=1000000]=item.fields[i]
  const whole=typeof min==='number',zero=min===0||min===null
  const raw=field.value.trim().replace(',','.')
  const v=Number(raw)
  const valid=/^\d+(\.\d+)?$/.test(raw)&&v<=max&&(zero?v>=0:v>0)&&(!whole||Number.isInteger(v))
  field.setAttribute('aria-invalid',!valid)
  if(!valid&&!bad){
   bad=field;message=label+' — მიუთითეთ '+(whole?'მთელი რიცხვი ':'რიცხვი ')+(zero?'0-დან ':whole?'1-დან ':'ნულზე მეტი, მაქსიმუმ ')+format(max)+(zero||whole?'-მდე':'')+'.'
  }
  return v
 })
 const results=compute(numbers)
 if(!bad&&!results[0]){
  bad=fields[0]
  message=item.slug==='fire-alarm'?'ჩაწერეთ რაოდენობები არსებული პროექტიდან. თუ პროექტი ჯერ არ გაქვთ, პირდაპირ შეავსეთ ფორმა.':'გამოთვლისთვის მიუთითეთ მინიმუმ ერთი წერტილი.'
 }
 out.replaceChildren();summary=''
 $('add').setAttribute('aria-disabled',String(Boolean(bad)))
 if(bad){
   const el=document.createElement('div')
   el.className='error';el.textContent=message;out.append(el)
 }else{
   const lines=item.fields.map(([label,unit],i)=>label+' — '+fields[i].value.trim()+' '+unit)
   if(choice)lines.push(item.choice+' — '+choice.selectedOptions[0].text)
   results.forEach((v,i)=>{
     const [label,unit]=item.results[i]
     const value=(typeof v==='string'?v:format(v))+' '+unit
     const row=document.createElement('div'),strong=document.createElement('strong')
     if(i)row.className='secondary';else strong.className='resultMain'
     strong.textContent=value;row.append(label+' ',strong);out.append(row)
     lines.push(label+' — '+value)
   })
   summary=lines.join('\n')
 }
 refresh()
}
$('detail').onclick=()=>{try{sessionStorage.setItem('smartcon-coldroom',JSON.stringify({...Object.fromEntries(['L','W','H'].map((k,i)=>[k,Number(fields[i].value.trim().replace(',','.'))])),prod:choice.value}))}catch{}}
$('reset').onclick=()=>{fields.forEach((e,i)=>e.value=item.fields[i][2]);if(choice)choice.selectedIndex=0;$('include').checked=false;calc()}
$('calcFields').addEventListener('input',()=>{$('include').checked=true;calc()})
$('include').onchange=refresh
$('add').onclick=e=>{
 if(bad){e.preventDefault();bad.focus();return}
 $('include').checked=true;refresh()
}
calc()
const modal=$('modal')
$('file').onchange=()=>$('fileLabel').textContent=$('file').files[0]?.name||'ნახაზის ან ფოტოს დამატება'
$('order').onsubmit=e=>{
 e.preventDefault()
 const city=$('city'),tel=$('tel')
 city.setCustomValidity(city.value.trim()?'':'მიუთითეთ ქალაქი ან რაიონი.')
 tel.setCustomValidity(/^\+?\d{9,15}$/.test(tel.value.replace(/[\s()\-]/g,''))?'':'მიუთითეთ ტელეფონის ნომერი, 9–15 ციფრი.')
 if(!e.target.reportValidity())return
 if($('include').checked&&!summary){location.hash='calc';bad.focus();return}
 const text=['Smartcon · ფასის მოთხოვნა',item.title,'','ქალაქი / რაიონი — '+city.value.trim(),'ტელეფონი — '+tel.value.trim(),'ობიექტი — '+$('building').value]
 if($('include').checked)text.push('','წინასწარი გამოთვლა',summary)
 if($('notes').value.trim())text.push('','დამატებითი ინფორმაცია',$('notes').value.trim())
 if($('file').files.length)text.push('','დანართის სახელი — '+$('file').files[0].name)
 $('review').textContent=text.join('\n')
 $('download').href=URL.createObjectURL(new Blob(['\uFEFF',text.join('\r\n')],{type:'text/plain;charset=utf-8'}))
 modal.showModal()
}
$('order').addEventListener('input',e=>e.target.setCustomValidity(''))
$('close').onclick=$('edit').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal)modal.close()}
modal.onclose=()=>{URL.revokeObjectURL($('download').href);$('download').removeAttribute('href')}
