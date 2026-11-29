"use strict";
/* Explicitly opened numbered cinema frames; never catalogue still photos. */
const fs=require("node:fs");
const path=require("node:path");
const FORMAT=/^(.*?)(\d{1,9})(\.(?:dpx|exr|tiff?|dng))$/i;
function sequencePlan(file){
  const match=FORMAT.exec(path.basename(file));
  if(!match||!path.isAbsolute(file))return null;
  const [,prefix,digits,extension]=match;
  const start=Number(digits),width=digits.length,folder=path.dirname(file);
  const names=new Set(fs.readdirSync(folder,{withFileTypes:true})
    .filter(entry=>entry.isFile()).map(entry=>entry.name));
  const max=Math.min(999999999,10**width-1);
  let count=0;
  while(start+count<=max&&names.has(prefix+String(start+count).padStart(width,"0")+extension))count++;
  if(count<2)return null;
  const escape=value=>value.replace(/%/g,"%%");
  return {pattern:path.join(escape(folder),escape(prefix)+"%0"+width+"d"+escape(extension)),start,count,fps:24};
}
function sequenceInput(plan,position=0){
  const frame=Math.min(plan.count-1,Math.max(0,Math.floor(Number(position)*plan.fps+1e-6)||0));
  return {args:["-f","image2","-framerate",String(plan.fps),"-pattern_type","sequence","-start_number",String(plan.start+frame),"-start_number_range","1","-i",plan.pattern],remaining:(plan.count-frame)/plan.fps,position:frame/plan.fps};
}
module.exports={sequencePlan,sequenceInput};
