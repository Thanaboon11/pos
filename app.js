const $=id=>document.getElementById(id);let cart=[],splitItems=[],lastReceipt=null,catalog=JSON.parse(localStorage.getItem('pos_catalog')||'[]'),pendingCatalog=null,sales=JSON.parse(localStorage.getItem('pos_sales')||'[]');const DEFAULT_ENDPOINT='https://script.google.com/macros/s/AKfycbw-yWMnxmwbJr7ZGFdiRuRD8H0WH_mbbup9UJYlKxM8NhSqqK3uGgxYUKPEC5F1Gj9Jeg/exec';
let cfg=(()=>{const d={shop:'ร้านของฉัน',footer:'ขอบคุณที่ใช้บริการ',endpoint:DEFAULT_ENDPOINT};try{const saved=JSON.parse(localStorage.getItem('pos_cfg')||'{}');return {...d,...saved,endpoint:saved.endpoint||DEFAULT_ENDPOINT}}catch(e){return d}})();
const money=n=>'฿'+Number(n||0).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2});const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function subtotal(){return cart.reduce((s,x)=>s+x.price*x.qty,0)}function total(){return Math.max(0,subtotal()-Number($('discount').value||0))}
function render(){ $('items').innerHTML=cart.length?cart.map((x,i)=>`<div class="item"><div><b>${esc(x.name)}</b><br><small>${money(x.price)} / ชิ้น${x.details?' · '+esc(x.details):''}</small></div><span>${money(x.price)}</span><span>× ${x.qty}</span><b>${money(x.price*x.qty)}</b><button data-del="${i}">×</button></div>`).join(''):'<p class="muted">ยังไม่มีรายการสินค้า</p>';$('subtotal').textContent=money(subtotal());$('discountView').textContent=money($('discount').value);$('total').textContent=money(total());$('change').textContent=money(Math.max(0,Number($('paid').value||0)-total()));$('items').querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{cart.splice(+b.dataset.del,1);render()})}
function receiptHTML(s){
  const split=s.type==='split';
  const rows=s.items.map(x=>`<div class="rline"><span>${esc(x.name)} × ${x.qty}${x.details?`<small style="display:block;color:#64748b">${esc(x.details)}</small>`:''}</span><b>${money(x.price*x.qty)}</b></div>`).join('');
  const splitRows=split?`<div class="rline"><span>ค่าบริการ/ทิป</span><b>${money(s.extra)}</b></div><div class="rline"><span>จำนวนคน</span><b>${s.people} คน</b></div><hr><b>ยอดที่แต่ละคนต้องจ่าย</b>${s.shares.map((v,i)=>`<div class="rline"><span>คนที่ ${i+1}</span><b>${money(v)}</b></div>`).join('')}`:'';
  return `<div class="receipt"><h2>${esc(s.shop||cfg.shop||'ร้านของฉัน')}</h2><p style="text-align:center">${split?'ใบสรุปหารเงิน':'ใบเสร็จรับเงิน'}<br>${esc(s.id)}<br>${new Date(s.date).toLocaleString('th-TH')}</p><hr>${rows}<hr><div class="rline"><span>รวมรายการ</span><b>${money(s.subtotal)}</b></div>${split?`<div class="rline"><span>ค่าบริการ/ทิป</span><b>${money(s.extra)}</b></div>`:`<div class="rline"><span>ส่วนลด</span><b>${money(s.discount)}</b></div>`}<div class="rline rgrand"><span>ยอดรวมสุทธิ</span><b>${money(s.total)}</b></div>${split?splitRows:`<div class="rline"><span>รับเงิน</span><b>${money(s.paid)}</b></div><div class="rline"><span>เงินทอน</span><b>${money(s.change)}</b></div>`}<p style="text-align:center;margin-top:22px">${esc(cfg.footer||'')}</p></div>`
}
function renderHistory(){ $('history').innerHTML=sales.slice(0,20).map(s=>`<div class="historyrow"><span>${new Date(s.date).toLocaleString('th-TH')} · ${esc(s.id)}${s.type==='split'?' · หารเงิน':''}</span><b>${money(s.total)}</b></div>`).join('')||'<p class="muted">ยังไม่มีประวัติ</p>' }
async function sendSheet(s){if(!cfg.endpoint)return false;try{await fetch(cfg.endpoint,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'saveSale',sale:s})});return true}catch(e){return false}}
function status(t){$('sync').textContent=t}
function saveCatalog(){localStorage.setItem('pos_catalog',JSON.stringify(catalog));renderCatalog()}
function renderCatalog(){
  const el=$('catalogList');if(!el)return;
  el.innerHTML=catalog.length?catalog.map((x,i)=>`<div class="catalog-card"><div><b>${esc(x.name)}</b>${x.description?`<small>${esc(x.description)}</small>`:''}</div><div class="catalog-actions"><button type="button" data-catalog-sale="${i}">ใช้ในหน้าขาย</button><button type="button" data-catalog-split="${i}">ใช้ในหน้าหารเงิน</button><button type="button" class="danger" data-catalog-del="${i}">ลบ</button></div></div>`).join(''):'<p class="muted">ยังไม่มีรายการในคลัง</p>';
  el.querySelectorAll('[data-catalog-sale]').forEach(b=>b.onclick=()=>openCatalogEntry(Number(b.dataset.catalogSale),'sale'));
  el.querySelectorAll('[data-catalog-split]').forEach(b=>b.onclick=()=>openCatalogEntry(Number(b.dataset.catalogSplit),'split'));
  el.querySelectorAll('[data-catalog-del]').forEach(b=>b.onclick=()=>{catalog.splice(Number(b.dataset.catalogDel),1);saveCatalog()});
}
$('saveCatalogItem').onclick=()=>{
  const name=$('catalogName').value.trim(),description=$('catalogDesc').value.trim();
  if(!name){alert('กรุณาใส่ชื่อรายการ');return}
  if(catalog.some(x=>x.name.toLowerCase()===name.toLowerCase())){alert('มีชื่อรายการนี้ในคลังแล้ว');return}
  catalog.push({name,description});saveCatalog();$('catalogName').value='';$('catalogDesc').value='';
};
function openCatalogEntry(index,destination){
  const item=catalog[index];if(!item)return;
  pendingCatalog={item,destination};
  $('modalTitle').textContent=destination==='sale'?'เพิ่มรายการไปหน้าขาย':'เพิ่มรายการไปหน้าหารเงิน';
  $('modalItemName').textContent=item.name;
  $('modalPrice').value='';$('modalQty').value='1';$('modalDetails').value=item.description||'';
  $('itemModal').hidden=false;$('modalPrice').focus();
}
function closeCatalogEntry(){pendingCatalog=null;$('itemModal').hidden=true}
$('closeItemModal').onclick=closeCatalogEntry;$('cancelItemModal').onclick=closeCatalogEntry;
$('confirmItemModal').onclick=()=>{
  if(!pendingCatalog)return;
  const price=Number($('modalPrice').value),qty=Math.floor(Number($('modalQty').value));
  if($('modalPrice').value===''||!Number.isFinite(price)||price<0){alert('กรุณาใส่ราคาที่ถูกต้อง');return}
  if(!Number.isInteger(qty)||qty<1){alert('จำนวนต้องเป็นเลขตั้งแต่ 1 ขึ้นไป');return}
  const entry={name:pendingCatalog.item.name,price,qty,details:$('modalDetails').value.trim()};
  if(pendingCatalog.destination==='sale'){cart.push(entry);render()}
  else{splitItems.push(entry);renderSplit()}
  closeCatalogEntry();
};

document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.page').forEach(x=>x.classList.toggle('show',x.id===b.dataset.page));if(b.dataset.page==='receipt'){renderHistory();$('receiptContent').innerHTML=lastReceipt?receiptHTML(lastReceipt):'<p class="muted">ยังไม่มีใบเสร็จ</p>'}if(b.dataset.page==='split')renderSplit();});
$('add').onclick=()=>{let name=$('pname').value.trim(),price=Number($('price').value),qty=Math.max(1,Math.floor(Number($('qty').value)||1));if(!name||!Number.isFinite(price)||price<0){alert('กรุณากรอกชื่อสินค้าและราคาที่ถูกต้อง');return}cart.push({name,price,qty});$('pname').value='';$('price').value='';$('qty').value=1;render()};['discount','paid'].forEach(id=>$(id).addEventListener('input',render));$('clear').onclick=()=>{cart=[];$('discount').value=0;$('paid').value='';render()};
$('checkout').onclick=async()=>{if(!cart.length){alert('กรุณาเพิ่มรายการสินค้าก่อน');return}let t=total(),paid=Number($('paid').value||0);if(paid<t&&!confirm('ยอดรับเงินน้อยกว่ายอดสุทธิ ต้องการบันทึกหรือไม่?'))return;let s={id:'POS-'+Date.now().toString().slice(-8),date:new Date().toISOString(),shop:cfg.shop,items:cart.map(x=>({...x})),subtotal:subtotal(),discount:Number($('discount').value||0),total:t,paid,change:Math.max(0,paid-t),note:$('note').value};sales.unshift(s);localStorage.setItem('pos_sales',JSON.stringify(sales));lastReceipt=s;$('receiptContent').innerHTML=receiptHTML(s);let ok=await sendSheet(s);status(ok?'● ส่งคำขอไป Google Sheets แล้ว · โปรดตรวจแท็บ POS Sales':'● บันทึกในอุปกรณ์แล้ว · ยังไม่ได้ส่ง Google Sheets');cart=[];$('discount').value=0;$('paid').value='';$('note').value='';render();document.querySelector('[data-page="receipt"]').click()};
function renderSplit(){const source=$('saleItemsForSplit');source.innerHTML=cart.length?cart.map((x,i)=>`<label class="split-pick-row"><input type="checkbox" class="sale-split-check" value="${i}"><span>${esc(x.name)} <small>× ${x.qty} · ${money(x.price*x.qty)}</small></span></label>`).join(''):'<p class="muted">ยังไม่มีสินค้าในหน้าขาย</p>';const list=$('splitItems');list.innerHTML=splitItems.length?splitItems.map((x,i)=>`<div class="split-item-row"><span><b>${esc(x.name)}</b><small>${money(x.price)} × ${x.qty}</small></span><b>${money(x.price*x.qty)}</b><button type="button" class="remove-split" data-remove-split="${i}">×</button></div>`).join(''):'<p class="muted">ยังไม่มีรายการ กรุณาเลือกรายการด้านบนหรือเพิ่มเอง</p>';list.querySelectorAll('[data-remove-split]').forEach(b=>b.onclick=()=>{splitItems.splice(Number(b.dataset.removeSplit),1);renderSplit()});$('splitSubtotal').textContent=money(splitItems.reduce((a,x)=>a+x.price*x.qty,0));}
$('selectAllSale').onclick=()=>document.querySelectorAll('.sale-split-check').forEach(c=>c.checked=true);
$('addSelectedSale').onclick=()=>{const chosen=[...document.querySelectorAll('.sale-split-check:checked')].map(c=>cart[Number(c.value)]).filter(Boolean);if(!chosen.length){alert('กรุณาเลือกรายการสินค้าก่อน');return}splitItems.push(...chosen.map(x=>({...x})));renderSplit()};
$('addSplitItem').onclick=()=>{const name=$('splitName').value.trim(),price=Number($('splitPrice').value),qty=Math.max(1,Math.floor(Number($('splitQty').value)||1));if(!name||!Number.isFinite(price)||price<0){alert('กรุณากรอกชื่อรายการและราคาที่ถูกต้อง');return}splitItems.push({name,price,qty});$('splitName').value='';$('splitPrice').value='';$('splitQty').value=1;renderSplit()};
$('clearSplit').onclick=()=>{splitItems=[];$('extra').value=0;$('splitResult').textContent='เพิ่มรายการและระบุจำนวนคน';renderSplit()};
function getSplitCalculation(){
  const amount=splitItems.reduce((a,x)=>a+x.price*x.qty,0);
  const n=Math.floor(Number($('people').value));
  const extra=Number($('extra').value||0);
  if(!splitItems.length) throw new Error('กรุณาเพิ่มหรือเลือกรายการก่อน');
  if(!Number.isInteger(n)||n<1||!Number.isFinite(extra)||extra<0) throw new Error('กรุณากรอกจำนวนคนและค่าบริการให้ถูกต้อง');
  const total=amount+extra;
  // แบ่งเป็นหน่วยสตางค์ เพื่อให้ยอดส่วนแบ่งรวมกันเท่ากับยอดทั้งหมดพอดี
  const cents=Math.round(total*100),base=Math.floor(cents/n),remainder=cents-(base*n);
  const shares=Array.from({length:n},(_,i)=>(base+(i<remainder?1:0))/100);
  return {amount,n,extra,total,shares};
}
function showSplitCalculation(){
  try{
    const c=getSplitCalculation();
    $('splitResult').innerHTML=`ยอดรายการ ${money(c.amount)}<br>ค่าบริการ/ทิป ${money(c.extra)}<br>ยอดรวม ${money(c.total)}<br>คนละ <span style="font-size:30px;color:#2563eb">${money(c.shares[0])}</span><br><small>${c.n} คน · ปรับเศษสตางค์ให้ยอดรวมตรงกัน</small>`;
    return c;
  }catch(e){$('splitResult').textContent=e.message;return null}
}
$('calcSplit').onclick=showSplitCalculation;
$('makeSplitReceipt').onclick=async()=>{
  const c=showSplitCalculation();if(!c)return;
  const s={
    id:'SPLIT-'+Date.now().toString().slice(-8),date:new Date().toISOString(),
    shop:cfg.shop,type:'split',items:splitItems.map(x=>({...x})),
    subtotal:c.amount,discount:0,extra:c.extra,total:c.total,
    people:c.n,shares:c.shares,paid:c.total,change:0,
    note:'ใบเสร็จหารเงิน '+c.n+' คน'
  };
  sales.unshift(s);localStorage.setItem('pos_sales',JSON.stringify(sales));
  lastReceipt=s;$('receiptContent').innerHTML=receiptHTML(s);renderHistory();
  const ok=await sendSheet(s);
  status(ok?'● ส่งใบเสร็จหารเงินไป Google Sheets แล้ว':'● บันทึกใบเสร็จหารเงินในอุปกรณ์แล้ว · ตรวจการเชื่อมต่อ Google Sheets');
  document.querySelector('[data-page="receipt"]').click();
};
async function receiptImageBlob(s){
  const width=720,pad=48,lineH=48,rows=[];
  rows.push({text:cfg.shop||'ร้านของฉัน',size:34,bold:true,align:'center',gap:12});
  rows.push({text:s.type==='split'?'ใบสรุปหารเงิน':'ใบเสร็จรับเงิน',size:25,bold:true,align:'center'});
  rows.push({text:s.id,size:20,align:'center'});
  rows.push({text:new Date(s.date).toLocaleString('th-TH'),size:18,align:'center',gap:18});
  rows.push({rule:true,gap:10});
  s.items.forEach(x=>{rows.push({left:`${x.name} × ${x.qty}`,right:money(x.price*x.qty),size:21});if(x.details)rows.push({text:`  ${x.details}`,size:16,align:'left'});});
  rows.push({rule:true,gap:8});
  rows.push({left:'รวมรายการ',right:money(s.subtotal),size:20});
  if(s.type==='split'){
    rows.push({left:'ค่าบริการ/ทิป',right:money(s.extra),size:20});
    rows.push({left:'ยอดรวมสุทธิ',right:money(s.total),size:27,bold:true,gap:8});
    rows.push({text:`แบ่ง ${s.people} คน`,size:22,bold:true,align:'left',gap:12});
    s.shares.forEach((v,i)=>rows.push({left:`คนที่ ${i+1}`,right:money(v),size:20}));
  }else{
    rows.push({left:'ส่วนลด',right:money(s.discount),size:20});
    rows.push({left:'ยอดสุทธิ',right:money(s.total),size:27,bold:true,gap:8});
    rows.push({left:'รับเงิน',right:money(s.paid),size:20});
    rows.push({left:'เงินทอน',right:money(s.change),size:20,gap:16});
  }
  if(s.note)rows.push({text:`หมายเหตุ: ${s.note}`,size:18,align:'left',gap:10});
  rows.push({text:cfg.footer||'ขอบคุณที่ใช้บริการ',size:21,bold:true,align:'center',gap:18});
  const height=pad*2+rows.reduce((h,r)=>h+(r.rule?18:(r.size||20)+lineH/2)+(r.gap||0),0);
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);let y=pad;
  for(const r of rows){
    if(r.gap)y+=r.gap;
    if(r.rule){ctx.strokeStyle='#cbd5e1';ctx.setLineDash([7,6]);ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(width-pad,y);ctx.stroke();ctx.setLineDash([]);y+=18;continue;}
    ctx.fillStyle='#172033';ctx.font=`${r.bold?'700':'400'} ${r.size||20}px system-ui,sans-serif`;
    if(r.left!==undefined){ctx.textAlign='left';ctx.fillText(r.left,pad,y+(r.size||20));ctx.textAlign='right';ctx.fillText(r.right,width-pad,y+(r.size||20));}
    else{ctx.textAlign=r.align||'left';ctx.fillText(r.text,r.align==='center'?width/2:pad,y+(r.size||20));}
    y+=(r.size||20)+lineH/2;
  }
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('สร้างรูปไม่สำเร็จ')),'image/png'));
}
async function downloadReceiptImage(){
  if(!lastReceipt){alert('ยังไม่มีใบเสร็จ');return null;}
  try{const blob=await receiptImageBlob(lastReceipt),file=new File([blob],`POS-${lastReceipt.id}.png`,{type:'image/png'}),url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);return file;
  }catch(e){alert('ไม่สามารถสร้างรูปใบเสร็จได้ กรุณาลองอีกครั้ง');return null;}
}
$('downloadReceipt').onclick=()=>downloadReceiptImage();
$('share').onclick=async()=>{if(!lastReceipt){alert('ยังไม่มีใบเสร็จ');return;}const file=await downloadReceiptImage();if(file&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({title:'ใบเสร็จ POS',files:[file]});}catch(e){}}};
$('shop').value=cfg.shop;$('footer').value=cfg.footer;$('endpoint').value=cfg.endpoint;$('saveSettings').onclick=()=>{cfg={shop:$('shop').value.trim()||'ร้านของฉัน',footer:$('footer').value,endpoint:$('endpoint').value.trim()};localStorage.setItem('pos_cfg',JSON.stringify(cfg));$('settingStatus').textContent='บันทึกการตั้งค่าแล้ว';status(cfg.endpoint?'● ตั้งค่า URL Google Sheets แล้ว':'● ยังไม่เชื่อม Google Sheets')};
render();renderSplit();renderCatalog();renderHistory();status(cfg.endpoint?'● ตั้งค่า URL Google Sheets แล้ว':'● ยังไม่เชื่อม Google Sheets');if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
