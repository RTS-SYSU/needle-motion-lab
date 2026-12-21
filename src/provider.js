// A dedicated worker has no access to the viewer DOM, file inputs or script
// interpreter. Its sole input is the reviewed body and session credentials.
import {settings} from './model.js'

self.onmessage=async({data})=>{
  try{
    const {url,key,model}=settings(data.url,data.key,data.body.model)
    if(url!==data.url || model!==data.body.model)throw Error()
    const response=await fetch(url,{
      method:'POST',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',
      referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
      body:JSON.stringify(data.body)
    })
    if(!response.ok){self.postMessage({error:response.status});return}
    const reader=response.body.getReader(),decoder=new TextDecoder()
    let total=0,body=''
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      total+=value.byteLength
      if(total>512000){await reader.cancel();self.postMessage({error:'format'});return}
      body+=decoder.decode(value,{stream:true})
    }
    let content
    try{content=JSON.parse(body+decoder.decode()).choices[0].message.content}catch{}
    if(typeof content!=='string'||!content.trim()||content.includes(key)){
      self.postMessage({error:'format'});return
    }
    self.postMessage({answer:content.trim().slice(0,8000)})
  }catch{
    self.postMessage({error:'network'})
  }
}
