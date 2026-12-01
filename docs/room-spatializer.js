/* DK Kinehall room spatializer: optional decoded-PCM room effect.
 * Distinct from stereo widening. Does not replace the player, EQ, decoder,
 * HDMI passthrough or VLC's original Freeverb implementation.
 * Disabled by default; disabled creates no AudioNodes. */
(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.DKRoomSpatializer=api;
})(typeof window!=="undefined"?window:null,function(){
  "use strict";
  const defaults=Object.freeze({
    enabled:false,size:65,width:80,wet:35,dry:100,damp:45
  });
  function clamp(value,fallback=0){
    if(value===null||value===undefined||value==="")return fallback;
    const n=Number(value);
    return Number.isFinite(n)?Math.min(100,Math.max(0,Math.round(n))):fallback;
  }
  function normalize(value){
    const v=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
    return {
      enabled:v.enabled===true,
      size:clamp(v.size,defaults.size),
      width:clamp(v.width,defaults.width),
      wet:clamp(v.wet,defaults.wet),
      dry:clamp(v.dry,defaults.dry),
      damp:clamp(v.damp,defaults.damp)
    };
  }
  function coefficients(settings){
    const p=normalize(settings);
    const size=p.size/100,space=p.width/100;
    const feedback=.08+.32*size; // strictly below unity for stability
    const wet=.34*p.wet/100;
    const worstCaseWet=wet/(1-feedback);
    // Bound the dry level against feedback-amplified wet output.
    const dry=(p.dry/100)*(1-worstCaseWet);
    const same=wet*(.5+.5*space);
    const cross=wet*(.5-.5*space);
    return Object.freeze({
      dry,same,cross,feedback,
      leftDelay:.026+.046*size,
      rightDelay:.033+.055*size,
      cutoff:12000-10500*p.damp/100
    });
  }
  function create(context,settings){
    const initial=normalize(settings);
    if(!initial.enabled)return null;
    if(!context||["createGain","createChannelSplitter","createChannelMerger",
      "createDelay","createBiquadFilter"].some(name=>typeof context[name]!=="function"))
      throw new Error("Room spatializer unavailable for this output");
    const nodes=[];
    const make=(name,...args)=>{
      const node=context[name](...args);
      nodes.push(node);
      return node;
    };
    try{
      const input=make("createGain");
      // Explicit stereo conversion is opt-in only. The disabled effect
      // leaves Kinehall's original multichannel signal route unchanged.
      input.channelCount=2;
      input.channelCountMode="explicit";
      input.channelInterpretation="speakers";
      const splitter=make("createChannelSplitter",2);
      const output=make("createChannelMerger",2);
      input.connect(splitter);
      const channels=[0,1].map(channel=>{
        const dry=make("createGain");
        splitter.connect(dry,channel,0);
        dry.connect(output,0,channel);
        const delay=make("createDelay",.2);
        const lowpass=make("createBiquadFilter");
        lowpass.type="lowpass";
        if(lowpass.Q)lowpass.Q.value=.707;
        const feedback=make("createGain");
        // A bounded lowpass feedback loop simulates softened room echoes.
        splitter.connect(delay,channel,0);
        delay.connect(lowpass);
        lowpass.connect(feedback);
        feedback.connect(delay);
        const wetSame=make("createGain"),wetCross=make("createGain");
        delay.connect(wetSame);
        delay.connect(wetCross);
        wetSame.connect(output,0,channel);
        wetCross.connect(output,0,1-channel);
        return {dry,delay,lowpass,feedback,wetSame,wetCross};
      });
      const update=values=>{
        const c=coefficients(values);
        channels.forEach((node,channel)=>{
          node.dry.gain.value=c.dry;
          node.wetSame.gain.value=c.same;
          node.wetCross.gain.value=c.cross;
          node.feedback.gain.value=c.feedback;
          node.delay.delayTime.value=channel===0?c.leftDelay:c.rightDelay;
          node.lowpass.frequency.value=c.cutoff;
        });
        return c;
      };
      update(initial);
      return {input,output,nodes,channels,update,disconnect(){
        // Includes the feedback loops, so no tails survive removal.
        for(const node of nodes)try{node.disconnect();}catch(_){}
      }};
    }catch(error){
      for(const node of nodes)try{node.disconnect();}catch(_){}
      throw error;
    }
  }
  return Object.freeze({defaults,clamp,normalize,coefficients,create});
});
