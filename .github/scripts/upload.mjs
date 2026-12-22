import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const env=process.env
const site=env.PREVIEW_SITE
const pr=env.GITHUB_EVENT_NAME==='pull_request'
const number=/^refs\/pull\/(\d+)\/merge$/.exec(env.GITHUB_REF)?.[1]
assert.match(site,/^[a-z][a-z0-9-]*$/)
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),env.GITHUB_SHA)
assert.ok(pr ? number : env.GITHUB_EVENT_NAME==='push' && env.GITHUB_REF==='refs/heads/'+env.PREVIEW_BRANCH)
const origin='https://vp-'+site+'-'+(pr?'pr':'main')+'.vibeperform.workers.dev'
const root=await fs.realpath('preview-site')
assert.equal(root,path.join(process.cwd(),'preview-site'))
const files={}
const chunks=[]
let total=0
async function pack(dir){
 for(const f of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,f.name)
  if(f.isSymbolicLink())throw Error('Symlinks not allowed')
  if(f.name.startsWith('.') || /\.(pem|key|env|map|sql|sqlite)$/i.test(f.name) || ['_worker.js','_headers','_redirects','_routes.json'].includes(f.name))continue
  if(f.isDirectory()){await pack(file); continue}
  assert.ok(f.isFile())
  const bytes=await fs.readFile(file)
  files['/'+path.relative(root,file)]=[total,bytes.length]
  chunks.push(bytes)
  total+=bytes.length
  assert.ok(total<=480*1024*1024)
 }
}
await pack(root)
assert.ok(files['/index.html'])
const adr=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL)
adr.searchParams.set('audience',origin)
let jwt,deadline=0
async function put(name,body){
 if(Date.now()>deadline){
  const res=await fetch(adr,{redirect:'error',headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}})
  if(!res.ok)throw Error('GitHub OIDC '+res.status)
  jwt=(await res.json()).value
  deadline=Date.now()+150000
 }
 const res=await fetch(origin+'/_upload/'+name,{method:'PUT',body,redirect:'error',headers:{Authorization:'Bearer '+jwt}})
 if(!res.ok)throw Error('Preview '+name+' HTTP '+res.status)
 if(name==='commit')assert.equal((await res.json()).sha,env.GITHUB_SHA)
}
await put('begin','')
const data=Buffer.concat(chunks)
const size=1024*1024
for(let n=0;n*size<total;n+=4){
 const batch=[]
 for(let i=n;i<n+4&&i*size<total;i++)batch.push(put(i,data.subarray(i*size,(i+1)*size)))
 await Promise.all(batch)
}
// Recheck after the last uploaded chunk. The storage transaction also rejects stale run IDs.
const endpoint=pr?'pulls/'+number:'git/ref/heads/'+env.PREVIEW_BRANCH
const query=pr?'select(.state=="open") | .merge_commit_sha':'.object.sha'
assert.equal(execFileSync('gh',['api','repos/'+env.GITHUB_REPOSITORY+'/'+endpoint,'--jq',query],{encoding:'utf8'}).trim(),env.GITHUB_SHA)
await put('commit',JSON.stringify({files,total}))
const link=origin+(pr?'/_review/'+number:'/')
const probes=new Set(['/','/_version','/index.html',new URL(link).pathname])
for(const p of probes)assert.equal((await fetch(origin+p,{redirect:'manual'})).status,401)
// The same short-lived identity may only read this exact deployed commit.
const verifyHeaders={Authorization:'Bearer '+jwt}
if(pr){
 const selected=await fetch(link,{headers:verifyHeaders,redirect:'manual'})
 assert.equal(selected.status,303)
 assert.equal(new URL(selected.headers.get('location'),link).href,origin+'/')
 const cookie=selected.headers.get('set-cookie')?.split(';')[0]
 assert.equal(cookie,'__Host-vp='+number)
 verifyHeaders.Cookie=cookie
}
const proof=await fetch(origin+'/_version',{headers:verifyHeaders,redirect:'error'})
assert.equal(proof.status,200)
assert.equal((await proof.json()).sha,env.GITHUB_SHA)
const examples=['/index.html',...Object.keys(files).filter(k=>k.endsWith('.html') && k!='/index.html').slice(0,2)]
const asset=Object.keys(files).find(k=>/\.(?:css|js|webp|svg)$/.test(k))
if(asset)examples.push(asset)
for(const key of ['/de/index.html','/kontakt/index.html','/__release.json'])if(files[key])examples.push(key)
const anonymous=verifyHeaders.Cookie ? {Cookie:verifyHeaders.Cookie} : {}
for(const route of new Set([...probes,...examples.map(k=>k.split('/').map(encodeURIComponent).join('/'))])){
 assert.equal((await fetch(origin+route,{headers:anonymous,redirect:'manual'})).status,401,route)
}
for(const key of new Set(examples)){
 const suffix=key.replace(/\/index[.]html$/,'/').replace(/^(?!\/404\.html$)(.+)\.html$/,'$1')
 assert.equal((await fetch(origin+suffix.split('/').map(encodeURIComponent).join('/'),{headers:anonymous,redirect:'manual'})).status,401,key)
 const response=await fetch(origin+suffix.split('/').map(encodeURIComponent).join('/'),{headers:verifyHeaders,redirect:'error'})
 assert.equal(response.status,200,key)
 assert.equal(response.headers.get('X-Preview-Commit'),env.GITHUB_SHA)
 assert.match(response.headers.get('X-Robots-Tag'),/noindex/)
 const [offset,length]=files[key]
 assert.ok(Buffer.from(await response.arrayBuffer()).equals(data.subarray(offset,offset+length)),key)
}
await fs.appendFile(env.GITHUB_STEP_SUMMARY,'[Geschützte Vorschau]('+link+') für '+env.GITHUB_SHA+' · '+Object.keys(files).length+' Dateien\n')
console.log('Protected preview',link,env.GITHUB_SHA)
