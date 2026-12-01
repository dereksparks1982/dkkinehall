/* DK Kinehall Discover: pure, offline-safe ownership and provider preferences.
 * No network calls, accounts, or external title matching uploads.
 */
(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 else root.DKDiscoverIdentity=api;
})(typeof window!=="undefined"?window:globalThis,function(){
 "use strict";
 const normalize=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .toLowerCase().replace(/&/g," and ").replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
 const yearOf=value=>{
  const candidate=String(value??"").match(/(?:18|19|20)\d{2}/);
  return candidate?Number(candidate[0]):null;
 };
 const imdbOf=value=>{
  const id=String(value||"").trim().toLowerCase();
  return /^tt\d{6,11}$/.test(id)?id:null;
 };
 function ownedIndex(rows,kind){
  const wanted=kind==="series"?"tv":"movie",titles=new Map(),ids=new Set();
  for(const row of Array.isArray(rows)?rows:[]){
   if(!row||row.kind!==wanted)continue;
   // A TV season or episode is sufficient to mark the whole show owned.
   const name=normalize(wanted==="tv"?(row.series||row.title):row.title);
   if(name){
    if(!titles.has(name))titles.set(name,new Set());
    const year=yearOf(wanted==="tv"?(row.seriesYear||row.seriesMetadata?.year||row.firstAirYear):row.year);
    titles.get(name).add(year);
   }
   const providers=row.jellyfinIdentity?.providerIds||{};
   for(const id of [providers.Imdb,providers.IMDb,row.movieDetails?.imdbId,row.imdbId,row.seriesImdbId]){
    const accepted=imdbOf(id);if(accepted)ids.add(accepted);
   }
  }
  return {kind,titles,ids};
 }
 function isOwned(item,index){
  if(!item||!index)return false;
  const id=imdbOf(item.id||item.imdb_id||item.imdbId);
  if(id&&index.ids.has(id))return true;
  const title=normalize(item.name||item.title),years=index.titles.get(title);
  if(!years)return false;
  if(index.kind==="series")return true;
  const year=yearOf(item.releaseInfo||item.year||item.release_date);
  if(year===null||years.has(null))return true;
  // Distinct films with the same title and different known release years
  // remain eligible, including remakes.
  return years.has(year);
 }
 function candidates(rows,index){
  return (Array.isArray(rows)?rows:[]).filter(row=>row&&typeof row.name==="string"&&
   row.name.trim()&&imdbOf(row.id)&&!isOwned(row,index));
 }
 function prioritizeServices(rows,selected){
  const preferred=new Set(Array.isArray(selected)?selected:[]);
  return [...rows].sort((a,b)=>Number(preferred.has(b[0]))-Number(preferred.has(a[0])));
 }
 return Object.freeze({normalize,yearOf,imdbOf,ownedIndex,isOwned,candidates,prioritizeServices});
});
