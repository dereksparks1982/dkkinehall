/* DK Kinehall stereo width: additive, opt-in decoded-PCM filter.
 * Avoids modifying the EQ, native decoder, channel-mode or HDMI paths.
 * The neutral (0%) setting returns no nodes and preserves original routing.
 * This is a short-delay anti-phase crossfeed, not a port of VLC's filter. */
(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.DKStereoWidener=api;
})(typeof window!=="undefined"?window:null,function(){
  "use strict";
  function clamp(value){
    const n=Number(value);
    return Number.isFinite(n)?Math.max(0,Math.min(100,Math.round(n))):0;
  }
  // The strength value is deliberately limited to a modest crossfeed.
  // Applying 1/(1+mix) to the dry and delayed branches bounds the
  // worst-case sum of their absolute gains to one, reducing clipping.
  function gains(strength){
    const mix=0.35*clamp(strength)/100;
    const scale=1/(1+mix);
    return Object.freeze({dry:scale,cross:-mix*scale,delaySeconds:0.012});
  }
  function create(context,strength){
    if(clamp(strength)===0)return null;
    if(!context||["createGain","createChannelSplitter","createChannelMerger","createDelay"]
        .some(key=>typeof context[key]!=="function"))
      throw new Error("Stereo widening unavailable for this output");
    const nodes=[];
    const make=(method,...args)=>{
      const node=context[method](...args);
      nodes.push(node);
      return node;
    };
    try{
      const input=make("createGain");
      // An enabled stereo effect explicitly downmixes surround to stereo.
      // Original zero-strength audio never creates this graph at all.
      input.channelCount=2;
      input.channelCountMode="explicit";
      input.channelInterpretation="speakers";
      const splitter=make("createChannelSplitter",2);
      const dryLeft=make("createGain"),dryRight=make("createGain");
      const crossLeft=make("createGain"),crossRight=make("createGain");
      const delayLeft=make("createDelay",0.05),delayRight=make("createDelay",0.05);
      const output=make("createChannelMerger",2);
      input.connect(splitter);
      splitter.connect(dryLeft,0,0);
      splitter.connect(dryRight,1,0);
      dryLeft.connect(output,0,0);
      dryRight.connect(output,0,1);
      // Opposite-channel, short-delay negative crossfeed widens stereo.
      splitter.connect(delayLeft,0,0);
      splitter.connect(delayRight,1,0);
      delayLeft.connect(crossLeft);
      delayRight.connect(crossRight);
      crossLeft.connect(output,0,1);
      crossRight.connect(output,0,0);
      const update=value=>{
        const coefficients=gains(value);
        dryLeft.gain.value=dryRight.gain.value=coefficients.dry;
        crossLeft.gain.value=crossRight.gain.value=coefficients.cross;
        delayLeft.delayTime.value=delayRight.delayTime.value=coefficients.delaySeconds;
      };
      update(strength);
      return {input,output,update,nodes,disconnect(){
        for(const node of nodes)try{node.disconnect();}catch(_){}
      }};
    }catch(error){
      for(const node of nodes)try{node.disconnect();}catch(_){}
      throw error;
    }
  }
  return Object.freeze({clamp,gains,create});
});
