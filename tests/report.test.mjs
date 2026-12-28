import {test} from 'node:test'
import assert from 'node:assert/strict'
import coldroom from '../assets/smartcon/coldroom.js'
import {coldroomReport} from '../assets/smartcon/coldroom-report.js'
import {docx,xlsx,zip} from '../assets/smartcon/office.js'

const base={L:5,W:4,H:3,prod:'mix'},room={...coldroom.defaults(base),...base},result=coldroom.load(room)
const estimate={total:2530,lines:[{name:'კარი',en:'Door',quantity:1,unit:'pc',price:777123}],markup:888321}
const make=(extra={},en=false)=>coldroomReport({room,result,usage:coldroom.usage(room),date:Date.UTC(2026,11,27,21),...extra},coldroom.products,en)
const logo=new Uint8Array([1,2,3])
// The files are stored without compression, so their text can be read directly.
const text=bytes=>new TextDecoder().decode(bytes)

test('both files hold the inputs, the result, the estimate and the preliminary note',()=>{
  const report=make({estimate,details:[['პროექტი','ა & <ბ>\u0001']]})
  for(const file of [text(docx(report,logo)),text(xlsx(report,logo))]) {
    for(const part of ['სიგრძე','შერეული პროდუქტი','კარიდან შემოსული ჰაერი','სულ, დაახლოებით','წინასწარი შეფასებაა','ა &amp; &lt;ბ&gt;<']) assert.ok(file.includes(part),part)
    assert.doesNotMatch(file,/777123|888321|undefined|NaN/)
  }
  assert.ok(text(docx(report,logo)).includes('28.12.2026')) // Tbilisi date
  assert.ok(text(xlsx(report,logo)).includes('<v>2530</v>'))
})
test('the report covers every option and leaves out a price nobody asked for',()=>{
  assert.equal(make().sections.length,5)
  assert.equal(make().notes.length,2)
  assert.equal(make({estimate:null}).notes.length,3)
  for(const to of [25,32,35]) for(const door of [1,2,3]) for(const floor of [true,false]) for(const en of [true,false]) {
    const x={...room,to,door,floor,sun:to===35,ti:-20}
    const report=coldroomReport({room:x,result:coldroom.load(x),usage:coldroom.usage(x),date:0},coldroom.products,en)
    assert.equal(report.warnings.length,floor?1:2)
    for(const {rows} of report.sections) for(const [label,value] of rows) assert.ok(label && (typeof value==='string' ? value : Number.isFinite(value)))
  }
})
test('the electricity cost follows the tariff',()=>{
  const report=make({tariff:35.26}), rows=title=>report.sections.find(s=>s.title===title).rows
  assert.equal(report.sections.length,6)
  const energy=rows('თვეში, პანელის სისქის მიხედვით'), cost=rows('ხარჯი თვეში, პანელის სისქის მიხედვით')
  cost.forEach(([,value],i)=>assert.ok(Math.abs(value-energy[i][1]*.3526)<1))
  assert.ok(report.notes.some(note=>note.includes('35,26')))
})
test('Georgian files keep Latin letters out of their sentences',()=>{
  const report=make({estimate,tariff:35.26})
  assert.doesNotMatch(JSON.stringify([report.title,report.headline,report.sections,report.notes]).replace(/"(percent|total|title|rows)"/g,''),/[a-z]/i)
})
test('the archive has a valid checksum and size for each part',()=>{
  const view=new DataView(zip({'a.txt':'123456789'}).buffer)
  assert.equal(view.getUint32(14,true),0xcbf43926)
  assert.equal(view.getUint32(18,true),9)
})
