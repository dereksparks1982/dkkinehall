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
return Object.freeze({sources,states,stateSource,decorate,merge,due});
});