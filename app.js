const $=id=>document.getElementById(id);
const DEFAULT_ENDPOINT='https://script.google.com/macros/s/AKfycbw-yWMnxmwbJr7ZGFdiRuRD8H0WH_mbbup9UJYlKxM8NhSqqK3uGgxYUKPEC5F1Gj9Jeg/exec';
let cart=[],splitItems=[],lastReceipt=null,activeCategory='ทั้งหมด',modalTarget=null;
let sales=JSON.parse(localStorage.getItem('pos_sales')||'[]');
let catalog=JSON.parse(localStorage.getItem('pos_catalog')||'[]');
let cfg=(()=>{const d={shop:'ร้านของฉัน',footer:'ขอบคุณที่ใช้บริการ',endpoint:DEFAULT_ENDPOINT};try{return {...d,...JSON.parse(localStorage.getItem('pos_cfg')||'{}')}}catch(e){return d}})();
const money=n=>'฿'+Number(n||0).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const saveSales=()=>localStorage.setItem('pos_sales',JSON.stringify(sales));
let syncBusy=false,lastSyncAt=null;
const saveCatalogLocal=()=>localStorage.setItem('pos_catalog',JSON.stringify(catalog));
function status(t){$('sync').textContent=t}
function subtotal(){return cart.reduce((s,x)=>s+x.price*x.qty,0)}
function total(){return Math.max(0,subtotal()-Number($('discount').value||0))}
async function postPayload(payload){
 if(!cfg.endpoint)return false;
 try{
  await fetch(cfg.endpoint,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload)});
  return true;
 }catch(e){return false}
}
async function sendSheet(s){const ok=await postPayload({action:'saveSale',sale:s});return ok}
function jsonpSync(){
 return new Promise((resolve,reject)=>{
  const cb='__posSync_'+Date.now()+'_'+Math.floor(Math.random()*100000);
  const script=document.createElement('script');
  const timer=setTimeout(()=>{cleanup();reject(new Error('หมดเวลารอข้อมูลจาก Google Sheets'))},20000);
  function cleanup(){clearTimeout(timer);script.remove();try{delete window[cb]}catch(e){window[cb]=undefined}}
  window[cb]=(data)=>{cleanup();if(data&&data.ok)resolve(data);else reject(new Error(data?.error||'อ่านข้อมูลจากชีตไม่สำเร็จ'))};
  script.onerror=()=>{cleanup();reject(new Error('เชื่อมต่อ Google Sheets ไม่ได้'))};
  script.src=cfg.endpoint+(cfg.endpoint.includes('?')?'&':'?')+'action=sync&callback='+cb+'&_='+Date.now();
  document.head.appendChild(script);
 });
}
async function saveCatalogCloud(item){return postPayload({action:'saveCatalog',item})}
async function sendCatalogAll(){for(const item of catalog)await saveCatalogCloud(item)}
function saveCatalog(){saveCatalogLocal();renderCatalog();sendCatalogAll()}
function mergeById(local,remote){
 const map=new Map();
 [...remote,...local].forEach(x=>{
  if(!x||!x.id)return;
  const prev=map.get(String(x.id));
  const ta=Date.parse(x.updatedAt||x.date||0)||0,tb=Date.parse(prev?.updatedAt||prev?.date||0)||0;
  if(!prev||ta>=tb)map.set(String(x.id),x);
 });
 return [...map.values()];
}
async function syncAll(showMessage=true){
 if(syncBusy)return;
 if(!cfg.endpoint){if(showMessage)status('● ยังไม่ได้ตั้งค่า Google Sheets');return}
 syncBusy=true;if(showMessage)status('● กำลังซิงก์ข้อมูลกับ Google Sheets…');
 try{
  const remote=await jsonpSync();
  const deleted=new Set(remote.deletedCatalogIds||[]);
  catalog=catalog.filter(x=>!deleted.has(String(x.id)));
  const remoteCatalog=(remote.catalog||[]).filter(x=>!deleted.has(String(x.id)));
  const mergedCatalog=mergeById(catalog,remoteCatalog);
  catalog=mergedCatalog;saveCatalogLocal();renderCatalog();
  // Push local catalog records that are newer or missing on the server.
  const remoteMap=new Map(remoteCatalog.map(x=>[String(x.id),x]));
  for(const item of catalog){
   const cloud=remoteMap.get(String(item.id));
   if(!cloud||(Date.parse(item.updatedAt||0)||0)>(Date.parse(cloud.updatedAt||0)||0)){
    await saveCatalogCloud(item);
   }
  }
  // Merge cloud sales/split receipts with this device and upload local-only records.
  const cloudSales=remote.sales||[];
  const cloudIds=new Set(cloudSales.map(x=>String(x.id)));
  for(const item of sales){if(!cloudIds.has(String(item.id)))await sendSheet(item)}
  sales=mergeById(sales,cloudSales).sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
  saveSales();renderHistory();
  lastSyncAt=new Date();
  if(showMessage)status('● ซิงก์แล้ว · '+catalog.length+' รายการ · '+sales.length+' เอกสาร');
  return true;
 }catch(e){
  if(showMessage)status('● ซิงก์ไม่สำเร็จ: '+e.message);
  return false;
 }finally{syncBusy=false}
}
function render(){
 $('items').innerHTML=cart.length?cart.map((x,i)=>`<div class="cart-item"><div class="cart-item-main"><b>${esc(x.name)}</b><small>${money(x.price)} × ${x.qty}${x.details?' · '+esc(x.details):''}</small></div><strong>${money(x.price*x.qty)}</strong><div class="row-actions"><button data-edit-cart="${i}" aria-label="แก้ไข">แก้ไข</button><button class="danger" data-del-cart="${i}" aria-label="ลบ">×</button></div></div>`).join(''):'<p class="muted empty">ยังไม่ได้เลือกรายการ</p>';
 $('cartCount').textContent=cart.length+' รายการ';
 $('subtotal').textContent=money(subtotal());$('discountView').textContent=money($('discount').value);$('total').textContent=money(total());$('change').textContent=money(Math.max(0,Number($('paid').value||0)-total()));
 $('items').querySelectorAll('[data-del-cart]').forEach(b=>b.onclick=()=>{cart.splice(+b.dataset.delCart,1);render()});
 $('items').querySelectorAll('[data-edit-cart]').forEach(b=>b.onclick=()=>openEdit('cart',+b.dataset.editCart));
 renderSplitSources();
}
function renderCatalog(){
 const q=($('productSearch')?.value||'').trim().toLowerCase();
 const cats=['ทั้งหมด',...new Set(catalog.map(x=>x.category||'ทั่วไป'))];
 if(!cats.includes(activeCategory))activeCategory='ทั้งหมด';
 $('categoryFilters').innerHTML=cats.map(c=>`<button class="category-chip ${activeCategory===c?'active':''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
 $('categoryFilters').querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{activeCategory=b.dataset.cat;renderCatalog()});
 const filtered=catalog.filter(x=>(activeCategory==='ทั้งหมด'||(x.category||'ทั่วไป')===activeCategory)&&(!q||x.name.toLowerCase().includes(q)||(x.description||'').toLowerCase().includes(q)));
 $('catalogList').innerHTML=filtered.length?filtered.map(x=>{const i=catalog.indexOf(x);return `<article class="product-card"><button class="product-select" data-product="${i}">${x.image?`<img src="${x.image}" alt="">`:`<span class="product-placeholder">＋</span>`}<b>${esc(x.name)}</b><small>${esc(x.category||'ทั่วไป')}</small></button><div class="product-actions"><button data-use-sale="${i}">เลือกขาย</button><button data-edit-product="${i}">แก้ไข</button><button class="danger" data-delete-product="${i}">ลบ</button></div></article>`}).join(''):'<div class="empty-state">ยังไม่มีรายการที่ตรงกัน<br>กด “เพิ่มรายการใหม่” เพื่อสร้างคลังสินค้า</div>';
 $('catalogList').querySelectorAll('[data-product],[data-use-sale]').forEach(b=>b.onclick=()=>openCatalogEntry(Number(b.dataset.product),'sale'));
 $('catalogList').querySelectorAll('[data-edit-product]').forEach(b=>b.onclick=()=>editCatalog(Number(b.dataset.editProduct)));
 $('catalogList').querySelectorAll('[data-delete-product]').forEach(b=>b.onclick=async()=>{const item=catalog[Number(b.dataset.deleteProduct)];if(!item)return;if(!confirm('ลบรายการ '+item.name+' จากคลังทุกอุปกรณ์หรือไม่?'))return;catalog.splice(Number(b.dataset.deleteProduct),1);saveCatalogLocal();renderCatalog();await postPayload({action:'deleteCatalog',id:item.id});});
 renderSplitCatalog();
}
function renderSplitCatalog(){
 const el=$('splitCatalogList');if(!el)return;
 el.innerHTML=catalog.length?catalog.map((x,i)=>`<button class="split-product" data-split-product="${i}">${x.image?`<img src="${x.image}" alt="">`:'<span class="mini-placeholder">＋</span>'}<span>${esc(x.name)}</span></button>`).join(''):'<p class="muted">ยังไม่มีรายการในคลัง</p>';
 el.querySelectorAll('[data-split-product]').forEach(b=>b.onclick=()=>openCatalogEntry(Number(b.dataset.splitProduct),'split'));
}
function renderSplitSources(){
 const el=$('saleItemsForSplit');if(!el)return;
 el.innerHTML=cart.length?cart.map((x,i)=>`<label class="split-pick-row"><input type="checkbox" class="sale-split-check" value="${i}"><span>${esc(x.name)} <small>× ${x.qty} · ${money(x.price*x.qty)}</small></span></label>`).join(''):'<p class="muted">ยังไม่มีสินค้าในตะกร้าขาย</p>';
}
function renderSplit(){
 $('splitItems').innerHTML=splitItems.length?splitItems.map((x,i)=>`<div class="split-item-row"><div><b>${esc(x.name)}</b><small>${money(x.price)} × ${x.qty}${x.details?' · '+esc(x.details):''}</small></div><strong>${money(x.price*x.qty)}</strong><div class="row-actions"><button data-edit-split="${i}">แก้ไข</button><button class="danger" data-del-split="${i}">×</button></div></div>`).join(''):'<p class="muted">ยังไม่มีรายการ</p>';
 $('splitItems').querySelectorAll('[data-edit-split]').forEach(b=>b.onclick=()=>openEdit('split',+b.dataset.editSplit));
 $('splitItems').querySelectorAll('[data-del-split]').forEach(b=>b.onclick=()=>{splitItems.splice(+b.dataset.delSplit,1);renderSplit()});
 $('splitSubtotal').textContent=money(splitItems.reduce((a,x)=>a+x.price*x.qty,0));
}
function openCatalogEntry(index,destination){
 const item=catalog[index];if(!item)return;
 modalTarget={kind:destination,item};
 $('modalTitle').textContent=destination==='sale'?'ใส่ราคาเพื่อเพิ่มลงรายการขาย':'ใส่ราคาเพื่อเพิ่มลงรายการหารเงิน';
 $('modalItemName').textContent=item.name;$('modalPrice').value='';$('modalQty').value='1';$('modalDetails').value=item.description||'';
 $('itemModal').hidden=false;$('modalPrice').focus();
}
function openEdit(kind,index){
 const item=kind==='cart'?cart[index]:splitItems[index];if(!item)return;
 modalTarget={kind,index};
 $('modalTitle').textContent='แก้ไขรายการ';
 $('modalItemName').textContent=item.name;$('modalPrice').value=item.price;$('modalQty').value=item.qty;$('modalDetails').value=item.details||'';
 $('itemModal').hidden=false;
}
function closeModal(){modalTarget=null;$('itemModal').hidden=true}
$('closeItemModal').onclick=closeModal;$('cancelItemModal').onclick=closeModal;
$('confirmItemModal').onclick=()=>{
 if(!modalTarget)return;
 const price=Number($('modalPrice').value),qty=Number($('modalQty').value);
 if($('modalPrice').value===''||!Number.isFinite(price)||price<0){alert('กรุณาใส่ราคาให้ถูกต้อง');return}
 if(!Number.isInteger(qty)||qty<1){alert('จำนวนต้องเป็นเลขตั้งแต่ 1 ขึ้นไป');return}
 const details=$('modalDetails').value.trim();
 if(modalTarget.kind==='sale'||modalTarget.kind==='split'){
  const entry={name:modalTarget.item.name,price,qty,details};
  if(modalTarget.kind==='sale'){cart.push(entry);render()}else{splitItems.push(entry);renderSplit()}
 }else{
  const target=modalTarget.kind==='cart'?cart:splitItems;
  target[modalTarget.index]={...target[modalTarget.index],price,qty,details};
  if(modalTarget.kind==='cart')render();else renderSplit();
 }
 closeModal();
};
function editCatalog(i){
 const item=catalog[i];if(!item)return;
 const name=prompt('ชื่อรายการ',item.name);if(name===null)return;
 const category=prompt('หมวดหมู่',item.category||'ทั่วไป');if(category===null)return;
 const description=prompt('รายละเอียด',item.description||'');if(description===null)return;
 if(!name.trim()){alert('ชื่อรายการห้ามว่าง');return}
 catalog[i]={...item,name:name.trim(),category:category.trim()||'ทั่วไป',description:description.trim(),updatedAt:new Date().toISOString()};
 saveCatalog();
}
function resizeImage(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=reject;
  reader.onload=()=>{const img=new Image();img.onload=()=>{const max=480,scale=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.72))};img.onerror=reject;img.src=reader.result};
  reader.readAsDataURL(file);
 });
}
$('toggleCatalogForm').onclick=()=>{$('catalogCreate').hidden=!$('catalogCreate').hidden};
$('saveCatalogItem').onclick=async()=>{
 const name=$('catalogName').value.trim();if(!name){alert('กรุณาใส่ชื่อรายการ');return}
 let image='';const file=$('catalogImage').files[0];if(file){try{image=await resizeImage(file)}catch(e){alert('อ่านรูปภาพไม่สำเร็จ');return}}
 catalog.push({id:'ITM-'+Date.now(),name,category:$('catalogCategory').value.trim()||'ทั่วไป',description:$('catalogDesc').value.trim(),image,updatedAt:new Date().toISOString()});
 $('catalogName').value='';$('catalogCategory').value='';$('catalogDesc').value='';$('catalogImage').value='';
 saveCatalog();$('catalogCreate').hidden=true;
};
$('productSearch').addEventListener('input',renderCatalog);
$('add').onclick=()=>{const name=$('pname').value.trim(),price=Number($('price').value),qty=Math.max(1,Math.floor(Number($('qty').value)||1));if(!name||$('price').value===''||!Number.isFinite(price)||price<0){alert('กรุณากรอกชื่อและราคา');return}cart.push({name,price,qty,details:''});$('pname').value='';$('price').value='';$('qty').value=1;render()};
['discount','paid'].forEach(id=>$(id).addEventListener('input',render));
$('clear').onclick=()=>{cart=[];$('discount').value=0;$('paid').value='';render()};
$('checkout').onclick=async()=>{
 if(!cart.length){alert('กรุณาเลือกรายการก่อน');return}
 const t=total(),paid=Number($('paid').value||0);
 if(paid<t&&!confirm('ยอดรับเงินน้อยกว่ายอดสุทธิ ต้องการบันทึกหรือไม่?'))return;
 const s={id:'POS-'+Date.now().toString().slice(-8),date:new Date().toISOString(),shop:cfg.shop,type:'sale',items:cart.map(x=>({...x})),subtotal:subtotal(),discount:Number($('discount').value||0),extra:0,total:t,paid,change:Math.max(0,paid-t),note:$('note').value};
 sales.unshift(s);saveSales();lastReceipt=s;renderReceipt();
 const sent=await sendSheet(s);status(sent?'● ส่งคำขอบันทึกการขายแล้ว · ตรวจแท็บรายการขาย':'● บันทึกในเครื่องแล้ว · ส่งชีตไม่สำเร็จ');
 cart=[];$('discount').value=0;$('paid').value='';$('note').value='';render();showPage('receipt');
};
function showPage(id){
 document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.page===id));
 document.querySelectorAll('.page').forEach(x=>x.classList.toggle('show',x.id===id));
 if(id==='receipt')renderReceipt();if(id==='split'){renderSplitSources();renderSplitCatalog();renderSplit()}
}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>showPage(b.dataset.page));
$('selectAllSale').onclick=()=>document.querySelectorAll('.sale-split-check').forEach(c=>c.checked=true);
$('addSelectedSale').onclick=()=>{const chosen=[...document.querySelectorAll('.sale-split-check:checked')].map(c=>cart[Number(c.value)]).filter(Boolean);if(!chosen.length){alert('กรุณาเลือกรายการก่อน');return}splitItems.push(...chosen.map(x=>({...x})));renderSplit()};
$('addSplitItem').onclick=()=>{const name=$('splitName').value.trim(),price=Number($('splitPrice').value),qty=Math.max(1,Math.floor(Number($('splitQty').value)||1));if(!name||$('splitPrice').value===''||!Number.isFinite(price)||price<0){alert('กรุณากรอกชื่อและราคา');return}splitItems.push({name,price,qty,details:''});$('splitName').value='';$('splitPrice').value='';$('splitQty').value=1;renderSplit()};
$('clearSplit').onclick=()=>{splitItems=[];$('extra').value=0;$('splitResult').textContent='เพิ่มรายการและระบุจำนวนคน';renderSplit()};
function getSplitCalculation(){
 const amount=splitItems.reduce((a,x)=>a+x.price*x.qty,0),n=Math.floor(Number($('people').value)),extra=Number($('extra').value||0);
 if(!splitItems.length)throw Error('กรุณาเพิ่มรายการก่อน');if(!Number.isInteger(n)||n<1||!Number.isFinite(extra)||extra<0)throw Error('กรุณาระบุจำนวนคนและค่าบริการให้ถูกต้อง');
 const total=amount+extra,cents=Math.round(total*100),base=Math.floor(cents/n),rem=cents-base*n,shares=Array.from({length:n},(_,i)=>(base+(i<rem?1:0))/100);
 return {amount,n,extra,total,shares};
}
function showSplitCalculation(){try{const c=getSplitCalculation();$('splitResult').innerHTML=`ยอดรายการ ${money(c.amount)}<br>ค่าบริการ ${money(c.extra)}<br><b>ยอดรวม ${money(c.total)}</b><br><strong>คนละ ${money(c.shares[0])}</strong><small> · ${c.n} คน</small>`;return c}catch(e){$('splitResult').textContent=e.message;return null}}
$('calcSplit').onclick=showSplitCalculation;
$('makeSplitReceipt').onclick=async()=>{
 const c=showSplitCalculation();if(!c)return;
 const s={id:'SPLIT-'+Date.now().toString().slice(-8),date:new Date().toISOString(),shop:cfg.shop,type:'split',items:splitItems.map(x=>({...x})),subtotal:c.amount,discount:0,extra:c.extra,total:c.total,people:c.n,shares:c.shares,paid:c.total,change:0,note:'หารเงิน '+c.n+' คน'};
 sales.unshift(s);saveSales();lastReceipt=s;renderReceipt();const sent=await sendSheet(s);
 status(sent?'● ส่งคำขอบันทึกการหารเงินแล้ว · ตรวจแท็บหารเงิน':'● บันทึกในเครื่องแล้ว · ส่งชีตไม่สำเร็จ');showPage('receipt');
};
function receiptHTML(s){
 const isSplit=s.type==='split';
 const rows=s.items.map(x=>`<div class="rline"><span>${esc(x.name)} × ${x.qty}${x.details?`<small>${esc(x.details)}</small>`:''}</span><b>${money(x.price*x.qty)}</b></div>`).join('');
 const shares=isSplit?`<hr><b>แบ่งชำระ ${s.people} คน</b>${s.shares.map((v,i)=>`<div class="rline"><span>คนที่ ${i+1}</span><b>${money(v)}</b></div>`).join('')}`:'';
 return `<div class="receipt"><h2>${esc(s.shop||cfg.shop)}</h2><p class="receipt-sub">${isSplit?'ใบสรุปหารเงิน':'ใบเสร็จรับเงิน'}<br>${esc(s.id)}<br>${new Date(s.date).toLocaleString('th-TH')}</p><hr>${rows}<hr><div class="rline"><span>รวมรายการ</span><b>${money(s.subtotal)}</b></div>${isSplit?`<div class="rline"><span>ค่าบริการ/ทิป</span><b>${money(s.extra)}</b></div>`:`<div class="rline"><span>ส่วนลด</span><b>${money(s.discount)}</b></div>`}<div class="rline rgrand"><span>ยอดสุทธิ</span><b>${money(s.total)}</b></div>${isSplit?shares:`<div class="rline"><span>รับเงิน</span><b>${money(s.paid)}</b></div><div class="rline"><span>เงินทอน</span><b>${money(s.change)}</b></div>`}<p class="receipt-sub">${esc(cfg.footer)}</p></div>`;
}
function renderReceipt(){$('receiptContent').innerHTML=lastReceipt?receiptHTML(lastReceipt):'<p class="muted">ยังไม่มีใบเสร็จ</p>';renderHistory()}
function renderHistory(){$('history').innerHTML=sales.slice(0,40).map((s,i)=>`<div class="historyrow"><span><b>${s.type==='split'?'หารเงิน':'ขายสินค้า'}</b> · ${esc(s.id)}<small>${new Date(s.date).toLocaleString('th-TH')}</small></span><span><b>${money(s.total)}</b><button data-open-history="${i}">ดู</button></span></div>`).join('')||'<p class="muted">ยังไม่มีประวัติ</p>';$('history').querySelectorAll('[data-open-history]').forEach(b=>b.onclick=()=>{lastReceipt=sales[+b.dataset.openHistory];renderReceipt()})}
async function receiptImageBlob(s){
 const width=720,pad=48,rows=[];
 rows.push({text:s.shop||cfg.shop,size:34,bold:true,align:'center',gap:12},{text:s.type==='split'?'ใบสรุปหารเงิน':'ใบเสร็จรับเงิน',size:25,bold:true,align:'center'},{text:s.id,size:20,align:'center'},{text:new Date(s.date).toLocaleString('th-TH'),size:18,align:'center',gap:18},{rule:true,gap:10});
 s.items.forEach(x=>{rows.push({left:`${x.name} × ${x.qty}`,right:money(x.price*x.qty),size:21});if(x.details)rows.push({text:x.details,size:16})});
 rows.push({rule:true,gap:8},{left:'รวมรายการ',right:money(s.subtotal),size:20});
 if(s.type==='split'){rows.push({left:'ค่าบริการ/ทิป',right:money(s.extra),size:20},{left:'ยอดสุทธิ',right:money(s.total),size:27,bold:true,gap:8},{text:`แบ่ง ${s.people} คน`,size:22,bold:true,gap:12});s.shares.forEach((v,i)=>rows.push({left:`คนที่ ${i+1}`,right:money(v),size:20}))}
 else rows.push({left:'ส่วนลด',right:money(s.discount),size:20},{left:'ยอดสุทธิ',right:money(s.total),size:27,bold:true,gap:8},{left:'รับเงิน',right:money(s.paid),size:20},{left:'เงินทอน',right:money(s.change),size:20});
 rows.push({text:cfg.footer||'ขอบคุณที่ใช้บริการ',size:21,bold:true,align:'center',gap:18});
 const height=pad*2+rows.reduce((h,r)=>h+(r.rule?18:(r.size||20)+28)+(r.gap||0),0),canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);let y=pad;
 for(const r of rows){if(r.gap)y+=r.gap;if(r.rule){ctx.strokeStyle='#cbd5e1';ctx.setLineDash([7,6]);ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(width-pad,y);ctx.stroke();ctx.setLineDash([]);y+=18;continue}ctx.fillStyle='#172033';ctx.font=`${r.bold?'700':'400'} ${r.size||20}px system-ui,sans-serif`;if(r.left!==undefined){ctx.textAlign='left';ctx.fillText(r.left,pad,y+(r.size||20));ctx.textAlign='right';ctx.fillText(r.right,width-pad,y+(r.size||20))}else{ctx.textAlign=r.align||'left';ctx.fillText(r.text,r.align==='center'?width/2:pad,y+(r.size||20))}y+=(r.size||20)+28}
 return new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(Error('สร้างรูปไม่สำเร็จ')),'image/png'));
}
async function downloadReceipt(){if(!lastReceipt){alert('ยังไม่มีใบเสร็จ');return}try{const blob=await receiptImageBlob(lastReceipt),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`POS-${lastReceipt.id}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}catch(e){alert(e.message)}}
$('downloadReceipt').onclick=downloadReceipt;
$('share').onclick=async()=>{if(!lastReceipt)return;try{const blob=await receiptImageBlob(lastReceipt),file=new File([blob],`POS-${lastReceipt.id}.png`,{type:'image/png'});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'ใบเสร็จ POS'});else downloadReceipt()}catch(e){downloadReceipt()}};
$('shop').value=cfg.shop;$('footer').value=cfg.footer;$('endpoint').value=cfg.endpoint;
$('saveSettings').onclick=()=>{cfg={shop:$('shop').value.trim()||'ร้านของฉัน',footer:$('footer').value,endpoint:$('endpoint').value.trim()};localStorage.setItem('pos_cfg',JSON.stringify(cfg));$('settingStatus').textContent='บันทึกการตั้งค่าแล้ว';syncAll(true)};
$('syncNow').onclick=()=>syncAll(true);
render();renderCatalog();renderSplit();renderHistory();status(cfg.endpoint?'● เชื่อม Google Sheets · ตรวจข้อมูลอัตโนมัติ':'● ยังไม่เชื่อม Google Sheets');if(cfg.endpoint)setTimeout(()=>syncAll(true),700);
// Google Sheets ไม่สามารถ push การเปลี่ยนแปลงไปยังเบราว์เซอร์ได้เอง
// จึงตรวจข้อมูลจากฐานกลางอัตโนมัติทุก 3 วินาทีขณะเปิดแอปอยู่
if(cfg.endpoint)setInterval(()=>{if(document.visibilityState==='visible')syncAll(false)},3000);
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
