import json,glob,shapefile,shutil,os
import shapely as s
from shapely.geometry import shape,Polygon,MultiPolygon,Point
from shapely.ops import polylabel
import pyproj,opencc
from collections import defaultdict
geod=pyproj.Geod(ellps='WGS84')
cc=opencc.OpenCC('t2s')
un=json.load(open('raw/un.json'))
names=dict(zip('BOL PSX TZA SYR KOR PRK COG SXM RUS CZE VNM TUR LAO IRN NLD CIV TLS BRN MDA VEN GMB BHS VCT STP CPV WLF FSM FLK'.split(),'''Bolivia (Plurinational State of)|State of Palestine|United Republic of Tanzania|Syrian Arab Republic|Republic of Korea|Democratic People's Republic of Korea|Congo|Sint Maarten (Dutch part)|Russian Federation|Czechia|Viet Nam|Türkiye|Lao People's Democratic Republic|Iran (Islamic Republic of)|Netherlands (Kingdom of the)|Côte d’Ivoire|Timor-Leste|Brunei Darussalam|Republic of Moldova|Venezuela (Bolivarian Republic of)|Gambia|Bahamas (The)|Saint Vincent & Grenadines|Sao Tome and Principe|Cabo Verde|Wallis and Futuna Islands|Micronesia (Federated States of)|Falkland Islands (Malvinas)'''.split('|'),strict=True))
assert all(n in un for n in names.values())
zh={'CHN':'中国','KOR':'韩国','PRK':'朝鲜','MNG':'蒙古','USA':'美国','GBR':'英国','RUS':'俄罗斯','IDN':'印度尼西亚','ARE':'阿联酋','COD':'刚果（金）','COG':'刚果（布）','ATA':'南极洲','CZE':'捷克','SWZ':'斯威士兰'}
os.makedirs('src/flags',exist_ok=True)
os.makedirs('geo',exist_ok=True)
data=defaultdict(list)
meta={}
def clean(g):
 if not g.is_valid:g=g.buffer(0)
 if g.geom_type=='GeometryCollection':g=s.union_all([q for q in g.geoms if q.geom_type in ('MultiPolygon','Polygon')])
 return s.orient_polygons(g,exterior_cw=True)
def add(group,id,name,en,g,area=None,src='geo',flag=''):
 g=clean(g)
 if g.is_empty:return
 largest=max(s.get_parts(g),key=lambda x:x.area)
 x,y,X,Y=largest.bounds
 c=polylabel(largest,tolerance=max(X-x,Y-y)/80)
 if id=='RUS':c=Point(99,62)
 if id=='CHN':c=Point(104,35)
 if id=='USA':c=Point(-101,39)
 if id=='CAN':c=Point(-106,56)
 if id=='AUS':c=Point(134,-25)
 if id=='JPN':c=Point(138,36)
 if id=='ATA':c=Point(0,-82)
 if area==None:
  a=abs(geod.geometry_area_perimeter(g)[0])/1e6
  area=round(a,3 if a<1 else 1 if a<100 else 0)
 if id=='460300':area=None;src='symbol'
 if id in meta:raise ValueError(id)
 meta[id]=dict(id=id,n=cc.convert(name),e=en,p=group,a=area,s=src,c=[round(c.x,5),round(c.y,5)],b=[round(v,5) for v in largest.bounds],f=flag)
 data[group].append(dict(type='Feature',id=id,properties={},geometry=json.loads(s.to_geojson(g))))
cn=[]
for f in json.load(open('raw/cn.json'))['features']:
 p=f['properties'];id=str(p['adcode']);g=clean(shape(f['geometry']))
 if id=='100000_JD':
  json.dump(json.loads(s.to_geojson(g)),open('src/dashes.json','w'));continue
 cn.append(g)
 add('CHN',id,p['name'],'',g)
 path='raw/'+id+'.json'
 if os.path.exists(path):
  for v in json.load(open(path))['features']:
   q=v['properties']
   add(id,str(q['adcode']),q['name'],'',shape(v['geometry']))
china=clean(s.union_all(cn))
add('world','CHN','中国','China',china,int(un['China']),'un','cn')
shutil.copy('node_modules/flag-icons/flags/4x3/cn.svg','src/flags')
shutil.copy('node_modules/flag-icons/LICENSE','src/flags/LICENSE.txt')
def read(k):return shapefile.Reader(glob.glob('raw/ne_10m_'+k+'.shp')[0]).iterShapeRecords()
skip='CHN TWN HKG MAC SCR'.split()
neighbors='RUS MNG KAZ KGZ TJK AFG PAK KAS IND NPL BTN MMR LAO VNM PRK JPN'.split()
for f in read('admin_0_countries'):
 p=f.record;k=p.ADM0_A3
 if k in skip:continue
 g=clean(shape(f.shape.__geo_interface__))
 if k in neighbors:
  g=clean(g.difference(china))
  if k=='JPN':g=g.difference(s.box(123.4,25.65,124.65,26))
 name=names.get(k,p.NAME_EN)
 area=int(un[name]) if name in un else None
 src='un' if area else 'geo'
 if k in ['SDS','SDN','MAF']:
  area=next(i['value'] for i in json.load(open('raw/area.json'))[1] if i['countryiso3code']==('SSD' if k=='SDS' else k) and i['date']=='2023');src='wb'
 flag=p.ISO_A2_EH.lower()
 path='node_modules/flag-icons/flags/4x3/'+flag+'.svg'
 if os.path.isfile(path):shutil.copy(path,'src/flags')
 else:flag=''
 add('world',k,zh.get(k,p.NAME_ZH or p.NAME_EN),p.NAME_EN,g,area,src,flag)
print('world',len(data['world']),flush=True)
for f in read('admin_1_states_provinces'):
 p=f.record;k=p.adm0_a3
 if k in skip or k not in meta or k=='ATA':continue
 g=clean(shape(f.shape.__geo_interface__))
 if k in neighbors:g=clean(g.difference(china))
 if k=='JPN':g=g.difference(s.box(123.4,25.65,124.65,26))
 add(k,p.adm1_code,p.name_zh or p.name_en or p.name or p.admin,p.name_en or p.name,g)
for k,v in list(data.items()):
 if len(v)==1:
  meta.pop(v[0]['id']);del data[k];continue
 json.dump(dict(type='FeatureCollection',features=v),open('geo/'+k+'.json','w'),separators=(',',':'))
dis=[f.shape.__geo_interface__ for f in read('admin_0_boundary_lines_disputed_areas') if not {'CHN','TWN','KAS','SCR'}&{f.record.ADM0_A3_L,f.record.ADM0_A3_R} and not shape(f.shape.__geo_interface__).intersects(china)]
json.dump(dict(type='GeometryCollection',geometries=dis),open('src/disputed.json','w'))
json.dump(list(meta.values()),open('src/places.json','w'),ensure_ascii=False,separators=(',',':'))
print('count',len(meta),len(data),len(dis))
