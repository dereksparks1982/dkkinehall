/* DK Kinehall: VLC picture orientation layout.
 * Pure layout math. Rotates/reflects the existing picture, never re-encodes media.
 * The screen and transport/controls remain untransformed.
 */
(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 else root.DKPictureOrientation=api;
})(typeof window!=="undefined"?window:globalThis,function(){
 "use strict";
 const rotations=[0,90,180,270];
 const angles=Object.freeze(rotations);
 const finite=(value,fallback)=>Number.isFinite(Number(value))&&value!==null&&value!==""?Number(value):fallback;
 function normalize(value){
  const rotation=rotations.includes(Number(value?.rotation))?Number(value.rotation):0;
  return Object.freeze({rotation,flipH:value?.flipH===true,flipV:value?.flipV===true});
 }
 function layout(input){
  const W=finite(input?.screenWidth,0),H=finite(input?.screenHeight,0);
  const rawW=finite(input?.sourceWidth,0),rawH=finite(input?.sourceHeight,0);
  if(!(W>0&&H>0&&rawW>0&&rawH>0))return null;
  const o=normalize(input),quarter=o.rotation===90||o.rotation===270;
  const natural=rawW/rawH,aspect=finite(input?.aspect,0);
  const ratio=aspect>0?aspect:natural;
  const orientedRatio=quarter?1/ratio:ratio;
  const fit=input?.fit==="fill"?"fill":"fit";
  const zoom=Math.max(50,Math.min(300,finite(input?.zoom,100)))/100;
  const panX=Math.max(-100,Math.min(100,finite(input?.x,0)))/100;
  const panY=Math.max(-100,Math.min(100,finite(input?.y,0)))/100;
  const effectiveWidth=(fit==="fill"?Math.max(W,H*orientedRatio):Math.min(W,H*orientedRatio))*zoom;
  const effectiveHeight=effectiveWidth/orientedRatio;
  const overflowX=Math.max(0,effectiveWidth-W)/2,overflowY=Math.max(0,effectiveHeight-H)/2;
  const effectiveLeft=(W-effectiveWidth)/2+panX*overflowX;
  const effectiveTop=(H-effectiveHeight)/2+panY*overflowY;
  // CSS rotate() operates about the centre of the unrotated video box.
  const width=quarter?effectiveHeight:effectiveWidth;
  const height=quarter?effectiveWidth:effectiveHeight;
  const left=effectiveLeft+(effectiveWidth-width)/2;
  const top=effectiveTop+(effectiveHeight-height)/2;
  // Reflect in source axes before rotation. PGS/DVD bitmap subtitle
  // overlays use the same transform so the artwork remains attached.
  const transform=o.rotation||o.flipH||o.flipV?
    "rotate("+o.rotation+"deg) scale("+ (o.flipH?-1:1)+", "+(o.flipV?-1:1)+")":"none";
  // Rotated clipping applied to an unrotated box would cut the wrong
  // edges; the existing screen container clips the final oriented image.
  const clip=quarter||o.rotation===180||o.flipH||o.flipV?
    "none":
    "inset("+Math.max(0,-top)+"px "+Math.max(0,left+width-W)+"px "+
      Math.max(0,top+height-H)+"px "+Math.max(0,-left)+"px)";
  return {left,top,width,height,clip,transform,rotation:o.rotation,
    effectiveWidth,effectiveHeight,overflowX,overflowY};
 }
 return Object.freeze({angles,normalize,layout});
});
