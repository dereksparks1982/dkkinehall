/* DK Kinehall DVD IFO menu-program browser.
 * Pure, bounded helpers for navigation among authored menu PGCs and programs.
 * These commands select FFmpeg preview coordinates; they do NOT interpret
 * DVD VM highlight packets or activate an authored on-screen DVD button.
 */
(function(root,factory){
 "use strict";
 const navigator=factory();
 if(typeof module==="object"&&module.exports)module.exports=navigator;
 if(root)root.DKDVDMenuNavigation=navigator;
})(typeof window!=="undefined"?window:null,function(){
 "use strict";
 const menuTypes=Object.freeze({
  2:["Title menu","Меню разделов"],3:["Root menu","Главное меню"],
  4:["Subtitle menu","Меню субтитров"],5:["Audio menu","Меню звука"],
  6:["Angle menu","Меню ракурсов"],7:["Chapter menu","Меню глав"]
 });
 const bounded=(n,minimum,maximum)=>Number.isInteger(n)&&n>=minimum&&n<=maximum;
 const normalize=rows=>{
  if(!Array.isArray(rows))return [];
  const seen=new Set(),out=[];
  for(const row of rows.slice(0,512)){
   if(!row||!bounded(row.vts,0,99)||!bounded(row.lu,1,99)||
      !bounded(row.pgc,1,65535)||!bounded(row.programs,1,255))continue;
   const key=[row.vts,row.lu,row.pgc].join(":");
   if(seen.has(key))continue;
   seen.add(key);
   out.push(Object.freeze({
    vts:row.vts,lu:row.lu,pgc:row.pgc,programs:row.programs,
    language:typeof row.language==="string"&&/^[a-z]{2}$/.test(row.language)?row.language:"",
    type:bounded(row.type,2,7)?row.type:0
   }));
  }
  return out;
 };
 const nextIndex=(index,count,delta)=>{
  if(!bounded(count,1,512)||!Number.isInteger(delta)||!delta)return -1;
  const start=bounded(index,0,count-1)?index:(delta>0?-1:0);
  return (start+delta%count+count)%count;
 };
 const nextProgram=(program,count,delta)=>{
  if(!bounded(count,1,255)||!Number.isInteger(delta)||!delta)return 1;
  const start=bounded(program,1,count)?program:1;
  return (start-1+delta%count+count)%count+1;
 };
 const coordinates=(row,pg=1)=>{
  if(!row||!bounded(row.vts,0,99)||!bounded(row.lu,1,99)||
     !bounded(row.pgc,1,65535)||!bounded(row.programs,1,255)||
     !bounded(pg,1,row.programs))return null;
  return Object.freeze({vts:row.vts,lu:row.lu,pgc:row.pgc,pg});
 };
 const caption=(row,ru=false)=>{
  if(!row)return "";
  const title=menuTypes[row.type]?.[ru?1:0]||(ru?"Меню диска":"Disc menu");
  return title+" · "+(row.language?row.language.toUpperCase()+" · ":"")+
    (ru?"Набор ":"Title set ")+row.vts+" / "+row.pgc;
 };
 return Object.freeze({normalize,nextIndex,nextProgram,coordinates,caption});
});
