import json,subprocess,concurrent.futures as cf
def down(f):
 p=f['properties'];id=str(p['adcode']);print(id,p['name'],f['geometry']['type'])
 if id.isdigit() and int(id)<710000:
  subprocess.run(['curl','-fsSL','--retry','2',f'https://geo.datav.aliyun.com/areas_v3/bound/{id}_full.json','-o','raw/'+id+'.json'],check=True)
with cf.ThreadPoolExecutor(6) as pool:list(pool.map(down,json.load(open('raw/cn.json'))["features"]))
