from bs4 import BeautifulSoup
import json
def rows(file):
 doc=BeautifulSoup(open(file).read(),'html.parser')
 for s in doc.select('sup'):s.decompose()
 return [[c.text.strip().replace(',','') for c in r.select('th,td')] for r in doc.table.select('tr')]
cn={r[0]:float(r[1]) for r in rows('raw/prov.html')[1:] if len(r)>1 and r[1].isdigit()}
cn.update({'台湾省':36014,'香港特别行政区':1114.57,'澳门特别行政区':33})
us={r[0]:int(r[2]) for r in rows('raw/us.html') if len(r)>2 and r[2].isdigit()}
places=json.load(open('src/places.json'))
for f in places:
 if f['p']=='USA' or f['p']=='CHN':
  val=cn.get(f['n']) if f['p']=='CHN' else us.get(f['e'])
  if not val:print('missing',f);continue
  f.update(a=val,s='cn' if f['p']=='CHN' else 'us')
 if f['id']=='VAT':f.update(a=.44,s='va')
json.dump(places,open('src/places.json','w'),ensure_ascii=False,separators=(',',':'))
