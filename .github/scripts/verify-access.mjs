// Run from the trusted operator checkout only. Never pass a password as a command argument or into Actions.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const [channel,sha,...digests]=process.argv.slice(2)
const pages=["/"]
assert.equal(digests.length,pages.length)
for(const digest of digests)assert.match(digest,/^[0-9a-f]{64}$/)
assert.match(channel,/^(?:main|[1-9][0-9]*)$/)
assert.match(sha,/^[a-f0-9]{40}$/)
const pr=channel!=='main'
const origin='https://vp-alt-'+(pr?'pr':'main')+'.vibeperform.workers.dev'
const values=readFileSync(0,'utf8').replace(/\r?\n$/,'').split(/\r?\n/)
const [target,user,secret]=values
if(values.length!==3||target!==origin||!user||!secret||user.includes(':'))throw Error('Invalid access file')
const headers={Authorization:'Basic '+Buffer.from(user+':'+secret).toString('base64')}
const get=(route,h=headers)=>fetch(origin+route,{headers:h,redirect:'manual',signal:AbortSignal.timeout(25000)})
const bad={Authorization:'Basic '+Buffer.from('invalid:invalid').toString('base64')}
assert.equal((await get('/',bad)).status,401)
if(pr){
 const open=await get('/_review/'+channel)
 assert.equal(open.status,303)
 assert.equal(open.headers.get('location'),'/')
 const cookie=open.headers.get('set-cookie') || ''
 for(const attribute of ['secure','httponly','path=/','samesite=lax'])assert.ok(cookie.toLowerCase().split(';').map(s=>s.trim()).includes(attribute))
 assert.ok(!/(?:^|;)\s*domain\s*=/i.test(cookie))
 headers.Cookie=cookie.split(';')[0]
 assert.equal(headers.Cookie,'__Host-vp='+channel)
 // The gateway refuses a silent switch to another PR in the same profile.
 assert.equal((await get('/_review/'+(Number(channel)+1))).status,409)
}
for(const path of [...pages,'/_version']){
 const anonymous=pr?{Cookie:headers.Cookie}:{}
 assert.equal((await get(path,anonymous)).status,401)
 assert.equal((await get(path,{...anonymous,...bad})).status,401)
 const page=await get(path)
 assert.equal(page.status,200)
 assert.match(page.headers.get('x-robots-tag'),/noindex/)
 assert.equal(page.headers.get('x-preview-commit'),sha)
 if(path==='/_version')assert.equal((await page.json()).sha,sha)
 else {
  assert.match(page.headers.get('content-type'),/^text\/html/)
  const bytes=Buffer.from(await page.arrayBuffer())
  assert.ok(bytes.length>80)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digests[pages.indexOf(path)])
 }
}
assert.equal((await get('/api/kontakt')).status,503)
const denied=await fetch(origin+'/api/kontakt',{method:'POST',headers,redirect:'manual',signal:AbortSignal.timeout(20000)})
assert.equal(denied.status,405)
console.log('Verified reviewer access',origin,sha)
