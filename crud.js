
/* ---------- CRUD ke database (Supabase) ---------- */
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
var dbMode=false,dbPending=null,dbTemp=null;
var dbAddBtn=document.getElementById("dbAdd"),dbBadge=document.getElementById("dbBadge"),dbForm=document.getElementById("dbForm");
function sppgFromRow(r){return {c:[r.lng,r.lat],id:r.sppg_id,nama:r.nama,kec:r.kecamatan,beban:r.beban_pct,tgl:r.tgl_operasi,added:false};}
async function refreshSppg(){
  var rows=await dbSelect("sppg","select=*&order=sppg_id");
  BASE_SPPG=rows.map(sppgFromRow);
  recomputeAll();renderAll();renderDbList();
}
function setDbMode(on){
  dbMode=on;dbBadge.style.display=on?"block":"none";
  if(on){setAddMode(false);map.closePopup();}
  map.getContainer().style.cursor=(on||addMode)?"crosshair":"";
  map.getContainer().classList.toggle("adding",on||addMode);
}
function closeDbForm(){dbForm.style.display="none";dbPending=null;if(dbTemp){map.removeLayer(dbTemp);dbTemp=null;}}
dbAddBtn.addEventListener("click",function(){setDbMode(!dbMode);if(!dbMode)closeDbForm();});
addBtn.addEventListener("click",function(){if(addMode){setDbMode(false);closeDbForm();}});
map.on("click",function(e){
  if(!dbMode)return;
  var kec=kecAt(e.latlng.lng,e.latlng.lat);
  if(!kec){alert("Titik di luar batas Kabupaten Tulang Bawang. Klik di dalam wilayah.");return;}
  dbPending={editId:null,lng:e.latlng.lng,lat:e.latlng.lat,kec:kec};
  document.getElementById("dbTitle").textContent="SPPG baru";
  document.getElementById("dNama").value="SPPG Baru";
  document.getElementById("dKec").value=kec;
  document.getElementById("dKap").value=3000;
  document.getElementById("dStatus").value="Beroperasi";
  if(dbTemp)map.removeLayer(dbTemp);
  dbTemp=L.circleMarker(e.latlng,{radius:9,color:"#16a34a",weight:2,fillColor:"#bbf7d0",fillOpacity:.8,pane:"paneSppg"}).addTo(map);
  setDbMode(false);dbForm.style.display="block";
});
function startEdit(id){
  var p=BASE_SPPG.find(function(x){return x.id===id;});if(!p)return;
  setDbMode(false);closeDbForm();
  dbPending={editId:id,kec:p.kec};
  document.getElementById("dbTitle").textContent="Ubah "+p.id;
  document.getElementById("dNama").value=p.nama;
  document.getElementById("dKec").value=p.kec;
  document.getElementById("dKap").value=(p.row&&p.row.kapasitas)||3000;
  document.getElementById("dTgl").value=p.tgl;
  var rw=(DATA_SPPG.features.find(function(f){return f.properties.sppg_id===id;})||{properties:{}}).properties;
  document.getElementById("dKap").value=rw.kapasitas||3000;
  document.getElementById("dStatus").value=rw.status||"Beroperasi";
  dbForm.style.display="block";map.panTo([p.c[1],p.c[0]]);
}
document.getElementById("dCancel").addEventListener("click",closeDbForm);
document.getElementById("dSave").addEventListener("click",async function(){
  if(!dbPending)return;
  var tgl=document.getElementById("dTgl").value;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(tgl)){alert("Tanggal operasi tidak valid.");return;}
  var nama=document.getElementById("dNama").value.trim();
  if(!nama){alert("Nama wajib diisi.");return;}
  var body={nama:nama,kapasitas:+document.getElementById("dKap").value||3000,tgl_operasi:tgl,tgl_operasi_status:"INPUT",status:document.getElementById("dStatus").value};
  var btn=this;btn.disabled=true;
  try{
    if(dbPending.editId){await dbUpdate("sppg","sppg_id",dbPending.editId,body);}
    else{body.kecamatan=dbPending.kec;body.lng=dbPending.lng;body.lat=dbPending.lat;await dbInsert("sppg",body);}
    closeDbForm();
    var rows=await dbSelect("sppg","select=*&order=sppg_id");   // sinkronkan DATA_SPPG (atribut kapasitas/status)
    DATA_SPPG.features=rows.map(function(r){return {type:"Feature",geometry:{type:"Point",coordinates:[r.lng,r.lat]},properties:{sppg_id:r.sppg_id,nama:r.nama,kecamatan:r.kecamatan,beban_pct:r.beban_pct,tgl_operasi:r.tgl_operasi,kapasitas:r.kapasitas,status:r.status}};});
    BASE_SPPG=rows.map(sppgFromRow);recomputeAll();renderAll();renderDbList();
  }catch(err){alert("Gagal menyimpan: "+err.message);}
  btn.disabled=false;
});
function renderDbList(){
  var box=document.getElementById("dbList");
  box.innerHTML=BASE_SPPG.map(function(p){
    return "<div class='addedItem'><span style='flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' title='"+esc(p.nama)+"'>"+esc(p.id)+" &middot; "+esc(p.nama)+"</span>"+
      "<span style='white-space:nowrap'><button class='btn-ghost' style='padding:2px 7px;font-size:11px' data-edit='"+esc(p.id)+"'>ubah</button> <button class='btn-x' data-del='"+esc(p.id)+"'>hapus</button></span></div>";}).join("");
  box.querySelectorAll("[data-edit]").forEach(function(b){b.addEventListener("click",function(){startEdit(this.getAttribute("data-edit"));});});
  box.querySelectorAll("[data-del]").forEach(function(b){b.addEventListener("click",async function(){
    var id=this.getAttribute("data-del");
    if(!confirm("Hapus "+id+" dari database? Tindakan ini permanen."))return;
    try{await dbDelete("sppg","sppg_id",id);
      DATA_SPPG.features=DATA_SPPG.features.filter(function(f){return f.properties.sppg_id!==id;});
      BASE_SPPG=BASE_SPPG.filter(function(x){return x.id!==id;});recomputeAll();renderAll();renderDbList();
    }catch(err){alert("Gagal menghapus: "+err.message);}});});
}
