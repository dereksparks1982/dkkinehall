/* DK Kinehall sequential episode continuity, independent of player/queue internals.
   Ten automatic same-series handoffs trigger a viewer confirmation on the
   tenth new episode (the eleventh in a viewing run). Nothing is persisted. */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.DKEpisodeContinuity=api;
})(typeof window!=="undefined"?window:null,function(){
  "use strict";
  const norm=value=>String(value||"").normalize("NFKC").trim().toLocaleLowerCase();
  const index=row=>{
    if(!row||row.kind!=="tv")return null;
    const season=Number(row.season),episode=Number(row.episode),series=norm(row.series);
    if(!series||!Number.isInteger(season)||season<1||!Number.isInteger(episode)||episode<1)return null;
    return {series,season,episode};
  };
  const id=row=>{
    const e=index(row);
    return e?e.series+"|"+e.season+"|"+e.episode:null;
  };
  const sequential=(from,to)=>{
    const a=index(from),b=index(to);
    return !!(a&&b&&a.series===b.series&&
      (b.season>a.season||b.season===a.season&&b.episode>a.episode));
  };
  function create(limit=10){
    if(!Number.isInteger(limit)||limit<1)throw new RangeError("Invalid continuity limit");
    let series=null,last=null,automatic=0;
    const reset=()=>{series=null;last=null;automatic=0;};
    return {
      reset,
      get count(){return automatic;},
      acceptAutomatic(from,to){
        if(!sequential(from,to)){reset();return {sequential:false,count:0,checkin:false};}
        const next=index(to);
        if(series!==next.series||(last!==null&&last!==id(from)))automatic=0;
        series=next.series;
        last=id(to);
        automatic++;
        return {sequential:true,count:automatic,checkin:automatic===limit};
      }
    };
  }
  return Object.freeze({index,id,sequential,create});
});
