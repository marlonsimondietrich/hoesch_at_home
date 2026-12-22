// Run from the trusted operator checkout only. Never pass a password as a command argument or into Actions.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const [channel,sha]=process.argv.slice(2)
assert.match(channel,/^(?:main|[1-9][0-9]*)$/)
assert.match(sha,/^[a-f0-9]{40}$/)
const pr=channel!=='main'
const origin='https://vp-alt-'+(pr?'pr':'main')+'.vibeperform.workers.dev'
const values=readFileSync(0,'utf8').replace(/\r?\n$/,'').split(/\r?\n/)
const [target,user,secret]=values
if(values.length!==3||target!==origin||!user||!secret||user.includes(':'))throw Error('Invalid access file')
const headers={Authorization:'Basic '+Buffer.from(user+':'+secret).toString('base64')}
const get=(route,h=headers)=>fetch(origin+route,{headers:h,redirect:'manual',signal:AbortSignal.timeout(25000)})
if(pr){
 const open=await get('/_review/'+channel)
 assert.equal(open.status,303)
 assert.equal(open.headers.get('location'),'/')
 headers.Cookie=open.headers.get('set-cookie').split(';')[0]
 assert.equal(headers.Cookie,'__Host-vp='+channel)
 // The gateway refuses a silent switch to another PR in the same profile.
 assert.equal((await get('/_review/'+(Number(channel)+1))).status,409)
}
for(const path of ['/','/_version']){
 assert.equal((await get(path,pr?{Cookie:headers.Cookie}:{})).status,401)
 const page=await get(path)
 assert.equal(page.status,200)
 assert.match(page.headers.get('x-robots-tag'),/noindex/)
 assert.equal(page.headers.get('x-preview-commit'),sha)
 if(path==='/_version')assert.equal((await page.json()).sha,sha)
 else assert.ok((await page.text()).length>80)
}
assert.equal((await get('/api/kontakt')).status,503)
console.log('Verified reviewer access',origin,sha)
