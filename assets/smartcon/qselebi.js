
const $=id=>document.getElementById(id)
const icon=n=>'<svg class="i" aria-hidden="true"><use href="#i'+n+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i))
const item={"slug":"networks","title":"სტრუქტურირებული კაბელირება და ქსელები","fields":[["სამუშაო ადგილები","ცალი",20,0],["პორტი ერთ ადგილზე","ცალი",2,1],["სხვა პორტები","ცალი",6,0],["საშუალო მარშრუტი","მ",22],["მარაგი","%",10,null,100]],"results":[["კაბელი მარაგით","მ"],["პორტების ჯამი","პორტი"]]}, compute=([a,p,e,l,r])=>[Math.ceil((a*p+e)*l*(1+r/100)),a*p+e]
function menu(open){
 $('nav').classList.toggle('open',open)
 $('toggle').setAttribute('aria-expanded',open)
 $('toggle').innerHTML=icon(open?'X':'Menu')
 if(!open)drop(false)
}
function drop(open){
 $('drop').hidden=!open
 $('serviceMenu').setAttribute('aria-expanded',open)
}
$('toggle').onclick=()=>menu(!$('nav').classList.contains('open'))
$('serviceMenu').onclick=()=>drop($('drop').hidden)
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
document.addEventListener('click',e=>{
 if(!e.composedPath().includes($('toggle'))&&!e.composedPath().includes($('serviceMenu')))menu(false)
})
const fields=Array.from($('calcFields').querySelectorAll('input'))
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
   results.forEach((v,i)=>{
     const [label,unit]=item.results[i]
     const value=format(v)+' '+unit
     const row=document.createElement('div'),strong=document.createElement('strong')
     if(i)row.className='secondary';else strong.className='resultMain'
     strong.textContent=value;row.append(label+' ',strong);out.append(row)
     lines.push(label+' — '+value)
   })
   summary=lines.join('\n')
 }
 refresh()
}
$('reset').onclick=()=>{fields.forEach((e,i)=>e.value=item.fields[i][2]);$('include').checked=false;calc()}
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
