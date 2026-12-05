/* DK Kinehall built-in public TV source definitions, not bundled streams. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.DKLiveSources=api;})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
const prefix="https://iptv-org.github.io/iptv/";
const sources=Object.freeze({
 worldwide:Object.freeze({id:"worldwide",name:"Worldwide IPTV",country:"",url:prefix+"index.m3u"}),
 us:Object.freeze({id:"us",name:"U.S. TV",country:"US",url:prefix+"countries/us.m3u"}),
 free:Object.freeze({id:"free",name:"Free-TV",country:"",url:"https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8"})
});
const states=Object.freeze({AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",DC:"District of Columbia",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming",PR:"Puerto Rico",GU:"Guam",VI:"U.S. Virgin Islands"});
function stateSource(value){const code=String(value||"").toUpperCase();return Object.prototype.hasOwnProperty.call(states,code)?{id:"state",name:states[code],country:"US",region:code,url:prefix+"subdivisions/us-"+code.toLowerCase()+".m3u"}:null;}
function decorate(rows,source){return Array.isArray(rows)?rows.filter(x=>x&&x.kind==="url"&&typeof x.url==="string").slice(0,30000).map(x=>({...x,country:x.country||source.country||"",sourceId:source.id,region:source.region||""})):[];}
function merge(rows){const map=new Map();for(const row of rows||[])if(row&&row.kind==="url"&&typeof row.url==="string"&&row.url)map.set(row.url,row);return [...map.values()];}
function due(last,force=false,now=Date.now()){return Boolean(force)||!Number.isFinite(last)||last<=0||now-last>=12*3600000;}
// Seeded rotation resumes across restarts and catalogue refreshes.
const previewDurationMs=120000;
const rotationKey=row=>row.kind+":"+row.value;
function rotationRank(key,seed){let h=(2166136261^seed)>>>0;for(let i=0;i<key.length;i++){h=Math.imul(h^key.charCodeAt(i),16777619)>>>0;}h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);return (h^(h>>>16))>>>0;}
function pickRotation(rows,state,previous="",random=Math.random){
 const unique=new Map();for(const row of rows||[])if(row?.kind&&row.value)unique.set(rotationKey(row),row);
 if(!unique.size)return null;
 const seedFor=()=>Math.floor(random()*4294967296)>>>0;
 const valid=state&&Number.isInteger(state.seed)&&state.seed>=0&&state.seed<=4294967295&&Number.isInteger(state.rank)&&state.rank>=0&&state.rank<=4294967295&&typeof state.key==="string";
 let seed=valid?state.seed:seedFor();
 const sorted=()=>[...unique].map(([key,row])=>({key,row,rank:rotationRank(key,seed)})).sort((a,b)=>a.rank-b.rank||(a.key<b.key?-1:a.key>b.key?1:0));
 let ordered=sorted(),selected=valid?ordered.find(x=>(x.rank>state.rank||x.rank===state.rank&&x.key>state.key)&&x.key!==previous):ordered.find(x=>x.key!==previous);
 if(!selected){seed=seedFor();ordered=sorted();selected=ordered.find(x=>x.key!==previous)||ordered[0];}
 return {row:selected.row,state:{seed,rank:selected.rank,key:selected.key}};
}
return Object.freeze({sources,states,stateSource,decorate,merge,due,previewDurationMs,rotationKey,pickRotation});
});