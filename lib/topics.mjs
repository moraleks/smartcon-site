// Names the service a question is about, for the administrator's list of conversations. It compares words, so it costs no tokens.
// Beginnings of words after both alphabets are reduced to the same rough Latin spelling, see rough() in knowledge.mjs.
import { rough } from './knowledge.mjs'

const roots = {
  kondicireba:'კონდიც კონდენც გათბობ გაგრილ გაცივებ რადიატორ ქვაბი ბოილერ სპლიტ ინვერტორული ფანკოილ air-condition conditioner heating cooling boiler radiator hvac split btu',
  ventilacia:'ვენტილ ჰაერცვლ რეკუპერ გამწოვ ჰაერსატარ ventilat airflow exhaust duct recuperat',
  samacivro:'სამაცივრ მაცივ საყინულ გაყინ სენდვიჩ კომპრესორ refrigerat freezer cold-room coldroom compressor',
  eleqtroba:'ელექტრობ ელექტრო კაბელ სადენ ავტომატური ამომრთველ როზეტ დამიწებ ტრანსფორმატორ electric wiring cable breaker socket grounding transformer',
  'saxandzro-qselebi':'სახანძრ ხანძ კვამლ ქსელ ინტერნეტ როუტერ სვიჩი ვაიფაი fire smoke network internet router wifi ethernet',
  videokamerebi:'კამერ ვიდეო მეთვალყურ დაცვ სიგნალიზ დომოფონ camera cctv video surveillance security alarm intercom',
  'mzis-sadgurebi':'მზის ფოტოვოლტ ჰელიო აკუმულატორ სოლარ solar photovoltaic battery',
  'chkviani-shenobebi':'ჭკვიან ავტომატიზ smart-home smart-building automation bms knx'
}
const starts = Object.entries(roots).map(([id,text]) => [id,text.split(' ').map(root => rough(root).replace('-',' '))])

// The id of a service, or 'other'. On a tie the one named first in the question wins.
export function topic(question) {
  const text = ' ' + rough(question).replace(/[^\p{L}\p{N}]+/gu,' ')
  let best = 'other', most = 0, first = Infinity
  for (const [id,list] of starts) {
    let hits = 0, at = Infinity
    for (const root of list) {
      const place = text.indexOf(' ' + root)
      if (place < 0) continue
      hits++
      at = Math.min(at,place)
    }
    if (hits > most || (hits && hits === most && at < first)) [best,most,first] = [id,hits,at]
  }
  return best
}

// The topic of a conversation: the most frequent one. Short follow-ups such as "and the price?" do not count.
export function main(topics, title) {
  const known = topics.filter(id => Object.hasOwn(roots,id))
  if (!known.length) return topic(title)
  return known.reduce((a,b) => known.filter(id => id === b).length > known.filter(id => id === a).length ? b : a)
}
