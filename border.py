import shapely as s,json,glob,shapefile
from shapely.geometry import shape
def load(k):return json.load(open('geo/'+k+'.json'))
def save(k,g):json.dump(g,open('geo/'+k+'.json','w'),separators=(',',':'))
world=load('world')
near='RUS MNG KAZ KGZ TJK AFG PAK KAS IND NPL BTN MMR LAO VNM PRK'.split()
adjacent=[f for f in world['features'] if f['id'] in near]
cn=shape(world['features'][0]['geometry'])
old=shape(next(i for i in shapefile.Reader(glob.glob('raw/*countries.shp')[0]).iterShapeRecords() if i.record.ADM0_A3=='CHN').shape.__geo_interface__)
gaps=[g for g in s.get_parts(old.difference(cn)) if g.area>1e-9]
print('slivers',len(gaps))
def join(features,slivers):
 original=[shape(i['geometry']) for i in features]
 shared=s.STRtree(original)
 which={}
 for i,g in enumerate(slivers):
  matches=shared.query(g,predicate='intersects')
  if len(matches)==1:which.setdefault(matches[0],[]).append(g)
 for i,parts in which.items():
  f=features[i]
  geom=s.union_all([original[i],*parts])
  assert geom.is_valid
  f['geometry']=json.loads(s.to_geojson(s.orient_polygons(geom,exterior_cw=True)))
 return which
updates=join(adjacent,gaps)
for j,parts in updates.items():
 k=adjacent[j]['id']
 if not glob.glob('geo/'+k+'.json'):continue
 sub=load(k)
 join(sub['features'],parts);save(k,sub)
save('world',world)
print('joined',sum(map(len,updates.values())))
