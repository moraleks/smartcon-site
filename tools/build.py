# -*- coding: utf-8 -*-
"""Generates the static site: index.html, services/<slug>/index.html, sitemap.xml.
Run from the repository root:  python3 tools/build.py"""
import json, os, datetime, html
from content import SERVICES, HOME_FAQ, STEPS, CITIES, SITE, U

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")
HERO_SVG = open(os.path.join(TOOLS, "hero.svg.html"), encoding="utf-8").read()
SECTORS = open(os.path.join(TOOLS, "sectors.html"), encoding="utf-8").read()
TODAY = datetime.date.today().isoformat()
e = html.escape

WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.1-1.2-.2-.2-.4-.3z"/></svg>'

def head(title, desc, path, extra_ld=()):
    url = SITE + path
    ld = [{"@context": "https://schema.org", "@type": "HVACBusiness", "@id": SITE + "/#org", "name": "Smartcon",
           "url": SITE + "/", "areaServed": {"@type": "Country", "name": "Georgia"},
           "description": "კონდიცირება, ვენტილაცია, სამაცივრო, ელექტროობა, ავტომატიზაცია, სახანძრო და სუსტი დენები, ქსელები, ვიდეოკამერები და მზის ელექტროსადგურები",
           "makesOffer": [{"@type": "Offer", "itemOffered": {"@type": "Service", "name": s["name"], "url": f"{SITE}/services/{s['slug']}/"}} for s in SERVICES]}]
    ld += list(extra_ld)
    lds = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in ld)
    return f'''<!DOCTYPE html>
<html lang="ka">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="ka_GE">
<meta property="og:image" content="{U('1509391366360-2e959784a276',1200,630)}">
<meta name="theme-color" content="#101418">
<meta name="geo.region" content="GE">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://images.unsplash.com">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Georgian:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
{lds}
</head>
<body>
'''

def header():
    mega = "".join(f'<a href="/services/{s["slug"]}/">{s["name"]}<small>{s["short"]}</small></a>' for s in SERVICES)
    mnav = "".join(f'<a href="/services/{s["slug"]}/">{s["name"]}</a>' for s in SERVICES)
    return f'''<div class="top-bar"><div class="w"><span>პროექტი · მონტაჟი · სერვისი</span><a data-tel="text" href="/#contact">დაგვირეკეთ</a><a data-wa href="/#contact">WhatsApp</a></div></div>
<header>
<div class="w">
<a class="logo" href="/"><i></i>SMARTCON</a>
<nav aria-label="მთავარი მენიუ">
<details class="dd"><summary>სერვისები</summary><div class="mega">{mega}</div></details>
<a href="/#calculators">კალკულატორები</a>
<a href="/#projects">ობიექტები</a>
<a href="/#process">როგორ ვმუშაობთ</a>
<a href="/#faq">კითხვები</a>
<a href="/#contact">კონტაქტი</a>
</nav>
<a class="hdr-call" data-tel="text" href="/#contact">დაგვირეკეთ</a>
<a class="btn y" href="#contact">უფასო კონსულტაცია</a>
<details class="burger"><summary aria-label="მენიუ">☰</summary><div class="mnav">{mnav}<a href="/#calculators">კალკულატორები</a><a href="/#projects">ობიექტები</a><a href="#contact">კონტაქტი</a></div></details>
</div>
</header>
'''

def contact(svc=""):
    return f'''<section class="contact" id="contact">
<div class="w ct">
<div>
<h2>მოგვწერეთ ან დაგვირეკეთ</h2>
<p class="lead">მოგვიყევით ობიექტის შესახებ. ინჟინერი დაგიკავშირდებათ, საჭიროების შემთხვევაში ობიექტს დაათვალიერებს და მოგიმზადებთ დეტალურ შეთავაზებას.</p>
<dl id="cinfo"></dl>
</div>
<form id="lead" data-svc="{svc}" novalidate>
<label>სახელი<input id="f_name" name="name" autocomplete="name" required></label>
<label>ტელეფონი<input id="f_phone" name="phone" type="tel" autocomplete="tel" required></label>
<label class="f">მიმართულება<select id="f_svc" name="service"></select></label>
<label>ქალაქი<input id="f_city" name="city"></label>
<label>ობიექტის ფართი, მ²<input id="f_area" name="area" inputmode="numeric"></label>
<label class="f">შეტყობინება<textarea id="f_msg" name="message" placeholder="მაგალითად: 3-ოთახიანი ბინა, მინდა კონდიცირება და ვიდეოკამერები"></textarea></label>
<button class="btn y f" type="submit">გაგზავნა</button>
<div id="fmsg" role="status"></div>
</form>
</div>
</section>
'''

def footer():
    svc = "".join(f'<li><a href="/services/{s["slug"]}/">{s["name"]}</a></li>' for s in SERVICES)
    return f'''<section class="cta"><div class="w"><h2>გჭირდებათ რამდენიმე სისტემა ერთად?</h2><a class="btn" href="#contact">მიიღეთ ერთიანი შეთავაზება</a></div></section>
<footer>
<div class="w">
<div class="cols4">
<div><b style="color:#fff;font-size:18px">SMARTCON</b><p>შენობის საინჟინრო სისტემები ერთი გუნდისგან: პროექტი, მონტაჟი და სერვისი.</p></div>
<div><h4>სერვისები</h4><ul>{svc}</ul></div>
<div><h4>გვერდები</h4><ul><li><a href="/#calculators">კალკულატორები</a></li><li><a href="/#projects">შესრულებული ობიექტები</a></li><li><a href="/#process">როგორ ვმუშაობთ</a></li><li><a href="/#faq">კითხვები</a></li></ul></div>
<div><h4>კონტაქტი</h4><ul><li><a data-tel="text" href="#contact">დაგვირეკეთ</a></li><li><a data-wa href="#contact">WhatsApp</a></li><li>smartcon.ge</li></ul><p id="fyear"></p></div>
</div>
</div>
</footer>
<nav class="mbar" aria-label="სწრაფი კავშირი"><a data-tel href="#contact">დარეკვა</a><a data-wa href="#contact">WhatsApp</a><a class="y" href="#contact">შეთავაზება</a></nav>
<a class="wa-float" data-wa href="#contact" aria-label="WhatsApp">{WA_ICON}</a>
<script src="/assets/site.js" defer></script>
</body>
</html>
'''

def faq_html(items):
    return "".join(f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in items)

def faq_ld(items):
    return {"@context": "https://schema.org", "@type": "FAQPage",
            "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in items]}

def steps_html():
    return "".join(f'<div><b><span>{i+1}</span></b><h3>{e(t)}</h3><p>{e(p)}</p></div>' for i, (t, p) in enumerate(STEPS))

def home():
    cards = "".join(f'''<article class="svc"><img src="{U(s['img'],640,400)}" alt="{e(s['name'])}" loading="lazy" width="640" height="400"><h3><a class="plain" href="/services/{s['slug']}/">{e(s['name'])}</a></h3><div class="who">{e(s['short'])}</div><ul>{"".join(f"<li>{e(t)}</li>" for t,_ in s['subs'][:4])}</ul><a href="/services/{s['slug']}/">დაწვრილებით</a></article>''' for s in SERVICES)
    cities = "".join(f"<span>{c}</span>" for c in CITIES)
    body = f'''<main id="top">
<section class="hero">
<div class="w top">
<div>
<h1>შენობის ყველა საინჟინრო სისტემა ერთი გუნდისგან</h1>
<p class="lead">კონდიცირება და ვენტილაცია, სამაცივრო დანადგარები, ელექტროობა და ავტომატიზაცია, სახანძრო სისტემები, ქსელები, ვიდეოკამერები და მზის ელექტროსადგურები. ვაპროექტებთ, ვამარაგებთ, ვამონტაჟებთ და ვემსახურებით.</p>
<form class="quick" id="quick">
<label>რა გჭირდებათ?<select id="q_svc"></select></label>
<label>ფართი, მ²<input id="q_area" inputmode="numeric" placeholder="მაგ. 120"></label>
<button class="btn y" type="submit">მიიღეთ ფასი</button>
</form>
<div class="row"><a class="btn o" href="#calculators">გამოთვალეთ ონლაინ</a></div>
</div>
{HERO_SVG}
</div>
</section>
<section class="trust"><div class="w">
<div><b>ერთი ხელშეკრულება</b><span>ყველა სისტემა ერთ პროექტში და ერთ ვადებში</span></div>
<div><b>პროექტიდან სერვისამდე</b><span>აზომვა, პროექტი, მონტაჟი, გაშვება და მომსახურება</span></div>
<div><b>ოფიციალური აღჭურვილობა</b><span>ბრენდების დილერობა და მწარმოებლის გარანტია</span></div>
<div><b>გამჭვირვალე ფასი</b><span>დეტალური ხარჯთაღრიცხვა სამუშაოს დაწყებამდე</span></div>
</div></section>
<section id="services">
<div class="w">
<h2>რას ვაკეთებთ</h2>
<p class="lead">რვა მიმართულება, ერთი საინჟინრო გუნდი. სისტემებს ერთად ვგეგმავთ, რომ ჭერში, კედლებსა და ელ. ფარში ყველაფერი თავის ადგილზე იყოს და მერე არაფრის გადაკეთება არ დაგჭირდეთ.</p>
<div class="grid">{cards}</div>
</div>
</section>
<section class="calc" id="calculators">
<div class="w">
<h2>ონლაინ კალკულატორები</h2>
<p class="lead">შეიყვანეთ ობიექტის მონაცემები და მიიღეთ საორიენტაციო სიმძლავრე, აღჭურვილობა და ბიუჯეტი. შედეგი ერთი ღილაკით გამოგვიგზავნეთ და ინჟინერი ზუსტ შეთავაზებას მოგიმზადებთ.</p>
<div class="tabs" role="tablist" id="tabs"></div>
<div id="panels"></div>
</div>
</section>
<section id="projects">
<div class="w">
<h2>შესრულებული ობიექტები</h2>
<p class="lead">ობიექტები, სადაც ჩვენი გუნდის მიერ დაპროექტებული და დამონტაჟებული სისტემები მუშაობს.</p>
<div class="filters" id="pfilt"></div>
<div class="grid" id="pgrid"></div>
<p class="demo" id="pdemo"></p>
<h3 style="margin-top:56px">ბრენდები, რომლებთანაც ვთანამშრომლობთ</h3>
<div class="brands" id="brands"></div>
</div>
</section>
<section id="process" style="padding-top:0">
<div class="w">
<h2>როგორ ვმუშაობთ</h2>
<p class="lead">ყოველი პროექტი ერთი და იგივე გზას გადის, რომ ვადები და ბიუჯეტი წინასწარ იყოს ცნობილი.</p>
<div class="steps">{steps_html()}</div>
</div>
</section>
{SECTORS.replace('</div>\n </div>\n</section>', '</div>\n<h3 style="margin-top:40px;color:#fff">სად ვმუშაობთ</h3><div class="cities">' + cities + '</div>\n </div>\n</section>')}
<section id="faq">
<div class="w">
<h2>ხშირად დასმული კითხვები</h2>
<div style="margin-top:24px">{faq_html(HOME_FAQ)}</div>
</div>
</section>
{contact()}
</main>
'''
    title = "Smartcon: კონდიცირება, ვენტილაცია, ელექტროობა, მზის სადგურები და დაცვის სისტემები"
    desc = "კონდიცირება, ვენტილაცია, სამაცივრო დანადგარები, ელექტროობა და ავტომატიზაცია, სახანძრო სისტემები, ქსელები, ვიდეოკამერები და მზის ელექტროსადგურები ერთი გუნდისგან. გამოთვალეთ სიმძლავრე და ბიუჯეტი ონლაინ."
    return head(title, desc, "/", [faq_ld(HOME_FAQ)]) + header() + body + footer()

def service(s):
    path = f"/services/{s['slug']}/"
    subs = "".join(f"<div><h3>{e(t)}</h3><p>{e(d)}</p></div>" for t, d in s["subs"])
    bens = "".join(f"<div><h3>{e(t)}</h3><p>{e(d)}</p></div>" for t, d in s["bens"])
    rel = "".join(f'<a href="/services/{o["slug"]}/">{e(o["name"])}</a>' for o in SERVICES if o["id"] != s["id"])
    crumbs_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "მთავარი", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": s["name"], "item": SITE + path}]}
    svc_ld = {"@context": "https://schema.org", "@type": "Service", "name": s["name"], "description": s["desc"],
              "provider": {"@id": SITE + "/#org"}, "areaServed": {"@type": "Country", "name": "Georgia"}, "url": SITE + path}
    body = f'''<main id="top">
<section class="phero">
<div class="w">
<div>
<div class="crumbs"><a href="/">მთავარი</a> / {e(s["name"])}</div>
<h1>{e(s["h1"])}</h1>
<p class="lead">{e(s["lead"])}</p>
<div class="row" style="display:flex;flex-wrap:wrap;gap:12px;margin-top:24px"><a class="btn y" href="#contact">მოითხოვეთ შეთავაზება</a><a class="btn o" href="#calculators">გამოთვალეთ ონლაინ</a></div>
</div>
<img src="{U(s['img'],960,720)}" alt="{e(s['name'])}" width="960" height="720">
</div>
</section>
<section>
<div class="w">
<h2>რას გთავაზობთ</h2>
<div class="sub">{subs}</div>
<h2 style="margin-top:64px">რატომ Smartcon</h2>
<div class="ben">{bens}</div>
</div>
</section>
<section class="calc" id="calculators">
<div class="w" data-calc-one="{s['id']}">
<h2>კალკულატორი</h2>
<p class="lead">მიიღეთ საორიენტაციო შედეგი რამდენიმე წამში და გამოგვიგზავნეთ ზუსტი შეთავაზებისთვის.</p>
<div id="panels" style="margin-top:24px"></div>
</div>
</section>
<section id="projects">
<div class="w">
<h2>შესრულებული ობიექტები</h2>
<div class="grid" id="pgrid" data-filter="{s['id']}"></div>
<p class="demo" id="pdemo"></p>
</div>
</section>
<section id="process" style="padding-top:0">
<div class="w">
<h2>როგორ ვმუშაობთ</h2>
<div class="steps">{steps_html()}</div>
</div>
</section>
<section id="faq" style="padding-top:0">
<div class="w">
<h2>კითხვები და პასუხები</h2>
<div style="margin-top:24px">{faq_html(s["faqs"])}</div>
<h3 style="margin-top:48px">სხვა სერვისები</h3>
<div class="rel">{rel}</div>
</div>
</section>
{contact(s["id"])}
</main>
'''
    return head(s["title"], s["desc"], path, [svc_ld, crumbs_ld, faq_ld(s["faqs"])]) + header() + body + footer()

def write(rel, text):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "w", encoding="utf-8").write(text)

write("index.html", home())
urls = [("/", "1.0")]
for s in SERVICES:
    write(f"services/{s['slug']}/index.html", service(s))
    urls.append((f"/services/{s['slug']}/", "0.9"))
write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      "".join(f"<url><loc>{SITE}{u}</loc><lastmod>{TODAY}</lastmod><priority>{p}</priority></url>\n" for u, p in urls) + "</urlset>\n")
print("built", len(urls), "pages")
