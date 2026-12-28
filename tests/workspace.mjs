// A simulated Apps Script project with a spreadsheet and Drive, for tests that need the document storage.
import vm from 'node:vm'
import fs from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'

export const key = 'a'.repeat(64)
export const sessionAddress = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id='
export function workspace() {
  const props = {}, mail = [], staff = {}, sheets = {Accounts:[Array(11).fill('')]}, drive = new Map(), pending = new Map()
  let now = Date.UTC(2026,11,28), ids = 0
  const sheet = rows => ({
    getLastRow:() => rows.length, getMaxRows:() => 1000, getMaxColumns:() => 11,
    appendRow:list => rows.push(list.map(String)),
    getRange(r,c,n = 1,w = 1) {
      return {
        setNumberFormat(){return this},
        getValues:() => rows.slice(r-1,r-1+n).map(row => Array.from({length:w},(_,i) => row[c-1+i] ?? '')),
        setValues([list]){(rows[r-1] ||= []).splice(c-1,list.length,...list)},
        setValue(v){this.setValues([[v]])},
        createTextFinder:value => ({matchEntireCell(exact){this.exact=exact;return this},matchCase(){return this},
          findNext(){const i=rows.findIndex((row,j) => j>0 && (this.exact ? row[c-1]===value : String(row[c-1]).includes(value)));return i<0 ? null : {getRow:() => i+1}}})
      }
    }
  })
  const Drive = {Files:{
    generateIds:() => ({ids:['drive-file-'+ ++ids]}),
    create(resource){const id='drive-folder-'+ ++ids;drive.set(id,{...resource,id});return {id}},
    update(change,id){if(!drive.has(id)) throw Error('File not found: '+id);Object.assign(drive.get(id),change)},
    get(id){if(!drive.has(id)) throw Error('File not found: '+id);return {size:String(drive.get(id).bytes.length)}}
  }}
  const UrlFetchApp = {fetch(url,options) {
    if (options.headers.Authorization !== 'Bearer secret-google-token') throw Error('Unauthorized')
    if (url.startsWith('https://www.googleapis.com/upload/')) {
      const address = sessionAddress+randomUUID()
      pending.set(address,{meta:JSON.parse(options.payload),size:Number(options.headers['X-Upload-Content-Length']),bytes:Buffer.alloc(0)})
      return {getHeaders:() => ({Location:address})}
    }
    const file = drive.get(url.match(/files\/([^?]+)/)[1])
    const [,from,to] = options.headers.Range.match(/^bytes=(\d+)-(\d+)$/).map(Number)
    return {getResponseCode:() => file ? 206 : 404,getContent:() => file.bytes.subarray(from,to+1)}
  }}
  const code = fs.readFileSync('workspace/Code.gs','utf8').replace('REPLACE_WITH_SHA256_OF_SERVER_KEY',createHash('sha256').update(key).digest('hex'))
  const ctx = vm.createContext({Drive,UrlFetchApp,ScriptApp:{getOAuthToken:() => 'secret-google-token'},
    Date:class extends Date {static now(){return now}},
    ContentService:{createTextOutput:value => ({setMimeType:() => JSON.parse(value)}),MimeType:{}},
    Session:{getEffectiveUser:() => ({getEmail:() => 'info@smartcon.ge'})},
    LockService:{getScriptLock:() => ({tryLock:() => true,releaseLock(){}})},
    Utilities:{DigestAlgorithm:{},Charset:{},computeDigest:(_,s) => [...createHash('sha256').update(s).digest()],getUuid:randomUUID,base64Encode:b => Buffer.from(b).toString('base64')},
    PropertiesService:{getScriptProperties:() => ({getProperty:k => props[k] ?? null,getProperties:() => ({...props}),setProperty:(k,v) => props[k]=v,setProperties:v => Object.assign(props,v),deleteProperty:k => delete props[k]})},
    MailApp:{sendEmail:m => mail.push(m),getRemainingDailyQuota:() => 500},
    // The employee spreadsheet is a separate file.
    SpreadsheetApp:{flush(){},openById:id => {
      const tabs = id === 'REPLACE_WITH_SHEET_ID' ? sheets : staff
      return {getSheetByName:name => tabs[name] ? sheet(tabs[name]) : null,insertSheet:name => sheet(tabs[name]=[])}
    }}
  })
  // One context keeps the shared constants visible in both files, as in Apps Script.
  vm.runInContext([code,...['Files','Results','Knowledge','Staff','Work','Attendance','Talks'].map(name => fs.readFileSync(`workspace/${name}.gs`,'utf8'))].join('\n'),ctx)
  // Drive's resumable upload endpoint.
  async function send(address,{headers,body}) {
    const item = pending.get(address)
    if (!item) return new Response(null,{status:404})
    const [,from] = headers['Content-Range'].match(/^bytes (?:(\d+)-\d+|\*)\/\d+$/)
    if (from !== undefined && Number(from) === item.bytes.length) item.bytes = Buffer.concat([item.bytes,body])
    if (item.bytes.length === item.size) {
      drive.set(item.meta.id,{...item.meta,bytes:item.bytes})
      return Response.json({id:item.meta.id})
    }
    return new Response(null,{status:308,headers:item.bytes.length ? {Range:'bytes=0-'+(item.bytes.length-1)} : {}})
  }
  return {now:() => now,tick:() => ctx.attendanceTick(),sheets,staff,mail,drive,pending,props,send,call:body => ctx.doPost({postData:{contents:JSON.stringify(body)}}),advance:ms => now += ms}
}
