import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const server=spawn(process.execPath,['serve.mjs','--port','19571'],{stdio:['ignore','pipe','inherit']})
try{
 await once(server.stdout,'data')
 const base='http://127.0.0.1:19571/'
 const get=(path,options)=>fetch(base+'api/v1/'+path,options)
 const post=query=>get('recommend',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query})})
 const page=await fetch(base)
 assert.equal(page.status,200)
 assert.equal((await fetch(base,{headers:{'If-None-Match':page.headers.get('etag')}})).status,304)
 assert.equal((await (await get('health')).json()).count,30)
 const {items}=await (await get('products?category=headphones&maxPrice=200')).json()
 assert(items.length&&items.every(p=>p.price<=200&&p.category==='headphones'))
 assert.equal((await get('products/'+items[0].id)).status,200)
 assert.equal((await get('products?maxPrice=-1')).status,400)
 assert.equal((await get('recommend')).status,405)
 assert.equal((await post('')).status,400)
 assert.equal((await post('x'.repeat(17000))).status,413)
 assert.equal((await (await post('200元以内的通勤耳机')).json()).decision,'recommend')
 console.log('API OK')
}finally{server.kill()}
