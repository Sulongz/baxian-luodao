import os, sys, json, mimetypes, urllib.request
ROOT = sys.argv[1]
SKIP = {'test-engine.js','test-content.js'}
H = {'Content-Type':'application/json','X-HereNow-Client':'cursor/direct-api'}
files=[]
for d,_,fs in os.walk(ROOT):
    for f in fs:
        if f in SKIP or f.startswith('test-') or f.endswith('.md') or f.startswith('.') or f=='save.json': continue
        p=os.path.join(d,f); rel=os.path.relpath(p,ROOT)
        ct=mimetypes.guess_type(f)[0] or 'application/octet-stream'
        if f.endswith('.webp'): ct='image/webp'
        if ct.startswith('text/') or ct in('application/javascript','application/json'): ct+='; charset=utf-8'
        files.append({'path':rel,'size':os.path.getsize(p),'contentType':ct})
def req(url,data,method='POST',headers=H):
    r=urllib.request.Request(url,data=data,method=method,headers=headers)
    return urllib.request.urlopen(r).read()
up=json.loads(req('https://here.now/api/v1/publish',json.dumps({'files':files}).encode()))
json.dump(up,open(os.path.join(os.path.dirname(__file__),'last_publish.json'),'w'),indent=1)
slug=up.get('slug') or up['site']['slug'] if 'site' in up else up.get('slug')
uploads=up['upload']['uploads'] if 'upload' in up else up['uploads']
for u in uploads:
    path=u.get('path'); ct=next(x['contentType'] for x in files if x['path']==path)
    hd=u.get('headers') or {'Content-Type':ct}
    req(u['url'],open(os.path.join(ROOT,path),'rb').read(),'PUT',hd)
vid=up['upload']['versionId'] if 'upload' in up else up['versionId']
fin=json.loads(req(f'https://here.now/api/v1/publish/{slug}/finalize',json.dumps({'versionId':vid}).encode()))
json.dump(fin,open(os.path.join(os.path.dirname(__file__),'last_finalize.json'),'w'),indent=1)
print(json.dumps({'files':len(files),'finalize':fin},ensure_ascii=False)[:1500])
print('CREATE_KEYS',list(up.keys()))
