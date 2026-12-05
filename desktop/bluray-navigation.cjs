"use strict";
/* Blu-ray navigation options for Kinehall's existing FFmpeg/libbluray path.
 * No alternate decoder, menu VM or file access is introduced here.
 */
const MAX_PLAYLIST=99999;
const MAX_CHAPTER=999; // Kinehall's disc chapter UI limits, not libbluray's internal maximum.
const MAX_ANGLE=9;
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;

function validate(playlist,chapter=1,angle=1,authoring=null){
  if(!integer(playlist,-1,MAX_PLAYLIST))throw Error("Invalid Blu-ray playlist");
  if(!integer(chapter,1,MAX_CHAPTER))throw Error("Invalid Blu-ray chapter");
  if(!integer(angle,1,MAX_ANGLE))throw Error("Invalid Blu-ray angle");
  if(authoring&&authoring.playlist===playlist){
    if(integer(authoring.angles,1,MAX_ANGLE)&&angle>authoring.angles)
      throw Error("Selected Blu-ray angle does not exist");
    if(integer(authoring.chapterCount,1,4096)&&chapter>authoring.chapterCount)throw Error("Selected Blu-ray chapter does not exist");
    // MPLS entry marks are not guaranteed to include the opening chapter.
    // Do not guess an exact chapter count; the FFmpeg/libbluray backend
    // verifies the selected chapter while probing the authorized disc.
  }
  return {playlist,chapter,angle};
}

function inputArgs(source){
  const {playlist,chapter,angle}=validate(source.playlist,source.chapter??1,source.angle??1);
  return ["-protocol_whitelist","bluray,file",
    ...(playlist>=0?["-playlist",String(playlist)]:[]),
    // UI angles are one-based; FFmpeg passes the zero-based index to libbluray.
    ...(angle>1?["-angle",String(angle-1)]:[]),
    ...(chapter>1?["-chapter",String(chapter)]:[]),
    "-f","mpegts"];
}

// Only native, complete chapter tables establish the segment's origin.
// Folder MPLS entry marks alone cannot establish the native chapter ordinal.
function segmentTimeline(source,authored){
 if(!source?.bluray||!authored||source.playlist!==authored.playlist)return null;
 const chapter=source.chapter??1,count=authored.chapterCount,times=authored.chapters,duration=authored.duration;
 if(!integer(chapter,1,MAX_CHAPTER)||!integer(count,1,MAX_CHAPTER)||chapter>count||!Number.isFinite(duration)||duration<=0||!Array.isArray(times)||times.length!==count||!times.every((v,i)=>Number.isFinite(v)&&v>=0&&v<duration&&(i===0?v===0:v>times[i-1])))return null;
 const origin=times[chapter-1];
 return {origin,duration:duration-origin,chapters:times.slice(chapter-1).map((time,index)=>({startTime:time-origin,text:"Chapter "+(chapter+index)}))};
}
module.exports={validate,inputArgs,segmentTimeline,MAX_CHAPTER,MAX_ANGLE};
