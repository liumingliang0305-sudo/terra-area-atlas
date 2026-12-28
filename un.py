import pymupdf as p,json
d={}
for page in p.open('raw/un.pdf'):
 t=page.get_text()
 if 'Surface area (km2)' in t:
  n=t.split('Economic indicators')[0].strip().split('\n')[-1]
  a=t.split('Surface area (km2)')[1].strip().split('\n')[0].strip().replace(' ','')
  print(n,a) if not a.isdigit() else None
  d[n]=a
json.dump(d,open('raw/un.json','w'))
print(len(d),list(d.items())[:10])
