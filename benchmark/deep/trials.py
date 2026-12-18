"""Reconstruct local abstracts from the Evidence Inference release. No answers enter the index."""
import json,tarfile,hashlib,xml.etree.ElementTree as ET,re
from pathlib import Path
assert hashlib.file_digest(open('evidence.tgz','rb'),'sha256').hexdigest()=='d9ee90b097bbce25b17fe8536827f7f6a7feeea0681ae49afb4c97e59a7096c4'
def text(element):
    return ' '.join(''.join(element.itertext()).split()) if element is not None else ''
papers={};alias={}
with tarfile.open('evidence.tgz','r|gz') as archive:
    for m in archive:
        if '/annotations/xml_files/PMC' not in m.name or not m.name.endswith('.nxml'):continue
        k=Path(m.name).stem
        doc=ET.fromstring(archive.extractfile(m).read())
        title=text(doc.find('.//article-title'))
        abstract=' '.join(text(p) for p in doc.findall('.//article-meta/abstract//p'))
        doi=text(doc.find('.//article-id[@pub-id-type="doi"]')).lower()
        if doi:alias[doi]=k
        papers[k]=[title,k,0,'trial',abstract]
assert len(papers)==4470
print('Trials',len(papers),'with abstract',sum(bool(x[-1]) for x in papers.values()),'unique DOIs',len(alias))
with open('trials.jsonl','w') as f:
    for k,item in sorted(papers.items()):print(json.dumps(item,separators=(',',':')),file=f)
Path('aliases.json').write_text(json.dumps(alias))
