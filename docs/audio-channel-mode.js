/* DK Kinehall: additive VLC-style stereo channel routing.
 * Original mode is an untouched signal path, not a rebuilt mixer.
 * Only affects Web Audio decoded PCM; encoded passthrough remains unchanged. */
(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.DKAudioChannelMode=api;
})(typeof window!=="undefined"?window:null,function(){
  "use strict";
  const modes=Object.freeze(["original","stereo","mono","left","right","reverse"]);
  const normalized=value=>modes.includes(value)?value:"original";
  // Connections are [source channel, destination channel, gain].
  function matrix(mode){
    switch(normalized(mode)){
      case "stereo":return [[0,0,1],[1,1,1]];
      case "reverse":return [[0,1,1],[1,0,1]];
      case "left":return [[0,0,1],[0,1,1]];
      case "right":return [[1,0,1],[1,1,1]];
      case "mono":return [[0,0,.5],[1,0,.5],[0,1,.5],[1,1,.5]];
      default:return null;
    }
  }
  function create(context,mode){
    const mapping=matrix(mode);
    if(!mapping)return null;
    if(typeof context?.createGain!=="function"||
       typeof context.createChannelSplitter!=="function"||
       typeof context.createChannelMerger!=="function")
      throw new Error("Stereo channel routing is unavailable on this audio engine");
    const nodes=[];
    const gain=()=>{const n=context.createGain();nodes.push(n);return n;};
    try{
      // Explicit two-channel downmix is enabled only for the chosen mode.
      // The untouched Original path retains multichannel/surround routing.
      const input=gain();
      input.channelCount=2;
      input.channelCountMode="explicit";
      input.channelInterpretation="speakers";
      const splitter=context.createChannelSplitter(2);nodes.push(splitter);
      const output=context.createChannelMerger(2);nodes.push(output);
      input.connect(splitter);
      for(const [source,destination,volume] of mapping){
        const channel=gain();channel.gain.value=volume;
        splitter.connect(channel,source,0);
        channel.connect(output,0,destination);
      }
      return {input,output,nodes,disconnect(){
        for(const node of nodes)try{node.disconnect();}catch(_){}
      }};
    }catch(error){
      for(const node of nodes)try{node.disconnect();}catch(_){}
      throw error;
    }
  }
  // The Audio page uses one selector for output layout and channel routing.
  // This only maps UI choices onto the existing, separately persisted settings.
  const outputModes=Object.freeze(["auto","headphones","stereo","surround"]);
  const matrixChoices=Object.freeze(["mono","left","right","reverse"]);
  function outputSelection(value){
    if(matrixChoices.includes(value))return {outputMode:"stereo",channelMode:value};
    if(outputModes.includes(value))return {outputMode:value,channelMode:"original"};
    return null;
  }
  function selectedOutput(outputMode,channelMode){
    const selected=normalized(channelMode);
    if(matrixChoices.includes(selected))return selected;
    return outputModes.includes(outputMode)?outputMode:"auto";
  }
  return Object.freeze({modes,normalized,matrix,create,outputSelection,selectedOutput});
});
