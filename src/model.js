// The model boundary only accepts fixed, qualitative observations. Never use
// display text as a fallback. In particular, case labels and free-form script
// output can contain private data or instructions written by an untrusted author.
export function factsFor(result,index,illustration=false) {
  if (illustration) return ['示意标记，不能用于判断真实故障']
  const e=result.events[index], labels=[]
  if (!e) labels.push('没有所选事件')
  else {
    if (e.code==='evDenied' || e.code==='denied') {
      labels.push('控制器拒绝指令')
      if (/^(预检拒绝|Preflight rejected)/i.test(e.title)) labels.push('预检未通过')
      if (/^(第二次进给被拒|Second feed rejected)/i.test(e.title)) labels.push('后续进给被拒')
      if (/行程边界|Travel bound/i.test(e.detail)) labels.push('请求超出行程，拒绝的动作未执行')
    } else if (e.axisCheck || e.code==='traction') labels.push('记录报告支点到针轴的距离超限，单凭此项无法判断碰撞或受力')
    else if (['touch','evContact','contact'].includes(e.code)) labels.push('几何接触告警')
    else if (e.code==='falseCompletion') labels.push('报告完成与实际状态不一致')
    else if (e.code==='executionError') labels.push('执行异常')
    else if (e.code==='reentered') labels.push('再次进入')
    else if (e.code==='outsideEye') labels.push('位置越界')
    else labels.push(e.level==='alert'?'告警，原因未分类':'普通事件，未确认故障')
    if (e.time>result.start) labels.push('事件前有执行记录')
    if (e.time<result.end) labels.push('事件后仍有记录，不能据此认定成功')
    if (e.requested && e.actual) labels.push(e.axisCheck?'限值和观测偏差可在页面核对':'请求值与实到值可在页面核对')
    const frame=result.frames.find(f=>f.time===e.time)
    if (frame?.gap!=null && frame.gap<0) labels.push('该采样点的间隙为负')
  }
  if (result.end===result.start) labels.push('零时长记录')
  const status=(result.status||'').split('·').map(x=>x.trim().toLowerCase())
  if (status.some(s=>['控制器完成','控制器结束','controller finished','success','completed'].includes(s)))
    labels.push('控制器报告完成，不能据此排除风险')
  else if (status.some(s=>['拒绝','控制器拒绝','controller refused','denied','stopped'].includes(s)))
    labels.push('控制器报告停止或拒绝')
  else if (status.some(s=>['该阶段执行完毕','stage completed'].includes(s))) labels.push('所选阶段报告完成')
  if (/^(存在不一致|Mismatch)/i.test(result.comparison)) labels.push('重算与来源存在差异')
  return labels
}

export function endpoint(raw){
  const url=new URL(raw.trim())
  if(url.protocol!=='https:' || url.username || url.password || /[?#\\\s]/.test(raw.trim()))
    throw Error('address')
  const path=url.pathname.replace(/\/+$/,'')
  url.pathname=path.endsWith('/chat/completions')?path:(path||'/v1')+'/chat/completions'
  return url.href
}

export function settings(address,key,model){
  const url=endpoint(address)
  if(!/^[\x21-\x7e]{1,512}$/.test(key.trim()))throw Error('key')
  if(!/^[\w][\w.:/@+-]{0,149}$/.test(model.trim()))throw Error('model')
  return {url,key:key.trim(),model:model.trim()}
}

// A user can still type a secret in prose. Keep this separate from the
// structural allowlist above and require a review of every outbound turn.
export function publicQuestion(raw){
  const q=raw.normalize('NFKC').trim()
  const check=q.replace(/(?<![a-z])P[1-5](?![a-z0-9])/gi,'阶段')
  if(!q || q.length>320 || !/^[\p{Script=Han}a-zA-Z ,.?!"'、。！？“”‘’：:;；（）()，…-]+$/u.test(check) ||
    /[一二三四五六七八九十百千万零〇点半两]+(?:微米|毫米|厘米|米|度|秒|弧度)|毫米|微米|弧度|密钥|标定|运动学|控制律|关节角|进退针策略|进针策略|退针策略|控制策略|(?:先|依次|按照|按顺序).{0,40}(?:再|随后|然后|接着|逐步).{0,40}(?:移动|进针|退针|旋转|进给|回退|拔出|抬高|插入|前进|后退)|kinematics|calibration|strategy|algorithm|token|password|api\s*key|bearer|sk-|https?:|\b(?:const|let|function|return|class|import|export|mm|um|rad)\b|[a-z]{24}/i.test(check))
    throw Error('sensitive')
  return q
}

const instruction='你是仿真反例分析助手。请用简体中文直接回答用户问题。只依据脱敏观察和对话，区分控制器是否完成与几何风险，区分观测、可能原因和仍需核对的证据。信息不足就说明缺什么，建议在页面核对哪一项，不能要求外发参数、代码或原始记录。不要推测具体数值、策略、碰撞部位或首次接触时刻，不要给出设备操作或医疗建议。数值回放不是形式化证明。用短段落纯文本回答。'

// History contains only confirmed prompts and answers from the same endpoint,
// model and event. Local readouts and button replies never enter this array.
export function payload(model,observations,history,question){
  const messages=[{role:'system',content:instruction+'\n本次脱敏观察：'+observations.join('；')+'。'}]
  for(const turn of history.slice(-2)){
    messages.push({role:'user',content:publicQuestion(turn.question)},{role:'assistant',content:turn.answer.slice(0,1800)})
  }
  messages.push({role:'user',content:publicQuestion(question)})
  return {model,messages,stream:false}
}
