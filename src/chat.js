// Local buttons inspect the current result. Only confirmed model turns leave the page.
import {settings,payload} from './model.js'

export function mount({before,read,pause,examples}) {
  const t=(en,zh)=>document.documentElement.lang.startsWith('zh')?zh:en;
  const make=(tag,name='',value='')=>{
    const node=document.createElement(tag);
    node.className=name;
    node.textContent=value;
    return node;
  };
  const button=(value,action,name='')=>{
    const b=make('button',name,value);
    b.type='button';b.onclick=action;
    return b;
  };
  const host=make('div');
  host.id='caseChat';
  before.before(host);
  const root=host.attachShadow({mode:'open'});
  const style=make('style');
  style.textContent=`
    :host{display:flex;color:#183543;--green:#007970;--line:#d7e4e7;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    *{box-sizing:border-box} [hidden]{display:none!important}
    button,input{font:inherit;color:inherit} button{border:0;background:none;padding:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
    button:focus-visible,input:focus-visible{outline:2px solid #078f89;outline-offset:2px}
    button:disabled{opacity:.48;cursor:default}
    svg{width:18px;height:18px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round;flex:none}
    .toggle{height:34px;font-weight:620;font-size:13px;color:#006f66;border:1px solid #bcdedb;background:#f2fbf9;padding:0 11px;border-radius:9px;white-space:nowrap}
    .toggle:hover,.toggle[aria-expanded=true]{background:#def5f0;color:#00564f}
    .panel{position:fixed;top:72px;right:20px;z-index:45;display:flex;flex-direction:column;width:min(377px,calc(100vw - 24px));
      max-height:min(566px,calc(100dvh - 90px));background:white;border-radius:17px;border:1px solid #ccdde1;box-shadow:0 12px 46px #102c4130,0 2px 8px #102c410d;overflow:hidden;text-align:left}
    .heading,.compose,.line,.row{display:flex;align-items:center;gap:8px}
    .heading{padding:13px 14px 9px}.panel>*:not(.thread){flex-shrink:0}.thread .bubble:not(:last-child) .event{display:none}.heading strong{font-size:16px;letter-spacing:-.25px;flex:1}
    .heading>svg{color:var(--green);width:21px;height:21px}
    .icon{border-radius:7px;width:30px;height:30px;color:#55747c}
    .icon:hover{background:#eaf4f3}.icon svg{width:16px;height:16px}
    .context{padding:0 16px 12px;color:#4a6979;font-size:12px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
    .thread{overscroll-behavior:contain;overflow-y:auto;padding:14px;min-height:72px;background:#f3f7f8;border-block:1px solid #e2ebee;scrollbar-width:thin}
    .bubble{padding:11px 13px;border-radius:3px 13px 13px 13px;background:white;border:1px solid #dfebed;overflow-wrap:anywhere;font-size:13px;line-height:1.62;white-space:pre-line}
    .bubble+.bubble{margin-top:11px}
    .mine{margin-left:auto;background:#007970;color:white;width:fit-content;max-width:90%;border:0;border-radius:13px 3px 13px 13px;padding:8px 12px}
    .subject{color:#9b3d22;display:block;font-size:13px;line-height:1.5;margin-bottom:5px}
    .row{gap:6px;flex-wrap:wrap;margin-top:9px}
    .action,.chip{border-radius:8px;padding:6px 9px;font-size:12px;line-height:1.4;color:#006d66;font-weight:560}
    .action{background:#e4f5f2;text-align:left}.action:hover,.chip:hover{background:#cfefeb}
    .action:first-child{background:#007970;color:white}.action:first-child:hover{background:#00665e}
    .chip{border:1px solid #ccdfdf;padding:5px 8px}
    .suggest{display:flex;padding:11px 13px 0;gap:6px;flex-wrap:wrap}
    .compose{margin:11px 13px 8px;padding:5px 5px 5px 11px;border:1px solid #b6cccf;border-radius:12px}
    .compose:focus-within{border-color:#007970;box-shadow:0 0 0 2px #dff2ef}
    input{min-width:0;flex:1;padding:4px 0;border:0;background:transparent;font-size:14px}input:focus-visible{outline:none}
    .send{width:32px;height:32px;border-radius:8px;background:#007970;color:white}
    .line{padding:0 15px 11px;color:#58727f;font-size:11.5px;gap:6px;line-height:1.4}
    .line:before{content:'';height:6px;width:6px;border-radius:50%;background:#0a9181;flex:none}
    .sheet{min-height:0;overflow:auto;padding:0 16px 16px;overflow-wrap:anywhere;font-size:13px;overscroll-behavior:contain}
    .editing .context,.editing .thread,.editing .suggest,.editing .compose,.editing .line,.editing .setup,.editing .wipe{display:none}
    .hint{font-size:12px;line-height:1.55;color:#516975;margin:4px 0 10px}
    .field{display:block;margin:9px 0;color:#304c58;font-weight:600}
    .field input{font-weight:400;display:block;width:100%;padding:8px 10px;margin-top:4px;border:1px solid #bfd4d8;border-radius:8px;background:white}
    .primary{padding:9px 13px;background:#007970;color:white;font-weight:600;border-radius:8px;width:100%}
    .primary:hover{background:#005f55}.controls{display:flex;gap:10px;align-items:center;margin-top:10px}
    .controls .chip{flex:none}.error{color:#a83f23}
    .destination{font-weight:600;color:#006f66}.facts,.question{padding:9px 11px;background:#edf7f6;border-radius:9px;margin:5px 0 10px}
    .question{background:#f2f5f8}.sheet details{margin:10px 0}.sheet summary{cursor:pointer;color:#056b64}
    .sheet pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:11.5px;padding:7px;background:#f2f5f8}
    .answer .subject{color:#007970}.line{overflow-wrap:anywhere}.line:before{flex:none}
    .setup{max-width:108px}.sheet .primary{min-height:39px}
    .sheet .field input{min-height:38px}.suggest{row-gap:4px}
    @media(max-width:360px){.heading{gap:4px;padding-inline:9px}.heading strong{font-size:14px}.chip{padding-inline:6px}}
    @media(max-width:930px){.toggle span{display:none}.toggle{width:32px;padding:0}}
    @media(max-width:650px){.panel{right:8px;top:62px;width:calc(100vw - 16px);max-height:min(490px,calc(100dvh - 72px))}.toggle{border:none;background:none;width:28px}input{font-size:16px}}
    @media(max-height:420px){.panel{top:6px;max-height:calc(100dvh - 12px)}.suggest,.context{display:none}.heading{padding:5px 10px}.compose{margin:6px 11px}}
  `;
  function icon(path) {
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),d=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
    d.setAttribute('d',path);svg.append(d);return svg;
  }
  const chatIcon='M20 14a4 4 0 0 1-4 4H9l-5 3v-4a4 4 0 0 1-2-3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4zM7 9h8M7 13h5';
  const panel=make('section','panel'),heading=make('div','heading'),name=make('strong'),text=make('span');
  const toggle=button('',()=>panel.hidden?show():hide(),'toggle');
  toggle.append(icon(chatIcon),text);
  const wipe=button('',()=>{reset();input.focus()},'icon wipe');
  wipe.append(icon('M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7'));
  const close=button('',()=>hide(),'icon');
  close.append(icon('M6 6l12 12M6 18L18 6'));
  const context=make('div','context'),thread=make('div','thread'),suggest=make('div','suggest');
  const compose=make('div','compose'),input=make('input'),line=make('div','line');
  input.maxLength=320;input.autocomplete='off';input.spellcheck=false;
  const send=button('',preview,'send');
  send.append(icon('M12 19V5M5 12l7-7 7 7'));
  compose.append(input,send);
  panel.hidden=true;panel.setAttribute('role','dialog');panel.id='caseDialog';
  toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');
  thread.setAttribute('role','log');thread.setAttribute('aria-live','polite');
  line.setAttribute('role','status');
  const hosted=location.protocol==='https:';
  const configButton=button('',configure,'chip setup');
  const sheet=make('div','sheet');
  const back=button('',()=>{dismiss();input.focus()},'chip back');
  const stop=button('',()=>{cancel();status(t('Stopped','已停止生成'))},'chip stop');
  sheet.hidden=stop.hidden=back.hidden=true;
  configButton.hidden=!hosted;
  heading.append(icon(chatIcon),name,configButton,stop,back,wipe,close);
  panel.append(heading,context,thread,suggest,compose,line,sheet);
  root.append(style,toggle,panel);
  let active=null,request=null,offset=0;
  let connection=null,history=[];
  function label(el,value){el.setAttribute('aria-label',value);el.title=value}
  function translate(){
    text.textContent=t('Ask','问案例');
    label(panel,t('Case assistant','案例助手'));label(toggle,panel.title);
    label(wipe,t('Clear conversation','清空对话'));label(close,t('Close','关闭'));
    label(send,t('Preview question','预览问题'));
    back.textContent=t('Back','返回');stop.textContent=t('Stop','停止');
    status();
  }
  function status(value){
    line.textContent=value || (!hosted?t('Offline · Record lookup only','离线包 · 仅查看记录'):
      connection?t('Review before sending · This tab only','发送前预览 · 配置仅本页有效'):
      t('Connect a model to chat','配置模型后即可对话'));
    configButton.textContent=connection?t('Model','模型设置'):t('Connect','配置模型');
    input.placeholder=connection?t('Ask your model…','向大模型提问…'):t('Configure a model to ask…','配置模型后，输入问题…');
    input.setAttribute('aria-label',input.placeholder);
    compose.hidden=!hosted;
    send.disabled=!!request;input.disabled=!!request;
    stop.hidden=!request;configButton.hidden=!hosted||!!request;
    for(const b of suggest.children)b.disabled=!!request;
  }
  function dismiss(){
    sheet.replaceChildren();sheet.hidden=back.hidden=true;
    panel.classList.remove('editing');name.textContent=t('Case assistant','案例助手');
    status();
  }
  function renderSheet(title){
    sheet.replaceChildren();sheet.hidden=back.hidden=false;panel.classList.add('editing');
    name.textContent=title;
  }
  function cancel(){
    if(request){clearTimeout(request.timer);request.worker.terminate();request=null}
    dismiss();
  }
  function configure(){
    if(!hosted || request)return;
    renderSheet(t('Connect a model','配置大模型'));
    const note=(en,zh)=>make('p','hint',t(en,zh));
    sheet.append(note('OpenAI-compatible Chat Completions · HTTPS with CORS.','兼容 OpenAI Chat Completions，需支持 HTTPS 和跨域请求。'));
    function field(caption,placeholder,value='',type='text'){
      const box=make('label','field',caption),f=make('input');
      f.type=type;f.placeholder=placeholder;f.spellcheck=false;f.autocomplete='off';
      f.value=value;f.setAttribute('autocapitalize','off');box.append(f);sheet.append(box);return f;
    }
    const address=field(t('API address','API 地址'),'https://…/v1',connection?.url||'','url');
    const key=field('API Key',connection?t('Unchanged for this address','原地址留空可沿用'):t('Temporary key','临时密钥'),'','password');
    const model=field(t('Model','模型'),t('Model ID from provider','服务商提供的模型 ID'),connection?.model||'');
    address.oninput=()=>{key.value='';key.placeholder=t('Enter a key for this address','请填写该地址的 Key')};
    sheet.append(note('Only use a trusted gateway and short-lived token. The key goes to this address only after confirmation. Never use a shared production key.',
      '请使用可信网关和短期、限额 Key。确认后，Key 只发往该地址。不要填生产密钥。'));
    const error=make('div','error');error.setAttribute('role','alert');sheet.append(error);
    const save=button(t('Use in this tab','本页使用'),()=>{
      const old=connection?.url===address.value.trim()?connection.key:'';
      try{
        connection=settings(address.value,key.value.trim()||old,model.value);
      }catch(e){
        error.textContent=e.message==='key'?t('Enter a valid key.','请输入有效的 Key。'):
          e.message==='model'?t('Check the model ID.','请检查模型 ID。'):
            t('Use an HTTPS URL without credentials, query or fragment.','请填写 HTTPS 地址，不含账号、查询参数或锚点。');
        return;
      }
      key.value='';
      const draft=input.value;
      reset();input.value=draft;input.focus();
      status(t('Configured · No request sent yet','已配置 · 尚未发送'));
    },'primary');
    const controls=make('div','controls');controls.append(save);
    if(connection)controls.append(button(t('Disconnect','断开并清除'),()=>{connection=null;reset()},'chip'));
    sheet.append(controls);
  }
  function preview(){
    if(!hosted || request || !sheet.hidden)return;
    if(!connection){configure();return}
    if(!read() || !input.value.trim())return;
    update();
    const data=read();
    if(!data || !input.value.trim())return;
    let body;
    try{
      body=payload(connection.model,data.facts,history,input.value);
      if(connection.key.length>=6 && JSON.stringify(body).includes(connection.key))throw Error();
    }catch{
      status(t('Remove private values, code or identifiers before asking.','请删去数值、代码、标识或敏感信息，再用文字提问。'));
      return;
    }
    renderSheet(t('Review before sending','发送前确认'));
    const target=make('div','destination',connection.url);
    const info=make('p','hint',t('The key goes to this address in the Authorization header. Check the question and previous turns for secrets.',
      'Key 将随认证头发往该地址。请检查问题及历史对话中是否有敏感信息。'));
    const question=body.messages.at(-1).content;
    const details=make('details');
    details.append(make('summary','',t('Full request body','完整请求正文')+' · '+connection.model),make('pre','',JSON.stringify(body,null,2)));
    const confirm=button(t('Send to model','确认发送'),()=>{
      if(request || read()?.key!==active || !confirm.isConnected)return;
      dismiss();sendModel(body,question);
    },'primary');
    const historyNote=history.length?t('Includes recent model exchanges','含最近的模型对话')+' × '+Math.min(history.length,2):t('No earlier turns','不含历史对话');
    sheet.append(target,info,make('strong','',t('Case summary','脱敏摘要')),make('p','facts',data.facts.join(' · ')),
      make('strong','',t('Your question','你的问题')),make('p','question',question),
      make('p','hint',historyNote),details,confirm);
  }
  function sendModel(body,question){
    const generation=active;
    let worker;
    try{worker=new Worker('./src/provider.js',{type:'module'})}
    catch{status(t('Cannot start the connection.','无法启动模型连接。'));return}
    bubble(question,true);input.value='';
    request={worker,timer:setTimeout(()=>finish({error:'timeout'}),60000)};
    status(t('Waiting for model…','等待大模型回答…'));
    function finish({answer,error}){
      if(request?.worker!==worker)return;
      cancel();
      const data=read();
      if(!data || generation!==data.key || generation!==active)return;
      if(error || !answer){
        const message=error===401||error===403?t('Check the key and permissions.','请检查 Key 和模型权限。'):
          error===429?t('Quota or rate limit reached.','请求过于频繁或额度不足。'):
          error===404?t('Check the endpoint and model ID.','请检查接口地址和模型 ID。'):
          error==='timeout'?t('Timed out.','等待超时。'):
          error==='format'?t('Expected a Chat Completions text response.','未收到兼容的对话文本，请检查接口格式。'):
          typeof error==='number'?t('Provider returned HTTP ','服务商返回 HTTP ')+error:
          t('Check HTTPS, network and CORS. Redirects are blocked.','请检查 HTTPS、网络和跨域权限。接口不能重定向。');
        bubble(message,false,t('Request failed','模型请求失败'));
        input.value=question;return;
      }
      history=[...history.slice(-1),{question,answer}];
      const reply=bubble(answer,false,t('Model analysis · Check against the record','模型分析 · 请对照记录核实'));
      reply.classList.add('answer');
      if(data.event)eventActions(reply,data.event);
    }
    worker.onmessage=e=>finish(e.data);
    worker.onerror=e=>{e.preventDefault();finish({error:'network'})};
    worker.postMessage({url:connection.url,key:connection.key,body});
  }
  function hide(){
    cancel();panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.focus({preventScroll:true});
  }
  function show(){
    pause();panel.hidden=false;toggle.setAttribute('aria-expanded','true');
    update();
    if(!matchMedia('(pointer:coarse)').matches) input.focus({preventScroll:true});
  }
  function bubble(message,mine=false,subject=''){
    if(mine)thread.querySelectorAll('.event').forEach(row=>row.remove());
    const b=make('div',mine?'bubble mine':'bubble');
    if(subject) b.append(make('strong','subject',subject));
    b.append(document.createTextNode(message));
    thread.append(b);
    while(thread.children.length>24) thread.firstChild.remove();
    scroll(b);
    return b;
  }
  function scroll(b){
    requestAnimationFrame(()=>{
      if(b!==thread.lastChild)return;
      const top=b.getBoundingClientRect().top-thread.getBoundingClientRect().top;
      thread.scrollTop+=Math.min(top-10,thread.scrollHeight-thread.scrollTop-thread.clientHeight);
    });
  }
  // A phone rotation or the keyboard can shrink the log after a reply.
  new ResizeObserver(()=>{
    if(!panel.hidden && thread.lastChild) scroll(thread.lastChild);
  }).observe(thread);
  function actions(b,list,type=''){
    const row=make('div','row '+type);
    const generation=active;
    for(const item of list.filter(Boolean)){
      const btn=button(item.label,()=>{
        if(generation!==read()?.key || !b.isConnected) return;
        if(item.close) hide();
        item.run();
      },'action');
      row.append(btn);
    }
    if(row.childElementCount)b.append(row);
    scroll(b);
  }
  function reset(){
    cancel();history=[];offset=0;thread.replaceChildren();input.value='';
    const data=read();active=data?.key;
    context.textContent=data?.name || t('Waiting for a run','等待运行案例');
    suggest.replaceChildren();
    if(!data){bubble(t('Load a case and run it first.','先选择案例并运行。'));return}
    const hit=data.event;
    const greeting=data.illustration || (hit?(hit.replay?t('Ask why this happened, check the numbers or replay the lead-in.',
      '可以问它为什么发生、差了多少，或回放事发前的动作。'):
      t('Ask about the cause or the readings. There is no earlier motion to replay.',
      '可以问原因或查看读数。这条事件没有可回放的前段动作。')):
      data.empty || t('No finding in this run. Try another case.','这次执行没有报告异常。可以换一个案例看看。'));
    const b=bubble(greeting,false,hit?.title);
    if(hit){
      eventActions(b,hit);
      if(hosted && !data.illustration)actions(b,[{label:t('Analyze with model','请模型分析'),run:()=>{
        if(request)return;
        if(!input.value.trim())input.value=t('What could explain this event and what should I verify?', '这个事件可能是什么原因造成的？请区分已知事实和需要核对的证据。');
        preview();
      }}],'event');
    }
    else if(examples && examples().length) listCases(b);
    const chips=hit?[[t('Details','看记录'),'why'],[t('Values','看数值'),'numbers'],[t('Outcome','最后怎样？'),'finish']]:
      [[t('Outcome','执行结果'),'finish'],[t('Evidence','证据来源'),'evidence']];
    if(examples && examples().length) chips.push([t('Examples','看反例'),'examples']);
    else if(data.more) chips.push([t('Events','事件列表'),'examples']);
    for (const [title,topic] of chips) suggest.append(button(title,()=>{
      if(request || read()?.key!==active)return;
      bubble(title,true);respond(topic,title);
    },'chip'));
  }
  function update(){
    if(panel.hidden && active==null) return;
    const s=read();
    if(panel.hidden){
      if(active!==s?.key) clear();
      return;
    }
    if(s?.key!==active || !thread.childElementCount) reset();
  }
  function eventActions(b,hit){
    actions(b,[hit.jump && {label:t('Locate','定位事件'),close:true,run:hit.jump},
      hit.replay && {label:t('Replay lead-in','回放前段'),close:true,run:hit.replay}],'event');
  }
  function listCases(b){
    const options=examples?.()||[];
    if(!options.length) return;
    if(offset>=options.length) offset=0;

    const displayed=options.slice(offset,offset+4);
    if(options.length>4) displayed.push({label:t('More…','换一组'),run:()=>{
      offset=(offset+4>=options.length)?0:offset+4;
      listCases(bubble(t('More cases','其他案例')));
    }});
    actions(b,displayed);
  }
  function respond(topic,q){
    const data=read();
    if(!data)return;

    const hit=data.event;
    if(topic==='examples'){
      offset=0;
      thread.querySelectorAll('.row').forEach(row=>row.remove());
      const available=examples?.().length;
      const b=bubble(available?t('Choose a case to inspect.','选择要查看的案例。'):
        data.illustration || t('Select a reported event.','选择一条已报告的事件。'));
      if(data.more && (!available || /事件|events?/i.test(q))) actions(b,data.more);
      if(examples) listCases(b);
      if(!available && !data.more) b.textContent=data.empty || t('No other events loaded.','未加载其他事件。');
      return;
    }
    if(topic==='evidence' || topic==='finish'){
      const b=bubble(data[topic]);
      if(hit) eventActions(b,hit);
      return;
    }
    if(!hit){
      const b=bubble(data.empty || t('No finding recorded.','未记录异常。'));
      if(examples) listCases(b);
      return;
    }
    const body=topic==='numbers'?hit.numbers:hit.reason;
    const b=bubble(body || t('This record does not include that information.','这条记录没有提供这项信息。'),false,hit.title);
    eventActions(b,hit);
  }
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();preview()}};
  host.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')sheet.hidden?hide():dismiss()});
  host.addEventListener('click',e=>e.stopPropagation());
  new MutationObserver(()=>{translate();reset()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  translate();
  function clear(){cancel();history=[];active=null;thread.replaceChildren();input.value='';if(!panel.hidden)reset()}
  return {update,clear,disconnect(){connection=null;clear()}};
}
