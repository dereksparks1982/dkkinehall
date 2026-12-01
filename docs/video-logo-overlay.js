/* DK Kinehall optional local logo overlay, display-only.
 * Geometry is source-frame-relative; player bars and subtitles are excluded.
 * File selection and object URL ownership stay in the original Player.
 */
(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.DKVideoLogoOverlay=api;
})(typeof window!=="undefined"?window:null,function(){
  "use strict";
  const placements=Object.freeze([
    ["top-left","Top left"],["top-center","Top center"],["top-right","Top right"],
    ["middle-left","Middle left"],["center","Center"],["middle-right","Middle right"],
    ["bottom-left","Bottom left"],["bottom-center","Bottom center"],["bottom-right","Bottom right"]
  ]);
  function bound(value,min,max,fallback){
    const number=Number(value);
    return Number.isFinite(number)?Math.min(max,Math.max(min,number)):fallback;
  }
  function place(options){
    const o=options||{},width=Number(o.width),height=Number(o.height);
    const sourceWidth=Number(o.sourceWidth),sourceHeight=Number(o.sourceHeight);
    const imageWidth=Number(o.imageWidth),imageHeight=Number(o.imageHeight);
    if(![width,height,sourceWidth,sourceHeight,imageWidth,imageHeight].every(n=>Number.isFinite(n)&&n>0))return null;
    // Contain is the default DK original picture fit; crop/fill occupy the
    // visible element's entire rect and do not expose letterbox padding.
    const aspect=sourceWidth/sourceHeight;
    let frameWidth=width,frameHeight=height;
    if(o.fit!=="cover"&&o.fit!=="fill"){
      frameWidth=Math.min(width,height*aspect);
      frameHeight=frameWidth/aspect;
    }
    const frameLeft=(width-frameWidth)/2,frameTop=(height-frameHeight)/2;
    const percent=bound(o.size,5,40,20)/100;
    let logoWidth=frameWidth*percent,logoHeight=logoWidth*imageHeight/imageWidth;
    const maxHeight=frameHeight*0.4;
    if(logoHeight>maxHeight){logoHeight=maxHeight;logoWidth=maxHeight*imageWidth/imageHeight;}
    const margin=Math.min(20,Math.max(4,Math.min(frameWidth,frameHeight)*0.022));
    const xMax=Math.max(0,frameWidth-logoWidth-2*margin);
    const yMax=Math.max(0,frameHeight-logoHeight-2*margin);
    const position=placements.some(row=>row[0]===o.position)?o.position:"top-right";
    const horizontal=position.endsWith("left")?0:position.endsWith("right")?1:0.5;
    const vertical=position.startsWith("top")?0:position.startsWith("bottom")?1:0.5;
    return Object.freeze({
      left:frameLeft+margin+xMax*horizontal,
      top:frameTop+margin+yMax*vertical,
      width:logoWidth,height:logoHeight
    });
  }
  return Object.freeze({placements,place});
});
