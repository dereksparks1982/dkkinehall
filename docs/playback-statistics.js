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
  let item=null,epoch=null,last=null,stalls=0,waits=0,lastStallAt=-Infinity,lastWaitAt=-Infinity,observed=0,playing=0,bufferingTime=0,pausedTime=0,frameDelta=0,dropDelta=0,frameTime=0,peakBps=null;
  const switchItem=next=>{
   const nextEpoch=next?.playbackEpoch??null;
   if(item===next&&epoch===nextEpoch)return;
   item=next;epoch=nextEpoch;last=null;stalls=0;waits=0;lastStallAt=-Infinity;lastWaitAt=-Infinity;
   observed=playing=bufferingTime=pausedTime=frameDelta=dropDelta=frameTime=0;peakBps=null;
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
   const state=extras?.stopped?"Stopped":media?.ended?"Ended":media?.seeking?"Seeking":media?.paused?"Paused":media?.readyState<=2?"Buffering":"Playing";
   const interval=last?(t-last.time)/1000:0;
   const continuous=interval>0&&interval<=3;
   if(continuous&&last.state===state){observed+=interval;if(state==="Playing")playing+=interval;else if(state==="Buffering")bufferingTime+=interval;else if(state==="Paused")pausedTime+=interval;}
   if(last&&frames.totalFrames!==null&&last.totalFrames!==null&&
      frames.totalFrames>=last.totalFrames&&t>last.time&&t-last.time<=10000){
    const fps=(frames.totalFrames-last.totalFrames)*1000/(t-last.time);
    if(Number.isFinite(fps)&&fps>=0&&fps<=480)decodedFps=fps;
   }
   if(continuous&&state==="Playing"&&last.state==="Playing"&&decodedFps!==null){frameTime+=interval;frameDelta+=frames.totalFrames-last.totalFrames;}
   if(continuous&&last.totalFrames!==null&&frames.totalFrames!==null&&frames.totalFrames>=last.totalFrames&&last.droppedFrames!==null&&frames.droppedFrames!==null&&frames.droppedFrames>=last.droppedFrames){dropDelta+=frames.droppedFrames-last.droppedFrames;}
   last={time:t,totalFrames:frames.totalFrames,droppedFrames:frames.droppedFrames,state};
   const stream=extras?.streamStats&&typeof extras.streamStats==="object"?extras.streamStats:{};
   const throughput=positive(stream.measuredBps);if(throughput!==null)peakBps=Math.max(peakBps??0,throughput);
   const dropPercent=frames.totalFrames!==null&&frames.totalFrames>0&&frames.droppedFrames!==null&&frames.droppedFrames<=frames.totalFrames?100*frames.droppedFrames/frames.totalFrames:null;
   const decoder=stream.decoder||{};
   return {
    position,duration,
    state,
    observed,playing,bufferingTime,pausedTime,averageFps:frameTime>0?frameDelta/frameTime:null,dropDelta,dropPercent,peakBps,
    decoderHardware:typeof decoder.hardware==="string"?decoder.hardware:null,
    decoderSpeed:positive(decoder.speed),
    adaptiveSwitches:nonnegative(stream.adaptiveSwitches),
    datagramDrops:nonnegative(stream.datagramDrops),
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
  return Object.freeze({record,sample,suspend:()=>{last=null;},reset:()=>{item=null;epoch=null;last=null;stalls=waits=observed=playing=bufferingTime=pausedTime=frameDelta=dropDelta=frameTime=0;lastStallAt=lastWaitAt=-Infinity;peakBps=null;}});
 }
 return Object.freeze({bufferedPosition,videoQuality,createTracker});
});
