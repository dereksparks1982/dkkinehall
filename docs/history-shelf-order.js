/* Shared newest-on-left ordering for Continue Watching and Library Up Next.
 * State stores insertion order, not last progress writes. It is safe to
 * recompute when metadata, artwork and playback progress arrive late.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.DKHistoryShelfOrder=api;
})(typeof window!=="undefined"?window:globalThis,function(){
 "use strict";
 const MAX_ENTRIES=2500;
 const finite=n=>Number.isFinite(Number(n))&&Number(n)>=0?Number(n):0;
 const validKey=k=>typeof k==="string"&&k.length>0&&k.length<=500;
 function reconcile(rows,previous,keyOf,stampOf,{promoteChanges=true}={}){
  const input=Array.isArray(rows)?rows:[];
  const previousEntries=Array.isArray(previous?.entries)?previous.entries:[];
  const entries=new Map();
  let sequence=finite(previous?.sequence),changed=false;
  for(const entry of previousEntries.slice(0,MAX_ENTRIES)){
   if(!Array.isArray(entry)||entry.length!==3||!validKey(entry[0]))continue;
   const [key,stamp,rank]=entry;
   if(!finite(rank)||entries.has(key))continue;
   entries.set(key,{stamp:finite(stamp),rank:finite(rank)});
   sequence=Math.max(sequence,finite(rank));
  }
  const unique=new Map();
  for(const row of input){
   const key=String(keyOf(row)||"");
   if(validKey(key)&&!unique.has(key))unique.set(key,row);
  }
  const promote=[];
  for(const [key,row] of unique){
   const stamp=finite(stampOf(row));
   const old=entries.get(key);
   if(!old||promoteChanges&&stamp>old.stamp){
    promote.push({key,stamp});
   }
  }
  // Older new entries go first, newest last, so the newest receives the
  // largest stable rank. Existing entries keep their position on repaint.
  promote.sort((a,b)=>a.stamp-b.stamp||a.key.localeCompare(b.key));
  for(const {key,stamp} of promote){
   entries.set(key,{stamp,rank:++sequence});
   changed=true;
  }
  const ordered=[...unique].sort((a,b)=>{
   const x=entries.get(a[0]),y=entries.get(b[0]);
   return y.rank-x.rank||a[0].localeCompare(b[0]);
  }).map(([_,row])=>row);
  const compact=[...entries].sort((a,b)=>b[1].rank-a[1].rank).slice(0,MAX_ENTRIES)
   .map(([key,{stamp,rank}])=>[key,stamp,rank]);
  return {rows:ordered,state:{version:1,sequence,entries:compact},changed};
 }
 return Object.freeze({reconcile});
});
