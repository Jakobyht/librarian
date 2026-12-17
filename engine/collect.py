from pathlib import Path
import urllib.request,json,concurrent.futures,time,threading,random
stop=threading.Event()
def fetch(key):
 field,n=key
 f=Path(f'raw/{field}-{n:02}.json')
 if f.exists() or stop.is_set(): return
 era,page=('1900-2015',n+1) if n<7 else ('2016-2021',n-6) if n<14 else ('2022-2026',n-13)
 url=f'https://api.openalex.org/works?filter=primary_topic.field.id:{field},type:article,has_doi:true,is_retracted:false,has_abstract:true,language:en,publication_year:{era}&sort=cited_by_count:desc&per_page=200&page={page}&select=id,doi,title,publication_year,abstract_inverted_index,primary_location'
 for attempt in range(4):
  if stop.is_set():return
  try:
   with urllib.request.urlopen(url,timeout=40) as r:
    if int(r.headers.get('x-ratelimit-remaining','800'))<50: stop.set()
    raw=r.read()
    rows=json.loads(raw)['results']
    if not rows: raise ValueError('empty')
    f.write_bytes(raw)
    if field==11: print(key,len(rows),r.headers.get('x-ratelimit-remaining'),flush=True)
   time.sleep(.65);return
  except Exception as e:
   print(key,str(e)[:75],flush=True)
   if getattr(e,'code',0) in (400,403,429):stop.set();return
   time.sleep(2**attempt)
with concurrent.futures.ThreadPoolExecutor(5) as pool:
 list(pool.map(fetch,[(field,n) for n in range(21) for field in range(11,37)]))
