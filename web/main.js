import init, { count_chat_json } from './pkg/tokn_chatgpt_wasm.js';
import './styles.css';

const VAR_RE = /\{\{(\w+)\}\}/g;
const app = document.getElementById('app');

let wasmReady = false;
let currentVars = [];
let lastResults = [];
let lastConfig = {};
let toastTimer;

app.innerHTML = `
<div class="app">
  <header class="header">
    <div class="logo"><span class="logo-dot"></span>TOKN</div>
    <div class="header-subtitle">ChatGPT Token Counter — WASM</div>
    <div class="header-actions">
      <button class="btn" id="save-btn">保存</button>
      <button class="btn" id="open-btn">開く</button>
    </div>
  </header>

  <aside class="sidebar">
    <div class="sidebar-section">
      <div class="sidebar-label">State Map</div>
      <div class="state-map">
        <div class="state-item active" data-step="templates" data-scroll="templates"><div class="state-icon">1</div><span>Templates</span></div>
        <div class="state-connector"></div>
        <div class="state-item locked" data-step="variables" data-scroll="variables"><div class="state-icon">2</div><span>Variables</span></div>
        <div class="state-connector"></div>
        <div class="state-item locked" data-step="run" data-scroll="run"><div class="state-icon">3</div><span>Run</span></div>
        <div class="state-connector"></div>
        <div class="state-item locked" data-step="results" data-scroll="results"><div class="state-icon">4</div><span>Results</span></div>
      </div>
    </div>
    <div class="sidebar-section">
      <div class="sidebar-label">Model</div>
      <select id="model-select">
        <optgroup label="GPT-5 generation / o200k_base">
          <option value="gpt-5.5">gpt-5.5 / o200k_base</option>
          <option value="gpt-5.5-pro">gpt-5.5-pro / o200k_base</option>
          <option value="gpt-5.4">gpt-5.4 / o200k_base</option>
          <option value="gpt-5.4-mini">gpt-5.4-mini / o200k_base</option>
          <option value="gpt-5.4-nano">gpt-5.4-nano / o200k_base</option>
          <option value="gpt-5.3">gpt-5.3 / o200k_base</option>
          <option value="gpt-5.2">gpt-5.2 / o200k_base</option>
          <option value="gpt-5.1">gpt-5.1 / o200k_base</option>
          <option value="gpt-5">gpt-5 / o200k_base</option>
          <option value="gpt-5-mini">gpt-5-mini / o200k_base</option>
          <option value="gpt-5-nano">gpt-5-nano / o200k_base</option>
          <option value="gpt-5-pro">gpt-5-pro / o200k_base</option>
          <option value="gpt-5-chat-latest">gpt-5-chat-latest / o200k_base</option>
        </optgroup>
        <optgroup label="GPT-4 / legacy">
          <option value="gpt-4o">gpt-4o / o200k_base</option>
          <option value="gpt-4o-mini">gpt-4o-mini / o200k_base</option>
          <option value="gpt-4.1">gpt-4.1 / o200k_base</option>
          <option value="gpt-4-turbo">gpt-4-turbo / cl100k_base</option>
          <option value="gpt-3.5-turbo">gpt-3.5-turbo / cl100k_base</option>
        </optgroup>
      </select>
      <div class="method-note" style="margin-top:12px">GPT-5系はOpenAIの最新モデルカタログに合わせ、tiktoken互換の <code>o200k_base</code> としてカウントします。Chat Completionsのmessage overheadも加算します。</div>
    </div>
    <div class="sidebar-section">
      <div class="sidebar-label">Last Count</div>
      <div class="stat-row"><span class="stat-key">status</span><span class="stat-val" id="sb-status">loading</span></div>
      <div class="stat-row"><span class="stat-key">encoding</span><span class="stat-val" id="sb-enc">—</span></div>
      <div class="stat-row"><span class="stat-key">per call avg</span><span class="stat-val" id="sb-avg">—</span></div>
      <div class="stat-row"><span class="stat-key">iterations</span><span class="stat-val" id="sb-iters">—</span></div>
      <div class="stat-row" style="border-top:1px solid var(--border-2);padding-top:8px;margin-top:4px;"><span class="stat-key">total</span><span class="stat-val" id="sb-total" style="color:var(--accent)">—</span></div>
    </div>
  </aside>

  <main class="main">
    <section class="section" id="sec-templates">
      <div class="section-heading"><span class="section-num">01</span>Templates</div>
      <p class="section-desc">ChatGPTに送る <code>{{変数名}}</code> 付き system / user メッセージを定義します。</p>
      <div class="field-wrap">
        <div class="field-label">System Prompt <span style="font-size:10px;color:var(--ink-4);font-weight:300">— instruction / persona</span></div>
        <textarea id="sys-tmpl" rows="4" placeholder="例: あなたは{{role}}の専門家です。ユーザーからの質問に{{lang}}で答えてください。"></textarea>
        <div class="var-chips" id="sys-chips"></div>
      </div>
      <div class="field-wrap">
        <div class="field-label">User Prompt <span style="font-size:10px;color:var(--ink-4);font-weight:300">— query / task</span></div>
        <textarea id="usr-tmpl" rows="4" placeholder="例: {{question}}について、{{format}}形式で説明してください。"></textarea>
        <div class="var-chips" id="usr-chips"></div>
      </div>
    </section>

    <section class="section" id="sec-variables" style="display:none">
      <div class="section-heading"><span class="section-num">02</span>Variable Lists</div>
      <p class="section-desc">各変数に値リストを割り当てます。1行1要素で入力するか、.txt / .csv を読み込んでください。</p>
      <div id="var-blocks"></div>
      <div class="mismatch-warn" id="mismatch-warn"></div>
    </section>

    <section class="section" id="sec-run" style="display:none">
      <div class="section-heading"><span class="section-num">03</span>Run</div>
      <p class="section-desc">正確性を優先して、即時更新ではなく一括実行でカウントします。すべてブラウザ内で処理され、外部送信はありません。</p>
      <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
        <button class="run-btn" id="run-btn">一括実行</button>
        <span id="run-summary" style="font-size:12px;color:var(--ink-3)"></span>
      </div>
      <div class="method-note"><strong>論文用メモ</strong><br>本文はOpenAI tiktoken互換BPEでカウントし、Chat Completions形式の構造トークンを加算します。ChatGPT Web UIの隠れたシステム指示やツール処理は取得できないため、補足資料にはモデル名・encoding・本アプリのversion・保存状態JSONを含めてください。</div>
    </section>

    <div id="sec-results" style="display:none"></div>
  </main>
</div>

<div class="toast" id="toast"></div>
<div class="modal-back" id="modal-back"><div class="modal" id="modal"></div></div>
`;

const $ = (id) => document.getElementById(id);

function extractVars(tmpl){const found=[],seen=new Set();for(const m of tmpl.matchAll(VAR_RE)){if(!seen.has(m[1])){seen.add(m[1]);found.push(m[1]);}}return found;}
function allVars(sys,usr){const seen=new Set(),out=[];for(const v of [...extractVars(sys),...extractVars(usr)]){if(!seen.has(v)){seen.add(v);out.push(v);}}return out;}
function applyTemplate(tmpl, vals){return tmpl.replace(VAR_RE,(_,k)=>vals[k]!==undefined?vals[k]:`{{${k}}}`);}
function getLines(v){const ta=$('var-ta-'+v);return ta?ta.value.split('\n').map(l=>l.trim()).filter(Boolean):[];}
function renderChips(id,vars){$(id).innerHTML=vars.map(v=>`<span class="var-chip">{{${v}}}</span>`).join('');}
function toggleSection(id,show){const el=$('sec-'+id);if(!el)return;el.style.display=show?'':'none';}
function toast(msg,type='info'){const el=$('toast');el.textContent=msg;el.style.background=type==='ok'?'var(--ok)':type==='warn'?'var(--warn)':type==='error'?'var(--accent)':'var(--ink)';el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2500);}
function download(filename,content,mime){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:mime}));a.download=filename;a.click();URL.revokeObjectURL(a.href);}

function onTemplateChange(){
  const sys=$('sys-tmpl').value, usr=$('usr-tmpl').value;
  renderChips('sys-chips',extractVars(sys)); renderChips('usr-chips',extractVars(usr));
  const vars=allVars(sys,usr); const changed=JSON.stringify(vars)!==JSON.stringify(currentVars);
  if(changed){const old=currentVars; currentVars=vars; rebuildVarBlocks(vars, old);}
  const hasTmpl=!!(sys.trim()||usr.trim());
  toggleSection('variables',hasTmpl&&vars.length>0); toggleSection('run',hasTmpl);
  updateRunSummary(); updateStateMap();
}

function rebuildVarBlocks(vars, oldVars=[]){
  const existing={}; for(const v of oldVars){const ta=$('var-ta-'+v); if(ta) existing[v]=ta.value;}
  const c=$('var-blocks'); if(!vars.length){c.innerHTML='';return;}
  c.innerHTML=vars.map(v=>`<div class="var-block" id="vb-${v}"><div class="var-block-header"><span class="var-name-badge">{{${v}}}</span><span class="var-count"><span id="vc-${v}">0</span> 件</span></div><div class="var-block-body"><textarea class="var-textarea" id="var-ta-${v}" placeholder="1行1要素で入力&#10;例:&#10;東京&#10;大阪&#10;名古屋">${escapeHtml(existing[v]||'')}</textarea><label class="var-file-btn"><input type="file" class="var-file-input" accept=".txt,.csv" data-var="${v}">読込</label></div></div>`).join('');
  vars.forEach(v=>{$('var-ta-'+v).addEventListener('input',()=>onVarChange(v)); $('vc-'+v).textContent=getLines(v).length;});
  document.querySelectorAll('.var-file-input').forEach(inp=>inp.addEventListener('change',e=>loadVarFile(e,inp.dataset.var)));
  checkCounts(); updateRunSummary();
}
function escapeHtml(s){return String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));}
function onVarChange(v){$('vc-'+v).textContent=getLines(v).length;checkCounts();updateRunSummary();}
function checkCounts(){const counts=currentVars.map(getLines).map(a=>a.length).filter(c=>c>0);const warn=$('mismatch-warn');if(counts.length<2||new Set(counts).size===1){warn.classList.remove('show');}else{const mn=Math.min(...counts),mx=Math.max(...counts);warn.textContent=`⚠ 変数間で件数が異なります（${mn}〜${mx}件）。最小値 ${mn} 件で実行されます。`;warn.classList.add('show');}}
function updateRunSummary(){const counts=currentVars.map(getLines).map(a=>a.length).filter(c=>c>0);const iters=counts.length>0?Math.min(...counts):(currentVars.length===0?1:0);$('run-summary').textContent=iters>0?`${iters} イテレーションを一括カウントします`:'';}
function updateStateMap(){const hasTmpl=!!($('sys-tmpl').value.trim()||$('usr-tmpl').value.trim());const hasVars=currentVars.length>0;for(const el of document.querySelectorAll('[data-step]')){el.classList.remove('active','done','locked');const step=el.dataset.step;const done=step==='templates'?hasTmpl:step==='variables'?(hasTmpl&&hasVars):step==='run'?hasTmpl:step==='results'?lastResults.length>0:false;if(done)el.classList.add('done');else el.classList.add(step==='templates'?'active':'locked');}}
async function loadVarFile(e,v){const file=e.target.files[0]; if(!file)return; const text=await file.text(); $('var-ta-'+v).value=text.replace(/\r\n/g,'\n').replace(/\r/g,'\n'); onVarChange(v); e.target.value=''; toast(`${file.name} を読み込みました`,'ok');}

function buildIterations(){
  const sys=$('sys-tmpl').value.trim(), usr=$('usr-tmpl').value.trim();
  if(!sys&&!usr) throw new Error('テンプレートを入力してください');
  const varLists={}; let iterCount=1;
  if(currentVars.length>0){for(const v of currentVars)varLists[v]=getLines(v);const counts=currentVars.map(v=>varLists[v].length).filter(c=>c>0);if(!counts.length)throw new Error('変数リストを入力してください');iterCount=Math.min(...counts);}
  const rows=[];
  for(let i=0;i<iterCount;i++){const vals={};for(const v of currentVars)vals[v]=varLists[v][i]||'';rows.push({index:i+1,variables:vals,sys:applyTemplate(sys,vals),usr:applyTemplate(usr,vals)});}
  return {sys,usr,varLists,rows};
}

function messagesFor(row){return [{role:'system',content:row.sys},{role:'user',content:row.usr}];}
function runAll(){
  if(!wasmReady){toast('WASMの読み込み中です','warn');return;}
  try{
    const model=$('model-select').value; const cfg=buildIterations();
    const results=cfg.rows.map(row=>{const report=count_chat_json(model, JSON.stringify(messagesFor(row))); return {...row, report, total_tokens:report.total_tokens, content_tokens:report.content_tokens, structural_tokens:report.structural_tokens};});
    lastResults=results; lastConfig={...cfg,model}; renderResults(results); updateSidebarFromResults(results); updateStateMap(); toast(`${results.length} 件をカウントしました`,'ok');
  }catch(e){toast(e.message||String(e),'error');}
}
function updateSidebarFromResults(results){if(!results.length)return;const total=results.reduce((s,r)=>s+r.total_tokens,0);$('sb-status').textContent='ready';$('sb-enc').textContent=results[0].report.encoding;$('sb-avg').textContent=Math.round(total/results.length).toLocaleString();$('sb-iters').textContent=results.length.toLocaleString();$('sb-total').textContent=total.toLocaleString();}
function renderResults(results){const n=results.length,total=results.reduce((s,r)=>s+r.total_tokens,0),avg=Math.round(total/n),max=Math.max(...results.map(r=>r.total_tokens)),min=Math.min(...results.map(r=>r.total_tokens));const varCols=currentVars.slice(0,3);const rows=results.map(r=>`<tr><td>${r.index}</td>${varCols.map(v=>`<td title="${escapeHtml(r.variables[v]||'')}">${escapeHtml((r.variables[v]||'').slice(0,24))}${(r.variables[v]||'').length>24?'…':''}</td>`).join('')}<td>${r.content_tokens.toLocaleString()}</td><td>${r.structural_tokens.toLocaleString()}</td><td><strong>${r.total_tokens.toLocaleString()}</strong></td></tr>`).join('');$('sec-results').innerHTML=`<section class="results-section"><div class="section-heading"><span class="section-num">04</span>Results</div><p class="section-desc">${n} イテレーションのChatGPT入力トークン数。encoding: <strong>${results[0].report.encoding}</strong></p><div class="summary-grid"><div class="summary-card primary"><div class="summary-card-label">Total Input Tokens</div><div class="summary-card-value">${total.toLocaleString()}</div><div class="summary-card-sub">${n} iterations</div></div><div class="summary-card ok"><div class="summary-card-label">Average / Call</div><div class="summary-card-value">${avg.toLocaleString()}</div><div class="summary-card-sub">tokens</div></div><div class="summary-card"><div class="summary-card-label">Range</div><div class="summary-card-value" style="font-size:20px">${min.toLocaleString()} – ${max.toLocaleString()}</div><div class="summary-card-sub">min – max tokens</div></div></div><div class="result-table-wrap"><table><thead><tr><th>#</th>${varCols.map(v=>`<th>${escapeHtml(v)}</th>`).join('')}<th>Content</th><th>Structure</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table></div><div class="export-row"><button class="btn" id="csv-out">CSV</button><button class="btn" id="json-out">Results JSON</button><button class="btn" id="state-out">State JSON</button></div></section>`;$('sec-results').style.display='';$('csv-out').onclick=exportCSV;$('json-out').onclick=exportJSON;$('state-out').onclick=()=>downloadState('json');setTimeout(()=>$('sec-results').scrollIntoView({behavior:'smooth',block:'start'}),50);}

function stateObject(){const vars={};for(const v of currentVars)vars[v]=getLines(v);return {app:'TOKN ChatGPT WASM Counter',version:'0.2.0',saved_at:new Date().toISOString(),model:$('model-select').value,templates:{sys:$('sys-tmpl').value,usr:$('usr-tmpl').value},vars,results:lastResults.map(r=>({index:r.index,variables:r.variables,total_tokens:r.total_tokens,content_tokens:r.content_tokens,structural_tokens:r.structural_tokens,report:r.report}))};}
function applyState(st){$('model-select').value=st.model||'gpt-5.5';$('sys-tmpl').value=st.templates?.sys||st.sys||'';$('usr-tmpl').value=st.templates?.usr||st.usr||'';onTemplateChange();const vars=st.vars||{};for(const [v,lines] of Object.entries(vars)){const ta=$('var-ta-'+v);if(ta){ta.value=Array.isArray(lines)?lines.join('\n'):String(lines);onVarChange(v);}}lastResults=[];$('sec-results').style.display='none';toast('状態を読み込みました','ok');}
function exportCSV(){const header=['#',...currentVars,'content_tokens','structural_tokens','total_tokens'];const rows=lastResults.map(r=>[r.index,...currentVars.map(v=>`"${String(r.variables[v]||'').replace(/"/g,'""')}"`),r.content_tokens,r.structural_tokens,r.total_tokens].join(','));download('tokn_chatgpt_results.csv',[header.join(','),...rows].join('\n'),'text/csv');}
function exportJSON(){download('tokn_chatgpt_results.json',JSON.stringify({meta:stateObject(),results:lastResults},null,2),'application/json');}
function downloadState(){download('tokn_chatgpt_state.json',JSON.stringify(stateObject(),null,2),'application/json');}
function openSave(){showModal(`<div class="modal-title">保存</div><div class="option-grid"><div class="option-card"><h3>このブラウザに保存</h3><p>日常作業用。端末内のlocalStorageに保存します。</p><input type="text" id="preset-name" placeholder="プリセット名"><div class="modal-actions"><button class="btn primary" id="preset-save">保存</button></div></div><div class="option-card"><h3>再現ファイルとして保存</h3><p>論文・共有・バックアップ用。入力状態と結果をJSONで保存します。</p><button class="btn primary" id="state-save">状態JSONを保存</button></div></div><div class="modal-actions"><button class="btn" id="close-modal">閉じる</button></div>`);$('preset-save').onclick=()=>{const name=$('preset-name').value.trim()||new Date().toLocaleString();const all=JSON.parse(localStorage.getItem('tokn_presets')||'{}');all[name]=stateObject();localStorage.setItem('tokn_presets',JSON.stringify(all));toast('プリセットを保存しました','ok');closeModal();};$('state-save').onclick=()=>downloadState();$('close-modal').onclick=closeModal;}
function openLoad(){const presets=JSON.parse(localStorage.getItem('tokn_presets')||'{}');const list=Object.keys(presets).map(name=>`<button class="btn" data-preset="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('')||'<span style="font-size:12px;color:var(--ink-3)">保存済みプリセットはありません</span>';showModal(`<div class="modal-title">開く</div><div class="option-grid"><div class="option-card"><h3>再現ファイルを読み込む</h3><p>保存したJSONを読み込んで入力状態を復元します。</p><div class="drop-zone" id="drop-zone">クリックまたはドラッグ&ドロップ</div><input type="file" id="state-file" accept=".json,application/json" style="display:none"></div><div class="option-card"><h3>このブラウザのプリセット</h3><p>localStorageから復元します。</p><div class="export-row">${list}</div></div></div><div class="modal-actions"><button class="btn" id="close-modal">閉じる</button></div>`);$('close-modal').onclick=closeModal;$('drop-zone').onclick=()=>$('state-file').click();$('state-file').onchange=e=>readStateFile(e.target.files[0]);$('drop-zone').ondragover=e=>{e.preventDefault();$('drop-zone').classList.add('drag');};$('drop-zone').ondragleave=()=>$('drop-zone').classList.remove('drag');$('drop-zone').ondrop=e=>{e.preventDefault();$('drop-zone').classList.remove('drag');readStateFile(e.dataTransfer.files[0]);};document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{applyState(presets[b.dataset.preset]);closeModal();});}
async function readStateFile(file){if(!file)return;try{applyState(JSON.parse(await file.text()));closeModal();}catch(e){toast('JSONの読み込みに失敗しました','error');}}
function showModal(html){$('modal').innerHTML=html;$('modal-back').classList.add('show');}
function closeModal(){$('modal-back').classList.remove('show');}

$('sys-tmpl').addEventListener('input',onTemplateChange);$('usr-tmpl').addEventListener('input',onTemplateChange);$('run-btn').addEventListener('click',runAll);$('save-btn').addEventListener('click',openSave);$('open-btn').addEventListener('click',openLoad);$('modal-back').addEventListener('click',e=>{if(e.target.id==='modal-back')closeModal();});document.querySelectorAll('[data-scroll]').forEach(el=>el.addEventListener('click',()=>{$('sec-'+el.dataset.scroll)?.scrollIntoView({behavior:'smooth',block:'start'});}));

init().then(()=>{wasmReady=true;$('sb-status').textContent='ready';toast('WASM tokenizer ready','ok');}).catch(e=>{$('sb-status').textContent='error';toast('WASMの読み込みに失敗しました: '+e.message,'error');});
onTemplateChange();
