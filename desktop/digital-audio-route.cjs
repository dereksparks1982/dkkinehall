"use strict";
/* DK Kinehall HDMI/IEC958 capability policy.
 * Linux ELD reports advertised receiver formats, not proof that an ALSA
 * endpoint will actually carry an IEC 61937 packet stream. The mpv runtime
 * still has to confirm output format and driver on every active session.
 * Pure data policy: never accesses the device, filesystem or source media.
 */
const device=/^alsa\/(hdmi|iec958|spdif):CARD=([A-Za-z0-9_]+)(?:,DEV=(\d{1,2}))?$/;
const required=Object.freeze({ac3:"AC3",eac3:"EAC3",dts:"DTS","dts-hd":"DTSHD",truehd:"TRUEHD"});
function inspect(deviceName,codec,cards){
 const found=device.exec(String(deviceName||""));
 if(!found)return {status:"invalid",reason:"Invalid digital audio device"};
 const mode=found[1],cardId=found[2],want=required[codec]||null;
 if(!want)return {status:"unsupported",reason:"This soundtrack cannot use compressed digital output"};
 if(mode!=="hdmi")return {status:"unverified",reason:"IEC958/S/PDIF does not advertise HDMI receiver formats",codec:want};
 const matches=(Array.isArray(cards)?cards:[]).filter(c=>c&&c.id===cardId);
 if(matches.length!==1)return {status:"unverified",reason:"Cannot uniquely match selected ALSA card to receiver information",codec:want};
 const card=matches[0],entries=Array.isArray(card.elds)?card.elds:[];
 if(!entries.length)return {status:"unverified",reason:"No HDMI receiver format report is available",codec:want};
 const active=entries.filter(e=>e&&e.connected&&e.valid&&Array.isArray(e.formats));
 if(active.length===0){
  // A present monitor with unreadable/stale ELD is not a disconnected receiver.
  // Let the native output negotiate instead of rejecting a working HDMI path.
  if(entries.some(e=>e&&e.connected))return {status:"unverified",reason:"HDMI receiver is connected, but its audio capability report is not valid",codec:want};
  return {status:"disconnected",reason:"No HDMI receiver is connected",codec:want};
 }
 if(active.length!==1)return {status:"unverified",reason:"Several receivers are connected; output mapping is uncertain",codec:want};
 const selected=active[0],formats=selected.formats.filter(v=>typeof v==="string").slice(0,32);
 const evidence={card:card.card,connector:selected.connector,name:String(selected.name||"").slice(0,100),formats};
 if(!formats.includes(want))return {status:"unsupported",reason:"Connected HDMI receiver does not advertise "+want,codec:want,evidence};
 return {status:"advertised",reason:"Receiver advertises "+want+"; bitstream playback still requires native negotiation",codec:want,evidence};
}
module.exports={inspect,required};
