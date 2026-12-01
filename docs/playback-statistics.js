/* DK Kinehall VLC parity: measured playback statistics for existing video element.
 * Renderer-only, no network requests, no media copying, no file or URL logging.
 * Keep "not reported" distinct from a measured zero.
 */
(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.DKPlaybackStatistics=api;
})(typeof window!=="undefined"?window:globalThis,function(){
 "use strict";
 const finite=value=>typeof value==="number"&&Number.isFinite(value)?value:null;
 const nonnegative=value=>{const n=finite(value);return n===null||n<0?null:n;};
 const positive=value=>{const n=finite(value);return n===null||n<=0?null:n;};
 function bufferedPosition(media,at){
  const result={ranges:0,ahead:0,bufferedSeconds:0};
  try{
   const ranges=media?.buffered;
   if(!ranges||typeof ranges.length!=="number")return result;
   result.ranges=Math.min(1000,ranges.length);
   for(let i=0;i<result.ranges;i++){
    const start=nonnegative(ranges.start(i)),end=nonnegative(ranges.end(i));
    if(start===null||end===null||end<start)continue;
    result.bufferedSeconds+=end-start;
    if(start<=at+.1&&end>=at)result.ahead=Math.max(result.ahead,end-at);
   }
  }catch(_){return {ranges:0,ahead:0,bufferedSeconds:0};}
  return result;
 }
 function videoQuality(media){
  let quality=null;
  try{quality=media?.getVideoPlaybackQuality?.()||null;}catch(_){}
  const total=nonnegative(quality?.totalVideoFrames);
  const dropped=nonnegative(quality?.droppedVideoFrames);
  const corrupt=nonnegative(quality?.corruptedVideoFrames);
  const fallbackDecoded=nonnegative(media?.webkitDecodedFrameCount);
  const fallbackDropped=nonnegative(media?.webkitDroppedFrameCount);
  return {
   totalFrames:total??fallbackDecoded,
   droppedFrames:dropped??fallbackDropped,
   corruptFrames:corrupt
  };
 }
 function createTracker(){
  let item=null,last=null,stalls=0,waits=0,lastStallAt=-Infinity,lastWaitAt=-Infinity;
  const switchItem=next=>{
   if(item===next)return;
   item=next;last=null;stalls=0;waits=0;lastStallAt=-Infinity;lastWaitAt=-Infinity;
  };
  function record(next,kind,now=Date.now()){
   switchItem(next);
   if(!next||!Number.isFinite(now))return;
   if(kind==="stalled"&&now-lastStallAt>=750){stalls++;lastStallAt=now;}
   if(kind==="waiting"&&now-lastWaitAt>=750){waits++;lastWaitAt=now;}
  }
  function sample(media,next,extras={},now=Date.now()){
   switchItem(next);
   const position=nonnegative(media?.currentTime)??0;
   const duration=positive(media?.duration);
   const buffering=bufferedPosition(media,position);
   const frames=videoQuality(media);
   const t=Number.isFinite(now)?now:Date.now();
   let decodedFps=null;
   if(last&&frames.totalFrames!==null&&last.totalFrames!==null&&
      frames.totalFrames>=last.totalFrames&&t>last.time&&t-last.time<=10000){
    const fps=(frames.totalFrames-last.totalFrames)*1000/(t-last.time);
    if(Number.isFinite(fps)&&fps>=0&&fps<=480)decodedFps=fps;
   }
   last={time:t,totalFrames:frames.totalFrames};
   const stream=extras?.streamStats&&typeof extras.streamStats==="object"?extras.streamStats:{};
   return {
    position,duration,
    state:extras?.stopped?"Stopped":media?.ended?"Ended":media?.seeking?"Seeking":
      media?.paused?"Paused":media?.readyState<=2?"Buffering":"Playing",
    speed:positive(media?.playbackRate)??1,
    width:nonnegative(media?.videoWidth)??0,
    height:nonnegative(media?.videoHeight)??0,
    readyState:nonnegative(media?.readyState)??0,
    networkState:nonnegative(media?.networkState),
    ...buffering,...frames,decodedFps,
    stalls,waits,
    measuredBps:positive(stream.measuredBps),
    selectedBitrate:positive(stream.selectedBitrate),
    retries:nonnegative(stream.segmentRetries)
   };
  }
  return Object.freeze({record,sample,reset:()=>switchItem(null)});
 }
 return Object.freeze({bufferedPosition,videoQuality,createTracker});
});
