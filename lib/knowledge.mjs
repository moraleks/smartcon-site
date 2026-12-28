// Picks the company notes that fit a question, so only those are paid for in the AI request.
const limit = 7500 // bytes of notes per question; counted in the reservation, see lib/consultant.mjs
const most = 6
const letters = {ა:'a',ბ:'b',გ:'g',დ:'d',ე:'e',ვ:'v',ზ:'z',თ:'t',ი:'i',კ:'k',ლ:'l',მ:'m',ნ:'n',ო:'o',პ:'p',ჟ:'j',რ:'r',ს:'s',ტ:'t',უ:'u',ფ:'p',ქ:'k',ღ:'g',ყ:'k',შ:'s',ჩ:'c',ც:'c',ძ:'z',წ:'c',ჭ:'c',ხ:'x',ჯ:'j',ჰ:'h'}
const pairs = {sh:'s',ch:'c',ts:'c',dz:'z',gh:'g',kh:'x',zh:'j',ph:'p'}
const singles = {q:'k',y:'k',f:'p',w:'c'}
// Georgian typed in Latin letters should find Georgian notes, so both are reduced to the same rough spelling.
export const rough = text => text.toLowerCase().replace(/[ა-ჰ]/g,c => letters[c] || c)
  .replace(/sh|ch|ts|dz|gh|kh|zh|ph/g,c => pairs[c]).replace(/[qyfw]/g,c => singles[c])
const words = text => (rough(text).match(/[\p{L}\p{N}]+/gu) || [])
  .filter(word => word.length > 2 || /\d/.test(word))
const common = new Set(words('არის არა თუ და რა რას რომ როგორ როგორი რამდენი რამდენია რატომ სად როდის ვინ მაქვს მინდა გაქვთ გინდათ შეგიძლიათ შეიძლება მჭირდება საჭირო საჭიროა თქვენ თქვენი ჩემი ჩვენ ჩვენი ეს ეგ ან მაგრამ უნდა კი ერთი გამარჯობა გმადლობთ მადლობა the and for what how when where who why can could you your our are does have need want with this that much many hello please thanks'))
const useful = text => [...new Set(words(text))].filter(word => !common.has(word))
// Georgian endings and prefixes change with the grammar, so words match when they share most of the shorter one.
function alike(a, b) {
  if (a === b) return 1
  if (/\d/.test(a + b)) return 0
  const short = Math.min(a.length,b.length), long = Math.max(a.length,b.length)
  let start = 0
  while (start < short && a[start] === b[start]) start++
  if (start >= Math.max(3,short - 2) && start >= long - 5) return start / short
  // The same root after a prefix, as in მუშაობა and სამუშაო.
  const need = Math.max(5,short - 2)
  for (let size = short; size >= need; size--) {
    for (let from = 0; from + size <= a.length; from++) {
      if (b.includes(a.slice(from,from + size))) return .7 * size / short
    }
  }
  return 0
}

export function pick(question, turns, notes) {
  if (!Array.isArray(notes) || !notes.length) return []
  // A follow-up such as "and how much is it?" depends on the question before it.
  const asked = new Map(useful(turns.at(-1)?.question || '').map(word => [word,.4]))
  for (const word of useful(question)) asked.set(word,1)
  const texts = notes.map(note => ({title:useful(note.title),text:useful(note.text)}))
  const scores = notes.map(() => 0)
  for (const [word,weight] of asked) {
    const found = texts.map(({title,text}) => Math.max(0,...title.map(other => 2.5 * alike(word,other)),...text.map(other => alike(word,other))))
    // A word that most notes contain says little about which one is meant.
    const rare = Math.log(1 + notes.length / (1 + found.filter(Boolean).length)) + .1
    found.forEach((value,i) => { scores[i] += value * weight * rare })
  }
  const best = Math.max(...scores)
  const chosen = []
  let size = 0
  for (const [i,score] of [...scores.entries()].sort((a,b) => b[1] - a[1])) {
    if (!score || score < best * .35 || chosen.length === most) break
    const line = `## ${notes[i].title}\n${notes[i].text}`
    const bytes = Buffer.byteLength(JSON.stringify(line)) + 2
    if (size + bytes > limit) continue
    size += bytes
    chosen.push(line)
  }
  return chosen
}

export function note({id = '', title, text, updated = ''}) {
  if (typeof id !== 'string' || (id && !/^[a-f0-9-]{36}$/.test(id)) || typeof updated !== 'string' || updated.length > 40 ||
      typeof title !== 'string' || typeof text !== 'string') return null
  const item = {id,updated,title:title.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g,' ').trim(),
    text:text.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,' ').trim()}
  return item.title && item.title.length <= 120 && item.text && item.text.length <= 2000 ? item : null
}
