/* Local preference scoring for outside Discover suggestions. No account,
 * recommendation tracking or changes to the user's media/library files. */
(function(root,factory){
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(root)root.DKDiscoverTaste=api;
})(typeof window!=="undefined"?window:null,function(){
 "use strict";
 const genres=["Action","Adventure","Animation","Biography","Comedy","Crime","Documentary","Drama","Family","Fantasy","History","Horror","Music","Mystery","Romance","Sci-Fi","Sport","Thriller","War","Western"];
 const defaults=()=>({period:"80s-early90s",genres:[],movies:4});
 const periods={"any":null,"70s":[1970,1979],"80s":[1980,1989],"early90s":[1990,1994],"80s-early90s":[1980,1994],"90s":[1990,1999],"2000s":[2000,2009],"2010s":[2010,2019],"recent":[2020,2099]};
 function normalize(value){
  const v=value&&typeof value==="object"?value:{},genre=Array.isArray(v.genres)?v.genres:[];
  return {period:Object.prototype.hasOwnProperty.call(periods,v.period)?v.period:"80s-early90s",
   genres:[...new Set(genre.filter(x=>genres.includes(x)))].slice(0,8),
   movies:[1,2,3,4,5,6].includes(Number(v.movies))?Number(v.movies):4};
 }
 function year(row){
  const match=String(row?.releaseInfo||row?.year||row?.release_date||"").match(/(?:18|19|20)\d{2}/);
  return match?Number(match[0]):0;
 }
 const genreMatch=(row,p)=>!p.genres.length||p.genres.some(x=>(row.genres||[]).some(g=>String(g).toLowerCase()===x.toLowerCase()));
 function choose(rows,prefs,seen=new Set(),random=Math.random){
  const p=normalize(prefs),range=periods[p.period],safe=(Array.isArray(rows)?rows:[]).filter(r=>r&&typeof r.name==="string"&&r.id);
  if(!safe.length)return null;
  let options=safe.filter(r=>!seen.has(r.id));if(!options.length)options=safe;
  if(range){
   const era=options.filter(r=>{const y=year(r);return y>=range[0]&&y<=range[1];});
   if(era.length)options=era;
   else if(range[1]<2000){
    // Never substitute a modern film for an explicitly chosen vintage era.
    options=options.filter(r=>{const y=year(r);return y>=1900&&y<2000;});
    if(!options.length)return null;
   }
  }else{
   // Even "Any year" mostly serves classics by default (97% when available).
   // Explicit 2000s / 2010s / recent period choices retain their own ranges.
   const classics=options.filter(r=>{const y=year(r);return y>=1900&&y<2000;});
   if(classics.length&&(Number(random())||0)<.97)options=classics;
  }
  const genresPreferred=options.filter(r=>genreMatch(r,p));
  if(p.genres.length&&genresPreferred.length)options=genresPreferred;
  // Prefer exact preference match strongly, but maintain variation among matches.
  let pool=options.slice(0,160);
  // "80s and early 90s" means more 80s, not an equal split. When both
  // periods have matches, favor the 1980s three quarters of the time.
  if(p.period==="80s-early90s"){
   const eighties=pool.filter(r=>year(r)>=1980&&year(r)<=1989);
   const earlyNineties=pool.filter(r=>year(r)>=1990&&year(r)<=1994);
   if(eighties.length&&earlyNineties.length)pool=(Number(random())||0)<.75?eighties:earlyNineties;
  }
  return pool[Math.min(pool.length-1,Math.floor(Math.max(0,Math.min(.999999,Number(random())||0))*pool.length))];
 }
 return {defaults,normalize,periods,genres,year,choose};
});
