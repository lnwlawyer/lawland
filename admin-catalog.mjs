// Pure catalog operations shared by the Admin UI and offline tests. No Firebase reads or writes.
export function filterAdminDocuments(records,status='all',term='',legalStatus='all'){
 const needle=String(term).trim().toLocaleLowerCase('th');
 return records.filter(entry=>{
  if(status!=='all'&&entry.status!==status)return false;
  if(legalStatus!=='all'&&(entry.legalStatus||'active')!==legalStatus)return false;
  const fallback=(String(entry.title||'')+' '+String(entry.category||'')+' '+String(entry.docNumber||'')+' '+(Array.isArray(entry.tags)?entry.tags.join(' '):'')).toLocaleLowerCase('th');
  return String(entry.searchText??fallback).includes(needle);
 });
}
export function paginateAdminDocuments(records,page=0,pageSize=20){
 const pages=Math.max(1,Math.ceil(records.length/pageSize));
 const safePage=Math.max(0,Math.min(Number.isInteger(page)?page:0,pages-1));
 return {page:safePage,pages,items:records.slice(safePage*pageSize,(safePage+1)*pageSize)};
}
