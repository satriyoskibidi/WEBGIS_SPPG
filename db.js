/* db.js - klien REST Supabase (tanpa library tambahan) */
function dbHeaders(extra){
  return Object.assign({apikey:SUPABASE_KEY,"Content-Type":"application/json"},extra||{});
}
async function dbCheck(r){
  if(!r.ok){var t=await r.text();throw new Error("HTTP "+r.status+" - "+t);}
  return r;
}
async function dbSelect(table,query){
  var r=await dbCheck(await fetch(SUPABASE_URL+"/rest/v1/"+table+"?"+(query||"select=*"),{headers:dbHeaders()}));
  return r.json();
}
async function dbInsert(table,row){
  var r=await dbCheck(await fetch(SUPABASE_URL+"/rest/v1/"+table,{method:"POST",headers:dbHeaders({Prefer:"return=representation"}),body:JSON.stringify(row)}));
  return (await r.json())[0];
}
async function dbUpdate(table,col,val,patch){
  var r=await dbCheck(await fetch(SUPABASE_URL+"/rest/v1/"+table+"?"+col+"=eq."+encodeURIComponent(val),{method:"PATCH",headers:dbHeaders({Prefer:"return=representation"}),body:JSON.stringify(patch)}));
  var j=await r.json(); if(!j.length) throw new Error("Tidak ada baris yang berubah (cek policy RLS)");
  return j[0];
}
async function dbDelete(table,col,val){
  var r=await dbCheck(await fetch(SUPABASE_URL+"/rest/v1/"+table+"?"+col+"=eq."+encodeURIComponent(val),{method:"DELETE",headers:dbHeaders({Prefer:"return=representation"})}));
  var j=await r.json(); if(!j.length) throw new Error("Tidak ada baris yang terhapus (cek policy RLS)");
}
function dbPointFC(rows,propsFn){
  return {type:"FeatureCollection",features:rows.map(function(r){
    return {type:"Feature",geometry:{type:"Point",coordinates:[r.lng,r.lat]},properties:propsFn(r)};})};
}
/* muat 3 tabel dari database -> bentuk GeoJSON yang dipakai kode peta */
async function loadAll(){
  if(/XXXX/.test(SUPABASE_URL)||/ISI_KUNCI/.test(SUPABASE_KEY))
    throw new Error("config.js belum diisi (SUPABASE_URL / SUPABASE_KEY).");
  var res=await Promise.all([dbSelect("sppg","select=*&order=sppg_id"),dbSelect("kecamatan","select=adm3_name,geojson&order=adm3_name"),dbSelect("sekolah","select=*&limit=5000")]);
  window.DATA_SPPG=dbPointFC(res[0],function(r){return {sppg_id:r.sppg_id,nama:r.nama,kecamatan:r.kecamatan,beban_pct:r.beban_pct,tgl_operasi:r.tgl_operasi,kapasitas:r.kapasitas,status:r.status};});
  window.DATA_KEC={type:"FeatureCollection",features:res[1].map(function(r){return r.geojson;})};
  window.DATA_SEKOLAH=dbPointFC(res[2],function(r){return {nama:r.nama,kecamatan:r.kecamatan,jenjang:r.jenjang,murid_est:r.murid_est};});
}
