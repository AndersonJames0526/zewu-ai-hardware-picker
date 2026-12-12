import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const page=readFileSync(new URL('./index.html',import.meta.url),'utf8')
const ctx=vm.createContext({location:{protocol:'file:'}})
const scripts=[...page.matchAll(/<script>([^]*?)<\/script>/g)]
scripts.forEach(([_,s],i)=>{const script=new vm.Script(s);if(i<7)script.runInContext(ctx)})
const {Engine,PRODUCTS,CASES}=ctx
assert.equal(new Set(PRODUCTS.items.map(p=>p.id)).size,30)
const engine=()=>Engine.createEngine({products:PRODUCTS.items})
for(const [q,max] of [['200元以内的通勤耳机',200],['1200元以内的扫地机器人',1200],['800元以内的智能门锁',800],['预算1.5k 的耳机',1500]]){
 const d=engine().answer(q)
 assert.equal(d.decision,'recommend')
 assert.ok(d.products.length&&d.products.every(p=>p.price<=max))
}
const m=Engine.evaluate(engine(),CASES)
console.log('Products',PRODUCTS.items.length,'Cases',CASES.length,JSON.stringify(m).slice(0,380))
assert.equal(m.passed,CASES.length)
