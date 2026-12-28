from bs4 import BeautifulSoup
import json
h=BeautifulSoup(open('raw/cities.html').read(),'html.parser')
ps=json.load(open('src/places.json'))
mapping={p['id']:p for p in ps}
for x in h.select('sup'):x.decompose()
for r in h.select('table')[2].select('tr')[1:]:
 cells=[c.text.strip().replace(',','') for c in r.select('th,td')]
 name,_,_,code,area=cells[:5]
 if code not in mapping or not area.replace('.','').isdigit():print('unmatched',cells[:5]);continue
 p=mapping[code]
 if p['n']!=name or abs((p['a'] or 0)/float(area)-1)>.095:print('check',name,p['n'],area,p['a'])
 p.update(a=float(area),s='city')
print(sum(x['s']=='city' for x in ps))
json.dump(ps,open('src/places.json','w'),ensure_ascii=False,separators=(',',':'))
