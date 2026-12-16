"""Small, bounded public-science crawl. Writes temporary input to build.cjs."""
import json, sys, time, re
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlsplit, urljoin
from urllib.robotparser import RobotFileParser
from bs4 import BeautifulSoup
AGENT='LibrarianResearch/1.0 (+https://github.com/Jakobyht/librarian)'
BASE='https://spaceplace.nasa.gov'
SCI='https://science.nasa.gov'
HOSTS={BASE:'NASA Space Place',SCI:'NASA Science'}
rules={}
last={}
def request(url,host):
    delay=max(0.65,rules[host].crawl_delay(AGENT) or 0) if host in rules else .65
    time.sleep(max(0,delay+last.get(host,0)-time.monotonic()))
    last[host]=time.monotonic()
    with urlopen(Request(url,headers={'User-Agent':AGENT}),timeout=10) as r:
        if not r.url.startswith(host+'/'): raise ValueError('off-site redirect')
        if 'noindex' in r.headers.get('X-Robots-Tag','').lower():raise ValueError('noindex')
        return r.read(2_000_000).decode('utf-8','replace')
def fetch(url):
    host='https://'+urlsplit(url).netloc
    assert host in HOSTS and url.startswith(host+'/')
    if host not in rules:
        rp=RobotFileParser()
        rp.parse(request(host+'/robots.txt',host).splitlines())
        rules[host]=rp
    if not rules[host].can_fetch(AGENT,url):raise ValueError('robots')
    soup=BeautifulSoup(request(url,host),'html.parser')
    if any('noindex' in m.get('content','').lower() for m in soup.select('meta[name=robots]')):raise ValueError('noindex')
    return soup
def text(node):
    return ' '.join(node.get_text(' ',strip=True).split()).replace(' .','.').replace(' ,',',')
def extract(url):
    soup=fetch(url)
    root=soup.select_one('#main,main')
    if not root or not root.h1:return []
    for t in root.select('nav,aside,script,style,footer,.caption,figure,form,button'):t.decompose()
    title=text(root.h1)
    if not title:return []
    issuer=HOSTS['https://'+urlsplit(url).netloc]
    sections=[(title,[])]
    for el in root.select('h2,h3,p'):
        s=text(el)
        if el.name!='p':
            if issuer=='NASA Science' and s:sections.append((title+' · '+s,[]))
        elif len(s)>45:sections[-1][1].append(s)
    return [dict(title=h,issuer=issuer,url=url,paragraphs=ps) for h,ps in sections if len(' '.join(ps))>=185]
def main(path):
    seen=set()
    pages=[]
    def visit(url):
        if url in seen:return
        seen.add(url)
        try:
            rows=extract(url)
            if rows:pages.extend(rows)
            print(len(pages),url,len(rows),flush=True)
        except Exception as e:print(url,str(e),flush=True)
        path.write_text(json.dumps(dict(date=datetime.now(timezone.utc).date().isoformat(),pages=pages)))
    for slug in ['forces']:
        visit(SCI+'/universe/overview/'+slug+'/')
    for section in ['space','earth','sun','solar-system','science-and-technology']:
        try:menu=fetch(BASE+'/menu/'+section+'/')
        except Exception as e:print(section,e);continue
        n=0
        for a in menu.select('#menu a[href]'):
            href=a['href']
            if re.fullmatch('/[a-z0-9-]+/en/',href) and not re.search('game|play-|gallery|activity|mobile|pumpkins|cookies|color-|make-|build-|crafts|snap-|slime|word-|valentine|book|scary|quiz|maze|craft-|hubble-name',href):
                url=urljoin(BASE,href)
                if url not in seen:
                    visit(url);n+=1
                if n>=22:break
if __name__=='__main__':main(Path(sys.argv[1]))
