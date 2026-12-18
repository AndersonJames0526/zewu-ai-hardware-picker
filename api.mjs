import vm from 'node:vm'
import {readFileSync} from 'node:fs'

// Load only bundled data and engine scripts from the trusted release.
const context=vm.createContext({location:{protocol:'file:'}})
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8')
for(const [,code] of [...html.matchAll(/<script>([^]*?)<\/script>/g)].slice(0,7))
  vm.runInContext(code,context)
const {Engine,PRODUCTS:{items}}=context
const categories=[...new Set(items.map(p=>p.category))]
export async function api(req,res,url){
  function send(status,data){
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
    res.end(JSON.stringify(data))
  }
  const path=url.pathname.slice('/api/v1/'.length)
  const method=path==='recommend'?'POST':'GET'
  if(req.method!==method){
    res.setHeader('Allow',method)
    return send(405,{error:'请使用 '+method})
  }
  try{
    if(path==='health') return send(200,{ok:true,count:items.length,categories})
    if(path==='products'){
      const params=url.searchParams
      const category=params.get('category'),max=params.get('maxPrice')
      const q=(params.get('q')||'').trim().toLowerCase()
      if((category!==null&&!categories.includes(category))||(max!==null&&(!/^\d+$/.test(max)||!Number.isSafeInteger(+max)))||q.length>100)
        return send(400,{error:'请检查分类、关键词或预算'})
      const results=items.filter(p=>(!category||p.category===category)&&(max===null||p.price<=+max)&&
        [p.brand,p.name,p.tags,p.bestFor].join(' ').toLowerCase().includes(q)).sort((a,b)=>a.price-b.price)
      return send(200,{count:results.length,items:results})
    }
    if(path.startsWith('products/')){
      const product=items.find(p=>p.id===decodeURIComponent(path.slice(9)))
      if(product)return send(200,product)
    }
    if(path==='recommend'){
      if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send(415,{error:'需要 application/json'})
      let size=0
      const chunks=[]
      for await(const chunk of req){
        size+=chunk.length
        if(size>16384)return send(413,{error:'请求超过 16 KB'})
        chunks.push(chunk)
      }
      const {query,history=[]}=JSON.parse(Buffer.concat(chunks).toString())||{}
      if(!Array.isArray(history)||history.length>5||![...history,query].every(q=>typeof q==='string'&&q.trim()&&q.length<=300))
        return send(400,{error:'请输入 1–300 字的问题，历史最多 5 条'})
      const engine=Engine.createEngine({products:items})
      for(const q of history)engine.answer(q)
      return send(200,engine.answer(query))
    }
    send(404,{error:'未找到接口或产品'})
  }catch(error){
    if(error instanceof SyntaxError||error instanceof URIError)return send(400,{error:'请求格式错误'})
    send(500,{error:'处理失败'})
  }
}
